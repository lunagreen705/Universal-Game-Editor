(function(root,f){const api=f(typeof module==='object'?require('./workspace.js'):root.UGEWorkspace);if(typeof module==='object')module.exports=api;else root.UGEWorkspaceUI=api;})(globalThis,function(W){
'use strict';
const sessions=new WeakMap();
const el=(doc,tag,text)=>{const x=doc.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
function mount(container,options={}){
 if(!container?.ownerDocument||typeof options.getProject!=='function'||typeof options.onOpen!=='function')throw Error('工作區需要目前專案及明確開啟回呼');
 const existing=sessions.get(container);
 if(existing){existing.options=options;existing.render();return existing.api;}
 const doc=container.ownerDocument,session={options,manager:null,plan:null,selected:new Set(),message:'',failure:null,sequence:0},btn=(name,fn)=>{const b=el(doc,'button',name);b.type='button';b.addEventListener('click',fn);return b;};
 try{
  let storage;
  if(Object.hasOwn(options,'storage'))storage=options.storage;
  else try{storage=doc.defaultView.localStorage;}catch(_){storage=null;}
  session.manager=W.create({storage,namespace:options.namespace??'uge-workspace-v1',limits:options.limits});
 }catch(e){session.failure=e.message;}
 const status=el(doc,'pre');status.setAttribute('role','status');status.style.whiteSpace='pre-wrap';
 const toolbar=el(doc,'div'),list=el(doc,'div');list.setAttribute('aria-label','已註冊專案清冊');
 const restore=el(doc,'div');restore.setAttribute('aria-label','工作區復原計畫');
 const fileInput=(name,fn)=>{
  const l=el(doc,'label',name),f=el(doc,'input');f.type='file';f.accept='.json,application/json';f.setAttribute('aria-label',name);f.addEventListener('change',async()=>{
   const file=f.files?.[0];try{if(file)await fn(file);}catch(e){setMessage(e.message||String(e));}finally{f.value='';}
  });l.append(f);return {label:l,input:f};
 };
 function setMessage(message){session.message=message;render();}
 function requireManager(){if(!session.manager)throw Error('本機工作區尚未可用');return session.manager;}
 function clearPlan(){session.plan=null;session.selected.clear();}
 function register(candidate,journal){
  const m=requireManager();
  try{
   const r=m.register(candidate,{journal});clearPlan();setMessage(r.changed?'已明確註冊 '+r.metadata.title+'；未開啟或覆寫原始專案檔。':'相同登錄已存在，不重複寫入。');return;
  }catch(e){
   // Retry only the specifically expected same-ID conflict with an explicit
   // author decision on the current registration; any other error propagates.
   if(!/同 ID 專案內容或歷史不同/.test(e.message))throw e;
  }
  let incoming;try{incoming=typeof candidate==='string'?JSON.parse(candidate.replace(/^\uFEFF/,'')):candidate;}catch(_){throw Error('候選專案 JSON 無法讀取');}
  const old=m.list().find(x=>x.id===incoming.id);if(!old)throw Error('工作區登錄已變動；請重新讀取');
  if(!doc.defaultView.confirm('替換本機工作區的同 ID 登錄？\n'+old.title+'\n'+old.entryFingerprint+'\n目前專案與原始檔案不會被寫入。若新登錄沒有相符歷史，舊登錄內歷史亦會被替換。')){setMessage('已取消替換，沒有寫入。');return;}
  const r=m.register(candidate,{journal,expectedEntryFingerprint:old.entryFingerprint});clearPlan();setMessage('已核准替換登錄 '+r.metadata.title+'；沒有開啟專案。');
 }
 const registerCurrent=btn('註冊目前專案',()=>{try{
  const p=session.options.getProject(),journal=typeof session.options.getJournal==='function'?session.options.getJournal():undefined;
  register(p,journal);
 }catch(e){setMessage(e.message||String(e));}});
 const registerFile=fileInput('註冊本機專案 JSON',async f=>{
  const max=session.options.limits?.maxProjectBytes??W.defaults.maxProjectBytes;
  if(f.size>max)throw Error('專案 JSON 超過容量');register(await f.text(),undefined);
 });
 const refreshButton=btn('重新讀取本機工作區',()=>{try{requireManager().refresh();clearPlan();setMessage('本機工作區已重新讀取。');}catch(e){setMessage(e.message);}});
 function download(value){
  const text=JSON.stringify(value),blob=new Blob([text],{type:'application/json'}),url=URL.createObjectURL(blob),a=el(doc,'a');
  a.href=url;a.download='uge-workspace.json';doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const exportButton=btn('匯出全部工作區',()=>{try{download(requireManager().exportBundle());setMessage('已匯出明確註冊的工作區封包；素材、原稿、遊戲存檔與未註冊專案不包含。');}catch(e){setMessage(e.message);}});
 const bundleFile=fileInput('檢視工作區封包 JSON',async f=>{
  const max=session.options.limits?.maxBundleBytes??W.defaults.maxBundleBytes;
  if(f.size>max)throw Error('工作區封包超過容量');
  const token=++session.sequence,raw=await f.text();if(token!==session.sequence)return;
  const plan=requireManager().planRestore(raw);session.plan=plan;session.selected.clear();setMessage('封包已核對；尚未寫入，請逐筆選取及核准。');
 });
 const memoryButton=btn('使用本次暫存工作區',()=>{try{
  if(!doc.defaultView.confirm('本機原工作區有讀取問題。使用僅此工作階段的暫存工作區？不會刪除或覆寫本機原資料，請自行匯出封包。'))return;
  session.manager=W.create({storage:null,limits:session.options.limits});session.failure=null;clearPlan();setMessage('暫存工作區不會跨次保留，請匯出封包。');
 }catch(e){setMessage(e.message);}});
 toolbar.append(registerCurrent,registerFile.label,refreshButton,exportButton,bundleFile.label,memoryButton);
 container.replaceChildren(el(doc,'h3','多專案工作區'),el(doc,'p','只有明確註冊的 JSON 版本及可選相符作者歷史會保存。開啟項目由主編輯器決定，原檔不會被覆寫。'),toolbar,status,list,restore);
 function render(){
  const m=session.manager;let rows=[],meta=null,error=session.failure;
  if(m)try{meta=m.summary();rows=m.list();}catch(e){error=e.message;meta=m.summary();}
  status.textContent=[meta?(meta.persistent?'本機工作區':'暫存工作區（不會跨次保留）')+' · '+meta.projects+' 個登錄 · 修訂 '+meta.revision+' · '+meta.bytes+' bytes':'工作區未載入',error,session.message].filter(Boolean).join('\n');
  const disabled=!m||!!error||!!meta?.blocked;
  registerCurrent.disabled=registerFile.input.disabled=exportButton.disabled=bundleFile.input.disabled=disabled;refreshButton.disabled=!m;memoryButton.hidden=!!m;
  list.replaceChildren();
  if(!rows.length)list.append(el(doc,'p','尚未註冊專案'));
  for(const row of rows){
   const section=el(doc,'section');section.setAttribute('data-workspace-project',row.id);
   section.append(el(doc,'strong',row.title),el(doc,'p',row.id+' · '+row.scenes+' 場次 · '+row.characters+' 角色 · '+(row.hasJournal?'附相符歷史':'只有 JSON')+' · '+row.updatedAt));
   const fp=el(doc,'code',row.entryFingerprint);fp.style.overflowWrap='anywhere';section.append(fp);
   const open=btn('開啟 '+row.title,async()=>{
    try{const value=requireManager().open(row.id);const accepted=await session.options.onOpen(value.project,value.journal,value.metadata);setMessage(accepted===false?'主編輯器取消切換，工作區未變更。':'已交給主編輯器開啟 '+row.title+'。');}catch(e){setMessage(e.message);}
   });
   const remove=btn('移除登錄 '+row.title,()=>{
    try{if(!doc.defaultView.confirm('只移除此工作區登錄？不刪原始檔或獨立本機歷史。\n'+row.title+'\n'+row.entryFingerprint))return;requireManager().remove(row.id,{expectedEntryFingerprint:row.entryFingerprint});clearPlan();setMessage('已移除工作區登錄；原始專案未刪除。');}catch(e){setMessage(e.message);}
   });
   open.disabled=remove.disabled=disabled;section.append(open,remove);list.append(section);
  }
  restore.replaceChildren();if(!session.plan)return;
  restore.append(el(doc,'h4','封包復原計畫（不開啟專案）'),el(doc,'p',session.plan.reportFingerprint));
  for(const x of session.plan.changes){
   const l=el(doc,'label'),cb=el(doc,'input');cb.type='checkbox';cb.checked=session.selected.has(x.id);cb.disabled=disabled||x.status==='identical';cb.setAttribute('data-restore-id',x.id);
   const label=x.status==='new'?'核准新增 ':x.status==='conflict'?'核准替換同 ID 登錄 ':'內容相同，不需寫入 ';
   cb.addEventListener('change',()=>{if(cb.checked)session.selected.add(x.id);else session.selected.delete(x.id);apply.disabled=!session.selected.size||disabled;});
   l.append(cb,doc.createTextNode(label+x.incoming.title+' ('+x.id+')'));restore.append(l,el(doc,'p','來源 '+x.incoming.entryFingerprint+(x.current?' / 本機 '+x.current.entryFingerprint:'')));
  }
  const apply=btn('核准選取並復原工作區',()=>{
   try{
    const p=session.plan,chosen=p.changes.filter(x=>session.selected.has(x.id));if(!chosen.length)return;
    if(!doc.defaultView.confirm('套用所選 '+chosen.length+' 筆工作區登錄？\n'+p.reportFingerprint+'\n未選項目不寫入，不會自動開啟或覆寫目前編輯稿。'))return;
    const add=chosen.filter(x=>x.status==='new').map(x=>x.id),replace=chosen.filter(x=>x.status==='conflict').map(x=>({id:x.id,currentEntryFingerprint:x.current.entryFingerprint,incomingEntryFingerprint:x.incoming.entryFingerprint}));
    const r=requireManager().applyRestore(p,{reportFingerprint:p.reportFingerprint,add,replace});clearPlan();setMessage('工作區已更新：新增 '+r.added.length+'，替換 '+r.replaced.length+'，略過 '+r.skipped.length+'；目前編輯稿未自動採用。');
   }catch(e){setMessage(e.message);}
  });apply.disabled=disabled||!session.selected.size;
  restore.append(apply,btn('取消封包復原',()=>{clearPlan();setMessage('已取消，沒有寫入。');}));
 }
 const api={refresh(){render();},manager(){return session.manager;},destroy(){if(sessions.get(container)===session){session.sequence++;sessions.delete(container);container.replaceChildren();}}};
 session.render=render;session.api=api;sessions.set(container,session);render();return api;
}
return {mount};
});
