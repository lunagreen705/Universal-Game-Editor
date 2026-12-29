(function(root,f){const api=f(typeof module==='object'?require('./catalog.js'):root.UGECatalog,typeof module==='object'?require('./events.js'):root.UGEEvents,typeof module==='object'?require('./rpg.js'):root.UGERPG,typeof module==='object'?require('./direction.js'):root.UGEDirection,typeof module==='object'?require('./interaction.js'):root.UGEInteraction);if(typeof module==='object')module.exports=api;else root.UGE=api;})(typeof globalThis!=='undefined'?globalThis:this,function(Catalog,Events,RPG,Direction,Interaction){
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
const interactionBindings=Interaction?.bindingValidator(p);
const misplaced=x=>x&&['interactionWhen','interactionActions'].some(k=>Object.hasOwn(x,k));
if(misplaced(p))err('專案層不支援敘事互動條件／動作，請使用事件或選項');
const seenPages=new Set(),seenChoices=new Set();for(const s of scenes.values()){if(misplaced(s))err('場次層不支援敘事互動條件／動作：'+s.id);if(typeof s.title!=='string'||!Array.isArray(s.pages)||!s.pages.length||!Array.isArray(s.choices)){err('場次內容無效：'+s.id);continue;}if(s.next!==null&&!scenes.has(s.next))err('後續場次不存在：'+s.id);if(s.next&&s.choices.length)err('場次不可同時有選項和自動接續：'+s.id);for(const pg of s.pages){if(misplaced(pg))err('台詞頁層不支援敘事互動條件／動作：'+pg.id);if(!pg||!validId(pg.id)||seenPages.has(pg.id)||typeof pg.text!=='string'||pg.speaker!==null&&!chars.has(pg.speaker)||!Array.isArray(pg.cues)){err('台詞頁無效：'+s.id);continue;}seenPages.add(pg.id);if(!pg.text.trim())warnings.push('空白台詞：'+pg.id);rules(pg.effects,true,pg.id);}for(const c of s.choices){if(!c||!validId(c.id)||seenChoices.has(c.id)||typeof c.label!=='string'||!c.label.trim()||!scenes.has(c.target)){err('選項無效：'+s.id);continue;}seenChoices.add(c.id);rules(c.when,false,c.id);rules(c.effects,true,c.id);
 if(Object.hasOwn(c,'interactionActions'))err('選項敘事互動動作需配置 choice 觸發事件：'+c.id);
 if(Object.hasOwn(c,'interactionWhen'))for(const detail of interactionBindings?.conditions(c.interactionWhen)||['敘事互動核心未載入'])err('選項敘事互動條件：'+c.id+' / '+detail);
}}
const catalog=Catalog.validate(p);errors.push(...catalog.errors);warnings.push(...catalog.warnings);errors.push(...Events.validate(p,{validId,scenes,pages:seenPages,choices:seenChoices,rules,interactionBindings,progressionActionValid:a=>RPG.progressionActionValid(p,a)}));const rpg=RPG.validate(p);errors.push(...rpg.errors);warnings.push(...rpg.warnings);if(Object.hasOwn(p,'rpgSeed')&&(!p.rpg||!Number.isSafeInteger(p.rpgSeed)||p.rpgSeed<1||p.rpgSeed>0xffffffff))err('RPG 種子無效或 RPG 尚未啟用');const direction=Direction.validate(p);errors.push(...direction.errors);warnings.push(...direction.warnings);
if(Interaction){const interaction=Interaction.validate(p);errors.push(...interaction.errors);warnings.push(...interaction.warnings);}else if(p.interaction!=null)err('敘事互動核心未載入');
return {errors,warnings};}
function validValue(v,x){return v.type==='bool'?typeof x==='boolean':v.type==='int'?Number.isInteger(v.min)&&Number.isInteger(v.max)&&v.min>=-999&&v.max<=999&&v.min<=v.max&&Number.isInteger(x)&&x>=v.min&&x<=v.max:v.type==='enum'?Array.isArray(v.options)&&v.options.length>0&&v.options.length<=40&&v.options.every(o=>typeof o==='string')&&new Set(v.options).size===v.options.length&&v.options.includes(x):false;}
const initial=p=>Object.fromEntries(p.variables.map(v=>[v.id,v.initial]));
function apply(p,state,list,varMap){if(varMap&&!list.length)return state;const result={...state};for(const r of list){const v=varMap?varMap.get(r.variable):p.variables.find(v=>v.id===r.variable);result[r.variable]=r.op==='set'?r.value:Math.min(v.max,Math.max(v.min,result[r.variable]+r.value));}return result;}
function allowed(state,when){return when.every(c=>{const a=state[c.variable],b=c.value;return ({eq:()=>a===b,ne:()=>a!==b,lt:()=>a<b,lte:()=>a<=b,gt:()=>a>b,gte:()=>a>=b}[c.op]||(()=>false))();});}
const rpgInitial=p=>p.rpg?RPG.initial(p,p.rpgSeed??1):undefined;
function checkedRpg(p,pos){
 if(!p.rpg){
  if(pos.rpg!==undefined&&pos.rpg!==null)throw Error('試讀快照的 RPG 設定已變更，請重新開始');
  return undefined;
 }
 if(pos.rpg===undefined||pos.rpg===null)throw Error('此舊試讀快照未記錄 RPG 狀態，請重新開始');
 const v=RPG.validateState(p,pos.rpg);if(v.errors.length)throw Error('RPG 試讀快照無效：'+v.errors.join('；'));
 return pos.rpg;
}
const interactionInitial=p=>p.interaction!=null?Interaction.initial(p):undefined;
function checkedInteraction(p,pos){
 if(p.interaction==null){
  if(Object.hasOwn(pos,'interaction'))throw Error('試讀快照的敘事互動設定已變更，請重新開始');
  return undefined;
 }
 if(!Interaction)throw Error('敘事互動核心未載入');
 if(pos.interaction===undefined||pos.interaction===null)throw Error('此舊試讀快照未記錄敘事互動狀態，請重新開始');
 const v=Interaction.validateState(p,pos.interaction);if(v.errors.length)throw Error('敘事互動試讀快照無效：'+v.errors.join('；'));
 return pos.interaction;
}
function choiceAllowed(p,c,state,interaction){
 return allowed(state,c.when)&&(!Object.hasOwn(c,'interactionWhen')||Interaction.matches(p,interaction,c.interactionWhen));
}
function trigger(p,eventIndex,kind,target,state,firedEvents,rpg,indexed,interaction){
 return Events.fire(eventIndex,kind,target,state,firedEvents,(s,effects)=>apply(p,s,effects,indexed?.variables),allowed,rpg,(s,action)=>RPG.apply(p,s,action).state,interaction,(s,conditions)=>Interaction.matches(p,s,conditions),(s,action)=>Interaction.apply(p,s,action).state);
}
function enter(p,sceneId,pageIndex,state,firedEvents,eventIndex,newScene=false,rpg=undefined,indexed,interaction=undefined){
 const s=indexed?indexed.scenes.get(sceneId):lookup(p,sceneId),pg=s.pages[pageIndex];
 if(newScene){({state,firedEvents,rpg,interaction}=trigger(p,eventIndex,'scene_enter',sceneId,state,firedEvents,rpg,indexed,interaction));}
 if(pg){
  state=apply(p,state,pg.effects,indexed?.variables);
  ({state,firedEvents,rpg,interaction}=trigger(p,eventIndex,'page_enter',pg.id,state,firedEvents,rpg,indexed,interaction));
 }
 return {scene:sceneId,index:pageIndex,state,firedEvents,ended:false,...(rpg!==undefined?{rpg}:{}),...(interaction!==undefined?{interaction}:{})};
}
function start(p){const v=validate(p);if(v.errors.length)throw Error(v.errors.join('；'));return enter(p,p.entry,0,initial(p),[],Events.index(p),true,rpgInitial(p),undefined,interactionInitial(p));}
function takeChoice(p,c,state,firedEvents,eventIndex,rpg,indexed,interaction){
 state=apply(p,state,c.effects,indexed?.variables);
 return trigger(p,eventIndex,'choice',c.id,state,firedEvents,rpg,indexed,interaction);
}
function next(p,pos,choiceId){
 const interaction=checkedInteraction(p,pos);if(pos.ended)return pos;
 const s=lookup(p,pos.scene),events=Events.index(p),rpg=checkedRpg(p,pos);
 const fired=pos.firedEvents||[]; // legacy no-RPG preview snapshots
 if(pos.index<s.pages.length)return enter(p,s.id,pos.index+1,pos.state,fired,events,false,rpg,undefined,interaction);
 if(s.choices.length){
  const c=s.choices.find(x=>x.id===choiceId&&choiceAllowed(p,x,pos.state,interaction));
  if(!c)throw Error('此選項目前不可用');
  const result=takeChoice(p,c,pos.state,fired,events,rpg,undefined,interaction);
  return enter(p,c.target,0,result.state,result.firedEvents,events,true,result.rpg,undefined,result.interaction);
 }
 if(s.next)return enter(p,s.next,0,pos.state,fired,events,true,rpg,undefined,interaction);
 return {...pos,firedEvents:fired,ended:true};
}
function available(p,pos){const interaction=checkedInteraction(p,pos);return lookup(p,pos.scene).choices.filter(c=>choiceAllowed(p,c,pos.state,interaction));}
// Only author-declared text variants resolve. Original page data remains intact.
function dialogue(p,pos){
 const interaction=checkedInteraction(p,pos);if(pos.ended)return null;
 const scene=lookup(p,pos.scene);if(!scene||!Number.isInteger(pos.index)||pos.index<0||pos.index>scene.pages.length)throw Error('敘事對話位置無效');const pg=scene.pages[pos.index];if(!pg)return null;
 return interaction!==undefined?Interaction.resolveDialogue(p,interaction,pg.id):{page:pg.id,speaker:pg.speaker,text:pg.text,tone:null,variant:null};
}
// Inventory/equipment object insertion order is irrelevant. Canonicalize the
// key so equal RPG states reached through different event sequences converge.
function canonical(x){
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(x!==null&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 return JSON.stringify(x);
}
function scan(p,cap=10000){
 const v=validate(p);if(v.errors.length)return {...v,visited:0};
 const events=Events.index(p),indexed={scenes:new Map(p.scenes.map(s=>[s.id,s])),variables:new Map(p.variables.map(v=>[v.id,v])),pages:new Map(p.scenes.map(s=>[s.id,s.pages.map((pg,i)=>({pg,i})).filter(({pg,i})=>i>0&&(pg.effects.length||events.has('page_enter:'+pg.id))).map(({i})=>i)]))},q=[{scene:p.entry,state:initial(p),firedEvents:[],rpg:rpgInitial(p),interaction:interactionInitial(p)}],seen=new Set(),reached=new Set(),dead=[],end=new Set(),failures=[];
 const key=item=>JSON.stringify([item.scene,p.variables.map(v=>item.state[v.id]),item.firedEvents,item.rpg===undefined?null:canonical(item.rpg),item.interaction===undefined?null:canonical(item.interaction)]);
 const queued=new Set([key(q[0])]);let truncated=false;
 function enqueue(item){const k=key(item);if(queued.has(k))return;if(queued.size>=cap){truncated=true;return;}queued.add(k);q.push(item);}
 function recordFailure(error,scene){
  if(!['UGE_RPG_EVENT','UGE_INTERACTION_EVENT'].includes(error.code))throw error;
  failures.push({scene,eventId:error.eventId,actionIndex:error.actionIndex,trigger:error.trigger,detail:error.detail,...(error.code==='UGE_INTERACTION_EVENT'?{module:'interaction'}:{})});
 }
 for(let i=0;i<q.length;i++){
  const item=q[i];seen.add(key(item));reached.add(item.scene);const s=indexed.scenes.get(item.scene);
  let pos;
  try{
   pos=enter(p,s.id,0,item.state,item.firedEvents,events,true,item.rpg,indexed,item.interaction);
   for(const index of indexed.pages.get(s.id))pos=enter(p,s.id,index,pos.state,pos.firedEvents,events,false,pos.rpg,indexed,pos.interaction);
  }catch(error){recordFailure(error,s.id);continue;}
  if(s.choices.length){
   const opts=s.choices.filter(c=>choiceAllowed(p,c,pos.state,pos.interaction));
   if(!opts.length)dead.push(s.id);
   for(const c of opts){
    try{enqueue({scene:c.target,...takeChoice(p,c,pos.state,pos.firedEvents,events,pos.rpg,indexed,pos.interaction)});}
    catch(error){recordFailure(error,s.id);}
   }
  }else if(s.next)enqueue({scene:s.next,state:pos.state,firedEvents:pos.firedEvents,rpg:pos.rpg,interaction:pos.interaction});
  else end.add(s.id);
 }
 const incomplete=truncated||failures.length>0;
 const errors=[...v.errors,...new Set(failures.map(f=>'路線事件 '+f.eventId+'（'+f.scene+'）'+(f.module==='interaction'?'敘事互動':'RPG')+' 動作 '+(f.actionIndex+1)+' 失敗：'+f.detail))];
 return {...v,errors,visited:seen.size,truncated,incomplete,eventFailures:failures,dead:[...new Set(dead)],unreachable:incomplete?[]:p.scenes.map(s=>s.id).filter(x=>!reached.has(x)),endings:[...end]};
}

return {fresh,scene,id,clone,validate,validValue,lookup,initial,apply,allowed,start,next,available,dialogue,scan};});
