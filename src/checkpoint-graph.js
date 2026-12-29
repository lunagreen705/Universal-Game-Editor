/* Bridge authored route text for opt-in graph implementations. */
(function(root,f){
 const api=f(typeof module==='object'?require('./core.js'):root.UGE,
  typeof module==='object'?require('./checkpoint.js'):root.UGECheckpoint,
  typeof module==='object'?require('./godot-timed.js'):root.UGEGodotTimed,
  typeof module==='object'?require('./godot-timed-audio.js'):root.UGEGodotTimedAudio,
  typeof module==='object'?require('./renpy-graph.js'):root.UGERenpyGraph,
  typeof module==='object'?require('./renpy-graph-av.js'):root.UGERenpyGraphAV,
  typeof module==='object'?require('./godot-reader.js'):root.UGEGodotReader,
  typeof module==='object'?require('./renpy-graph-av-audio.js'):root.UGERenpyGraphAVAudio);
 if(typeof module==='object')module.exports=api;else root.UGECheckpointGraph=api;
})(globalThis,function(C,K,T,TA,R,RA,GR,RAA){
'use strict';
const MAX_SAVE_BYTES=1024*1024,MAX_GRAPH_BYTES=24*1024*1024,MAX_HISTORY=10000;
const ENGINES=Object.freeze(['godot-timed','godot-timed-audio','godot-reader','renpy-graph','renpy-graph-av','renpy-graph-av-audio']);
const enc=new TextEncoder(),fail=x=>{throw Error(x);};
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>Object.hasOwn(x,k);
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
function bounded(raw,n){if(typeof raw!=='string'||raw.length>n||enc.encode(raw).length>n)fail('路線或狀態圖文字超限／格式無效');return raw;}
function parse(raw,n){
 bounded(raw,n);let out;try{out=JSON.parse(raw);}catch{fail('路線或狀態圖不是合法 JSON');}
 // JSON.parse alone discards duplicate keys; native RenPy text restore
 // refuses them. Scan valid JSON tokens before comparing any artifact.
 const token=/"(?:[^"\\]|\\.)*"|[{}\[\]:,]|true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/gs;
 const stack=[];let m;
 while((m=token.exec(raw))){
  const t=m[0],p=stack.at(-1);
  if(p?.kind==='object'&&p.key&&t[0]==='"'){
   const k=JSON.parse(t);if(p.keys.has(k))fail('JSON 含重複欄位：'+k);p.keys.add(k);p.key=false;
  }else if(t==='{'||t==='['){
   if(stack.length>=128)fail('JSON 深度超限');
   stack.push({kind:t==='{'?'object':'array',key:t==='{',keys:new Set()});
  }else if(t==='}'||t===']')stack.pop();
  else if(t===','&&p?.kind==='object')p.key=true;
 }
 return out;
}
function equal(a,b){
 if(a===b)return true;
 if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const ka=Object.keys(a),kb=Object.keys(b);
 return ka.length===kb.length&&ka.every(k=>own(b,k)&&equal(a[k],b[k]));
}
function check(a,b,s){if(!equal(a,b))fail(s+' 與確切核心狀態不符');}
function graphFor(p,engine,options){
 if(!ENGINES.includes(engine))fail('本工具不支援此引擎：'+String(engine));
 if(p?.playerCommands?.pages?.length)fail('固定狀態圖不支援動態玩家命令；請使用 v2');
 K.revision(p);
 const adapter=engine==='godot-timed'?T:engine==='godot-timed-audio'?TA:engine==='godot-reader'?GR:engine==='renpy-graph'?R:engine==='renpy-graph-av'?RA:RAA;
 if(!adapter)fail('未載入所選引擎轉接器');
 if(engine!=='renpy-graph'&&(!own(options,'mediaOptions')||!plain(options.mediaOptions)))fail('此引擎須明確提供匯出素材選項 mediaOptions（無素材時可用 {}）');
 if(engine==='renpy-graph'&&options.mediaOptions!==undefined&&(!plain(options.mediaOptions)||Object.keys(options.mediaOptions).length))fail('RenPy Graph 純敘事轉接器不接受素材選項');
 return engine==='renpy-graph'?adapter.buildGraph(p):adapter.buildGraph(p,options.mediaOptions);
}
const saveFormat=engine=>engine.startsWith('godot')?'uge-godot-save':'uge-renpy-route';
function node(graph,id){
 if(typeof id!=='string'||!own(graph.nodes,id))fail('路線節點不存在');
 return graph.nodes[id];
}
function validateArtifact(graph,options){
 if(options.sourceGraph!==undefined){
  const source=parse(options.sourceGraph,MAX_GRAPH_BYTES);
  if(!equal(source,graph))fail('原始匯出狀態圖與目前轉接器／媒體不一致，不能猜測節點 ID');
 }else if(options.currentGraph!==true)fail('請提供原始匯出狀態圖 sourceGraph，或明確確認 currentGraph:true');
}
function move(p,pos,action){
 if(pos.ended)fail('故事已結束');
 const s=C.lookup(p,pos.scene);
 if(pos.index===s.pages.length&&s.choices.length){
  if(action===null||!C.available(p,pos).some(x=>x.id===action))fail('核心選項目前不可用');
 }else if(action!==null)fail('此位置不是選擇點');
 return action===null?C.next(p,pos):C.next(p,pos,action);
}
function importSave(p,raw,options={}){
 const {engine}=options,graph=graphFor(p,engine,options);
 validateArtifact(graph,options);
 const save=parse(raw,MAX_SAVE_BYTES);
 if(!exact(save,['format','schema','projectId','revision','route'])||save.format!==saveFormat(engine)||save.schema!==1||save.projectId!==graph.projectId||save.revision!==graph.revision||!Array.isArray(save.route)||!save.route.length||save.route.length>MAX_HISTORY||save.route[0]!==graph.entry)fail('路線存檔格式、引擎、版本、媒體或入口不相容');
 let pos=C.start(p);const commands=[];
 check(pos,node(graph,graph.entry).position,'入口');
 for(let i=1;i<save.route.length;i++){
  const prior=node(graph,save.route[i-1]),next=node(graph,save.route[i]),edges=prior.edges.filter(e=>e.target===save.route[i]);
  if(edges.length!==1)fail(edges.length?'第 '+i+' 步多個選項抵達同一節點，不能唯一還原選項 ID':'第 '+i+' 步不是合法相鄰節點');
  const command=edges[0].action===''?null:edges[0].action;
  pos=move(p,pos,command);check(pos,next.position,'第 '+i+' 步');commands.push(command);
 }
 const checkpoint=K.create(p,commands);check(pos,checkpoint.position,'完整重放終態');
 return {source:engine,checkpoint};
}
function exportSave(p,input,engine,options={}){
 const verified=K.verify(p,input),graph=graphFor(p,engine,options);
 const commands=verified.commands;
 if(commands.length>=MAX_HISTORY)fail('路線含入口至多 '+MAX_HISTORY+' 個節點');
 const route=[graph.entry];let pos=C.start(p);
 check(pos,node(graph,graph.entry).position,'入口');
 for(let i=0;i<commands.length;i++){
  const prior=node(graph,route.at(-1)),edges=prior.edges.filter(e=>e.action===(commands[i]??''));
  if(edges.length!==1)fail('第 '+(i+1)+' 步沒有唯一合法選項');
  const target=edges[0].target;
  if(prior.edges.filter(e=>e.target===target).length!==1)fail('第 '+(i+1)+' 步不能唯一保存選項 ID');
  pos=move(p,pos,commands[i]);check(pos,node(graph,target).position,'第 '+(i+1)+' 步');route.push(target);
 }
 check(pos,verified.position,'完整重放終態');
 return bounded(JSON.stringify({format:saveFormat(engine),schema:1,projectId:graph.projectId,revision:graph.revision,route}),MAX_SAVE_BYTES);
}
return {ENGINES,MAX_SAVE_BYTES,MAX_GRAPH_BYTES,MAX_HISTORY,importSave,exportSave};
});
