(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE);if(typeof module==='object')module.exports=api;else root.UGEWeb=api;})(globalThis,function(C){
'use strict';
const MAX_STEPS=10000,MAX_SAVE_BYTES=2*1024*1024;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function preflight(p){
 const errors=[],warnings=[];
 try{const result=C.validate(p);errors.push(...result.errors);warnings.push(...result.warnings);}catch(e){errors.push('專案資料無法驗證');}
 if(errors.length)return {errors,warnings};
 // Deliberately reject unsupported data rather than publish a silently altered game.
 // No user-controlled code is passed to the exported script.
 function keys(obj,allowed,where){if(!plain(obj)){errors.push('資料無效：'+where);return;}const extra=Object.keys(obj).filter(k=>!allowed.includes(k));if(extra.length)errors.push('Web 輸出不支援欄位：'+where+' / '+extra.join(', '));}
 keys(p,['format','schemaVersion','id','title','entry','characters','variables','assets','tables','scenes','events'],'專案');
 if(p.assets.length)errors.push('Web 輸出尚不支援素材清冊／實際素材。');
 if(p.tables.length)errors.push('Web 輸出尚不支援資料表。');
 for(const ch of p.characters)keys(ch,['id','name'],'角色 '+ch.id);
 for(const v of p.variables)keys(v,['id','name','type','initial',...(v.type==='int'?['min','max']:v.type==='enum'?['options']:[])],'變數 '+v.id);
 const checkRules=(arr,where)=>{for(const r of arr)keys(r,['variable','op','value'],where);};
 for(const s of p.scenes){
  keys(s,['id','title','pages','choices','next'],'場次 '+s.id);
  for(const pg of s.pages){
   keys(pg,['id','speaker','text','effects','cues'],'台詞頁 '+pg.id);
   if(pg.cues.length)errors.push('Web 輸出尚不支援演出 cue：'+pg.id);
   checkRules(pg.effects,'台詞效果 '+pg.id);
  }
  for(const ch of s.choices){keys(ch,['id','label','target','when','effects'],'選項 '+ch.id);checkRules(ch.when,'選項條件 '+ch.id);checkRules(ch.effects,'選項效果 '+ch.id);}
 }
 for(const e of p.events||[]){keys(e,['id','name','trigger','once','when','effects'],'事件 '+e.id);keys(e.trigger,['kind','target'],'事件觸發 '+e.id);checkRules(e.when,'事件條件 '+e.id);checkRules(e.effects,'事件效果 '+e.id);}
 if(errors.length)return {errors,warnings};
 const scan=C.scan(p);
 if(scan.truncated)errors.push('路線掃描超過上限，請先簡化／修正。');
 if(scan.dead?.length)errors.push('存在無法繼續的選項場次：'+scan.dead.join(', '));
 if(scan.unreachable?.length)warnings.push('未抵達的場次：'+scan.unreachable.join(', '));
 if(!scan.endings?.length)warnings.push('未找到結局；這可能是有意設計的循環。');
 return {errors,warnings};
}

// This function is source-authored, then embedded unchanged into the standalone
// HTML. Story/rule content is JSON only. Node and browser exercise this very
// same runtime; no eval, remote script, or user-controlled JavaScript.
function portableRuntime(rawProject){
 'use strict';
 const MAX_STEPS=10000,MAX_SAVE_BYTES=2*1024*1024;
 const clone=x=>JSON.parse(JSON.stringify(x));
 const p=clone(rawProject),scenes=new Map(p.scenes.map(s=>[s.id,s])),vars=new Map(p.variables.map(v=>[v.id,v])),characters=new Map(p.characters.map(c=>[c.id,c.name]));
 const events=new Map(),eventKey=(kind,target)=>kind+':'+target;
 for(const e of p.events||[]){const key=eventKey(e.trigger.kind,e.trigger.target);if(!events.has(key))events.set(key,[]);events.get(key).push(e);}
 // Revision fingerprint is a compatibility guard, not cryptographic authentication.
 // Include canonical key ordering so whitespace and key-order differences do not
 // reject equivalent project data.
 function canonical(x){
  if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
  if(x!==null&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
  return JSON.stringify(x);
 }
 const fingerprint=(()=>{const s=canonical(p);let a=2166136261,b=2246822507;for(let n=0;n<s.length;n++){const v=s.charCodeAt(n);a=Math.imul(a^v,16777619)>>>0;b=Math.imul(b^v,3266489909)>>>0;}return s.length+'-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');})();
 function apply(state,rules){const out={...state};for(const r of rules){const v=vars.get(r.variable);out[r.variable]=r.op==='set'?r.value:Math.min(v.max,Math.max(v.min,out[r.variable]+r.value));}return out;}
 function allowed(state,rules){return rules.every(r=>{const a=state[r.variable],b=r.value;switch(r.op){case 'eq':return a===b;case 'ne':return a!==b;case 'lt':return a<b;case 'lte':return a<=b;case 'gt':return a>b;case 'gte':return a>=b;default:return false;}});}
 function fire(kind,target,state,firedEvents){
  const matches=events.get(eventKey(kind,target))||[],done=new Set(firedEvents);
  for(const e of matches){if((e.once&&done.has(e.id))||!allowed(state,e.when))continue;state=apply(state,e.effects);if(e.once)done.add(e.id);}
  return {state,firedEvents:[...done].sort()};
 }
 function enter(scene,index,state,firedEvents,sceneEnter=false){
  const s=scenes.get(scene),pg=s.pages[index];
  if(sceneEnter)({state,firedEvents}=fire('scene_enter',scene,state,firedEvents));
  if(pg){state=apply(state,pg.effects);({state,firedEvents}=fire('page_enter',pg.id,state,firedEvents));}
  return {scene,index,state,firedEvents,ended:false};
 }
 function initial(){return enter(p.entry,0,Object.fromEntries(p.variables.map(v=>[v.id,v.initial])),[],true);}
 function move(pos,choice){
  if(pos.ended)throw Error('遊戲已結束。');
  const s=scenes.get(pos.scene);
  if(pos.index<s.pages.length){if(choice!==null)throw Error('此處不是選擇點。');return enter(s.id,pos.index+1,pos.state,pos.firedEvents);}
  if(s.choices.length){
   const c=s.choices.find(x=>x.id===choice&&allowed(pos.state,x.when));
   if(!c)throw Error('此選項目前不可用。');
   const result=fire('choice',c.id,apply(pos.state,c.effects),pos.firedEvents);
   return enter(c.target,0,result.state,result.firedEvents,true);
  }
  if(choice!==null)throw Error('此處不是選擇點。');
  if(s.next)return enter(s.next,0,pos.state,pos.firedEvents,true);
  return {...pos,ended:true};
 }
 let route=[],history=[initial()];
 const current=()=>history[history.length-1];
 function snapshot(){return clone(current());}
 function advance(choice=null){
  if(choice!==null&&typeof choice!=='string')throw Error('選項 ID 無效。');
  if(route.length>=MAX_STEPS)throw Error('路線記錄已達 '+MAX_STEPS+' 步，請儲存或重新開始。');
  const pos=move(current(),choice);route.push(choice);history.push(pos);return snapshot();
 }
 function rollback(){if(route.length){route.pop();history.pop();}return snapshot();}
 function restart(){route=[];history=[initial()];return snapshot();}
 function options(){const pos=current(),s=scenes.get(pos.scene);return pos.ended||pos.index<s.pages.length?[]:s.choices.filter(c=>allowed(pos.state,c.when)).map(c=>({id:c.id,label:c.label}));}
 function view(){
  const pos=current(),s=scenes.get(pos.scene),pg=s.pages[pos.index];
  if(pos.ended)return {kind:'ended',scene:s.title};
  if(pg)return {kind:'page',scene:s.title,speaker:pg.speaker?characters.get(pg.speaker):'旁白',text:pg.text};
  if(s.choices.length)return {kind:'choice',scene:s.title,choices:options()};
  return {kind:s.next?'continue':'end',scene:s.title};
 }
 function serialize(){
  return JSON.stringify({format:'uge-web-save',saveVersion:1,project:p.id,revision:fingerprint,route});
 }
 function load(raw){
  if(typeof raw!=='string'||raw.length>MAX_SAVE_BYTES)throw Error('存檔太大或格式無效。');
  const bytes=typeof TextEncoder==='function'?new TextEncoder().encode(raw).length:raw.length;
  if(bytes>MAX_SAVE_BYTES)throw Error('存檔太大。');
  const s=JSON.parse(raw);
  if(!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).length!==5||s.format!=='uge-web-save'||s.saveVersion!==1||s.project!==p.id||s.revision!==fingerprint||!Array.isArray(s.route)||s.route.length>MAX_STEPS)throw Error('存檔不相容或格式無效。');
  const nextRoute=[],nextHistory=[initial()];
  // Only adopt data if the complete route can be deterministically replayed.
  for(const cmd of s.route){if(cmd!==null&&(typeof cmd!=='string'||cmd.length>64))throw Error('存檔選項 ID 無效。');nextHistory.push(move(nextHistory[nextHistory.length-1],cmd));nextRoute.push(cmd);}
  route=nextRoute;history=nextHistory;
  return snapshot();
 }
 return {snapshot,advance,rollback,restart,options,view,serialize,load,canRollback:()=>route.length>0,revision:fingerprint,projectId:p.id};
}
function createRuntime(p){const result=preflight(p);if(result.errors.length)throw Error(result.errors.join('\n'));return portableRuntime(p);}

function playDocument(portableRuntime){
 'use strict';
 const p=JSON.parse(document.getElementById('uge-project').textContent);
 const player=portableRuntime(p),$=id=>document.getElementById(id);
 document.title=p.title;
 $('game-title').textContent=p.title;
 const status=(text,bad=false)=>{$('status').textContent=text;$('status').classList.toggle('bad',bad);};
 function button(text,action){const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',action);return b;}
 function act(fn){try{fn();render();status('');}catch(e){status(e.message,true);}}
 function render(){
  const view=player.view();$('location').textContent=view.scene;$('speaker').textContent=view.kind==='page'?view.speaker:'';
  $('body').textContent=view.kind==='page'?view.text:view.kind==='ended'?'故事已結束。':'';
  $('choices').replaceChildren();
  if(view.kind==='page')$('choices').append(button('下一頁',()=>act(()=>player.advance())));
  else if(view.kind==='continue')$('choices').append(button('繼續',()=>act(()=>player.advance())));
  else if(view.kind==='end')$('choices').append(button('結束',()=>act(()=>player.advance())));
  else if(view.kind==='choice'){
   if(!view.choices.length)$('body').textContent='目前沒有可選選項。';
   for(const opt of view.choices)$('choices').append(button(opt.label,()=>act(()=>player.advance(opt.id))));
  }
  $('rollback').disabled=!player.canRollback();
 }
 const storageKey='uge-web-save:'+player.projectId+':'+player.revision;
 $('rollback').addEventListener('click',()=>act(()=>player.rollback()));
 $('restart').addEventListener('click',()=>{if(!player.canRollback()||confirm('重新開始？請先儲存想保留的進度。'))act(()=>player.restart());});
 $('save-file').addEventListener('click',()=>{try{const blob=new Blob([player.serialize()],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=player.projectId+'.uge-save.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);status('存檔已匯出。');}catch(e){status('無法匯出存檔：'+e.message,true);}});
 $('load-file').addEventListener('click',()=>$('file').click());
 $('file').addEventListener('change',async()=>{try{const f=$('file').files[0];if(!f)return;if(f.size>2*1024*1024)throw Error('存檔太大。');player.load(await f.text());render();status('已載入存檔。');}catch(e){status('未載入存檔：'+e.message,true);}finally{$('file').value='';}});
 $('quick-save').addEventListener('click',()=>{try{localStorage.setItem(storageKey,player.serialize());status('已儲存於此瀏覽器。');}catch(e){status('此瀏覽器無法使用本機快存，請改用匯出存檔。',true);}});
 $('quick-load').addEventListener('click',()=>{try{const s=localStorage.getItem(storageKey);if(!s)throw Error('未找到相符的快存。');player.load(s);render();status('已讀取快存。');}catch(e){status(e.message,true);}});
 render();
}
const safeJSON=p=>JSON.stringify(p).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
function compile(p){
 const result=preflight(p);if(result.errors.length)throw Error(result.errors.join('\n'));
 const content=safeJSON(p);
 // Fixed CSP disallows network, external assets, form submissions and embeds.
 // Source scripts are fixed module logic; all project content is in inert JSON.
 return '<!doctype html>\n<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'; object-src \'none\'"><title>Universal Game Editor Web Export</title><style>\n'+
 ':root{color-scheme:dark;font:18px system-ui,sans-serif;background:#141922;color:#edf0f3}*{box-sizing:border-box}body{margin:0;padding:1rem}main{max-width:54rem;margin:2rem auto;background:#202b39;border:1px solid #485766;border-radius:1rem;padding:clamp(1rem,4vw,2.5rem)}h1{font-size:clamp(1.3rem,4vw,2rem);margin:.3em 0}#location{color:#a9becb}#speaker{font-weight:700;color:#d8c3a0;white-space:pre-wrap}#body{font-size:clamp(1.1rem,2.6vw,1.35rem);line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;min-height:5rem}button{font:inherit;color:inherit;background:#304354;border:1px solid #94aab6;border-radius:.5rem;padding:.7rem 1rem;cursor:pointer;overflow-wrap:anywhere}button:hover,button:focus-visible{background:#425d69;outline:2px solid #e9cd93}button:disabled{opacity:.45;cursor:default}#choices{display:grid;gap:.65rem;margin:1rem 0}.toolbar{display:flex;gap:.55rem;flex-wrap:wrap;margin-top:1.5rem;font-size:.85rem}#status{color:#bad4bb;font-size:.9rem;min-height:1.4rem}#status.bad{color:#ffb5ad}footer{font-size:.78rem;color:#a9becb;margin:1rem 0 0}\n'+
 '</style></head><body><main><p id="location"></p><h1 id="game-title"></h1><section aria-label="故事"><p id="speaker"></p><p id="body" aria-live="polite"></p><div id="choices" aria-label="遊戲操作"></div></section><div class="toolbar"><button type="button" id="rollback">回退</button><button type="button" id="restart">重新開始</button><button type="button" id="save-file">匯出存檔</button><button type="button" id="load-file">匯入存檔</button><input id="file" type="file" accept=".json,application/json" hidden><button type="button" id="quick-save">瀏覽器快存</button><button type="button" id="quick-load">讀取快存</button></div><p id="status" role="status"></p><footer>離線 Web 文字敘事輸出 · Universal Game Editor</footer></main>\n'+
 '<script type="application/json" id="uge-project">'+content+'</script>\n<script>('+playDocument.toString()+')('+portableRuntime.toString()+');</script>\n</body></html>\n';
}
return {compile,preflight,createRuntime,MAX_STEPS,MAX_SAVE_BYTES};
});
