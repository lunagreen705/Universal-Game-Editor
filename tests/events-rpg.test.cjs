'use strict';
const assert=require('node:assert/strict'),C=require('../src/core.js'),E=require('../src/events.js'),R=require('../src/rpg.js');
function project(){
 const p=C.fresh(),r=R.empty();p.rpg=r;
 p.characters=[{id:'hero',name:'Hero'},{id:'merchant',name:'Merchant'}];
 p.variables=[{id:'flag',name:'Flag',type:'bool',initial:false}];
 r.stats=[{id:'hp',name:'HP',min:0,max:20,initial:20},{id:'strength',name:'STR',min:0,max:20,initial:5}];r.hpStat='hp';
 r.items=[{id:'potion',name:'Potion',kind:'consumable',effects:{hp:5}},{id:'sword',name:'Sword',kind:'equipment',slot:'hand',bonuses:{strength:2}}];
 r.slots=['hand'];r.locations=[{id:'town',name:'Town'},{id:'forest',name:'Forest'}];r.routes=[{id:'north',from:'town',to:'forest',minutes:60}];
 const actor=(id,items,coins,schedule=[])=>({id,character:id,stats:{},items,coins,location:'town',equipment:{},schedule,skills:[]});
 r.actors=[actor('hero',{potion:1,sword:1},50),actor('merchant',{potion:10},100,[{start:60,end:120,location:'forest'}])];
 r.shops=[{id:'shop',actor:'merchant',offers:[{item:'potion',buy:5,sell:2}]}];
 return p;
}
const event=(id,kind,target,once,rpgActions,effects=[],when=[])=>({...E.event(id,id,kind,target,once),rpgActions,effects,when});
const choice=(id,target,effects=[])=>({id,target,label:id,when:[],effects});
const set=(variable,value)=>({variable,op:'set',value});
const check={type:'check',actor:'hero',stat:'strength',sides:20,difficulty:15};
const equip={type:'equip',actor:'hero',item:'sword'};
const wait={type:'wait',minutes:60};
const drink={type:'consume',actor:'hero',item:'potion'};
const trade={type:'trade',actor:'hero',shop:'shop',item:'potion',direction:'buy',quantity:1};
const toChoices=(p,pos)=>{while(pos.index<C.lookup(p,pos.scene).pages.length)pos=C.next(p,pos);return pos;};

// Deterministic project seed, event order, once only after action completion,
// and snapshots include all state required to replay a random check.
const p=project(),s=p.scenes[0];p.rpgSeed=1986;s.choices=[choice('loop',s.id)];
p.events=[
 event('equip_once','scene_enter',s.id,true,[equip],[set('flag',true)]),
 event('roll_every','page_enter',s.pages[0].id,false,[check]),
 event('wait_every','choice','loop',false,[wait]),
];
assert.deepEqual(C.validate(p).errors,[]);
const pos=C.start(p),original=JSON.stringify(pos);
assert.equal(pos.state.flag,true);assert.deepEqual(pos.firedEvents,['equip_once']);
let direct=R.initial(p,p.rpgSeed);direct=R.apply(p,direct,equip).state;direct=R.apply(p,direct,check).state;
assert.deepEqual(pos.rpg,direct);
assert.deepEqual(C.start(p),pos);
const next=C.next(p,toChoices(p,pos),'loop');
direct=R.apply(p,direct,wait).state;direct=R.apply(p,direct,check).state;
assert.deepEqual(next.rpg,direct);
assert.equal(next.rpg.time,60);assert.deepEqual(next.firedEvents,['equip_once']);
assert.equal(JSON.stringify(pos),original);
assert.deepEqual(C.next(p,toChoices(p,C.clone(pos)),'loop'),next);
const incomplete=C.scan(p,3);assert.equal(incomplete.truncated,true);assert.equal(incomplete.incomplete,true);assert.deepEqual(incomplete.unreachable,[]);assert.deepEqual(incomplete.errors,[]);
const noSeed=C.clone(p);delete noSeed.rpgSeed;assert.deepEqual(C.start(noSeed).rpg,R.apply(noSeed,R.apply(noSeed,R.initial(noSeed,1),equip).state,check).state);

// Conditional once RPG event does not consume when its narrative condition fails.
const cond=project(),cs=cond.scenes[0];cs.choices=[choice('repeat_conditional',cs.id,[set('flag',true)])];
cond.events=[event('once_late','scene_enter',cs.id,true,[drink],[],[{variable:'flag',op:'eq',value:true}])];
let cp=C.start(cond);assert.deepEqual(cp.firedEvents,[]);assert.equal(cp.rpg.actors.hero.items.potion,1);
cp=C.next(cond,toChoices(cond,cp),'repeat_conditional');assert.deepEqual(cp.firedEvents,['once_late']);assert.equal(cp.rpg.actors.hero.items.potion,undefined);
cp=C.next(cond,toChoices(cond,cp),'repeat_conditional');assert.deepEqual(cp.firedEvents,['once_late']);

// Failed second RPG action rolls back choice effects, event effects, prior
// successful actions, RNG and fired-once metadata; it is explicit in scan.
const f=project(),fs=f.scenes[0],fe=C.scene('End');f.scenes.push(fe);
fs.choices=[choice('broken',fe.id,[set('flag',true)]),choice('safe',fe.id)];
f.events=[
 event('prior','choice','broken',true,[check]),
 event('failed','choice','broken',true,[drink,drink],[set('flag',false)]),
];
const fp=toChoices(f,C.start(f)),before=JSON.stringify(fp);
assert.deepEqual(C.validate(f).errors,[]);
assert.throws(()=>C.next(f,fp,'broken'),e=>e.code==='UGE_RPG_EVENT'&&e.eventId==='failed'&&e.actionIndex===1&&/insufficient/.test(e.detail));
assert.equal(JSON.stringify(fp),before);
assert.deepEqual(fp.firedEvents,[]);assert.equal(fp.rpg.actors.hero.items.potion,1);assert.equal(fp.state.flag,false);
assert.equal(C.next(f,fp,'safe').scene,fe.id);
const fscan=C.scan(f);assert.equal(fscan.incomplete,true);assert.equal(fscan.truncated,false);assert.deepEqual(fscan.endings,[fe.id]);
assert.equal(fscan.eventFailures.length,1);assert.equal(fscan.eventFailures[0].eventId,'failed');
assert.equal(fscan.eventFailures[0].actionIndex,1);assert.equal(fscan.eventFailures[0].trigger.target,'broken');assert(fscan.errors[0].includes('failed'));assert.deepEqual(fscan.unreachable,[]);

// Two ordinary narrative states and once-ID sets are identical at the same
// scene, but their RPG clocks differ. Scan must retain both, proving dynamic
// failure when the scheduled merchant changes location.
const g=project(),gs=g.scenes[0],ge=C.scene('Shop');g.scenes.push(ge);
gs.choices=[choice('immediate',ge.id),choice('later',ge.id)];
g.events=[event('wait_later','choice','later',false,[wait]),event('shop_enter','page_enter',ge.pages[0].id,false,[trade])];
const gp=toChoices(g,C.start(g)),immediate=C.next(g,gp,'immediate');assert.equal(immediate.rpg.actors.hero.coins,45);
assert.throws(()=>C.next(g,gp,'later'),/shop is at different location/);
const gscan=C.scan(g);assert.equal(gscan.visited,3);assert.deepEqual(gscan.endings,[ge.id]);assert.equal(gscan.eventFailures.length,1);assert.equal(gscan.eventFailures[0].eventId,'shop_enter');assert.equal(gscan.incomplete,true);
// Failed scene/page events during start also become explicit diagnostics.
const h=project(),hs=h.scenes[0];h.events=[event('initial_fail','scene_enter',hs.id,false,[drink,drink])];
assert.throws(()=>C.start(h),/initial_fail/);const hscan=C.scan(h);assert.equal(hscan.incomplete,true);assert.deepEqual(hscan.endings,[]);assert.equal(hscan.eventFailures[0].scene,hs.id);

// Existing pure narrative snapshot shape remains unchanged; older no-RPG
// snapshots work. Old enabled-RPG snapshots without state cannot be replayed.
const legacy=C.fresh(),legacyPos=C.start(legacy);assert.equal(Object.hasOwn(legacyPos,'rpg'),false);
delete legacyPos.firedEvents;assert.equal(Object.hasOwn(C.next(legacy,legacyPos),'rpg'),false);
const old=C.clone(pos);delete old.rpg;assert.throws(()=>C.next(p,old),/未記錄 RPG 狀態/);
const tampered=C.clone(pos);tampered.rpg.rng=0;assert.throws(()=>C.next(p,tampered),/快照無效/);

// Static validation rejects malformed or unbound RPG actions even when the
// event's condition could be false; runtime errors remain route-sensitive.
const q=project();q.events=[event('action','page_enter',q.scenes[0].pages[0].id,false,[check])];
const invalid=fn=>{const bad=C.clone(q);fn(bad);assert(C.validate(bad).errors.length>0);};
invalid(x=>delete x.rpg);
invalid(x=>x.rpgSeed=0);
invalid(x=>x.rpgSeed=0x100000000);
invalid(x=>x.rpgSeed='5');
invalid(x=>x.events[0].rpgActions=null);
invalid(x=>x.events[0].rpgActions=Array(65).fill(check));
invalid(x=>x.events[0].rpgActions=[{type:'eval',code:'x()'}]);
invalid(x=>x.events[0].rpgActions=[{...check,script:'x()'}]);
invalid(x=>x.events[0].rpgActions=[{...check,actor:'unknown'}]);
invalid(x=>x.events[0].rpgActions=[{...check,sides:1}]);
invalid(x=>x.events[0].rpgActions=[{...check,stat:'bad'}]);
invalid(x=>x.events[0].rpgActions=[{type:'combat_start',teams:[['hero'],['hero']]}]);
invalid(x=>x.events[0].rpgActions=[{type:'travel',actor:'hero',to:'missing'}]);
invalid(x=>x.events[0].rpgActions=[{type:'consume',actor:'hero',item:'sword'}]);
const plain=C.fresh();plain.rpgSeed=1;assert(C.validate(plain).errors.length);
console.log('OK events + RPG: deterministic seed, snapshot rollback, dynamic transaction errors, complete RPG state route keys, legacy and static safety.');
