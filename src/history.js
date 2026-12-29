(function(root,f){const api=f();if(typeof module==='object')module.exports=api;else root.UGEHistory=api;})(globalThis,function(){
'use strict';
const safeId=/^[a-z][a-z0-9_]{0,63}$/;
function snapshot(project,id){
 if(!project||typeof project!=='object'||Array.isArray(project)||project.format!=='universal-game-project'||(typeof project.id!=='string'||!safeId.test(project.id))||['constructor','prototype','__proto__'].includes(project.id)||id!==undefined&&project.id!==id)throw Error('歷史快照不是同一個遊戲專案');
 // Reject values JSON would silently drop or coerce (undefined, NaN, holes, custom objects).
 const active=new Set();function check(v){
  if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return;
  if(!v||typeof v!=='object')throw Error('快照含非 JSON 值');
  if(active.has(v))throw Error('快照含循環引用');
  if(!Array.isArray(v)&&![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw Error('快照含非 JSON 物件');
  if(Object.getOwnPropertySymbols(v).length)throw Error('快照含非 JSON 鍵');
  active.add(v);if(Array.isArray(v)){if(Object.keys(v).length!==v.length)throw Error('快照含非完整陣列');for(let i=0;i<v.length;i++){if(!Object.hasOwn(v,i))throw Error('快照含空缺陣列');check(v[i]);}}else for(const k of Object.keys(v))check(v[k]);active.delete(v);
 }
 check(project);
 let raw;try{raw=JSON.stringify(project);}catch(e){throw Error('快照無法序列化：'+e.message);}
 if(typeof raw!=='string')throw Error('快照無法序列化');
 const decoded=JSON.parse(raw);if(!decoded||decoded.id!==project.id||decoded.format!==project.format)throw Error('快照序列化後不一致');
 return raw;
}
const asObject=raw=>JSON.parse(raw);
function create(project,{limit=40,byteLimit=2*1024*1024,storage=null,namespace='uge-recovery-v1',now=()=>new Date().toISOString()}={}){
 if(!Number.isInteger(limit)||limit<2||limit>500||!Number.isSafeInteger(byteLimit)||byteLimit<256||byteLimit>100*1024*1024||typeof namespace!=='string'||!namespace||namespace.length>200)throw Error('歷史容量或儲存命名無效');
 // Count two bytes per UTF-16 code unit (localStorage implementations commonly budget UTF-16).
 const bytes=raw=>2*raw.length,initial=snapshot(project),id=project.id,key=namespace+':'+id;
 if(bytes(initial)>byteLimit)throw Error('初始專案超過歷史容量');
 let journal=[initial],cursor=0,revision=0,expected=null; // not yet the owner of any pre-existing recovery
 const metadata=()=>({projectId:id,cursor,count:journal.length,canUndo:cursor>0,canRedo:cursor<journal.length-1,revision,bytes:journal.reduce((n,x)=>n+bytes(x),0),storageKey:key});
 const current=()=>asObject(journal[cursor]);
 function commit(next){
  const raw=snapshot(next,id);if(bytes(raw)>byteLimit)throw Error('專案超過歷史容量，未儲存此變更');
  if(raw===journal[cursor])return {...metadata(),changed:false,evicted:0,discardedRedo:0};
  const discardedRedo=journal.length-1-cursor,planned=journal.slice(0,cursor+1).concat([raw]);let total=planned.reduce((n,x)=>n+bytes(x),0),evicted=0;
  while(planned.length>limit||total>byteLimit){total-=bytes(planned.shift());evicted++;}
  journal=planned;cursor=journal.length-1;revision++;return {...metadata(),changed:true,evicted,discardedRedo};
 }
 function undo(){if(cursor>0){cursor--;revision++;}return current();}
 function redo(){if(cursor<journal.length-1){cursor++;revision++;}return current();}
 function prepare(raw){
  if(typeof raw==='string'&&bytes(raw)>byteLimit*3+65536)throw Error('復原檔過大');
  const input=typeof raw==='string'?JSON.parse(raw):raw;
  if(!input||input.format!=='uge-editor-journal'||input.version!==1||input.projectId!==id||!Array.isArray(input.snapshots)||!input.snapshots.length||input.snapshots.length>limit||!Number.isInteger(input.cursor)||input.cursor<0||input.cursor>=input.snapshots.length||!Number.isSafeInteger(input.revision)||input.revision<0)throw Error('復原格式、專案、版本或歷史位置不符');
  const entries=input.snapshots.map(p=>snapshot(p,id));if(entries.reduce((n,x)=>n+bytes(x),0)>byteLimit)throw Error('復原歷史超過容量');
  return {entries,cursor:input.cursor,revision:input.revision,updatedAt:typeof input.updatedAt==='string'?input.updatedAt:null};
 }
 function install(d){journal=d.entries;cursor=d.cursor;revision=Math.max(revision+1,d.revision);return current();}
 function exportJournal(){return JSON.stringify({format:'uge-editor-journal',version:1,projectId:id,cursor,revision,updatedAt:now(),snapshots:journal.map(asObject)});}
 function importJournal(raw){return install(prepare(raw));}
 const unavailable=e=>({ok:false,reason:'storage_unavailable',message:e instanceof Error?e.message:String(e),storageKey:key});
 const conflict=()=>({ok:false,reason:'conflict',message:'已有復原資料或另一個視窗已更新，請明確復原或另存，未覆寫資料',storageKey:key});
 const bad=e=>({ok:false,reason:'invalid_recovery',message:e.message||String(e),storageKey:key});
 function readRecovery(){
  if(!storage)return unavailable('瀏覽器本機儲存不可用，請另存 JSON 或歷史檔。');
  let raw;try{raw=storage.getItem(key);}catch(e){return unavailable(e);}
  if(raw===null)return {ok:true,found:false,storageKey:key};
  try{const d=prepare(raw);return {ok:true,found:true,project:asObject(d.entries[d.cursor]),count:d.entries.length,revision:d.revision,updatedAt:d.updatedAt,storageKey:key};}catch(e){return bad(e);}
 }
 function saveRecovery(){
  if(!storage)return unavailable('瀏覽器本機儲存不可用，請另存 JSON 或歷史檔。');
  try{const raw=storage.getItem(key);if(raw!==expected)return conflict();const next=exportJournal();storage.setItem(key,next);if(storage.getItem(key)!==next)return conflict();expected=next;return {ok:true,storedAt:JSON.parse(next).updatedAt,storageKey:key};}catch(e){return unavailable(e);}
 }
 function restoreRecovery(){
  if(!storage)return unavailable('瀏覽器本機儲存不可用');
  let raw;try{raw=storage.getItem(key);}catch(e){return unavailable(e);}
  if(raw===null)return {ok:false,reason:'not_found',storageKey:key};
  let d;try{d=prepare(raw);}catch(e){return bad(e);}
  try{if(storage.getItem(key)!==raw)return conflict();}catch(e){return unavailable(e);}
  const project=install(d);expected=raw;return {ok:true,project,storageKey:key};
 }
 function clearRecovery({force=false}={}){
  if(!storage)return unavailable('瀏覽器本機儲存不可用');
  try{if(storage.getItem(key)!==expected&&!force)return conflict();storage.removeItem(key);if(storage.getItem(key)!==null)return conflict();expected=null;return {ok:true,storageKey:key};}catch(e){return unavailable(e);}
 }
 return {current,metadata,commit,undo,redo,exportJournal,importJournal,readRecovery,saveRecovery,restoreRecovery,clearRecovery};
}
function discover(storage,{namespace='uge-recovery-v1',scanLimit=2000,byteLimit=2*1024*1024}={}){
 if(!storage||typeof storage.key!=='function')return {ok:false,reason:'storage_unavailable',projects:[]};
 const prefix=namespace+':',projects=[],invalid=[];let truncated=false;
 try{
  const size=storage.length; if(!Number.isSafeInteger(size)||size<0)throw Error('無法列舉儲存');
  for(let i=0;i<Math.min(size,scanLimit);i++){
   const key=storage.key(i);if(typeof key!=='string'||!key.startsWith(prefix))continue;
   const id=key.slice(prefix.length);try{
    const raw=storage.getItem(key);if(typeof raw!=='string'||2*raw.length>byteLimit*3+65536)throw Error('復原檔過大或缺失');
    const d=JSON.parse(raw),p=d.snapshots?.[d.cursor];
    if(d.format!=='uge-editor-journal'||d.version!==1||d.projectId!==id||!Number.isSafeInteger(d.revision)||d.revision<0||!Array.isArray(d.snapshots)||!Number.isInteger(d.cursor)||d.cursor<0||d.cursor>=d.snapshots.length||!p)throw Error('復原資料無效');
    snapshot(p,id);projects.push({projectId:id,title:typeof p.title==='string'?p.title:id,updatedAt:typeof d.updatedAt==='string'?d.updatedAt:null,count:d.snapshots.length,revision:d.revision});
   }catch(e){invalid.push({projectId:id,message:e.message});}
  }
  truncated=size>scanLimit;
 }catch(e){return {ok:false,reason:'storage_unavailable',message:e.message,projects:[]};}
 projects.sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt))||a.projectId.localeCompare(b.projectId));
 return {ok:true,projects,invalid,truncated};
}
function openRecovery(storage,id,options={}){
 if(typeof id!=='string'||!safeId.test(id)||!storage)return {ok:false,reason:'not_found'};
 const namespace=options.namespace||'uge-recovery-v1';let raw;try{raw=storage.getItem(namespace+':'+id);}catch(e){return {ok:false,reason:'storage_unavailable',message:e.message};}
 if(raw===null)return {ok:false,reason:'not_found'};
 try{const limit=options.byteLimit??2*1024*1024;if(typeof raw!=='string'||2*raw.length>limit*3+65536)throw Error('復原檔過大');const d=JSON.parse(raw);if(d.projectId!==id)throw Error('復原專案不符');const manager=create(d.snapshots?.[d.cursor],{...options,storage});const result=manager.restoreRecovery();return result.ok?{...result,manager}:result;}catch(e){return {ok:false,reason:'invalid_recovery',message:e.message};}
}
return {create,discover,openRecovery};
});
