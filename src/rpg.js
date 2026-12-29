// The named factory is the single source of RPG semantics. Web exports embed its
// exact source; it deliberately does not depend on any outer variable or browser APIs.
(function(root,f){const api=f();api.portableRuntime=f;if(typeof module==='object')module.exports=api;else root.UGERPG=api;})(globalThis,function portableRuntime(){
'use strict';
const MAX=1000000,MAX_CLOCK=5256000,MAX_LIST=512,MAX_LEVELS=128,MAX_COOLDOWN=20;
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const ident=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const own=(x,k)=>rec(x)&&Object.hasOwn(x,k);
const lookup=(x,k)=>own(x,k)?x[k]:undefined;
const clone=x=>JSON.parse(JSON.stringify(x));
const text=x=>typeof x==='string'&&x.trim().length>0&&x.length<=512;
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const empty=()=>({stats:[],slots:[],items:[],actors:[],shops:[],locations:[],routes:[],skills:[],hpStat:null});
// Optional progression is intentionally separate from the original rpg.empty()
 // shape. Old projects and snapshots remain byte-for-byte compatible.
const progressionEmpty=()=>({classes:[],profiles:[],rewards:[],learnables:[],cooldowns:[]});
const hasProgression=r=>r.progression!==undefined&&r.progression!==null;
const exact=(x,keys)=>rec(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
const eligible=(rule,job,level)=>(rule.classes.length===0||rule.classes.includes(job))&&level>=rule.minLevel;
const levelAt=(job,xp)=>job.milestones.filter(m=>m.xp<=xp).length;
function progressionValidate(r,{stats,items,actors,skills},err){
 if(!hasProgression(r))return;
 const p=r.progression,where='progression';
 if(!exact(p,['classes','profiles','rewards','learnables','cooldowns'])){err(where,'invalid or unknown progression fields');return;}
 const indexed=(list,key,fields,label)=>{
  const m=new Map();if(!Array.isArray(list)||list.length>MAX_LIST){err(label,'expected bounded array');return m;}
  for(const x of list){if(!exact(x,fields)||!ident(x[key])||m.has(x[key]))err(label,'invalid or duplicate '+key);else m.set(x[key],x);}return m;
 };
 const classes=indexed(p.classes,'id',['id','name','milestones'],'progression/classes');
 const profiles=indexed(p.profiles,'actor',['actor','class','xp'],'progression/profiles');
 const rewards=indexed(p.rewards,'id',['id','name','classes','minLevel','once','xp','coins','items'],'progression/rewards');
 const learnables=indexed(p.learnables,'skill',['skill','classes','minLevel','coins','items'],'progression/learnables');
 const cooldowns=indexed(p.cooldowns,'skill',['skill','rounds'],'progression/cooldowns');
 function references(list,ref,max,label){if(!Array.isArray(list)||list.length>max||new Set(list).size!==list.length||list.some(x=>!ref.has(x)))err(label,'invalid or duplicate references');}
 function quantities(map,ref,min,label){if(!rec(map)||Object.keys(map).length>MAX_LIST){err(label,'expected bounded quantities');return;}for(const [id,n] of Object.entries(map))if(!ref.has(id)||!integer(n,min,MAX))err(label,'invalid quantity or reference '+id);}
 const requirements=(rule,label)=>{references(rule.classes,classes,MAX_LIST,label+'/classes');if(!integer(rule.minLevel,1,MAX_LEVELS))err(label,'invalid minimum level');};
 for(const [id,c] of classes){
  const label='progression/class/'+id;
  if(!text(c.name)||!Array.isArray(c.milestones)||!c.milestones.length||c.milestones.length>MAX_LEVELS){err(label,'expected 1–128 level milestones and name');continue;}
  let last=-1;const grantedSkills=new Set();
  for(const [i,m] of c.milestones.entries()){
   const at=label+'/level/'+(i+1);
   if(!exact(m,['xp','statGains','skills'])||!integer(m.xp,0,MAX)||m.xp<=last||i===0&&m.xp!==0){err(at,'invalid or non-increasing XP threshold; first must be zero');continue;}
   last=m.xp;quantities(m.statGains,stats,0,at+'/statGains');references(m.skills,skills,MAX_LIST,at+'/skills');
   if(Array.isArray(m.skills)&&m.skills.length<=MAX_LIST)for(const sk of m.skills){if(grantedSkills.has(sk))err(at,'duplicate class milestone skill '+sk);grantedSkills.add(sk);}
  }
 }
 for(const [actor,x] of profiles)if(!actors.has(actor)||!classes.has(x.class)||!integer(x.xp,0,MAX))err('progression/profile/'+actor,'invalid actor, class or starting XP');
 for(const [id,reward] of rewards){const label='progression/reward/'+id;requirements(reward,label);if(!text(reward.name)||typeof reward.once!=='boolean'||!integer(reward.xp,0,MAX)||!integer(reward.coins,0,MAX))err(label,'invalid reward fields');quantities(reward.items,items,1,label+'/items');}
 for(const [skill,learn] of learnables){const label='progression/learnable/'+skill;requirements(learn,label);if(!skills.has(skill)||!integer(learn.coins,0,MAX))err(label,'unknown skill or invalid learning price');quantities(learn.items,items,1,label+'/items');}
 for(const [skill,c] of cooldowns)if(!skills.has(skill)||!integer(c.rounds,1,MAX_COOLDOWN))err('progression/cooldown/'+skill,'unknown skill or invalid cooldown rounds');
}
function classDef(r,job){return r.progression.classes.find(c=>c.id===job);}
function knownSkillsInternal(r,s,id){
 const def=r.actors.find(a=>a.id===id);if(!def)throw Error('unknown actor');
 const known=[...def.skills],profile=lookup(s.progression?.profiles,id);
 if(profile){const job=classDef(r,profile.class);for(const m of job.milestones)if(m.xp<=profile.xp)known.push(...m.skills);known.push(...profile.learned);}
 return [...new Set(known)];
}
function grow(r,state,job,from,to){
 for(const m of job.milestones.slice(from,to))for(const [key,amount] of Object.entries(m.statGains)){const d=r.stats.find(s=>s.id===key);state.stats[key]=clamp(state.stats[key]+amount,d.min,d.max);}
}
function progressionSummary(r,s,id){
 if(!hasProgression(r))return null;
 const profile=lookup(s.progression.profiles,id),job=profile?classDef(r,profile.class):null,level=profile?levelAt(job,profile.xp):null;
 return {class:profile?job.id:null,className:job?.name??null,xp:profile?.xp??null,level,nextXp:job?.milestones[level]?.xp??null,
  knownSkills:knownSkillsInternal(r,s,id),learnedSkills:profile?[...profile.learned]:[],claimedRewards:profile?[...profile.claimed]:[],cooldowns:clone(lookup(s.progression.cooldowns,id)??{})};
}
// Static validator for authored event/adapter binding. Dynamic level, resources,
// once claims and combat state are still checked by the transaction itself.
function progressionActionValid(p,a){
 const r=p?.rpg,g=r?.progression;
 if(!rec(g)||!rec(a)||!['grant_reward','learn_skill'].includes(a.type)||!exact(a,a.type==='grant_reward'?['type','actor','reward']:['type','actor','skill'])||!ident(a.actor))return false;
 const profile=Array.isArray(g.profiles)?g.profiles.find(x=>x?.actor===a.actor):null;
 if(!profile||!Array.isArray(r.actors)||!r.actors.some(x=>x?.id===a.actor)||!Array.isArray(g.classes)||!g.classes.some(x=>x?.id===profile.class))return false;
 const rule=a.type==='grant_reward'&&ident(a.reward)&&Array.isArray(g.rewards)?g.rewards.find(x=>x?.id===a.reward):a.type==='learn_skill'&&ident(a.skill)&&Array.isArray(g.learnables)?g.learnables.find(x=>x?.skill===a.skill):null;
 return !!rule&&Array.isArray(rule.classes)&&(rule.classes.length===0||rule.classes.includes(profile.class))&&(a.type!=='learn_skill'||Array.isArray(r.skills)&&r.skills.some(x=>x?.id===a.skill));
}
const emptyState=(p,seed)=>({format:'uge-rpg-state',schemaVersion:1,projectId:p.id,rng:seed,time:0,actors:{},combat:null});
function validate(p){
 const errors=[],warnings=[],err=(where,why)=>errors.push(where+': '+why);
 if(p?.rpg===undefined||p.rpg===null)return {errors,warnings};
 const r=p.rpg;if(!rec(r))return {errors:['rpg: expected object'],warnings};
 const indexes={};
 function shape(obj,keys,where){
  if(!rec(obj)){err(where,'expected object');return false;}
  for(const k of Object.keys(obj))if(!keys.includes(k))err(where,'unsupported field '+k);
  return true;
 }
 function index(list,name,fields){
  const m=new Map();indexes[name]=m;
  if(!Array.isArray(list)||list.length>MAX_LIST){err(name,'expected bounded array');return m;}
  for(const e of list){
   if(!shape(e,fields,name))continue;
   if(!ident(e.id)||m.has(e.id)){err(name,'invalid or duplicate ID');continue;}m.set(e.id,e);
  }return m;
 }
 function uniqueIds(list,name,max=MAX_LIST){
  const set=new Set();
  if(!Array.isArray(list)||list.length>max){err(name,'expected bounded ID list');return set;}
  for(const x of list){if(!ident(x)||set.has(x))err(name,'invalid or duplicate ID');else set.add(x);}return set;
 }
 shape(r,['stats','slots','items','actors','shops','locations','routes','skills','hpStat','progression'],'rpg');
 const stats=index(r.stats,'stats',['id','name','min','max','initial']);
 const slots=uniqueIds(r.slots,'slots',32);
 const items=index(r.items,'items',['id','name','kind','slot','bonuses','effects']);
 const actors=index(r.actors,'actors',['id','character','stats','items','coins','location','equipment','schedule','skills']);
 const shops=index(r.shops,'shops',['id','actor','offers']);
 const locations=index(r.locations,'locations',['id','name']);
 const routes=index(r.routes,'routes',['id','from','to','minutes']);
 const skills=index(r.skills,'skills',['id','name','attackStat','defenseStat','damageCount','damageSides','damageBonus']);
 const chars=new Set((Array.isArray(p.characters)?p.characters:[]).filter(rec).map(c=>c.id));
 for(const [id,s] of stats){if(!text(s.name)||!integer(s.min,-MAX,MAX)||!integer(s.max,s.min,MAX)||!integer(s.initial,s.min,s.max))err(id,'invalid stat bounds/initial/name');}
 if(r.hpStat!==null&&(!stats.has(r.hpStat)||stats.get(r.hpStat)?.min!==0||stats.get(r.hpStat)?.max<=0))err('hpStat','must refer to a stat with min=0 and max>0');
 function modifiers(map,where,excludeHp=false){
  if(!rec(map)||Object.keys(map).length>64){err(where,'expected bounded modifier object');return;}
  for(const [key,v] of Object.entries(map))if(!stats.has(key)||!integer(v,-MAX,MAX)||excludeHp&&key===r.hpStat)err(where,'invalid modifier '+key);
 }
 for(const [id,i] of items){
  if(!text(i.name)||!['material','equipment','consumable'].includes(i.kind)){err(id,'invalid item kind/name');continue;}
  if(i.kind==='equipment'){
   if(!slots.has(i.slot))err(id,'unknown equipment slot');
   modifiers(i.bonuses,id+'/bonuses',true);
   if(i.effects!==undefined)err(id,'equipment cannot have use effects');
  }else if(i.kind==='consumable'){
   modifiers(i.effects,id+'/effects');
   if(i.slot!==undefined||i.bonuses!==undefined)err(id,'consumable cannot equip');
  }else if(i.slot!==undefined||i.bonuses!==undefined||i.effects!==undefined)err(id,'material cannot equip or use');
 }
 for(const [id,l] of locations)if(!text(l.name))err(id,'invalid location name');
 const paths=new Set();
 for(const [id,l] of routes){
  const k=ident(l.from)&&ident(l.to)?l.from+'|'+l.to:null;
  if(!locations.has(l.from)||!locations.has(l.to)||l.from===l.to||!integer(l.minutes,1,1440)||paths.has(k))err(id,'invalid/duplicate directed route');
  paths.add(k);
 }
 const actorChars=new Set();
 for(const [id,a] of actors){
  if(!chars.has(a.character)||actorChars.has(a.character))err(id,'actor needs unique project character');
  actorChars.add(a.character);
  if(!rec(a.stats)||Object.keys(a.stats).length>64)err(id,'expected stat overrides');
  else for(const [k,v] of Object.entries(a.stats)){const d=stats.get(k);if(!d||!integer(v,d.min,d.max))err(id,'invalid stat '+k);}
  if(!rec(a.items)||Object.keys(a.items).length>MAX_LIST)err(id,'expected inventory object');
  else for(const [k,v] of Object.entries(a.items))if(!items.has(k)||!integer(v,1,MAX))err(id,'invalid inventory '+k);
  if(!integer(a.coins,0,MAX)||!locations.has(a.location))err(id,'invalid coins or location');
  if(!rec(a.equipment)||Object.keys(a.equipment).length>32)err(id,'invalid equipment');
  else for(const [k,v] of Object.entries(a.equipment)){const item=items.get(v);if(!slots.has(k)||item?.kind!=='equipment'||item.slot!==k||!integer(lookup(a.items,v),1,MAX))err(id,'invalid equipped item '+k);}
  for(const sk of uniqueIds(a.skills,id+'/skills',64))if(!skills.has(sk))err(id,'unknown skill '+sk);
  if(!Array.isArray(a.schedule)||a.schedule.length>96)err(id,'expected bounded schedule');
  else {
   let prev=0;
   for(const s of a.schedule){
    if(!shape(s,['start','end','location'],id+'/schedule'))continue;
    if(!integer(s.start,0,1439)||!integer(s.end,s.start+1,1440)||s.start<prev||!locations.has(s.location))err(id,'invalid or overlapping schedule');
    if(integer(s.end,1,1440))prev=s.end;
   }
  }
 }
 const shopActors=new Set();
 for(const [id,shop] of shops){
  if(!actors.has(shop.actor)||shopActors.has(shop.actor))err(id,'shop needs unique actor');
  shopActors.add(shop.actor);
  if(!Array.isArray(shop.offers)||shop.offers.length>MAX_LIST){err(id,'expected offers');continue;}
  const offerIds=new Set();
  for(const o of shop.offers){
   if(!shape(o,['item','buy','sell'],id+'/offer'))continue;
   if(!items.has(o.item)||offerIds.has(o.item)||(o.buy===null&&o.sell===null)||!(o.buy===null||integer(o.buy,0,MAX))||!(o.sell===null||integer(o.sell,0,MAX))||o.buy!==null&&o.sell!==null&&o.sell>o.buy)err(id,'invalid or duplicate offer (buy/sell, no price inversion)');
   offerIds.add(o.item);
  }
 }
 for(const [id,s] of skills){
  if(!text(s.name)||!stats.has(s.attackStat)||!stats.has(s.defenseStat)||!integer(s.damageCount,1,20)||!integer(s.damageSides,2,100)||!integer(s.damageBonus,0,MAX))err(id,'invalid skill fields');
  if(r.hpStat===null)err(id,'combat skill needs hpStat');
 }
 progressionValidate(r,{stats,items,actors,skills},err);
 return {errors,warnings};
}
function ensureProject(p){
 const v=validate(p);if(v.errors.length)throw Error(v.errors.join('; '));
 if(!p?.rpg)throw Error('RPG configuration not enabled');
 if(!ident(p.id))throw Error('RPG project ID invalid');
 return p.rpg;
}
function initial(p,seed=1){
 const r=ensureProject(p);if(!integer(seed,1,0xffffffff))throw Error('invalid nonzero 32-bit seed');
 const state=emptyState(p,seed);
 for(const a of r.actors)state.actors[a.id]={stats:Object.fromEntries(r.stats.map(s=>[s.id,lookup(a.stats,s.id)??s.initial])),items:clone(a.items),coins:a.coins,location:a.location,equipment:clone(a.equipment)};
 if(hasProgression(r)){
  state.progression={profiles:{},cooldowns:{}};
  for(const x of r.progression.profiles){const job=classDef(r,x.class);state.progression.profiles[x.actor]={class:x.class,xp:x.xp,learned:[],claimed:[]};grow(r,state.actors[x.actor],job,0,levelAt(job,x.xp));}
 }
 return state;
}
function validateState(p,s){
 const errors=[],warnings=[],bad=(x)=>errors.push(x);
 const v=validate(p);if(v.errors.length||!p?.rpg)return {errors:[...v.errors,...(!p?.rpg?['RPG disabled']:[])],warnings};
 const r=p.rpg,m=(list)=>new Map(list.map(x=>[x.id,x])),stats=m(r.stats),items=m(r.items),actors=m(r.actors),locations=m(r.locations);
 const known=(obj,keys)=>rec(obj)&&Object.keys(obj).every(k=>keys.includes(k));
 if(!known(s,['format','schemaVersion','projectId','rng','time','actors','combat',...(hasProgression(r)?['progression']:[])])||s.format!=='uge-rpg-state'||s.schemaVersion!==1||s.projectId!==p.id||!integer(s.rng,1,0xffffffff)||!integer(s.time,0,MAX_CLOCK)||!rec(s.actors)){
  return {errors:['invalid RPG state header'],warnings};
 }
 if(Object.keys(s.actors).length!==actors.size)bad('actor state count mismatch');
 for(const [id,a] of Object.entries(s.actors)){
  if(!actors.has(id)||!known(a,['stats','items','coins','location','equipment'])||!rec(a.stats)||!rec(a.items)||!rec(a.equipment)||Object.keys(a.stats).length!==stats.size||!integer(a.coins,0,MAX)||!locations.has(a.location)){
   bad('invalid actor state '+id);continue;
  }
  for(const [key,n] of Object.entries(a.stats)){const d=stats.get(key);if(!d||!integer(n,d.min,d.max))bad('invalid stat state '+id+'/'+key);}
  for(const [key,n] of Object.entries(a.items))if(!items.has(key)||!integer(n,1,MAX))bad('invalid item quantity '+id+'/'+key);
  for(const [slot,item] of Object.entries(a.equipment)){const d=items.get(item);if(!r.slots.includes(slot)||d?.kind!=='equipment'||d.slot!==slot||!integer(lookup(a.items,item),1,MAX))bad('invalid equipment state '+id+'/'+slot);}
 }
 if(hasProgression(r)){
  const g=r.progression,x=s.progression,defs=new Map(g.profiles.map(p=>[p.actor,p]));
  if(!exact(x,['profiles','cooldowns'])||!rec(x.profiles)||!rec(x.cooldowns)||Object.keys(x.profiles).length!==defs.size)bad('invalid progression snapshot; profile set mismatch');
  else for(const [key,v] of Object.entries(x.profiles)){
   const def=defs.get(key),job=def?classDef(r,def.class):null;
   if(!def||!exact(v,['class','xp','learned','claimed'])||v.class!==def.class||!integer(v.xp,def.xp,MAX)||!Array.isArray(v.learned)||v.learned.length>MAX_LIST||new Set(v.learned).size!==v.learned.length||!Array.isArray(v.claimed)||v.claimed.length>MAX_LIST||new Set(v.claimed).size!==v.claimed.length){bad('invalid progression profile '+key);continue;}
   const level=levelAt(job,v.xp);
   for(const skill of v.learned){const rule=g.learnables.find(q=>q.skill===skill);if(!rule||!eligible(rule,v.class,level))bad('invalid learned skill '+key+'/'+skill);}
   for(const id of v.claimed){const reward=g.rewards.find(q=>q.id===id);if(!reward?.once||!eligible(reward,v.class,level))bad('invalid claimed reward '+key+'/'+id);}
  }
 }
 if(s.combat!==null){
  const c=s.combat;
  if(!known(c,['teams','order','turn','round','winner'])||!Array.isArray(c.teams)||c.teams.length!==2||!c.teams.every(t=>Array.isArray(t)&&t.length>=1&&t.length<=8)||!Array.isArray(c.order)||!integer(c.turn,0,c.order.length-1)||!integer(c.round,1,MAX)||!(c.winner===null||[0,1].includes(c.winner))||!r.hpStat){
   bad('invalid combat state');return {errors,warnings};
  }
  const order=c.teams.flat();
  if(order.length!==new Set(order).size||order.some(x=>!actors.has(x)||!lookup(s.actors,x))||JSON.stringify(c.order)!==JSON.stringify(order))bad('invalid combat participants/order');
  else{
   const alive=x=>lookup(lookup(s.actors,x)?.stats,r.hpStat)>0;
   const live=c.teams.map(t=>t.some(alive));
   if(c.winner===null&&(!live.every(Boolean)||!alive(c.order[c.turn]))||c.winner!==null&&(!live[c.winner]||live[1-c.winner]))bad('invalid combat winner/turn');
   if(new Set(order.map(id=>locationInternal(r,s,id))).size!==1)bad('combat participants are in different locations');
  }
 }
 if(hasProgression(r)&&!errors.length){
  const cooldowns=s.progression.cooldowns,active=s.combat!==null&&s.combat.winner===null;
  if(!active&&Object.keys(cooldowns).length)bad('cooldowns require active combat');
  else if(active)for(const [actor,map] of Object.entries(cooldowns)){
   if(!s.combat.order.includes(actor)||!rec(map)||!Object.keys(map).length||Object.keys(map).length>MAX_LIST){bad('invalid cooldown actor '+actor);continue;}
   const knownSkills=knownSkillsInternal(r,s,actor);
   for(const [skill,ready] of Object.entries(map)){const rule=r.progression.cooldowns.find(q=>q.skill===skill);if(!rule||!knownSkills.includes(skill)||!integer(ready,s.combat.round+1,s.combat.round+rule.rounds+1))bad('invalid cooldown state '+actor+'/'+skill);}
  }
 }
 return {errors,warnings};
}
function requireState(p,s){const r=ensureProject(p),v=validateState(p,s);if(v.errors.length)throw Error(v.errors.join('; '));return r;}
function locationInternal(r,s,id){
 const a=r.actors.find(a=>a.id===id);
 if(!a||!lookup(s.actors,id))return undefined;
 const minute=s.time%1440,where=a.schedule.find(x=>x.start<=minute&&minute<x.end);
 return where?where.location:s.actors[id].location;
}
function location(p,s,id){const r=requireState(p,s),v=locationInternal(r,s,id);if(v===undefined)throw Error('unknown actor');return v;}
function statInternal(r,s,id,key){
 const d=r.stats.find(x=>x.id===key),a=lookup(s.actors,id);if(!d||!a)throw Error('unknown actor/stat');
 let n=a.stats[key];
 for(const item of Object.values(a.equipment)){const def=r.items.find(x=>x.id===item);n+=lookup(def.bonuses,key)??0;}
 return clamp(n,d.min,d.max);
}
function effectiveStat(p,s,id,key){return statInternal(requireState(p,s),s,id,key);}
function knownSkills(p,s,id){return knownSkillsInternal(requireState(p,s),s,id);}
function describeProgression(p,s,id){const r=requireState(p,s);if(!lookup(s.actors,id))throw Error('unknown actor');return progressionSummary(r,s,id);}
// Build a plain snapshot of one actor with a single validation pass, preserving
// exact runtime location and effective-stat semantics for UI status panels.
function describeActor(p,s,id){
 const r=requireState(p,s),a=lookup(s.actors,id),def=r.actors.find(x=>x.id===id);
 if(!a||!def)throw Error('unknown actor');
 return {actor:id,character:def.character,location:locationInternal(r,s,id),
  stats:Object.fromEntries(r.stats.map(d=>[d.id,statInternal(r,s,id,d.id)])),baseStats:clone(a.stats),
  items:clone(a.items),equipment:clone(a.equipment),coins:a.coins,...(hasProgression(r)?{progression:progressionSummary(r,s,id)}:{})};
}
function draw(s,sides){
 // xorshift32 over nonzero 1..2^32-1, use rejection sampling over that population
 let n,limit=Math.floor(0xffffffff/sides)*sides;
 do{n=s.rng;n^=n<<13;n^=n>>>17;n^=n<<5;s.rng=n>>>0;n=s.rng-1;}while(n>=limit);
 return n%sides+1;
}
function apply(p,state,a){
 const r=requireState(p,state);
 if(!rec(a)||typeof a.type!=='string')throw Error('invalid action');
 const schemas={equip:['actor','item'],unequip:['actor','slot'],consume:['actor','item'],trade:['actor','shop','item','direction','quantity'],check:['actor','stat','sides','difficulty'],wait:['minutes'],travel:['actor','to'],combat_start:['teams'],attack:['actor','target','skill'],pass:['actor'],grant_reward:['actor','reward'],learn_skill:['actor','skill']};
 const allowed=lookup(schemas,a.type);
 if(!allowed||Object.keys(a).length!==allowed.length+1||Object.keys(a).some(k=>k!=='type'&&!allowed.includes(k))||allowed.some(k=>!own(a,k)))throw Error('unsupported or malformed RPG action');
 if(['grant_reward','learn_skill'].includes(a.type)&&!progressionActionValid(p,a))throw Error('invalid or unauthorized progression action');
 const s=clone(state),combat=s.combat,active=combat!==null&&combat.winner===null;
 if(combat!==null&&!active)s.combat=null; // a completed battle is retained until the next successful transaction
 const result={type:a.type};
 const actor=(id)=>{const x=lookup(s.actors,id);if(!x)throw Error('unknown actor '+id);return x;};
 const item=(id)=>{const x=r.items.find(i=>i.id===id);if(!x)throw Error('unknown item '+id);return x;};
 const remove=(x,id,n)=>{const have=lookup(x.items,id)??0,reserved=Object.values(x.equipment).filter(k=>k===id).length;if(!integer(n,1,MAX)||have-reserved<n)throw Error('insufficient unequipped items');if(have===n)delete x.items[id];else x.items[id]=have-n;};
 const add=(x,id,n)=>{const total=(lookup(x.items,id)??0)+n;if(!integer(total,1,MAX))throw Error('inventory limit');x.items[id]=total;};
 const advance=(n)=>{if(!integer(n,1,1440)||s.time+n>MAX_CLOCK)throw Error('invalid time advance');s.time+=n;};
 const noCombat=()=>{if(active)throw Error('not allowed during combat');};
 const current=(id)=>{if(!active||combat.order[combat.turn]!==id||actor(id).stats[r.hpStat]<=0)throw Error('not active combatant');};
 function clearExpiredCooldowns(){
  if(!hasProgression(r))return;
  for(const [actor,map] of Object.entries(s.progression.cooldowns)){
   for(const [skill,ready] of Object.entries(map))if(ready<=combat.round)delete map[skill];
   if(!Object.keys(map).length)delete s.progression.cooldowns[actor];
  }
 }
 function nextTurn(){
  const live=combat.teams.map(t=>t.some(id=>actor(id).stats[r.hpStat]>0));
  if(!live.every(Boolean)){combat.winner=live[0]?0:1;if(hasProgression(r))s.progression.cooldowns={};return;}
  for(let i=0;i<combat.order.length;i++){combat.turn=(combat.turn+1)%combat.order.length;if(combat.turn===0){if(combat.round===MAX)throw Error('combat round limit');combat.round++;clearExpiredCooldowns();}if(actor(combat.order[combat.turn]).stats[r.hpStat]>0)return;}
  throw Error('no active combatant');
 }
 switch(a.type){
 case 'equip':{
  noCombat();const x=actor(a.actor),i=item(a.item);
  if(i.kind!=='equipment'||!integer(lookup(x.items,i.id),1,MAX))throw Error('equipment unavailable');
  x.equipment[i.slot]=i.id;result.slot=i.slot;break;
 }
 case 'unequip':{
  noCombat();const x=actor(a.actor);if(!r.slots.includes(a.slot)||!own(x.equipment,a.slot))throw Error('empty or invalid slot');
  result.item=x.equipment[a.slot];delete x.equipment[a.slot];break;
 }
 case 'consume':{
  noCombat();const x=actor(a.actor),i=item(a.item);if(i.kind!=='consumable')throw Error('item is not consumable');remove(x,i.id,1);
  const changed={};
  for(const [k,n] of Object.entries(i.effects)){const d=r.stats.find(x=>x.id===k);x.stats[k]=clamp(x.stats[k]+n,d.min,d.max);changed[k]=x.stats[k];}
  result.stats=changed;break;
 }
 case 'trade':{
  noCombat();const buyer=actor(a.actor),shop=r.shops.find(x=>x.id===a.shop),offer=shop?.offers.find(o=>o.item===a.item);
  if(!shop||!offer||shop.actor===a.actor||!['buy','sell'].includes(a.direction)||!integer(a.quantity,1,MAX))throw Error('invalid trade');
  if(locationInternal(r,s,a.actor)!==locationInternal(r,s,shop.actor))throw Error('shop is at different location');
  const shopkeeper=actor(shop.actor),price=offer[a.direction];
  if(price===null||!integer(price*a.quantity,0,MAX))throw Error('offer unavailable or total price exceeds limit');
  const total=price*a.quantity,from=a.direction==='buy'?shopkeeper:buyer,to=a.direction==='buy'?buyer:shopkeeper;
  if(to.coins<total||from.coins+total>MAX)throw Error('insufficient coins or wallet capacity');
  remove(from,a.item,a.quantity);add(to,a.item,a.quantity);from.coins+=total;to.coins-=total;
  result.total=total;break;
 }
 case 'check':{
  noCombat();if(!integer(a.sides,2,1000)||!integer(a.difficulty,-MAX,MAX))throw Error('invalid check dice/difficulty');
  const mod=statInternal(r,s,a.actor,a.stat),roll=draw(s,a.sides);Object.assign(result,{roll,total:mod+roll,success:mod+roll>=a.difficulty});break;
 }
 case 'wait':noCombat();advance(a.minutes);result.time=s.time;break;
 case 'travel':{
  noCombat();const x=actor(a.actor),def=r.actors.find(x=>x.id===a.actor);
  if(def.schedule.length)throw Error('scheduled NPC cannot travel manually');
  const route=r.routes.find(q=>q.from===x.location&&q.to===a.to);if(!route)throw Error('route unavailable');
  advance(route.minutes);x.location=a.to;result.location=a.to;result.time=s.time;break;
 }
 case 'grant_reward':{
  noCombat();const x=actor(a.actor),profile=s.progression.profiles[a.actor],job=classDef(r,profile.class),reward=r.progression.rewards.find(x=>x.id===a.reward),beforeLevel=levelAt(job,profile.xp);
  if(!eligible(reward,profile.class,beforeLevel))throw Error('reward level or class requirement not met');
  if(reward.once&&profile.claimed.includes(reward.id))throw Error('one-time reward already claimed');
  if(profile.xp+reward.xp>MAX||x.coins+reward.coins>MAX)throw Error('reward XP or wallet capacity exceeded');
  const previous=knownSkillsInternal(r,s,a.actor);
  for(const [id,n] of Object.entries(reward.items))add(x,id,n);
  x.coins+=reward.coins;profile.xp+=reward.xp;const level=levelAt(job,profile.xp);grow(r,x,job,beforeLevel,level);
  if(reward.once)profile.claimed.push(reward.id);
  Object.assign(result,{reward:reward.id,xp:profile.xp,beforeLevel,level,coins:reward.coins,items:clone(reward.items),newSkills:knownSkillsInternal(r,s,a.actor).filter(sk=>!previous.includes(sk))});break;
 }
 case 'learn_skill':{
  noCombat();const x=actor(a.actor),profile=s.progression.profiles[a.actor],job=classDef(r,profile.class),rule=r.progression.learnables.find(x=>x.skill===a.skill),level=levelAt(job,profile.xp);
  if(!eligible(rule,profile.class,level))throw Error('skill level or class requirement not met');
  if(knownSkillsInternal(r,s,a.actor).includes(a.skill))throw Error('skill already known');
  if(x.coins<rule.coins)throw Error('insufficient coins for skill');
  for(const [id,n] of Object.entries(rule.items))remove(x,id,n);
  x.coins-=rule.coins;profile.learned.push(a.skill);Object.assign(result,{skill:a.skill,coins:rule.coins,items:clone(rule.items),level});break;
 }
 case 'combat_start':{
  noCombat();if(!r.hpStat||!Array.isArray(a.teams)||a.teams.length!==2||!a.teams.every(t=>Array.isArray(t)&&t.length>=1&&t.length<=8))throw Error('invalid combat teams');
  const all=a.teams.flat();if(new Set(all).size!==all.length||all.some(id=>!ident(id)||actor(id).stats[r.hpStat]<=0))throw Error('duplicate or defeated participant');
  if(new Set(all.map(id=>locationInternal(r,s,id))).size!==1)throw Error('participants must share location');
  s.combat={teams:clone(a.teams),order:all,turn:0,round:1,winner:null};if(hasProgression(r))s.progression.cooldowns={};result.actor=all[0];break;
 }
 case 'attack':{
  current(a.actor);const target=actor(a.target),team=combat.teams.findIndex(t=>t.includes(a.actor)),skill=r.skills.find(q=>q.id===a.skill);
  if(!combat.teams[1-team].includes(a.target)||target.stats[r.hpStat]<=0||!skill||!knownSkillsInternal(r,s,a.actor).includes(skill.id))throw Error('invalid attack target or skill');
  const cooldown=hasProgression(r)?r.progression.cooldowns.find(x=>x.skill===a.skill):null,ready=lookup(lookup(s.progression?.cooldowns,a.actor),a.skill);
  if(ready!==undefined&&combat.round<ready)throw Error('skill cooldown active until round '+ready);
  const roll=draw(s,20),total=roll+statInternal(r,s,a.actor,skill.attackStat),defense=statInternal(r,s,a.target,skill.defenseStat),hit=total>=defense;
  let damage=0;if(hit){damage=skill.damageBonus;for(let i=0;i<skill.damageCount;i++)damage+=draw(s,skill.damageSides);target.stats[r.hpStat]=Math.max(0,target.stats[r.hpStat]-damage);}
  Object.assign(result,{roll,total,defense,hit,damage,remainingHp:target.stats[r.hpStat]});
  if(cooldown){const next=combat.round+cooldown.rounds+1;if(!lookup(s.progression.cooldowns,a.actor))s.progression.cooldowns[a.actor]={};s.progression.cooldowns[a.actor][a.skill]=next;result.cooldownReadyRound=next;}
  nextTurn();result.winner=combat.winner;result.nextActor=combat.winner===null?combat.order[combat.turn]:null;break;
 }
 case 'pass':current(a.actor);nextTurn();result.nextActor=combat.winner===null?combat.order[combat.turn]:null;break;
 }
 const v=validateState(p,s);if(v.errors.length)throw Error(v.errors.join('; '));return {state:s,result};
}
return {empty,progressionEmpty,progressionActionValid,validate,initial,validateState,apply,effectiveStat,knownSkills,location,describeActor,describeProgression,MAX_CLOCK};
});
