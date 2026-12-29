/* Author-granted player interaction commands, versioned deterministic route
   replay. The portable factory is fixed source; no user code/network. */
(function(root,f){
 const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./interaction.js'):root.UGEInteraction);
 api.portableRuntime=f;
 if(typeof module==='object')module.exports=api;else root.UGEPlayerCommands=api;
})(globalThis,function portableRuntime(C,I){
'use strict';
const VERSION=2,LEGACY_VERSION=1,FORMAT='uge-player-save',MAX_STEPS=10000,MAX_BYTES=2*1024*1024,MAX_COMMAND_BYTES=32*1024,MAX_PAGE_PERMISSIONS=512;
const ACTIONS=Object.freeze(['search','read_record','write_note','revise_note']);
const ID=/^[a-z][a-z0-9_]{0,63}$/;
const validId=x=>typeof x==='string'&&ID.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>rec(x)&&Object.hasOwn(x,k);
const exact=(x,keys)=>rec(x)&&Object.getOwnPropertySymbols(x).length===0&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
const fail=x=>{throw Error(x);};
const clone=x=>JSON.parse(JSON.stringify(x));
const dense=x=>{if(!Array.isArray(x)||Object.getOwnPropertySymbols(x).length||Object.keys(x).length!==x.length)return false;for(let i=0;i<x.length;i++)if(!Object.hasOwn(x,i))return false;return true;};
function byteLength(s){
 // UTF-8 size of JS text, including replacement encoding of isolated
 // surrogates; works in plain Node, browsers and isolated VM tests.
 if(typeof TextEncoder==='function')return new TextEncoder().encode(s).length;
 let n=0;for(const c of s){const v=c.codePointAt(0);n+=v<=0x7f?1:v<=0x7ff?2:v<=0xffff?3:4;}return n;
}
function bounded(raw,limit=MAX_BYTES){
 if(typeof raw!=='string'||raw.length>limit||byteLength(raw)>limit)fail('玩家指令或存檔文字超限');
 return raw;
}
function canonical(value){
 const seen=new Set();
 function visit(v,depth){
  if(depth>128)fail('專案 JSON 深度超限');
  if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
  if((!rec(v)&&!Array.isArray(v))||seen.has(v)||Object.getOwnPropertySymbols(v).length)fail('專案不是完整 JSON 資料');
  seen.add(v);let out;
  if(Array.isArray(v)){
   if(!dense(v))fail('專案 JSON 陣列不完整');
   const xs=[];for(let n=0;n<v.length;n++){if(!Object.hasOwn(v,n))fail('專案 JSON 陣列不完整');xs.push(visit(v[n],depth+1));}
   out='['+xs.join(',')+']';
  }else out='{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+visit(v[k],depth+1)).join(',')+'}';
  seen.delete(v);return out;
 }
 return visit(value,0);
}
function validate(p){
 const errors=[],warnings=[];
 if(p?.playerCommands==null)return {errors,warnings};
 const config=p.playerCommands;
 if(!exact(config,['schemaVersion','pages'])||config.schemaVersion!==1||!Array.isArray(config.pages)||config.pages.length>MAX_PAGE_PERMISSIONS||!dense(config.pages))return {errors:['玩家指令權限格式或版本無效／超限'],warnings};
 if(!rec(p.interaction))errors.push('玩家指令權限必須先啟用敘事互動');
 const pages=new Map(),duplicate=new Set();let pageCount=0;
 if(Array.isArray(p.scenes))outer:for(const s of p.scenes)if(Array.isArray(s?.pages))for(const pg of s.pages){
  if(++pageCount>100000){errors.push('玩家指令頁面索引超限');break outer;}
  if(validId(pg?.id)){if(pages.has(pg.id))duplicate.add(pg.id);pages.set(pg.id,pg);}
 }
 const seen=new Set();
 for(const entry of config.pages){
  if(!exact(entry,['page','actions'])||!validId(entry.page)||!pages.has(entry.page)||duplicate.has(entry.page)||seen.has(entry.page)){errors.push('玩家指令權限：頁面 ID 無效、重複或不存在');continue;}
  seen.add(entry.page);
  if(!Array.isArray(entry.actions)||!entry.actions.length||entry.actions.length>ACTIONS.length||!dense(entry.actions)||new Set(entry.actions).size!==entry.actions.length||entry.actions.some(a=>!ACTIONS.includes(a)))errors.push('玩家指令權限：未知、重複或空白動作 '+entry.page);
 }
 if(config.pages.length)warnings.push('玩家直接互動是頁面限定的動態命令；只支援明確宣告此功能的轉接器，不得假裝固定路線涵蓋所有玩家輸入。');
 return {errors,warnings};
}
function checkedProject(p){
 if(!C?.validate)fail('完整玩家命令工作階段需要敘事核心');
 const core=C.validate(p),ext=validate(p),errors=[...(core.errors||[]),...ext.errors];
 if(errors.length)fail('專案無法執行玩家指令：'+[...new Set(errors)].join('；'));
 return p;
}
function preflight(p,{supportsPlayerCommands=false}={}){
 const extension=validate(p),errors=[...extension.errors],warnings=[...extension.warnings];
 if(typeof supportsPlayerCommands!=='boolean')errors.push('播放器動態能力旗標無效');
 if(!C?.validate)errors.push('預檢需要敘事核心');
 else try{const base=C.validate(p);errors.push(...(base.errors||[]));warnings.push(...(base.warnings||[]));}catch{errors.push('專案無法驗證');}
 const dynamicRequired=Array.isArray(p?.playerCommands?.pages)&&p.playerCommands.pages.length>0;
 const result={errors:[],warnings:[],dynamicRequired,dynamicVerified:false,authoredScan:null,requiresReview:dynamicRequired};
 if(dynamicRequired&&!supportsPlayerCommands)errors.push('目標轉接器未支援頁面限定的玩家直接互動，不可省略指令語義');
 if(!errors.length&&dynamicRequired){
  if(!C?.scan)errors.push('動態預檢需要作者路線掃描核心');
  else{
   try{
    const scan=C.scan(p);result.authoredScan={visited:scan.visited,truncated:!!scan.truncated,incomplete:!!scan.incomplete,dead:[...(scan.dead||[])],unreachable:[...(scan.unreachable||[])],endings:[...(scan.endings||[])],eventFailures:clone(scan.eventFailures||[])};
    // Any default author-only path that attempts an invalid transaction is a
    // real reachable failure; free input does not justify hiding that error.
    errors.push(...(scan.errors||[]));
    if(scan.truncated)errors.push('作者路線掃描超限；無法完成既有作者事件的預檢');
    if(scan.dead?.length)warnings.push('僅作者路線存在無可用選項：'+scan.dead.join(', ')+'；可能需玩家互動解鎖，必須實際試玩，並未證明動態可達');
    if(scan.unreachable?.length)warnings.push('僅作者路線未抵達：'+scan.unreachable.join(', ')+'；不代表玩家互動後必然不可達');
    if(!scan.endings?.length)warnings.push('僅作者路線未找到結局；未驗證自由玩家輸入後可否完成');
   }catch(error){errors.push('作者路線掃描無法完成：'+(error?.message||String(error)));}
  }
  warnings.push('預檢僅涵蓋不輸入玩家命令的作者路線；自由檢索／手記輸入不能窮舉，不可標示動態路線已完整驗證。');
 }
 result.errors=[...new Set(errors)];result.warnings=[...new Set(warnings)];return result;
}
function revision(p){
 checkedProject(p);
 const s=canonical(p);let a=2166136261,b=2246822507;
 for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b^s.charCodeAt(i),3266489909);}
 return s.length+'-'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
function anchor(p,pos){
 if(!rec(pos)||!validId(pos.scene)||typeof pos.ended!=='boolean')fail('玩家位置無效');
 const s=Array.isArray(p?.scenes)?p.scenes.find(x=>x?.id===pos.scene):undefined;
 if(!s||!Array.isArray(s.pages)||!s.pages.length||!Array.isArray(s.choices)||!Number.isSafeInteger(pos.index)||pos.index<0||pos.index>s.pages.length)fail('玩家位置或頁面無效');
 const pg=s.pages[pos.index];
 return {scene:s.id,page:pos.ended?null:pg?.id??null,kind:pos.ended?'end':pg?'page':s.choices.length?'choice':'continue'};
}
function permissions(p,pos){
 const v=validate(p);if(v.errors.length)fail(v.errors.join('；'));
 if(!p?.playerCommands||!pos)return [];
 const at=anchor(p,pos);if(at.kind!=='page')return [];
 return [...(p.playerCommands.pages.find(x=>x.page===at.page)?.actions||[])];
}
function safeText(value,max){
 return typeof value==='string'&&value.length<=max&&value.trim().length>0&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value);
}
function normalizeCommand(command){
 if(!rec(command)||typeof command.type!=='string')fail('玩家指令格式無效');
 if(command.type==='advance'){
  if(!exact(command,['type','choice'])||command.choice!==null&&!validId(command.choice))fail('前進指令格式或選項 ID 無效');
  return {type:'advance',choice:command.choice};
 }
 if(command.type!=='interaction'||!exact(command,['type','action']))fail('未知玩家指令');
 const a=command.action;
 if(!rec(a)||!ACTIONS.includes(a.type))fail('不允許的玩家互動動作');
 switch(a.type){
  case 'search':
   if(!exact(a,['type','query'])||!I?.parseQuery)fail('檢索指令格式無效');
   // Validate but preserve the actual authored/player text for exact replay.
   I.parseQuery(a.query);break;
  case 'read_record':
   if(!exact(a,['type','record'])||!validId(a.record))fail('閱讀指令格式或檔案 ID 無效');
   break;
  case 'write_note':case 'revise_note':
   if(!exact(a,['type','note','title','text'])||!validId(a.note)||!safeText(a.title,256)||!safeText(a.text,4096))fail('手記指令格式、ID 或文字超限');
   break;
 }
 const result=clone(command);bounded(JSON.stringify(result),MAX_COMMAND_BYTES);
 return result;
}
function normalizeRoute(route,version=VERSION){
 if(version!==VERSION&&version!==LEGACY_VERSION)fail('未知玩家路線版本');
 if(!Array.isArray(route)||route.length>MAX_STEPS||!dense(route))fail('玩家指令路線格式或步數超限');
 const out=[];
 let bytes=2;
 for(let i=0;i<route.length;i++){
  if(!Object.hasOwn(route,i))fail('玩家指令路線不完整');
  let cmd;
  if(version===LEGACY_VERSION){
   if(route[i]!==null&&!validId(route[i]))fail('舊版前進路線指令無效：'+(i+1));
   cmd={type:'advance',choice:route[i]};
  }else cmd=normalizeCommand(route[i]);
  bytes+=byteLength(JSON.stringify(cmd))+(i?1:0);
  if(bytes>MAX_BYTES)fail('玩家指令路線文字超限');
  out.push(cmd);
 }
 return out;
}
function applyInteraction(p,pos,command){
 const cmd=normalizeCommand(command);
 if(cmd.type!=='interaction')fail('此執行入口只接受玩家互動指令');
 const allowed=permissions(p,pos);
 if(!allowed.includes(cmd.action.type))fail('此頁並未授權該玩家互動：'+cmd.action.type);
 if(!pos?.interaction||!I?.apply)fail('玩家尚未初始化敘事互動狀態');
 // All gameplay data except the interaction snapshot is untouched. Do not
 // call Core.next/start: page enter effects and once-events must not rerun.
 const result=I.apply(p,pos.interaction,cmd.action);
 return {position:{...clone(pos),interaction:clone(result.state)},result:clone(result.result)};
}
function apply(p,pos,command){
 const validated=validate(p);if(validated.errors.length)fail(validated.errors.join('；'));
 const cmd=normalizeCommand(command);
 if(cmd.type==='interaction')return applyInteraction(p,pos,cmd);
 if(!C?.next||!C?.available)fail('前進指令需要敘事核心');
 const at=anchor(p,pos);
 if(at.kind==='end')fail('故事已結束，不能再前進');
 if(at.kind==='choice'){
  if(cmd.choice===null||!C.available(p,pos).some(c=>c.id===cmd.choice))fail('目前沒有該選項：'+String(cmd.choice));
 }else if(cmd.choice!==null)fail('此位置不是選擇點');
 const next=cmd.choice===null?C.next(p,pos):C.next(p,pos,cmd.choice);
 return {position:clone(next),result:null};
}
function identity(expected){
 if(!exact(expected,['format','project','revision'])||typeof expected.format!=='string'||!expected.format||expected.format.length>64||!validId(expected.project)||typeof expected.revision!=='string'||!expected.revision||expected.revision.length>256)fail('玩家存檔相容規格無效');
 return expected;
}
function readSave(raw,expected){
 const meta=identity(expected);
 let input;
 try{input=JSON.parse(bounded(raw));}catch(error){fail('玩家存檔不是有效且有界的 JSON：'+(error?.message||String(error)));}
 if(!exact(input,['format','saveVersion','project','revision','route'])||input.format!==meta.format||input.project!==meta.project||input.revision!==meta.revision)fail('玩家存檔與專案／版本／格式不相容');
 return normalizeRoute(input.route,input.saveVersion);
}
function writeSave(route,expected,version=VERSION){
 const meta=identity(expected),normalized=normalizeRoute(route,VERSION);
 if(version!==VERSION&&version!==LEGACY_VERSION)fail('未知玩家存檔版本');
 if(version===LEGACY_VERSION&&normalized.some(c=>c.type!=='advance'))fail('舊版存檔不能表示玩家直接互動指令');
 return bounded(JSON.stringify({format:meta.format,saveVersion:version,project:meta.project,revision:meta.revision,route:version===LEGACY_VERSION?normalized.map(c=>c.choice):normalized}));
}
function replay(project,route,version=VERSION){
 checkedProject(project);
 const normalized=normalizeRoute(route,version),positions=[clone(C.start(project))],results=[];
 for(let i=0;i<normalized.length;i++){
  try{const next=apply(project,positions[positions.length-1],normalized[i]);positions.push(next.position);results.push(next.result);}
  catch(error){fail('玩家路線第 '+(i+1)+' 步無法重放：'+(error?.message||String(error)));}
 }
 return {route:normalized,positions,results,position:clone(positions[positions.length-1])};
}
function create(project,route=[],version=VERSION){
 // Do not observe later edits of the caller's project or hand out mutable
 // internal positions. Saves contain command history, never trusted state.
 const p=clone(checkedProject(project)),meta={format:FORMAT,project:p.id,revision:revision(p)};
 const envelopeOverhead=byteLength(writeSave([],meta))-2;
 let built=replay(p,route,version),commands=built.route,positions=built.positions,results=built.results;
 let commandBytes=commands.map(c=>byteLength(JSON.stringify(c)));
 let routeBytes=2+commandBytes.reduce((n,x,i)=>n+x+(i?1:0),0);
 if(envelopeOverhead+routeBytes>MAX_BYTES)fail('玩家路線超過存檔上限');
 const current=()=>positions[positions.length-1];
 const snapshot=()=>clone(current());
 function execute(command){
  const cmd=normalizeCommand(command),size=byteLength(JSON.stringify(cmd)),n=size+(commands.length?1:0);
  if(commands.length>=MAX_STEPS||envelopeOverhead+routeBytes+n>MAX_BYTES)fail('玩家路線或存檔容量已達上限');
  const next=apply(p,current(),cmd);
  commands.push(cmd);positions.push(next.position);results.push(next.result);commandBytes.push(size);routeBytes+=n;
  return {position:snapshot(),result:clone(next.result)};
 }
 function rollback(){
  if(commands.length){
   const size=commandBytes.pop();const comma=commands.length>1?1:0;routeBytes-=size+comma;
   commands.pop();positions.pop();results.pop();
  }
  return snapshot();
 }
 function restart(){
  const first=clone(C.start(p));
  commands=[];positions=[first];results=[];commandBytes=[];routeBytes=2;return snapshot();
 }
 function load(raw){
  const nextRoute=readSave(raw,meta),next=replay(p,nextRoute);
  const bytes=next.route.map(c=>byteLength(JSON.stringify(c))),size=2+bytes.reduce((n,x,i)=>n+x+(i?1:0),0);
  if(envelopeOverhead+size>MAX_BYTES)fail('玩家路線超過存檔上限');
  commands=next.route;positions=next.positions;results=next.results;commandBytes=bytes;routeBytes=size;return snapshot();
 }
 return {
  snapshot,execute,advance:(choice=null)=>execute({type:'advance',choice}),rollback,restart,load,
  serialize:()=>writeSave(commands,meta),route:()=>clone(commands),canRollback:()=>commands.length>0,
  permissions:()=>permissions(p,current()),interactionView:()=>current().interaction===undefined?null:I.view(p,current().interaction),
  lastResult:()=>results.length?clone(results[results.length-1]):null,revision:meta.revision,projectId:meta.project
 };
}
return {validate,preflight,permissions,anchor,apply,applyInteraction,normalizeCommand,normalizeRoute,readSave,writeSave,replay,create,revision,ACTIONS,FORMAT,VERSION,LEGACY_VERSION,MAX_STEPS,MAX_BYTES,MAX_COMMAND_BYTES};
});
