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
test('unsupported visual, malformed RPG/table data, unknown fields and invalid/dead graph rejected',()=>{
 const mutations=[
  p=>p.assets.push({id:'clip',name:'Clip',kind:'image',status:'draft',path:'',notes:''}),
  p=>p.tables.push({id:'records',name:'Records',columns:[],rows:[],unknown:true}),
  p=>p.rpg={},
  p=>p.scenes[0].pages[0].cues.push({}),
  p=>p.scenes[0].extra=true,
  p=>p.scenes[0].choices[0].effects[0]={variable:'num',op:'set',value:9},
  p=>p.scenes[0].choices.forEach(c=>{c.when=[{variable:'num',op:'eq',value:4}];})
 ];
 for(const mutate of mutations){const p=fixture();mutate(p);assert.throws(()=>G.compile(p));}
});

const R=require('../src/rpg.js');
function rpgFixture(){
 const p=C.fresh(),a=p.scenes[0],end=C.scene('Merge');
 p.scenes.push(end);p.title='Synthetic RPG data';p.rpgSeed=1986;p.rpg=R.empty();
 p.characters=[{id:'hero',name:'Hero'},{id:'merchant',name:'Merchant'}];
 const r=p.rpg;r.stats=[{id:'strength',name:'STR',min:0,max:20,initial:5}];r.items=[{id:'potion',name:'Potion',kind:'consumable',effects:{strength:1}},{id:'sword',name:'Sword',kind:'equipment',slot:'hand',bonuses:{strength:2}}];
 r.slots=['hand'];r.locations=[{id:'town',name:'Town'}];
 const actor=(id,items,coins)=>({id,character:id,stats:{},items,coins,location:'town',equipment:{},schedule:[],skills:[]});
 r.actors=[actor('hero',{potion:1,sword:1},50),actor('merchant',{potion:10},100)];
 r.shops=[{id:'shop',actor:'merchant',offers:[{item:'potion',buy:5,sell:2}]}];
 a.choices=[{id:'rolled_purchase',label:'Roll and purchase',target:end.id,when:[],effects:[]},{id:'plain',label:'Plain',target:end.id,when:[],effects:[]}];
 p.events=[{id:'equip_once',name:'Equip',trigger:{kind:'scene_enter',target:a.id},once:true,when:[],effects:[],rpgActions:[{type:'equip',actor:'hero',item:'sword'}]},
 {id:'purchase',name:'Purchase',trigger:{kind:'choice',target:'rolled_purchase'},once:false,when:[],effects:[],rpgActions:[
 {type:'check',actor:'hero',stat:'strength',sides:20,difficulty:15},{type:'trade',actor:'hero',shop:'shop',item:'potion',direction:'buy',quantity:1}
 ]}];
 p.tables=[{id:'places',name:'Places',columns:[{id:'name',name:'Name',type:'string',required:true}],rows:[{id:'town',values:{name:'Town'}}]},
 {id:'records',name:'Records',columns:[{id:'score',name:'Score',type:'int',required:true},{id:'active',name:'Active',type:'bool',required:true},{id:'text',name:'Text',type:'string',required:true},{id:'owner',name:'Owner',type:'character',required:false},{id:'place',name:'Place',type:'row',table:'places',required:true}],
 rows:[{id:'first',values:{score:9007199254740991,active:true,text:'合成文字',owner:'hero',place:'town'}},{id:'second',values:{score:-12,active:false,text:'Second',owner:null,place:'town'}}]}];
 return p;
}
function rpgExpected(p,choice='rolled_purchase'){
 let pos=C.start(p);const out=[{position:pos}];for(const action of ['',choice,'','']){pos=C.next(p,pos,action||undefined);out.push({action,position:pos});}return out;
}
test('Godot RPG authored events, RNG/transaction state and typed tables survive complete graph',()=>{
 const p=rpgFixture(),graph=G.buildGraph(p),original=JSON.stringify(p);
 assert.deepEqual(graph.tables,p.tables);
 const branch=(id)=>{const first=graph.nodes[graph.entry].edges[0].target;const chosen=graph.nodes[first].edges.find(e=>e.action===id);return {id:chosen.target,pos:graph.nodes[chosen.target].position};};
 const a=branch('rolled_purchase'),b=branch('plain');
 // Same narrative state/fired-once metadata at the same page; distinct RNG/money/inventory may not merge.
 assert.deepEqual(a.pos.state,b.pos.state);assert.deepEqual(a.pos.firedEvents,b.pos.firedEvents);
 assert.equal(a.pos.scene,b.pos.scene);assert.equal(a.pos.index,b.pos.index);
 assert.notEqual(a.id,b.id);assert.notEqual(a.pos.rpg.rng,b.pos.rpg.rng);
 assert.equal(a.pos.rpg.actors.hero.coins,45);assert.equal(a.pos.rpg.actors.hero.items.potion,2);
 assert.equal(a.pos.rpg.actors.merchant.items.potion,9);assert.equal(b.pos.rpg.actors.hero.coins,50);
 assert.deepEqual(a.pos,rpgExpected(p)[2].position);assert.deepEqual(b.pos,rpgExpected(p,'plain')[2].position);
 for(const node of Object.values(graph.nodes))for(const e of node.edges)assert.deepEqual(graph.nodes[e.target].position,C.next(p,node.position,e.action||undefined));
 assert.equal(JSON.stringify(p),original);
 assert.deepEqual(G.compile(p),G.compile(p));
});
test('Godot refuses failed authored transactions and route state cap; legacy no-feature graph has same shape',()=>{
 const p=rpgFixture();
 p.events[1].rpgActions.push({type:'trade',actor:'hero',shop:'shop',item:'potion',direction:'buy',quantity:100});
 assert(G.preflight(p).errors.some(e=>e.includes('purchase')));assert.throws(()=>G.compile(p),/purchase/);
 const q=rpgFixture(),s=q.scenes[0];s.choices=[{id:'forever',label:'Forever',target:s.id,when:[],effects:[]}];q.events.pop();q.events.push({id:'roll_each',name:'Roll',trigger:{kind:'choice',target:'forever'},once:false,when:[],effects:[],rpgActions:[{type:'check',actor:'hero',stat:'strength',sides:20,difficulty:15}]});
 assert(G.preflight(q).errors.some(e=>e.includes('超限')));assert.throws(()=>G.buildGraph(q),/超限/);
 const legacy=G.buildGraph(fixture());assert.deepEqual(Object.keys(legacy),['schema','format','projectId','title','revision','entry','nodes']);assert(Object.values(legacy.nodes).every(n=>!Object.hasOwn(n.position,'rpg')));
});
module.exports={fixture,expected,rpgFixture,rpgExpected};
