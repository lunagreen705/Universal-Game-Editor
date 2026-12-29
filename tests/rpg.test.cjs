'use strict';
const assert=require('node:assert/strict'),R=require('../src/rpg.js');
const p={id:'project_test',characters:[{id:'hero'},{id:'merchant'},{id:'enemy'}],rpg:R.empty()};
const r=p.rpg;
r.stats=[{id:'hp',name:'Health',min:0,max:30,initial:30},{id:'attack',name:'Attack',min:0,max:30,initial:5},{id:'defense',name:'Defense',min:0,max:50,initial:12}];
r.hpStat='hp';
r.slots=['hand'];
r.items=[{id:'sword',name:'Sword',kind:'equipment',slot:'hand',bonuses:{attack:8}},{id:'potion',name:'Potion',kind:'consumable',effects:{hp:15}},{id:'gem',name:'Gem',kind:'material'}];
r.locations=[{id:'town',name:'Town'},{id:'forest',name:'Forest'}];
r.routes=[{id:'north',from:'town',to:'forest',minutes:60},{id:'south',from:'forest',to:'town',minutes:60}];
r.skills=[{id:'slash',name:'Slash',attackStat:'attack',defenseStat:'defense',damageCount:1,damageSides:6,damageBonus:20}];
const actor=(id,stats,items,coins,location,schedule=[])=>({id,character:id,stats,items,coins,location,equipment:{},schedule,skills:['slash']});
r.actors=[actor('hero',{hp:18},{sword:1,potion:1,gem:2},100,'town'),actor('merchant',{}, {potion:10},100,'town',[{start:60,end:120,location:'forest'}]),actor('enemy',{hp:10,defense:0},{},0,'forest')];
r.shops=[{id:'shop',actor:'merchant',offers:[{item:'potion',buy:8,sell:4},{item:'gem',buy:12,sell:10}]}];
assert.deepEqual(R.validate({id:'other'}).errors,[]);
assert.deepEqual(R.validate(p).errors,[]);
let s=R.initial(p,98765),base=JSON.stringify(s);
assert.deepEqual(R.validateState(p,s).errors,[]);
function run(type,fields){const old=JSON.stringify(s),a={type,...fields},pOld=JSON.stringify(p),out=R.apply(p,s,a);assert.equal(JSON.stringify(s),old);assert.equal(JSON.stringify(p),pOld);assert.deepEqual(R.validateState(p,out.state).errors,[]);s=out.state;return out.result;}
function fail(type,fields,pattern){const old=JSON.stringify(s);assert.throws(()=>R.apply(p,s,{type,...fields}),pattern);assert.equal(JSON.stringify(s),old);}
run('equip',{actor:'hero',item:'sword'});
assert.equal(R.effectiveStat(p,s,'hero','attack'),13);
assert.equal(R.initial(p,98765).actors.hero.stats.attack,5);
run('consume',{actor:'hero',item:'potion'});assert.equal(s.actors.hero.stats.hp,30);assert.equal(s.actors.hero.items.potion,undefined);
fail('consume',{actor:'hero',item:'potion'},/insufficient/);
run('trade',{actor:'hero',shop:'shop',item:'potion',direction:'buy',quantity:2});
assert.equal(s.actors.hero.coins,84);assert.equal(s.actors.merchant.coins,116);assert.equal(s.actors.hero.items.potion,2);assert.equal(s.actors.merchant.items.potion,8);
run('trade',{actor:'hero',shop:'shop',item:'gem',direction:'sell',quantity:1});
assert.equal(s.actors.hero.coins,94);assert.equal(s.actors.merchant.items.gem,1);
fail('trade',{actor:'hero',shop:'shop',item:'potion',direction:'buy',quantity:MAX()},/limit|price/);
function MAX(){return 1000000;}
const act={type:'check',actor:'hero',stat:'attack',sides:20,difficulty:18},copy=JSON.parse(JSON.stringify(s));
assert.deepEqual(R.apply(p,s,act),R.apply(p,copy,act),'seeded checks replay');
const check=run('check',{actor:'hero',stat:'attack',sides:20,difficulty:18});assert.equal(check.total,13+check.roll);
fail('check',{actor:'hero',stat:'attack',sides:0,difficulty:18},/dice/);
run('wait',{minutes:60});assert.equal(R.location(p,s,'merchant'),'forest');
fail('trade',{actor:'hero',shop:'shop',item:'potion',direction:'buy',quantity:1},/location/);
fail('travel',{actor:'merchant',to:'town'},/scheduled/);
run('travel',{actor:'hero',to:'forest'});assert.equal(R.location(p,s,'hero'),'forest');assert.equal(s.time,120);assert.equal(R.location(p,s,'merchant'),'town');
fail('travel',{actor:'hero',to:'forest'},/route/);
run('combat_start',{teams:[['hero'],['enemy']]});
fail('attack',{actor:'enemy',target:'hero',skill:'slash'},/active/);
fail('attack',{actor:'hero',target:'hero',skill:'slash'},/target/);
fail('wait',{minutes:1},/combat/);
const oldCombat=JSON.parse(JSON.stringify(s)),hit=run('attack',{actor:'hero',target:'enemy',skill:'slash'});
assert.equal(hit.hit,true);assert.equal(hit.winner,0);assert.equal(s.actors.enemy.stats.hp,0);
assert.deepEqual(R.apply(p,oldCombat,{type:'attack',actor:'hero',target:'enemy',skill:'slash'}).state,s);
assert.equal(JSON.stringify(R.initial(p,98765)),base);
run('travel',{actor:'hero',to:'town'}); // completed combat should not block travel
function invalid(mut){const q=JSON.parse(JSON.stringify(p));mut(q.rpg);assert(R.validate(q).errors.length);}
invalid(x=>x.stats.push(x.stats[0]));
invalid(x=>x.actors[0].items.sword=0);
invalid(x=>x.actors[0].equipment.hand='potion');
invalid(x=>x.actors[0].schedule=[{start:70,end:80,location:'town'},{start:60,end:100,location:'forest'}]);
invalid(x=>x.routes[0].to='missing');
invalid(x=>x.routes[0].from={toString:{}});
invalid(x=>x.items[0].bonuses.hp=3);
invalid(x=>x.shops[0].offers[0].sell=100);
invalid(x=>x.skills[0].damageSides=Infinity);
invalid(x=>x.actors[0].skills=['bad']);
invalid(x=>x.dynamic_code='alert(1)');
let malformed=JSON.parse(JSON.stringify(s));malformed.actors.hero.stats.hp=-99;assert(R.validateState(p,malformed).errors.length);
assert.throws(()=>R.initial(p,0),/seed/);
fail('eval',{code:'window.bad=true'},/unsupported/);
fail('check',{actor:'hero',stat:'attack',sides:20,difficulty:18,script:'evil'},/malformed/);
// Multi-combatant order, pass, round boundaries, skipped defeated actors.
const multi=JSON.parse(JSON.stringify(p));multi.rpg.actors[2].location='town';multi.rpg.actors[1].stats={hp:2,defense:0};multi.rpg.actors[2].stats={hp:3,defense:0};
let m=R.initial(multi,7);
const step=(a)=>{m=R.apply(multi,m,a).state;return m.combat;};
step({type:'combat_start',teams:[['hero'],['merchant','enemy']]});
let c=step({type:'pass',actor:'hero'});assert.equal(c.order[c.turn],'merchant');
c=step({type:'pass',actor:'merchant'});assert.equal(c.order[c.turn],'enemy');
c=step({type:'pass',actor:'enemy'});assert.equal(c.order[c.turn],'hero');assert.equal(c.round,2);
c=step({type:'attack',actor:'hero',target:'merchant',skill:'slash'});assert.equal(c.order[c.turn],'enemy');assert.equal(m.actors.merchant.stats.hp,0);
c=step({type:'pass',actor:'enemy'});assert.equal(c.order[c.turn],'hero');
const tampered=JSON.parse(JSON.stringify(m));tampered.combat.turn=1;assert(R.validateState(multi,tampered).errors.length);
c=step({type:'attack',actor:'hero',target:'enemy',skill:'slash'});assert.equal(c.winner,0);
let eq=R.initial(p,42);eq=R.apply(p,eq,{type:'equip',actor:'hero',item:'sword'}).state;
const holder=JSON.parse(JSON.stringify(p));holder.rpg.shops[0].offers.push({item:'sword',buy:1,sell:1});
assert.throws(()=>R.apply(holder,eq,{type:'trade',actor:'hero',shop:'shop',item:'sword',direction:'sell',quantity:1}),/unequipped/);
eq=R.apply(holder,eq,{type:'unequip',actor:'hero',slot:'hand'}).state;
eq=R.apply(holder,eq,{type:'trade',actor:'hero',shop:'shop',item:'sword',direction:'sell',quantity:1}).state;
assert.equal(eq.actors.hero.items.sword,undefined);
console.log('OK neutral RPG: typed stat/equip/use, paid barter, bounded world clock & schedules, deterministic checks/combat, durable state, rejection and immutability.');

// Optional class/profession progression. Old missing/null configuration remains
// byte-for-byte compatible; exact authored rewards and skill costs are enforced.
const prog=JSON.parse(JSON.stringify(p)),rr=prog.rpg;
rr.actors[2].stats={hp:30,defense:0};rr.actors[2].skills.push('jab');
for(const id of ['jab','study','craft','costly'])rr.skills.push({id,name:id,attackStat:'attack',defenseStat:'defense',damageCount:1,damageSides:2,damageBonus:0});
rr.progression=R.progressionEmpty();const pr=rr.progression;
pr.classes=[
 {id:'scholar',name:'Scholar',milestones:[{xp:0,statGains:{attack:1},skills:[]},{xp:10,statGains:{attack:2,hp:3},skills:['jab']},{xp:30,statGains:{attack:4},skills:['craft']}]},
 {id:'merchant_job',name:'Merchant',milestones:[{xp:0,statGains:{defense:2},skills:[]}]}
];
pr.profiles=[{actor:'hero',class:'scholar',xp:0},{actor:'merchant',class:'merchant_job',xp:5}];
const reward=(id,classes,minLevel,once,xp,coins,items={})=>({id,name:id,classes,minLevel,once,xp,coins,items});
pr.rewards=[reward('quest',['scholar'],1,true,12,20,{gem:1}),reward('repeat',[],2,false,20,1),reward('other',['merchant_job'],1,true,2,2),
 reward('late',[],3,true,0,2),reward('overflow',[],1,true,1000000,1),reward('wallet',[],1,true,1,1000000,{potion:1})];
pr.learnables=[{skill:'study',classes:['scholar'],minLevel:2,coins:7,items:{gem:2}},{skill:'costly',classes:['scholar'],minLevel:2,coins:0,items:{sword:1}}];
pr.cooldowns=[{skill:'jab',rounds:1}];
assert.deepEqual(R.validate(prog).errors,[]);const progOriginal=JSON.stringify(prog);
assert(R.progressionActionValid(prog,{type:'grant_reward',actor:'hero',reward:'quest'}));
assert(!R.progressionActionValid(prog,{type:'grant_reward',actor:'hero',reward:'quest',xp:999999}));
assert(!R.progressionActionValid(prog,{type:'grant_reward',actor:'hero',reward:'other'}));
assert(!R.progressionActionValid(prog,{type:'grant_reward',actor:'enemy',reward:'quest'}));
assert(!R.progressionActionValid(p,{type:'grant_reward',actor:'hero',reward:'quest'}));
assert(R.progressionActionValid(prog,{type:'learn_skill',actor:'hero',skill:'study'}));
assert(!R.progressionActionValid(prog,{type:'learn_skill',actor:'hero',skill:'jab'}));
let ps=R.initial(prog,19);assert.equal(ps.actors.hero.stats.attack,6);assert.equal(ps.actors.merchant.stats.defense,14);
assert.deepEqual(R.describeProgression(prog,ps,'hero'),{class:'scholar',className:'Scholar',xp:0,level:1,nextXp:10,knownSkills:['slash'],learnedSkills:[],claimedRewards:[],cooldowns:{}});
assert.equal(R.describeProgression(prog,ps,'enemy').class,null);
assert.deepEqual(R.knownSkills(prog,ps,'enemy'),['slash','jab']);
assert.equal(R.describeProgression(p,R.initial(p,19),'hero'),null);
const noProgress=JSON.parse(JSON.stringify(p));noProgress.rpg.progression=null;
assert.deepEqual(R.initial(p,19),R.initial(noProgress,19));
assert.deepEqual(R.describeActor(p,R.initial(p,19),'hero'),R.describeActor(noProgress,R.initial(noProgress,19),'hero'));
assert(!Object.hasOwn(R.initial(p,19),'progression'));
const advanced=JSON.parse(JSON.stringify(prog));advanced.rpg.progression.profiles[0].xp=30;
const advancedStart=R.initial(advanced,19);assert.equal(advancedStart.actors.hero.stats.attack,12);assert.deepEqual(R.knownSkills(advanced,advancedStart,'hero'),['slash','jab','craft']);
const stepProgress=(a)=>{const before=JSON.stringify(ps),out=R.apply(prog,ps,a);assert.equal(JSON.stringify(ps),before);assert.equal(JSON.stringify(prog),progOriginal);assert.deepEqual(R.validateState(prog,out.state).errors,[]);assert.deepEqual(out,R.apply(prog,JSON.parse(before),a));ps=out.state;return out.result;};
const failProgress=(a,pattern)=>{const before=JSON.stringify(ps);assert.throws(()=>R.apply(prog,ps,a),pattern);assert.equal(JSON.stringify(ps),before);};
failProgress({type:'learn_skill',actor:'hero',skill:'study'},/level/);
failProgress({type:'grant_reward',actor:'hero',reward:'late'},/level/);
let gain=stepProgress({type:'grant_reward',actor:'hero',reward:'quest'});
assert.equal(gain.beforeLevel,1);assert.equal(gain.level,2);assert.deepEqual(gain.newSkills,['jab']);assert.equal(ps.actors.hero.stats.attack,8);assert.equal(ps.actors.hero.stats.hp,21);assert.equal(ps.actors.hero.coins,120);assert.equal(ps.actors.hero.items.gem,3);
failProgress({type:'grant_reward',actor:'hero',reward:'quest'},/already claimed/);
failProgress({type:'grant_reward',actor:'hero',reward:'overflow'},/capacity/);
failProgress({type:'grant_reward',actor:'hero',reward:'wallet'},/capacity/);
stepProgress({type:'learn_skill',actor:'hero',skill:'study'});assert.equal(ps.actors.hero.coins,113);assert.equal(ps.actors.hero.items.gem,1);assert(R.knownSkills(prog,ps,'hero').includes('study'));
failProgress({type:'learn_skill',actor:'hero',skill:'study'},/already known/);
stepProgress({type:'equip',actor:'hero',item:'sword'});
failProgress({type:'learn_skill',actor:'hero',skill:'costly'},/unequipped/);
stepProgress({type:'unequip',actor:'hero',slot:'hand'});stepProgress({type:'learn_skill',actor:'hero',skill:'costly'});assert.equal(ps.actors.hero.items.sword,undefined);
gain=stepProgress({type:'grant_reward',actor:'hero',reward:'repeat'});assert.equal(gain.level,3);assert.deepEqual(gain.newSkills,['craft']);assert.equal(ps.actors.hero.stats.attack,12);
gain=stepProgress({type:'grant_reward',actor:'hero',reward:'repeat'});assert.equal(gain.beforeLevel,3);assert.equal(gain.level,3);assert.equal(ps.actors.hero.stats.attack,12);assert.deepEqual(gain.newSkills,[]);
assert.deepEqual(ps.progression.profiles.hero.claimed,['quest']);assert.equal(R.describeProgression(prog,ps,'hero').nextXp,null);
stepProgress({type:'travel',actor:'hero',to:'forest'});stepProgress({type:'combat_start',teams:[['hero'],['enemy']]});
failProgress({type:'grant_reward',actor:'hero',reward:'late'},/during combat/);
let jab=stepProgress({type:'attack',actor:'hero',target:'enemy',skill:'jab'});assert.equal(jab.cooldownReadyRound,3);
stepProgress({type:'attack',actor:'enemy',target:'hero',skill:'jab'});assert.equal(ps.combat.round,2);
assert.equal(ps.progression.cooldowns.hero.jab,3);assert.equal(ps.progression.cooldowns.enemy.jab,3);
failProgress({type:'attack',actor:'hero',target:'enemy',skill:'jab'},/cooldown/);
stepProgress({type:'pass',actor:'hero'});failProgress({type:'attack',actor:'enemy',target:'hero',skill:'jab'},/cooldown/);
stepProgress({type:'pass',actor:'enemy'});assert.equal(ps.combat.round,3);assert.deepEqual(ps.progression.cooldowns,{});
stepProgress({type:'attack',actor:'hero',target:'enemy',skill:'jab'});assert.equal(ps.progression.cooldowns.hero.jab,5);
const tamperedCooldown=JSON.parse(JSON.stringify(ps));tamperedCooldown.progression.cooldowns.hero.jab=1;assert(R.validateState(prog,tamperedCooldown).errors.length);
const tamperedProfile=JSON.parse(JSON.stringify(ps));tamperedProfile.progression.profiles.hero.claimed.push('repeat');assert(R.validateState(prog,tamperedProfile).errors.length);
const missingProgression=JSON.parse(JSON.stringify(ps));delete missingProgression.progression;assert(R.validateState(prog,missingProgression).errors.length);
const summary=R.describeActor(prog,ps,'hero');summary.progression.cooldowns.jab=999;summary.progression.learnedSkills.push('invalid');assert.equal(ps.progression.cooldowns.hero.jab,5);assert(!ps.progression.profiles.hero.learned.includes('invalid'));
stepProgress({type:'pass',actor:'enemy'});stepProgress({type:'attack',actor:'hero',target:'enemy',skill:'slash'}); // may take another hit; finish if needed
while(ps.combat?.winner===null){const id=ps.combat.order[ps.combat.turn];if(id==='hero')stepProgress({type:'attack',actor:'hero',target:'enemy',skill:'slash'});else stepProgress({type:'pass',actor:'enemy'});}
assert.deepEqual(ps.progression.cooldowns,{});
stepProgress({type:'grant_reward',actor:'hero',reward:'late'});assert.equal(ps.combat,null);
for(const mutate of [
 x=>x.classes[0].milestones[0].xp=1,x=>x.classes[0].milestones[1].xp=0,x=>x.classes[0].milestones[2].skills.push('jab'),
 x=>x.classes[0].milestones[0].statGains.missing=1,x=>x.classes[0].milestones[0].statGains.attack=-1,
 x=>x.profiles.push(x.profiles[0]),x=>x.profiles[0].actor='missing',x=>x.profiles[0].xp=-1,
 x=>x.rewards[0].classes=['missing'],x=>x.rewards[0].items.missing=1,x=>x.rewards[0].xp=-1,x=>x.rewards[0].extra='arbitrary',
 x=>x.learnables[0].skill='missing',x=>x.learnables[0].coins=-1,x=>x.cooldowns[0].rounds=0,x=>x.cooldowns[0].rounds=21,x=>x.unknown=true
]){const q=JSON.parse(JSON.stringify(prog));mutate(q.rpg.progression);assert(R.validate(q).errors.length);}
console.log('OK optional class progression: authored rewards/skills, milestone growth and unlocks, role eligibility, one-time claims, cost transactions, bounded combat cooldowns and legacy snapshot parity.');
