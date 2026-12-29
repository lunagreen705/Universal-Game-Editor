(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./direction.js'):root.UGEDirection,typeof module==='object'?require('./rpg.js'):root.UGERPG,typeof module==='object'?require('./interaction.js'):root.UGEInteraction);if(typeof module==='object')module.exports=api;else root.UGEWeb=api;})(globalThis,function(C,D,R,I){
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
 if(!plain(options)||Object.keys(options).some(k=>k!=='media')||!Array.isArray(media))return {errors:['Web 素材選項必須為 {media:[{id,mime,bytes}]}。'],warnings,normalized};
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
function preflight(p,options={}){
 const errors=[],warnings=[];
 try{const result=C.validate(p);errors.push(...result.errors);warnings.push(...result.warnings);}catch(e){errors.push('專案資料無法驗證');}
 if(errors.length)return {errors,warnings};
 // Deliberately reject unsupported data rather than publish a silently altered game.
 // No user-controlled code is passed to the exported script.
 function keys(obj,allowed,where){if(!plain(obj)){errors.push('資料無效：'+where);return;}const extra=Object.keys(obj).filter(k=>!allowed.includes(k));if(extra.length)errors.push('Web 輸出不支援欄位：'+where+' / '+extra.join(', '));}
 keys(p,['format','schemaVersion','id','title','entry','characters','variables','assets','tables','scenes','events','rpg','rpgSeed','interaction'],'專案');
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
 if(errors.length)return {errors,warnings};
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
function portableRuntime(rawProject,D,R,I,mediaTag){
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
 let route=[],history=[initial()];
 const current=()=>history[history.length-1];
 function snapshot(){const {stage,timeline,log,...narrative}=current();return clone(narrative);}
 function rpgState(){return current().rpg===undefined?null:clone(current().rpg);}
 function rpgLog(){return clone(current().log);}
 function interactionView(){const state=current().interaction;return state===undefined?null:I.view(p,state);}
 function dialogue(){const pos=current(),pg=scenes.get(pos.scene).pages[pos.index];if(!pg||pos.ended)return null;return pos.interaction!==undefined?I.resolveDialogue(p,pos.interaction,pg.id):{page:pg.id,speaker:pg.speaker??null,text:pg.text,tone:null,variant:null};}
 function direction(){const pos=current();return {durationMs:pos.timeline?.durationMs??0,active:!!pos.timeline};}
 function directionAt(ms=0){const pos=current();return pos.timeline?D.sample(pos.timeline,ms):clone(pos.stage);}
 function advance(choice=null){
  if(choice!==null&&typeof choice!=='string')throw Error('選項 ID 無效。');
  if(route.length>=MAX_STEPS)throw Error('路線記錄已達 '+MAX_STEPS+' 步，請儲存或重新開始。');
  const pos=move(current(),choice);route.push(choice);history.push(pos);return snapshot();
 }
 function rollback(){if(route.length){route.pop();history.pop();}return snapshot();}
 function restart(){route=[];history=[initial()];return snapshot();}
 function options(){const pos=current(),s=scenes.get(pos.scene);return pos.ended||pos.index<s.pages.length?[]:s.choices.filter(c=>eligible(pos,c)).map(c=>({id:c.id,label:c.label}));}
 function view(){
  const pos=current(),s=scenes.get(pos.scene),pg=s.pages[pos.index];
  if(pos.ended)return {kind:'ended',scene:s.title};
  if(pg){const line=dialogue();return {kind:'page',scene:s.title,speaker:line.speaker?characters.get(line.speaker):'旁白',text:line.text};}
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
 return {snapshot,advance,rollback,restart,options,view,serialize,load,direction,directionAt,rpgState,rpgLog,interactionView,dialogue,canRollback:()=>route.length>0,revision:fingerprint,projectId:p.id};
}
function createRuntime(p,options={}){const result=preflight(p,options);if(result.errors.length)throw Error(result.errors.join('\n'));return portableRuntime(p,D.portableRuntime(),R.portableRuntime(),I.portableRuntime(),mediaRevision(mediaCheck(p,options).normalized));}

function playDocument(portableRuntime,portableDirection,portableRpg,portableInteraction){
 'use strict';
 const p=JSON.parse(document.getElementById('uge-project').textContent);
 const embedded=JSON.parse(document.getElementById('uge-media').textContent);
 const media=new Map(embedded.files.map(m=>[m.id,'data:'+m.mime+';base64,'+m.base64]));
 const R=portableRpg(),player=portableRuntime(p,portableDirection(),R,portableInteraction(),embedded.revision),$=id=>document.getElementById(id);
 const hasVisual=p.scenes.some(s=>s.pages.some(pg=>pg.cues.some(c=>['sprite.set','sprite.remove','camera.set','transition'].includes(c.type))));
 const hasAudio=p.scenes.some(s=>s.pages.some(pg=>pg.cues.some(c=>c.type.startsWith('audio.'))));
 $('stage').hidden=!hasVisual;$('audio-toggle').hidden=!hasAudio;
 document.title=p.title;
 $('game-title').textContent=p.title;
 const status=(text,bad=false)=>{$('status').textContent=text;$('status').classList.toggle('bad',bad);};
 function button(text,action){const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',action);return b;}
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
   track.desired=desired;track.sampleMs=ms;el.volume=data.volume;el.loop=data.loop;
   if(!enabled||!data.asset){el.pause();continue;}
   syncTime(track,force||changed||rewound);
   tryPlay(track);
  }
 }
 function showStage(ms,force=false){lastState=player.directionAt(ms);if(hasVisual)showVisual(lastState);showAudio(lastState,force,ms);}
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
 function act(fn){try{fn();render();beginStage();status('');}catch(e){status(e.message,true);}}
 const names=(list)=>new Map(list.map(x=>[x.id,x.name]));
 const charNames=names(p.characters),assetMap=new Map(p.assets.map(a=>[a.id,a])),tableMap=new Map(p.tables.map(t=>[t.id,t]));
 const rpgDefs=p.rpg,actorMap=new Map((rpgDefs?.actors??[]).map(a=>[a.id,a])),itemNames=names(rpgDefs?.items??[]),statNames=names(rpgDefs?.stats??[]),locationNames=names(rpgDefs?.locations??[]),skillNames=names(rpgDefs?.skills??[]);
 const actorName=id=>charNames.get(actorMap.get(id)?.character)??id;
 const itemName=id=>itemNames.get(id)??id;
 const locName=id=>locationNames.get(id)??id;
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
  case 'consume':return prefix+'使用 '+itemName(a.item)+'；'+listText(r.stats,(k,v)=>(statNames.get(k)??k)+' '+v);
  case 'trade':return prefix+(a.direction==='buy'?'購入 ':'出售 ')+itemName(a.item)+' × '+a.quantity+'；金額 '+r.total;
  case 'check':return prefix+'檢定 '+(statNames.get(a.stat)??a.stat)+'；擲骰 '+r.roll+'，總值 '+r.total+' / 難度 '+a.difficulty+'，'+(r.success?'成功':'失敗');
  case 'wait':return prefix+'經過 '+a.minutes+' 分鐘';
  case 'travel':return prefix+'抵達 '+locName(r.location);
  case 'combat_start':return prefix+'戰鬥開始，先行 '+actorName(r.actor);
  case 'attack':return prefix+'攻擊 '+actorName(a.target)+'（'+(skillNames.get(a.skill)??a.skill)+'）：'+(r.hit?'命中，傷害 '+r.damage:'未命中')+'；剩餘 HP '+r.remainingHp;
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
   for(const def of rpgDefs.stats){const actual=actor.stats[def.id],base=actor.baseStats[def.id];dataLine(details,def.name,actual===base?actual:actual+'（基礎 '+base+'）');}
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
   case 'character':return (charNames.get(value)??value)+' ('+value+')';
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
 function renderInteraction(){
  if(!p.interaction)return;
  // Only the portable view projection enters the UI. In particular never
  // inspect raw flags, raw interaction definitions, or unread record text.
  const view=player.interactionView();if(!view)return;
  visibleList('interaction-traces',view.traceOrder,(t)=>card(t.name,undefined,t.character===null?null:(charNames.get(t.character)??t.character)));
  visibleList('interaction-tones',Object.entries(view.toneScores),([id,score])=>card(id,String(score)));
  visibleList('interaction-evidence',view.evidence,(e)=>card(e.title,e.text,e.collected?'已收集':'已揭露'));
  visibleList('interaction-records',view.records,(r)=>card(r.title,r.read?r.text:undefined,r.read?'已閱讀':'已找到｜等待作者安排閱讀'));
  visibleList('interaction-notes',view.notes,(n)=>card(n.title,n.text));
  visibleList('interaction-journal',view.journal,(n)=>card(n.title,n.text));
  visibleList('interaction-queries',view.queries,(q)=>card(q.tokens.join(' '),undefined,'找到 '+q.records.length+' 筆紀錄'));
 }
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
  $('rollback').disabled=!player.canRollback();renderRpg(true);renderInteraction();
 }
 const storageKey='uge-web-save:'+player.projectId+':'+player.revision;
 $('rollback').addEventListener('click',()=>act(()=>player.rollback()));
 $('restart').addEventListener('click',()=>{if(!player.canRollback()||confirm('重新開始？請先儲存想保留的進度。'))act(()=>player.restart());});
 $('save-file').addEventListener('click',()=>{try{const blob=new Blob([player.serialize()],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=player.projectId+'.uge-save.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);status('存檔已匯出。');}catch(e){status('無法匯出存檔：'+e.message,true);}});
 $('load-file').addEventListener('click',()=>$('file').click());
 $('file').addEventListener('change',async()=>{try{const f=$('file').files[0];if(!f)return;if(f.size>2*1024*1024)throw Error('存檔太大。');player.load(await f.text());render();beginStage();status('已載入存檔。');}catch(e){status('未載入存檔：'+e.message,true);}finally{$('file').value='';}});
 $('quick-save').addEventListener('click',()=>{try{localStorage.setItem(storageKey,player.serialize());status('已儲存於此瀏覽器。');}catch(e){status('此瀏覽器無法使用本機快存，請改用匯出存檔。',true);}});
 $('quick-load').addEventListener('click',()=>{try{const s=localStorage.getItem(storageKey);if(!s)throw Error('未找到相符的快存。');player.load(s);render();beginStage();status('已讀取快存。');}catch(e){status(e.message,true);}});
 render();beginStage();
}
const safeJSON=p=>JSON.stringify(p).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
function compile(p,options={}){
 const result=preflight(p,options);if(result.errors.length)throw Error(result.errors.join('\n'));
 const content=safeJSON(p),normalized=mediaCheck(p,options).normalized;
 const embedded=safeJSON({revision:mediaRevision(normalized),files:normalized.map(m=>({id:m.id,mime:m.mime,base64:base64(m.bytes)}))});
 const entropy=globalThis.crypto?.getRandomValues?globalThis.crypto.getRandomValues(new Uint8Array(18)):typeof module==='object'?require('node:crypto').randomBytes(18):null;
 if(!entropy)throw Error('此瀏覽器缺少安全隨機 API，無法生成 Web 安全腳本。');
 const nonce=base64(entropy);
 // Fixed CSP disallows network, external assets, form submissions and embeds.
 // Source scripts are fixed module logic; all project content is in inert JSON.
 return '<!doctype html>\n<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'nonce-'+nonce+'\'; script-src-attr \'none\'; style-src \'unsafe-inline\'; connect-src \'none\'; img-src data:; media-src data:; base-uri \'none\'; form-action \'none\'; object-src \'none\'"><title>Universal Game Editor Web Export</title><style>\n'+
 ':root{color-scheme:dark;font:18px system-ui,sans-serif;background:#141922;color:#edf0f3}*{box-sizing:border-box}body{margin:0;padding:1rem}main{max-width:54rem;margin:2rem auto;background:#202b39;border:1px solid #485766;border-radius:1rem;padding:clamp(1rem,4vw,2.5rem)}h1{font-size:clamp(1.3rem,4vw,2rem);margin:.3em 0}#location{color:#a9becb}#speaker{font-weight:700;color:#d8c3a0;white-space:pre-wrap}#body{font-size:clamp(1.1rem,2.6vw,1.35rem);line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;min-height:5rem}button{font:inherit;color:inherit;background:#304354;border:1px solid #94aab6;border-radius:.5rem;padding:.7rem 1rem;cursor:pointer;overflow-wrap:anywhere}button:hover,button:focus-visible{background:#425d69;outline:2px solid #e9cd93}button:disabled{opacity:.45;cursor:default}#choices{display:grid;gap:.65rem;margin:1rem 0}.toolbar{display:flex;gap:.55rem;flex-wrap:wrap;margin-top:1.5rem;font-size:.85rem}#status{color:#bad4bb;font-size:.9rem;min-height:1.4rem}#status.bad,#media-status{color:#ffb5ad}#stage{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;background:#10151d;border-radius:.5rem;margin:1rem 0}#stage[hidden]{display:none}#world{position:absolute;inset:0;transform-origin:50% 50%}.sprite{position:absolute;display:grid;place-items:center}.sprite img{width:100%;height:100%}#overlay{position:absolute;inset:0;z-index:120;pointer-events:none}#media-status{white-space:pre-wrap;font-size:.9rem}#rpg-panel,#catalog-panel,#interaction-panel{border:1px solid #485766;border-radius:.5rem;padding:.7rem;margin:1rem 0}#rpg-panel summary,#catalog-panel summary,#interaction-panel summary{cursor:pointer;font-weight:700}#rpg-panel dl{display:grid;grid-template-columns:minmax(5rem,1fr) 2fr;gap:.3rem .6rem}#rpg-panel dd{margin:0;overflow-wrap:anywhere}#rpg-panel dt{color:#a9becb}#rpg-panel select,#catalog-panel select{background:#304354;color:inherit;padding:.5rem;font:inherit;max-width:100%}#catalog-wrap{overflow:auto;max-height:24rem}#catalog-table{border-collapse:collapse;width:100%;font-size:.85rem}#catalog-table th,#catalog-table td{border:1px solid #52606a;padding:.4rem;text-align:left;min-width:5rem;white-space:pre-wrap;overflow-wrap:anywhere}#catalog-table th{background:#304354}#rpg-log{font-size:.9rem;padding-left:1.4rem}#interaction-panel h3{font-size:1rem;color:#a9becb}.interaction-card{border:1px solid #52606a;border-radius:.4rem;padding:.4rem .65rem;margin:.3rem 0;overflow-wrap:anywhere;white-space:pre-wrap}.interaction-card h4{margin:.25rem 0;font-size:.95rem}.interaction-card small{color:#a9becb}.interaction-card p{margin:.3rem 0;font-size:.9rem}footer{font-size:.78rem;color:#a9becb;margin:1rem 0 0}\n'+
 '</style></head><body><main><p id="location"></p><h1 id="game-title"></h1><div id="stage" role="img" aria-label="舞台演出" hidden><div id="world"></div><div id="overlay"></div></div><div id="audio-tracks" hidden></div><button type="button" id="audio-toggle" aria-pressed="false" hidden>啟用聲音</button><p id="media-status" role="status"></p><section aria-label="故事"><p id="speaker"></p><p id="body" aria-live="polite"></p><div id="choices" aria-label="遊戲操作"></div></section><details id="rpg-panel" hidden open><summary>RPG 狀態</summary><p id="rpg-clock"></p><p id="rpg-combat"></p><label for="rpg-actor-select">角色</label> <select id="rpg-actor-select"></select><dl id="rpg-actor-details"></dl><p id="rpg-log-caption"></p><ol id="rpg-log"></ol><button type="button" id="rpg-log-prev">前一頁動作</button> <button type="button" id="rpg-log-next">下一頁動作</button></details><details id="interaction-panel" hidden open><summary>敘事互動紀錄</summary><h3>取得的留痕（依順序）</h3><div id="interaction-traces"></div><h3>語氣分數</h3><div id="interaction-tones"></div><h3>證物</h3><div id="interaction-evidence"></div><h3>檔案紀錄</h3><div id="interaction-records"></div><h3>已解鎖筆記</h3><div id="interaction-notes"></div><h3>個人手記</h3><div id="interaction-journal"></div><h3>檢索歷史</h3><div id="interaction-queries"></div><p>互動由作者安排的選項及事件觸發。</p></details><details id="catalog-panel" hidden><summary>資料圖鑑（唯讀）</summary><label for="catalog-select">資料表</label> <select id="catalog-select"></select><p id="catalog-caption"></p><div id="catalog-wrap"><table id="catalog-table"></table></div><button type="button" id="catalog-prev">前一頁資料</button> <button type="button" id="catalog-next">下一頁資料</button></details><div class="toolbar"><button type="button" id="rollback">回退</button><button type="button" id="restart">重新開始</button><button type="button" id="save-file">匯出存檔</button><button type="button" id="load-file">匯入存檔</button><input id="file" type="file" accept=".json,application/json" hidden><button type="button" id="quick-save">瀏覽器快存</button><button type="button" id="quick-load">讀取快存</button></div><p id="status" role="status"></p><footer>離線 Web 敘事與演出輸出 · Universal Game Editor</footer></main>\n'+
 '<script type="application/json" id="uge-project">'+content+'</script>\n<script type="application/json" id="uge-media">'+embedded+'</script>\n<script nonce="'+nonce+'">('+playDocument.toString()+')('+portableRuntime.toString()+','+D.portableRuntime.toString()+','+R.portableRuntime.toString()+','+I.portableRuntime.toString()+');</script>\n</body></html>\n';
}
return {compile,preflight,createRuntime,requiredMedia:neededMedia,MAX_STEPS,MAX_SAVE_BYTES,MAX_MEDIA_BYTES,MAX_IMAGE_BYTES,MAX_AUDIO_BYTES};
});
