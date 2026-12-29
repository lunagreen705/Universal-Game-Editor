// Self-contained author panel. Mount into a stable element beside scene/page editing.
(function(root,f){const api=f(root.UGEDirection);root.UGEDirectionUI=api;})(globalThis,function(D){
'use strict';
const sessions=new WeakMap(),el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const button=(text,fn)=>{const n=el('button',text);n.type='button';n.addEventListener('click',fn);return n;};
const makeId=()=> 'cue_'+(globalThis.crypto?.randomUUID?.().replaceAll('-','')||Date.now().toString(36)+Math.random().toString(36).slice(2));
const apply=(n,style)=>Object.assign(n.style,style);
const stopAudio=host=>{for(const a of host.querySelectorAll('audio')){a.pause();a.removeAttribute('src');}};
const resetMedia=session=>{session.epoch=(session.epoch||0)+1;for(const u of session.urls.values())URL.revokeObjectURL(u);session.urls.clear();session.files.clear();session.audit=null;};
function mount(container,{project,page,onChange,prior}={}){
 if(!container||!D||!project||!page||typeof onChange!=='function')throw Error('演出工作台參數無效');
 let session=sessions.get(container);
 if(!session||session.project!==project){
  if(session)resetMedia(session);
  session={project,urls:new Map(),files:new Map(),audit:null};sessions.set(container,session);
 }
 // Keep source files only as session-local user-selected objects, never project JSON.
 stopAudio(container);container.replaceChildren();
 const editor=el('div'),preview=el('div'),status=el('pre'),assetInfo=el('p');
 editor.className='card';preview.className='card';status.setAttribute('role','status');
 const heading=el('h3','頁面電影化演出');
 const subtitle=el('p','每個 cue 以頁進入後的毫秒定位。一次編輯一頁；未支援的輸出器會明示拒絕。');
 subtitle.className='muted';
 container.append(heading,subtitle,editor,preview,status);
 const label=(text,input)=>{const l=el('label',text);l.append(input);return l;};
 const select=vals=>{const n=el('select');for(const [value,name] of vals){const opt=el('option',name);opt.value=value;n.append(opt);}return n;};
 const durationInput=el('input');durationInput.type='number';durationInput.min='0';durationInput.max=String(D.maxMs);durationInput.placeholder='自動（最少 1000）';durationInput.value=page.direction?.durationMs??'';
 durationInput.setAttribute('aria-label','頁演出時長');
 editor.append(label('頁演出時長（毫秒，留白為自動）',durationInput));
 durationInput.addEventListener('change',()=>{const value=durationInput.value;if(value===''){delete page.direction;onChange();}else{const n=Number(value);if(!Number.isInteger(n)||n<0||n>D.maxMs){status.textContent='無效時長';return;}page.direction={durationMs:n};onChange();}});
 const labels={'sprite.set':'設定圖層／立繪','sprite.remove':'移除圖層','camera.set':'設定鏡頭','transition':'轉場','audio.play':'播放音軌','audio.stop':'停止音軌','audio.volume':'變更音量'};
 const typeSelect=select(D.types.map(v=>[v,labels[v]]));typeSelect.setAttribute('aria-label','演出 cue 類型');
 const assetSelect=select([]);assetSelect.setAttribute('aria-label','已核准演出素材');
 const assetWrap=label('已核准素材',assetSelect);
 function listAssets(){
  const kind=typeSelect.value==='sprite.set'?'image':typeSelect.value==='audio.play'?'audio':null;
  assetWrap.hidden=!kind;assetWrap.style.display=kind?'block':'none';
  assetSelect.replaceChildren();
  const candidates=project.assets.filter(a=>a?.kind===kind&&a.status==='approved'&&D.safeMediaPath(a.path,kind));
  for(const a of candidates){const o=el('option',a.name+' ('+a.id+')');o.value=a.id;assetSelect.append(o);}
 }
 typeSelect.addEventListener('change',listAssets);listAssets();
 editor.append(label('新增演出 cue',typeSelect),assetWrap,button('＋演出 cue',()=>{
  if(!assetWrap.hidden&&!assetSelect.value){status.textContent='請先在素材清冊設定安全路徑並核准相符素材。';return;}
  if(page.cues.length>=D.maxCues){status.textContent='本頁 cue 已達上限。';return;}
  page.cues.push(D.preset(typeSelect.value,makeId(),assetSelect.value||null));onChange();
 }));
 // Each cue has a visible JSON editor; saving is explicit, so incomplete text doesn't silently mutate.
 page.cues.forEach((cue,i)=>{
  const box=el('div');box.className='card';
  box.append(el('strong',(i+1)+'. '+(labels[cue?.type]??'無效 cue')+' · '+String(cue?.at??'?')+' ms'));
  const field=el('textarea');field.value=JSON.stringify(cue,null,2);field.setAttribute('aria-label','演出 cue '+(i+1)+' JSON');
  box.append(label('cue 內容',field),button('更新 cue',()=>{
   try{const value=JSON.parse(field.value);if(!value||typeof value!=='object'||Array.isArray(value))throw Error('cue 必須是物件');page.cues[i]=value;onChange();}
   catch(e){status.textContent=e.message;}
  }),button('移除 cue',()=>{page.cues.splice(i,1);onChange();}));
  const up=button('↑ 同時序優先',()=>{[page.cues[i-1],page.cues[i]]=[page.cues[i],page.cues[i-1]];onChange();});up.disabled=i===0;
  const down=button('↓ 同時序延後',()=>{[page.cues[i+1],page.cues[i]]=[page.cues[i],page.cues[i+1]];onChange();});down.disabled=i===page.cues.length-1;
  box.append(up,down);editor.append(box);
 });
 // Explicit local folder selection, no arbitrary path resolution, no external fetches.
 const folder=el('input');folder.type='file';folder.multiple=true;folder.setAttribute('webkitdirectory','');folder.setAttribute('aria-label','選擇包含素材的專案資料夾');
 const audit=el('pre');audit.setAttribute('role','status');
 editor.append(el('h3','本機素材核對'),el('p','可選取專案根目錄，核對清冊相對路徑、檔案大小、MIME 與前 32 bytes 檔頭；只供本次試演，檔案不寫入 JSON。'),folder,button('卸載本機試演素材',()=>{resetMedia(session);drawAudit();draw();}),audit);
 function drawAudit(){
  if(!session.audit){audit.textContent='未選擇本機資料夾；將以圖層占位框預覽。';return;}
  const r=session.audit;audit.textContent='檔頭核對：'+r.headerVerified.length+' 筆\n'+r.errors.join('\n')+(r.warnings.length?'\n'+r.warnings.join('\n'):'')+'\n檔頭非完整解碼驗證。';
 }
 drawAudit();
 folder.addEventListener('change',async()=>{
  resetMedia(session);const epoch=session.epoch;
  const files=[...folder.files];
  // webkitRelativePath includes selected root name; discard exactly that first segment.
  const approved=new Set(project.assets.filter(a=>a.status==='approved').map(a=>a.path));const descriptors=[],lookup=new Map();
  try{
   for(const file of files){
    const name=file.webkitRelativePath;
    if(!name||!name.includes('/'))continue;
    const path=name.slice(name.indexOf('/')+1);
    // Read signatures only for explicitly referenced project files.
    const descriptor={path,size:file.size,type:file.type};
    if(approved.has(path)){descriptor.head=new Uint8Array(await file.slice(0,32).arrayBuffer());lookup.set(path,file);}
    descriptors.push(descriptor);
   }
   // Another project could have been opened while reading local files.
   if(sessions.get(container)!==session||session.epoch!==epoch)return;
   session.audit=D.auditFileManifest(project,descriptors);
   for(const aid of session.audit.headerVerified){const a=project.assets.find(x=>x.id===aid);if(a&&lookup.has(a.path))session.files.set(aid,{file:lookup.get(a.path),path:a.path,kind:a.kind});}
   drawAudit();draw();
  }catch(e){audit.textContent='本機核對失敗：'+e.message;}
 });
 function mediaUrl(aid,kind){
  const selected=session.files.get(aid),asset=project.assets.find(a=>a.id===aid);
  if(!selected||!asset||asset.status!=='approved'||selected.path!==asset.path||selected.kind!==kind||!D.safeMediaPath(asset.path,kind))return null;
  if(!session.urls.has(aid))session.urls.set(aid,URL.createObjectURL(selected.file));return session.urls.get(aid);
 }
 const scrub=el('input');scrub.type='range';scrub.min='0';scrub.step='1';scrub.value='0';scrub.setAttribute('aria-label','演出時間預覽');
 const tick=el('output');
 const stage=el('div');stage.setAttribute('role','img');stage.setAttribute('aria-label','電影化演出位置預覽');
 apply(stage,{aspectRatio:'16 / 9',width:'100%',position:'relative',overflow:'hidden',background:'#10171a',border:'1px solid #85909a',borderRadius:'6px'});
 const world=el('div');apply(world,{position:'absolute',inset:'0',transformOrigin:'50% 50%'});stage.append(world);
 const overlay=el('div');apply(overlay,{position:'absolute',inset:'0',pointerEvents:'none',opacity:'0'});stage.append(overlay);
 const tracks=el('div');tracks.setAttribute('aria-label','音效軌狀態');
 preview.append(el('h3','舞台與音軌試演'),label('試演時間',scrub),tick,stage,tracks,assetInfo);
 let timeline=null;
 function draw(){
  world.replaceChildren();stopAudio(tracks);tracks.replaceChildren();overlay.style.opacity='0';stage.setAttribute('aria-label','電影化演出位置預覽');
  if(!timeline){tick.textContent='演出資料尚有錯誤';return;}
  const t=Number(scrub.value),state=D.sample(timeline,t);tick.textContent=t+' / '+timeline.durationMs+' ms';
  const {camera}=state;
  world.style.transform='translate('+((0.5-camera.x)*100*camera.zoom)+'%, '+((0.5-camera.y)*100*camera.zoom)+'%) scale('+camera.zoom+')';
  for(const s of state.sprites){
   const a=project.assets.find(x=>x.id===s.asset),wrap=el('div');
   const url=mediaUrl(s.asset,'image'),isBackground=s.role==='background';
   const title=(a?.name||s.asset)+' · '+s.slot+' (L'+s.layer+')';
   apply(wrap,{position:'absolute',left:(s.x*100)+'%',top:(s.y*100)+'%',transform:'translate(-50%, '+(isBackground?'-50%':'-100%')+') scale('+s.scale+')',transformOrigin:isBackground?'50% 50%':'50% 100%',opacity:String(s.opacity),width:isBackground?'100%':s.role==='expression'?'32%':'50%',height:isBackground?'100%':s.role==='expression'?'45%':'88%',display:'grid',placeItems:'center',zIndex:String(s.layer)});
   if(url){const image=el('img');image.src=url;image.alt=title;apply(image,{width:'100%',height:'100%',objectFit:isBackground?'cover':'contain',objectPosition:'center bottom'});wrap.append(image);}
   else{wrap.textContent=title;apply(wrap,{border:'1px dashed #d5be80',background:isBackground?'#26364066':'#4f5d6266',color:'#f6efda',textAlign:'center',overflow:'hidden',fontSize:'12px'});}
   world.append(wrap);
  }
  if(state.transition){overlay.style.background=state.transition.color;overlay.style.opacity=String(state.transition.opacity);overlay.style.zIndex='100';}
  for(const [ch,a] of Object.entries(state.audio)){
   const row=el('div');row.append(el('span',ch+'：'+(a.asset?project.assets.find(x=>x.id===a.asset)?.name||a.asset:'靜音')+' · '+Math.round(a.volume*100)+'%'+(a.loop?' · 循環':'')+(a.asset?' · '+a.elapsedMs+' ms':'')));
   const url=a.asset&&mediaUrl(a.asset,'audio');
   if(url)row.append(button('載入試聽',()=>{
    const audio=el('audio');audio.controls=true;audio.preload='metadata';audio.src=url;audio.volume=a.volume;audio.loop=a.loop;
    audio.addEventListener('loadedmetadata',()=>{if(Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=a.loop?(a.elapsedMs/1000)%audio.duration:Math.min(a.elapsedMs/1000,audio.duration);},{once:true});
    row.append(audio);
   }));
   tracks.append(row);
  }
  stage.setAttribute('aria-label','電影化演出位置預覽：'+state.sprites.map(s=>s.slot).join('、'));
  assetInfo.textContent='音軌狀態隨演出時間取樣；試聽需手動播放已選本機素材。';
 }
 scrub.addEventListener('input',draw);
 // Always use canonical validated compilation. On bad input, editing stays available.
 try{timeline=D.compilePage(project,page,prior);scrub.max=String(timeline.durationMs);status.textContent='✓ 演出結構有效';}
 catch(e){scrub.disabled=true;status.textContent=e.message;}
 draw();
 return {destroy(){if(sessions.get(container)===session){stopAudio(container);resetMedia(session);sessions.delete(container);container.replaceChildren();}}};
}
return {mount};
});
