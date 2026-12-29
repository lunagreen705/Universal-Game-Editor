(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE);if(typeof module==='object')module.exports=api;else root.UGEReview=api;})(globalThis,function(C){
'use strict';
const FORMAT='uge-author-review',APPROVAL='uge-author-approval',VERSION=1,MAX_DEPTH=128,MAX_BYTES=20*1024*1024;
const compare=(a,b)=>a<b?-1:a>b?1:0;
// Canonical JSON: object member order ignored; array order, ES strings, numbers and key absence preserved.
function canonical(value){
 const stack=new Set();function write(v,depth){
  if(depth>MAX_DEPTH)throw Error('審閱資料巢狀過深');
  if(v===null||typeof v==='string'||typeof v==='boolean')return JSON.stringify(v);
  if(typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
  if(!v||typeof v!=='object'||Object.getOwnPropertySymbols(v).length)throw Error('審閱資料必須為 JSON');
  if(stack.has(v))throw Error('審閱資料含循環引用');
  if(!Array.isArray(v)&&![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw Error('審閱資料含非 JSON 物件');
  stack.add(v);let out;
  if(Array.isArray(v)){
   if(Object.keys(v).length!==v.length)throw Error('審閱資料含非 JSON 陣列');
   const items=[];for(let i=0;i<v.length;i++){const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d||!Object.hasOwn(d,'value'))throw Error('審閱資料含空缺或計算欄位');items.push(write(d.value,depth+1));}
   out='['+items.join(',')+']';
  }else{
   const keys=Object.getOwnPropertyNames(v).sort(compare),parts=[];for(const k of keys){const d=Object.getOwnPropertyDescriptor(v,k);if(!d.enumerable||!Object.hasOwn(d,'value'))throw Error('審閱資料含隱藏或計算欄位');parts.push(JSON.stringify(k)+':'+write(d.value,depth+1));}
   out='{'+parts.join(',')+'}';
  }
  stack.delete(v);if(out.length>MAX_BYTES)throw Error('審閱資料超過容量');return out;
 }
 const out=write(value,0);if(new TextEncoder().encode(out).length>MAX_BYTES)throw Error('審閱資料超過容量');return out;
}
const clone=x=>JSON.parse(canonical(x));
// FIPS 180-4 SHA-256, synchronous, for offline browsers (including file://) and Node.
// These fixed constants are the standardized algorithm constants, not project secrets.
const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
function sha256(input){
 const src=new TextEncoder().encode(input),size=Math.ceil((src.length+9)/64)*64,pad=new Uint8Array(size);pad.set(src);pad[src.length]=128;const dv=new DataView(pad.buffer),bits=src.length*8;
 dv.setUint32(size-8,Math.floor(bits/0x100000000));dv.setUint32(size-4,bits>>>0);
 const h=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]),w=new Uint32Array(64),r=(x,n)=>(x>>>n)|(x<<(32-n));
 for(let block=0;block<size;block+=64){for(let i=0;i<16;i++)w[i]=dv.getUint32(block+i*4);for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=((r(a,7)^r(a,18)^(a>>>3))+w[i-16]+(r(b,17)^r(b,19)^(b>>>10))+w[i-7])>>>0;}
  let [a,b,c,d,e,f,g,j]=h;for(let i=0;i<64;i++){const t1=(j+(r(e,6)^r(e,11)^r(e,25))+((e&f)^(~e&g))+K[i]+w[i])>>>0,t2=((r(a,2)^r(a,13)^r(a,22))+((a&b)^(a&c)^(b&c)))>>>0;j=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}
  for(const [i,x] of [a,b,c,d,e,f,g,j].entries())h[i]=(h[i]+x)>>>0;
 }
 return [...h].map(x=>x.toString(16).padStart(8,'0')).join('');
}
const fingerprint=x=>'sha256:'+sha256(canonical(x)),fpPattern=/^sha256:[0-9a-f]{64}$/;
function projectCheck(p,what){
 let safe;try{safe=clone(p);}catch(e){throw Error(what+' 無效：'+e.message);}
 let v;try{v=C.validate(safe);}catch(e){throw Error(what+' 驗證失敗：'+e.message);}
 if(v.errors.length)throw Error(what+' 無效：'+v.errors.join('；'));return safe;
}
const omit=(obj,keys)=>Object.fromEntries(Object.keys(obj).filter(k=>!keys.includes(k)).map(k=>[k,obj[k]]));
function flatten(project){
 const m=new Map();const put=(kind,id,parent,order,fields)=>{const k=kind+'/'+id;if(m.has(k))throw Error('審閱資料有重複識別鍵：'+k);m.set(k,{kind,id,parent,order,fields});};
 put('project',project.id,null,null,omit(project,['id','scenes','characters']));
 project.characters.forEach((c,i)=>put('character',c.id,null,i,omit(c,['id'])));
 project.scenes.forEach((s,i)=>{put('scene',s.id,null,i,omit(s,['id','pages','choices']));s.pages.forEach((p,j)=>put('page',p.id,s.id,j,omit(p,['id'])));s.choices.forEach((c,j)=>put('choice',c.id,s.id,j,omit(c,['id'])));});return m;
}
function compareProjects(a,b){
 const left=flatten(a),right=flatten(b),keys=[...new Set([...left.keys(),...right.keys()])].sort(compare),changes=[];
 for(const k of keys){const x=left.get(k),y=right.get(k);
  if(!x||!y){const v=x||y;changes.push({kind:v.kind,id:v.id,op:x?'remove':'add',before:x||null,after:y||null});continue;}
  const fields=[],fieldKeys=[...new Set([...Object.keys(x.fields),...Object.keys(y.fields)])].sort(compare);
  for(const field of fieldKeys){const hasA=Object.hasOwn(x.fields,field),hasB=Object.hasOwn(y.fields,field);if(hasA===hasB&&(!hasA||canonical(x.fields[field])===canonical(y.fields[field])))continue;fields.push({field,before:hasA?{present:true,value:x.fields[field]}:{present:false},after:hasB?{present:true,value:y.fields[field]}:{present:false}});}
  const moved=x.parent!==y.parent||x.order!==y.order;
  if(fields.length||moved)changes.push({kind:y.kind,id:y.id,op:fields.length?'update':'move',position:moved?{before:{parent:x.parent,order:x.order},after:{parent:y.parent,order:y.order}}:null,fields});
 }
 return changes;
}
function reportSummary(changes){const summary={add:0,remove:0,update:0,move:0};for(const c of changes)summary[c.op]++;return summary;}
const reportData=p=>({format:p.format,version:p.version,projectId:p.projectId,baseFingerprint:p.baseFingerprint,candidateFingerprint:p.candidateFingerprint,changes:p.changes,summary:p.summary});
function prepare(base,candidate){
 base=projectCheck(base,'基準專案');candidate=projectCheck(candidate,'候選專案');
 if(base.id!==candidate.id)throw Error('候選專案 ID 與基準不符');
 const changes=compareProjects(base,candidate),patch={format:FORMAT,version:VERSION,projectId:base.id,baseFingerprint:fingerprint(base),candidateFingerprint:fingerprint(candidate),changes,summary:reportSummary(changes),candidate};
 patch.reportFingerprint=fingerprint(reportData(patch));canonical(patch);return clone(patch);
}
function verifyEnvelope(patch){
 // Check before dereference; never pass unverified content into editor state.
 const p=clone(patch);
 if(!p||p.format!==FORMAT||p.version!==VERSION||typeof p.projectId!=='string'||!fpPattern.test(p.baseFingerprint)||!fpPattern.test(p.candidateFingerprint)||!fpPattern.test(p.reportFingerprint)||!Array.isArray(p.changes)||!p.summary||!p.candidate)throw Error('審閱封包格式無效');
 if(p.candidate.id!==p.projectId||fingerprint(p.candidate)!==p.candidateFingerprint||fingerprint(reportData(p))!==p.reportFingerprint)throw Error('審閱封包指紋不一致');
 return p;
}
function approve(patch,explicitFingerprint){
 const p=verifyEnvelope(patch);if(typeof explicitFingerprint!=='string'||explicitFingerprint!==p.reportFingerprint)throw Error('須由作者明確核准此完整報告指紋');
 if(!p.changes.length)throw Error('沒有需核准的變更');
 return {format:APPROVAL,version:VERSION,projectId:p.projectId,reportFingerprint:p.reportFingerprint,baseFingerprint:p.baseFingerprint,candidateFingerprint:p.candidateFingerprint};
}
function apply(current,patch,approval){
 const p=verifyEnvelope(patch),a=clone(approval),base=projectCheck(current,'目前專案');
 if(base.id!==p.projectId||fingerprint(base)!==p.baseFingerprint)throw Error('目前專案已變更，基準指紋不符；請重新審閱');
 if(!a||a.format!==APPROVAL||a.version!==VERSION||a.projectId!==p.projectId||a.reportFingerprint!==p.reportFingerprint||a.baseFingerprint!==p.baseFingerprint||a.candidateFingerprint!==p.candidateFingerprint)throw Error('缺少或不符合此報告的作者核准');
 const recalculated=prepare(base,p.candidate);
 if(recalculated.reportFingerprint!==p.reportFingerprint||recalculated.candidateFingerprint!==p.candidateFingerprint)throw Error('重新核對差異報告不符；拒絕套用');
 if(!recalculated.changes.length)throw Error('沒有需核准的變更');
 return clone(p.candidate);
}
return {canonical,fingerprint,prepare,approve,apply};
});
