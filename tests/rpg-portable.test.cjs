'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),R=require('../src/rpg.js');
const context=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
const W=vm.runInContext('('+R.portableRuntime.toString()+')()',context,{timeout:1000});
assert.equal(vm.runInContext('typeof require+":"+typeof document+":"+typeof fetch+":"+typeof module',context),'undefined:undefined:undefined:undefined');
const normal=x=>JSON.parse(JSON.stringify(x)),equal=(a,b)=>assert.deepEqual(normal(a),normal(b));
assert.deepEqual(Object.keys(W).sort(),Object.keys(R).filter(k=>k!=='portableRuntime').sort());
equal(W.empty(),R.empty());assert.equal(W.MAX_CLOCK,R.MAX_CLOCK);
const p={id:'project_portable',characters:[{id:'hero'},{id:'merchant'},{id:'enemy'}],rpg:R.empty()};
const r=p.rpg;r.hpStat='hp';
r.stats=[{id:'hp',name:'HP',min:0,max:30,initial:30},{id:'str',name:'Strength',min:0,max:30,initial:5},{id:'def',name:'Defense',min:0,max:50,initial:0}];
r.slots=['hand'];r.items=[{id:'sword',name:'Sword',kind:'equipment',slot:'hand',bonuses:{str:8}},{id:'herb',name:'Herb',kind:'consumable',effects:{hp:10}}];
r.skills=[{id:'strike',name:'Strike',attackStat:'str',defenseStat:'def',damageCount:2,damageSides:6,damageBonus:30}];
r.locations=[{id:'town',name:'Town'},{id:'forest',name:'Forest'}];
r.routes=[{id:'north',from:'town',to:'forest',minutes:60},{id:'south',from:'forest',to:'town',minutes:60}];
const actor=(id,stats,items,coins,location,schedule=[])=>({id,character:id,stats,items,coins,location,equipment:{},schedule,skills:['strike']});
r.actors=[actor('hero',{hp:12},{sword:1,herb:1},100,'town'),actor('merchant',{}, {herb:4},100,'town',[{start:60,end:120,location:'forest'}]),actor('enemy',{}, {},0,'forest')];
r.shops=[{id:'shop',actor:'merchant',offers:[{item:'herb',buy:8,sell:4}]}];
const before=JSON.stringify(p);equal(R.validate(p),W.validate(p));assert.deepEqual(R.validate(p).errors,[]);
equal(R.validate({}),W.validate({}));equal(R.validate({rpg:null}),W.validate({rpg:null}));
const bad=normal(p);bad.rpg.items[0].bonuses.hp=7;equal(R.validate(bad),W.validate(bad));assert(R.validate(bad).errors.length);
let n=R.initial(p,4294967295),w=W.initial(p,4294967295);equal(n,w);equal(R.validateState(p,n),W.validateState(p,w));
function action(a){
 const nb=JSON.stringify(n),wb=JSON.stringify(w),ab=JSON.stringify(a);
 const out=R.apply(p,n,a),portable=W.apply(p,w,a);
 equal(out,portable);assert.equal(JSON.stringify(n),nb);assert.equal(JSON.stringify(w),wb);assert.equal(JSON.stringify(a),ab);
 n=out.state;w=portable.state;
 equal(R.validateState(p,n),W.validateState(p,w));assert.equal(JSON.stringify(p),before);
 for(const actor of r.actors){equal(R.describeActor(p,n,actor.id),W.describeActor(p,w,actor.id));assert.equal(R.location(p,n,actor.id),W.location(p,w,actor.id));for(const stat of r.stats)assert.equal(R.effectiveStat(p,n,actor.id,stat.id),W.effectiveStat(p,w,actor.id,stat.id));}
 return out.result;
}
function refusal(a){
 const n0=JSON.stringify(n),w0=JSON.stringify(w);
 let error1,error2;
 try{R.apply(p,n,a);}catch(e){error1=e.message;}
 try{W.apply(p,w,a);}catch(e){error2=e.message;}
 assert(error1,'expected native refusal');assert.equal(error1,error2);
 assert.equal(JSON.stringify(n),n0);assert.equal(JSON.stringify(w),w0);
}
action({type:'equip',actor:'hero',item:'sword'});
const view=W.describeActor(p,w,'hero');assert.equal(view.stats.str,13);assert.equal(view.baseStats.str,5);view.items.sword=99;assert.equal(w.actors.hero.items.sword,1);
assert.throws(()=>W.describeActor(p,w,'missing'),/unknown actor/);refusal({type:'equip',actor:'hero',item:'herb'});
action({type:'consume',actor:'hero',item:'herb'});refusal({type:'consume',actor:'hero',item:'herb'});
action({type:'trade',actor:'hero',shop:'shop',item:'herb',direction:'buy',quantity:2});
action({type:'trade',actor:'hero',shop:'shop',item:'herb',direction:'sell',quantity:1});
refusal({type:'trade',actor:'hero',shop:'shop',item:'herb',direction:'buy',quantity:100});
for(let i=0;i<10;i++)action({type:'check',actor:'hero',stat:'str',sides:1000,difficulty:500});
refusal({type:'check',actor:'hero',stat:'hp',sides:0,difficulty:2});
action({type:'wait',minutes:60});assert.equal(W.location(p,w,'merchant'),'forest');
refusal({type:'trade',actor:'hero',shop:'shop',item:'herb',direction:'buy',quantity:1});
action({type:'travel',actor:'hero',to:'forest'});assert.equal(W.location(p,w,'merchant'),'town');
action({type:'combat_start',teams:[['hero'],['enemy']]});refusal({type:'attack',actor:'enemy',target:'hero',skill:'strike'});
action({type:'pass',actor:'hero'});action({type:'pass',actor:'enemy'});
assert.equal(w.combat.round,2);refusal({type:'travel',actor:'hero',to:'town'});
const result=action({type:'attack',actor:'hero',target:'enemy',skill:'strike'});assert.equal(result.winner,0);
action({type:'travel',actor:'hero',to:'town'});action({type:'unequip',actor:'hero',slot:'hand'});
refusal({type:'eval',code:'globalThis.compromised = true'});
// Round-trip save/load in isolated realm and error parity after malformed state.
context.serialized=JSON.stringify(w);context.projectJSON=JSON.stringify(p);
const cross=vm.runInContext('JSON.parse(serialized)',context),crossProject=vm.runInContext('JSON.parse(projectJSON)',context);
const check={type:'check',actor:'hero',stat:'str',sides:20,difficulty:10};equal(W.apply(crossProject,cross,check),R.apply(p,n,check));
const corrupt=normal(w);corrupt.actors.hero.coins=-1;equal(W.validateState(p,corrupt),R.validateState(p,corrupt));assert(W.validateState(p,corrupt).errors.length);
assert.throws(()=>W.initial(p,0),/seed/);
assert.equal(vm.runInContext('typeof compromised',context),'undefined');
console.log('OK identical portable RPG factory: isolated realm, seed, transactions, schedule/travel, combat, save/load, validation and refusal parity.');

// The same portable factory includes optional authored progression and cooldowns.
const pp=normal(p),rp=pp.rpg;rp.actors[2].stats.hp=30;rp.actors[2].skills.push('jab');
rp.skills.push({id:'jab',name:'Jab',attackStat:'str',defenseStat:'def',damageCount:1,damageSides:2,damageBonus:0},{id:'study',name:'Study',attackStat:'str',defenseStat:'def',damageCount:1,damageSides:2,damageBonus:0});
rp.progression=R.progressionEmpty();equal(rp.progression,W.progressionEmpty());
rp.progression.classes=[{id:'reader',name:'Reader',milestones:[{xp:0,statGains:{str:1},skills:[]},{xp:5,statGains:{str:2,hp:2},skills:['jab']}]}];
rp.progression.profiles=[{actor:'hero',class:'reader',xp:0}];
rp.progression.rewards=[{id:'reward',name:'Authored reward',classes:['reader'],minLevel:1,once:true,xp:5,coins:4,items:{herb:1}}];
rp.progression.learnables=[{skill:'study',classes:['reader'],minLevel:2,coins:3,items:{herb:1}}];
rp.progression.cooldowns=[{skill:'jab',rounds:1}];
equal(R.validate(pp),W.validate(pp));assert.deepEqual(R.validate(pp).errors,[]);
let ps=R.initial(pp,123),ws=W.initial(pp,123);equal(ps,ws);
function pAction(a){
 const prev=JSON.stringify(ps),wprev=JSON.stringify(ws),out=R.apply(pp,ps,a),portable=W.apply(pp,ws,a);
 equal(out,portable);assert.equal(JSON.stringify(ps),prev);assert.equal(JSON.stringify(ws),wprev);
 ps=out.state;ws=portable.state;equal(R.validateState(pp,ps),W.validateState(pp,ws));
 equal(R.describeActor(pp,ps,'hero'),W.describeActor(pp,ws,'hero'));equal(R.knownSkills(pp,ps,'hero'),W.knownSkills(pp,ws,'hero'));return out.result;
}
function pRefuse(a){
 const prev=JSON.stringify(ps),wprev=JSON.stringify(ws);let e1,e2;
 try{R.apply(pp,ps,a);}catch(e){e1=e.message;}try{W.apply(pp,ws,a);}catch(e){e2=e.message;}
 assert(e1);assert.equal(e1,e2);assert.equal(JSON.stringify(ps),prev);assert.equal(JSON.stringify(ws),wprev);
}
pRefuse({type:'learn_skill',actor:'hero',skill:'study'});
const grant={type:'grant_reward',actor:'hero',reward:'reward'};
assert(R.progressionActionValid(pp,grant));assert(W.progressionActionValid(pp,grant));
const benefit=pAction(grant);assert.equal(benefit.level,2);assert.deepEqual(benefit.newSkills,['jab']);
pRefuse(grant);pAction({type:'learn_skill',actor:'hero',skill:'study'});
pAction({type:'travel',actor:'hero',to:'forest'});pAction({type:'combat_start',teams:[['hero'],['enemy']]});
assert.equal(pAction({type:'attack',actor:'hero',target:'enemy',skill:'jab'}).cooldownReadyRound,3);
pAction({type:'attack',actor:'enemy',target:'hero',skill:'jab'});
pRefuse({type:'attack',actor:'hero',target:'enemy',skill:'jab'});
pAction({type:'pass',actor:'hero'});pAction({type:'pass',actor:'enemy'});
assert.equal(ps.combat.round,3);assert.deepEqual(ps.progression.cooldowns,{});
pAction({type:'attack',actor:'hero',target:'enemy',skill:'jab'});
context.progressionState=JSON.stringify(ws);context.progressionProject=JSON.stringify(pp);
const roundTrip=vm.runInContext('JSON.parse(progressionState)',context),projectRoundTrip=vm.runInContext('JSON.parse(progressionProject)',context);
equal(W.apply(projectRoundTrip,roundTrip,{type:'pass',actor:'enemy'}),R.apply(pp,ps,{type:'pass',actor:'enemy'}));
console.log('OK portable optional progression: exact validation, reward, learning/skill costs, cooldown state, round-trip replay, nonmutating refusal and snapshot parity.');
