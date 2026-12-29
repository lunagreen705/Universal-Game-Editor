/* Isolated IWT recency/flag rule migration, not a source game importer.
   Source prose is never bundled or returned by preview; explicit local tone
   adoption may transfer author-selected labels from the supplied JSON. */
(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./review.js'):root.UGEReview);if(typeof module==='object')module.exports=api;else root.UGEIWTMigration=api;})(globalThis,function(C,R){
'use strict';
const FORMAT='uge-iwt-rule-preview',VERSION=1,MAX_BYTES=20*1024*1024,MAX_RULES=2000,MAX_REPORT=8*1024*1024;
const ACTORS=['vera','mila','laurent','gideon','aurelia']; // source story-core.js schema keys, not copied names/prose
const CAST_IDS=['narrator','nora',...ACTORS];
const OPS=['eq','ne','lt','lte','gt','gte'];
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>rec(x)&&Object.hasOwn(x,k);
const exact=(x,keys)=>rec(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
const validId=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const text=x=>typeof x==='string'&&x.trim()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(x);
const stamp=(prefix,x)=>prefix+'_'+R.fingerprint(x).split(':')[1].slice(0,32);
const clone=x=>JSON.parse(R.canonical(x));
function parse(input){
 if(typeof input==='string'){if(input.length>MAX_BYTES||new TextEncoder().encode(input).length>MAX_BYTES)throw Error('來源超過 20 MiB');input=JSON.parse(input.replace(/^\uFEFF/,''));}
 const root=clone(input),logic=root?.kind==='iwt-workspace'&&root.schema===1?root.logic:root;
 if(!rec(logic)||logic.kind!=='iwt-story-logic'||logic.schema!==1||logic.direction?.kind!=='iwt-direction'||logic.direction.schema!==1||logic.direction.script?.schema!==1||
 !Array.isArray(logic.direction.script.scenes)||!Array.isArray(logic.flags)||logic.flags.length>40||!Array.isArray(logic.lineRules)||!Array.isArray(logic.choiceRules))throw Error('需要 IWT schema 1 條件 JSON 或工作區中的 story-logic');
 const script=logic.direction.script;
 if(!validId(script.entry)||typeof script.title!=='string'||script.scenes.length>1000)throw Error('來源劇本入口／格式無效');
 return {root,logic,script};
}
function encoding(namespace){
 const presence=Object.fromEntries(ACTORS.map(actor=>[actor,stamp('iwt_present',[namespace,actor])])),pairs=[];
 for(let i=0;i<ACTORS.length;i++)for(let j=i+1;j<ACTORS.length;j++)pairs.push({a:ACTORS[i],b:ACTORS[j],variable:stamp('iwt_newer',[namespace,ACTORS[i],ACTORS[j]])});
 const vars=[...ACTORS.map(actor=>({id:presence[actor],name:'IWT present '+actor,type:'bool',initial:false})),...pairs.map(p=>({id:p.variable,name:'IWT newer '+p.a+' > '+p.b,type:'bool',initial:false}))];
 return {presence,pairs,variables:vars};
}
function newer(enc,a,b){
 const pair=enc.pairs.find(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a));
 if(!pair)throw Error('未知留痕比較');
 return {variable:pair.variable,op:'eq',value:pair.a===a};
}
function decodeTraceOrder(enc,state){
 if(!rec(enc)||!rec(enc.presence)||!Array.isArray(enc.pairs)||!rec(state))throw Error('留痕編碼無效');
 const present=ACTORS.filter(a=>{if(typeof state[enc.presence[a]]!=='boolean')throw Error('留痕存在旗標無效');return state[enc.presence[a]];});
 const isNewer=(a,b)=>{const rule=newer(enc,a,b),v=state[rule.variable];if(typeof v!=='boolean')throw Error('留痕順序旗標無效');return v===rule.value;};
 const sorted=present.slice().sort((a,b)=>a===b?0:isNewer(a,b)?1:-1);
 for(let i=0;i<sorted.length;i++)for(let j=i+1;j<sorted.length;j++)if(!isNewer(sorted[j],sorted[i]))throw Error('留痕順序不具一致性');
 // An acquired actor must be newer than every actor never acquired, as each
 // acquisition writes all affected pairs. This also makes tone AND gates exact.
 for(const a of present)for(const b of ACTORS.filter(x=>!present.includes(x)))if(!isNewer(a,b))throw Error('未取得留痕的相對順序無效');
 return sorted;
}
function inspect(input,options={}){
 const out={format:FORMAT,schemaVersion:VERSION,scope:'isolated_story_rule_components',wholeGameEquivalent:false,adoptable:false,ok:false,complete:true,materializable:false,source:null,rules:[],variables:[],traceEncoding:null,blockers:[],unmapped:[],selection:options.ruleKeys??null};
 const block=(path,why)=>{if(out.blockers.length>=10000){out.complete=false;return;}out.blockers.push({path,why});};
 let data;try{data=parse(input);out.source={fingerprint:R.fingerprint(data.root),kind:data.root.kind};}catch(e){block('$',e.message);return {out};}
 const {logic,script}=data;
 if(own(script,'stablePages')&&script.stablePages!==true)block('/direction/script/stablePages','來源穩定頁標記無效');
 if(Object.keys(logic).some(k=>!['kind','schema','direction','flags','lineRules','choiceRules','cueRules','interactions','fixedEnding','continuityRules','localization'].includes(k)))block('/','來源條件檔含未知欄位，不能推測語義');
 const sceneMap=new Map(),dupScenes=new Set(),pageIds=new Set(),sceneKeys=new Set();
 for(const [i,s] of script.scenes.entries()){
  const path='/direction/script/scenes/'+i;
  if(!rec(s)||!validId(s.id)||!Array.isArray(s.lines)||!Array.isArray(s.choices)||s.lines.length>10000||s.choices.length>1000){block(path,'場次身份／結構無效');continue;}
  if(sceneMap.has(s.id)){dupScenes.add(s.id);block(path,'重複場次身份');}
  if((script.stablePages||own(s,'sceneKey'))&&(!/^s_[0-9a-f]{32}$/.test(s.sceneKey??'')||sceneKeys.has(s.sceneKey)))block(path+'/sceneKey','場次穩定 ID 無效或重複');
  if(s.sceneKey)sceneKeys.add(s.sceneKey);
  for(const [j,l] of s.lines.entries())if((script.stablePages||own(l,'pageId'))&&(!/^p_[0-9a-f]{32}$/.test(l?.pageId??'')||pageIds.has(l.pageId)))block(path+'/lines/'+j+'/pageId','頁穩定 ID 無效或重複');else if(l?.pageId)pageIds.add(l.pageId);
  sceneMap.set(s.id,s);
 }
 if(!sceneMap.has(script.entry))block('/direction/script/entry','入口不存在');
 const namespace=sceneMap.get(script.entry)?.sceneKey||script.entry,enc=encoding(namespace),flags=new Map(),allVars=new Map(enc.variables.map(v=>[v.id,v]));
 for(const [i,f] of logic.flags.entries()){
  const path='/flags/'+i;
  if(!rec(f)||!validId(f.id)||flags.has(f.id)||typeof f.title!=='string'||!['bool','int'].includes(f.type)||Object.keys(f).some(k=>!['id','title','type','initial','min','max'].includes(k))){block(path,'旗標格式或識別碼無效');continue;}
  const v={id:stamp('iwt_flag',[namespace,f.id]),name:'IWT flag '+f.id,type:f.type,initial:f.initial,...(f.type==='int'?{min:f.min,max:f.max}:{})};
  if(!C.validValue(v,v.initial)){block(path,'旗標初始值／範圍無效');continue;}
  flags.set(f.id,v);allVars.set(v.id,v);
 }
 for(const k of ['interactions','cueRules','fixedEnding','continuityRules','localization'])if(logic[k]!=null&&(!Array.isArray(logic[k])||logic[k].length))out.unmapped.push({path:'/'+k,why:k==='interactions'?'DOS alias 直接選擇可見選項、調查雙證物與時段 UI 不等於 UGE 搜尋/已讀/收藏，未自動遷移':'來源額外演出、斷言或本地化不能以規則片段替代'});
 for(const k of ['compositions','cues'])if(logic.direction[k]?.length)out.unmapped.push({path:'/direction/'+k,why:'演出另需原素材與已驗證的演出轉換'});
 if(data.root.kind==='iwt-workspace')out.unmapped.push({path:'/',why:'工作區角色、構圖草稿、翻譯及其他資料未自動遷移'});
 const wanted=options.ruleKeys;
 if(wanted!==undefined&&(!Array.isArray(wanted)||!wanted.length||wanted.length>MAX_RULES||new Set(wanted).size!==wanted.length||wanted.some(k=>typeof k!=='string'))){block('$selection','規則選取格式無效');return {out};}
 const selected=wanted&&new Set(wanted),found=new Set(),used=new Set(),privateRules=new Map(),encoder=new TextEncoder();let bytes=0,count=0,traceUsed=false;
 const use=v=>{used.add(v.id);return v.id;};
 for(const [kind,rows] of [['line',logic.lineRules],['choice',logic.choiceRules]]){
  const seen=new Set(),dups=new Set();for(const r of rows){if(!rec(r))continue;const k=r.scene+':'+r.index;if(seen.has(k))dups.add(k);seen.add(k);}
  for(const [i,r] of rows.entries()){
   if(++count>MAX_RULES){out.complete=false;break;}
   const path='/'+kind+'Rules/'+i;
   if(!rec(r)||!validId(r.scene)||!Number.isInteger(r.index)||r.index<0){block(path,'規則錨點格式無效');continue;}
   const s=sceneMap.get(r.scene),source=kind==='line'?s?.lines[r.index]:s?.choices[r.index];
   const identity=kind==='line'&&source?.pageId?source.pageId:r.index;
   const key=stamp('iwt_rule',[namespace,kind,s?.sceneKey||r.scene,identity]);
   if(selected&&!selected.has(key))continue;found.add(key);
   const problems=[],local=new Set(),when=[],effects=[],traceWrites=new Map(),variants=[];let localTrace=false;
   const fail=(at,why)=>problems.push({path:at,why});
   const ref=v=>{local.add(v.id);return v.id;};
   const markTrace=()=>{localTrace=true;for(const v of enc.variables)local.add(v.id);};
   const validAnchor=rec(r.anchor)&&rec(source)&&text(source.text)&&r.anchor.text===source.text&&r.anchor[kind==='line'?'speaker':'target']===source[kind==='line'?'speaker':'target']&&
    (kind==='choice'||!r.anchor.pageId||r.anchor.pageId===source.pageId)&&
    Object.keys(r.anchor).every(k=>(kind==='line'?['speaker','text','pageId']:['text','target']).includes(k))&&
    (kind==='line'?CAST_IDS.includes(source.speaker):!/[\x00-\x1f]/.test(source.text));
   if(!validAnchor||dupScenes.has(r.scene)||dups.has(r.scene+':'+r.index))fail(path+'/anchor','來源規則重複或原文、說話者、頁 ID／選項去向錨點已失效；不可猜測');
   if(kind==='choice'&&(!validId(source?.target)||!sceneMap.has(source.target)))fail(path+'/anchor/target','選項目標不存在');
   if(Object.keys(r).some(k=>!(kind==='line'?['scene','index','anchor','effects']:['scene','index','anchor','effects','when','tones']).includes(k)))fail(path,'未知規則欄位');
   if(!Array.isArray(r.effects)||r.effects.length>64)fail(path+'/effects','來源效果超限或無效');
   else for(const [j,e] of r.effects.entries()){
    const at=path+'/effects/'+j;
    if(exact(e,['kind','actor'])&&e.kind==='trace'&&ACTORS.includes(e.actor)){
     markTrace();traceWrites.set(enc.presence[e.actor],true);
     for(const pair of enc.pairs)if(pair.a===e.actor||pair.b===e.actor)traceWrites.set(pair.variable,pair.a===e.actor);
    }else if(exact(e,['kind','flag','value'])&&['set','add'].includes(e.kind)&&flags.has(e.flag)){
     const v=flags.get(e.flag);
     if(e.kind==='set'?C.validValue(v,e.value):v.type==='int'&&Number.isInteger(e.value)&&Math.abs(e.value)<=999)effects.push({variable:ref(v),op:e.kind,value:e.value});
     else fail(at,'旗標效果型別／範圍無效');
    }else fail(at,'未知效果或留痕角色');
   }
   // Trace effects do not read or write ordinary flag state. Coalesce repeated
   // pure trace writes by last assignment; source final recency is exact.
   effects.push(...[...traceWrites].map(([variable,value])=>({variable,op:'set',value})));
   if(kind==='choice'){
    if(!Array.isArray(r.when)||r.when.length>64)fail(path+'/when','來源條件無效或超限');
    else for(const [j,c] of r.when.entries()){
     const at=path+'/when/'+j;
     if(exact(c,['kind','actor','has'])&&c.kind==='trace'&&ACTORS.includes(c.actor)&&typeof c.has==='boolean'){markTrace();when.push({variable:enc.presence[c.actor],op:'eq',value:c.has});}
     else if(exact(c,['kind','flag','op','value'])&&c.kind==='flag'&&flags.has(c.flag)&&OPS.includes(c.op)){
      const v=flags.get(c.flag);
      if(C.validValue(v,c.value)&&(v.type==='int'||['eq','ne'].includes(c.op)))when.push({variable:ref(v),op:c.op,value:c.value});
      else fail(at,'旗標比較型別／範圍不等價');
     }else fail(at,'未知條件或參照');
    }
    if(!Array.isArray(r.tones)||r.tones.length>5)fail(path+'/tones','語氣版本格式無效或超限');
    else if(r.tones.length){
     markTrace();const actors=new Set();
     for(const [j,t] of r.tones.entries())if(!exact(t,['actor','text'])||!ACTORS.includes(t.actor)||actors.has(t.actor)||!text(t.text)||/[\r\n\t]/.test(t.text))fail(path+'/tones/'+j,'語氣角色、文本或身份無效');else actors.add(t.actor);
     if(actors.size===r.tones.length){
      for(const t of r.tones)variants.push({actor:t.actor,textFingerprint:R.fingerprint(t.text),when:[...when,{variable:enc.presence[t.actor],op:'eq',value:true},...[...actors].filter(a=>a!==t.actor).map(a=>newer(enc,t.actor,a))]});
      variants.push({actor:null,textFingerprint:R.fingerprint(source?.text??''),when:[...when,...[...actors].map(a=>({variable:enc.presence[a],op:'eq',value:false}))]});
     }
    }
   }
   if(effects.length>64||when.length>64||variants.some(v=>v.when.length>64))fail(path,'轉換後規則超過 UGE 每項 64 上限');
   const ready=!problems.length;
   if(!ready)for(const b of problems)block(b.path,b.why);
   else if(!when.length&&!effects.length&&!variants.length)fail(path,'沒有可採用的非空規則');
   const status=problems.length?'blocked':'ready';
   if(status==='blocked'&&ready)for(const b of problems)block(b.path,b.why);
   if(status==='ready'){for(const id of local)used.add(id);traceUsed||=localTrace;privateRules.set(key,{rule:r,source});}
   const row={key,kind,sourceScene:r.scene,index:r.index,pageId:kind==='line'?source?.pageId??null:null,pointer:path,status,when:status==='ready'?when:null,effects:status==='ready'?effects:null,toneVariants:status==='ready'?variants:[],blockers:problems};
   bytes+=encoder.encode(JSON.stringify(row)).length;if(bytes>MAX_REPORT){out.complete=false;break;}out.rules.push(row);
  }
  if(!out.complete)break;
 }
 if(selected)for(const k of selected)if(!found.has(k))block('$selection','找不到源規則 '+k);
 if(!out.complete)block('$','報告或規則數超限');
 out.variables=[...allVars.values()].filter(v=>used.has(v.id));out.traceEncoding=traceUsed?{presence:enc.presence,pairs:enc.pairs}:null;
 out.ok=true;out.materializable=out.complete&&out.blockers.length===0&&out.rules.length>0&&out.rules.every(r=>r.status==='ready')&&out.variables.length<=64;
 return {out,privateRules};
}
function preview(input,options={}){return inspect(input,options).out;}
function materialize(source,target,options={}){
 if(options.approved!==true||typeof options.sourceFingerprint!=='string'||typeof options.targetFingerprint!=='string'||!Array.isArray(options.ruleKeys)||!options.ruleKeys.length||!Array.isArray(options.bindings))throw Error('需要作者明確批准、指紋、非空選取與手動綁定');
 const {out,privateRules}=inspect(source,{ruleKeys:options.ruleKeys});
 if(!out.materializable)throw Error('選定規則不完整或受阻，禁止部分採用');
 if(out.source.fingerprint!==options.sourceFingerprint||R.fingerprint(target)!==options.targetFingerprint)throw Error('來源或目標版本變動，重新審閱');
 const v=C.validate(target);if(v.errors.length)throw Error('目標無效：'+v.errors.join('；'));
 const p=clone(target),byKey=new Map(out.rules.map(r=>[r.key,r])),pages=new Map(p.scenes.flatMap(s=>s.pages.map(pg=>[pg.id,pg]))),choices=new Map(p.scenes.flatMap(s=>s.choices.map(ch=>[ch.id,{scene:s,choice:ch}]))),usedKeys=new Set(),usedTargets=new Set(),diff=[];
 if(options.bindings.length!==out.rules.length)throw Error('每條選定規則必須有且僅有一個目標綁定');
 for(const b of options.bindings){
  if(!rec(b)||!byKey.has(b.sourceRuleKey)||usedKeys.has(b.sourceRuleKey))throw Error('來源規則綁定無效或重複');
  const r=byKey.get(b.sourceRuleKey),sourceRule=privateRules.get(r.key);
  if(r.kind==='line'){
   if(!exact(b,['sourceRuleKey','targetPageId'])||!pages.has(b.targetPageId)||usedTargets.has('page:'+b.targetPageId))throw Error('頁綁定無效或重複');
   const pg=pages.get(b.targetPageId);
   if(pg.effects.length||p.events?.some(e=>e.trigger.kind==='page_enter'&&e.trigger.target===pg.id))throw Error('目標頁已有規則或頁事件，禁止覆寫');
   pg.effects=clone(r.effects);usedTargets.add('page:'+pg.id);
   diff.push({sourceKey:r.key,targetPageId:pg.id,before:{effects:[]},after:{effects:clone(pg.effects)}});
  }else{
   if(!exact(b,['sourceRuleKey','targetChoiceId'])||!choices.has(b.targetChoiceId)||usedTargets.has('choice:'+b.targetChoiceId))throw Error('選項綁定無效或重複');
   const {scene,choice:ch}=choices.get(b.targetChoiceId);
   if(ch.when.length||ch.effects.length||own(ch,'interactionWhen')||p.events?.some(e=>e.trigger.kind==='choice'&&e.trigger.target===ch.id))throw Error('目標選項已有規則/事件，禁止覆寫');
   if(r.toneVariants.length){
    if(Object.keys(ch).some(k=>!['id','label','target','when','effects'].includes(k)))throw Error('目標語氣選項含額外資料，不能安全拆分');
    if(options.approveToneLabels!==true)throw Error('語氣版本需要另行批准從本機來源 JSON 採用作者標籤');
    const created=r.toneVariants.map(v=>({
     id:v.actor===null?ch.id:stamp('iwt_tone_choice',[ch.id,r.key,v.actor]),
     label:v.actor===null?sourceRule.source.text:sourceRule.rule.tones.find(t=>t.actor===v.actor).text,
     target:ch.target,when:clone(v.when),effects:clone(r.effects)
    }));
    if(created.some(v=>v.id!==ch.id&&choices.has(v.id))||new Set(created.map(v=>v.id)).size!==created.length)throw Error('語氣選項 ID 碰撞');
    const at=scene.choices.findIndex(c=>c.id===ch.id);scene.choices.splice(at,1,...created);
    for(const n of created)choices.set(n.id,{scene,choice:n});
    diff.push({sourceKey:r.key,targetChoiceId:ch.id,before:{when:[],effects:[]},after:{toneChoices:created.map(c=>({id:c.id,labelFingerprint:R.fingerprint(c.label),when:clone(c.when),effects:clone(c.effects)}))}});
   }else{ch.when=clone(r.when);ch.effects=clone(r.effects);diff.push({sourceKey:r.key,targetChoiceId:ch.id,before:{when:[],effects:[]},after:{when:clone(ch.when),effects:clone(ch.effects)}});}
   usedTargets.add('choice:'+ch.id);
  }
  usedKeys.add(b.sourceRuleKey);
 }
 for(const variable of out.variables){if(p.variables.some(v=>v.id===variable.id))throw Error('產生變數 ID 已存在，禁止覆寫');p.variables.push(clone(variable));}
 const checked=C.validate(p);if(checked.errors.length)throw Error('候選無效：'+checked.errors.join('；'));
 return {format:'uge-iwt-rule-materialization',schemaVersion:1,scope:out.scope,wholeGameEquivalent:false,sourceFingerprint:out.source.fingerprint,targetFingerprint:options.targetFingerprint,candidateFingerprint:R.fingerprint(p),project:p,diff,addedVariables:clone(out.variables),traceEncoding:clone(out.traceEncoding),warnings:['僅選定規則元件；來源故事、其他留痕路線、演出、互動 UI、連貫性與存檔未移植。產生的順序變數為保留編碼，不應由其他作者規則任意寫入。']};
}
return {preview,materialize,decodeTraceOrder,ACTORS};
});
