/* Deterministic reader session: narrative replay, active-path backlog, settings
   and explicit elapsed-time pacing. No timers or storage writes by default. */
(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE);if(typeof module==='object')module.exports=api;else root.UGEReader=api;})(globalThis,function(C){
'use strict';
const MODES=['manual','auto','skipRead'],MAX_STEPS=10000,MAX_BYTES=8*1024*1024,MAX_TICK_MS=60000,MAX_ADVANCE_PER_TICK=64;
const DEFAULTS=Object.freeze({textSpeed:40,autoDelayMs:1200,skipDelayMs:100,masterVolume:1,musicVolume:.8,soundVolume:1,voiceVolume:1,reducedMotion:false,highContrast:false,fontScale:1});
const STORAGE_KEY='uge-reader-preferences-v1',PREF_LIMIT=16384;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const validId=s=>typeof s==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(s)&&!['constructor','prototype','__proto__'].includes(s);
const fail=s=>{throw Error(s);},clone=C.clone,encoder=new TextEncoder();
const finite=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
function canonical(x){
 const active=new Set();
 function visit(v,depth){
  if(depth>128)fail('閱讀資料 JSON 深度超限');
  if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
  if((!plain(v)&&!Array.isArray(v))||active.has(v)||Object.getOwnPropertySymbols(v).length)fail('資料不是完整 JSON');
  active.add(v);let out;
  if(Array.isArray(v)){
   if(Object.keys(v).length!==v.length)fail('閱讀陣列不完整');
   out='['+Array.from({length:v.length},(_,i)=>{if(!Object.hasOwn(v,i))fail('閱讀陣列不完整');return visit(v[i],depth+1);}).join(',')+']';
  }else out='{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+visit(v[k],depth+1)).join(',')+'}';
  active.delete(v);return out;
 }
 return visit(x,0);
}
function fingerprint(p){
 const raw=canonical(p);let a=2166136261,b=2246822507;
 for(let i=0;i<raw.length;i++){a=Math.imul(a^raw.charCodeAt(i),16777619);b=Math.imul(b^raw.charCodeAt(i),3266489909);}
 return raw.length+'-'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
const same=(a,b)=>canonical(a)===canonical(b);
function normalizePreferences(patch={},base=DEFAULTS){
 if(!plain(patch)||Object.keys(patch).some(k=>!Object.hasOwn(DEFAULTS,k)))fail('閱讀偏好含不支援欄位');
 const p={...base,...patch};
 if(!Number.isSafeInteger(p.textSpeed)||!finite(p.textSpeed,0,240)||!Number.isSafeInteger(p.autoDelayMs)||!finite(p.autoDelayMs,0,10000)||!Number.isSafeInteger(p.skipDelayMs)||!finite(p.skipDelayMs,0,3000))fail('閱讀速度或自動間隔無效');
 for(const k of ['masterVolume','musicVolume','soundVolume','voiceVolume'])if(!finite(p[k],0,1))fail('音量無效：'+k);
 if(typeof p.reducedMotion!=='boolean'||typeof p.highContrast!=='boolean'||!finite(p.fontScale,.75,2))fail('閱讀可及性設定無效');
 return p;
}
function validatePreferences(raw){if(!exact(raw,Object.keys(DEFAULTS)))fail('閱讀偏好格式不完整');return normalizePreferences(raw);}
function storageKey(key){if(typeof key!=='string'||!key||key.length>200||/[\x00-\x1f]/.test(key))fail('閱讀偏好儲存名稱無效');return key;}
const storageFailure=(reason,e)=>({ok:false,found:false,reason,message:e?.message||String(e),preferences:{...DEFAULTS}});
function loadPreferences(storage,key=STORAGE_KEY){
 try{storageKey(key);if(!storage||typeof storage.getItem!=='function')return storageFailure('storage_unavailable','沒有本機儲存');
  const raw=storage.getItem(key);if(raw===null)return {ok:true,found:false,preferences:{...DEFAULTS}};
  if(typeof raw!=='string'||raw.length>PREF_LIMIT||encoder.encode(raw).byteLength>PREF_LIMIT)fail('閱讀偏好檔容量無效');
  const p=JSON.parse(raw);if(!exact(p,['format','version','preferences'])||p.format!=='uge-reader-preferences'||p.version!==1)fail('閱讀偏好格式無效');
  return {ok:true,found:true,preferences:validatePreferences(p.preferences)};
 }catch(e){return storageFailure('invalid_or_unavailable',e);}
}
function savePreferences(storage,preferences,key=STORAGE_KEY){
 try{
  storageKey(key);const p=validatePreferences(preferences);
  if(!storage||typeof storage.setItem!=='function'||typeof storage.getItem!=='function')return storageFailure('storage_unavailable','沒有本機儲存');
  const raw=JSON.stringify({format:'uge-reader-preferences',version:1,preferences:p});
  storage.setItem(key,raw);if(storage.getItem(key)!==raw)fail('閱讀偏好儲存後驗證不符');
  return {ok:true,found:true,preferences:p};
 }catch(e){return storageFailure('save_failed',e);}
}
function create(project,{preferences,storage=null,namespace=STORAGE_KEY}={}){
 // The reader uses an isolated authored snapshot. Subsequent editor changes
 // cannot silently alter an already-running reader or its revision.
 canonical(project);const p=clone(project),validation=C.validate(p);
 if(validation.errors.length)fail('專案不可試讀：'+validation.errors.join('；'));
 const revision=fingerprint(p),scenes=new Map(p.scenes.map(s=>[s.id,s])),characters=new Map(p.characters.map(c=>[c.id,c.name]));
 const readKeys=new Set(p.scenes.flatMap(s=>s.pages.map(pg=>pg.id)));
 for(const d of p.interaction?.dialogue||[])for(const variant of d.variants)readKeys.add(d.page+':'+variant.id);
 const loaded=preferences===undefined&&storage?loadPreferences(storage,namespace):{ok:true,found:false,preferences:{...DEFAULTS}};
 let prefs=preferences===undefined?loaded.preferences:normalizePreferences(preferences),mode='manual';
 let commands=[],positions=[C.start(p)],readPages=new Set(),revealUnits=0,dwellMs=0,lastStatus='ready';
 const pos=()=>positions[positions.length-1],scene=()=>scenes.get(pos().scene);
 const pageOf=(x)=>x.ended?null:scenes.get(x.scene).pages[x.index]??null;
 const page=()=>pageOf(pos()),dialogueCache=new WeakMap(),textCache=new Map();
 function displayFor(x){
  const pg=pageOf(x);if(!pg)return null;
  if(!dialogueCache.has(x)){
   const d=typeof C.dialogue==='function'?C.dialogue(p,x):{page:pg.id,speaker:pg.speaker,text:pg.text,tone:null,variant:null};
   if(!d||d.page!==pg.id||typeof d.text!=='string')fail('敘事顯示資料與當前頁不相符');
   dialogueCache.set(x,d);
  }
  return dialogueCache.get(x);
 }
 const readKey=x=>{const d=displayFor(x);return d?(d.variant?d.page+':'+d.variant:d.page):null;};
 const textOf=x=>{const d=displayFor(x);if(!d)return [];const key=readKey(x);if(!textCache.has(key))textCache.set(key,Array.from(d.text));return textCache.get(key);};
 const chars=()=>textOf(pos()),totalUnits=()=>chars().length*1000;
 const complete=()=>!page()||revealUnits>=totalUnits();
 function markRead(){if(page()&&complete())readPages.add(readKey(pos()));}
 function showAll(){revealUnits=totalUnits();markRead();dwellMs=0;}
 function initPacing(fully=false){
  revealUnits=0;dwellMs=0;
  const pg=page(),x=pos(),wasRead=pg&&readPages.has(readKey(x));
  if(x.ended||mode==='skipRead'&&(!pg&&scene().choices.length||pg&&!wasRead))mode='manual';
  if(pg&&(fully||prefs.reducedMotion||prefs.textSpeed===0||mode==='skipRead'&&wasRead))showAll();
  else markRead(); // Empty pages are read immediately without motion.
 }
 initPacing();
 function anchor(x){
  const s=scenes.get(x.scene),pg=pageOf(x);
  return {scene:s.id,page:pg?.id??null,kind:x.ended?'end':pg?'page':s.choices.length?'choice':'continue'};
 }
 function route(){
  return commands.map((action,i)=>({from:anchor(positions[i]),action,to:anchor(positions[i+1])}));
 }
 function backlog(){
  const history=[];
  for(let i=0;i<positions.length;i++){
   const x=positions[i],d=displayFor(x);if(!d)continue;
   history.push({visit:i,scene:x.scene,sceneTitle:scenes.get(x.scene).title,page:d.page,variant:d.variant??null,tone:d.tone??null,speaker:d.speaker,speakerName:d.speaker===null?null:characters.get(d.speaker),text:d.text,revealed:i!==positions.length-1||complete()});
  }
  return history;
 }
 function view(){
  const x=pos(),s=scene(),pg=page(),d=displayFor(x),list=chars(),visibleCount=pg?Math.min(list.length,Math.floor(revealUnits/1000)):0;
  return {kind:anchor(x).kind,scene:s.id,sceneTitle:s.title,page:pg?.id??null,variant:d?.variant??null,tone:d?.tone??null,speaker:d?.speaker??null,speakerName:d?.speaker?characters.get(d.speaker):null,
   // The UI should show visibleText until the reader reveals the full line.
   text:d?.text??'',visibleText:list.slice(0,visibleCount).join(''),visibleCount,totalCount:list.length,complete:complete(),
   choices:!x.ended&&!pg&&s.choices.length?C.available(p,x).map(c=>({id:c.id,label:c.label})):[],
   canRollback:positions.length>1,commandCount:commands.length,readPages:readPages.size,mode,status:lastStatus};
 }
 function current(){return clone(pos());}
 function snapshot(){return {position:current(),view:view(),preferences:{...prefs},mode,commandCount:commands.length,readPages:[...readPages].sort(),pacing:{revealUnits,dwellMs}};}
 function strictMove(from,action){
  const a=anchor(from),s=scenes.get(from.scene);
  if(a.kind==='end')fail('劇情已結束');
  if(a.kind==='choice'){
   if(!validId(action)||!C.available(p,from).some(c=>c.id===action))fail('目前沒有這個可用選項');
  }else if(action!==null)fail('此處不是選擇點');
  return action===null?C.next(p,from):C.next(p,from,action);
 }
 function move(action=null){
  if(commands.length>=MAX_STEPS)fail('閱讀路線紀錄已達上限');
  const next=strictMove(pos(),action);
  commands.push(action);positions.push(next);initPacing();lastStatus='advanced';
  return snapshot();
 }
 function reveal(){if(page()&&!complete()){showAll();lastStatus='revealed';}return snapshot();}
 function advance(action=null){
  const a=anchor(pos());
  if(a.kind==='page'&&action===null&&!complete())return reveal();
  return move(action);
 }
 function rollback(){
  if(!commands.length){lastStatus='at-entry';mode='manual';return snapshot();}
  commands.pop();positions.pop();mode='manual';initPacing(true);lastStatus='rolled-back';
  return snapshot();
 }
 function restart(){
  const start=C.start(p);positions=[start];commands=[];mode='manual';initPacing();lastStatus='restarted';
  return snapshot();
 }
 function setMode(next){
  if(!MODES.includes(next))fail('閱讀模式無效');
  mode=next;dwellMs=0;
  if(mode==='skipRead'){
   if(pos().ended||!page()&&scene().choices.length||page()&&!readPages.has(readKey(pos()))){mode='manual';lastStatus='skip-stop';return snapshot();}
   if(page())showAll();
  }
  if(mode==='auto'&&pos().ended)mode='manual';
  lastStatus='mode-changed';return snapshot();
 }
 function setPreferences(patch){
  const updated=normalizePreferences(patch,prefs);prefs=updated;
  if(page()&&(prefs.reducedMotion||prefs.textSpeed===0))showAll();
  dwellMs=Math.min(dwellMs,mode==='skipRead'?prefs.skipDelayMs:prefs.autoDelayMs);
  lastStatus='preferences-changed';return snapshot();
 }
 function tick(elapsedMs){
  if(!Number.isSafeInteger(elapsedMs)||!finite(elapsedMs,0,MAX_TICK_MS))fail('閱讀經過時間無效或超限');
  let remaining=elapsedMs,advanced=0,capped=false;
  lastStatus='waiting';
  while(!pos().ended){
   const pg=page();
   if(pg&&!complete()){
    if(prefs.textSpeed===0||prefs.reducedMotion){showAll();}
    else{
     const need=Math.ceil((totalUnits()-revealUnits)/prefs.textSpeed);
     const used=Math.min(remaining,need);
     revealUnits=Math.min(totalUnits(),revealUnits+used*prefs.textSpeed);
     remaining-=used;
     if(used)lastStatus=complete()?'revealed':'typing';
     markRead();
     if(!complete())break;
    }
   }
   if(mode==='manual')break;
   const a=anchor(pos());
   if(a.kind==='choice'){
    if(mode==='skipRead')mode='manual';
    lastStatus='choice-paused';break;
   }
   if(mode==='skipRead'&&pg&&!readPages.has(readKey(pos()))){mode='manual';lastStatus='skip-stop';break;}
   const delay=mode==='skipRead'?prefs.skipDelayMs:prefs.autoDelayMs;
   const need=Math.max(0,delay-dwellMs),used=Math.min(remaining,need);
   dwellMs+=used;remaining-=used;
   if(dwellMs<delay)break;
   if(advanced>=MAX_ADVANCE_PER_TICK){capped=true;lastStatus='tick-cap';break;}
   if(commands.length>=MAX_STEPS){mode='manual';lastStatus='history-limit';break;}
   // A failed Core transition leaves the same route/current state. Surface the
   // exception instead of silently bypassing an invalid RPG event.
   try{move(null);}catch(e){mode='manual';dwellMs=0;lastStatus='transition-error';throw e;}advanced++;
   if(mode==='manual')break; // skip-read stopped at unread text or decision
  }
  if(pos().ended){mode='manual';lastStatus='ended';}
  return {snapshot:snapshot(),advanced,capped,remainingMs:remaining};
 }
 function serialize(){
  const data={format:'uge-reader-session',version:1,projectId:p.id,revision,route:route(),position:current(),readPages:[...readPages].sort(),mode,preferences:{...prefs},pacing:{revealUnits,dwellMs}};
  const raw=JSON.stringify(data);if(encoder.encode(raw).byteLength>MAX_BYTES)fail('閱讀存檔過大');return raw;
 }
 function restore(raw){
  if(typeof raw!=='string'||raw.length>MAX_BYTES||encoder.encode(raw).byteLength>MAX_BYTES)fail('閱讀存檔容量無效');
  const data=JSON.parse(raw);
  if(!exact(data,['format','version','projectId','revision','route','position','readPages','mode','preferences','pacing'])||data.format!=='uge-reader-session'||data.version!==1||data.projectId!==p.id||data.revision!==revision||!Array.isArray(data.route)||data.route.length>MAX_STEPS||!MODES.includes(data.mode))fail('閱讀存檔專案、版本或格式不相容');
  // Rebuild the candidate before changing any current reader state.
  const nextPrefs=validatePreferences(data.preferences),nextCommands=[],nextPositions=[C.start(p)];
  for(let i=0;i<data.route.length;i++){
   const step=data.route[i],from=nextPositions[i];
   if(!exact(step,['from','action','to'])||!same(step.from,anchor(from))||(step.action!==null&&!validId(step.action)))fail('閱讀存檔穩定路線無效：'+(i+1));
   const to=strictMove(from,step.action);if(!same(step.to,anchor(to)))fail('閱讀存檔下一位置無效：'+(i+1));
   nextCommands.push(step.action);nextPositions.push(to);
  }
  const nextPos=nextPositions[nextPositions.length-1],nextPage=pageOf(nextPos),nextKey=readKey(nextPos),nextTotal=textOf(nextPos).length*1000;
  if(!same(data.position,nextPos))fail('閱讀存檔完整敘事狀態不符');
  if(!Array.isArray(data.readPages)||data.readPages.length>readKeys.size||data.readPages.some(id=>typeof id!=='string'||!readKeys.has(id))||new Set(data.readPages).size!==data.readPages.length)fail('閱讀存檔已讀項目無效');
  const nextRead=new Set(data.readPages);
  for(let i=0;i<nextPositions.length-1;i++){const pg=pageOf(nextPositions[i]);if(pg&&!nextRead.has(readKey(nextPositions[i])))fail('閱讀存檔缺少已完整前進頁面');}
  const pace=data.pacing;
  if(!exact(pace,['revealUnits','dwellMs'])||!Number.isSafeInteger(pace.revealUnits)||!finite(pace.revealUnits,0,nextTotal)||!Number.isSafeInteger(pace.dwellMs)||!finite(pace.dwellMs,0,data.mode==='skipRead'?nextPrefs.skipDelayMs:nextPrefs.autoDelayMs))fail('閱讀存檔文字或間隔進度無效');
  if(data.mode==='manual'&&pace.dwellMs!==0||nextPos.ended&&data.mode!=='manual')fail('閱讀存檔模式間隔無效');
  if(nextPage&&pace.revealUnits===nextTotal&&!nextRead.has(nextKey))fail('閱讀存檔已讀狀態不符');
  if(nextPage&&pace.revealUnits<nextTotal&&(pace.dwellMs!==0||nextPrefs.reducedMotion||nextPrefs.textSpeed===0||data.mode==='skipRead'))fail('閱讀存檔未揭露文字狀態不符');
  if(data.mode==='skipRead'&&(nextPos.ended||!nextPage&&scenes.get(nextPos.scene).choices.length||nextPage&&!nextRead.has(nextKey)))fail('閱讀存檔跳讀模式無效');
  commands=nextCommands;positions=nextPositions;prefs=nextPrefs;readPages=nextRead;mode=nextPos.ended?'manual':data.mode;revealUnits=pace.revealUnits;dwellMs=pace.dwellMs;lastStatus='restored';
  return snapshot();
 }
 return {current,snapshot,view,backlog,route,advance,reveal,rollback,restart,tick,setMode,setPreferences,preferences:()=>({...prefs}),preferenceLoad:()=>clone(loaded),savePreferences:()=>savePreferences(storage,prefs,namespace),serialize,restore,projectId:p.id,revision};
}
// Returns only a proposed action, letting a scoped UI decide whether to handle
// and preventDefault. Never intercept editing controls or interactive widgets.
function keyboardAction(event,{characterShortcuts=false}={}){
 if(!event||event.defaultPrevented||event.isComposing||event.repeat||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey)return null;
 const blocked=/^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY|OPTION)$/i;
 const roles=new Set(['textbox','combobox','listbox','slider','spinbutton','button','link','menuitem','radio','checkbox','switch','tab','option']);
 for(let el=event.target;el;el=el.parentElement){
  if(blocked.test(el.tagName||'')||el.isContentEditable||String(el.getAttribute?.('role')||'').split(/\s+/).some(r=>roles.has(r))||el.getAttribute?.('contenteditable')==='true')return null;
 }
 switch(event.key){
 case 'Enter':case ' ':case 'Spacebar':case 'ArrowRight':case 'PageDown':return 'advance';
 case 'ArrowLeft':case 'PageUp':case 'Backspace':return 'rollback';
 case 'Escape':return 'stop';
 default:
  if(characterShortcuts&&typeof event.key==='string')return ({a:'toggleAuto',s:'toggleSkip',b:'toggleBacklog'})[event.key.toLowerCase()]||null;
  return null;
 }
}
return {create,keyboardAction,normalizePreferences,loadPreferences,savePreferences,DEFAULTS,MODES,STORAGE_KEY,MAX_STEPS,MAX_BYTES,MAX_TICK_MS,MAX_ADVANCE_PER_TICK};
});
