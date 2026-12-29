// Explicit local multi-project catalog. No source-file, asset, runtime, or active-project mutation.
(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./review.js'):root.UGEReview,typeof module==='object'?require('./history.js'):root.UGEHistory);if(typeof module==='object')module.exports=api;else root.UGEWorkspace=api;})(globalThis,function(C,R,H){
'use strict';
const VERSION=1,CATALOG='uge-workspace-catalog',BUNDLE='uge-workspace-bundle',PLAN='uge-workspace-restore-plan',FP=/^sha256:[0-9a-f]{64}$/;
const defaults=Object.freeze({maxProjects:32,maxProjectBytes:2*1024*1024,maxBundleBytes:16*1024*1024,maxCatalogBytes:4*1024*1024,historyLimit:40,historyByteLimit:2*1024*1024});
const integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),own=(x,k)=>rec(x)&&Object.hasOwn(x,k),exact=(x,ks)=>rec(x)&&Object.keys(x).length===ks.length&&ks.every(k=>own(x,k));
const cmp=(a,b)=>a<b?-1:a>b?1:0,bytes=x=>new TextEncoder().encode(x).length,copy=x=>JSON.parse(R.canonical(x));
function bounds(input={}){
 if(!rec(input)||Object.keys(input).some(k=>!Object.hasOwn(defaults,k)))throw Error('工作區容量設定未知');
 const lim={...defaults,...input};
 if(!integer(lim.maxProjects,1,128)||!integer(lim.maxProjectBytes,256,8*1024*1024)||!integer(lim.maxBundleBytes,1024,19*1024*1024)||!integer(lim.maxCatalogBytes,1024,19*1024*1024)||!integer(lim.historyLimit,2,100)||!integer(lim.historyByteLimit,256,8*1024*1024))throw Error('工作區容量設定無效');
 return lim;
}
const iso=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
function clock(now){const t=now();if(!iso(t))throw Error('工作區時間戳無效');return t;}
// JSON.parse is followed by a lexical duplicate member check: even equal duplicate
// object keys are refused rather than silently accepting a last-wins edit.
function noDuplicateKeys(raw){
 let i=0;const white=()=>{while(i<raw.length&&/[\t\r\n ]/.test(raw[i]))i++;};
 function str(){const start=i++;while(i<raw.length){const ch=raw[i++];if(ch==='\\'){i++;continue;}if(ch==='"')return JSON.parse(raw.slice(start,i));}throw Error('JSON 字串無效');}
 function value(depth){
  if(depth>128)throw Error('工作區 JSON 巢狀過深');
  white();const c=raw[i];
  if(c==='"'){str();return;}
  if(c==='{'){
   i++;white();if(raw[i]==='}'){i++;return;}const keys=new Set();
   while(true){white();const key=str();if(keys.has(key))throw Error('工作區 JSON 包含重複欄位：'+key);keys.add(key);
    white();i++;value(depth+1);white();const d=raw[i++];if(d==='}')return;}
  }
  if(c==='['){i++;white();if(raw[i]===']'){i++;return;}while(true){value(depth+1);white();const d=raw[i++];if(d===']')return;}}
  while(i<raw.length&&!/[\t\r\n ,}\]]/.test(raw[i]))i++;
 }
 value(0);white();if(i!==raw.length)throw Error('工作區 JSON 尾端無效');
}
function parse(input,limit){
 let raw;
 if(typeof input==='string'){raw=input.replace(/^\uFEFF/,'');if(raw.length>limit||bytes(raw)>limit)throw Error('工作區 JSON 超過容量');let project;try{project=JSON.parse(raw);}catch(e){throw Error('工作區 JSON 無法解析：'+e.message);}noDuplicateKeys(raw);return copy(project);}
 raw=R.canonical(input);if(raw.length>limit||bytes(raw)>limit)throw Error('工作區 JSON 超過容量');return JSON.parse(raw);
}
function checkedProject(input,lim){
 const safe=parse(input,lim.maxProjectBytes);let v;
 try{v=C.validate(safe);}catch(e){throw Error('專案驗證失敗：'+e.message);}
 if(v.errors.length)throw Error('專案無效：'+v.errors.join('；'));
 if(!id(safe.id)||typeof safe.title!=='string'||!safe.title.trim()||safe.title.length>1000)throw Error('工作區專案 ID / 名稱無效');
 return safe;
}
function checkedJournal(input,p,lim){
 if(input===null||input===undefined)return null;
 const j=parse(input,Math.min(lim.maxBundleBytes,lim.historyByteLimit*3+65536));
 if(!exact(j,['format','version','projectId','cursor','revision','updatedAt','snapshots'])||j.projectId!==p.id||!iso(j.updatedAt)||!Array.isArray(j.snapshots))throw Error('工作區歷史格式、專案或時間無效');
 // History allows temporarily invalid drafts in historical snapshots; its own
 // strict ID/JSON/size/current cursor contract is reused without reading storage.
 const manager=H.create(p,{limit:lim.historyLimit,byteLimit:lim.historyByteLimit}),current=manager.importJournal(j);
 if(R.fingerprint(current)!==R.fingerprint(p))throw Error('歷史目前快照與註冊專案內容不符');
 return j;
}
const entryStamp=(p,j)=>R.fingerprint({projectFingerprint:R.fingerprint(p),journalFingerprint:j===null?null:R.fingerprint(j)});
function buildEntry(project,journal,{registeredAt,updatedAt},lim){
 const p=checkedProject(project,lim),j=checkedJournal(journal,p,lim);
 if(!iso(registeredAt)||!iso(updatedAt)||updatedAt<registeredAt)throw Error('註冊時間順序無效');
 return {project:p,projectFingerprint:R.fingerprint(p),journal:j,journalFingerprint:j===null?null:R.fingerprint(j),entryFingerprint:entryStamp(p,j),registeredAt,updatedAt};
}
function checkEntry(value,lim){
 if(!exact(value,['project','projectFingerprint','journal','journalFingerprint','entryFingerprint','registeredAt','updatedAt']))throw Error('工作區登錄欄位無效');
 const e=buildEntry(value.project,value.journal,{registeredAt:value.registeredAt,updatedAt:value.updatedAt},lim);
 if(!FP.test(value.projectFingerprint)||value.projectFingerprint!==e.projectFingerprint||value.journalFingerprint!==e.journalFingerprint||!FP.test(value.entryFingerprint)||value.entryFingerprint!==e.entryFingerprint)throw Error('工作區登錄內容指紋不符：'+e.project.id);
 return e;
}
const catalog=(entries=[],revision=0)=>({format:CATALOG,schemaVersion:VERSION,revision,entries});
function validateEntries(entries,lim){
 if(!Array.isArray(entries)||entries.length>lim.maxProjects)throw Error('工作區專案數超過上限或格式無效');
 const seen=new Set(),out=[];
 for(const input of entries){const e=checkEntry(input,lim);if(seen.has(e.project.id))throw Error('工作區專案 ID 重複：'+e.project.id);seen.add(e.project.id);out.push(e);}
 return out.sort((a,b)=>cmp(a.project.id,b.project.id));
}
function readCatalog(raw,lim){
 if(typeof raw!=='string'||2*raw.length>lim.maxCatalogBytes)throw Error('本機工作區儲存超過容量');
 const v=parse(raw,lim.maxCatalogBytes);
 if(!exact(v,['format','schemaVersion','revision','entries'])||v.format!==CATALOG||v.schemaVersion!==VERSION||!integer(v.revision,0,Number.MAX_SAFE_INTEGER-1))throw Error('本機工作區格式無效；保留原始資料，不覆寫');
 return catalog(validateEntries(v.entries,lim),v.revision);
}
const bundleBody=x=>({format:x.format,schemaVersion:x.schemaVersion,createdAt:x.createdAt,projects:x.projects});
function inspectBundle(input,{limits}={}){
 const lim=bounds(limits),value=parse(input,lim.maxBundleBytes);
 if(!exact(value,['format','schemaVersion','createdAt','projects','fingerprint'])||value.format!==BUNDLE||value.schemaVersion!==VERSION||!iso(value.createdAt)||typeof value.fingerprint!=='string'||!FP.test(value.fingerprint))throw Error('可攜工作區封包格式無效');
 if(R.fingerprint(bundleBody(value))!==value.fingerprint)throw Error('可攜工作區封包指紋不符');
 const validated=validateEntries(value.projects,lim),entryMap=new Map(validated.map(e=>[e.project.id,e]));
 const normalized={...value,projects:value.projects.map(e=>entryMap.get(e.project.id))};
 // Sorting is presentation only; the sealed raw project order remains part of
 // the fingerprint. Preserve exact envelope order for round trips/plan checks.
 return {bundle:normalized,fingerprint:value.fingerprint,projects:normalized.projects.map(metadata)};
}
function metadata(e){const p=e.project;return {id:p.id,title:p.title,projectFingerprint:e.projectFingerprint,entryFingerprint:e.entryFingerprint,journalFingerprint:e.journalFingerprint,hasJournal:e.journal!==null,registeredAt:e.registeredAt,updatedAt:e.updatedAt,scenes:p.scenes.length,characters:p.characters.length,bytes:bytes(R.canonical(p))};}
const planBody=x=>({format:x.format,schemaVersion:x.schemaVersion,baselineFingerprint:x.baselineFingerprint,bundleFingerprint:x.bundleFingerprint,changes:x.changes});
function create({storage=null,namespace='uge-workspace-v1',now=()=>new Date().toISOString(),limits}={}){
 const lim=bounds(limits);
 if(typeof namespace!=='string'||!namespace||namespace.length>180||/[\x00-\x1f]/.test(namespace)||typeof now!=='function')throw Error('工作區儲存命名無效');
 if(storage!==null&&(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'))throw Error('本機工作區儲存不可用');
 const key=namespace+':catalog';let expected=null,current=catalog(),blocked=false;
 function refresh(){
  if(!storage){blocked=false;return summary();}
  let raw;
  try{raw=storage.getItem(key);}catch(e){blocked=true;throw Error('讀取本機工作區失敗：'+e.message);}
  let loaded;
  try{loaded=raw===null?catalog():readCatalog(raw,lim);}catch(e){blocked=true;throw Error('工作區資料無效；未覆寫原儲存：'+e.message);}
  current=loaded;expected=raw;blocked=false;return summary();
 }
 function checkReady(){if(blocked)throw Error('工作區已阻擋，請重新讀取或保留原資料');}
 function sameBaseline(){
  checkReady();if(!storage)return;
  let actual;try{actual=storage.getItem(key);}catch(e){blocked=true;throw Error('工作區儲存無法讀取：'+e.message);}
  if(actual!==expected){blocked=true;throw Error('另一工作階段已改動工作區；請重新讀取，未覆寫任何資料');}
 }
 function commit(entries){
  sameBaseline();
  if(current.revision>=Number.MAX_SAFE_INTEGER-1)throw Error('工作區修訂數已達上限');
  const next=catalog(validateEntries(entries,lim),current.revision+1),raw=R.canonical(next);
  if(2*raw.length>lim.maxCatalogBytes||bytes(raw)>lim.maxCatalogBytes)throw Error('工作區儲存超過容量；未修改任何登錄，請先另存');
  if(storage){
   try{storage.setItem(key,raw);}catch(e){throw Error('工作區儲存寫入失敗；未採用此變更：'+e.message);}
   let actual;try{actual=storage.getItem(key);}catch(e){blocked=true;throw Error('工作區寫入後無法核對；請重新讀取，不宣告成功');}
   if(actual!==raw){blocked=true;throw Error('工作區寫入後發現並行更動；請重新讀取，不宣告成功');}
   expected=raw;
  }
  current=next;return summary();
 }
 const find=projectId=>current.entries.find(e=>e.project.id===projectId);
 function summary(){return {persistent:!!storage,storageKey:key,revision:current.revision,fingerprint:R.fingerprint(current),projects:current.entries.length,bytes:2*R.canonical(current).length,blocked};}
 function list(){checkReady();return current.entries.map(metadata);}
 function open(projectId){sameBaseline();const e=find(projectId);if(!e)throw Error('工作區專案不存在：'+String(projectId));return {project:copy(e.project),journal:e.journal===null?null:copy(e.journal),metadata:metadata(e)};}
 function register(project,{journal,expectedEntryFingerprint}={}){
  sameBaseline();const p=checkedProject(project,lim),old=find(p.id);
  if(!old&&expectedEntryFingerprint!==undefined)throw Error('預期替換的本機工作區登錄已不存在');
  const t=clock(now),j=journal===undefined&&old&&old.projectFingerprint===R.fingerprint(p)?old.journal:journal??null;
  const e=buildEntry(p,j,{registeredAt:old?.registeredAt??t,updatedAt:t<(old?.updatedAt??t)?old.updatedAt:t},lim);
  if(old&&old.entryFingerprint===e.entryFingerprint)return {changed:false,metadata:metadata(old),...summary()};
  if(old&&expectedEntryFingerprint!==old.entryFingerprint)throw Error('同 ID 專案內容或歷史不同；需核准替換目前登錄指紋，未覆寫');
  commit([...current.entries.filter(x=>x.project.id!==p.id),e]);return {changed:true,metadata:metadata(e),...summary()};
 }
 function remove(projectId,{expectedEntryFingerprint}={}){
  sameBaseline();const old=find(projectId);if(!old)throw Error('工作區專案不存在');
  if(expectedEntryFingerprint!==old.entryFingerprint)throw Error('需核准移除此登錄目前指紋');
  commit(current.entries.filter(x=>x.project.id!==projectId));return {removed:projectId,...summary()};
 }
 function exportBundle(ids){
  sameBaseline();let selected;
  if(ids===undefined)selected=current.entries.slice();
  else{if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(x=>!id(x)||!find(x)))throw Error('工作區匯出選取無效');selected=ids.map(find).sort((a,b)=>cmp(a.project.id,b.project.id));}
  const body={format:BUNDLE,schemaVersion:VERSION,createdAt:clock(now),projects:selected},out={...body,fingerprint:R.fingerprint(body)};
  if(bytes(R.canonical(out))>lim.maxBundleBytes)throw Error('工作區匯出封包超過容量，請分組匯出');
  return copy(out);
 }
 function planRestore(input){
  sameBaseline();const checked=inspectBundle(input,{limits:lim}),changes=checked.bundle.projects.map(e=>{
   const incoming=metadata(e),local=find(incoming.id);
   return {id:incoming.id,status:!local?'new':local.entryFingerprint===incoming.entryFingerprint?'identical':'conflict',current:local?metadata(local):null,incoming};
  });
  const plan={format:PLAN,schemaVersion:VERSION,baselineFingerprint:R.fingerprint(current),bundleFingerprint:checked.fingerprint,changes,bundle:checked.bundle};
  plan.reportFingerprint=R.fingerprint(planBody(plan));
  return copy(plan);
 }
 function applyRestore(plan,{reportFingerprint,add=[],replace=[]}={}){
  sameBaseline();
  if(!exact(plan,['format','schemaVersion','baselineFingerprint','bundleFingerprint','changes','bundle','reportFingerprint'])||plan.format!==PLAN||plan.schemaVersion!==VERSION||typeof reportFingerprint!=='string'||reportFingerprint!==plan.reportFingerprint)throw Error('工作區復原需明確核准完整計畫指紋');
  if(plan.baselineFingerprint!==R.fingerprint(current))throw Error('本機工作區已變更，復原計畫過期；未寫入');
  const actual=planRestore(plan.bundle);
  if(plan.reportFingerprint!==actual.reportFingerprint||R.fingerprint(planBody(plan))!==actual.reportFingerprint||plan.bundleFingerprint!==actual.bundleFingerprint)throw Error('工作區復原計畫指紋不符；未寫入');
  if(!Array.isArray(add)||!Array.isArray(replace)||add.length+replace.length>lim.maxProjects||new Set(add).size!==add.length||add.some(x=>!id(x)))throw Error('復原選取清單無效');
  const changeMap=new Map(actual.changes.map(x=>[x.id,x])),replaceMap=new Map();
  for(const item of replace){
   if(!exact(item,['id','currentEntryFingerprint','incomingEntryFingerprint'])||!id(item.id)||replaceMap.has(item.id)||add.includes(item.id))throw Error('替換核准清單無效');
   const change=changeMap.get(item.id);
   if(change?.status!=='conflict'||item.currentEntryFingerprint!==change.current.entryFingerprint||item.incomingEntryFingerprint!==change.incoming.entryFingerprint)throw Error('替換核准與目前或來源登錄指紋不符；未寫入');
   replaceMap.set(item.id,item);
  }
  for(const projectId of add)if(changeMap.get(projectId)?.status!=='new')throw Error('新增核准不符合計畫；同 ID 替換需獨立核准');
  const selected=new Set([...add,...replaceMap.keys()]);
  if(!selected.size)return {changed:false,added:[],replaced:[],skipped:actual.changes.map(x=>x.id),...summary()};
  const next=current.entries.filter(e=>!selected.has(e.project.id)).concat(actual.bundle.projects.filter(e=>selected.has(e.project.id)));
  // Validate every selected entry and all resulting size/identity bounds before
  // a single localStorage setItem. Nothing in the running editor is adopted.
  commit(next);
  return {changed:true,added:[...add],replaced:[...replaceMap.keys()],skipped:actual.changes.map(x=>x.id).filter(x=>!selected.has(x)),...summary()};
 }
 if(storage)refresh();
 return {list,open,register,remove,exportBundle,planRestore,applyRestore,refresh,summary};
}
return {create,inspectBundle,defaults};
});
