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
  x=>x.tables.push({id:'table',name:'Table',columns:[],rows:[]}),
  x=>x.rpg={},
  x=>x.scenes[0].pages[0].cues.push({}),
  x=>x.scenes[0].choices[0].unexpected='abc',
  x=>x.scenes[0].choices.forEach(ch=>ch.when=[{variable:'count',op:'eq',value:0}])
 ];
 for(const change of invalid){const q=fixture();change(q);assert.throws(()=>U.compile(q));}
});
module.exports={fixture};
