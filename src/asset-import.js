/* Read-only folder inventory and explicit draft asset adoption. */
(function(root,f){const api=f(typeof module==='object'?require('./catalog.js'):root.UGECatalog,typeof module==='object'?require('./direction.js'):root.UGEDirection);if(typeof module==='object')module.exports=api;else root.UGEAssetImport=api;})(globalThis,function(C,D){
'use strict';
const kindFor=p=>{const ext=p.toLowerCase().split('.').pop();return ['png','jpg','jpeg','webp','gif','avif'].includes(ext)?'image':['wav','ogg','mp3','m4a','flac'].includes(ext)?'audio':['webm','mp4'].includes(ext)?'video':['ttf','otf','woff','woff2'].includes(ext)?'font':['json','csv','txt','md'].includes(ext)?'data':null;};
const canonical=p=>p.normalize('NFC').toLowerCase();
const safe=p=>C.safePath(p)&&!/[<>|"*%\x7f]/.test(p)&&p.split('/').every(s=>s===s.trim()&&!s.endsWith('.')&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(s));
function inspect(project,descriptors){
 if(!project||!Array.isArray(project.assets)||!Array.isArray(descriptors)||descriptors.length>20000)throw Error('素材資料夾或清冊格式超限／無效');
 const known=new Map(),collisions=[],ignored=[],candidates=[],existing=[],missing=[],pathCount=new Map();
 for(const a of project.assets){if(typeof a.path!=='string'||!a.path)continue;const k=canonical(a.path);if(known.has(k))collisions.push({path:a.path,reason:'清冊中已有大小寫或正規化碰撞'});else known.set(k,a);}
 for(const f of descriptors){if(typeof f?.path!=='string'||!safe(f.path)||!Number.isSafeInteger(f.size)||f.size<0){ignored.push({path:String(f?.path||''),reason:'無效路徑或檔案大小'});continue;}const k=canonical(f.path);pathCount.set(k,(pathCount.get(k)||0)+1);}
 for(const f of descriptors){if(!f||typeof f.path!=='string'||!safe(f.path)||!Number.isSafeInteger(f.size)||f.size<0)continue;const k=canonical(f.path),a=known.get(k);
  if(pathCount.get(k)>1){collisions.push({path:f.path,reason:'資料夾大小寫／正規化路徑重複'});continue;}
  if(a){existing.push({id:a.id,path:f.path,exact:a.path===f.path,kind:a.kind,status:a.status,size:f.size});if(a.path!==f.path)collisions.push({path:f.path,reason:'現有清冊路徑大小寫／正規化不一致'});continue;}
  const kind=kindFor(f.path);if(!kind||f.size===0||f.size>100*1024*1024||(['image','audio'].includes(kind)&&!D.safeMediaPath(f.path,kind))){ignored.push({path:f.path,reason:'不支援格式、空檔或超過 100 MiB'});continue;}
  candidates.push({path:f.path,name:f.path.split('/').pop().replace(/\.[^.]+$/,''),kind,size:f.size});
 }
 for(const a of known.values())if(!pathCount.has(canonical(a.path)))missing.push({id:a.id,path:a.path,status:a.status});
 const cmp=(a,b)=>a.path<b.path?-1:a.path>b.path?1:0;
 return {candidates:candidates.sort(cmp),existing:existing.sort(cmp),missing:missing.sort(cmp),collisions:collisions.sort(cmp),ignored:ignored.sort(cmp)};
}
function adopt(project,inventory,selected,idFactory){
 if(!Array.isArray(selected)||new Set(selected).size!==selected.length||typeof idFactory!=='function')throw Error('採用清單無效');
 const fresh=inspect(project,inventory),byPath=new Map(fresh.candidates.map(x=>[x.path,x]));
 if(selected.some(path=>!byPath.has(path)))throw Error('素材清冊或資料夾已變動，請重新檢查');
 const copied=JSON.parse(JSON.stringify(project)),ids=new Set(copied.assets.map(x=>x.id)),added=[];
 for(const path of selected){const x=byPath.get(path),id=idFactory();if(typeof id!=='string'||!/^asset_[a-z0-9_]{1,58}$/.test(id)||ids.has(id))throw Error('新素材 ID 重複或無效');ids.add(id);const a={...C.asset(id,x.name),path:x.path,kind:x.kind,status:'draft',notes:'本機資料夾清冊草稿，尚未核准／解碼驗證。'};copied.assets.push(a);added.push(id);}
 return {project:copied,added};
}
return {inspect,adopt,kindFor};
});
