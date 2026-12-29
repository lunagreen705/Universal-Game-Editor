(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./review.js'):root.UGEReview);if(typeof module==='object')module.exports=api;else root.UGELocalization=api;})(globalThis,function(C,R){
'use strict';
const FORMAT='uge-localization-catalog',VERSION=1,compare=(a,b)=>a<b?-1:a>b?1:0,clone=x=>JSON.parse(R.canonical(x));
const validLocale=x=>{if(typeof x!=='string'||!x||x.length>100)throw Error('語系代碼無效');try{const v=Intl.getCanonicalLocales(x);if(v.length===1)return v[0];}catch(_){}throw Error('語系代碼無效：'+x);};
function checked(p){const safe=clone(p);let v;try{v=C.validate(safe);}catch(e){throw Error('專案驗證失敗：'+e.message);}if(v.errors.length)throw Error('專案無效：'+v.errors.join('；'));return safe;}
function sourceMap(p){
 const items=new Map(),push=(kind,entity,field,parent)=>{const key=kind+'/'+entity.id+'/'+field;if(items.has(key))throw Error('重複翻譯鍵：'+key);const source=entity[field];if(typeof source!=='string')throw Error('來源文字無效：'+key);items.set(key,{key,source,sourceFingerprint:R.fingerprint({key,source}),kind,id:entity.id,field,parent,entity});};
 push('project',p,'title',null);
 for(const c of p.characters)push('character',c,'name',null);
 for(const s of p.scenes){push('scene',s,'title',null);for(const page of s.pages)push('page',page,'text',s.id);for(const c of s.choices)push('choice',c,'label',s.id);}
 // Explicit author-facing string allowlist. Never recursively guess at strings
 // in conditions, commands, token dictionaries, stat IDs, or arbitrary tables.
 // Prefixes preserve identity across sibling subsystems even if IDs coincide.
 if(p.rpg!=null){
  for(const [list,kind] of [['stats','stat'],['items','item'],['locations','location'],['skills','skill']])
   for(const entry of p.rpg[list])push('rpg/'+kind,entry,'name',null);
 }
 if(p.interaction!=null){
  for(const [list,kind] of [['tones','tone'],['traces','trace']])
   for(const entry of p.interaction[list])push('interaction/'+kind,entry,'name',null);
  for(const [list,kind] of [['evidence','evidence'],['records','record'],['notes','note']])
   for(const entry of p.interaction[list]){push('interaction/'+kind,entry,'title',null);push('interaction/'+kind,entry,'text',null);}
  for(const dialogue of p.interaction.dialogue)
   for(const variant of dialogue.variants)push('interaction/dialogue-variant',variant,'text',dialogue.page);
 }
 return new Map([...items.entries()].sort(([a],[b])=>compare(a,b)));
}
const sourceFingerprint=items=>R.fingerprint([...items.values()].map(x=>({key:x.key,sourceFingerprint:x.sourceFingerprint})));
function exportCatalog(project,{sourceLocale='zh-TW',targetLocale='en'}={}){
 const p=checked(project),source=validLocale(sourceLocale),target=validLocale(targetLocale);if(source===target)throw Error('來源與目標語系必須不同');
 const items=sourceMap(p),entries=[...items.values()].map(x=>({key:x.key,source:x.source,sourceFingerprint:x.sourceFingerprint,translation:null}));
 return {format:FORMAT,version:VERSION,projectId:p.id,sourceLocale:source,targetLocale:target,sourceFingerprint:sourceFingerprint(items),entries};
}
function validate(project,input){
 const p=checked(project),catalog=clone(input);if(!catalog||catalog.format!==FORMAT||catalog.version!==VERSION||catalog.projectId!==p.id||!Array.isArray(catalog.entries))throw Error('翻譯清冊版本、專案或格式不符');
 const source=validLocale(catalog.sourceLocale),target=validLocale(catalog.targetLocale);if(source===target||catalog.sourceLocale!==source||catalog.targetLocale!==target)throw Error('翻譯清冊語系不符或未正規化');
 const items=sourceMap(p),expected=sourceFingerprint(items);
 if(catalog.sourceFingerprint!==expected)throw Error('來源文字、識別鍵或翻譯範圍已變更；此清冊已過期，請重新匯出');
 const seen=new Set(),byKey=new Map();
 for(const e of catalog.entries){
  if(!e||typeof e.key!=='string'||seen.has(e.key)||!items.has(e.key))throw Error('翻譯鍵不存在或重複：'+String(e?.key));
  seen.add(e.key);const cur=items.get(e.key);if(e.source!==cur.source||e.sourceFingerprint!==cur.sourceFingerprint)throw Error('翻譯來源指紋不符：'+e.key);
  if(!Object.hasOwn(e,'translation')||e.translation!==null&&typeof e.translation!=='string')throw Error('翻譯欄位必須為字串或 null：'+e.key);
  if(e.translation!==null&&cur.source.trim()&&!e.translation.trim())throw Error('不可用空白翻譯覆蓋非空來源：'+e.key);
  byKey.set(e.key,e);
 }
 if(seen.size!==items.size)throw Error('翻譯鍵缺失：'+[...items.keys()].filter(x=>!seen.has(x)).join('、'));
 const missing=[...items.keys()].filter(k=>byKey.get(k).translation===null);
 // Verify the translated values with the same project validator before offering
 // the catalog to an author, even when some entries remain untranslated.
 const candidate=checked(project),candidateItems=sourceMap(candidate);
 for(const [key,e] of byKey)if(e.translation!==null){const item=candidateItems.get(key);item.entity[item.field]=e.translation;}
 checked(candidate);
 const normalized={...catalog,format:FORMAT,version:VERSION,projectId:p.id,sourceLocale:source,targetLocale:target,sourceFingerprint:expected,entries:[...items.keys()].map(k=>byKey.get(k))};
 return {catalog:normalized,translated:items.size-missing.length,untranslated:missing};
}
function importCatalog(project,input){return validate(project,input);}
function apply(project,input,{allowIncomplete=false}={}){
 const report=validate(project,input);if(report.untranslated.length&&allowIncomplete!==true)throw Error('尚有未翻譯的欄位：'+report.untranslated.join('、'));
 const out=checked(project),items=sourceMap(out);for(const e of report.catalog.entries)if(e.translation!==null){const item=items.get(e.key);item.entity[item.field]=e.translation;}
 return checked(out);
}
return {exportCatalog,importCatalog,apply};
});
