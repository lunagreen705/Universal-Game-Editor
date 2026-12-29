'use strict';
const assert=require('node:assert/strict'),C=require('../src/core.js'),W=require('../src/web-adapter.js'),G=require('../src/godot-adapter.js'),U=require('../src/unity-adapter.js'),N=require('../src/unreal-adapter.js'),R=require('../src/rpg.js'),K=require('../src/checkpoint.js');
function fixture(){
 const p=C.fresh(),s=p.scenes[0],end=C.scene('章末');p.scenes.push(end);
 p.title='旅程';p.characters=[{id:'guide',name:'Guide'}];s.pages[0].speaker='guide';s.pages[0].text='第一頁。';
 p.variables=[{id:'visits',name:'Visits',type:'int',min:0,max:2,initial:0},{id:'seen',name:'Seen',type:'bool',initial:false}];
 s.choices=[{id:'again',label:'再來',target:s.id,when:[{variable:'visits',op:'eq',value:1}],effects:[]},{id:'leave',label:'離開',target:end.id,when:[{variable:'visits',op:'eq',value:2}],effects:[]}];
 p.events=[{id:'visit',name:'Visit',trigger:{kind:'page_enter',target:s.pages[0].id},once:false,when:[],effects:[{variable:'visits',op:'add',value:1}]},
 {id:'once',name:'Once',trigger:{kind:'scene_enter',target:s.id},once:true,when:[],effects:[{variable:'seen',op:'set',value:true}]}];
 return p;
}
const p=fixture(),route=[null,'again',null,'leave',null,null],cp=K.create(p,route),source=JSON.stringify(p),saved=K.serialize(p,cp);
assert.deepEqual(K.verify(p,saved).checkpoint,cp);assert.deepEqual(K.verify(p,cp).commands,route);
assert.equal(cp.entry.page,p.scenes[0].pages[0].id);assert.equal(cp.route[1].action,'again');
assert.equal(cp.route[1].from.kind,'choice');assert.equal(cp.route[1].to.page,p.scenes[0].pages[0].id);
assert.equal(cp.position.ended,true);assert.deepEqual(cp.position.firedEvents,['once']);assert.deepEqual(cp.position.state,{visits:2,seen:true});
assert.deepEqual(K.verify(p,K.create(p)).position,C.start(p));assert.equal(K.revision(p),G.buildGraph(p).revision);
// Exact canonical project revision unaffected by JSON object key order.
function reorder(x){if(Array.isArray(x))return x.map(reorder);if(x!==null&&typeof x==='object')return Object.fromEntries(Object.keys(x).reverse().map(k=>[k,reorder(x[k])]));return x;}
assert.equal(K.revision(reorder(p)),K.revision(p));assert.deepEqual(K.verify(reorder(p),saved).position,cp.position);

// Actual Web runtime serialization preserves commands; import/export are
// cross-checked against every exact Core narrative state.
const wp=W.createRuntime(p);route.forEach(c=>wp.advance(c));const webText=wp.serialize();
assert.equal(K.exportSave(p,cp,'web'),webText);assert.deepEqual(K.importSave(p,webText).checkpoint,cp);
const artifacts={
 godot:G.compile(p)['story.json'],
 unity:U.compile(p)['Assets/Resources/UGEStory.json'],
 unreal:N.compile(p)['Content/UGE/story.uge']
};
for(const engine of ['godot','unity','unreal']){
 const raw=K.exportSave(p,cp,engine);
 assert.throws(()=>K.importSave(p,raw),/原始匯出狀態圖/);
 assert.deepEqual(K.importSave(p,raw,{currentGraph:true}),{source:engine,checkpoint:cp});
 assert.deepEqual(K.importSave(p,raw,{sourceGraph:artifacts[engine]}),{source:engine,checkpoint:cp});
 // Export engine path format, then bridge to actual Web loader.
 const restored=K.importSave(p,raw,{sourceGraph:artifacts[engine]}).checkpoint,replay=W.createRuntime(p);
 assert.deepEqual(replay.load(K.exportSave(p,restored,'web')),wp.snapshot());
 assert.throws(()=>K.importSave(p,raw,{sourceGraph:engine==='unreal'?artifacts[engine]+'\n':JSON.stringify({...JSON.parse(artifacts[engine]),title:'wrong'})}),/不一致/);
 // Graph path tamper, valid header but jump directly to a nonadjacent ending.
 if(engine==='unreal'){
  const lines=raw.trimEnd().split('\n'),illegal=[...lines.slice(0,3),'2',lines[4],lines.at(-1)].join('\n')+'\n';
  assert.throws(()=>K.importSave(p,illegal,{currentGraph:true}),/相鄰/);
  assert.deepEqual(K.importSave(p,raw.replaceAll('\n','\r\n'),{sourceGraph:artifacts[engine].replaceAll('\n','\r\n')}).checkpoint,cp);
  assert.throws(()=>K.importSave(p,raw+'extra\n',{currentGraph:true}));
 }else{
  const save=JSON.parse(raw),illegal={...save,route:[save.route[0],save.route.at(-1)]};
  assert.throws(()=>K.importSave(p,JSON.stringify(illegal),{currentGraph:true}),/相鄰/);
  assert.throws(()=>K.importSave(p,JSON.stringify({...save,revision:'wrong'}),{currentGraph:true}),/版本/);
 }
}
assert.equal(JSON.stringify(p),source);

// Route-only graph saves may erase a choice ID. Refuse instead of guessing or
// falsely reporting successful bidirectional transfer.
const ambiguous=C.fresh(),a=ambiguous.scenes[0],ae=C.scene('After');ambiguous.scenes.push(ae);
a.choices=['left','right'].map(id=>({id,label:id,target:ae.id,when:[],effects:[]}));
const acp=K.create(ambiguous,[null,'right']);
assert.deepEqual(K.importSave(ambiguous,K.exportSave(ambiguous,acp,'web')).checkpoint,acp);
for(const engine of ['godot','unity','unreal']){
 assert.throws(()=>K.exportSave(ambiguous,acp,engine),/不能唯一保存/);
 const g=G.buildGraph(ambiguous),choiceNode=g.nodes[g.entry].edges[0].target,dest=g.nodes[choiceNode].edges[0].target;
 assert.equal(dest,g.nodes[choiceNode].edges[1].target);
 const path=[g.entry,choiceNode,dest],raw=engine==='unreal'?['UGE-UNREAL-SAVE/1',g.projectId,g.revision,String(path.length),...path.map(x=>x.slice(1))].join('\n')+'\n':JSON.stringify({schema:1,format:'uge-'+engine+'-save',projectId:g.projectId,revision:g.revision,route:path});
 assert.throws(()=>K.importSave(ambiguous,raw,{currentGraph:true}),/無法唯一還原/);
}

// Explicit revision recovery only for narrow presentation text changes. The
// original verified checkpoint is retained and the new revision is reviewed.
const revised=C.clone(p);revised.title='改稿';revised.characters[0].name='嚮導';revised.scenes[0].title='初章';revised.scenes[0].pages[0].text+=' 續句';revised.scenes[0].choices[1].label='遠行';
assert.throws(()=>K.verify(revised,cp),/不相容/);
const review=K.reviewTextRevision(p,revised,cp);assert.equal(review.changes.length,5);assert.equal(review.steps,route.length);
assert.throws(()=>K.recoverTextRevision(p,revised,cp),/明確審閱/);
assert.throws(()=>K.recoverTextRevision(p,revised,cp,{reviewed:true,sourceRevision:review.sourceRevision,targetRevision:'different'}),/明確審閱/);
const recovered=K.recoverTextRevision(p,revised,cp,{reviewed:true,sourceRevision:review.sourceRevision,targetRevision:review.targetRevision});
assert.deepEqual(recovered.route,cp.route);assert.deepEqual(recovered.position,cp.position);assert.notEqual(recovered.revision,cp.revision);
assert.deepEqual(K.verify(revised,recovered).position,cp.position);assert.equal(K.serialize(p,cp),saved);
function notText(mut){const q=C.clone(revised);mut(q);assert.throws(()=>K.reviewTextRevision(p,q,cp));}
notText(q=>q.events[0].effects[0].value=2);
notText(q=>q.scenes[0].pages[0].id='new_page');
notText(q=>q.scenes[0].pages[0].speaker=null);
notText(q=>q.scenes[0].choices.reverse());
notText(q=>q.variables[0].name='New');
notText(q=>q.id='other');
notText(q=>q.assets.push({id:'a',name:'A',kind:'image',status:'draft',path:'',notes:''}));

// Full state and stable anchors must be replayed, not directly trusted.
function bad(mut){const q=C.clone(cp);mut(q);assert.throws(()=>K.verify(p,q));}
bad(q=>q.entry.page='other');bad(q=>q.route[0].to.scene='other');bad(q=>q.route[1].action='leave');
bad(q=>q.position.state.visits=1);bad(q=>q.position.firedEvents=[]);bad(q=>q.position.extra=true);
bad(q=>q.route.push({from:q.route.at(-1).to,action:null,to:q.route.at(-1).to}));
bad(q=>q.revision='wrong');bad(q=>q.format='pickle');bad(q=>q.projectId='other');
assert.throws(()=>K.create(p,['again']),/不是選擇點/);
assert.throws(()=>K.create(p,[null,null]),/沒有該選項/);
assert.throws(()=>K.create(p,[...route,null]),/已結束/);
assert.throws(()=>K.create(p,new Array(10001).fill(null)),/超限/);
assert.throws(()=>K.importSave(p,'\x80pickle_native_bytes'),/二進位存檔/);
assert.throws(()=>K.importSave(p,JSON.stringify({format:'renpy-save'})),/不支援/);
assert.throws(()=>K.exportSave(p,cp,'renpy'),/不支援/);
assert.throws(()=>K.verify(p,'x'.repeat(K.MAX_BYTES+1)),/超限/);

// RPG Web/Godot saves preserve equipment, clock, RNG and event flags exactly.
const r=C.fresh(),rs=r.scenes[0];r.rpg=R.empty();r.rpgSeed=7;r.characters=[{id:'hero',name:'Hero'}];
r.rpg.stats=[{id:'str',name:'STR',min:0,max:10,initial:3}];r.rpg.locations=[{id:'town',name:'Town'}];
r.rpg.actors=[{id:'hero',character:'hero',stats:{},items:{},coins:0,location:'town',equipment:{},schedule:[],skills:[]}];
r.events=[{id:'clock',name:'Clock',trigger:{kind:'page_enter',target:rs.pages[0].id},once:true,when:[],effects:[],rpgActions:[{type:'wait',minutes:20},{type:'check',actor:'hero',stat:'str',sides:6,difficulty:5}]}];
const rc=K.create(r,[null]),runtime=W.createRuntime(r);runtime.advance(null);assert.deepEqual(K.importSave(r,runtime.serialize()).checkpoint,rc);
assert.deepEqual(rc.position.rpg,runtime.snapshot().rpg);assert.equal(rc.position.rpg.time,20);assert.notEqual(rc.position.rpg.rng,r.rpgSeed);
let altered=C.clone(rc);altered.position.rpg.rng=r.rpgSeed;assert.throws(()=>K.verify(r,altered),/RPG/);
altered=C.clone(rc);altered.position.rpg.time=0;assert.throws(()=>K.verify(r,altered),/RPG/);
const rGodot=K.exportSave(r,rc,'godot'),rGraph=G.compile(r)['story.json'];
assert.deepEqual(K.importSave(r,rGodot,{sourceGraph:rGraph}).checkpoint,rc);
assert.deepEqual(W.createRuntime(r).load(K.exportSave(r,K.importSave(r,rGodot,{sourceGraph:rGraph}).checkpoint,'web')),rc.position);
const rGraphData=JSON.parse(rGraph),tamperedR=C.clone(rGraphData);tamperedR.nodes[tamperedR.entry].position.rpg.rng=0;
assert.throws(()=>K.importSave(r,rGodot,{sourceGraph:JSON.stringify(tamperedR)}),/不一致/);
for(const engine of ['unity','unreal']){const raw=K.exportSave(r,rc,engine),artifact=engine==='unity'?U.compile(r)['Assets/Resources/UGEStory.json']:N.compile(r)['Content/UGE/story.uge'];assert.deepEqual(K.importSave(r,raw,{sourceGraph:artifact}).checkpoint,rc);}
const editedR=C.clone(r);editedR.scenes[0].pages[0].text='改稿';const rr=K.reviewTextRevision(r,editedR,rc);
assert.deepEqual(K.recoverTextRevision(r,editedR,rc,{reviewed:true,sourceRevision:rr.sourceRevision,targetRevision:rr.targetRevision}).position.rpg,rc.position.rpg);

// Typed read-only tables travel with the exact Godot graph; table data is
// part of project/graph revision even when it doesn't mutate narrative state.
const t=C.fresh();t.tables=[{id:'lore',name:'Lore',columns:[{id:'line',name:'Line',type:'string',required:true}],rows:[{id:'one',values:{line:'資料'}}]}];
const tc=K.create(t,[null]),tArtifact=G.compile(t)['story.json'],ts=K.exportSave(t,tc,'godot');
assert.deepEqual(K.importSave(t,ts,{sourceGraph:tArtifact}).checkpoint,tc);
const badArtifact=JSON.parse(tArtifact);badArtifact.tables[0].rows[0].values.line='改動';
assert.throws(()=>K.importSave(t,ts,{sourceGraph:JSON.stringify(badArtifact)}),/不一致/);
const changedTable=C.clone(t);changedTable.tables[0].rows[0].values.line='改動';assert.throws(()=>K.importSave(changedTable,ts,{currentGraph:true}),/版本/);
for(const engine of ['unity','unreal']){const raw=K.exportSave(t,tc,engine),artifact=engine==='unity'?U.compile(t)['Assets/Resources/UGEStory.json']:N.compile(t)['Content/UGE/story.uge'];assert.deepEqual(K.importSave(t,raw,{sourceGraph:artifact}).checkpoint,tc);}
assert.deepEqual(K.importSave(t,K.exportSave(t,tc,'web')).checkpoint,tc);

// Web embedded media revision is verified against exact supplied bytes.
const m=C.fresh(),mp=m.scenes[0].pages[0],png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==','base64');
m.assets=[{id:'art',name:'Art',kind:'image',path:'art.png',status:'approved',notes:''}];
mp.direction={durationMs:0};mp.cues=[{id:'sprite',at:0,type:'sprite.set',slot:'actor',asset:'art',layer:10,x:.5,y:1,scale:1,opacity:1,role:'body'}];
const webOptions={media:[{id:'art',mime:'image/png',bytes:png}]},mc=K.create(m,[null]),ms=K.exportSave(m,mc,'web',{webOptions});
assert.deepEqual(K.importSave(m,ms,{webOptions}).checkpoint,mc);
assert.throws(()=>K.importSave(m,ms),/缺少核准素材/);
const changed=Buffer.from(png);changed[changed.length-1]^=1;
assert.throws(()=>K.importSave(m,ms,{webOptions:{media:[{id:'art',mime:'image/png',bytes:changed}]}}),/不相容/);
console.log('OK portable checkpoints: exact Core route/state, Web/Godot RPG/tables and Web media, graph file identity and cross-engine bridge, ambiguous/stale/tampered rejection, reviewed text-only revision recovery.');
// Godot AV route node IDs are stage-expanded (aN), bound to exact media and graph.
const AV=require('../src/godot-av.js');const avp=C.clone(m);delete avp.scenes[0].pages[0].direction;
const avcp=K.create(avp,[null]),avsave=K.exportSave(avp,avcp,'godot-av',{webOptions});
assert(JSON.parse(avsave).route.every(x=>x.startsWith('a')));
const avgraph=AV.compile(avp,webOptions)['story.json'];
assert.deepEqual(K.importSave(avp,avsave,{webOptions,sourceGraph:avgraph}).checkpoint,avcp);
assert.equal(K.importSave(avp,avsave,{webOptions,currentGraph:true}).source,'godot-av');
assert.throws(()=>K.importSave(avp,avsave,{webOptions:{media:[{id:'art',mime:'image/png',bytes:changed}]},currentGraph:true}),/版本|素材/);
assert.throws(()=>K.importSave(avp,avsave,{webOptions,sourceGraph:avgraph.replace('"stage"','"tampered"')}),/不一致/);
console.log('OK Godot AV stage-node portable bridge and exact media revision.');
