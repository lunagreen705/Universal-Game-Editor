(function(root,f){const api=f(typeof module==='object'?require('./project-archive.js'):root.UGEProjectArchive);if(typeof module==='object')module.exports=api;else root.UGEProjectArchiveUI=api;})(globalThis,function(A){
'use strict';
const sessions=new WeakMap(),el=(d,t,s)=>{const x=d.createElement(t);if(s!==undefined)x.textContent=s;return x;};
function mount(container,options={}){
 if(!container?.ownerDocument||typeof options.getProject!=='function')throw Error('封包工具需要目前專案回呼');
 const old=sessions.get(container);if(old){old.options=options;old.refresh();return old.api;}
 const d=container.ownerDocument,w=d.defaultView,s={options,selection:new Map(),fingerprint:null,candidate:null,sequence:0,busy:false};
 const status=el(d,'pre');status.setAttribute('role','status');status.style.whiteSpace='pre-wrap';
 const inputs=el(d,'div'),results=el(d,'div'),desc=el(d,'p','只封裝手動指定的核准圖片／音訊與完整專案 JSON。未選素材不包含；匯入只驗證及下載，不會採用或寫回專案。');
 const btn=(name,fn)=>{const b=el(d,'button',name);b.type='button';b.addEventListener('click',fn);return b;};
 const msg=m=>status.textContent=m;
 function save(name,bytes,type){const a=el(d,'a'),url=w.URL.createObjectURL(new w.Blob([bytes],{type}));a.href=url;a.download=name;d.body.append(a);a.click();a.remove();w.setTimeout(()=>w.URL.revokeObjectURL(url),1000);}
 function refresh(){
  let info;try{info=A.inspect(s.options.getProject());}catch(e){s.selection.clear();s.fingerprint=null;inputs.replaceChildren();msg(e.message);return;}
  if(info.projectFingerprint===s.fingerprint)return;
  s.fingerprint=info.projectFingerprint;s.selection.clear();inputs.replaceChildren(el(d,'p',info.title+'｜'+info.assets.filter(a=>a.eligible).length+' 個可封裝素材；所有選擇預設空白。'));
  for(const a of info.assets){
   const label=el(d,'label',a.name+' ('+a.id+') — '+a.path+'｜'+a.references.length+' 個已知使用位置');label.style.display='block';
   if(a.eligible){const input=el(d,'input');input.type='file';input.accept=a.kind==='image'?'image/*':'audio/*';input.setAttribute('aria-label','選取素材 '+a.id);
    input.addEventListener('change',()=>{const f=input.files?.[0];if(!f){s.selection.delete(a.id);return;}if(f.name!==a.path.split('/').pop()||f.size<1||f.size>A.limits.media){input.value='';s.selection.delete(a.id);msg('需選取與清冊檔名完全一致的有效本機檔：'+a.path);return;}s.selection.set(a.id,f);msg('已指定 '+s.selection.size+' 個素材；尚未匯出。');});label.append(input);
   }else label.append(el(d,'span','｜不可封裝：'+a.reason));
   inputs.append(label);
  }
  msg('已重新讀取專案；若有變更，先前素材選擇已清空。');
 }
 const exportButton=btn('下載作者專案 ZIP',async()=>{
  if(s.busy)return;s.busy=true;try{
   const p=s.options.getProject(),info=A.inspect(p);if(info.projectFingerprint!==s.fingerprint){refresh();throw Error('目前專案已變更，請重新指定素材');}
   const selected=[...s.selection];if(selected.length>A.limits.files||selected.reduce((n,[,f])=>n+f.size,0)>A.limits.archive)throw Error('選取素材容量超限');
   if(!w.confirm('下載完整專案 JSON 與 '+selected.length+' 個明確選取的素材？其餘素材不包含。'))return;
   const selection=[];for(const [id,f] of selected)selection.push({id,bytes:new Uint8Array(await f.arrayBuffer())});
   if(A.inspect(s.options.getProject()).projectFingerprint!==info.projectFingerprint)throw Error('目前專案已變更，已取消下載');
   const archive=await A.pack(p,selection);if(A.inspect(s.options.getProject()).projectFingerprint!==info.projectFingerprint)throw Error('目前專案已變更，已取消下載');
   save(info.projectId+'-author.zip',archive,'application/zip');msg('已下載封包。未選素材、存檔及歷史未包含。');
  }catch(e){msg(e.message||String(e));}finally{s.busy=false;}
 });
 const importer=el(d,'input');importer.type='file';importer.accept='.zip,application/zip';importer.setAttribute('aria-label','驗證作者專案 ZIP');
 function show(){results.replaceChildren();if(!s.candidate)return;const a=s.candidate;
  results.append(el(d,'p','獨立候選：'+a.project.title+'｜'+a.media.length+' 個已驗證素材｜'+a.missing.length+' 個可封裝素材未包含。尚未採用或寫入。'),
   btn('下載候選專案 JSON',()=>save(a.project.id+'.json',JSON.stringify(a.project,null,2),'application/json')));
  for(const m of a.media){const line=el(d,'div',m.path+'｜'+m.bytes.length+' bytes ');line.append(btn('下載 '+m.id,()=>save(m.path.split('/').pop(),m.bytes,'application/octet-stream')));results.append(line);}
  for(const m of a.missing)results.append(el(d,'div','未包含：'+m.path));
 }
 importer.addEventListener('change',async()=>{const f=importer.files?.[0],token=++s.sequence;s.candidate=null;show();if(!f)return;try{if(f.size>A.limits.archive)throw Error('ZIP 超過 64 MiB');const a=await A.unpack(await f.arrayBuffer());if(token!==s.sequence)return;s.candidate=a;show();msg('已驗證專案、清冊、檔案與 SHA-256；未採用、未寫入。');}catch(e){if(token===s.sequence)msg(e.message||String(e));}finally{if(token===s.sequence)importer.value='';}});
 const label=el(d,'label','驗證本機作者專案 ZIP：');label.append(importer);
 container.replaceChildren(desc,btn('重新檢視核准素材',refresh),inputs,exportButton,label,status,results);s.refresh=refresh;s.api={refresh,clearCandidate(){++s.sequence;s.candidate=null;show();},summary(){return {selected:s.selection.size,candidate:s.candidate?{id:s.candidate.project.id,media:s.candidate.media.length,missing:s.candidate.missing.length}:null};}};
 sessions.set(container,s);refresh();return s.api;
}
return {mount};
});
