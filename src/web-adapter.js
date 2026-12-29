(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./direction.js'):root.UGEDirection,typeof module==='object'?require('./rpg.js'):root.UGERPG,typeof module==='object'?require('./interaction.js'):root.UGEInteraction,typeof module==='object'?require('./player-commands.js'):root.UGEPlayerCommands,()=>typeof module==='object'?require('./localization.js'):root.UGELocalization,()=>typeof module==='object'?require('./review.js'):root.UGEReview);if(typeof module==='object')module.exports=api;else root.UGEWeb=api;})(globalThis,function(C,D,R,I,P,getLocalization,getReview){
'use strict';
const MAX_STEPS=10000,MAX_SAVE_BYTES=2*1024*1024;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const MAX_MEDIA_BYTES=32*1024*1024,MAX_IMAGE_BYTES=8*1024*1024,MAX_AUDIO_BYTES=16*1024*1024;
const MEDIA_MIME={png:['image/png'],jpg:['image/jpeg'],jpeg:['image/jpeg'],gif:['image/gif'],webp:['image/webp'],avif:['image/avif'],wav:['audio/wav','audio/x-wav','audio/wave','audio/vnd.wave'],ogg:['audio/ogg','application/ogg'],mp3:['audio/mpeg','audio/mp3'],m4a:['audio/mp4','audio/x-m4a','audio/m4a'],flac:['audio/flac','audio/x-flac']};
function bytesOf(x){return x instanceof Uint8Array?x:x instanceof ArrayBuffer?new Uint8Array(x):null;}
function neededMedia(p){return [...new Set(p.scenes.flatMap(s=>s.pages.flatMap(pg=>pg.cues.filter(c=>c.type==='sprite.set'||c.type==='audio.play').map(c=>c.asset))))].sort();}
function mediaCheck(p,options={}){
 const errors=[],warnings=[],normalized=[];
 const media=plain(options)?options.media??[]:null;
 if(!plain(options)||Object.keys(options).some(k=>!['media','locales'].includes(k))||!Array.isArray(media))return {errors:['Web 輸出選項僅接受 media 與 locales。'],warnings,normalized};
 const needed=neededMedia(p),neededIds=new Set(needed),entries=new Map(),assets=new Map(p.assets.map(a=>[a.id,a]));
 for(const a of p.assets)if(!neededIds.has(a.id))warnings.push('未被演出引用的素材只留作者清冊，不嵌入 Web：'+a.id);
 let total=0;
 for(const m of media){
  if(!plain(m)||Object.keys(m).some(k=>!['id','mime','bytes'].includes(k))||typeof m.id!=='string'||typeof m.mime!=='string'){errors.push('Web 素材項目格式錯誤。');continue;}
  if(entries.has(m.id)){errors.push('重複供應 Web 素材：'+m.id);continue;}
  entries.set(m.id,m);
  if(!neededIds.has(m.id)){errors.push('不應供應未引用的素材：'+m.id);continue;}
  const a=assets.get(m.id),bytes=bytesOf(m.bytes),mime=m.mime.toLowerCase(),ext=a?.path?.toLowerCase().split('.').pop();
  if(!a||!['image','audio'].includes(a.kind)||a.status!=='approved'||!D.safeMediaPath(a.path,a.kind)){errors.push('Web 素材未核准或格式不支援：'+m.id);continue;}
  if(!bytes||bytes.byteLength<12||bytes.byteLength>(a.kind==='image'?MAX_IMAGE_BYTES:MAX_AUDIO_BYTES)){errors.push('Web 素材空白、位元組格式或大小無效：'+m.id);continue;}
  total+=bytes.byteLength;
  if(!MEDIA_MIME[ext]?.includes(mime)||!D.signatureMatches(a.path,bytes.subarray(0,64))){errors.push('Web 素材 MIME／檔頭和路徑格式不合：'+m.id);continue;}
  // Store the canonical safe MIME, not the caller's arbitrary text.
  normalized.push({id:m.id,mime:MEDIA_MIME[ext][0],bytes});
 }
 for(const id of needed)if(!entries.has(id))errors.push('缺少核准素材實檔：'+id+' ('+assets.get(id)?.path+')');
 if(total>MAX_MEDIA_BYTES)errors.push('Web 素材總大小超過 32 MiB。');
 normalized.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return {errors,warnings,normalized};
}
function base64(bytes){
 // Browser btoa and Node Buffer operate on fixed bytes, never user text/URLs.
 if(typeof Buffer==='function')return Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength).toString('base64');
 let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(binary);
}
function mediaRevision(normalized){
 let a=2166136261,b=2246822507,count=0;
 const feed=v=>{a=Math.imul(a^v,16777619)>>>0;b=Math.imul(b^v,3266489909)>>>0;};
 for(const m of normalized){for(const c of m.id+'\0'+m.mime+'\0')feed(c.charCodeAt(0));for(const v of m.bytes){feed(v);count++;}feed(0x100);}
 return normalized.length===0?'':count+'-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
}
const MAX_LOCALES=8,MAX_LOCALE_BYTES=4*1024*1024;
function approveLocale(p,catalog){
 const L=getLocalization(),Review=getReview();if(!L||!Review)throw Error('未載入語系驗證模組。');
 const sourceRevision=Review.fingerprint(p),checked=L.importCatalog(p,catalog);
 if(checked.untranslated.length)throw Error('語系清冊尚有未翻譯欄位：'+checked.untranslated.join('、'));
 return {sourceRevision,catalog:checked.catalog};
}
function localeCheck(p,options={}){
 const config=options.locales===undefined?[]:options.locales;
 if(!Array.isArray(config)||config.length>MAX_LOCALES||Object.keys(config).length!==config.length)throw Error('Web 語系必須為最多 '+MAX_LOCALES+' 份完整核准清冊。');
 if(!config.length)return {source:null,packs:[]};
 const L=getLocalization(),Review=getReview();if(!L||!Review)throw Error('未載入語系驗證模組。');
 const revision=Review.fingerprint(p),seen=new Set();let source=null,bytes=0;
 const packs=config.map(pack=>{
  if(!plain(pack)||Object.keys(pack).length!==2||!Object.hasOwn(pack,'sourceRevision')||!Object.hasOwn(pack,'catalog')||pack.sourceRevision!==revision)throw Error('Web 核准語系的來源專案完整版本指紋不符。');
  const canon=Review.canonical(pack.catalog);bytes+=new TextEncoder().encode(canon).length;if(bytes>MAX_LOCALE_BYTES)throw Error('Web 語系資料超過 4 MiB。');
  const verified=L.importCatalog(p,pack.catalog),c=verified.catalog;
  if(verified.untranslated.length)throw Error('Web 語系清冊不完整：'+c.targetLocale);
  if(Object.keys(c).length!==7||Object.keys(c).some(k=>!['format','version','projectId','sourceLocale','targetLocale','sourceFingerprint','entries'].includes(k)))throw Error('Web 語系清冊含非允許欄位。');
  if(c.entries.some(e=>Object.keys(e).length!==4||Object.keys(e).some(k=>!['key','source','sourceFingerprint','translation'].includes(k))))throw Error('Web 語系項目含非允許欄位。');
  if(source!==null&&source!==c.sourceLocale||seen.has(c.targetLocale))throw Error('Web 語系來源不一致或目標重複。');
  source=c.sourceLocale;seen.add(c.targetLocale);
  return {locale:c.targetLocale,entries:c.entries.map(e=>[e.key,e.translation])};
 });
 const out={source,packs};if(new TextEncoder().encode(safeJSON(out)).length>MAX_LOCALE_BYTES)throw Error('Web 嵌入語系資料超過 4 MiB。');
 return out;
}
function preflight(p,options={}){
 const errors=[],warnings=[];
 try{const result=C.validate(p);errors.push(...result.errors);warnings.push(...result.warnings);}catch(e){errors.push('專案資料無法驗證');}
 if(errors.length)return {errors,warnings};
 // Deliberately reject unsupported data rather than publish a silently altered game.
 // No user-controlled code is passed to the exported script.
 function keys(obj,allowed,where){if(!plain(obj)){errors.push('資料無效：'+where);return;}const extra=Object.keys(obj).filter(k=>!allowed.includes(k));if(extra.length)errors.push('Web 輸出不支援欄位：'+where+' / '+extra.join(', '));}
 keys(p,['format','schemaVersion','id','title','entry','characters','variables','assets','tables','scenes','events','rpg','rpgSeed','interaction','playerCommands'],'專案');
 const permissionCheck=P.validate(p);errors.push(...permissionCheck.errors);warnings.push(...permissionCheck.warnings);
 for(const a of p.assets)keys(a,['id','name','kind','path','status','notes'],'素材 '+a.id);
 if(p.interaction)warnings.push('敘事互動的證物、紀錄與筆記只依作者條件在畫面中顯示；全部中立資料仍包含在離線 HTML，不適合保密內容。');
 if(p.rpg)warnings.push('RPG 狀態面板會向讀者顯示所有 RPG 角色與狀態、及本步動作結果；本版無隱藏角色／數值設定。');
 if(p.tables.length)warnings.push('資料表將成為讀者可開啟的唯讀圖鑑；請確認表內沒有不宜公開給讀者的資料。');
 for(const t of p.tables){
  keys(t,['id','name','columns','rows'],'資料表 '+t.id);
  for(const col of t.columns)keys(col,['id','name','type','required',...(col.type==='row'?['table']:[])],'資料表欄位 '+t.id+'/'+col.id);
  for(const row of t.rows)keys(row,['id','values'],'資料表列 '+t.id+'/'+row.id);
 }
 for(const ch of p.characters)keys(ch,['id','name'],'角色 '+ch.id);
 for(const v of p.variables)keys(v,['id','name','type','initial',...(v.type==='int'?['min','max']:v.type==='enum'?['options']:[])],'變數 '+v.id);
 const checkRules=(arr,where)=>{for(const r of arr)keys(r,['variable','op','value'],where);};
 for(const s of p.scenes){
  keys(s,['id','title','pages','choices','next'],'場次 '+s.id);
  for(const pg of s.pages){
   keys(pg,['id','speaker','text','effects','cues','direction'],'台詞頁 '+pg.id);
   checkRules(pg.effects,'台詞效果 '+pg.id);
  }
  for(const ch of s.choices){keys(ch,['id','label','target','when','effects','interactionWhen'],'選項 '+ch.id);checkRules(ch.when,'選項條件 '+ch.id);checkRules(ch.effects,'選項效果 '+ch.id);}
 }
 for(const e of p.events||[]){keys(e,['id','name','trigger','once','when','effects','rpgActions','interactionWhen','interactionActions'],'事件 '+e.id);keys(e.trigger,['kind','target'],'事件觸發 '+e.id);checkRules(e.when,'事件條件 '+e.id);checkRules(e.effects,'事件效果 '+e.id);}
 if(errors.length)return {errors,warnings};
 const av=mediaCheck(p,options);errors.push(...av.errors);warnings.push(...av.warnings);
 try{const locales=localeCheck(p,options);if(locales.packs.length)warnings.push('語系只翻譯作者顯示文字；控制詞彙、玩家手記、資料表及內建介面維持原文。');}catch(e){errors.push(e.message);}
 if(errors.length)return {errors,warnings};
 if(p.playerCommands?.pages?.length){
  const dynamic=P.preflight(p,{supportsPlayerCommands:true});
  errors.push(...dynamic.errors);warnings.push(...dynamic.warnings);
  return {errors:[...new Set(errors)],warnings:[...new Set(warnings)],dynamicRequired:true,dynamicVerified:false,requiresReview:true,authoredScan:dynamic.authoredScan};
 }
 const scan=C.scan(p);
 errors.push(...(scan.errors||[]));
 if(scan.truncated)errors.push('路線掃描超過上限，請先簡化／修正。');
 if(scan.dead?.length)errors.push('存在無法繼續的選項場次：'+scan.dead.join(', '));
 if(scan.unreachable?.length)warnings.push('未抵達的場次：'+scan.unreachable.join(', '));
 if(!scan.endings?.length)warnings.push('未找到結局；這可能是有意設計的循環。');
 return {errors,warnings};
}

// This function is source-authored, then embedded unchanged into the standalone
// HTML. Story/rule content is JSON only. Node and browser exercise this very
// same runtime; no eval, remote script, or user-controlled JavaScript.
function portableRuntime(rawProject,D,R,I,P,mediaTag,localeData){
 'use strict';
 const MAX_STEPS=10000,MAX_SAVE_BYTES=2*1024*1024;
 const clone=x=>JSON.parse(JSON.stringify(x));
 const p=clone(rawProject),scenes=new Map(p.scenes.map(s=>[s.id,s])),vars=new Map(p.variables.map(v=>[v.id,v])),characters=new Map(p.characters.map(c=>[c.id,c.name]));
 localeData??={source:null,packs:[]};const localeMaps=new Map(localeData.packs.map(x=>[x.locale,new Map(x.entries)]));let locale=localeData.source;
 function availableLocales(){return localeData.source?[localeData.source,...localeMaps.keys()]:[];}
 function setLocale(next){if(!availableLocales().includes(next))throw Error('未核准的遊戲語系。');locale=next;return locale;}
 function translate(kind,id,field,base){return localeMaps.get(locale)?.get(kind+'/'+id+'/'+field)??base;}
 const characterName=id=>translate('character',id,'name',characters.get(id));
 const dynamic=!!p.playerCommands?.pages?.length,permissionIndex=new Map((p.playerCommands?.pages||[]).map(x=>[x.page,x.actions]));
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
 const fingerprint=(()=>{const s=canonical(p)+(mediaTag?'\0'+mediaTag:'');let a=2166136261,b=2246822507;for(let n=0;n<s.length;n++){const v=s.charCodeAt(n);a=Math.imul(a^v,16777619)>>>0;b=Math.imul(b^v,3266489909)>>>0;}return s.length+'-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');})();
 function apply(state,rules){const out={...state};for(const r of rules){const v=vars.get(r.variable);out[r.variable]=r.op==='set'?r.value:Math.min(v.max,Math.max(v.min,out[r.variable]+r.value));}return out;}
 function allowed(state,rules){return rules.every(r=>{const a=state[r.variable],b=r.value;switch(r.op){case 'eq':return a===b;case 'ne':return a!==b;case 'lt':return a<b;case 'lte':return a<=b;case 'gt':return a>b;case 'gte':return a>=b;default:return false;}});}
 function interactionAllowed(state,when){return when===undefined||I.matches(p,state,when);}
 function eligible(pos,c){return allowed(pos.state,c.when)&&interactionAllowed(pos.interaction,c.interactionWhen);}
 function fire(kind,target,state,firedEvents,rpg,interaction,log){
  const matches=events.get(eventKey(kind,target))||[],done=new Set(firedEvents);
  for(const e of matches){
   if((e.once&&done.has(e.id))||!allowed(state,e.when)||!interactionAllowed(interaction,e.interactionWhen))continue;
   // All state changes are speculative until the complete route move succeeds.
   state=apply(state,e.effects);
   for(let i=0;i<(e.rpgActions||[]).length;i++){
    const action=e.rpgActions[i];
    try{const applied=R.apply(p,rpg,action);rpg=applied.state;log.push({event:e.id,name:e.name,action:clone(action),result:clone(applied.result)});}
    catch(cause){const error=Error('事件 '+e.id+' RPG 動作 '+(i+1)+' 失敗：'+(cause?.message||String(cause)));error.code='UGE_RPG_EVENT';error.eventId=e.id;error.actionIndex=i;error.trigger={kind,target};error.detail=cause?.message||String(cause);throw error;}
   }
   for(let i=0;i<(e.interactionActions||[]).length;i++){
    try{interaction=I.apply(p,interaction,e.interactionActions[i]).state;}
    catch(cause){const error=Error('事件 '+e.id+' 敘事互動動作 '+(i+1)+' 失敗：'+(cause?.message||String(cause)));error.code='UGE_INTERACTION_EVENT';error.eventId=e.id;error.actionIndex=i;error.trigger={kind,target};error.detail=cause?.message||String(cause);throw error;}
   }
   if(e.once)done.add(e.id);
  }
  return {state,firedEvents:[...done].sort(),rpg,interaction};
 }
 function enter(scene,index,state,firedEvents,prior,sceneEnter=false,rpg=undefined,interaction=undefined,log=[]){
  const s=scenes.get(scene),pg=s.pages[index];
  if(sceneEnter)({state,firedEvents,rpg,interaction}=fire('scene_enter',scene,state,firedEvents,rpg,interaction,log));
  if(pg){state=apply(state,pg.effects);({state,firedEvents,rpg,interaction}=fire('page_enter',pg.id,state,firedEvents,rpg,interaction,log));}
  const timeline=pg?D.compile(pg,prior):null;
  return {scene,index,state,firedEvents,ended:false,...(rpg!==undefined?{rpg}:{}),...(interaction!==undefined?{interaction}:{}),stage:timeline?timeline.end:prior,timeline,log};
 }
 function initial(){return enter(p.entry,0,Object.fromEntries(p.variables.map(v=>[v.id,v.initial])),[],D.initial(),true,p.rpg?R.initial(p,p.rpgSeed??1):undefined,p.interaction?I.initial(p):undefined);}
 function move(pos,choice){
  if(pos.ended)throw Error('遊戲已結束。');
  const s=scenes.get(pos.scene);
  if(pos.index<s.pages.length){if(choice!==null)throw Error('此處不是選擇點。');return enter(s.id,pos.index+1,pos.state,pos.firedEvents,pos.stage,false,pos.rpg,pos.interaction);}
  if(s.choices.length){
   const c=s.choices.find(x=>x.id===choice&&eligible(pos,x));
   if(!c)throw Error('此選項目前不可用。');
   const log=[],result=fire('choice',c.id,apply(pos.state,c.effects),pos.firedEvents,pos.rpg,pos.interaction,log);
   return enter(c.target,0,result.state,result.firedEvents,pos.stage,true,result.rpg,result.interaction,log);
  }
  if(choice!==null)throw Error('此處不是選擇點。');
  if(s.next)return enter(s.next,0,pos.state,pos.firedEvents,pos.stage,true,pos.rpg,pos.interaction);
  return {...pos,ended:true,log:[]};
 }
 const saveMeta={format:'uge-web-save',project:p.id,revision:fingerprint};
 function utf8Length(s){if(typeof TextEncoder==='function')return new TextEncoder().encode(s).length;let n=0;for(const c of s){const v=c.codePointAt(0);n+=v<=127?1:v<=2047?2:v<=65535?3:4;}return n;}
 const envelopeOverhead=dynamic?utf8Length(P.writeSave([],saveMeta))-2:0;
 let route=[],history=[initial()],routeBytes=2,commandSizes=[];
 const current=()=>history[history.length-1];
 function snapshot(){const {stage,timeline,log,...narrative}=current();return clone(narrative);}
 function rpgState(){return current().rpg===undefined?null:clone(current().rpg);}
 function rpgLog(){return clone(current().log);}
 function interactionView(){const state=current().interaction;if(state===undefined)return null;const v=I.view(p,state);
  for(const t of v.traceOrder)t.name=translate('interaction/trace',t.id,'name',t.name);
  for(const [kind,items] of [['evidence',v.evidence],['record',v.records],['note',v.notes]])for(const item of items){
   item.title=translate('interaction/'+kind,item.id,'title',item.title);if(Object.hasOwn(item,'text'))item.text=translate('interaction/'+kind,item.id,'text',item.text);
  }
  return v;}
 const dialogueCache=new WeakMap();
 function dialogueAt(pos){
  const pg=scenes.get(pos.scene).pages[pos.index];if(!pg||pos.ended)return null;
  if(!dialogueCache.has(pos))dialogueCache.set(pos,pos.interaction!==undefined?I.resolveDialogue(p,pos.interaction,pg.id):{page:pg.id,speaker:pg.speaker??null,text:pg.text,tone:null,variant:null});
  return dialogueCache.get(pos);
 }
 function displayDialogue(d){return d?{...d,text:d.variant?translate('interaction/dialogue-variant',d.variant,'text',d.text):translate('page',d.page,'text',d.text)}:null;}
 function dialogue(){return displayDialogue(dialogueAt(current()));}
 function backlog(){
  const out=[];
  for(let visit=0;visit<history.length;visit++){
   const pos=history[visit],d=displayDialogue(dialogueAt(pos));if(!d)continue;
   const line={visit,scene:pos.scene,sceneTitle:translate('scene',pos.scene,'title',scenes.get(pos.scene).title),page:d.page,speaker:d.speaker,speakerName:d.speaker?characterName(d.speaker):'旁白',text:d.text,tone:d.tone,variant:d.variant};
   const prior=out[out.length-1];
   if(dynamic&&route[visit-1]?.type==='interaction'&&prior&&prior.scene===line.scene&&prior.page===line.page&&prior.variant===line.variant&&prior.text===line.text)out[out.length-1]=line;
   else out.push(line);
  }
  return out;
 }
 function direction(){const pos=current();return {durationMs:pos.timeline?.durationMs??0,active:!!pos.timeline};}
 function directionAt(ms=0){const pos=current();return pos.timeline?D.sample(pos.timeline,ms):clone(pos.stage);}
 function permissions(){const pos=current(),pg=scenes.get(pos.scene)?.pages[pos.index];return dynamic&&!pos.ended&&pg?[...(permissionIndex.get(pg.id)||[])]:[];}
 function moveCommand(pos,cmd){
  const c=P.normalizeCommand(cmd);
  if(c.type==='advance')return {position:move(pos,c.choice),result:null};
  if(!dynamic)throw Error('此專案未啟用玩家直接互動。');
  const moved=P.applyInteraction(p,pos,c);
  // Interaction is on the same page; retain stage/timeline exactly, but do not
  // mislabel previous authored RPG actions as new actions in this step.
  return {position:{...moved.position,log:[]},result:moved.result};
 }
 function pushCommand(cmd){
  const normalized=P.normalizeCommand(cmd);
  if(route.length>=MAX_STEPS)throw Error('路線記錄已達 '+MAX_STEPS+' 步，請儲存或重新開始。');
  const size=utf8Length(JSON.stringify(normalized)),bytes=size+(route.length?1:0);
  if(envelopeOverhead+routeBytes+bytes>MAX_SAVE_BYTES)throw Error('玩家指令存檔容量已達上限。');
  const next=moveCommand(current(),normalized);route.push(normalized);history.push(next.position);commandSizes.push(size);routeBytes+=bytes;return {position:snapshot(),result:clone(next.result)};
 }
 function advance(choice=null){
  if(dynamic)return pushCommand({type:'advance',choice}).position;
  if(choice!==null&&typeof choice!=='string')throw Error('選項 ID 無效。');
  if(route.length>=MAX_STEPS)throw Error('路線記錄已達 '+MAX_STEPS+' 步，請儲存或重新開始。');
  const pos=move(current(),choice);route.push(choice);history.push(pos);return snapshot();
 }
 function interact(action){if(!dynamic)throw Error('此專案未啟用玩家直接互動。');return pushCommand({type:'interaction',action});}
 function rollback(){if(route.length){if(dynamic)routeBytes-=commandSizes.pop()+(route.length>1?1:0);route.pop();history.pop();}return snapshot();}
 function restart(){route=[];history=[initial()];routeBytes=2;commandSizes=[];return snapshot();}
 function options(){const pos=current(),s=scenes.get(pos.scene);return pos.ended||pos.index<s.pages.length?[]:s.choices.filter(c=>eligible(pos,c)).map(c=>({id:c.id,label:translate('choice',c.id,'label',c.label)}));}
 function view(){
  const pos=current(),s=scenes.get(pos.scene),pg=s.pages[pos.index];
  if(pos.ended)return {kind:'ended',scene:translate('scene',s.id,'title',s.title)};
  if(pg){const line=dialogue();return {kind:'page',scene:translate('scene',s.id,'title',s.title),speaker:line.speaker?characterName(line.speaker):'旁白',text:line.text};}
  if(s.choices.length)return {kind:'choice',scene:translate('scene',s.id,'title',s.title),choices:options()};
  return {kind:s.next?'continue':'end',scene:translate('scene',s.id,'title',s.title)};
 }
 function serialize(){
  return dynamic?P.writeSave(route,saveMeta):JSON.stringify({format:'uge-web-save',saveVersion:1,project:p.id,revision:fingerprint,route});
 }
 function load(raw){
  if(dynamic){
   const candidate=P.readSave(raw,saveMeta),nextHistory=[initial()],sizes=[];
   let size=2;
   for(let i=0;i<candidate.length;i++){const cmd=candidate[i],n=utf8Length(JSON.stringify(cmd));size+=n+(i?1:0);sizes.push(n);nextHistory.push(moveCommand(nextHistory[nextHistory.length-1],cmd).position);}
   if(envelopeOverhead+size>MAX_SAVE_BYTES)throw Error('玩家指令存檔容量已達上限。');
   route=candidate;history=nextHistory;commandSizes=sizes;routeBytes=size;return snapshot();
  }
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
 return {availableLocales,setLocale,locale:()=>locale,translate,title:()=>translate('project',p.id,'title',p.title),snapshot,advance,interact,permissions,hasPlayerCommands:dynamic,rollback,restart,options,view,serialize,load,direction,directionAt,rpgState,rpgLog,interactionView,dialogue,backlog,route:()=>dynamic?clone(route):route.slice(),routeLength:()=>route.length,canRollback:()=>route.length>0,revision:fingerprint,projectId:p.id};
}
function createRuntime(p,options={}){const result=preflight(p,options);if(result.errors.length)throw Error(result.errors.join('\n'));return portableRuntime(p,D.portableRuntime(),R.portableRuntime(),I.portableRuntime(),P.portableRuntime(null,I.portableRuntime()),mediaRevision(mediaCheck(p,options).normalized),localeCheck(p,options));}

function playDocument(portableRuntime,portableDirection,portableRpg,portableInteraction,portableCommands){
 'use strict';
 const p=JSON.parse(document.getElementById('uge-project').textContent);
 const embedded=JSON.parse(document.getElementById('uge-media').textContent);
 const media=new Map(embedded.files.map(m=>[m.id,'data:'+m.mime+';base64,'+m.base64]));
 const R=portableRpg(),I=portableInteraction(),player=portableRuntime(p,portableDirection(),R,I,portableCommands(null,I),embedded.revision,JSON.parse(document.getElementById('uge-locales').textContent)),$=id=>document.getElementById(id);
 const hasVisual=p.scenes.some(s=>s.pages.some(pg=>pg.cues.some(c=>['sprite.set','sprite.remove','camera.set','transition'].includes(c.type))));
 const hasAudio=p.scenes.some(s=>s.pages.some(pg=>pg.cues.some(c=>c.type.startsWith('audio.'))));
 $('stage').hidden=!hasVisual;$('audio-toggle').hidden=!hasAudio;
 document.title=p.title;
 $('game-title').textContent=p.title;
 const status=(text,bad=false)=>{$('status').textContent=text;$('status').classList.toggle('bad',bad);};
 function button(text,action){const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',action);return b;}
 const defaults=Object.freeze({textSpeed:0,autoDelayMs:1200,skipDelayMs:100,masterVolume:1,musicVolume:1,ambienceVolume:1,soundVolume:1,voiceVolume:1,reducedMotion:false,highContrast:false,fontScale:1});
 const prefKey='uge-web-reader-pref:'+player.projectId,prefKeys=Object.keys(defaults);
 const number=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
 function validPrefs(x){
  if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==prefKeys.length||prefKeys.some(k=>!Object.hasOwn(x,k)))return false;
  return Number.isSafeInteger(x.textSpeed)&&number(x.textSpeed,0,240)&&Number.isSafeInteger(x.autoDelayMs)&&number(x.autoDelayMs,0,10000)&&Number.isSafeInteger(x.skipDelayMs)&&number(x.skipDelayMs,0,3000)&&
   ['masterVolume','musicVolume','ambienceVolume','soundVolume','voiceVolume'].every(k=>number(x[k],0,1))&&typeof x.reducedMotion==='boolean'&&typeof x.highContrast==='boolean'&&number(x.fontScale,.75,2);
 }
 let prefs={...defaults},prefNotice='';
 try{const raw=localStorage.getItem(prefKey);if(raw!==null){if(raw.length>16384)throw Error('偏好資料過大');const saved=JSON.parse(raw);if(!saved||Object.keys(saved).length!==3||saved.format!=='uge-web-reader-preferences'||saved.version!==1||!validPrefs(saved.preferences))throw Error('偏好格式不符');prefs={...saved.preferences};}}catch(e){prefNotice='本機閱讀偏好未載入，使用預設設定。';}
 let readerMode='manual',readerChars=[],readerUnits=0,readerDwell=0,readerLine=null,readerFrame=0,readerLast=null,readerFraction=0,readerAnnouncement='',readerLogKey=0;
 const readPages=new Set(),keyFor=line=>line?(player.locale()?player.locale()+':':'')+line.page+(line.variant?':'+line.variant:''):null;
 const readerComplete=()=>readerUnits>=readerChars.length*1000;
 function markRead(){if(readerLine&&readerComplete())readPages.add(keyFor(readerLine));}
 function revealLine(){readerUnits=readerChars.length*1000;readerDwell=0;markRead();}
 function readerEnter(fully=false,restore=false){
  const view=player.view();readerLine=player.dialogue();readerChars=readerLine?Array.from(readerLine.text):[];readerUnits=0;readerDwell=0;readerAnnouncement='';readerLogKey++;
  if(restore){for(const line of player.backlog())if(line.visit<player.routeLength())readPages.add(keyFor(line));}
  const known=readerLine&&readPages.has(keyFor(readerLine));
  if(player.permissions().length||view.kind==='ended'||readerMode==='skipRead'&&(view.kind==='choice'||readerLine&&!known))readerMode='manual';
  if(readerLine&&(fully||prefs.textSpeed===0||prefs.reducedMotion||readerMode==='skipRead'&&known))revealLine();
  else markRead();
 }
 function currentReaderText(){return readerChars.slice(0,Math.floor(readerUnits/1000)).join('');}
 function renderReaderText(){
  const view=player.view();
  if(view.kind==='page'){
   const text=currentReaderText();if($('body').textContent!==text)$('body').textContent=text;
   if(readerComplete()&&!readerAnnouncement){readerAnnouncement=player.routeLength()+':'+keyFor(readerLine);$('reader-live').textContent=view.speaker+'：'+view.text;}
  }else{
   if(!readerAnnouncement){readerAnnouncement=view.kind+':'+player.routeLength();$('reader-live').textContent=view.kind==='choice'?'請選擇':view.kind==='ended'?'故事已結束。':'';}
  }
  $('reader-reveal').disabled=view.kind!=='page'||readerComplete();
  $('reader-auto').disabled=view.kind==='ended'||player.permissions().length>0;$('reader-skip').disabled=view.kind==='ended'||player.permissions().length>0;
  $('reader-auto').setAttribute('aria-pressed',String(readerMode==='auto'));$('reader-skip').setAttribute('aria-pressed',String(readerMode==='skipRead'));$('reader-stop').disabled=readerMode==='manual';
  const mode=readerMode==='auto'?'自動播放':readerMode==='skipRead'?'跳過已讀':'手動';
  if($('reader-mode').textContent!==mode)$('reader-mode').textContent=mode;
  renderBacklog();
 }
 function renderBacklog(){
  if(!$('reader-backlog').open)return;
  const count=player.routeLength(),key=count+':'+readerLogKey;
  if($('reader-log').dataset.rendered===key){
   // Active typing changes only the current line; do not reconstruct the
   // whole (potentially long) active route on every glyph.
   if(readerLine){const last=$('reader-log').lastElementChild?.querySelector('p'),text=currentReaderText();if(last&&last.textContent!==text)last.textContent=text;}
   return;
  }
  $('reader-log').dataset.rendered=key;
  const entries=player.backlog(),nodes=entries.map(line=>{
   const li=document.createElement('li');li.dataset.page=line.page;li.dataset.variant=line.variant??'';
   const head=document.createElement('small');head.textContent=line.sceneTitle+' · '+line.speakerName;
   const text=document.createElement('p');text.textContent=line.visit===count?currentReaderText():line.text;li.append(head,text);return li;
  });
  $('reader-log').replaceChildren(...nodes);
 }
 function modeTo(mode){
  const view=player.view();readerMode=mode;readerDwell=0;
  if(player.permissions().length||view.kind==='ended'||mode==='skipRead'&&(view.kind==='choice'||readerLine&&!readPages.has(keyFor(readerLine))))readerMode='manual';
  if(readerMode==='skipRead'&&readerLine)revealLine();
  renderReaderText();
 }
 function updatePrefs(patch){
  const next={...prefs,...patch};if(!validPrefs(next))throw Error('閱讀設定值無效');
  prefs=next;$('reader-scope').style.setProperty('--reader-scale',String(prefs.fontScale));document.documentElement.dataset.highContrast=String(prefs.highContrast);
  if(readerLine&&(prefs.textSpeed===0||prefs.reducedMotion))revealLine();
  readerDwell=Math.min(readerDwell,readerMode==='skipRead'?prefs.skipDelayMs:prefs.autoDelayMs);
  for(const k of prefKeys){const input=$('reader-pref-'+k);if(input.type==='checkbox')input.checked=prefs[k];else if(Number(input.value)!==prefs[k])input.value=String(prefs[k]);}
  renderReaderText();
  if(lastState){if(hasVisual)showVisual(prefs.reducedMotion?player.directionAt(player.direction().durationMs):lastState);showAudio(lastState,false);}
 }
 function advanceRead(action=null){
  const view=player.view();
  if(view.kind==='page'&&!readerComplete()&&action===null){revealLine();renderReaderText();return;}
  act(()=>player.advance(action));
 }
 function readerTick(now){
  if(readerLast===null||document.hidden){readerLast=now;readerFraction=0;readerFrame=requestAnimationFrame(readerTick);return;}
  const delta=Math.max(0,now-readerLast)+readerFraction,ms=Math.min(60000,Math.floor(delta));readerFraction=delta-Math.floor(delta);readerLast=now;
  if(readerMode==='manual'&&readerComplete()){readerFrame=requestAnimationFrame(readerTick);return;}
  let remaining=ms;
  if(readerLine&&!readerComplete()){
   if(prefs.textSpeed===0||prefs.reducedMotion)revealLine();
   else{
    const need=Math.ceil((readerChars.length*1000-readerUnits)/prefs.textSpeed),used=Math.min(remaining,need);
    const before=readerUnits;readerUnits=Math.min(readerChars.length*1000,readerUnits+used*prefs.textSpeed);remaining-=used;
    markRead();if(Math.floor(before/1000)!==Math.floor(readerUnits/1000))renderReaderText();
   }
  }
  const view=player.view();
  // Auto waits authored stage completion. Skip-read intentionally accelerates
  // read text; neither mode selects decisions. Process at most one move/frame.
  if(readerMode!=='manual'&&readerComplete()&&view.kind!=='choice'&&view.kind!=='ended'){
   const delay=readerMode==='skipRead'?prefs.skipDelayMs:prefs.autoDelayMs;
   readerDwell=Math.min(delay,readerDwell+remaining);
   const stageReady=readerMode==='skipRead'||!hasVisual&&!hasAudio||elapsed>=player.direction().durationMs;
   if(readerDwell>=delay&&stageReady)advanceRead();
  }
  readerFrame=requestAnimationFrame(readerTick);
 }
 function readerKeyboard(e){
  if(e.defaultPrevented||e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
  for(let x=e.target;x;x=x.parentElement){
   if(/^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/i.test(x.tagName||'')||x.isContentEditable||['textbox','combobox','slider','spinbutton','button','link','listbox'].includes(x.getAttribute?.('role')))return;
   if(x===$('reader-scope'))break;
  }
  const kind=player.view().kind;let fn;
  if(['Enter',' ','Spacebar','ArrowRight','PageDown'].includes(e.key)&&['page','continue','end'].includes(kind))fn=()=>advanceRead();
  else if(['ArrowLeft','Backspace','PageUp'].includes(e.key)&&player.canRollback())fn=()=>rollbackRead();
  else if(e.key==='Escape'&&readerMode!=='manual')fn=()=>modeTo('manual');
  if(fn){e.preventDefault();e.stopPropagation();fn();}
 }
 $('reader-scope').addEventListener('keydown',readerKeyboard);
 $('reader-reveal').addEventListener('click',()=>{revealLine();renderReaderText();});
 $('reader-auto').addEventListener('click',()=>modeTo(readerMode==='auto'?'manual':'auto'));
 $('reader-skip').addEventListener('click',()=>modeTo(readerMode==='skipRead'?'manual':'skipRead'));
 $('reader-stop').addEventListener('click',()=>modeTo('manual'));
 $('reader-backlog').addEventListener('toggle',()=>{readerLogKey++;if($('reader-backlog').open)modeTo('manual');renderBacklog();});
 $('reader-settings').addEventListener('toggle',()=>{if($('reader-settings').open)modeTo('manual');});
 for(const k of prefKeys){
  const input=$('reader-pref-'+k);input.addEventListener('input',()=>{try{updatePrefs({[k]:input.type==='checkbox'?input.checked:Number(input.value)});$('reader-pref-status').textContent='';}catch(e){$('reader-pref-status').textContent=e.message;}});
 }
 $('reader-save-prefs').addEventListener('click',()=>{try{const raw=JSON.stringify({format:'uge-web-reader-preferences',version:1,preferences:prefs});localStorage.setItem(prefKey,raw);if(localStorage.getItem(prefKey)!==raw)throw Error('本機偏好核對失敗');$('reader-pref-status').textContent='閱讀偏好已儲存。';}catch(e){$('reader-pref-status').textContent='無法儲存本機閱讀偏好。';}});
 document.addEventListener('visibilitychange',()=>{readerLast=null;readerFraction=0;});
 const visual={$world:$('world'),$overlay:$('overlay'),slots:new Map()};
 const failures=new Set(),mediaWarning=(text)=>{failures.add(text);$('media-status').textContent=[...failures].join('；');};
 let enabled=false,lastState=null,frame=0,generation=0,startTime=0,elapsed=0;
 function showVisual(state){
  const camera=state.camera;
  visual.$world.style.transform='translate('+((0.5-camera.x)*100*camera.zoom)+'%, '+((0.5-camera.y)*100*camera.zoom)+'%) scale('+camera.zoom+')';
  const seen=new Set();
  for(const s of state.sprites){
   seen.add(s.slot);let v=visual.slots.get(s.slot);
   if(!v){const box=document.createElement('div'),img=document.createElement('img');box.className='sprite';img.alt='';img.draggable=false;box.append(img);visual.$world.append(box);v={box,img,asset:null};visual.slots.set(s.slot,v);}
   if(v.asset!==s.asset){v.asset=s.asset;v.img.onerror=()=>mediaWarning('無法解碼圖像素材 '+s.asset);v.img.src=media.get(s.asset);}
   const back=s.role==='background',expression=s.role==='expression';
   Object.assign(v.box.style,{left:(s.x*100)+'%',top:(s.y*100)+'%',width:back?'100%':expression?'32%':'50%',height:back?'100%':expression?'45%':'88%',opacity:String(s.opacity),zIndex:String(s.layer),transform:'translate(-50%, '+(back?'-50%':'-100%')+') scale('+s.scale+')',transformOrigin:back?'50% 50%':'50% 100%'});
   v.img.style.objectFit=back?'cover':'contain';v.img.style.objectPosition=back?'center':'bottom center';
  }
  for(const [slot,v] of visual.slots)if(!seen.has(slot)){v.box.remove();visual.slots.delete(slot);}
  visual.$overlay.style.backgroundColor=state.transition?.color??'transparent';visual.$overlay.style.opacity=String(state.transition?.opacity??0);
 }
 const channels=['bgm','ambience','sfx','voice'],audio=new Map();
 function syncTime(track,force=false){
  const el=track.node;
  if(!enabled||!track.asset||!Number.isFinite(el.duration)||el.duration<=0)return;
  const raw=Math.max(0,track.desired),time=el.loop?raw%el.duration:Math.min(raw,el.duration);
  if(!el.loop&&raw>=el.duration){el.pause();return;}
  if(force||Math.abs(el.currentTime-time)>0.75){try{el.currentTime=time;}catch(e){mediaWarning('無法定位音訊 '+track.asset);}}
 }
 function tryPlay(track){
  const el=track.node;
  if(!enabled||!track.asset||track.pending||track.blocked||!el.paused||(!el.loop&&Number.isFinite(el.duration)&&track.desired>=el.duration))return;
  track.pending=true;
  const seq=track.sequence,asset=track.asset;
  el.play().catch(e=>{if(seq===track.sequence&&asset===track.asset&&enabled&&e.name!=='AbortError'){track.blocked=true;mediaWarning('音訊播放受阻 '+asset+'（可重新啟用聲音）');}}).finally(()=>{if(seq===track.sequence)track.pending=false;});
 }
 function showAudio(state,force=false,ms=elapsed){
  if(!hasAudio)return;
  for(const channel of channels){
   let track=audio.get(channel);
   if(!track){const node=document.createElement('audio');node.preload='metadata';node.hidden=true;node.dataset.channel=channel;
    track={node,asset:null,desired:0,sampleMs:0,pending:false,blocked:false,sequence:0};
    node.addEventListener('loadedmetadata',()=>{syncTime(track,true);tryPlay(track);});
    node.addEventListener('error',()=>{if(track.asset){track.blocked=true;mediaWarning('無法解碼音訊素材 '+track.asset);}});
    $('audio-tracks').append(node);audio.set(channel,track);}
   const data=state.audio[channel],el=track.node,desired=data.elapsedMs/1000,changed=track.asset!==data.asset,rewound=desired+0.002<track.desired+Math.max(0,(ms-track.sampleMs)/1000);
   if(changed){el.pause();track.sequence++;track.pending=false;track.blocked=false;track.asset=data.asset;track.desired=desired;if(data.asset)el.src=media.get(data.asset);else {el.removeAttribute('src');el.load();}}
   track.desired=desired;track.sampleMs=ms;const factor={bgm:prefs.musicVolume,ambience:prefs.ambienceVolume,sfx:prefs.soundVolume,voice:prefs.voiceVolume}[channel];el.volume=Math.max(0,Math.min(1,data.volume*prefs.masterVolume*factor));el.loop=data.loop;
   if(!enabled||!data.asset){el.pause();continue;}
   syncTime(track,force||changed||rewound);
   tryPlay(track);
  }
 }
 function showStage(ms,force=false){lastState=player.directionAt(ms);if(hasVisual)showVisual(prefs.reducedMotion?player.directionAt(player.direction().durationMs):lastState);showAudio(lastState,force,ms);}
 function beginStage(){
  if(!hasVisual&&!hasAudio)return;
  cancelAnimationFrame(frame);frame=0;const serial=++generation;startTime=performance.now();elapsed=0;
  showStage(0,true);const duration=player.direction().durationMs;
  function tick(now){if(serial!==generation)return;elapsed=Math.min(duration,Math.max(0,now-startTime));showStage(elapsed);if(elapsed<duration)frame=requestAnimationFrame(tick);}
  if(duration>0)frame=requestAnimationFrame(tick);
 }
 $('audio-toggle').addEventListener('click',()=>{
  enabled=!enabled;
  $('audio-toggle').textContent=enabled?'關閉聲音':'啟用聲音';$('audio-toggle').setAttribute('aria-pressed',String(enabled));
  if(enabled){for(const track of audio.values())track.blocked=false;if(lastState)showAudio(lastState,true);}
  else for(const track of audio.values())track.node.pause();
 });
 function act(fn,fully=false,stop=false,restartStage=true){try{fn();if(stop)readerMode='manual';readerEnter(fully);render();if(restartStage)beginStage();status('');}catch(e){modeTo('manual');status(e.message,true);}}
 const names=(list)=>new Map(list.map(x=>[x.id,x.name]));
 const charNames=names(p.characters),assetMap=new Map(p.assets.map(a=>[a.id,a])),tableMap=new Map(p.tables.map(t=>[t.id,t]));
 const rpgDefs=p.rpg,actorMap=new Map((rpgDefs?.actors??[]).map(a=>[a.id,a])),itemNames=names(rpgDefs?.items??[]),statNames=names(rpgDefs?.stats??[]),locationNames=names(rpgDefs?.locations??[]),skillNames=names(rpgDefs?.skills??[]);
 const displayCharacter=id=>player.translate('character',id,'name',charNames.get(id)??id);
 const actorName=id=>actorMap.get(id)?.character?displayCharacter(actorMap.get(id).character):id;
 const itemName=id=>player.translate('rpg/item',id,'name',itemNames.get(id)??id);
 const locName=id=>player.translate('rpg/location',id,'name',locationNames.get(id)??id);
 function make(tag,text){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;}
 function addOption(select,id,label){const opt=make('option',label);opt.value=id;select.append(opt);}
 $('rpg-panel').hidden=!rpgDefs;
 if(rpgDefs)for(const a of rpgDefs.actors)addOption($('rpg-actor-select'),a.id,actorName(a.id)+' ('+a.id+')');
 function dataLine(parent,label,value){parent.append(make('dt',label),make('dd',String(value)));}
 const listText=(obj,label)=>Object.entries(obj).map(([k,v])=>label(k,v)).join('、')||'無';
 function rpgActionLine(entry){
  const a=entry.action,r=entry.result,who=a.actor?actorName(a.actor)+'：':'',prefix=who;
  switch(a.type){
  case 'equip':return prefix+'裝備 '+itemName(a.item)+'（'+r.slot+'）';
  case 'unequip':return prefix+'卸下 '+itemName(r.item);
  case 'consume':return prefix+'使用 '+itemName(a.item)+'；'+listText(r.stats,(k,v)=>player.translate('rpg/stat',k,'name',statNames.get(k)??k)+' '+v);
  case 'trade':return prefix+(a.direction==='buy'?'購入 ':'出售 ')+itemName(a.item)+' × '+a.quantity+'；金額 '+r.total;
  case 'check':return prefix+'檢定 '+player.translate('rpg/stat',a.stat,'name',statNames.get(a.stat)??a.stat)+'；擲骰 '+r.roll+'，總值 '+r.total+' / 難度 '+a.difficulty+'，'+(r.success?'成功':'失敗');
  case 'wait':return prefix+'經過 '+a.minutes+' 分鐘';
  case 'travel':return prefix+'抵達 '+locName(r.location);
  case 'combat_start':return prefix+'戰鬥開始，先行 '+actorName(r.actor);
  case 'attack':return prefix+'攻擊 '+actorName(a.target)+'（'+player.translate('rpg/skill',a.skill,'name',skillNames.get(a.skill)??a.skill)+'）：'+(r.hit?'命中，傷害 '+r.damage:'未命中')+'；剩餘 HP '+r.remainingHp;
  case 'pass':return prefix+'略過回合';
  default:throw Error('無法呈現未知 RPG 動作：'+a.type);
  }
 }
 const logPageSize=40;let logPage=0;
 function renderRpg(resetLog=false){
  if(!rpgDefs)return;
  const state=player.rpgState();if(!state)return;
  const min=state.time%1440;
  $('rpg-clock').textContent='第 '+(Math.floor(state.time/1440)+1)+' 天　'+String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0')+'（累計 '+state.time+' 分鐘）';
  const combat=state.combat;
  $('rpg-combat').textContent=!combat?'未進行戰鬥':combat.winner===null?'第 '+combat.round+' 回合｜目前行動：'+actorName(combat.order[combat.turn])+'｜隊伍 '+combat.teams.map(t=>t.map(actorName).join('、')).join(' 對 '):'戰鬥結束｜獲勝隊伍：'+combat.teams[combat.winner].map(actorName).join('、');
  const details=$('rpg-actor-details');details.replaceChildren();
  const actorId=$('rpg-actor-select').value;
  if(actorId){
   const actor=R.describeActor(p,state,actorId);
   dataLine(details,'所在地',locName(actor.location));dataLine(details,'金幣',actor.coins);
   dataLine(details,'道具',listText(actor.items,(k,v)=>itemName(k)+' × '+v));
   dataLine(details,'裝備',listText(actor.equipment,(k,v)=>k+'：'+itemName(v)));
   for(const def of rpgDefs.stats){const actual=actor.stats[def.id],base=actor.baseStats[def.id];dataLine(details,player.translate('rpg/stat',def.id,'name',def.name),actual===base?actual:actual+'（基礎 '+base+'）');}
  }else dataLine(details,'角色','無');
  const entries=player.rpgLog(),totalPages=Math.max(1,Math.ceil(entries.length/logPageSize));
  if(resetLog)logPage=0;logPage=Math.min(logPage,totalPages-1);
  $('rpg-log').replaceChildren(...entries.slice(logPage*logPageSize,(logPage+1)*logPageSize).map(e=>make('li',rpgActionLine(e))));
  $('rpg-log-caption').textContent=entries.length?'本步 RPG 動作：'+entries.length+' 筆（第 '+(logPage+1)+' / '+totalPages+' 頁）':'本步沒有 RPG 動作';
  $('rpg-log-prev').disabled=logPage===0;$('rpg-log-next').disabled=logPage>=totalPages-1;
 }
 $('rpg-actor-select').addEventListener('change',()=>renderRpg());
 $('rpg-log-prev').addEventListener('click',()=>{logPage--;renderRpg();});
 $('rpg-log-next').addEventListener('click',()=>{logPage++;renderRpg();});
 $('catalog-panel').hidden=p.tables.length===0;
 for(const table of p.tables)addOption($('catalog-select'),table.id,table.name+' ('+table.id+')');
 const catalogPageSize=25;let catalogPage=0;
 function cellText(col,value){
  if(value===null||value===undefined)return '—';
  switch(col.type){
   case 'bool':return value?'是':'否';
   case 'asset':{const a=assetMap.get(value);return a?a.name+' ('+a.id+'，'+a.status+')':String(value);}
   case 'character':return displayCharacter(value)+' ('+value+')';
   case 'row':return (tableMap.get(col.table)?.name??col.table)+' / '+value;
   default:return String(value);
  }
 }
 function renderCatalog(){
  if(!p.tables.length)return;
  const table=tableMap.get($('catalog-select').value),target=$('catalog-table');
  const pages=Math.max(1,Math.ceil(table.rows.length/catalogPageSize));catalogPage=Math.max(0,Math.min(catalogPage,pages-1));
  const header=make('tr');header.append(make('th','列 ID'));
  for(const col of table.columns)header.append(make('th',col.name+'（'+col.type+'）'));
  const head=make('thead');head.append(header);const body=make('tbody');
  for(const row of table.rows.slice(catalogPage*catalogPageSize,(catalogPage+1)*catalogPageSize)){const tr=make('tr'),id=make('th',row.id);id.scope='row';tr.append(id);for(const col of table.columns)tr.append(make('td',cellText(col,row.values[col.id])));body.append(tr);}
  target.replaceChildren(head,body);
  $('catalog-caption').textContent=table.rows.length+' 列 · 第 '+(catalogPage+1)+' / '+pages+' 頁';
  $('catalog-prev').disabled=catalogPage===0;$('catalog-next').disabled=catalogPage===pages-1;
 }
 $('catalog-select').addEventListener('change',()=>{catalogPage=0;renderCatalog();});
 $('catalog-prev').addEventListener('click',()=>{catalogPage--;renderCatalog();});
 $('catalog-next').addEventListener('click',()=>{catalogPage++;renderCatalog();});
 renderCatalog();
 $('interaction-panel').hidden=!p.interaction;
 function visibleList(target,items,renderItem){
  const box=$(target);box.replaceChildren();
  if(!items.length){box.append(make('p','目前沒有資料。'));return;}
  for(const item of items)box.append(renderItem(item));
 }
 function card(title,text,meta=null){
  const item=make('article');item.className='interaction-card';item.append(make('h4',title));
  if(meta!==null)item.append(make('small',meta));
  if(text!==undefined)item.append(make('p',text));
  return item;
 }
 function performInteraction(action){
  try{
   const before=player.dialogue(),result=player.interact(action);
   const after=player.dialogue();readerMode='manual';readerDwell=0;readerLogKey++;
   if(before?.variant!==after?.variant||before?.text!==after?.text)readerEnter(true);
   render();status('已執行本頁互動。');
   return result;
  }catch(error){modeTo('manual');status(error.message,true);return null;}
 }
 const commandUI={};
 if(player.hasPlayerCommands){
  const host=$('player-command-panel');
  host.append(make('h3','本頁可操作的終端與手記'),make('p','只有作者授權的操作會寫入可回退的遊戲路線。'));
  const input=(group,id,title,max,multi=false)=>{const label=make('label',title),field=make(multi?'textarea':'input');field.id=id;if(!multi)field.type='text';field.maxLength=max;label.htmlFor=id;label.append(field);group.append(label);return field;};
  const group=(id)=>{const node=make('div');node.id=id;node.className='player-command-group';host.append(node);return node;};
  const search=group('player-search-group');commandUI.search=search;
  commandUI.query=input(search,'player-search-query','檢索詞（1–8 個控制詞彙）',512);
  commandUI.searchButton=button('搜尋檔案',()=>performInteraction({type:'search',query:commandUI.query.value}));commandUI.searchButton.id='player-search-button';search.append(commandUI.searchButton);
  const read=group('player-read-group');commandUI.read=read;
  const readLabel=make('label','已找到的檔案');readLabel.htmlFor='player-record-select';commandUI.records=make('select');commandUI.records.id='player-record-select';readLabel.append(commandUI.records);read.append(readLabel);
  commandUI.readButton=button('閱讀所選檔案',()=>performInteraction({type:'read_record',record:commandUI.records.value}));commandUI.readButton.id='player-read-button';read.append(commandUI.readButton);
  const write=group('player-write-group');commandUI.write=write;
  commandUI.noteTitle=input(write,'player-note-title','新手記標題',256);commandUI.noteText=input(write,'player-note-text','新手記正文',4096,true);
  commandUI.writeButton=button('撰寫手記',()=>{
   const ids=new Set(player.interactionView().journal.map(n=>n.id));let n=1;while(ids.has('player_note_'+n))n++;
   if(performInteraction({type:'write_note',note:'player_note_'+n,title:commandUI.noteTitle.value,text:commandUI.noteText.value})){commandUI.noteTitle.value='';commandUI.noteText.value='';}
  });commandUI.writeButton.id='player-write-button';write.append(commandUI.writeButton);
  const revise=group('player-revise-group');commandUI.revise=revise;
  const reviseLabel=make('label','選擇既有手記');reviseLabel.htmlFor='player-revise-select';commandUI.notes=make('select');commandUI.notes.id='player-revise-select';reviseLabel.append(commandUI.notes);revise.append(reviseLabel);
  commandUI.reviseTitle=input(revise,'player-revise-title','修訂標題',256);commandUI.reviseText=input(revise,'player-revise-text','修訂正文',4096,true);
  commandUI.loadNote=()=>{const note=player.interactionView()?.journal.find(x=>x.id===commandUI.notes.value);commandUI.reviseTitle.value=note?.title??'';commandUI.reviseText.value=note?.text??'';};
  commandUI.notes.addEventListener('change',commandUI.loadNote);
  commandUI.reviseButton=button('修訂手記',()=>performInteraction({type:'revise_note',note:commandUI.notes.value,title:commandUI.reviseTitle.value,text:commandUI.reviseText.value}));commandUI.reviseButton.id='player-revise-button';revise.append(commandUI.reviseButton);
 }
 function renderPlayerCommands(view){
  const permitted=player.permissions(),host=$('player-command-panel');host.hidden=!permitted.length;
  if(!player.hasPlayerCommands)return;
  const enable=(group,action,btn)=>{group.hidden=!permitted.includes(action);for(const field of group.querySelectorAll('input,textarea,select,button'))field.disabled=group.hidden;return !group.hidden;};
  enable(commandUI.search,'search');const mayRead=enable(commandUI.read,'read_record');enable(commandUI.write,'write_note');const mayRevise=enable(commandUI.revise,'revise_note');
  const oldRecord=commandUI.records.value;commandUI.records.replaceChildren();for(const r of view.records)addOption(commandUI.records,r.id,r.title+(r.read?'（已閱讀）':'（已找到）'));
  if(view.records.some(r=>r.id===oldRecord))commandUI.records.value=oldRecord;commandUI.readButton.disabled=!mayRead||!view.records.length;
  const oldNote=commandUI.notes.value;commandUI.notes.replaceChildren();for(const n of view.journal)addOption(commandUI.notes,n.id,n.title);
  if(view.journal.some(n=>n.id===oldNote))commandUI.notes.value=oldNote;
  commandUI.reviseButton.disabled=!mayRevise||!view.journal.length;commandUI.loadNote();
 }
 function renderInteraction(){
  if(!p.interaction)return;
  // Only the portable view projection enters the UI. In particular never
  // inspect raw flags, raw interaction definitions, or unread record text.
  const view=player.interactionView();if(!view)return;
  visibleList('interaction-traces',view.traceOrder,(t)=>card(t.name,undefined,t.character===null?null:displayCharacter(t.character)));
  visibleList('interaction-tones',Object.entries(view.toneScores),([id,score])=>card(player.translate('interaction/tone',id,'name',p.interaction.tones.find(t=>t.id===id)?.name??id),String(score)));
  visibleList('interaction-evidence',view.evidence,(e)=>card(e.title,e.text,e.collected?'已收集':'已揭露'));
  visibleList('interaction-records',view.records,(r)=>card(r.title,r.read?r.text:undefined,r.read?'已閱讀':player.permissions().includes('read_record')?'已找到｜可在本頁閱讀':'已找到｜等待作者安排閱讀'));
  visibleList('interaction-notes',view.notes,(n)=>card(n.title,n.text));
  visibleList('interaction-journal',view.journal,(n)=>card(n.title,n.text));
  visibleList('interaction-queries',view.queries,(q)=>card(q.tokens.join(' '),undefined,'找到 '+q.records.length+' 筆紀錄'));renderPlayerCommands(view);
 }
 function render(){
  const view=player.view();$('location').textContent=view.scene;$('speaker').textContent=view.kind==='page'?view.speaker:'';
  $('body').textContent=view.kind==='page'?currentReaderText():view.kind==='ended'?'故事已結束。':'';
  const choiceFocused=$('choices').contains(document.activeElement);$('choices').replaceChildren();
  if(view.kind==='page')$('choices').append(button('下一頁',()=>advanceRead()));
  else if(view.kind==='continue')$('choices').append(button('繼續',()=>advanceRead()));
  else if(view.kind==='end')$('choices').append(button('結束',()=>advanceRead()));
  else if(view.kind==='choice'){
   if(!view.choices.length)$('body').textContent='目前沒有可選選項。';
   for(const opt of view.choices)$('choices').append(button(opt.label,()=>advanceRead(opt.id)));
  }
  if(choiceFocused)($('choices').firstElementChild||$('reader-scope')).focus();
  $('rollback').disabled=!player.canRollback();renderRpg(true);renderInteraction();renderReaderText();
 }
 const storageKey='uge-web-save:'+player.projectId+':'+player.revision;
 function rollbackRead(){const last=player.route().at(-1);act(()=>player.rollback(),true,true,last?.type!=='interaction');}
 $('rollback').addEventListener('click',rollbackRead);
 $('restart').addEventListener('click',()=>{if(!player.canRollback()||confirm('重新開始？請先儲存想保留的進度。'))act(()=>player.restart(),false,true);});
 $('save-file').addEventListener('click',()=>{try{const blob=new Blob([player.serialize()],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=player.projectId+'.uge-save.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);status('存檔已匯出。');}catch(e){status('無法匯出存檔：'+e.message,true);}});
 $('load-file').addEventListener('click',()=>{modeTo('manual');$('file').click();});
 $('file').addEventListener('change',async()=>{try{const f=$('file').files[0];if(!f)return;modeTo('manual');if(f.size>2*1024*1024)throw Error('存檔太大。');player.load(await f.text());readerMode='manual';readerEnter(true,true);render();beginStage();status('已載入存檔。');}catch(e){status('未載入存檔：'+e.message,true);}finally{$('file').value='';}});
 $('quick-save').addEventListener('click',()=>{try{localStorage.setItem(storageKey,player.serialize());status('已儲存於此瀏覽器。');}catch(e){status('此瀏覽器無法使用本機快存，請改用匯出存檔。',true);}});
 $('quick-load').addEventListener('click',()=>{try{const s=localStorage.getItem(storageKey);if(!s)throw Error('未找到相符的快存。');player.load(s);readerMode='manual';readerEnter(true,true);render();beginStage();status('已讀取快存。');}catch(e){status(e.message,true);}});
 const localeSelect=$('reader-locale'),availableLocales=player.availableLocales(),localePrefKey='uge-web-reader-locale:'+player.projectId;
 function renderLocale(){
  document.title=player.title();$('game-title').textContent=player.title();
  $('reader-scope').lang=player.locale()??'';$('game-title').lang=player.locale()??'';$('location').lang=player.locale()??'';
  for(const opt of $('rpg-actor-select').options)opt.textContent=actorName(opt.value)+' ('+opt.value+')';
  renderCatalog();
 }
 if(availableLocales.length){
  $('reader-locale-label').hidden=false;for(const l of availableLocales)addOption(localeSelect,l,l);
  try{const saved=localStorage.getItem(localePrefKey);if(availableLocales.includes(saved))player.setLocale(saved);}catch(_){}
  localeSelect.value=player.locale();renderLocale();
  localeSelect.addEventListener('change',()=>{
   try{const fields=commandUI.reviseTitle?[commandUI.reviseTitle,commandUI.reviseText].map(x=>x.value):null;
    player.setLocale(localeSelect.value);readerMode='manual';readerEnter(true);renderLocale();render();
    if(fields){commandUI.reviseTitle.value=fields[0];commandUI.reviseText.value=fields[1];}
    try{localStorage.setItem(localePrefKey,player.locale());}catch(_){}
   }catch(e){status(e.message,true);}
  });
 }
 readerEnter();updatePrefs({});$('reader-pref-status').textContent=prefNotice;render();beginStage();readerFrame=requestAnimationFrame(readerTick);
}
const safeJSON=p=>JSON.stringify(p).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
function compile(p,options={}){
 const result=preflight(p,options);if(result.errors.length)throw Error(result.errors.join('\n'));
 const content=safeJSON(p),normalized=mediaCheck(p,options).normalized,localeContent=safeJSON(localeCheck(p,options));
 const embedded=safeJSON({revision:mediaRevision(normalized),files:normalized.map(m=>({id:m.id,mime:m.mime,base64:base64(m.bytes)}))});
 const entropy=globalThis.crypto?.getRandomValues?globalThis.crypto.getRandomValues(new Uint8Array(18)):typeof module==='object'?require('node:crypto').randomBytes(18):null;
 if(!entropy)throw Error('此瀏覽器缺少安全隨機 API，無法生成 Web 安全腳本。');
 const nonce=base64(entropy);
 // Fixed CSP disallows network, external assets, form submissions and embeds.
 // Source scripts are fixed module logic; all project content is in inert JSON.
 return '<!doctype html>\n<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'nonce-'+nonce+'\'; script-src-attr \'none\'; style-src \'unsafe-inline\'; connect-src \'none\'; img-src data:; media-src data:; base-uri \'none\'; form-action \'none\'; object-src \'none\'"><title>Universal Game Editor Web Export</title><style>\n'+
 ':root{color-scheme:dark;font:18px system-ui,sans-serif;background:#141922;color:#edf0f3}*{box-sizing:border-box}body{margin:0;padding:1rem}main{max-width:54rem;margin:2rem auto;background:#202b39;border:1px solid #485766;border-radius:1rem;padding:clamp(1rem,4vw,2.5rem)}h1{font-size:clamp(1.3rem,4vw,2rem);margin:.3em 0}#location{color:#a9becb}#speaker{font-weight:700;color:#d8c3a0;white-space:pre-wrap}#body{font-size:clamp(1.1rem,2.6vw,1.35rem);line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;min-height:5rem}button{font:inherit;color:inherit;background:#304354;border:1px solid #94aab6;border-radius:.5rem;padding:.7rem 1rem;cursor:pointer;overflow-wrap:anywhere}button:hover,button:focus-visible{background:#425d69;outline:2px solid #e9cd93}button:disabled{opacity:.45;cursor:default}#choices{display:grid;gap:.65rem;margin:1rem 0}.toolbar{display:flex;gap:.55rem;flex-wrap:wrap;margin-top:1.5rem;font-size:.85rem}#status{color:#bad4bb;font-size:.9rem;min-height:1.4rem}#status.bad,#media-status{color:#ffb5ad}#stage{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;background:#10151d;border-radius:.5rem;margin:1rem 0}#stage[hidden]{display:none}#world{position:absolute;inset:0;transform-origin:50% 50%}.sprite{position:absolute;display:grid;place-items:center}.sprite img{width:100%;height:100%}#overlay{position:absolute;inset:0;z-index:120;pointer-events:none}#media-status{white-space:pre-wrap;font-size:.9rem}#rpg-panel,#catalog-panel,#interaction-panel{border:1px solid #485766;border-radius:.5rem;padding:.7rem;margin:1rem 0}#rpg-panel summary,#catalog-panel summary,#interaction-panel summary{cursor:pointer;font-weight:700}#rpg-panel dl{display:grid;grid-template-columns:minmax(5rem,1fr) 2fr;gap:.3rem .6rem}#rpg-panel dd{margin:0;overflow-wrap:anywhere}#rpg-panel dt{color:#a9becb}#rpg-panel select,#catalog-panel select{background:#304354;color:inherit;padding:.5rem;font:inherit;max-width:100%}#catalog-wrap{overflow:auto;max-height:24rem}#catalog-table{border-collapse:collapse;width:100%;font-size:.85rem}#catalog-table th,#catalog-table td{border:1px solid #52606a;padding:.4rem;text-align:left;min-width:5rem;white-space:pre-wrap;overflow-wrap:anywhere}#catalog-table th{background:#304354}#rpg-log{font-size:.9rem;padding-left:1.4rem}#interaction-panel h3{font-size:1rem;color:#a9becb}.interaction-card{border:1px solid #52606a;border-radius:.4rem;padding:.4rem .65rem;margin:.3rem 0;overflow-wrap:anywhere;white-space:pre-wrap}.interaction-card h4{margin:.25rem 0;font-size:.95rem}.interaction-card small{color:#a9becb}.interaction-card p{margin:.3rem 0;font-size:.9rem}#player-command-panel{border:1px solid #65737a;border-radius:.5rem;padding:.7rem;margin:.7rem 0}.player-command-group{margin:.6rem 0}.player-command-group label{display:grid;gap:.25rem;margin:.4rem 0}.player-command-group input,.player-command-group textarea,.player-command-group select{font:inherit;width:100%;padding:.4rem;background:#253848;color:inherit;border:1px solid #94aab6;border-radius:.3rem}.player-command-group textarea{min-height:4rem}.player-command-group[hidden],#player-command-panel[hidden]{display:none}#reader-scope{--reader-scale:1}#reader-scope:focus-visible{outline:3px solid #e9cd93;outline-offset:.4rem}#body{font-size:calc(1.15rem * var(--reader-scale))}#reader-controls{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;font-size:.85rem}#reader-controls [aria-pressed="true"]{box-shadow:inset 0 0 0 2px #e9cd93}#reader-settings,#reader-backlog{border:1px solid #485766;border-radius:.5rem;padding:.7rem;margin:1rem 0}#reader-settings label{display:grid;grid-template-columns:minmax(7rem,1fr) minmax(6rem,1fr);align-items:center;gap:.5rem;margin:.4rem 0}#reader-settings input[type="range"]{width:100%;accent-color:#e9cd93}#reader-log{max-height:24rem;overflow:auto;padding-left:1.5rem}#reader-log p{white-space:pre-wrap;overflow-wrap:anywhere;font-size:calc(1rem * var(--reader-scale,1));margin:.2rem 0 .7rem}#reader-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}:root[data-high-contrast="true"],:root[data-high-contrast="true"] main{color:#fff;background:#111}:root[data-high-contrast="true"] button,:root[data-high-contrast="true"] select{color:#fff;background:#222;border-color:#fff}:root[data-high-contrast="true"] #location,:root[data-high-contrast="true"] #speaker,:root[data-high-contrast="true"] small{color:#fff}footer{font-size:.78rem;color:#a9becb;margin:1rem 0 0}\n'+
 '</style></head><body><main><p id="location"></p><h1 id="game-title"></h1><label id="reader-locale-label" hidden>故事語系 <select id="reader-locale"></select></label><div id="stage" role="img" aria-label="舞台演出" hidden><div id="world"></div><div id="overlay"></div></div><div id="audio-tracks" hidden></div><button type="button" id="audio-toggle" aria-pressed="false" hidden>啟用聲音</button><p id="media-status" role="status"></p><section id="reader-scope" aria-label="故事" tabindex="0"><p id="speaker"></p><p id="body"></p><span id="reader-live" aria-live="polite" aria-atomic="true"></span><div id="choices" aria-label="遊戲操作"></div><div id="reader-controls" aria-label="閱讀操作"><button type="button" id="reader-reveal">顯示全文</button><button type="button" id="reader-auto" aria-pressed="false">自動</button><button type="button" id="reader-skip" aria-pressed="false">跳過已讀</button><button type="button" id="reader-stop">停止播放</button><span id="reader-mode" role="status"></span></div><details id="reader-backlog"><summary>閱讀紀錄</summary><ol id="reader-log"></ol></details></section><details id="reader-settings"><summary>閱讀設定</summary><label>文字速度（0：立即）<input type="range" id="reader-pref-textSpeed" min="0" max="240" step="1"></label><label>自動停留毫秒<input type="range" id="reader-pref-autoDelayMs" min="0" max="10000" step="50"></label><label>跳讀停留毫秒<input type="range" id="reader-pref-skipDelayMs" min="0" max="3000" step="10"></label><label>總音量<input type="range" id="reader-pref-masterVolume" min="0" max="1" step="0.01"></label><label>配樂音量<input type="range" id="reader-pref-musicVolume" min="0" max="1" step="0.01"></label><label>環境音量<input type="range" id="reader-pref-ambienceVolume" min="0" max="1" step="0.01"></label><label>音效音量<input type="range" id="reader-pref-soundVolume" min="0" max="1" step="0.01"></label><label>語音音量<input type="range" id="reader-pref-voiceVolume" min="0" max="1" step="0.01"></label><label>字體大小<input type="range" id="reader-pref-fontScale" min="0.75" max="2" step="0.05"></label><label>減少動態<input type="checkbox" id="reader-pref-reducedMotion"></label><label>高對比<input type="checkbox" id="reader-pref-highContrast"></label><button type="button" id="reader-save-prefs">儲存閱讀偏好</button><p id="reader-pref-status" role="status"></p></details><details id="rpg-panel" hidden open><summary>RPG 狀態</summary><p id="rpg-clock"></p><p id="rpg-combat"></p><label for="rpg-actor-select">角色</label> <select id="rpg-actor-select"></select><dl id="rpg-actor-details"></dl><p id="rpg-log-caption"></p><ol id="rpg-log"></ol><button type="button" id="rpg-log-prev">前一頁動作</button> <button type="button" id="rpg-log-next">下一頁動作</button></details><details id="interaction-panel" hidden open><summary>敘事互動紀錄</summary><h3>取得的留痕（依順序）</h3><div id="interaction-traces"></div><h3>語氣分數</h3><div id="interaction-tones"></div><h3>證物</h3><div id="interaction-evidence"></div><h3>檔案紀錄</h3><div id="interaction-records"></div><h3>已解鎖筆記</h3><div id="interaction-notes"></div><h3>個人手記</h3><div id="interaction-journal"></div><h3>檢索歷史</h3><div id="interaction-queries"></div><div id="player-command-panel" hidden></div><p>互動由作者安排的選項、事件，或本頁明確授權的操作觸發。</p></details><details id="catalog-panel" hidden><summary>資料圖鑑（唯讀）</summary><label for="catalog-select">資料表</label> <select id="catalog-select"></select><p id="catalog-caption"></p><div id="catalog-wrap"><table id="catalog-table"></table></div><button type="button" id="catalog-prev">前一頁資料</button> <button type="button" id="catalog-next">下一頁資料</button></details><div class="toolbar"><button type="button" id="rollback">回退</button><button type="button" id="restart">重新開始</button><button type="button" id="save-file">匯出存檔</button><button type="button" id="load-file">匯入存檔</button><input id="file" type="file" accept=".json,application/json" hidden><button type="button" id="quick-save">瀏覽器快存</button><button type="button" id="quick-load">讀取快存</button></div><p id="status" role="status"></p><footer>離線 Web 敘事與演出輸出 · Universal Game Editor</footer></main>\n'+
 '<script type="application/json" id="uge-project">'+content+'</script>\n<script type="application/json" id="uge-locales">'+localeContent+'</script>\n<script type="application/json" id="uge-media">'+embedded+'</script>\n<script nonce="'+nonce+'">('+playDocument.toString()+')('+portableRuntime.toString()+','+D.portableRuntime.toString()+','+R.portableRuntime.toString()+','+I.portableRuntime.toString()+','+P.portableRuntime.toString()+');</script>\n</body></html>\n';
}
return {compile,preflight,createRuntime,approveLocale,MAX_LOCALES,MAX_LOCALE_BYTES,requiredMedia:neededMedia,MAX_STEPS,MAX_SAVE_BYTES,MAX_MEDIA_BYTES,MAX_IMAGE_BYTES,MAX_AUDIO_BYTES};
});
