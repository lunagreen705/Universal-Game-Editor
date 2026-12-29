'use strict';
const assert=require('node:assert/strict'),C=require('../src/core.js'),E=require('../src/events.js'),I=require('../src/interaction.js'),R=require('../src/rpg.js');
const bool=(id,initial=false)=>({id,name:id,type:'bool',initial});
const set=(variable,value)=>({variable,op:'set',value});
const eq=(variable,value)=>({variable,op:'eq',value});
const flag=(flag,value)=>({kind:'flag',flag,value});
const trace=(trace,present=true)=>({kind:'trace',trace,present});
const order=(traces,mode='exact')=>({kind:'trace_order',traces,mode});
const reveal=(evidence)=>({type:'reveal_evidence',evidence});
const collect=(evidence)=>({type:'collect_evidence',evidence});
const add=(trace)=>({type:'trace_add',trace});
const setFlag=(flag,value)=>({type:'set_flag',flag,value});
const choice=(id,target,interactionWhen=[],when=[],effects=[])=>({id,label:id,target,when,effects,interactionWhen});
const event=(id,kind,target,once=false,interactionActions=[],interactionWhen=[],effects=[],when=[])=>({...E.event(id,id,kind,target,once),interactionActions,interactionWhen,effects,when});
const toChoices=(p,pos)=>{while(pos.index<C.lookup(p,pos.scene).pages.length)pos=C.next(p,pos);return pos;};
function project(){
 const p=C.fresh();p.characters=[{id:'hero',name:'Hero'},{id:'other',name:'Other'}];p.variables=[bool('ready'),bool('picked')];
 p.interaction=I.empty();const x=p.interaction;x.flags=[{id:'permission',initial:false},{id:'opened',initial:false}];x.tones=[{id:'warm',name:'Warm',initial:0}];x.traces=[
  {id:'a',name:'Habit A',character:'other',when:[],effects:[{tone:'warm',op:'set',value:20}]},
  {id:'b',name:'Habit B',character:'hero',when:[],effects:[{tone:'warm',op:'add',value:30}]}
 ];
 x.evidence=[{id:'clue',title:'Clue',text:'Authored clue',initiallyRevealed:false,revealWhen:[flag('opened',true)],collectWhen:[]}];
 x.notes=[{id:'note',title:'Follow-up',text:'Author note',initiallyUnlocked:false,when:[{kind:'evidence',evidence:'clue',status:'collected'}]}];
 x.records=[{id:'archive',title:'Archive',text:'Record',tokens:['window'],when:[flag('permission',true)],effects:[setFlag('opened',true),reveal('clue'),collect('clue'),{type:'unlock_note',note:'note'}]}];
 return p;
}
function addRpg(p){
 const r=p.rpg=R.empty();p.rpgSeed=77;
 r.stats=[{id:'hp',name:'HP',min:0,max:20,initial:10}];r.items=[{id:'potion',name:'Potion',kind:'consumable',effects:{hp:2}}];
 r.locations=[{id:'town',name:'Town'}];r.actors=[{id:'hero',character:'hero',stats:{},items:{potion:1},coins:0,location:'town',equipment:{},schedule:[],skills:[]}];
}
// Page baseline effects happen before event conditions; matching events then
// see earlier interaction actions. Author text variant resolves after effects.
const p=project(),s=p.scenes[0],end=C.scene('End');p.scenes.push(end);
s.pages[0].speaker='hero';s.pages[0].text='Base author text';s.pages[0].effects=[set('ready',true)];
s.choices=[choice('proceed',end.id,[order(['a','b'])],[eq('ready',true)],[set('picked',true)]),choice('other_order',end.id,[order(['b','a'])])];
p.interaction.dialogue=[{page:s.pages[0].id,variants:[{id:'warm_first',tone:'warm',text:'Author variant',when:[{kind:'tone',tone:'warm',op:'eq',value:50}]}]}];
p.events=[
 event('not_yet','scene_enter',s.id,true,[setFlag('opened',true)],[flag('permission',true)]),
 event('first','page_enter',s.pages[0].id,true,[add('a')],[],[],[eq('ready',true)]),
 event('second','page_enter',s.pages[0].id,false,[add('b')],[trace('a')]),
 event('query','choice','proceed',true,[setFlag('permission',true),{type:'search',query:'WINDOW'},{type:'read_record',record:'archive'}],[],[],[eq('picked',true)]),
 event('later','choice','proceed',false,[],[{kind:'note',note:'note',unlocked:true}],[set('ready',false)]),
 event('arrival','scene_enter',end.id,true,[],[{kind:'evidence',evidence:'clue',status:'collected'}],[set('ready',true)]),
];
assert.deepEqual(C.validate(p).errors,[]);const projectSnapshot=JSON.stringify(p);
let pos=C.start(p),snapshot=JSON.stringify(pos);
assert(pos.interaction);assert.deepEqual(pos.interaction.traceOrder,['a','b']);assert.deepEqual(pos.firedEvents,['first']);assert(!pos.interaction.flags.opened);
assert.deepEqual(C.dialogue(p,pos),{page:s.pages[0].id,speaker:'hero',text:'Author variant',tone:'warm',variant:'warm_first'});
assert.equal(s.pages[0].text,'Base author text');assert.equal(JSON.stringify(p),projectSnapshot);
const selection=toChoices(p,pos);assert.equal(C.dialogue(p,selection),null);assert.deepEqual(C.available(p,selection).map(c=>c.id),['proceed']);
assert.throws(()=>C.next(p,selection,'other_order'),/不可用/);
const selected=C.next(p,selection,'proceed');
assert.equal(selected.scene,end.id);assert(selected.interaction.flags.opened);assert(selected.interaction.collected.includes('clue'));assert(selected.interaction.unlockedNotes.includes('note'));
assert.deepEqual(selected.firedEvents,['arrival','first','query']);assert.equal(selected.state.ready,true);
assert.deepEqual(C.next(p,JSON.parse(JSON.stringify(selection)),'proceed'),selected);
assert.equal(JSON.stringify(pos),snapshot);assert.equal(JSON.stringify(p),projectSnapshot);
assert.deepEqual(C.scan(p).endings,[end.id]);

// Gated once condition is not consumed until satisfied at a later arrival.
const loop=project(),l=loop.scenes[0];l.choices=[choice('return',l.id)];
loop.events=[event('late','scene_enter',l.id,true,[setFlag('opened',true)],[flag('permission',true)]),event('grant','choice','return',false,[setFlag('permission',true)])];
let lp=C.start(loop);assert.deepEqual(lp.firedEvents,[]);assert(!lp.interaction.flags.opened);
lp=C.next(loop,toChoices(loop,lp),'return');assert.deepEqual(lp.firedEvents,['late']);assert(lp.interaction.flags.opened);
const lp2=C.next(loop,toChoices(loop,lp),'return');assert.deepEqual(lp2.firedEvents,['late']);assert.deepEqual(lp2.interaction,lp.interaction);

// Choice conditions must combine narrative AND interaction conditions,
// including a pure narrative false even when an interaction gate succeeds.
const gate=project(),g=gate.scenes[0],gEnd=C.scene('End');gate.scenes.push(gEnd);
g.choices=[choice('narrative_false',gEnd.id,[flag('opened',false)],[eq('ready',true)]),choice('interaction_false',gEnd.id,[flag('opened',true)]),choice('both_true',gEnd.id,[flag('opened',false)],[eq('ready',false)])];
assert.deepEqual(C.available(gate,toChoices(gate,C.start(gate))).map(c=>c.id),['both_true']);

// Trace order is a true route dimension even if all variables and once IDs
// coincide; both routes visit the same scene and unlock different endings.
const q=project(),qs=q.scenes[0],shared=C.scene('Shared'),aEnd=C.scene('A'),bEnd=C.scene('B');q.scenes.push(shared,aEnd,bEnd);
qs.choices=[choice('ab',shared.id),choice('ba',shared.id)];shared.choices=[choice('finish_ab',aEnd.id,[order(['a','b'])]),choice('finish_ba',bEnd.id,[order(['b','a'])])];
q.events=[event('ab_event','choice','ab',false,[add('a'),add('b')]),event('ba_event','choice','ba',false,[add('b'),add('a')])];
const qp=toChoices(q,C.start(q)),pa=C.next(q,qp,'ab'),pb=C.next(q,qp,'ba');
assert.equal(pa.scene,pb.scene);assert.deepEqual(pa.state,pb.state);assert.deepEqual(pa.firedEvents,pb.firedEvents);assert.notDeepEqual(pa.interaction.traceOrder,pb.interaction.traceOrder);
assert.deepEqual(C.available(q,toChoices(q,pa)).map(c=>c.id),['finish_ab']);assert.deepEqual(C.available(q,toChoices(q,pb)).map(c=>c.id),['finish_ba']);
const scan=C.scan(q);assert.equal(scan.visited,5);assert.deepEqual(scan.endings,[aEnd.id,bEnd.id]);assert.deepEqual(scan.dead,[]);assert.deepEqual(scan.unreachable,[]);
const limited=C.scan(q,2);assert(limited.truncated&&limited.incomplete);assert.deepEqual(limited.unreachable,[]);
// Same trace order/state reached via different choices merges canonical routes.
const merged=C.clone(q);merged.events[1].interactionActions=[add('a'),add('b')];
assert.equal(C.scan(merged).visited,3);

// Atomicity across prior events, RPG action RNG and ordinary effects. A later
// interaction failure aborts the entire choice (including a preceding RPG).
const f=project(),fs=f.scenes[0],fe=C.scene('End');f.scenes.push(fe);addRpg(f);
fs.choices=[choice('fail_interaction',fe.id,[],[],[set('picked',true)]),choice('safe',fe.id)];
const roll={type:'check',actor:'hero',stat:'hp',sides:20,difficulty:5},drink={type:'consume',actor:'hero',item:'potion'};
f.events=[
 {...event('prior','choice','fail_interaction',true,[add('a')]),rpgActions:[roll]},
 {...event('failed','choice','fail_interaction',true,[setFlag('permission',true),collect('clue')],[],[set('ready',true)]),rpgActions:[drink]}
];
assert.deepEqual(C.validate(f).errors,[]);
const fp=toChoices(f,C.start(f)),old=JSON.stringify(fp);
assert.throws(()=>C.next(f,fp,'fail_interaction'),e=>e.code==='UGE_INTERACTION_EVENT'&&e.eventId==='failed'&&e.actionIndex===1&&e.trigger.target==='fail_interaction'&&/must be revealed/.test(e.detail));
assert.equal(JSON.stringify(fp),old);assert.deepEqual(fp.firedEvents,[]);assert.equal(fp.rpg.actors.hero.items.potion,1);assert.deepEqual(fp.interaction.traceOrder,[]);assert(!fp.interaction.flags.permission);
assert.equal(C.next(f,fp,'safe').scene,fe.id);
const failedScan=C.scan(f);assert(failedScan.incomplete);assert.deepEqual(failedScan.unreachable,[]);assert.equal(failedScan.eventFailures.length,1);assert.equal(failedScan.eventFailures[0].module,'interaction');assert.equal(failedScan.eventFailures[0].eventId,'failed');assert(failedScan.errors[0].includes('敘事互動'));
const other=C.clone(f);other.events=[event('trace_prior','choice','fail_interaction',true,[add('a')]),{...E.event('bad_rpg','Bad RPG','choice','fail_interaction',true),rpgActions:[drink,drink]}];
const op=toChoices(other,C.start(other)),opOld=JSON.stringify(op);
assert.throws(()=>C.next(other,op,'fail_interaction'),e=>e.code==='UGE_RPG_EVENT');assert.equal(JSON.stringify(op),opOld);assert.deepEqual(op.interaction.traceOrder,[]);

// Dynamic event failure due to interaction flag at a common target scene;
// route scan must not conflate ordinary state-equivalent paths.
const dyn=project(),ds=dyn.scenes[0],de=C.scene('Archive');dyn.scenes.push(de);
ds.choices=[choice('permitted',de.id),choice('unpermitted',de.id)];
dyn.events=[event('allow','choice','permitted',false,[setFlag('permission',true)]),event('read','page_enter',de.pages[0].id,true,[{type:'search',query:'window'},{type:'read_record',record:'archive'}])];
const dp=toChoices(dyn,C.start(dyn));
assert(C.next(dyn,dp,'permitted').interaction.readRecords.includes('archive'));
assert.throws(()=>C.next(dyn,dp,'unpermitted'),e=>e.code==='UGE_INTERACTION_EVENT'&&e.eventId==='read');
const dsScan=C.scan(dyn);assert.equal(dsScan.visited,3);assert.equal(dsScan.eventFailures.length,1);assert.equal(dsScan.eventFailures[0].scene,de.id);assert.deepEqual(dsScan.endings,[de.id]);assert(dsScan.incomplete);
const initialFail=project(),is=initialFail.scenes[0];initialFail.events=[event('bad_start','scene_enter',is.id,true,[collect('clue')])];
assert.throws(()=>C.start(initialFail),e=>e.code==='UGE_INTERACTION_EVENT');assert.equal(C.scan(initialFail).eventFailures[0].eventId,'bad_start');

// Static schema/reference/size boundaries and old snapshot parity.
const legacy=C.fresh(),legacyPos=C.start(legacy);assert(!Object.hasOwn(legacyPos,'interaction'));
assert.deepEqual(C.dialogue(legacy,legacyPos),{page:legacy.scenes[0].pages[0].id,speaker:null,text:legacy.scenes[0].pages[0].text,tone:null,variant:null});
assert(!Object.hasOwn(C.next(legacy,legacyPos),'interaction'));const stale=C.clone(pos);delete stale.interaction;
assert.throws(()=>C.next(p,stale),/未記錄敘事互動狀態/);assert.throws(()=>C.dialogue(p,stale),/未記錄/);
const tampered=C.clone(pos);tampered.interaction.traceOrder.push('missing');assert.throws(()=>C.available(p,tampered),/快照無效/);
const disabled=C.clone(legacyPos);disabled.interaction=null;assert.throws(()=>C.next(legacy,disabled),/設定已變更/);
for(const mutate of [
 x=>delete x.interaction,x=>x.events[0].interactionWhen=null,x=>x.events[0].interactionWhen=Array(65).fill(flag('permission',true)),
 x=>x.events[0].interactionWhen=[flag('missing',false)],x=>x.events[0].interactionActions=null,x=>x.events[0].interactionActions=Array(65).fill(add('a')),
 x=>x.events[0].interactionActions=[add('missing')],x=>x.events[0].interactionActions=[{type:'eval',code:'x()'}],
 x=>x.events[0].interactionActions=[{...add('a'),extra:true}],x=>x.scenes[0].choices[0].interactionWhen=[order(['missing'])],
 x=>x.scenes[0].choices[0].interactionActions=[add('a')],x=>x.scenes[0].pages[0].interactionActions=[add('a')],
 x=>x.scenes[0].interactionWhen=[],x=>x.interactionWhen=[]
]){const bad=C.clone(p);mutate(bad);assert(C.validate(bad).errors.length,'expected invalid authored binding');}
console.log('OK events + universal interaction: combined gates, ordered atomic RPG/interaction effects, once/replay, author dialogue variants, dynamic failure scan, full ordered state keys, legacy snapshots and static refusal.');
