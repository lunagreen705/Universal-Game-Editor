(function(root,f){const api=f();if(typeof module==='object')module.exports=api;else root.UGEEvents=api;})(globalThis,function(){
'use strict';
const KINDS=['scene_enter','page_enter','choice'];
const LIMIT=256;
const isRecord=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const hasOnly=(x,keys)=>Object.keys(x).every(k=>keys.includes(k));
function event(id,name,kind,target,once=false){return {id,name,trigger:{kind,target},once,when:[],effects:[]};}
function validate(p,{validId,scenes,pages,choices,rules}){
 const errors=[],err=x=>errors.push(x);
 if(!Object.hasOwn(p,'events'))return errors;
 if(!Array.isArray(p.events)||p.events.length>LIMIT)return ['事件清單無效／超限（最多 '+LIMIT+' 個）'];
 const ids=new Set(),targets={scene_enter:scenes,page_enter:pages,choice:choices};
 for(const e of p.events){
  if(!isRecord(e)||!validId(e.id)||ids.has(e.id)){err('事件 ID 無效或重複');continue;}
  ids.add(e.id);
  const where='事件 '+e.id;
  if(!hasOnly(e,['id','name','trigger','once','when','effects'])||typeof e.name!=='string'||!e.name.trim()||typeof e.once!=='boolean')err('事件欄位無效：'+where);
  if(!isRecord(e.trigger)||!hasOnly(e.trigger,['kind','target'])||!KINDS.includes(e.trigger.kind)||!validId(e.trigger.target)||!targets[e.trigger.kind].has(e.trigger.target))err('事件觸發位置不存在或無效：'+where);
  for(const list of [e.when,e.effects]){if(Array.isArray(list)&&list.some(r=>!isRecord(r)||!hasOnly(r,['variable','op','value'])))err('事件規則欄位無效：'+where);}
  rules(e.when,false,where);
  rules(e.effects,true,where);
 }
 return errors;
}
const key=(kind,target)=>kind+':'+target;
function index(p){
 const m=new Map();
 for(const e of p.events||[]){const k=key(e.trigger.kind,e.trigger.target);if(!m.has(k))m.set(k,[]);m.get(k).push(e);}
 return m;
}
function fire(eventIndex,kind,target,state,firedEvents,apply,allowed){
 const matches=eventIndex.get(key(kind,target));
 if(!matches)return {state,firedEvents};
 const fired=new Set(firedEvents);
 let changed=false;
 for(const e of matches){
  if(e.once&&fired.has(e.id)||!allowed(state,e.when))continue;
  state=apply(state,e.effects);
  if(e.once){fired.add(e.id);changed=true;}
 }
 // Canonical ordering means two routes with the same fired-once set can
 // converge in the reachability scan without hiding distinct future states.
 return {state,firedEvents:changed?[...fired].sort():firedEvents};
}
return {KINDS,LIMIT,event,validate,index,fire};
});
