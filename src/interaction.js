/* Engine-neutral narrative interaction rules. No inferred player identity or external data. */
(function(root,f){const api=f();api.portableRuntime=f;if(typeof module==='object')module.exports=api;else root.UGEInteraction=api;})(globalThis,function portableRuntime(){
'use strict';
const MAX_LIST=512,MAX_RULES=64,MAX_TEXT=16000,MAX_AGGREGATE=2*1024*1024,MAX_QUERY_LOG=50,MAX_JOURNAL=256,MAX_JOURNAL_TEXT=4096;
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const has=(x,k)=>rec(x)&&Object.hasOwn(x,k);
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const str=(x,max=MAX_TEXT,empty=false)=>typeof x==='string'&&x.length<=max&&(empty||x.trim().length>0)&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(x);
const exact=(x,keys)=>rec(x)&&Object.keys(x).length===keys.length&&keys.every(k=>has(x,k));
const clone=x=>JSON.parse(JSON.stringify(x));
const clamp=n=>Math.max(-100,Math.min(100,n));
const empty=()=>({flags:[],tones:[],traces:[],evidence:[],records:[],notes:[],dialogue:[]});
const sets=['flags','tones','traces','evidence','records','notes'];
const signature={flags:['id','initial'],tones:['id','name','initial'],traces:['id','name','character','when','effects'],evidence:['id','title','text','initiallyRevealed','revealWhen','collectWhen'],records:['id','title','text','tokens','when','effects'],notes:['id','title','text','initiallyUnlocked','when']};
function token(x){
 if(typeof x!=='string'||x.length>128)return null;
 const s=x.normalize('NFKC').toLowerCase();
 return s.length<=64&&/^[\p{L}\p{N}][\p{L}\p{M}\p{N}_.-]*$/u.test(s)?s:null;
}
function parseQuery(x){
 if(typeof x!=='string'||x.length>512||!x.trim()||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x))throw Error('terminal query must contain controlled search tokens');
 const parts=x.trim().split(/\s+/u).map(token);if(parts.some(v=>v===null)||parts.length>8)throw Error('terminal query requires 1–8 controlled letter/number tokens');
 return [...new Set(parts)];
}
function indices(p){
 const ix={};for(const name of sets)ix[name]=new Map((Array.isArray(p?.interaction?.[name])&&p.interaction[name].length<=MAX_LIST?p.interaction[name]:[]).filter(x=>rec(x)&&id(x.id)).map(x=>[x.id,x]));
 ix.pages=new Map();ix.duplicatePages=new Set();
 let pages=0;outer:for(const scene of Array.isArray(p?.scenes)?p.scenes:[])for(const pg of Array.isArray(scene?.pages)?scene.pages:[]){if(++pages>100000){ix.tooManyPages=true;break outer;}if(rec(pg)&&id(pg.id)){if(ix.pages.has(pg.id))ix.duplicatePages.add(pg.id);ix.pages.set(pg.id,pg);}}
 ix.tooManyCharacters=Array.isArray(p?.characters)&&p.characters.length>10000;
 ix.characters=new Set((Array.isArray(p?.characters)&&!ix.tooManyCharacters?p.characters:[]).filter(rec).map(x=>x.id));return ix;
}
const compare=(a,op,b)=>op==='eq'?a===b:op==='ne'?a!==b:op==='lt'?a<b:op==='lte'?a<=b:op==='gt'?a>b:a>=b;
function conditionsValid(list,where,ix,err){
 if(!Array.isArray(list)||list.length>MAX_RULES){err(where,'expected bounded condition array');return;}
 for(const c of list){
  let good=false;
  switch(c?.kind){
   case 'flag':good=exact(c,['kind','flag','value'])&&ix.flags.has(c.flag)&&typeof c.value==='boolean';break;
   case 'trace':good=exact(c,['kind','trace','present'])&&ix.traces.has(c.trace)&&typeof c.present==='boolean';break;
   case 'trace_order':good=exact(c,['kind','traces','mode'])&&Array.isArray(c.traces)&&c.traces.length>0&&c.traces.length<=MAX_RULES&&new Set(c.traces).size===c.traces.length&&c.traces.every(x=>ix.traces.has(x))&&['subsequence','prefix','exact'].includes(c.mode);break;
   case 'evidence':good=exact(c,['kind','evidence','status'])&&ix.evidence.has(c.evidence)&&['hidden','revealed','collected'].includes(c.status);break;
   case 'record':good=exact(c,['kind','record','read'])&&ix.records.has(c.record)&&typeof c.read==='boolean';break;
   case 'note':good=exact(c,['kind','note','unlocked'])&&ix.notes.has(c.note)&&typeof c.unlocked==='boolean';break;
   case 'tone':good=exact(c,['kind','tone','op','value'])&&ix.tones.has(c.tone)&&['eq','ne','lt','lte','gt','gte'].includes(c.op)&&integer(c.value,-100,100);break;
  }if(!good)err(where,'invalid condition or reference');
 }
}
const actionFields={trace_add:['trace'],set_flag:['flag','value'],reveal_evidence:['evidence'],collect_evidence:['evidence'],search:['query'],read_record:['record'],unlock_note:['note'],write_note:['note','title','text'],revise_note:['note','title','text']};
const recordEffects=['set_flag','reveal_evidence','collect_evidence','unlock_note'];
function actionShape(a,ix){
 if(!rec(a)||typeof a.type!=='string'||!has(actionFields,a.type)||!exact(a,['type',...actionFields[a.type]]))return false;
 switch(a.type){
  case 'trace_add':return ix.traces.has(a.trace);
  case 'set_flag':return ix.flags.has(a.flag)&&typeof a.value==='boolean';
  case 'reveal_evidence':case 'collect_evidence':return ix.evidence.has(a.evidence);
  case 'search':try{parseQuery(a.query);return true;}catch{return false;}
  case 'read_record':return ix.records.has(a.record);
  case 'unlock_note':return ix.notes.has(a.note);
  case 'write_note':case 'revise_note':return id(a.note)&&str(a.title,256)&&str(a.text,MAX_JOURNAL_TEXT);
 }
 return false;
}
// Static event/choice binding checks share the same shape/reference contract.
 // This avoids interpreting authored rule lists merely to test their syntax.
function bindingValidator(p){
 const enabled=rec(p?.interaction),ix=enabled?indices(p):null;
 return {
  conditions(list){
   if(!enabled)return ['narrative interaction must be enabled'];
   const errors=[];conditionsValid(list,'interaction conditions',ix,(where,why)=>errors.push(where+': '+why));return errors;
  },
  actions(list){
   if(!enabled)return ['narrative interaction must be enabled'];
   if(!Array.isArray(list)||list.length>MAX_RULES)return ['interaction actions: expected bounded action array'];
   const errors=[];for(const [i,a] of list.entries())if(!actionShape(a,ix))errors.push('interaction action '+(i+1)+': invalid action or reference');return errors;
  }
 };
}
function validate(p){
 const errors=[],warnings=[],err=(where,why)=>errors.push(where+': '+why);
 if(p?.interaction===undefined||p.interaction===null)return {errors,warnings};
 const c=p.interaction;if(!exact(c,[...sets,'dialogue']))return {errors:['interaction: invalid or unknown fields'],warnings};
 if(!id(p.id))err('interaction','project ID invalid');
 const ix=indices(p);if(ix.tooManyPages||ix.tooManyCharacters)err('interaction','project page or character reference index exceeds limit');let total=0;const countText=(x,m=MAX_TEXT,blank=false)=>{if(!str(x,m,blank))return false;total+=x.length;return true;};
 for(const name of sets){
  const xs=c[name],seen=new Set();
  if(!Array.isArray(xs)||xs.length>MAX_LIST){err(name,'expected bounded array');continue;}
  for(const x of xs){
   if(!exact(x,signature[name])||!id(x.id)||seen.has(x.id)){err(name,'invalid structure, duplicate or invalid ID');continue;}seen.add(x.id);
   const where=name+'/'+x.id;
   switch(name){
    case 'flags':if(typeof x.initial!=='boolean')err(where,'expected boolean initial value');break;
    case 'tones':if(!countText(x.name,256)||!integer(x.initial,-100,100))err(where,'invalid tone name or initial score');break;
    case 'traces':
     if(!countText(x.name,256)||x.character!==null&&!ix.characters.has(x.character))err(where,'invalid trace name or character reference');
     conditionsValid(x.when,where+'/when',ix,err);
     if(!Array.isArray(x.effects)||x.effects.length>MAX_RULES)err(where,'expected bounded tone effects');
     else for(const a of x.effects)if(!exact(a,['tone','op','value'])||!ix.tones.has(a.tone)||!['set','add'].includes(a.op)||!integer(a.value,-100,100))err(where,'invalid tone effect');
     break;
    case 'evidence':
     if(!countText(x.title,256)||!countText(x.text)||typeof x.initiallyRevealed!=='boolean')err(where,'invalid evidence fields');
     conditionsValid(x.revealWhen,where+'/revealWhen',ix,err);conditionsValid(x.collectWhen,where+'/collectWhen',ix,err);break;
    case 'notes':
     if(!countText(x.title,256)||!countText(x.text)||typeof x.initiallyUnlocked!=='boolean')err(where,'invalid authored note fields');
     conditionsValid(x.when,where+'/when',ix,err);break;
    case 'records':{
     if(!countText(x.title,256)||!countText(x.text))err(where,'invalid terminal text');
     if(!Array.isArray(x.tokens)||!x.tokens.length||x.tokens.length>MAX_RULES)err(where,'expected 1–64 controlled tokens');
     else{const normalized=x.tokens.map(token);if(normalized.includes(null)||new Set(normalized).size!==normalized.length)err(where,'invalid or duplicate terminal token');}
     conditionsValid(x.when,where+'/when',ix,err);
     if(!Array.isArray(x.effects)||x.effects.length>MAX_RULES)err(where,'expected bounded read effects');
     else for(const a of x.effects)if(!recordEffects.includes(a?.type)||!actionShape(a,ix))err(where,'invalid record read effect');
     break;
    }
   }
  }
 }
 if(!Array.isArray(c.dialogue)||c.dialogue.length>MAX_LIST)err('dialogue','expected bounded dialogue list');
 else{
  const pages=new Set(),variants=new Set();
  for(const d of c.dialogue){
   if(!exact(d,['page','variants'])||!ix.pages.has(d.page)||typeof ix.pages.get(d.page)?.text!=='string'||ix.duplicatePages.has(d.page)||pages.has(d.page)||!Array.isArray(d.variants)||!d.variants.length||d.variants.length>MAX_RULES){err('dialogue','invalid or duplicate page or variant list');continue;}
   pages.add(d.page);
   for(const [i,v] of d.variants.entries()){
    const where='dialogue/'+d.page+'/'+(i+1);
    if(!exact(v,['id','tone','text','when'])||!id(v.id)||variants.has(v.id)||v.tone!==null&&!ix.tones.has(v.tone)||!countText(v.text,MAX_TEXT,true)){err(where,'invalid or duplicate dialogue variant');continue;}
    variants.add(v.id);conditionsValid(v.when,where+'/when',ix,err);
    if(i<d.variants.length-1&&Array.isArray(v.when)&&!v.when.length)warnings.push(where+': unconditional first-match variant shadows later variants');
   }
  }
 }
 if(total>MAX_AGGREGATE)err('interaction','aggregate authored text exceeds limit');
 return {errors,warnings};
}
function required(p){
 const v=validate(p);if(v.errors.length)throw Error(v.errors.join('; '));if(!p?.interaction)throw Error('narrative interaction configuration not enabled');return indices(p);
}
function initial(p){
 required(p);const c=p.interaction;
 return {format:'uge-interaction-state',schemaVersion:1,projectId:p.id,flags:Object.fromEntries(c.flags.map(f=>[f.id,f.initial])),traceOrder:[],revealed:c.evidence.filter(x=>x.initiallyRevealed).map(x=>x.id),collected:[],foundRecords:[],readRecords:[],unlockedNotes:c.notes.filter(x=>x.initiallyUnlocked).map(x=>x.id),queries:[],journal:[]};
}
const stateFields=['format','schemaVersion','projectId','flags','traceOrder','revealed','collected','foundRecords','readRecords','unlockedNotes','queries','journal'];
function stateValidation(p,s,ix){
 const errors=[],warnings=[],err=x=>errors.push(x);
 if(!exact(s,stateFields)||s.format!=='uge-interaction-state'||s.schemaVersion!==1||s.projectId!==p.id||!rec(s.flags))return {errors:['invalid interaction state header'],warnings};
 if(Object.keys(s.flags).length!==ix.flags.size||Object.entries(s.flags).some(([k,v])=>!ix.flags.has(k)||typeof v!=='boolean'))err('invalid interaction flag snapshot');
 function unique(list,ref,label){
  if(!Array.isArray(list)||list.length>MAX_LIST||new Set(list).size!==list.length||list.some(x=>!ref.has(x))){err('invalid '+label+' snapshot');return false;}return true;
 }
 unique(s.traceOrder,ix.traces,'trace order');
 const revealedOK=unique(s.revealed,ix.evidence,'revealed evidence'),collectedOK=unique(s.collected,ix.evidence,'collected evidence');
 if(revealedOK&&collectedOK&&s.collected.some(x=>!s.revealed.includes(x)))err('collected evidence must be revealed');
 const foundOK=unique(s.foundRecords,ix.records,'found records'),readOK=unique(s.readRecords,ix.records,'read records');
 if(foundOK&&readOK&&s.readRecords.some(x=>!s.foundRecords.includes(x)))err('read records must be found');
 unique(s.unlockedNotes,ix.notes,'unlocked notes');
 if(!Array.isArray(s.queries)||s.queries.length>MAX_QUERY_LOG)err('invalid terminal query log');
 else for(const q of s.queries){
  if(!exact(q,['tokens','records'])||!Array.isArray(q.tokens)||!q.tokens.length||q.tokens.length>8||new Set(q.tokens).size!==q.tokens.length||q.tokens.some(t=>token(t)!==t||typeof t!=='string')||!unique(q.records,ix.records,'query result')||foundOK&&q.records.some(x=>!s.foundRecords.includes(x)))err('invalid terminal query log entry');
 }
 if(!Array.isArray(s.journal)||s.journal.length>MAX_JOURNAL)err('invalid personal journal snapshot');
 else{const ids=new Set();for(const n of s.journal){if(!exact(n,['id','title','text'])||!id(n.id)||ids.has(n.id)||!str(n.title,256)||!str(n.text,MAX_JOURNAL_TEXT))err('invalid personal journal entry');else ids.add(n.id);}}
 return {errors,warnings};
}
function validateState(p,s){
 const v=validate(p);if(v.errors.length||!p?.interaction)return {errors:[...v.errors,...(!p?.interaction?['interaction disabled']:[])],warnings:v.warnings};
 return stateValidation(p,s,indices(p));
}
function requireState(p,s){const ix=required(p),v=stateValidation(p,s,ix);if(v.errors.length)throw Error(v.errors.join('; '));return ix;}
function scoresInternal(p,s,ix){
 const scores=Object.fromEntries(p.interaction.tones.map(x=>[x.id,x.initial]));
 for(const key of s.traceOrder)for(const a of ix.traces.get(key).effects)scores[a.tone]=clamp(a.op==='set'?a.value:scores[a.tone]+a.value);
 return scores;
}
function toneScores(p,s){return scoresInternal(p,s,requireState(p,s));}
function ordered(order,expected,mode){
 if(mode==='exact')return order.length===expected.length&&expected.every((x,i)=>x===order[i]);
 if(mode==='prefix')return expected.every((x,i)=>x===order[i]);
 let at=0;for(const x of order)if(x===expected[at])at++;return at===expected.length;
}
function matchesInternal(p,s,conditions,ix){
 let scores;
 return conditions.every(c=>{
  switch(c.kind){
   case 'flag':return s.flags[c.flag]===c.value;
   case 'trace':return s.traceOrder.includes(c.trace)===c.present;
   case 'trace_order':return ordered(s.traceOrder,c.traces,c.mode);
   case 'evidence':return c.status==='hidden'?!s.revealed.includes(c.evidence):c.status==='collected'?s.collected.includes(c.evidence):s.revealed.includes(c.evidence);
   case 'record':return s.readRecords.includes(c.record)===c.read;
   case 'note':return s.unlockedNotes.includes(c.note)===c.unlocked;
   case 'tone':scores??=scoresInternal(p,s,ix);return compare(scores[c.tone],c.op,c.value);
   default:return false;
  }
 });
}
function matches(p,s,conditions){const ix=requireState(p,s),errors=[];conditionsValid(conditions,'conditions',ix,(where,why)=>errors.push(where+': '+why));if(errors.length)throw Error(errors.join('; '));return matchesInternal(p,s,conditions,ix);}
function resolveDialogue(p,s,pageId){
 const ix=requireState(p,s),pg=ix.pages.get(pageId);if(!pg||ix.duplicatePages.has(pageId)||typeof pg.text!=='string'||pg.speaker!=null&&!ix.characters.has(pg.speaker))throw Error('unknown or invalid dialogue page');
 const d=p.interaction.dialogue.find(x=>x.page===pageId),v=d?.variants.find(x=>matchesInternal(p,s,x.when,ix));
 return {page:pg.id,speaker:pg.speaker??null,text:v?v.text:pg.text,tone:v?v.tone:null,variant:v?v.id:null};
}
function queryInternal(p,s,text,ix){
 const tokens=parseQuery(text),results=[];
 for(const r of p.interaction.records){
  if(!s.readRecords.includes(r.id)&&!matchesInternal(p,s,r.when,ix))continue;
  const available=new Set(r.tokens.map(token));
  if(tokens.every(k=>available.has(k)))results.push({id:r.id,title:r.title,read:s.readRecords.includes(r.id)});
 }
 return {tokens,results};
}
function query(p,s,text){return queryInternal(p,s,text,requireState(p,s));}
function view(p,s){
 const ix=requireState(p,s);
 return {traceOrder:s.traceOrder.map(key=>{const t=ix.traces.get(key);return {id:t.id,name:t.name,character:t.character};}),toneScores:scoresInternal(p,s,ix),
  evidence:s.revealed.map(key=>{const x=ix.evidence.get(key);return {id:x.id,title:x.title,text:x.text,collected:s.collected.includes(key)};}),
  records:s.foundRecords.map(key=>{const x=ix.records.get(key),read=s.readRecords.includes(key);return {id:x.id,title:x.title,read,...(read?{text:x.text}:{})};}),
  notes:s.unlockedNotes.map(key=>{const x=ix.notes.get(key);return {id:x.id,title:x.title,text:x.text};}),journal:clone(s.journal),queries:clone(s.queries)};
}
function apply(p,state,a){
 const ix=requireState(p,state);if(!actionShape(a,ix))throw Error('unsupported or invalid narrative interaction action');
 const s=clone(state),result={type:a.type};
 function gate(c,where){if(!matchesInternal(p,s,c,ix))throw Error(where+' conditions not met');}
 function addTo(list,key){if(list.includes(key))return false;list.push(key);return true;}
 function reveal(key){if(s.revealed.includes(key))return false;gate(ix.evidence.get(key).revealWhen,'evidence reveal');return addTo(s.revealed,key);}
 function collect(key){if(s.collected.includes(key))return false;if(!s.revealed.includes(key))throw Error('evidence must be revealed before collection');gate(ix.evidence.get(key).collectWhen,'evidence collection');return addTo(s.collected,key);}
 function unlock(key){if(s.unlockedNotes.includes(key))return false;gate(ix.notes.get(key).when,'note unlock');return addTo(s.unlockedNotes,key);}
 function effect(x){
  switch(x.type){
   case 'set_flag':s.flags[x.flag]=x.value;break;
   case 'reveal_evidence':reveal(x.evidence);break;
   case 'collect_evidence':collect(x.evidence);break;
   case 'unlock_note':unlock(x.note);break;
   default:throw Error('unsupported record read effect');
  }
 }
 switch(a.type){
  case 'trace_add':{
   const t=ix.traces.get(a.trace);let added=false;
   if(!s.traceOrder.includes(t.id)){gate(t.when,'trace acquisition');added=addTo(s.traceOrder,t.id);}
   Object.assign(result,{trace:t.id,added,toneScores:scoresInternal(p,s,ix)});break;
  }
  case 'set_flag':effect(a);Object.assign(result,{flag:a.flag,value:a.value});break;
  case 'reveal_evidence':Object.assign(result,{evidence:a.evidence,added:reveal(a.evidence)});break;
  case 'collect_evidence':Object.assign(result,{evidence:a.evidence,added:collect(a.evidence)});break;
  case 'unlock_note':Object.assign(result,{note:a.note,added:unlock(a.note)});break;
  case 'search':{
   const q=queryInternal(p,s,a.query,ix),records=q.results.map(x=>x.id);
   for(const key of records)addTo(s.foundRecords,key);
   s.queries.push({tokens:q.tokens,records});if(s.queries.length>MAX_QUERY_LOG)s.queries.shift();
   Object.assign(result,q);break;
  }
  case 'read_record':{
   const r=ix.records.get(a.record);if(!s.foundRecords.includes(r.id))throw Error('terminal record must first be found by search');
   const changed=!s.readRecords.includes(r.id);
   if(changed){gate(r.when,'terminal record access');s.readRecords.push(r.id);for(const x of r.effects)effect(x);}
   Object.assign(result,{record:r.id,title:r.title,text:r.text,firstRead:changed});break;
  }
  case 'write_note':{
   if(s.journal.length>=MAX_JOURNAL||s.journal.some(x=>x.id===a.note))throw Error('personal note limit or duplicate note ID');
   s.journal.push({id:a.note,title:a.title,text:a.text});result.note=a.note;break;
  }
  case 'revise_note':{
   const i=s.journal.findIndex(x=>x.id===a.note);if(i<0)throw Error('unknown personal note');
   s.journal[i]={id:a.note,title:a.title,text:a.text};result.note=a.note;break;
  }
 }
 const v=stateValidation(p,s,ix);if(v.errors.length)throw Error(v.errors.join('; '));return {state:s,result};
}
return {empty,validate,bindingValidator,initial,validateState,apply,matches,toneScores,resolveDialogue,query,view,parseQuery,MAX_QUERY_LOG,MAX_JOURNAL};
});
