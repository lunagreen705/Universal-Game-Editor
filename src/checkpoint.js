/* Portable narrative route checkpoints. Only authored UGE data and the exact
   text save schemas are accepted; no native engine binaries or pickle. */
(function(root,f){
 const api=f(typeof module==='object'?require('./core.js'):root.UGE,
  typeof module==='object'?require('./web-adapter.js'):root.UGEWeb,
  typeof module==='object'?require('./godot-adapter.js'):root.UGEGodot,
  typeof module==='object'?require('./unity-adapter.js'):root.UGEUnity,
  typeof module==='object'?require('./unreal-adapter.js'):root.UGEUnreal,typeof module==='object'?require('./godot-av.js'):root.UGEGodotAV);
 if(typeof module==='object')module.exports=api;else root.UGECheckpoint=api;
})(globalThis,function(C,W,G,U,N,AV){
'use strict';
const FORMAT='uge-portable-checkpoint',VERSION=1,MAX_STEPS=10000,MAX_BYTES=8*1024*1024;
const enc=new TextEncoder(),plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const validId=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const fail=s=>{throw Error(s);};
function canonical(x){
 const active=new Set();
 function visit(v,depth){
  if(depth>128)fail('JSON 深度超限');
  if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
  if((!plain(v)&&!Array.isArray(v))||active.has(v)||Object.getOwnPropertySymbols(v).length)fail('資料不是完整 JSON');
  active.add(v);let out;
  if(Array.isArray(v)){
   if(Object.keys(v).length!==v.length)fail('陣列不完整');
   out='['+Array.from({length:v.length},(_,i)=>{if(!Object.hasOwn(v,i))fail('陣列不完整');return visit(v[i],depth+1);}).join(',')+']';
  }else out='{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+visit(v[k],depth+1)).join(',')+'}';
  active.delete(v);return out;
 }
 return visit(x,0);
}
const equal=(a,b)=>canonical(a)===canonical(b);
function boundedText(raw,limit=MAX_BYTES){
 if(typeof raw!=='string'||raw.length>limit||enc.encode(raw).byteLength>limit)fail('存檔非文字或容量超限');
 return raw;
}
function parse(raw,limit=MAX_BYTES){boundedText(raw,limit);try{return JSON.parse(raw);}catch(e){fail('存檔不是有效 JSON');}}
function checkedProject(p){if(p?.playerCommands?.pages?.length)fail("可攜進度 v1 不支援自由玩家指令；請使用 Web／獨立玩家命令 v2 存檔");const v=C.validate(p);if(v.errors.length)fail('專案無法重放：'+v.errors.join('；'));return p;}
function revision(p){
 checkedProject(p);
 // Exact current graph adapter compatibility fingerprint (not authentication).
 const s=canonical(p);let a=2166136261,b=2246822507;
 for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b^s.charCodeAt(i),3266489909);}
 return s.length+'-'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
function commandsOk(commands){
 if(!Array.isArray(commands)||commands.length>MAX_STEPS||Object.keys(commands).length!==commands.length)fail('路線指令清單無效或超限');
 for(let i=0;i<commands.length;i++)if(!Object.hasOwn(commands,i)||(commands[i]!==null&&!validId(commands[i])))fail('選項指令無效：'+(i+1));
 return commands;
}
function anchor(p,pos){
 const s=C.lookup(p,pos.scene),page=s?.pages[pos.index];
 if(!s)fail('路線場次不存在');
 return {scene:s.id,page:pos.ended?null:page?.id??null,kind:pos.ended?'end':page?'page':s.choices.length?'choice':'continue'};
}
function move(p,pos,action){
 if(pos.ended)fail('劇情已結束，不能再前進');
 const a=anchor(p,pos);
 if(a.kind==='choice'){
  if(action===null||!C.available(p,pos).some(c=>c.id===action))fail('目前沒有該選項：'+String(action));
 }else if(action!==null)fail('此位置不是選擇點，不能套用選項');
 return action===null?C.next(p,pos):C.next(p,pos,action);
}
function* replay(p,commands){
 commandsOk(commands);
 let pos=C.start(p);yield pos;
 for(let i=0;i<commands.length;i++){
  try{pos=move(p,pos,commands[i]);}catch(e){fail('路線第 '+(i+1)+' 步無法重放：'+(e?.message||String(e)));}
  yield pos;
 }
}
function create(p,commands=[]){
 const rev=revision(p),steps=[],iter=replay(p,commands),first=iter.next().value,entry=anchor(p,first);
 let pos=first;
 for(let i=0;i<commands.length;i++){
  const next=iter.next().value;
  steps.push({from:anchor(p,pos),action:commands[i],to:anchor(p,next)});pos=next;
 }
 const checkpoint={format:FORMAT,schemaVersion:VERSION,projectId:p.id,revision:rev,entry,route:steps,position:C.clone(pos)};
 boundedText(JSON.stringify(checkpoint));return checkpoint;
}
function verify(p,input){
 const rev=revision(p),cp=typeof input==='string'?parse(input):input;
 if(!exact(cp,['format','schemaVersion','projectId','revision','entry','route','position'])||cp.format!==FORMAT||cp.schemaVersion!==VERSION||cp.projectId!==p.id||cp.revision!==rev||!Array.isArray(cp.route)||cp.route.length>MAX_STEPS||Object.keys(cp.route).length!==cp.route.length)fail('存檔專案、版本、格式或路線不相容');
 // Object form is a local API convenience; check all values are serializable
 // before comparing. Never install or trust a saved position directly.
 boundedText(canonical(cp));
 const commands=[];
 for(let i=0;i<cp.route.length;i++){
  const step=cp.route[i];
  if(!exact(step,['from','action','to'])||(step.action!==null&&!validId(step.action)))fail('存檔路線第 '+(i+1)+' 步格式無效');
  commands.push(step.action);
 }
 const rebuilt=create(p,commands);
 if(!equal(cp.entry,rebuilt.entry))fail('存檔入口穩定 ID 不符');
 for(let i=0;i<cp.route.length;i++)if(!equal(cp.route[i],rebuilt.route[i]))fail('存檔第 '+(i+1)+' 步場次、頁面或選項 ID 不符');
 if(!equal(cp.position,rebuilt.position))fail('存檔敘事狀態、事件或 RPG 與確切重放不符');
 return {checkpoint:rebuilt,position:C.clone(rebuilt.position),commands};
}
const serialize=(p,input)=>JSON.stringify(verify(p,input).checkpoint);
function ensureMatch(expected,actual,where){
 if(!equal(expected,actual))fail(where+' 與核心完整狀態不符');
}
function graphFor(p,engine,mediaOptions){
 let graph,wire;
 if(engine==='godot')graph=G.buildGraph(p);
 else if(engine==='godot-av'){if(!AV)fail('Godot AV 模組尚未載入');graph=AV.buildGraph(p,mediaOptions||{});}
 else if(engine==='unity')graph=U.buildGraph(p);
 else if(engine==='unreal'){
  // Source and data export must actually be supported, not just the underlying
  // Godot graph. compile enforces the Unreal data/Unicode limits too.
  wire=N.compile(p)['Content/UGE/story.uge'];graph=N.buildGraph(p);
 }else fail('不支援的狀態圖引擎：'+engine);
 const nodes=new Map();
 if(engine==='unity'){
  for(const n of graph.nodes)nodes.set(n.id,{position:JSON.parse(n.snapshotJson),edges:n.edges});
 }else for(const [id,n] of Object.entries(graph.nodes))nodes.set(id,{position:n.position,edges:n.edges});
 return {projectId:graph.projectId,revision:graph.revision,entry:graph.entry,nodes,artifact:graph,wire};
}
function sourceGraphMatches(graph,engine,sourceGraph,currentGraph){
 // A path-only save cannot identify an older generator's node ordering:
 // require its actual artifact or an explicit current-generator assertion.
 if(sourceGraph===undefined){
  if(currentGraph!==true)fail('路線節點存檔需提供原始匯出狀態圖，或明確確認來源為目前轉接器版本');
  return;
 }
 if(engine==='unreal'){
  if(boundedText(sourceGraph,N.MAX_GRAPH_TEXT_BYTES).replaceAll('\r\n','\n')!==graph.wire)fail('Unreal 原匯出狀態圖與目前轉接器不一致，不能猜測節點 ID');
 }else{
  const parsed=parse(sourceGraph,(engine==='godot'||engine==='godot-av')?G.MAX_GRAPH_BYTES:U.MAX_BYTES);
  if(!equal(parsed,graph.artifact))fail('原匯出狀態圖與目前轉接器不一致，不能猜測節點 ID');
 }
}
function webPlayer(p,webOptions){return W.createRuntime(p,webOptions||{});}
function replayWeb(p,player,commands){
 const iter=replay(p,commands);let core=iter.next().value;
 ensureMatch(core,player.restart(),'Web 入口');
 for(let i=0;i<commands.length;i++){
  core=iter.next().value;ensureMatch(core,player.advance(commands[i]),'Web 第 '+(i+1)+' 步');
 }
 return core;
}
function graphRouteToCommands(p,graph,route){
 if(!Array.isArray(route)||!route.length||route.length>10000||route[0]!==graph.entry)fail('引擎存檔入口或路線長度不相容');
 let pos=C.start(p);
 ensureMatch(pos,graph.nodes.get(graph.entry)?.position,'狀態圖入口');
 const commands=[];
 for(let i=1;i<route.length;i++){
  const prev=graph.nodes.get(route[i-1]),target=graph.nodes.get(route[i]);
  if(!prev||!target)fail('引擎存檔第 '+i+' 步節點不存在');
  const edges=prev.edges.filter(e=>e.target===route[i]);
  if(edges.length!==1)fail(edges.length?'引擎存檔第 '+i+' 步有多個選項抵達同一節點，無法唯一還原選項 ID':'引擎存檔第 '+i+' 步不是合法相鄰節點');
  const action=edges[0].action===''?null:edges[0].action;
  pos=move(p,pos,action);ensureMatch(pos,target.position,'狀態圖第 '+i+' 步');commands.push(action);
 }
 return commands;
}
function commandsToGraphRoute(p,graph,commands){
 if(commands.length>=10000)fail('目標引擎紀錄含入口，最多 9,999 次前進');
 const route=[graph.entry],iter=replay(p,commands);
 ensureMatch(iter.next().value,graph.nodes.get(graph.entry)?.position,'狀態圖入口');
 for(let i=0;i<commands.length;i++){
  const prev=graph.nodes.get(route[i]),action=commands[i]??'';
  const edges=prev.edges.filter(e=>e.action===action);
  if(edges.length!==1)fail('目標引擎第 '+(i+1)+' 步沒有唯一的可用選項');
  const n=edges[0].target,target=graph.nodes.get(n);
  if(!target)fail('目標引擎節點不存在');
  // Graph save format omits action IDs. Refuse a lossy export that could not
  // later bridge back to the original choice history even if state matches.
  if(prev.edges.filter(e=>e.target===n).length!==1)fail('目標引擎存檔不能唯一保存第 '+(i+1)+' 步的選項 ID');
  ensureMatch(iter.next().value,target.position,'目標狀態圖第 '+(i+1)+' 步');route.push(n);
 }
 return route;
}
function unrealRead(raw){
 boundedText(raw,1024*1024);
 if(!raw.endsWith('\n'))fail('Unreal 存檔未完整結束');
 const lines=raw.split('\n').slice(0,-1).map(s=>s.endsWith('\r')?s.slice(0,-1):s);
 if(lines.length<5||lines[0]!=='UGE-UNREAL-SAVE/1')fail('Unreal 存檔格式無效');
 const int=s=>/^(0|[1-9][0-9]{0,9})$/.test(s)&&Number(s)<=0xffffffff?Number(s):null;
 const count=int(lines[3]);if(count===null||count<1||count>10000||lines.length!==count+4)fail('Unreal 存檔路線長度無效');
 const route=lines.slice(4).map(s=>{const n=int(s);if(n===null)fail('Unreal 存檔節點格式錯誤');return 'n'+n;});
 return {projectId:lines[1],revision:lines[2],route};
}
function unrealWrite(graph,route){
 const ids=route.map(s=>{if(!/^n(0|[1-9][0-9]*)$/.test(s))fail('Unreal 狀態圖節點格式錯誤');return s.slice(1);});
 return boundedText(['UGE-UNREAL-SAVE/1',graph.projectId,graph.revision,String(route.length),...ids].join('\n')+'\n',1024*1024);
}
function importSave(p,raw,{webOptions,sourceGraph,currentGraph}={}){
 boundedText(raw);checkedProject(p);
 let source,commands;
 if(/^UGE-UNREAL-SAVE\/1\r?\n/.test(raw)){
  source='unreal';const save=unrealRead(raw),graph=graphFor(p,source);
  if(save.projectId!==graph.projectId||save.revision!==graph.revision)fail('Unreal 存檔專案或版本不符');
  sourceGraphMatches(graph,source,sourceGraph,currentGraph);
  commands=graphRouteToCommands(p,graph,save.route);
 }else{
  let save;try{save=parse(raw);}catch(e){fail('無效 JSON 或不支援的原生／二進位存檔；僅接受現行 UGE 文字存檔');}
  if(save?.format==='uge-web-save'){
   source='web';boundedText(raw,W.MAX_SAVE_BYTES);
   if(!exact(save,['format','saveVersion','project','revision','route'])||save.saveVersion!==1||save.project!==p.id)fail('Web 存檔專案或格式不符');
   commands=commandsOk(save.route);
   const player=webPlayer(p,webOptions);
   // The actual Web loader verifies the exact project + embedded media fingerprint.
   const loaded=player.load(raw);
   ensureMatch(replayWeb(p,player,commands),loaded,'Web 存檔');
  }else if(save?.format==='uge-godot-save'||save?.format==='uge-unity-save'){
   source=save.format==='uge-godot-save'?'godot':'unity';boundedText(raw,1024*1024);
   if(!exact(save,['format','schema','projectId','revision','route'])||save.schema!==1||save.projectId!==p.id||!Array.isArray(save.route)||!save.route.length||save.route.length>10000||save.route.some(n=>typeof n!=='string'||!(source==='godot'?/^[na](0|[1-9][0-9]*)$/:/^n(0|[1-9][0-9]*)$/).test(n)))fail('引擎存檔專案或路線格式不符');
   let graph;
   if(source==='godot'){try{graph=graphFor(p,'godot');}catch{}if(!graph||save.revision!==graph.revision){try{graph=graphFor(p,'godot-av',webOptions);source='godot-av';}catch(e){fail('Godot 存檔版本／AV 素材不符：'+e.message);}}}
   else graph=graphFor(p,source);
   if(save.revision!==graph.revision)fail('引擎存檔版本不符');
   sourceGraphMatches(graph,source,sourceGraph,currentGraph);
   commands=graphRouteToCommands(p,graph,save.route);
  }else fail('不支援的存檔格式；僅接受現行 UGE Web/Godot/Unity/Unreal 文字存檔，不解析原生或二進位存檔');
 }
 return {source,checkpoint:create(p,commands)};
}
function exportSave(p,input,engine,{webOptions}={}){
 const {commands,position}=verify(p,input);
 if(engine==='web'){
  const player=webPlayer(p,webOptions);ensureMatch(position,replayWeb(p,player,commands),'Web 匯出結尾');
  return boundedText(player.serialize(),W.MAX_SAVE_BYTES);
 }
 if(!['godot','godot-av','unity','unreal'].includes(engine))fail('不支援的目標引擎存檔：'+engine);
 const graph=graphFor(p,engine,webOptions),route=commandsToGraphRoute(p,graph,commands);
 if(engine==='unreal')return unrealWrite(graph,route);
 return boundedText(JSON.stringify({format:'uge-'+(engine==='godot-av'?'godot':engine)+'-save',schema:1,projectId:p.id,revision:graph.revision,route}),1024*1024);
}
function textOnly(project){
 const source=C.clone(project),values=new Map();
 function redact(obj,k,where){values.set(where+'/'+k,obj[k]);obj[k]='<reviewed-text>';}
 redact(source,'title','project');
 for(const c of source.characters)redact(c,'name','character:'+c.id);
 for(const s of source.scenes){
  redact(s,'title','scene:'+s.id);
  for(const pg of s.pages)redact(pg,'text','page:'+pg.id);
  for(const ch of s.choices)redact(ch,'label','choice:'+ch.id);
 }
 return {shape:canonical(source),values};
}
function reviewTextRevision(oldProject,newProject,input){
 const old=verify(oldProject,input),sourceRevision=revision(oldProject),targetRevision=revision(newProject);
 if(oldProject.id!==newProject.id)fail('不能跨不同作品復原');
 const a=textOnly(oldProject),b=textOnly(newProject);
 if(a.shape!==b.shape)fail('版本有非純文字變更（結構、ID、順序、狀態或規則等），不允許此恢復');
 const changes=[];
 for(const [where,before] of a.values){const after=b.values.get(where);if(after!==before)changes.push({where,before,after});}
 const target=create(newProject,old.commands);
 ensureMatch(old.checkpoint.entry,target.entry,'新版本入口');
 ensureMatch(old.checkpoint.route,target.route,'新版本穩定路線');
 const oldIter=replay(oldProject,old.commands),newIter=replay(newProject,old.commands);
 for(let i=0;i<=old.commands.length;i++)ensureMatch(oldIter.next().value,newIter.next().value,'新版本第 '+i+' 步');
 return {sourceRevision,targetRevision,changes,steps:old.commands.length,position:C.clone(target.position)};
}
function recoverTextRevision(oldProject,newProject,input,approval={}){
 const report=reviewTextRevision(oldProject,newProject,input);
 if(!exact(approval,['reviewed','sourceRevision','targetRevision'])||approval.reviewed!==true||approval.sourceRevision!==report.sourceRevision||approval.targetRevision!==report.targetRevision)fail('必須明確審閱並核准這兩個版本，才能恢復純文字改稿存檔');
 return create(newProject,verify(oldProject,input).commands);
}
return {revision,create,verify,serialize,importSave,exportSave,reviewTextRevision,recoverTextRevision,FORMAT,VERSION,MAX_STEPS,MAX_BYTES};
});
