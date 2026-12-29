// Author-declared, read-only narrative continuity. Explore the actual C.start/C.next boundary.
(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./review.js'):root.UGEReview,typeof module==='object'?require('./rpg.js'):root.UGERPG,typeof module==='object'?require('./interaction.js'):root.UGEInteraction);if(typeof module==='object')module.exports=api;else root.UGEContinuity=api;})(globalThis,function(C,R,RPG,I){
'use strict';
const phases=['pre_scene','post_scene','pre_page','post_page','pre_choice','post_choice','pre_end','post_end'];
const MAX_RULES=128,MAX_CONDITIONS=64,MAX_REPORT_WITNESSES=128;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),own=(x,k)=>record(x)&&Object.hasOwn(x,k);
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const title=x=>typeof x==='string'&&x.trim()&&x.length<=120&&!/[\x00-\x1f]/.test(x);
const copy=x=>JSON.parse(R.canonical(x)),conditions=()=>({narrative:[],interaction:[]});
const empty=()=>({rules:[],fixedEnding:null});
const pageText=x=>({id:x.id,speaker:x.speaker,text:x.text});
function anchor(project,phase,location){
 if(!phases.includes(phase)||!record(location))throw Error('敘事檢核階段或位置無效');
 const kind=phase.split('_')[1],keys=kind==='page'?['scene','page']:kind==='choice'?['scene','choice']:['scene'];
 if(!exact(location,keys))throw Error('敘事檢核位置欄位不符階段');
 if(kind==='end'&&location.scene==='*')return {scene:'*',fingerprint:R.fingerprint({phase,scene:'*'})};
 const s=C.lookup(project,location.scene);if(!id(location.scene)||!s)throw Error('敘事檢核場次不存在');
 if(!Array.isArray(s.pages)||!s.pages.length||!Array.isArray(s.choices))throw Error('敘事檢核場次結構無效');
 let details;
 if(kind==='page'){
  const pg=s.pages.find(x=>x.id===location.page);if(!id(location.page)||!pg)throw Error('敘事檢核頁面不存在或移往其他場次');
  // Bind authored dialogue, not condition/effect arrays: the author can repair
  // rules while keeping the text anchor. Variant IDs/text/tone are display text too.
  const variants=project.interaction?.dialogue?.find(d=>d.page===pg.id)?.variants;
  details={page:pageText(pg),variants:variants?.map(v=>({id:v.id,text:v.text,tone:v.tone}))??[]};
 }else if(kind==='choice'){
  const c=s.choices.find(x=>x.id===location.choice);if(!id(location.choice)||!c)throw Error('敘事檢核選項不存在或移往其他場次');
  details={choice:{id:c.id,label:c.label,target:c.target}};
 }else if(kind==='scene')details={title:s.title,first:pageText(s.pages[0])};
 else{
  if(s.next!==null||s.choices.length)throw Error('固定／特定終點錨點仍有後續場次或選項');
  details={title:s.title,last:pageText(s.pages[s.pages.length-1])};
 }
 return {...location,fingerprint:R.fingerprint({phase,scene:s.id,...details})};
}
function rule(project,ruleId,ruleTitle,phase,location){
 if(!id(ruleId)||!title(ruleTitle))throw Error('敘事檢核 ID 或名稱無效');
 return {id:ruleId,title:ruleTitle,severity:'error',phase,anchor:anchor(project,phase,location),when:conditions(),require:conditions()};
}
function validate(project){
 const errors=[],warnings=[],err=x=>errors.push(x);
 let base;
 try{base=C.validate(project);errors.push(...base.errors);warnings.push(...base.warnings);}catch(e){err('核心專案驗證失敗：'+e.message);}
 const enabled=project?.continuity!==undefined&&project?.continuity!==null;
 if(!enabled)return {enabled,errors,warnings};
 if(errors.length)return {enabled,errors,warnings};
 const config=project.continuity;
 if(!exact(config,['rules','fixedEnding'])||!Array.isArray(config.rules)||config.rules.length>MAX_RULES){err('敘事檢核設定格式無效或規則超過 '+MAX_RULES+' 項');return {enabled,errors,warnings};}
 const variableMap=new Map(project.variables.map(v=>[v.id,v])),seen=new Set(),binding=I.bindingValidator(project);
 function checkAnchor(phase,a,where,allowAny=true){
  if(!record(a)||typeof a.fingerprint!=='string'||!/^sha256:[0-9a-f]{64}$/.test(a.fingerprint)){err(where+'：錨點格式無效');return;}
  if(!allowAny&&a.scene==='*'){err(where+'：固定結局必須指定唯一場次');return;}
  const loc=Object.fromEntries(Object.entries(a).filter(([k])=>k!=='fingerprint'));
  try{const expected=anchor(project,phase,loc);if(expected.fingerprint!==a.fingerprint)err(where+'：錨點來源已變更，需作者重新綁定');}catch(e){err(where+'：'+e.message);}
 }
 function checkConditions(v,where,must=false){
  if(!exact(v,['narrative','interaction'])||!Array.isArray(v.narrative)||!Array.isArray(v.interaction)||v.narrative.length+v.interaction.length>MAX_CONDITIONS||must&&v.narrative.length+v.interaction.length===0){err(where+'：條件清單格式無效、超限或未指定必要條件');return;}
  for(const c of v.narrative){
   const def=variableMap.get(c?.variable);
   if(!exact(c,['variable','op','value'])||!def||!(['eq','ne'].includes(c.op)||def.type==='int'&&['lt','lte','gt','gte'].includes(c.op))||!C.validValue(def,c.value))err(where+'：敘事變數條件或引用無效');
  }
  if(v.interaction.length)for(const detail of binding.conditions(v.interaction))err(where+'：'+detail);
 }
 if(config.fixedEnding!==null)checkAnchor('post_end',config.fixedEnding,'固定終點',false);
 for(const r of config.rules){
  if(!exact(r,['id','title','severity','phase','anchor','when','require'])||!id(r.id)||seen.has(r.id)||!title(r.title)||!['error','warning'].includes(r.severity)||!phases.includes(r.phase)){err('敘事檢核規則識別碼、名稱、階段或欄位無效');continue;}
  seen.add(r.id);const where='規則 '+r.id;
  checkAnchor(r.phase,r.anchor,where);
  checkConditions(r.when,where+' 適用條件');checkConditions(r.require,where+' 必要條件',true);
 }
 return {enabled,errors:[...new Set(errors)],warnings:[...new Set(warnings)]};
}
function scan(project,{cap=10000,maxTransitions=50000,maxStateBytes=32*1024*1024,maxWitnessSteps=2048}={}){
 const v=validate(project),bounds={cap,maxTransitions,maxStateBytes,maxWitnessSteps};
 const report={format:'uge-continuity-report',schemaVersion:1,enabled:v.enabled,ok:false,complete:false,truncated:false,incomplete:true,errors:[...v.errors],warnings:[...v.warnings],visited:0,transitions:0,stateBytes:0,ruleResults:[],dead:[],fixedEnding:null,unreachableScenes:[],noEndingStates:[],eventFailures:[],witnessIncomplete:false,truncationReasons:[],bounds,endings:[]};
 if(!Number.isSafeInteger(cap)||cap<1||cap>50000||!Number.isSafeInteger(maxTransitions)||maxTransitions<1||maxTransitions>250000||!Number.isSafeInteger(maxStateBytes)||maxStateBytes<256||maxStateBytes>128*1024*1024||!Number.isSafeInteger(maxWitnessSteps)||maxWitnessSteps<1||maxWitnessSteps>50000){report.errors.push('敘事檢核容量設定無效');return report;}
 if(project?.playerCommands?.pages?.length)report.errors.push("自由玩家互動未窮盡，不能確認作者連貫性完整性");
 if(report.errors.length)return report;
 const config=v.enabled?project.continuity:empty(),rules=config.rules,expected=config.fixedEnding?.scene??null;
 const sceneMap=new Map(project.scenes.map(s=>[s.id,s])),results=new Map(),indexed=new Map(),key=(phase,loc)=>JSON.stringify([phase,loc.scene,loc.page??null,loc.choice??null]);
 for(const r of rules){results.set(r.id,{id:r.id,title:r.title,severity:r.severity,phase:r.phase,anchor:copy(r.anchor),hits:0,checked:0,failures:0,witness:null,status:'not_exercised'});const k=key(r.phase,r.anchor);if(!indexed.has(k))indexed.set(k,[]);indexed.get(k).push(r);}
 report.ruleResults=[...results.values()];
 const nodes=[],queued=new Map(),reachedScenes=new Set(),reachedEndings=new Map(),exits=new Set(),deadSeen=new Set(),noEndingSeen=new Set();
 let completedWitnessPaths=0,witnessCount=0,witnessBytes=0,stop=false;
 const truncate=why=>{report.truncated=true;if(!report.truncationReasons.includes(why))report.truncationReasons.push(why);stop=true;};
 function snapshot(pos){return {scene:pos.scene,index:pos.index,ended:pos.ended,state:copy(pos.state),firedEvents:copy(pos.firedEvents||[]),...(pos.rpg!==undefined?{rpg:copy(pos.rpg)}:{}),...(pos.interaction!==undefined?{interaction:copy(pos.interaction)}:{})};}
 function pathTo(nodeIdx,extraAction=null,omit=false){
  const reverse=[];let cur=nodeIdx;
  while(cur!==null&&cur!==undefined){
   const n=nodes[cur];reverse.push(n.action);cur=n.parent;
  }
  reverse.reverse();if(extraAction)reverse.push(extraAction);
  const length=reverse.length;
  if(omit||length>maxWitnessSteps||completedWitnessPaths+length>20000){
   report.witnessIncomplete=true;
   return {path:reverse.length?[reverse[0],...(reverse.length>1?[reverse[reverse.length-1]]:[])]:[],pathLength:length,pathTruncated:true};
  }
  completedWitnessPaths+=length;
  return {path:reverse,pathLength:length,pathTruncated:false};
 }
 function witness(phase,loc,pos,node,extraAction=null,attempt=null){
  witnessCount++;
  let stored=null,omit=witnessCount>MAX_REPORT_WITNESSES;
  if(!omit){
   try{const raw=R.canonical(snapshot(pos));if(witnessBytes+raw.length*2<=16*1024*1024){witnessBytes+=raw.length*2;stored=JSON.parse(raw);}else omit=true;}catch(_){omit=true;}
  }
  if(omit)report.witnessIncomplete=true;
  return {phase,location:{...loc},snapshot:stored,...(omit?{snapshotOmitted:true}:{}),...pathTo(node,extraAction,omit),...(attempt?{attempt}:{}),boundary:phase.startsWith('pre_')?'before_atomic_transition':phase.startsWith('post_')?'after_atomic_transition':'reachable_snapshot'};
 }
 const match=(pos,v)=>C.allowed(pos.state,v.narrative)&&(!v.interaction.length||I.matches(project,pos.interaction,v.interaction));
 function check(phase,loc,pos,node,extraAction=null,attempt=null){
  const list=[...(indexed.get(key(phase,loc))||[]),...(phase.endsWith('_end')&&loc.scene!=='*'?(indexed.get(key(phase,{scene:'*'}))||[]):[])];
  for(const r of list){
   const res=results.get(r.id);res.hits++;
   if(!match(pos,r.when))continue;res.checked++;
   if(match(pos,r.require))continue;res.failures++;
   if(!res.witness)res.witness=witness(phase,loc,pos,node,extraAction,attempt);
  }
 }
 function locFor(pos){if(!pos||pos.scene===null)return null;const s=sceneMap.get(pos.scene);return {scene:pos.scene,index:pos.index,page:s?.pages[pos.index]?.id??null,ended:!!pos.ended};}
 const actionFor=(kind,from,to,choice=null)=>({kind,from:locFor(from),to:locFor(to),...(choice?{choice}:{})});
 const attempted=(kind,from,destination,choice=null)=>({kind,from:locFor(from),destination,...(choice?{choice}:{}),applied:false});
 function enqueue(pos,parent,action){
  let stamp;try{stamp=R.canonical(pos);}catch(e){truncate('狀態無法安全序列化：'+e.message);return null;}
  if(queued.has(stamp))return queued.get(stamp);
  if(nodes.length>=cap){truncate('已到可達狀態上限');return null;}
  const bytes=stamp.length*2;
  if(report.stateBytes+bytes>maxStateBytes){truncate('已到狀態記憶容量上限');return null;}
  report.stateBytes+=bytes;const idx=nodes.length;nodes.push({pos,parent,action,edges:[]});queued.set(stamp,idx);return idx;
 }
 function recordFailure(error,loc,pos,node,attempt){
  if(report.eventFailures.length>=MAX_REPORT_WITNESSES){report.witnessIncomplete=true;return;}
  report.eventFailures.push({scene:loc.scene,page:loc.page??null,choice:loc.choice??null,code:error?.code??'UGE_RUNTIME',eventId:error?.eventId??null,actionIndex:error?.actionIndex??null,detail:error?.detail??error?.message??String(error),witness:witness('pre_'+(loc.choice?'choice':loc.page?'page':'scene'),loc,pos,node,null,attempt)});
 }
 function transition(kind,parent,from,dest,choiceId=null,ending=false){
  if(stop)return;
  if(report.transitions>=maxTransitions){truncate('已到轉移探索上限');return;}
  report.transitions++;
  const attempt=attempted(kind,from,dest,choiceId),scene=safeScene(dest.scene),first=scene?.pages[dest.index]??null,newScene=kind==='start'||kind==='choice'||kind==='next_scene';
  try{
   if(kind==='choice')check('pre_choice',{scene:from.scene,choice:choiceId},from,parent,null,attempt);
   if(ending)check('pre_end',{scene:from.scene},from,parent,null,attempt);
   if(newScene)check('pre_scene',{scene:dest.scene},from,parent,null,attempt);
   if(first&&!ending)check('pre_page',{scene:dest.scene,page:first.id},from,parent,null,attempt);
   // Actual runtime calls, including scene and page events, RNG and interaction.
   const pos=kind==='start'?C.start(project):C.next(project,from,choiceId);
   const action=actionFor(kind,kind==='start'?null:from,pos,choiceId);
   if(pos.scene!==dest.scene||pos.index!==dest.index||!!pos.ended!==ending)throw Error('核心轉移返回非預期位置；敘事檢核不能猜測');
   reachedScenes.add(pos.scene);
   if(kind==='choice')check('post_choice',{scene:from.scene,choice:choiceId},pos,parent,action);
   if(newScene)check('post_scene',{scene:pos.scene},pos,parent,action);
   if(first&&!ending)check('post_page',{scene:pos.scene,page:first.id},pos,parent,action);
   if(ending){
    check('post_end',{scene:pos.scene},pos,parent,action);
    if(!reachedEndings.has(pos.scene))reachedEndings.set(pos.scene,{scene:pos.scene,...(expected&&expected!==pos.scene?{witness:witness('post_end',{scene:pos.scene},pos,parent,action)}:{})});
   }
   const idx=enqueue(pos,parent,action);
   if(idx!==null){if(parent!==null)nodes[parent].edges.push(idx);if(ending)exits.add(idx);}
  }catch(error){
   recordFailure(error,{scene:dest.scene,...(first?{page:first.id}:{}),...(choiceId?{choice:choiceId}:{})},from,parent,attempt);
  }
 }
 function safeScene(sceneId){const s=sceneMap.get(sceneId);if(!s)throw Error('核心轉移場次不存在');return s;}
 let initial;
 try{initial={scene:null,index:null,ended:false,state:C.initial(project),firedEvents:[],...(project.rpg?{rpg:RPG.initial(project,project.rpgSeed??1)}:{}),...(project.interaction!=null?{interaction:I.initial(project)}:{})};}
 catch(e){report.errors.push('初始狀態建立失敗：'+e.message);return report;}
 transition('start',null,initial,{scene:project.entry,index:0});
 for(let cursor=0;cursor<nodes.length&&!stop;cursor++){
  const node=nodes[cursor],pos=node.pos;report.visited++;
  if(pos.ended)continue;
  const s=sceneMap.get(pos.scene);
  if(pos.index<s.pages.length){
   transition('advance',cursor,pos,{scene:s.id,index:pos.index+1});continue;
  }
  if(s.choices.length){
   let available;
   try{available=C.available(project,pos);}catch(e){recordFailure(e,{scene:pos.scene},pos,cursor,attempted('available',pos,{scene:pos.scene,index:pos.index}));continue;}
   if(!available.length){
    if(!deadSeen.has(pos.scene)){deadSeen.add(pos.scene);report.dead.push({scene:pos.scene,witness:witness('dead_state',{scene:pos.scene},pos,cursor)});}continue;
   }
   for(const c of available){transition('choice',cursor,pos,{scene:c.target,index:0},c.id);if(stop)break;}
  }else if(s.next!==null)transition('next_scene',cursor,pos,{scene:s.next,index:0});
  else transition('end',cursor,pos,{scene:s.id,index:pos.index},null,true);
 }
 const traversalComplete=!report.truncated&&!report.eventFailures.length;
 report.endings=[...reachedEndings.keys()].sort();
 if(traversalComplete){
  report.unreachableScenes=project.scenes.map(s=>s.id).filter(x=>!reachedScenes.has(x));
  const reverse=Array.from({length:nodes.length},()=>[]);
  for(const [idx,n] of nodes.entries())for(const to of n.edges)reverse[to].push(idx);
  const canEnd=new Set(exits),work=[...canEnd];for(let i=0;i<work.length;i++)for(const prev of reverse[work[i]])if(!canEnd.has(prev)){canEnd.add(prev);work.push(prev);}
  for(const [idx,n] of nodes.entries())if(!canEnd.has(idx)&&!noEndingSeen.has(n.pos.scene)){
   noEndingSeen.add(n.pos.scene);report.noEndingStates.push({scene:n.pos.scene,witness:witness('no_ending_state',{scene:n.pos.scene,page:sceneMap.get(n.pos.scene)?.pages[n.pos.index]?.id??null},n.pos,idx)});
  }
 }
 if(expected)report.fixedEnding={expected,reached:report.endings,unexpected:[...reachedEndings.values()].filter(e=>e.scene!==expected),missing:traversalComplete?!reachedEndings.has(expected):null,unknown:!traversalComplete};
 for(const res of report.ruleResults){
  res.status=res.failures?'violated':!traversalComplete?'unknown':res.checked?'passed':'not_exercised';
  if(res.status==='violated'||res.status==='not_exercised'){
   const target=res.severity==='error'?report.errors:report.warnings;
   target.push('敘事檢核 '+res.id+'：'+(res.status==='violated'?'條件不成立 '+res.failures+' 次':'未實際驗證（位置未到達或適用條件未成立）'));
  }
 }
 if(report.dead.length)report.errors.push('存在實際無可用選項的死路');
 if(report.noEndingStates.length)report.errors.push('存在無法抵達任何結局的可達狀態');
 if(report.fixedEnding?.unexpected.length)report.errors.push('發現非作者指定的結局');
 if(report.fixedEnding?.missing)report.errors.push('作者指定的唯一結局無法抵達');
 if(report.eventFailures.length)report.errors.push('實際核心轉移失敗，路線驗證不完整');
 if(report.truncated)report.errors.push('路線探索超限，結果不完整：'+report.truncationReasons.join('；'));
 if(report.witnessIncomplete)report.errors.push('最短見證路線超過報告容量，驗證報告不完整');
 report.complete=traversalComplete&&!report.witnessIncomplete;report.incomplete=!report.complete;report.ok=report.complete&&!report.errors.length;
 return report;
}
return {phases,empty,conditions,anchor,rule,validate,scan};
});
