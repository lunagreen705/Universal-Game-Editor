/* Portable typed player command checkpoint. No graph/native save guesses. */
(function(root,f){
 const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./player-commands.js'):root.UGEPlayerCommands,typeof module==='object'?require('./web-adapter.js'):root.UGEWeb);
 if(typeof module==='object')module.exports=api;else root.UGECheckpointV2=api;
})(globalThis,function(C,P,W){
'use strict';
const FORMAT='uge-portable-checkpoint',VERSION=2,MAX_BYTES=8*1024*1024;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const exact=(x,keys)=>plain(x)&&!Object.getOwnPropertySymbols(x).length&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
function fail(message){throw Error(message);}
function canonical(v){
 const active=new Set();
 function visit(x,depth){
  if(depth>128)fail('JSON 深度超限');
  if(x===null||typeof x==='string'||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x))return JSON.stringify(x);
  if((!plain(x)&&!Array.isArray(x))||active.has(x)||Object.getOwnPropertySymbols(x).length)fail('資料不是完整 JSON');
  active.add(x);let out;
  if(Array.isArray(x)){
   if(Object.keys(x).length!==x.length)fail('陣列不完整');
   out='['+Array.from({length:x.length},(_,i)=>{if(!Object.hasOwn(x,i))fail('陣列不完整');return visit(x[i],depth+1);}).join(',')+']';
  }else out='{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+visit(x[k],depth+1)).join(',')+'}';
  active.delete(x);return out;
 }
 return visit(v,0);
}
const equal=(a,b)=>canonical(a)===canonical(b);
function bounded(raw,limit=MAX_BYTES){
 if(typeof raw!=='string'||raw.length>limit||new TextEncoder().encode(raw).length>limit)fail('存檔非文字或容量超限');
 return raw;
}
function parse(raw,limit){bounded(raw,limit);try{return JSON.parse(raw);}catch{fail('存檔不是有效 JSON');}}
function compare(a,b,where){if(!equal(a,b))fail(where+' 與完整確切重放不符');}
function localeRevision(options){
 const s=canonical(options.webOptions.locales??[]);let a=2166136261,b=2246822507;
 for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b^s.charCodeAt(i),3266489909);}
 return s.length+'-'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
function hasWeb(options){return Object.hasOwn(options,'webOptions')&&options.webOptions!==undefined;}
function web(p,options){
 if(!hasWeb(options))fail('必須明確提供原始 Web 匯出的媒體／語系選項（無素材時可用 {}）');
 const runtime=W.createRuntime(p,options.webOptions);
 if(!runtime.hasPlayerCommands)fail('此 Web 專案未啟用 v2 玩家直接互動；請使用相容的 v1 工具');
 return runtime;
}
function build(p,commands,options={}){
 const revision=P.revision(p),route=P.normalizeRoute(commands,P.VERSION);
 // Check actual independent save envelope size as well as normalized route.
 P.writeSave(route,{format:P.FORMAT,project:p.id,revision});
 const host=hasWeb(options)?web(p,options):null;
 if(host)P.writeSave(route,{format:'uge-web-save',project:p.id,revision:host.revision});
 let pos=C.start(p),entry=P.anchor(p,pos);const steps=[];
 if(host)compare(pos,host.snapshot(),'Web 入口');
 for(let i=0;i<route.length;i++){
  const command=route[i],from=P.anchor(p,pos);
  let result;
  try{result=P.apply(p,pos,command);}
  catch(e){fail('玩家路線第 '+(i+1)+' 步無法重放：'+(e?.message||String(e)));}
  pos=result.position;
  if(host){
   const projected=command.type==='advance'?{position:host.advance(command.choice),result:null}:host.interact(command.action);
   compare(projected.position,pos,'Web 第 '+(i+1)+' 步狀態');compare(projected.result,result.result,'Web 第 '+(i+1)+' 步回應');
  }
  steps.push({from,command,to:P.anchor(p,pos)});
 }
 if(host)compare(host.route(),route,'Web 玩家路線');
 const checkpoint={format:FORMAT,schemaVersion:VERSION,projectId:p.id,revision,webRevision:host?.revision??null,webLocaleRevision:host?localeRevision(options):null,entry,route:steps,position:C.clone(pos)};
 bounded(canonical(checkpoint));return {checkpoint,host,commands:route};
}
function create(p,commands=[],options={}){return build(p,commands,options).checkpoint;}
function verify(p,input,options={}){
 const cp=typeof input==='string'?parse(input):input;
 if(!exact(cp,['format','schemaVersion','projectId','revision','webRevision','webLocaleRevision','entry','route','position'])||cp.format!==FORMAT||cp.schemaVersion!==VERSION||cp.projectId!==p.id||cp.revision!==P.revision(p)||!(cp.webRevision===null||typeof cp.webRevision==='string')||!Array.isArray(cp.route)||cp.route.length>P.MAX_STEPS)fail('存檔專案、版本或格式不相容；此工具只接受 v2');
 bounded(canonical(cp));
 if(cp.webRevision!==null&&!hasWeb(options))fail('此存檔已綁定 Web 媒體修訂；必須提供原始匯出選項核對');
 if(cp.webRevision===null&&hasWeb(options))fail('此存檔尚未綁定 Web 媒體；請使用明確的 bindWeb 操作');
 const commands=cp.route.map((step,i)=>{
  if(!exact(step,['from','command','to']))fail('路線第 '+(i+1)+' 步格式無效');
  return step.command;
 });
 const rebuilt=build(p,commands,options);
 if(cp.webRevision!==rebuilt.checkpoint.webRevision||cp.webLocaleRevision!==rebuilt.checkpoint.webLocaleRevision)fail('Web 專案或媒體修訂不相容');
 compare(cp,rebuilt.checkpoint,'可攜存檔');
 return {checkpoint:rebuilt.checkpoint,position:C.clone(rebuilt.checkpoint.position),commands:rebuilt.commands};
}
const serialize=(p,input,options={})=>canonical(verify(p,input,options).checkpoint);
function supported(engine){if(!['web','player'].includes(engine))fail('目標引擎不支援 v2 自由玩家命令；不能轉為 v1 或固定狀態圖：'+String(engine));}
function importSave(p,raw,{engine,webOptions}={}){
 supported(engine);
 const input=parse(raw,P.MAX_BYTES);
 if(input?.saveVersion!==P.VERSION)fail('此工具只接受 v2 玩家存檔，不會轉換 v1');
 const options=webOptions===undefined?{}:{webOptions};
 const revision=engine==='web'?web(p,options).revision:P.revision(p);
 const commands=P.readSave(raw,{format:engine==='web'?'uge-web-save':P.FORMAT,project:p.id,revision});
 const rebuilt=build(p,commands,options);
 if(engine==='web'){
  const restored=web(p,options);
  compare(restored.load(raw),rebuilt.checkpoint.position,'Web 原始存檔');
  compare(restored.route(),commands,'Web 原始路線');
 }else{
  const restored=P.create(p);
  compare(restored.load(raw),rebuilt.checkpoint.position,'獨立玩家原始存檔');
  compare(restored.route(),commands,'獨立玩家原始路線');
 }
 return rebuilt.checkpoint;
}
function bindWeb(p,input,webOptions){
 const verified=verify(p,input);
 return create(p,verified.commands,{webOptions});
}
function exportSave(p,input,engine,options={}){
 supported(engine);
 const verified=verify(p,input,options),cp=verified.checkpoint,commands=verified.commands;
 if(engine==='web'){
  if(cp.webRevision===null)fail('尚未綁定 Web 匯出媒體，請先使用 bindWeb');
  const runtime=web(p,options),raw=P.writeSave(commands,{format:'uge-web-save',project:p.id,revision:cp.webRevision});
  compare(runtime.load(raw),cp.position,'Web 匯出存檔');compare(runtime.route(),commands,'Web 匯出路線');
  return runtime.serialize();
 }
 if(cp.webRevision!==null&&options.acknowledgeUnboundPlayer!==true)fail('獨立玩家存檔不含 Web 媒體綁定；必須明確確認 acknowledgeUnboundPlayer');
 const runtime=P.create(p,commands);compare(runtime.snapshot(),cp.position,'獨立玩家匯出狀態');
 return runtime.serialize();
}
return {FORMAT,VERSION,MAX_BYTES,create,verify,serialize,importSave,exportSave,bindWeb,revision:P.revision};
});
