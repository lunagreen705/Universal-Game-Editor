const test=require('node:test'), assert=require('node:assert/strict');
const C=require('../src/core.js'), G=require('../src/godot-adapter.js'), U=require('../src/unity-adapter.js'), P=require('../src/package.js');
function fixture(){
 const p=C.fresh(),start=p.scenes[0],loop=C.scene('Loop'),end=C.scene('End');
 start.pages[0].text='Synthetic <tag> </script> \" quoted \u2603';
 p.title='Synthetic "" { } 漢字';p.scenes.push(loop,end);
 p.variables=[{id:'seen',name:'seen',type:'bool',initial:false},{id:'count',name:'count',type:'int',min:0,max:2,initial:0},{id:'kind',name:'kind',type:'enum',options:['yes','no'],initial:'no'}];
 start.pages[0].effects=[{variable:'count',op:'add',value:1}];
 start.choices=[
 {id:'again',label:'Again',target:loop.id,when:[{variable:'seen',op:'eq',value:true}],effects:[]},
 {id:'finish',label:'Finish',target:end.id,when:[{variable:'seen',op:'eq',value:false},{variable:'kind',op:'eq',value:'yes'}],effects:[]}
 ];
 loop.next=start.id;loop.pages[0].effects=[{variable:'seen',op:'set',value:false}];
 p.events=[
 {id:'once_start',name:'Once',trigger:{kind:'scene_enter',target:start.id},once:true,when:[],effects:[{variable:'seen',op:'set',value:true}]},
 {id:'loop_page',name:'Loop',trigger:{kind:'page_enter',target:loop.pages[0].id},once:false,when:[{variable:'seen',op:'eq',value:false}],effects:[{variable:'kind',op:'set',value:'yes'}]},
 {id:'done_once',name:'Done',trigger:{kind:'choice',target:'finish'},once:true,when:[],effects:[{variable:'count',op:'add',value:-1}]}
 ];
 return p;
}
test('Unity field DTO matches exact core graph, full branch/event semantics, deterministic exports',()=>{
 const p=fixture(),original=JSON.stringify(p),files=U.compile(p),dto=JSON.parse(files['Assets/Resources/UGEStory.json']),source=G.buildGraph(p),index=new Map(dto.nodes.map(n=>[n.id,n]));
 assert.equal(JSON.stringify(p),original);
 assert.deepEqual(files,U.compile(p));
 assert.equal(dto.format,'uge-unity-graph');assert.equal(dto.entry,source.entry);assert.equal(dto.nodes.length,Object.keys(source.nodes).length);
 assert.equal(index.size,dto.nodes.length);
 for(const [id,node] of Object.entries(source.nodes)){
  const actual=index.get(id);
  assert.deepEqual(JSON.parse(actual.snapshotJson),node.position);assert.deepEqual(JSON.parse(actual.stateJson),node.position.state);assert.deepEqual(JSON.parse(actual.firedJson),node.position.firedEvents);assert.deepEqual(actual.display,node.display);assert.deepEqual(actual.edges,node.edges);
  for(const edge of actual.edges)assert.deepEqual(JSON.parse(index.get(edge.target).snapshotJson),C.next(p,node.position,edge.action||undefined));
 }
 let id=dto.entry;
 for(const action of ['','again','','','','finish','','']){
  const edge=index.get(id).edges.find(e=>e.action===action);assert(edge);id=edge.target;
 }
 assert.equal(index.get(id).display.type,'end');assert.deepEqual(JSON.parse(index.get(id).stateJson),{seen:false,count:1,kind:'yes'});
 assert.deepEqual(JSON.parse(index.get(id).firedJson),['done_once','once_start']);
});
test('self-contained Unity tree, no user source insertion and strict unsupported/invalid refusal',()=>{
 const p=fixture(),files=U.compile(p),story=files['Assets/Resources/UGEStory.json'];
 assert(files['Assets/Scenes/Main.unity']);assert(files['Assets/Scripts/NarrativeRuntime.cs']);assert(files['Assets/Scripts/UGEPlayer.cs']);
 const guid=files['Assets/Scenes/Main.unity.meta'].match(/guid: ([a-f0-9]{32})/)[1];
 assert(files['ProjectSettings/EditorBuildSettings.asset'].includes(guid));
 assert(files['ProjectSettings/EditorBuildSettings.asset'].includes('Assets/Scenes/Main.unity'));
 assert.deepEqual(Object.keys(JSON.parse(files['Packages/manifest.json']).dependencies),['com.unity.modules.imgui','com.unity.modules.jsonserialize']);
 assert(story.includes('</script>'));for(const [name,data] of Object.entries(files))if(name.endsWith('.cs')){assert(!data.includes('</script>'));assert(!data.includes(p.title));}
 assert.equal(Buffer.from(P.zip(files)).readUInt32LE(),0x04034b50);
 const invalid=[
  x=>x.assets.push({id:'asset',name:'Asset',kind:'image',path:'',status:'draft',notes:''}),
  x=>x.tables.push({id:'table',name:'Table',columns:[],rows:[],unknown:true}),
  x=>x.rpg={},
  x=>x.scenes[0].pages[0].cues.push({}),
  x=>x.scenes[0].choices[0].unexpected='abc',
  x=>x.scenes[0].choices.forEach(ch=>ch.when=[{variable:'count',op:'eq',value:0}])
 ];
 for(const change of invalid){const q=fixture();change(q);assert.throws(()=>U.compile(q));}
});

const R=require('../src/rpg.js'),I=require('../src/interaction.js');
function featureFixture(){
 const p=C.fresh(),start=p.scenes[0],shared=C.scene('Shared'),end=C.scene('End');p.scenes.push(shared,end);
 p.characters=[{id:'hero',name:'Hero'},{id:'shopkeeper',name:'Shopkeeper'}];p.rpg=R.empty();p.rpgSeed=1986;
 const r=p.rpg;r.stats=[{id:'strength',name:'Strength',min:0,max:20,initial:5}];
 r.items=[{id:'potion',name:'Potion',kind:'consumable',effects:{strength:1}}];r.locations=[{id:'town',name:'Town'}];
 r.actors=[{id:'hero',character:'hero',stats:{},items:{},coins:50,location:'town',equipment:{},schedule:[],skills:[]},{id:'keeper',character:'shopkeeper',stats:{},items:{potion:5},coins:30,location:'town',equipment:{},schedule:[],skills:[]}];
 r.shops=[{id:'shop',actor:'keeper',offers:[{item:'potion',buy:5,sell:2}]}];
 const choice=(id,target,interactionWhen=[])=>({id,label:id,target,when:[],effects:[],interactionWhen});
 const order=traces=>({kind:'trace_order',traces,mode:'exact'});
 start.choices=[choice('inspect',shared.id),choice('leave',shared.id)];shared.choices=[choice('read',end.id,[order(['a','b'])]),choice('finish',end.id,[order(['b','a'])])];
 shared.pages[0].speaker='hero';shared.pages[0].text='Unselected author base';
 p.interaction=I.empty();const x=p.interaction;
 x.tones=[{id:'warm',name:'Warm',initial:0}];x.traces=[
 {id:'a',name:'Trace A',character:'hero',when:[],effects:[{tone:'warm',op:'set',value:20}]},{id:'b',name:'Trace B',character:'shopkeeper',when:[],effects:[{tone:'warm',op:'add',value:30}]}
 ];
 x.flags=[{id:'permission',initial:false}];
 x.evidence=[{id:'clue',title:'EVIDENCE_TITLE',text:'EVIDENCE_BODY',initiallyRevealed:false,revealWhen:[],collectWhen:[]},{id:'hidden',title:'HIDDEN_TITLE',text:'HIDDEN_BODY',initiallyRevealed:false,revealWhen:[{kind:'flag',flag:'permission',value:true}],collectWhen:[]}];
 x.records=[{id:'archive',title:'FOUND_TITLE',text:'FOUND_BODY',tokens:['window'],when:[],effects:[{type:'collect_evidence',evidence:'clue'},{type:'unlock_note',note:'note'}]}];
 x.notes=[{id:'note',title:'NOTE_TITLE',text:'NOTE_BODY',initiallyUnlocked:false,when:[]},{id:'locked',title:'LOCKED_TITLE',text:'LOCKED_BODY',initiallyUnlocked:false,when:[{kind:'flag',flag:'permission',value:true}]}];
 x.dialogue=[{page:shared.pages[0].id,variants:[{id:'ab',tone:'warm',text:'ORDER_AB_TEXT',when:[order(['a','b'])]},{id:'ba',tone:'warm',text:'ORDER_BA_TEXT',when:[order(['b','a'])]}]}];
 const event=(id,target,actions,once=false,rpgActions=[])=>({id,name:id,trigger:{kind:'choice',target},once,when:[],effects:[],interactionActions:actions,rpgActions});
 const add=trace=>({type:'trace_add',trace});
 p.events=[
 event('inspect_event','inspect',[add('a'),add('b'),{type:'reveal_evidence',evidence:'clue'},{type:'search',query:'window'}],false,[{type:'check',actor:'hero',stat:'strength',sides:20,difficulty:15},{type:'trade',actor:'hero',shop:'shop',item:'potion',direction:'buy',quantity:1}]),
 event('leave_event','leave',[add('b'),add('a')]),
 event('read_event','read',[{type:'read_record',record:'archive'},{type:'write_note',note:'personal',title:'JOURNAL_TITLE',text:'JOURNAL_BODY'}],true)
 ];
 p.tables=[{id:'places',name:'Places',columns:[{id:'name',name:'Name',type:'string',required:true}],rows:[{id:'town',values:{name:'Town'}}]},
 {id:'facts',name:'Facts',columns:[
 {id:'number',name:'Number',type:'int',required:true},{id:'flag',name:'Flag',type:'bool',required:true},{id:'line',name:'Line',type:'string',required:true},
 {id:'owner',name:'Owner',type:'character',required:false},{id:'ref',name:'Ref',type:'row',table:'places',required:true},{id:'asset',name:'Asset',type:'asset',required:false}],
 rows:[{id:'first',values:{number:9007199254740991,flag:true,line:'漢字',owner:'hero',ref:'town',asset:null}},{id:'second',values:{number:-9007199254740991,flag:false,line:'',owner:null,ref:'town'}}]}];
 return p;
}
function graphTables(dto){return dto.map(t=>({id:t.id,name:t.name,columns:t.columns,rows:t.rows.map(r=>({id:r.id,values:Object.fromEntries(r.cells.map(c=>[c.column,c.isNull?null:c.type==='int'?c.intValue:c.type==='bool'?c.boolValue:c.stringValue]))}))}));}
function graphView(dto){return {...dto,toneScores:Object.fromEntries(dto.toneScores.map(x=>[x.id,x.value]))};}
test('Unity feature DTO exact every core/Godot route position, RPG state, typed tables and gated visible projections',()=>{
 const p=featureFixture(),before=JSON.stringify(p),graph=U.buildGraph(p),base=G.buildGraph(p),index=new Map(graph.nodes.map(n=>[n.id,n]));
 assert.equal(graph.revision,base.revision);assert.equal(graph.entry,base.entry);assert.equal(graph.nodes.length,Object.keys(base.nodes).length);
 assert.deepEqual(graphTables(graph.tables),base.tables);assert.deepEqual(graphTables(graph.tables),p.tables);
 const actualCells=graph.tables[1].rows[1].cells;assert(!actualCells.some(c=>c.column==='asset'));assert(actualCells.some(c=>c.column==='owner'&&c.isNull));
 for(const [id,node] of Object.entries(base.nodes)){
  const u=index.get(id);assert.deepEqual(JSON.parse(u.snapshotJson),node.position);assert.deepEqual(JSON.parse(u.rpgJson),node.position.rpg);
  assert.deepEqual(u.edges,node.edges);assert.deepEqual(u.display,node.display);assert.equal(u.hasInteraction,true);assert.deepEqual(graphView(u.interactionView),node.interactionView);
  assert.deepEqual(graphView(u.interactionView),I.view(p,node.position.interaction));
  for(const e of u.edges)assert.deepEqual(JSON.parse(index.get(e.target).snapshotJson),C.next(p,node.position,e.action||undefined));
 }
 const first=index.get(index.get(graph.entry).edges[0].target),ab=index.get(first.edges.find(e=>e.action==='inspect').target),ba=index.get(first.edges.find(e=>e.action==='leave').target);
 assert.notEqual(ab.id,ba.id);assert.equal(ab.display.text,'ORDER_AB_TEXT');assert.equal(ba.display.text,'ORDER_BA_TEXT');
 assert.notEqual(JSON.parse(ab.rpgJson).rng,JSON.parse(ba.rpgJson).rng);assert.equal(JSON.parse(ab.rpgJson).actors.hero.coins,45);
 assert.deepEqual(ab.interactionView.records,[{id:'archive',title:'FOUND_TITLE',read:false}]);assert(!ab.interactionView.notes.length);
 assert(!JSON.stringify(index.get(graph.entry).interactionView).includes('FOUND_TITLE'));
 const last=index.get(index.get(ab.edges[0].target).edges.find(e=>e.action==='read').target);
 assert.equal(last.interactionView.records[0].text,'FOUND_BODY');assert.equal(last.interactionView.notes[0].text,'NOTE_BODY');assert.equal(last.interactionView.journal[0].text,'JOURNAL_BODY');
 const wire=JSON.stringify(graph);for(const hidden of ['HIDDEN_TITLE','HIDDEN_BODY','LOCKED_TITLE','LOCKED_BODY'])assert(!wire.includes(hidden));
 const files=U.compile(p);assert.deepEqual(files,U.compile(p));assert.equal(JSON.stringify(p),before);
 assert(files['Assets/Scripts/NarrativeRuntime.cs'].includes('if(r.read && r.text!=null)'));
 assert(files['Assets/Scripts/UGEPlayer.cs'].includes('runtime.InteractionSummary()'));
 assert(!files['Assets/Scripts/UGEPlayer.cs'].includes('FOUND_BODY'));
 assert(files['Assets/Scripts/NarrativeRuntime.cs'].includes('long intValue'));
});
test('Unity old graph unchanged, refuses failed transactions/bindings and caps DTO wire conversion',()=>{
 const old=fixture(),base=G.buildGraph(old),u=U.buildGraph(old);
 assert.deepEqual(Object.keys(u),['schema','format','projectId','title','revision','entry','nodes']);
 for(const n of u.nodes){
  assert.deepEqual(Object.keys(n),['id','snapshotJson','stateJson','firedJson','display','edges']);
  assert.deepEqual(JSON.parse(n.snapshotJson),base.nodes[n.id].position);
 }
 const p=featureFixture();p.events[0].rpgActions.push({type:'trade',actor:'hero',shop:'shop',item:'potion',direction:'buy',quantity:100});
 assert.throws(()=>U.compile(p),/inspect_event/);
 const q=featureFixture();q.events[1].interactionActions.push({type:'read_record',record:'archive'});assert.throws(()=>U.compile(q),/leave_event/);
 const bad=featureFixture();bad.scenes[1].choices[0].interactionWhen=[{kind:'trace',trace:'missing',present:true}];assert.throws(()=>U.compile(bad));
 // A valid Godot graph with large quote-heavy RPG snapshots can exceed the
 // additional Unity snapshot strings. Test final and early byte accounting
 // via a moderately small but heavily escaped view graph payload.
 const cap=C.fresh();cap.interaction=I.empty();const scene=cap.scenes[0];
 cap.events=[{id:'journal',name:'Journal',trigger:{kind:'scene_enter',target:scene.id},once:true,when:[],effects:[],interactionActions:Array.from({length:64},(_,i)=>({type:'write_note',note:'n'+i,title:'N'+i,text:'"'.repeat(4000)}))}];
 for(let i=0;i<14;i++)scene.pages.push({id:'page_extra_'+i,speaker:null,text:'Page',effects:[],cues:[]});
 assert(Buffer.byteLength(JSON.stringify(G.buildGraph(cap)))<G.MAX_GRAPH_BYTES);
 assert.throws(()=>U.compile(cap),/Unity.*24 MB/);
});
module.exports={fixture,featureFixture};
