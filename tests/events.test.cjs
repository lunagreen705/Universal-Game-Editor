const assert=require('node:assert/strict'),C=require('../src/core.js'),E=require('../src/events.js');
const int=(id,initial=0)=>({id,name:id,type:'int',initial,min:0,max:99});
const bool=(id,initial=false)=>({id,name:id,type:'bool',initial});
const set=(variable,value)=>({variable,op:'set',value});
const add=(variable,value)=>({variable,op:'add',value});
const eq=(variable,value)=>({variable,op:'eq',value});
const choice=(id,target,when=[],effects=[])=>({id,label:id,target,when,effects});
const ev=(id,kind,target,once,when,effects)=>({...E.event(id,id,kind,target,once),when,effects});
const toChoices=(p,pos)=>{while(pos.index<C.lookup(p,pos.scene).pages.length)pos=C.next(p,pos);return pos;};

// Entry and page events are ordered, page effects occur before page events,
// scene entry occurs once per arrival; choice effects precede its own event.
const p=C.fresh(),s=p.scenes[0],end=C.scene('End'),again=C.scene('Again');
const first=s.pages[0],second={id:'page_second',speaker:null,text:'Second',effects:[],cues:[]};
p.scenes.push(again,end);p.variables=[int('score'),bool('picked'),bool('ready')];s.pages.push(second);
first.effects=[add('score',2)];
s.choices=[choice('choice_loop',again.id),choice('choice_end',end.id,[eq('score',10)],[set('picked',true)])];
again.next=s.id;
p.events=[
 ev('scene_count','scene_enter',s.id,false,[],[add('score',1)]),
 ev('page_once','page_enter',first.id,true,[eq('score',3)],[add('score',2)]),
 ev('page_ordered','page_enter',first.id,false,[eq('score',5)],[set('ready',true)]),
 ev('second_page','page_enter',second.id,false,[eq('ready',true)],[add('score',1)]),
 ev('choice_set','choice','choice_end',true,[eq('picked',true)],[add('score',10)]),
 ev('end_scene','scene_enter',end.id,false,[eq('score',20)],[set('score',21)]),
];
assert.deepEqual(C.validate(p).errors,[]);
let pos=C.start(p);
assert.deepEqual(pos.state,{score:5,picked:false,ready:true});assert.deepEqual(pos.firedEvents,['page_once']);
const saved=C.clone(pos);
pos=C.next(p,pos);assert.equal(pos.index,1);assert.equal(pos.state.score,6);
pos=toChoices(p,pos);assert.deepEqual(C.available(p,pos).map(c=>c.id),['choice_loop']);
pos=C.next(p,pos,'choice_loop');assert.equal(pos.scene,again.id);assert.equal(pos.state.score,6);
pos=toChoices(p,pos);pos=C.next(p,pos);assert.equal(pos.scene,s.id);assert.equal(pos.state.score,9);
pos=C.next(p,pos);assert.equal(pos.state.score,10);
pos=toChoices(p,pos);assert.deepEqual(C.available(p,pos).map(c=>c.id),['choice_loop','choice_end']);
pos=C.next(p,pos,'choice_end');assert.equal(pos.scene,end.id);assert.equal(pos.state.score,21);
assert.deepEqual(pos.firedEvents,['choice_set','page_once']);
assert.equal(saved.state.score,5);assert.deepEqual(saved.firedEvents,['page_once']);
assert.deepEqual(C.next(p,C.clone(saved)),C.next(p,saved));

// Build a separate route deterministic end with first-page event depending on
// choice's effect, preserving once event IDs through both transitions and rollback.
const q=C.fresh(),q0=q.scenes[0],q1=C.scene('Q1');q.scenes.push(q1);
q.variables=[int('score'),bool('selected')];q0.choices=[choice('choice_done',q1.id,[],[set('selected',true)])];
q.events=[
 ev('choice_bonus','choice','choice_done',true,[eq('selected',true)],[set('score',19)]),
 ev('arrival_bonus','scene_enter',q1.id,true,[eq('score',19)],[set('score',20)]),
 ev('page_bonus','page_enter',q1.pages[0].id,false,[eq('score',20)],[add('score',1)]),
];
let qp=toChoices(q,C.start(q)),qsaved=C.clone(qp);
qp=C.next(q,qp,'choice_done');
assert.equal(qp.state.score,21);
assert.deepEqual(qp.firedEvents,['arrival_bonus','choice_bonus']);
assert.deepEqual(C.next(q,qsaved,'choice_done'),qp);
assert.deepEqual(C.scan(q).endings,[q1.id]);

// Route scan must distinguish fired-once history even when all ordinary
// variables are identical at entry. False condition does not consume once.
// First visit's event sets key; the loop returns to same scene and clears key;
// next visit the event stays consumed and the "exit" choice becomes available.
const r=C.fresh(),r0=r.scenes[0],r1=C.scene('R1'),r2=C.scene('R2');r.scenes.push(r1,r2);
r.variables=[bool('key')];
r0.choices=[choice('choice_again',r1.id,[eq('key',true)],[set('key',false)]),choice('choice_exit',r2.id,[eq('key',false)])];
r1.next=r0.id;
r.events=[ev('once_enter','scene_enter',r0.id,true,[],[set('key',true)])];
let rp=toChoices(r,C.start(r));
assert.deepEqual(C.available(r,rp).map(c=>c.id),['choice_again']);
rp=C.next(r,rp,'choice_again');rp=toChoices(r,rp);rp=C.next(r,rp);rp=toChoices(r,rp);
assert.deepEqual(C.available(r,rp).map(c=>c.id),['choice_exit']);
rp=C.next(r,rp,'choice_exit');assert.equal(rp.scene,r2.id);
const scan=C.scan(r);assert.equal(scan.visited,4);assert.deepEqual(scan.dead,[]);assert.deepEqual(scan.unreachable,[]);assert.deepEqual(scan.endings,[r2.id]);
const limited=C.scan(r,1);assert.equal(limited.truncated,true);assert.deepEqual(limited.unreachable,[]);

// Once conditional event may fail on first trigger then fire later.
const w=C.fresh(),w0=w.scenes[0];w.variables=[int('visits'),bool('met')];
w0.choices=[choice('choice_repeat',w0.id)];
w.events=[ev('conditional','scene_enter',w0.id,true,[eq('visits',1)],[set('met',true)]),ev('counter','scene_enter',w0.id,false,[],[add('visits',1)])];
let wp=C.start(w);assert.deepEqual(wp.firedEvents,[]);assert.equal(wp.state.met,false);
wp=C.next(w,toChoices(w,wp),'choice_repeat');assert.deepEqual(wp.firedEvents,['conditional']);assert.equal(wp.state.visits,2);assert.equal(wp.state.met,true);
wp=C.next(w,toChoices(w,wp),'choice_repeat');assert.deepEqual(wp.firedEvents,['conditional']);assert.equal(wp.state.visits,3);

// Legacy schema: events omitted is valid and no fired events.
const legacy=C.fresh();delete legacy.events;
assert.deepEqual(C.validate(legacy).errors,[]);
assert.deepEqual(C.start(legacy).firedEvents,[]);
const legacyPos=C.start(legacy);delete legacyPos.firedEvents;
assert.deepEqual(C.next(legacy,legacyPos).firedEvents,[]);

// Untrusted import and missing references never create executable behavior.
function invalid(fn){let bad=C.clone(q);fn(bad);assert(C.validate(bad).errors.length>0);}
invalid(x=>x.events=null);
invalid(x=>x.events=[null]);
invalid(x=>x.events.push(x.events[0]));
invalid(x=>x.events[0].once='yes');
invalid(x=>x.events[0].trigger.kind='eval');
invalid(x=>x.events[0].trigger.target='missing');
invalid(x=>x.events[0].trigger.target=q1.id);
invalid(x=>x.events[0].trigger.extra=true);
invalid(x=>x.events[0].script='eval()');
invalid(x=>x.events[0].when=null);
invalid(x=>x.events[0].when=[{...eq('selected',true),unknown:'x'}]);
invalid(x=>x.events[0].effects=[set('missing',true)]);
invalid(x=>x.events[0].effects=[set('selected',1)]);
invalid(x=>x.events=Array(257).fill(x.events[0]));
assert.throws(()=>C.start({...q,events:[{}]}),/事件/);
console.log('OK deterministic scene/page/choice events, once/every, replay, route convergence, limits and invalid references.');
