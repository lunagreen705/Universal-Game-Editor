(function(root,f){const api=f();if(typeof module==='object')module.exports=api;else root.UGEEvents=api;})(globalThis,function(){
'use strict';
const KINDS=['scene_enter','page_enter','choice'];
const LIMIT=256;
const isRecord=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const hasOnly=(x,keys)=>Object.keys(x).every(k=>keys.includes(k));
function event(id,name,kind,target,once=false){return {id,name,trigger:{kind,target},once,when:[],effects:[]};}
const actionSchemas=new Map([
 ['equip',['actor','item']],['unequip',['actor','slot']],['consume',['actor','item']],
 ['trade',['actor','shop','item','direction','quantity']],['check',['actor','stat','sides','difficulty']],
 ['wait',['minutes']],['travel',['actor','to']],['combat_start',['teams']],
 ['attack',['actor','target','skill']],['pass',['actor']]
]);
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
function actionValid(action,ctx,validId){
 if(!isRecord(action)||!actionSchemas.has(action.type))return false;
 const fields=actionSchemas.get(action.type);
 if(!hasOnly(action,['type',...fields])||!fields.every(k=>Object.hasOwn(action,k)))return false;
 const ref=(kind,id)=>validId(id)&&ctx[kind].has(id);
 const actor=id=>ref('actors',id);
 switch(action.type){
 case 'equip':return actor(action.actor)&&ref('items',action.item)&&ctx.items.get(action.item).kind==='equipment';
 case 'unequip':return actor(action.actor)&&ref('slots',action.slot);
 case 'consume':return actor(action.actor)&&ref('items',action.item)&&ctx.items.get(action.item).kind==='consumable';
 case 'trade':return actor(action.actor)&&ref('shops',action.shop)&&ref('items',action.item)&&['buy','sell'].includes(action.direction)&&integer(action.quantity,1,1000000);
 case 'check':return actor(action.actor)&&ref('stats',action.stat)&&integer(action.sides,2,1000)&&integer(action.difficulty,-1000000,1000000);
 case 'wait':return integer(action.minutes,1,1440);
 case 'travel':return actor(action.actor)&&ref('locations',action.to);
 case 'combat_start':return Array.isArray(action.teams)&&action.teams.length===2&&action.teams.every(t=>Array.isArray(t)&&t.length>=1&&t.length<=8&&t.every(actor))&&new Set(action.teams.flat()).size===action.teams.flat().length;
 case 'attack':return actor(action.actor)&&actor(action.target)&&action.actor!==action.target&&ref('skills',action.skill);
 case 'pass':return actor(action.actor);
 default:return false;
 }
}
function validate(p,{validId,scenes,pages,choices,rules,interactionBindings,progressionActionValid}){
 const errors=[],err=x=>errors.push(x);
 if(!Object.hasOwn(p,'events'))return errors;
 if(!Array.isArray(p.events)||p.events.length>LIMIT)return ['事件清單無效／超限（最多 '+LIMIT+' 個）'];
 const ids=new Set(),targets={scene_enter:scenes,page_enter:pages,choice:choices};
 const rpgIndex=Object.fromEntries(['actors','items','shops','stats','locations','skills'].map(key=>[key,new Map((Array.isArray(p.rpg?.[key])?p.rpg[key]:[]).filter(isRecord).map(x=>[x.id,x]))]));
 rpgIndex.slots=new Set(Array.isArray(p.rpg?.slots)?p.rpg.slots:[]);
 for(const e of p.events){
  if(!isRecord(e)||!validId(e.id)||ids.has(e.id)){err('事件 ID 無效或重複');continue;}
  ids.add(e.id);
  const where='事件 '+e.id;
  if(!hasOnly(e,['id','name','trigger','once','when','effects','rpgActions','interactionWhen','interactionActions'])||typeof e.name!=='string'||!e.name.trim()||typeof e.once!=='boolean')err('事件欄位無效：'+where);
  if(!isRecord(e.trigger)||!hasOnly(e.trigger,['kind','target'])||!KINDS.includes(e.trigger.kind)||!validId(e.trigger.target)||!targets[e.trigger.kind].has(e.trigger.target))err('事件觸發位置不存在或無效：'+where);
  for(const list of [e.when,e.effects]){if(Array.isArray(list)&&list.some(r=>!isRecord(r)||!hasOnly(r,['variable','op','value'])))err('事件規則欄位無效：'+where);}
  rules(e.when,false,where);
  rules(e.effects,true,where);
  if(Object.hasOwn(e,'rpgActions')){
   if(!isRecord(p.rpg))err('事件 RPG 動作需先啟用 RPG：'+where);
   if(!Array.isArray(e.rpgActions)||e.rpgActions.length>64)err('事件 RPG 動作清單無效／超限：'+where);
   else for(let i=0;i<e.rpgActions.length;i++)if(!(['grant_reward','learn_skill'].includes(e.rpgActions[i]?.type)?progressionActionValid?.(e.rpgActions[i]):actionValid(e.rpgActions[i],rpgIndex,validId)))err('事件 RPG 動作資料無效：'+where+' / '+(i+1));
  }
  for(const [field,validator] of [['interactionWhen','conditions'],['interactionActions','actions']]){
   if(!Object.hasOwn(e,field))continue;
   if(!interactionBindings||typeof interactionBindings[validator]!=='function')err('事件敘事互動需先啟用：'+where);
   else for(const detail of interactionBindings[validator](e[field]))err('事件敘事互動 '+field+'：'+where+' / '+detail);
  }
 }
 return errors;
}
const key=(kind,target)=>kind+':'+target;
function index(p){
 const m=new Map();
 for(const e of p.events||[]){const k=key(e.trigger.kind,e.trigger.target);if(!m.has(k))m.set(k,[]);m.get(k).push(e);}
 return m;
}
function fire(eventIndex,kind,target,state,firedEvents,apply,allowed,rpg,applyRpg,interaction,matchesInteraction,applyInteraction){
 const matches=eventIndex.get(key(kind,target));
 if(!matches)return {state,firedEvents,rpg,...(interaction!==undefined?{interaction}:{})};
 const fired=new Set(firedEvents);
 let changed=false;
 for(const e of matches){
  if(e.once&&fired.has(e.id)||!allowed(state,e.when))continue;
  if(Object.hasOwn(e,'interactionWhen')){
   if(interaction===undefined||typeof matchesInteraction!=='function')throw Error('事件敘事互動條件未提供執行核心：'+e.id);
   if(!matchesInteraction(interaction,e.interactionWhen))continue;
  }
  // Effects and all RPG/interaction actions are speculative until this whole trigger
  // succeeds. apply/applyRpg return new state; no caller snapshot is changed.
  state=apply(state,e.effects);
  for(let i=0;i<(e.rpgActions||[]).length;i++){
   try{rpg=applyRpg(rpg,e.rpgActions[i]);}
   catch(cause){
    const error=new Error('事件 '+e.id+' RPG 動作 '+(i+1)+' 失敗：'+(cause?.message||String(cause)));
    error.code='UGE_RPG_EVENT';error.eventId=e.id;error.actionIndex=i;error.trigger={kind,target};error.detail=cause?.message||String(cause);
    throw error;
   }
  }
  if(Object.hasOwn(e,'interactionActions')&&(!Array.isArray(e.interactionActions)||e.interactionActions.length>64))throw Error('事件敘事互動動作清單無效／超限：'+e.id);
  for(let i=0;i<(e.interactionActions||[]).length;i++){
   try{
    if(interaction===undefined||typeof applyInteraction!=='function')throw Error('事件敘事互動未提供執行核心');
    interaction=applyInteraction(interaction,e.interactionActions[i]);
   }catch(cause){
    const error=new Error('事件 '+e.id+' 敘事互動動作 '+(i+1)+' 失敗：'+(cause?.message||String(cause)));
    error.code='UGE_INTERACTION_EVENT';error.eventId=e.id;error.actionIndex=i;error.trigger={kind,target};error.detail=cause?.message||String(cause);
    throw error;
   }
  }
  if(e.once){fired.add(e.id);changed=true;}
 }
 // Canonical ordering means two routes with the same fired-once set can
 // converge in the reachability scan without hiding distinct future states.
 return {state,firedEvents:changed?[...fired].sort():firedEvents,rpg,...(interaction!==undefined?{interaction}:{})};
}
return {KINDS,LIMIT,event,validate,index,fire};
});
