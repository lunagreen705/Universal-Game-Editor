(function(root,f){const api=f(typeof module==='object'?require('./catalog.js'):root.UGECatalog,typeof module==='object'?require('./events.js'):root.UGEEvents,typeof module==='object'?require('./rpg.js'):root.UGERPG,typeof module==='object'?require('./direction.js'):root.UGEDirection);if(typeof module==='object')module.exports=api;else root.UGE=api;})(typeof globalThis!=='undefined'?globalThis:this,function(Catalog,Events,RPG,Direction){
'use strict';const clone=x=>JSON.parse(JSON.stringify(x)),idPattern=/^[a-z][a-z0-9_]{0,63}$/;
const id=prefix=>prefix+'_'+(globalThis.crypto?.randomUUID?.().replace(/-/g,'')||Date.now().toString(36)+Math.random().toString(36).slice(2));
function scene(title='新場次'){return {id:id('scene'),title,pages:[{id:id('page'),speaker:null,text:'',effects:[],cues:[]}],choices:[],next:null};}
function fresh(){const s=scene('開場');s.pages[0].text='開始撰寫你的故事。';return {format:'universal-game-project',schemaVersion:1,id:id('project'),title:'未命名遊戲',entry:s.id,characters:[],variables:[],assets:[],tables:[],events:[],scenes:[s]};}
const validId=x=>typeof x==='string'&&idPattern.test(x)&&!['constructor','prototype','__proto__'].includes(x),lookup=(p,sceneId)=>p.scenes.find(s=>s.id===sceneId),types=['bool','int','enum'];
function validate(p){const errors=[],warnings=[];const err=x=>errors.push(x);if(!p||p.format!=='universal-game-project'||p.schemaVersion!==1||!validId(p.id)||typeof p.title!=='string'||!['characters','variables','assets','tables','scenes'].every(k=>Array.isArray(p[k])))return {errors:['格式不支援'],warnings};
const index=(list,name)=>{const m=new Map();for(const x of list){if(!x||!validId(x.id)||m.has(x.id))err(name+' ID 無效或重複');else m.set(x.id,x);}return m;};
const scenes=index(p.scenes,'場次'),chars=index(p.characters,'角色'),vars=index(p.variables,'變數');index(p.assets,'素材');index(p.tables,'資料表');if(!scenes.has(p.entry))err('入口不存在');
for(const c of chars.values())if(typeof c.name!=='string'||!c.name.trim())err('角色名稱無效：'+c.id);if(p.scenes.length>1000||p.variables.length>64)err('專案超過本版場次或變數上限');for(const v of vars.values()){if(!types.includes(v.type)||!validValue(v,v.initial))err('變數類型／初值無效：'+v.id);}
function rules(list,isEffect,where){if(!Array.isArray(list)||list.length>64){err('規則無效：'+where);return;}for(const r of list){const v=vars.get(r?.variable);if(!v){err('未定義變數：'+where);continue;}if(isEffect){if(r.op==='add'){if(v.type!=='int'||!Number.isInteger(r.value)||Math.abs(r.value)>999)err('增減條件無效：'+where);}else if(r.op!=='set'||!validValue(v,r.value))err('設定值無效：'+where);}else if(!(['eq','ne'].includes(r.op)||v.type==='int'&&['lt','lte','gt','gte'].includes(r.op))||!validValue(v,r.value))err('比較條件無效：'+where);}}
const seenPages=new Set(),seenChoices=new Set();for(const s of scenes.values()){if(typeof s.title!=='string'||!Array.isArray(s.pages)||!s.pages.length||!Array.isArray(s.choices)){err('場次內容無效：'+s.id);continue;}if(s.next!==null&&!scenes.has(s.next))err('後續場次不存在：'+s.id);if(s.next&&s.choices.length)err('場次不可同時有選項和自動接續：'+s.id);for(const pg of s.pages){if(!pg||!validId(pg.id)||seenPages.has(pg.id)||typeof pg.text!=='string'||pg.speaker!==null&&!chars.has(pg.speaker)||!Array.isArray(pg.cues)){err('台詞頁無效：'+s.id);continue;}seenPages.add(pg.id);if(!pg.text.trim())warnings.push('空白台詞：'+pg.id);rules(pg.effects,true,pg.id);}for(const c of s.choices){if(!c||!validId(c.id)||seenChoices.has(c.id)||typeof c.label!=='string'||!c.label.trim()||!scenes.has(c.target)){err('選項無效：'+s.id);continue;}seenChoices.add(c.id);rules(c.when,false,c.id);rules(c.effects,true,c.id);}}
const catalog=Catalog.validate(p);errors.push(...catalog.errors);warnings.push(...catalog.warnings);errors.push(...Events.validate(p,{validId,scenes,pages:seenPages,choices:seenChoices,rules}));const rpg=RPG.validate(p);errors.push(...rpg.errors);warnings.push(...rpg.warnings);const direction=Direction.validate(p);errors.push(...direction.errors);warnings.push(...direction.warnings);return {errors,warnings};}
function validValue(v,x){return v.type==='bool'?typeof x==='boolean':v.type==='int'?Number.isInteger(v.min)&&Number.isInteger(v.max)&&v.min>=-999&&v.max<=999&&v.min<=v.max&&Number.isInteger(x)&&x>=v.min&&x<=v.max:v.type==='enum'?Array.isArray(v.options)&&v.options.length>0&&v.options.length<=40&&v.options.every(o=>typeof o==='string')&&new Set(v.options).size===v.options.length&&v.options.includes(x):false;}
const initial=p=>Object.fromEntries(p.variables.map(v=>[v.id,v.initial]));
function apply(p,state,list){const result={...state};for(const r of list){const v=p.variables.find(v=>v.id===r.variable);result[r.variable]=r.op==='set'?r.value:Math.min(v.max,Math.max(v.min,result[r.variable]+r.value));}return result;}
function allowed(state,when){return when.every(c=>{const a=state[c.variable],b=c.value;return ({eq:()=>a===b,ne:()=>a!==b,lt:()=>a<b,lte:()=>a<=b,gt:()=>a>b,gte:()=>a>=b}[c.op]||(()=>false))();});}
function trigger(p,eventIndex,kind,target,state,firedEvents){return Events.fire(eventIndex,kind,target,state,firedEvents,(s,effects)=>apply(p,s,effects),allowed);}
function enter(p,sceneId,pageIndex,state,firedEvents,eventIndex,newScene=false){
 const s=lookup(p,sceneId),pg=s.pages[pageIndex];
 if(newScene){({state,firedEvents}=trigger(p,eventIndex,'scene_enter',sceneId,state,firedEvents));}
 if(pg){
  state=apply(p,state,pg.effects);
  ({state,firedEvents}=trigger(p,eventIndex,'page_enter',pg.id,state,firedEvents));
 }
 return {scene:sceneId,index:pageIndex,state,firedEvents,ended:false};
}
function start(p){const v=validate(p);if(v.errors.length)throw Error(v.errors.join('；'));return enter(p,p.entry,0,initial(p),[],Events.index(p),true);}
function takeChoice(p,c,state,firedEvents,eventIndex){
 state=apply(p,state,c.effects);
 return trigger(p,eventIndex,'choice',c.id,state,firedEvents);
}
function next(p,pos,choiceId){
 if(pos.ended)return pos;
 const s=lookup(p,pos.scene),events=Events.index(p);
 const fired=pos.firedEvents||[]; // schema-1 legacy preview snapshots
 if(pos.index<s.pages.length)return enter(p,s.id,pos.index+1,pos.state,fired,events);
 if(s.choices.length){
  const c=s.choices.find(x=>x.id===choiceId&&allowed(pos.state,x.when));
  if(!c)throw Error('此選項目前不可用');
  const result=takeChoice(p,c,pos.state,fired,events);
  return enter(p,c.target,0,result.state,result.firedEvents,events,true);
 }
 if(s.next)return enter(p,s.next,0,pos.state,fired,events,true);
 return {...pos,firedEvents:fired,ended:true};
}
function available(p,pos){return lookup(p,pos.scene).choices.filter(c=>allowed(pos.state,c.when));}
function scan(p,cap=10000){
 const v=validate(p);if(v.errors.length)return {...v,visited:0};
 const events=Events.index(p),q=[{scene:p.entry,state:initial(p),firedEvents:[]}],seen=new Set(),reached=new Set(),dead=[],end=new Set();
 const key=item=>JSON.stringify([item.scene,p.variables.map(v=>item.state[v.id]),item.firedEvents]);
 const queued=new Set([key(q[0])]);let truncated=false;
 function enqueue(item){const k=key(item);if(queued.has(k))return;if(queued.size>=cap){truncated=true;return;}queued.add(k);q.push(item);}
 for(let i=0;i<q.length;i++){
  const item=q[i];seen.add(key(item));reached.add(item.scene);const s=lookup(p,item.scene);
  let pos=enter(p,s.id,0,item.state,item.firedEvents,events,true);
  for(let index=1;index<s.pages.length;index++)pos=enter(p,s.id,index,pos.state,pos.firedEvents,events);
  if(s.choices.length){
   const opts=available(p,pos);
   if(!opts.length)dead.push(s.id);
   for(const c of opts)enqueue({scene:c.target,...takeChoice(p,c,pos.state,pos.firedEvents,events)});
  }else if(s.next)enqueue({scene:s.next,state:pos.state,firedEvents:pos.firedEvents});
  else end.add(s.id);
 }
 return {...v,visited:seen.size,truncated,dead:[...new Set(dead)],unreachable:truncated?[]:p.scenes.map(s=>s.id).filter(x=>!reached.has(x)),endings:[...end]};
}

return {fresh,scene,id,clone,validate,validValue,lookup,initial,apply,allowed,start,next,available,scan};});
