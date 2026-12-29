/* Author-facing evidence report, not a build, release, or approval mechanism. */
(function(root,f){const n=typeof module==='object',r=x=>require('./'+x+'.js'),api=f(n?r('core'):root.UGE,n?r('review'):root.UGEReview,n?r('graph'):root.UGEGraph,n?r('continuity'):root.UGEContinuity,n?r('player-commands'):root.UGEPlayerCommands,n?r('character-components'):root.UGECharacterComponents,n?r('project-archive'):root.UGEProjectArchive,n?r('direction'):root.UGEDirection);if(n)module.exports=api;else root.UGEReadiness=api;})(globalThis,function(C,R,G,K,P,CC,A,D){
'use strict';
const MAX_ASSETS=256,MAX_MEDIA=64*1024*1024,MAX_FILE=16*1024*1024,MAX_ENGINES=16;
const copy=x=>JSON.parse(R.canonical(x)),str=x=>String(x??''),message=e=>str(e?.message||e),list=x=>Array.isArray(x)?x:[],uniq=a=>[...new Set(a.map(str))],status=(errs,warns)=>errs.length?'blocked':warns.length?'review':'checked',safeRun=(fn)=>{try{return fn();}catch(e){return {errors:[message(e)],warnings:[],failed:true};}};
const issues=x=>({errors:uniq(list(x?.errors)),warnings:uniq(list(x?.warnings))});
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function validateEngineList(engines){if(!Array.isArray(engines)||engines.length>MAX_ENGINES)throw Error('引擎清單超過上限');const ids=new Set();for(const e of engines){if(!e||typeof e.id!=='string'||!/^[-a-z0-9_]{1,64}$/.test(e.id)||ids.has(e.id)||typeof e.name!=='string'||!e.adapter||typeof e.adapter.preflight!=='function')throw Error('引擎清單無效／重複');ids.add(e.id);}}
function summarizeContinuity(c){return {enabled:!!c.enabled,complete:!!c.complete,truncated:!!c.truncated,visited:c.visited??0,transitions:c.transitions??0,bounds:c.bounds??null,ruleResults:list(c.ruleResults).map(r=>({id:r.id,title:r.title,severity:r.severity,status:r.status,hits:r.hits,checked:r.checked,failures:r.failures,witness:r.witness?{phase:r.witness.phase,location:r.witness.location,pathLength:r.witness.pathLength,pathTruncated:r.witness.pathTruncated}:null})),dead:list(c.dead).map(x=>x.scene),noEndingStates:list(c.noEndingStates).map(x=>x.scene),endings:list(c.endings),fixedEnding:c.fixedEnding??null,truncationReasons:list(c.truncationReasons),...issues(c)};}
async function inspect(input,{engines=[],getMedia,getAdapterOptions,scanCap=10000,continuityBounds={}}={}){
 validateEngineList(engines);if(!Number.isSafeInteger(scanCap)||scanCap<1||scanCap>50000)throw Error('作者路線掃描上限無效');
 const project=copy(input),fingerprint=R.fingerprint(project),report={format:'uge-production-readiness',version:1,project:{id:project?.id??null,title:project?.title??'',fingerprint},sections:{},engines:[],blockers:[],review:[],limits:{scanCap,mediaFiles:MAX_ASSETS,mediaBytes:MAX_MEDIA,perMediaBytes:MAX_FILE},scope:'當前中立專案快照與明確選擇的本機素材；非正式發行、原生遊戲執行、完整人工試讀或作者核准。'};
 const section=(id,value)=>{report.sections[id]=value;for(const e of value.errors||[])report.blockers.push({section:id,detail:e});for(const w of value.warnings||[])report.review.push({section:id,detail:w});};
 const core=safeRun(()=>C.validate(project)),c=issues(core),ext=[];
 for(const [name,mod,field] of [['玩家指令',P,'playerCommands'],['作者角色組件',CC,'characterComponents']])if(project?.[field]!==undefined){const v=mod?safeRun(()=>mod.validate(project)):{errors:[name+' 模組未載入'],warnings:[]};ext.push({name,...issues(v)});}
 c.errors.push(...ext.flatMap(x=>x.errors));c.warnings.push(...ext.flatMap(x=>x.warnings));
 let g=null;if(!core.errors?.length&&!core.failed)g=safeRun(()=>G.analyze(project));
 if(g){c.errors.push(...list(g.errors));if(g.unreachable?.length)c.warnings.push('結構上未連結的場次：'+g.unreachable.join('、'));if(g.noStructuralEnding?.length)c.warnings.push('結構上無結局路徑：'+g.noStructuralEnding.join('、'));}
 c.errors=uniq(c.errors);c.warnings=uniq(c.warnings);section('structure',{...c,status:status(c.errors,c.warnings),counts:{scenes:list(project?.scenes).length,pages:list(project?.scenes).reduce((n,s)=>n+list(s?.pages).length,0),choices:list(project?.scenes).reduce((n,s)=>n+list(s?.choices).length,0),characters:list(project?.characters).length,assets:list(project?.assets).length},extensions:ext,graph:g&&!g.failed?{unreachable:list(g.unreachable),endings:list(g.endings),loops:list(g.loops),noStructuralEnding:list(g.noStructuralEnding)}:null});
 const dynamic=Array.isArray(project?.playerCommands?.pages)&&project.playerCommands.pages.length>0;
 if(core.errors?.length||core.failed){
  section('authoredRoutes',{status:'not_run',errors:[],warnings:['核心專案無效，先修正結構。'],complete:false});
  section('continuity',{status:'not_run',errors:[],warnings:['核心專案無效，作者連貫性檢查未執行。'],complete:false});
 }else{
  const scan=safeRun(()=>C.scan(project,scanCap)),r=issues(scan),complete=!scan.failed&&!scan.incomplete&&!scan.truncated&&!scan.errors?.length;
  if(scan.truncated)r.errors.push('作者路線掃描達上限，結果不完整。');if(scan.dead?.length)(dynamic?r.warnings:r.errors).push((dynamic?'作者路線存在無可用選項的場次（可能由自由指令解鎖，須實測）：':'無可用選項的場次：')+scan.dead.join('、'));
  if(!scan.failed&&complete&&scan.unreachable?.length)r.warnings.push('實際作者路線未抵達：'+scan.unreachable.join('、'));
  if(!scan.failed&&complete&&!scan.endings?.length)r.warnings.push('未找到結局；確認循環是否刻意設計。');
  section('authoredRoutes',{status:complete?status(r.errors,r.warnings):'incomplete',...r,complete,truncated:!!scan.truncated,visited:scan.visited??0,cap:scanCap,dead:list(scan.dead),unreachable:list(scan.unreachable),endings:list(scan.endings),eventFailures:list(scan.eventFailures),scope:'作者預先配置的核心轉移；不遍歷自由玩家指令。'});
  if(project.continuity===undefined)section('continuity',{status:'not_configured',enabled:false,complete:false,errors:[],warnings:['尚未配置作者連貫性規則／指定結局，不能宣稱敘事一致。']});
  else{const cc=safeRun(()=>K.scan(project,continuityBounds)),s=summarizeContinuity(cc);if(s.complete&&!s.ruleResults.length&&!s.fixedEnding)s.warnings.push('已啟用檢查，但沒有作者規則或指定結局。');section('continuity',{...s,status:s.complete?status(s.errors,s.warnings):'incomplete'});}
 }
 section('dynamic',{status:dynamic?'not_exhaustive':'not_configured',enabled:dynamic,verified:false,errors:[],warnings:dynamic?['自由玩家指令可改變狀態；作者路線與引擎輸出預檢並非動態路線全數驗證。請人工測試允許的指令、失敗、回退與存讀。']:[],scope:dynamic?'自由操作未完整搜索':'沒有配置自由玩家指令；這不代表遊戲實機操作已測試。'});
 // The report never scans a disk. The supplied callback is restricted to explicit
 // selected IDs, each at most once, and its bytes are never returned in the report.
 const inputs=new Map(),mediaRows=[],mediaErrors=[],mediaWarnings=[],needByEngine=new Map(),needs=new Set();
 let allRows=[];
 if(!core.errors?.length&&!core.failed){try{allRows=A.inspect(project).assets;}catch(e){mediaErrors.push(message(e));}}
 for(const row of allRows)if(row.references.length&&['image','audio'].includes(row.kind))needs.add(row.id);
 for(const engine of engines){
  try{const fn=engine.adapter.requiredMedia||engine.adapter.neededMedia;if(fn){const ids=fn.call(engine.adapter,copy(project));if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length)throw Error('引擎素材清單無效');needByEngine.set(engine.id,ids);ids.forEach(id=>needs.add(id));}}
  catch(e){needByEngine.set(engine.id,{error:message(e)});}
 }
 let bytes=0,attempts=0;const approved=allRows.filter(x=>x.status==='approved').length;
 for(const row of allRows){
  const required=needs.has(row.id),out={id:row.id,name:row.name,path:row.path,kind:row.kind,approval:row.status,references:row.references,required,status:'not_requested',size:null,detail:null};
  if(required&&(!row.eligible)){out.status='blocked';out.detail=row.reason;mediaErrors.push('引用素材不可使用：'+row.id+' / '+row.reason);}
  else if(required){
   if(typeof getMedia!=='function'){out.status='unavailable';out.detail='尚未指定本機素材。';}
   else if(attempts>=MAX_ASSETS||bytes>=MAX_MEDIA){out.status='not_checked';out.detail='素材核對上限已達。';}
   else try{attempts++;const m=await getMedia(copy(project),[row.id]);if(!Array.isArray(m)||m.length!==1||m[0]?.id!==row.id||typeof m[0].mime!=='string'||!(m[0].bytes instanceof Uint8Array||m[0].bytes instanceof ArrayBuffer))throw Error('本機素材回傳格式無效');
    const b=m[0].bytes instanceof Uint8Array?m[0].bytes:new Uint8Array(m[0].bytes);if(!b.length||b.length>MAX_FILE)throw Error('素材為空或超過 16 MiB');if(bytes+b.length>MAX_MEDIA)throw Error('素材總大小超過 64 MiB');bytes+=b.length;
    if(!D.signatureMatches(row.path,b.subarray(0,64)))throw Error('副檔名與檔頭不符');inputs.set(row.id,{id:row.id,mime:m[0].mime,bytes:Uint8Array.from(b)});out.status='header_checked';out.size=b.length;
   }catch(e){out.status='unavailable';out.detail=message(e);}
   if(out.status!=='header_checked')mediaErrors.push('未核對實檔：'+row.id+' / '+out.detail);
  }
  mediaRows.push(out);
 }
 for(const id of needs)if(!allRows.some(x=>x.id===id))mediaErrors.push('引用素材不存在：'+id);
 const unapprovedReferenced=allRows.filter(x=>x.references.length&&x.status!=='approved'&&!needs.has(x.id));for(const row of unapprovedReferenced)mediaWarnings.push('資料表／角色清冊引用未核准素材：'+row.id);
 const media={status:(!allRows.length&&(core.errors?.length||core.failed))?'not_run':status(mediaErrors,mediaWarnings),approved,total:allRows.length,required:needs.size,headerChecked:inputs.size,bytes,rows:mediaRows,errors:uniq(mediaErrors),warnings:uniq(mediaWarnings),scope:'僅核對選定的影像／音訊檔頭與容量。不是完整解碼、授權或畫風審核。未被引用的核准檔不讀取。'};section('media',media);
 for(const engine of engines){
  let result,needed=needByEngine.get(engine.id),options={};
  try{if(needed?.error)throw Error(needed.error);
   if(typeof getAdapterOptions==='function'){options=await getAdapterOptions(engine,copy(project))||{};if(!options||typeof options!=='object'||Array.isArray(options)||Object.hasOwn(options,'media'))throw Error('引擎額外選項格式無效，不可覆蓋素材核對');}
   if(Array.isArray(needed))options={...options,media:needed.filter(id=>inputs.has(id)).map(id=>{const m=inputs.get(id);return {...m,bytes:Uint8Array.from(m.bytes)};})};
   result=await engine.adapter.preflight(copy(project),options);if(!result||!Array.isArray(result.errors)||!Array.isArray(result.warnings))throw Error('引擎預檢沒有明確結果');
  }catch(e){result={errors:[message(e)],warnings:[],failed:true};}
  const s=issues(result),row={id:engine.id,name:engine.name,status:result.failed?'not_completed':s.errors.length?'blocked':result.dynamicRequired&&!result.dynamicVerified?'review':s.warnings.length?'review':'preflight_passed',...s,requiredMedia:Array.isArray(needed)?needed:[],dynamicRequired:!!result.dynamicRequired,dynamicVerified:result.dynamicVerified===true,requiresReview:!!result.requiresReview,scope:'實際引擎轉接器 preflight；未編譯、未安裝引擎或執行原生遊戲。'};
  if(result.dynamicRequired&&!row.dynamicVerified)row.warnings=uniq([...row.warnings,'動態自由操作尚未完整驗證。']);report.engines.push(row);
 }
 return report;
}
const LABELS={structure:'結構與作者設定',authoredRoutes:'作者路線掃描',continuity:'作者連貫性',dynamic:'自由玩家操作',media:'素材就緒'};
const STATES={checked:'已完成此項檢查',review:'需檢視',blocked:'有阻擋',incomplete:'未完整',not_run:'未執行',not_configured:'未配置',not_exhaustive:'未窮盡',preflight_passed:'預檢通過',not_completed:'預檢未完成'};
const md=x=>str(x).replace(/[\r\n]+/g,' ').replace(/[\\`*_{}\[\]()#+.!|<>]/g,'\\$&');
function toMarkdown(r){const out=['# 製作就緒檢查：'+md(r.project.title),'','- 專案：'+md(r.project.id),'- 快照：`'+r.project.fingerprint+'`','- 範圍：'+md(r.scope),'','## 作者檢查'];
 for(const [key,s] of Object.entries(r.sections)){out.push('','### '+LABELS[key]+'：'+(STATES[s.status]||s.status));if(s.scope)out.push(md(s.scope));if(key==='authoredRoutes')out.push('- 已訪問狀態：'+(s.visited??'未執行')+'；上限 '+(s.cap??r.limits.scanCap));if(key==='continuity'&&s.enabled)out.push('- 已檢規則 '+s.ruleResults.length+'；狀態 '+s.visited+'；完整：'+(s.complete?'是':'否'));if(key==='media')out.push('- 核准：'+s.approved+'／'+s.total+'；已核對檔頭：'+s.headerChecked+'／'+s.required);
  for(const e of s.errors||[])out.push('- 阻擋：'+md(e));for(const w of s.warnings||[])out.push('- 待檢視：'+md(w));if(key==='continuity')for(const q of s.ruleResults||[])out.push('- '+md(q.id)+' '+md(q.title)+'：'+md(q.status)+'；驗證 '+q.checked+' 次，失敗 '+q.failures+' 次');}
 out.push('','## 各引擎實際輸出預檢（非發行核准）');for(const e of r.engines){out.push('','### '+md(e.name)+'：'+(STATES[e.status]||e.status));for(const x of e.errors)out.push('- 阻擋：'+md(x));for(const x of e.warnings)out.push('- 待檢視：'+md(x));}if(!r.engines.length)out.push('尚未提供引擎。');out.push('','## 人工確認','- 實機試讀、畫面／音訊品質、動態操作、存讀及發行審核仍需作者確認。','');return out.join('\n');}
const toJSON=r=>JSON.stringify(r,null,2);
return {inspect,toMarkdown,toJSON};
});
