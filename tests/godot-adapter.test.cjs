const test=require('node:test'),assert=require('node:assert/strict'),C=require('../src/core.js'),G=require('../src/godot-adapter.js');
const fixture=()=>{
 const p=C.fresh(),a=p.scenes[0],b=C.scene('Loop'),c=C.scene('End');
 p.title='Synthetic Godot 漢字 [tag]';a.pages[0].text='Text </script> [b] not code';b.pages[0].text='Loop';c.pages[0].text='End';
 p.scenes.push(b,c);
 p.variables=[{id:'seen',name:'Seen',type:'bool',initial:false},{id:'num',name:'Num',type:'int',min:0,max:5,initial:0},{id:'tone',name:'Tone',type:'enum',options:['a','b'],initial:'a'}];
 a.pages[0].effects=[{variable:'num',op:'add',value:1}];
 b.pages[0].effects=[{variable:'seen',op:'set',value:false}];
 a.choices=[{id:'retry',label:'Loop',target:b.id,when:[{variable:'seen',op:'eq',value:true}],effects:[]},{id:'done',label:'End',target:c.id,when:[{variable:'seen',op:'eq',value:false},{variable:'tone',op:'eq',value:'b'}],effects:[{variable:'num',op:'add',value:3}]}];
 b.next=a.id;
 p.events=[
 {id:'once_enter',name:'Once',trigger:{kind:'scene_enter',target:a.id},once:true,when:[],effects:[{variable:'seen',op:'set',value:true}]},
 {id:'loop_tone',name:'Tone',trigger:{kind:'page_enter',target:b.pages[0].id},once:false,when:[{variable:'seen',op:'eq',value:false}],effects:[{variable:'tone',op:'set',value:'b'}]},
 {id:'end_bonus',name:'End',trigger:{kind:'choice',target:'done'},once:true,when:[{variable:'num',op:'eq',value:5}],effects:[{variable:'num',op:'add',value:-2}]}
 ];
 return p;
};
const actions=['','retry','','','','done','',''];
function expected(p){
 let pos=C.start(p);const result=[{position:pos}];for(const action of actions){pos=C.next(p,pos,action||undefined);result.push({action,position:pos});}
 return result;
}
test('Godot graph built from core: exact every node/choice, once history and complete deterministic replay',()=>{
 const p=fixture(),original=JSON.stringify(p),files=G.compile(p),graph=JSON.parse(files['story.json']);
 assert.equal(JSON.stringify(p),original);
 assert.deepEqual(files,G.compile(p));assert.deepEqual(Object.keys(files).sort(),['README.txt','main.gd','main.tscn','project.godot','runtime.gd','story.json']);
 assert.equal(graph.nodes[graph.entry].display.text,p.scenes[0].pages[0].text);
 assert(!files['main.gd'].includes(p.scenes[0].pages[0].text));
 let id=graph.entry;
 for(const x of expected(p)){
  if(x.action!==undefined){const e=graph.nodes[id].edges.find(e=>e.action===x.action);assert(e,JSON.stringify({id,x}));id=e.target;}
  assert.deepEqual(graph.nodes[id].position,x.position);
 }
 assert.equal(graph.nodes[id].display.type,'end');assert.deepEqual(graph.nodes[id].position.state,{seen:false,num:3,tone:'b'});assert.deepEqual(graph.nodes[id].position.firedEvents,['end_bonus','once_enter']);
 // Validate all reachable transition states against Core, not just one known path.
 for(const node of Object.values(graph.nodes)){
  const pos=node.position,s=C.lookup(p,pos.scene);
  if(!pos.ended&&pos.index===s.pages.length&&s.choices.length)assert.deepEqual(node.edges.map(e=>e.action),C.available(p,pos).map(ch=>ch.id));
  for(const e of node.edges)assert.deepEqual(graph.nodes[e.target].position,C.next(p,pos,e.action||undefined));
 }
});
test('unsupported visual/RPG/tables/unknown fields and invalid/dead graph rejected',()=>{
 const mutations=[
  p=>p.assets.push({id:'clip',name:'Clip',kind:'image',status:'draft',path:'',notes:''}),
  p=>p.tables.push({id:'records',name:'Records',columns:[],rows:[]}),
  p=>p.rpg={},
  p=>p.scenes[0].pages[0].cues.push({}),
  p=>p.scenes[0].extra=true,
  p=>p.scenes[0].choices[0].effects[0]={variable:'num',op:'set',value:9},
  p=>p.scenes[0].choices.forEach(c=>{c.when=[{variable:'num',op:'eq',value:4}];})
 ];
 for(const mutate of mutations){const p=fixture();mutate(p);assert.throws(()=>G.compile(p));}
});
module.exports={fixture,expected};
