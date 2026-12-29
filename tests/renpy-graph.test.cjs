const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path');
const C=require('../src/core.js'),I=require('../src/interaction.js'),R=require('../src/rpg.js'),G=require('../src/godot-adapter.js'),A=require('../src/renpy-graph.js'),Z=require('../src/package.js');
function fixture(){
 const p=C.fresh(),entry=p.scenes[0],merge=C.scene('Archive'),end=C.scene('End');p.scenes.push(merge,end);
 p.title='UGE Graph Synthetic';p.characters=[{id:'hero',name:'Hero'},{id:'merchant',name:'Merchant'}];
 entry.pages[0].text='Raw story [missing_var] {a=call:never_execute}Text{/a}';
 merge.pages[0].speaker='hero';merge.pages[0].text='Unselected base';
 end.pages[0].text='Concluded';
 p.variables=[{id:'gate',name:'Gate',type:'bool',initial:false}];
 p.rpg=R.empty();p.rpgSeed=77;
 p.rpg.stats=[{id:'strength',name:'Strength',min:0,max:20,initial:5}];
 p.rpg.items=[{id:'potion',name:'Potion',kind:'consumable',effects:{strength:1}},{id:'sword',name:'Sword',kind:'equipment',slot:'hand',bonuses:{strength:2}}];
 p.rpg.slots=['hand'];p.rpg.locations=[{id:'town',name:'Town'}];
 const actor=(id,items,coins)=>({id,character:id,stats:{},items,coins,location:'town',equipment:{},schedule:[],skills:[]});
 p.rpg.actors=[actor('hero',{potion:1,sword:1},50),actor('merchant',{potion:10},100)];
 p.rpg.shops=[{id:'shop',actor:'merchant',offers:[{item:'potion',buy:5,sell:2}]}];
 p.interaction=I.empty();const x=p.interaction;
 const order=traces=>({kind:'trace_order',traces,mode:'exact'}),flag=(flag,value)=>({kind:'flag',flag,value});
 x.flags=[{id:'permit',initial:false}];x.tones=[{id:'calm',name:'Calm',initial:0}];
 x.traces=[{id:'a',name:'A',character:'hero',when:[],effects:[{tone:'calm',op:'set',value:20}]},{id:'b',name:'B',character:'hero',when:[],effects:[{tone:'calm',op:'add',value:30}]}];
 x.evidence=[{id:'clue',title:'CLUE_VISIBLE',text:'CLUE_BODY',initiallyRevealed:false,revealWhen:[],collectWhen:[]},{id:'hidden',title:'HIDDEN_TITLE_NEVER_SHIP',text:'HIDDEN_BODY_NEVER_SHIP',initiallyRevealed:false,revealWhen:[flag('permit',true)],collectWhen:[]}];
 x.notes=[{id:'note',title:'NOTE_UNLOCKED',text:'NOTE_BODY',initiallyUnlocked:false,when:[]},{id:'locked',title:'LOCKED_TITLE_NEVER_SHIP',text:'LOCKED_BODY_NEVER_SHIP',initiallyUnlocked:false,when:[flag('permit',true)]}];
 x.records=[{id:'record',title:'RECORD_FOUND',text:'RECORD_READ_BODY',tokens:['window'],when:[],effects:[{type:'collect_evidence',evidence:'clue'},{type:'unlock_note',note:'note'}]},{id:'secret',title:'SECRET_TITLE_NEVER_SHIP',text:'SECRET_BODY_NEVER_SHIP',tokens:['unknown'],when:[flag('permit',true)],effects:[]}];
 x.dialogue=[{page:merge.pages[0].id,variants:[{id:'ab',tone:'calm',text:'ORDER_AB [literal] {b}literal{/b}',when:[order(['a','b'])]},{id:'ba',tone:'calm',text:'ORDER_BA',when:[order(['b','a'])]}]}];
 const choice=(id,target,interactionWhen=[])=>({id,label:id,target,when:[],effects:[],interactionWhen});
 entry.choices=[choice('ab',merge.id),choice('ba',merge.id)];merge.choices=[choice('read',end.id,[order(['a','b'])]),choice('leave',end.id,[order(['b','a'])])];
 const event=(id,kind,target,rpgActions,interactionActions,once=false,effects=[])=>({id,name:id,trigger:{kind,target},once,when:[],effects,rpgActions,interactionActions});
 p.events=[
  event('equip','scene_enter',entry.id,[{type:'equip',actor:'hero',item:'sword'}],[],true),
  event('ab_event','choice','ab',[{type:'check',actor:'hero',stat:'strength',sides:20,difficulty:15},{type:'trade',actor:'hero',shop:'shop',item:'potion',direction:'buy',quantity:1}],[{type:'trace_add',trace:'a'},{type:'trace_add',trace:'b'},{type:'reveal_evidence',evidence:'clue'},{type:'search',query:'window'}]),
  event('ba_event','choice','ba',[],[{type:'trace_add',trace:'b'},{type:'trace_add',trace:'a'}]),
  event('read_event','choice','read',[],[{type:'read_record',record:'record'},{type:'write_note',note:'personal',title:'JOURNAL_TITLE',text:'JOURNAL_BODY'}],true,[{variable:'gate',op:'set',value:true}])
 ];
 p.tables=[{id:'places',name:'Places',columns:[{id:'name',name:'Name',type:'string',required:true}],rows:[{id:'town',values:{name:'Town'}}]},
 {id:'records',name:'Records',columns:[{id:'score',name:'Score',type:'int',required:true},{id:'active',name:'Active',type:'bool',required:true},{id:'text',name:'Text',type:'string',required:true},{id:'owner',name:'Owner',type:'character',required:false},{id:'place',name:'Place',type:'row',table:'places',required:true}],rows:[{id:'first',values:{score:9007199254740991,active:true,text:'Typed record',owner:'hero',place:'town'}},{id:'second',values:{score:-12,active:false,text:'Second record',owner:null,place:'town'}}]}];
 return p;
}
function expected(p,branch='ab'){
 let pos=C.start(p);const result=[];
 const add=action=>result.push({...(action!==undefined?{action}:{}),position:C.clone(pos),dialogue:C.dialogue(p,pos)?.text??'',view:I.view(p,pos.interaction)});
 add();for(const act of ['',branch,'',branch==='ab'?'read':'leave','','']){pos=C.next(p,pos,act||undefined);add(act);}return result;
}
function traverse(g,seq){let n=g.entry,ids=[n],nodes=[g.nodes[n]];for(const act of seq){const edge=g.nodes[n].edges.find(e=>e.action===act);assert(edge);n=edge.target;ids.push(n);nodes.push(g.nodes[n]);}return {ids,nodes};}
test('RenPy Graph uses exact base graph/core transitions + RPG and interaction branches, projections and authored variants',()=>{
 const p=fixture(),original=JSON.stringify(p),v=A.preflight(p);assert.deepEqual(v.errors,[]);
 const base=G.buildGraph(p),g=A.buildGraph(p);assert.equal(JSON.stringify(p),original);
 assert.equal(g.format,'uge-renpy-graph');assert.equal(g.revision,'renpy-graph1-'+base.revision);assert.deepEqual(g.nodes,base.nodes);assert.deepEqual(g.tables,p.tables);
 const ab=traverse(g,['','ab','','read','','']),ba=traverse(g,['','ba','','leave','','']);
 assert.deepEqual(ab.nodes[2].position.state,ba.nodes[2].position.state);assert.deepEqual(ab.nodes[2].position.firedEvents,ba.nodes[2].position.firedEvents);
 assert.notEqual(ab.ids[2],ba.ids[2]);assert.equal(ab.nodes[2].position.scene,ba.nodes[2].position.scene);
 assert.equal(ab.nodes[2].position.rpg.actors.hero.coins,45);assert.equal(ba.nodes[2].position.rpg.actors.hero.coins,50);
 assert.notEqual(ab.nodes[2].position.rpg.rng,ba.nodes[2].position.rpg.rng);
 assert.equal(ab.nodes[2].display.text,'ORDER_AB [literal] {b}literal{/b}');assert.equal(ba.nodes[2].display.text,'ORDER_BA');
 assert.deepEqual(ab.nodes[3].edges.map(e=>e.action),['read']);assert.deepEqual(ba.nodes[3].edges.map(e=>e.action),['leave']);
 assert.equal(ab.nodes[4].interactionView.records[0].text,'RECORD_READ_BODY');assert.equal(ab.nodes[4].interactionView.notes[0].title,'NOTE_UNLOCKED');assert.equal(ab.nodes[4].interactionView.journal[0].title,'JOURNAL_TITLE');
 for(const [branch,route] of [['ab',ab],['ba',ba]]){
  const frames=expected(p,branch);assert.deepEqual(route.nodes.map(n=>n.position),frames.map(x=>x.position));
  assert.deepEqual(route.nodes.map(n=>n.display.text),frames.map(x=>x.dialogue));
  assert.deepEqual(route.nodes.map(n=>n.interactionView),frames.map(x=>x.view));
 }
 for(const n of Object.values(g.nodes)){
  assert.deepEqual(n.interactionView,I.view(p,n.position.interaction));
  for(const e of n.edges)assert.deepEqual(g.nodes[e.target].position,C.next(p,n.position,e.action||undefined));
 }
 const files=A.compile(p);assert.deepEqual(Object.keys(files).sort(),['README.txt','game/uge_graph.json','game/uge_graph_runtime.rpy','game/uge_graph_shell.rpy']);
 assert.deepEqual(JSON.parse(files['game/uge_graph.json']),g);assert.deepEqual(A.compile(p),files);
 assert(Z.zip(files).length>new TextEncoder().encode(files['game/uge_graph.json']).length);
 const script=files['game/uge_graph_runtime.rpy'];
 assert(script.includes('call screen uge_graph_reader'));assert(script.includes('uge_graph_command(uge_graph_route, _return)'));
 assert(script.includes('label after_load:'));assert(script.includes('uge_graph_validate_route(uge_graph_route)'));
 assert(script.includes('substitute False'));assert(script.includes('text uge_graph_literal(edge["label"]) substitute False'));
 for(const marker of ['never_execute','ORDER_AB','CLUE_BODY','RECORD_READ_BODY','Typed record'])assert(!script.includes(marker),'authored text leaked into source');
 for(const marker of ['HIDDEN_TITLE_NEVER_SHIP','HIDDEN_BODY_NEVER_SHIP','LOCKED_TITLE_NEVER_SHIP','LOCKED_BODY_NEVER_SHIP','SECRET_TITLE_NEVER_SHIP','SECRET_BODY_NEVER_SHIP'])assert(!JSON.stringify(g).includes(marker),'unreachable secret text leaked');
 assert(JSON.stringify(g.nodes[g.entry].interactionView).includes('traceOrder'));
 assert(!JSON.stringify(g.nodes[g.entry].interactionView).includes('RECORD_FOUND'));
});
test('RenPy Graph explicitly refuses AV, missing/invalid bindings, failed transactions, unknown fields, dead routes',()=>{
 const bad=(fn,re)=>{const p=fixture();fn(p);assert.throws(()=>A.compile(p),re);};
 bad(p=>p.assets.push({id:'image',name:'Image',kind:'image',path:'',status:'draft',notes:''}),/影音/);
 bad(p=>p.scenes[0].pages[0].direction={durationMs:500},/影音/);
 bad(p=>p.scenes[0].pages[0].cues.push({id:'cut',type:'transition',at:0,style:'cut',color:'#000000',durationMs:0}),/影音/);
 bad(p=>p.events[1].rpgActions.push({type:'trade',actor:'hero',shop:'shop',item:'potion',direction:'buy',quantity:200}),/ab_event/);
 bad(p=>p.events[2].interactionActions.push({type:'read_record',record:'record'}),/ba_event/);
 bad(p=>p.scenes[1].choices[0].interactionWhen=[{kind:'trace',trace:'missing',present:true}],/互動|missing/);
 bad(p=>p.scenes[0].unexpected='value',/不支援/);
 bad(p=>p.scenes[1].choices[0].interactionWhen=[{kind:'flag',flag:'permit',value:true}],/無可用選項/);
 const p=C.fresh();assert(A.compile(p)['game/uge_graph_runtime.rpy']);assert.equal(A.buildGraph(p).format,'uge-renpy-graph');
});
if(process.argv.includes('--fixture')){
 const out=path.resolve(process.argv[process.argv.indexOf('--fixture')+1]),p=fixture();
 for(const [name,value] of Object.entries(A.compile(p))){const f=path.join(out,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,typeof value==='string'?value:Buffer.from(value));}
 fs.writeFileSync(path.join(out,'expected.json'),JSON.stringify({ab:expected(p,'ab'),ba:expected(p,'ba')}));
}
module.exports={fixture,expected};
