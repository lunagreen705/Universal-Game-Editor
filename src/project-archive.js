/* Local author archive: exact bytes selected by the author, no filesystem/network access. */
(function(root,f){const n=typeof module==='object',api=f(n?require('./core.js'):root.UGE,n?require('./review.js'):root.UGEReview,n?require('./direction.js'):root.UGEDirection,n?require('./package.js'):root.UGEPackage,n?require('node:crypto').webcrypto:root.crypto);if(n)module.exports=api;else root.UGEProjectArchive=api;})(globalThis,function(C,R,D,Z,crypto){
'use strict';
const FORMAT='uge-project-archive',VERSION=1,ENC=new TextEncoder(),DEC=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const limits=Object.freeze({archive:64*1024*1024,project:2*1024*1024,manifest:512*1024,media:16*1024*1024,files:256});
const fail=m=>{throw Error(m);},compare=(a,b)=>a<b?-1:a>b?1:0,fold=p=>p.normalize('NFC').toLowerCase(),equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const record=x=>x&&typeof x==='object'&&!Array.isArray(x),exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const data=x=>x instanceof Uint8Array?x:x instanceof ArrayBuffer?new Uint8Array(x):fail('必須提供本機位元組');
const validSize=(n,max)=>Number.isSafeInteger(n)&&n>0&&n<=max;
function projectBytes(p){const b=ENC.encode(R.canonical(p));if(!validSize(b.length,limits.project))fail('專案 JSON 超過 2 MiB');const copy=JSON.parse(DEC.decode(b)),v=C.validate(copy);if(v.errors.length)fail('專案無效：'+v.errors.join('；'));return {project:copy,bytes:b};}
function parseCanonical(bytes,max){if(!validSize(bytes.length,max))fail('JSON 大小無效');try{const s=DEC.decode(bytes),p=JSON.parse(s);if(R.canonical(p)!==s)fail('JSON 非本封包標準形式（重複鍵／編碼／排序）');return p;}catch(e){fail('封包 JSON 無效：'+e.message);}}
async function digest(bytes){if(!crypto?.subtle)fail('目前環境缺少安全 SHA-256；請使用支援的離線瀏覽器');return 'sha256:'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');}
function rows(project){
 const counts=new Map(),usage=new Map();
 const use=(id,label)=>{if(typeof id==='string'){const list=usage.get(id)||[];list.push(label);usage.set(id,list);}};
 for(const a of project.assets)if(a.path)counts.set(fold(a.path),(counts.get(fold(a.path))||0)+1);
 for(const scene of project.scenes)for(const page of scene.pages)for(const cue of page.cues)if(cue.type==='sprite.set'||cue.type==='audio.play')use(cue.asset,scene.id+'/'+page.id+'/'+cue.id);
 for(const t of project.tables)for(const col of t.columns)if(col.type==='asset')for(const r of t.rows)use(r.values[col.id],t.id+'/'+r.id+'/'+col.id);
 for(const p of (Array.isArray(project.characterComponents?.profiles)?project.characterComponents.profiles:[]))for(const c of (Array.isArray(p?.components)?p.components:[]))for(const v of (Array.isArray(c?.variants)?c.variants:[]))use(v?.asset,'characterComponents/'+p.character+'/'+c.slot+'/'+v?.id);
 return project.assets.map(a=>{
  let reason=null;if(a.status!=='approved')reason='未核准';else if(!['image','audio'].includes(a.kind))reason='非圖片／音訊';else if(!D.safeMediaPath(a.path,a.kind)||!Z.safe('media/'+a.path))reason='路徑／格式不支援';else if(counts.get(fold(a.path))!==1)reason='素材清冊路徑碰撞';
  return {id:a.id,name:a.name,path:a.path,kind:a.kind,status:a.status,eligible:reason===null,reason,references:(usage.get(a.id)||[]).sort(compare)};
 }).sort((a,b)=>compare(a.id,b.id));
}
function inspect(p){const {project}=projectBytes(p);return {projectId:project.id,title:project.title,projectFingerprint:R.fingerprint(project),assets:rows(project)};}
function mediaEntry(row,b){if(!row?.eligible)fail('非可封裝核准素材：'+(row?.id||'?'));if(!validSize(b.length,limits.media))fail('素材為空或超過 16 MiB：'+row.id);if(!D.signatureMatches(row.path,b.subarray(0,32)))fail('素材檔頭和副檔名不符：'+row.id);return {id:row.id,path:row.path,kind:row.kind,file:'media/'+row.path,size:b.length};}
async function pack(p,selection){
 const {project,bytes}=projectBytes(p),all=new Map(rows(project).map(x=>[x.id,x]));
 if(!Array.isArray(selection)||selection.length>limits.files)fail('選取素材數量無效或超過 256');
 let total=bytes.length;const picked=new Set(),media=[],files=Object.create(null);files['project.json']=bytes;
 // Copy all selected bytes before emitting async digest results to prevent mutation.
 for(const s of selection){if(!exact(s,['id','bytes'])||picked.has(s.id))fail('重複或無效素材選擇');picked.add(s.id);const b=data(s.bytes);if((total+=b.length)>limits.archive)fail('封包超過 64 MiB');const row=all.get(s.id),e=mediaEntry(row,b),copy=Uint8Array.from(b);files[e.file]=copy;media.push(e);}
 media.sort((a,b)=>compare(a.id,b.id));
 const manifest={format:FORMAT,version:VERSION,project:{file:'project.json',id:project.id,size:bytes.length,sha256:await digest(bytes)},media:[]};
 for(const m of media)manifest.media.push({...m,sha256:await digest(files[m.file])});
 const mb=ENC.encode(R.canonical(manifest));if(!validSize(mb.length,limits.manifest))fail('清單超限');files['manifest.json']=mb;
 const archive=Z.zip(files);if(archive.length>limits.archive)fail('ZIP 超過 64 MiB');return archive;
}
// Strict profile of UGEPackage ZIP32 STORE: no compression, extras, comments, descriptors,
// directory/symlink entries, ZIP64, or orphan bytes. No arbitrary ZIP extraction.
function readStore(input){
 const b=data(input);if(b.length<22||b.length>limits.archive)fail('ZIP 大小無效');const v=new DataView(b.buffer,b.byteOffset,b.byteLength),u16=o=>v.getUint16(o,true),u32=o=>v.getUint32(o,true);
 const e=b.length-22,count=u16(e+10),size=u32(e+12),start=u32(e+16);
 if(u32(e)!==0x06054b50||u16(e+4)||u16(e+6)||u16(e+8)!==count||u16(e+20)||count<2||count>limits.files+2||start+size!==e)fail('ZIP 結尾或規格不符');
 const files=new Map(),names=new Set(),ranges=[];let q=start;
 for(let i=0;i<count;i++){
  if(q+46>e||u32(q)!==0x02014b50||u16(q+4)!==20||u16(q+6)!==20||u16(q+8)!==0x800||u16(q+10)||u16(q+30)||u16(q+32)||u16(q+34)||u16(q+36)||u32(q+38))fail('ZIP 中央目錄或格式不符');
  const crc=u32(q+16),n=u32(q+20),nl=u16(q+28),o=u32(q+42),end=q+46+nl;
  if(!nl||end>e||n!==u32(q+24)||!validSize(n,limits.media)||o+30>start||u32(o)!==0x04034b50||u16(o+4)!==20||u16(o+6)!==0x800||u16(o+8)||u16(o+10)!==u16(q+12)||u16(o+12)!==u16(q+14)||u32(o+14)!==crc||u32(o+18)!==n||u32(o+22)!==n||u16(o+26)!==nl||u16(o+28))fail('ZIP 本機檔頭或長度不符');
  const first=o+30+nl,last=first+n,nb=b.subarray(q+46,end);if(last>start||!equal(nb,b.subarray(o+30,first)))fail('ZIP 本機檔名或資料超界');
  const name=DEC.decode(nb),f=fold(name);if(!Z.safe(name)||!equal(ENC.encode(name),nb)||names.has(f))fail('ZIP 路徑不安全或重複');
  const bytes=b.subarray(first,last);if(Z.crc32(bytes)!==crc)fail('ZIP CRC 不符：'+name);names.add(f);files.set(name,bytes);ranges.push([o,last]);q=end;
 }
 if(q!==e)fail('ZIP 中央目錄長度不符');
 ranges.sort((a,b)=>a[0]-b[0]);let cursor=0;for(const [from,to] of ranges){if(from!==cursor)fail('ZIP 記錄重疊或有未宣告資料');cursor=to;}if(cursor!==start)fail('ZIP 資料與目錄不符');
 for(const f of names){const parts=f.split('/');for(let i=1;i<parts.length;i++)if(names.has(parts.slice(0,i).join('/')))fail('ZIP 檔案與目錄衝突');}
 return files;
}
const hashPattern=/^sha256:[a-f0-9]{64}$/;
async function unpack(input){
 const original=data(input);if(original.length>limits.archive)fail('封包超過 64 MiB');const files=readStore(Uint8Array.from(original)),mb=files.get('manifest.json'),pb=files.get('project.json');
 if(!mb||!pb)fail('缺少 manifest.json 或 project.json');const m=parseCanonical(mb,limits.manifest),raw=parseCanonical(pb,limits.project),{project}=projectBytes(raw);
 if(!exact(m,['format','version','project','media'])||m.format!==FORMAT||m.version!==VERSION||!exact(m.project,['file','id','size','sha256'])||m.project.file!=='project.json'||m.project.id!==project.id||m.project.size!==pb.length||!hashPattern.test(m.project.sha256)||!Array.isArray(m.media)||m.media.length>limits.files||files.size!==m.media.length+2)fail('封包清單格式不符');
 if(await digest(pb)!==m.project.sha256)fail('專案 SHA-256 不符');
 const all=new Map(rows(project).map(x=>[x.id,x])),seen=new Set(),paths=new Set(),out=[];let prev='';
 for(const a of m.media){
  if(!exact(a,['id','path','kind','file','size','sha256'])||typeof a.id!=='string'||a.id<=prev||seen.has(a.id)||paths.has(a.file)||!hashPattern.test(a.sha256))fail('素材清單欄位無效或重複');
  prev=a.id;seen.add(a.id);paths.add(a.file);const b=files.get(a.file);if(!b)fail('封包缺少素材：'+a.id);
  const e=mediaEntry(all.get(a.id),b);for(const k of Object.keys(e))if(e[k]!==a[k])fail('素材清單和專案參照不一致：'+a.id);
  if(await digest(b)!==a.sha256)fail('素材 SHA-256 不符：'+a.id);out.push({id:a.id,path:a.path,kind:a.kind,bytes:Uint8Array.from(b)});
 }
 return {project,manifest:m,media:out,missing:[...all.values()].filter(x=>x.eligible&&!seen.has(x.id)),excluded:[...all.values()].filter(x=>!x.eligible)};
}
return {inspect,pack,unpack,limits};
});
