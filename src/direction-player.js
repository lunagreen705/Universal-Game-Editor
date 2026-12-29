// Shared pure narrative-direction session and offline DOM stage.
(function(root,f){const api=f(typeof module==='object'?require('./direction.js'):root.UGEDirection);if(typeof module==='object')module.exports=api;else root.UGEDirectionPlayer=api;})(globalThis,function(D){
'use strict';
const FORMAT='uge-direction-session',VERSION=1,MAX_ROUTE=4096,clone=x=>JSON.parse(JSON.stringify(x));
const controllers=new WeakMap(),runtime=D.portableRuntime();
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
function canonical(x){if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';if(x!==null&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';return JSON.stringify(x);}
function stamp(project){
 const s=canonical({id:project.id,schemaVersion:project.schemaVersion,assets:project.assets.map(a=>({id:a.id,kind:a.kind,path:a.path,status:a.status})),characters:project.characters.map(c=>c.id),scenes:project.scenes.map(s=>({id:s.id,pages:s.pages.map(p=>({id:p.id,cues:p.cues,direction:p.direction??null}))}))});
 // Deterministic drift check, not an auth/security signature.
 let a=2166136261,b=0x9e3779b9;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619)>>>0;b=(Math.imul(b^c,1597334677)+i)>>>0;}
 return a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
}
function pages(project){
 if(!id(project?.id)||!Array.isArray(project?.scenes)||!Array.isArray(project?.assets)||!Array.isArray(project?.characters))throw Error('演出專案無效');
 const m=new Map();for(const s of project.scenes){if(!s||!id(s.id)||!Array.isArray(s.pages))throw Error('場次格式無效');for(const p of s.pages){if(!p||!id(p.id)||m.has(p.id))throw Error('頁 ID 無效或重複');m.set(p.id,p);}}return m;
}
function create(project){
 pages(project);const v=D.validate(project);if(v.errors.length)throw Error(v.errors.join('；'));
 return {format:FORMAT,version:VERSION,projectId:project.id,stamp:stamp(project),route:[],pageId:null,timeline:null,timeMs:0};
}
function check(s){if(!s||s.format!==FORMAT||s.version!==VERSION||!Array.isArray(s.route)||!Number.isFinite(s.timeMs)||s.timeMs<0)throw Error('演出工作階段無效');}
function append(project,s,page){
 if(s.route.length>=MAX_ROUTE)throw Error('演出回放路線達上限，請重新試讀');
 const tl=runtime.compile(page,s.timeline?s.timeline.end:undefined);
 return {...s,route:[...s.route,page.id],pageId:page.id,timeline:tl,timeMs:0};
}
function enter(project,s,pageOrId){
 check(s);const idx=pages(project);if(s.projectId!==project.id||s.stamp!==stamp(project))throw Error('演出資料已改，請重新試讀');
 const pg=typeof pageOrId==='string'?idx.get(pageOrId):pageOrId;if(!pg||idx.get(pg.id)!==pg)throw Error('演出頁不存在於專案');
 return append(project,s,pg);
}
function seek(s,timeMs){check(s);if(typeof timeMs!=='number'||!Number.isFinite(timeMs)||timeMs<0)throw Error('演出取樣時間無效');return {...s,timeMs:Math.min(timeMs,s.timeline?.durationMs??0)};}
function finish(s){check(s);return seek(s,s.timeline?.durationMs??0);}
function sample(s){check(s);return s.timeline?D.sample(s.timeline,s.timeMs):D.initial();}
function snapshot(s){check(s);return {format:FORMAT,version:VERSION,projectId:s.projectId,stamp:s.stamp,route:[...s.route],timeMs:s.timeMs};}
function restore(project,snap){
 if(!snap||snap.format!==FORMAT||snap.version!==VERSION||!Array.isArray(snap.route)||snap.route.length>MAX_ROUTE||!Number.isFinite(snap.timeMs)||snap.timeMs<0||!snap.route.every(id))throw Error('演出快照格式無效');
 let s=create(project);if(s.projectId!==snap.projectId||s.stamp!==snap.stamp)throw Error('演出快照不相容目前專案');
 const idx=pages(project);for(const pid of snap.route){const pg=idx.get(pid);if(!pg)throw Error('演出快照的頁不存在');s=append(project,s,pg);}
 if(snap.timeMs>(s.timeline?.durationMs??0))throw Error('演出快照時間超出頁長');
 return seek(s,snap.timeMs);
}
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const style=(el,values)=>Object.assign(el.style,values);
function mount(container,opts={}){
 if(!container||!opts.project)throw Error('演出播放容器或專案無效');
 let old=controllers.get(container);
 if(old&&old.project===opts.project){old.updateOptions(opts);return old.api;}
 if(old)old.api.destroy();
 const project=opts.project;let s=opts.session??create(project),onChange=typeof opts.onChange==='function'?opts.onChange:()=>{};
 check(s);if(s.projectId!==project.id||s.stamp!==stamp(project))throw Error('演出播放器的專案不相容');
 let playing=false,enabled=false,destroyed=false,frame=null,last=0,epoch=0;
 const local=new Map(),urls=new Map(),sprites=new Map(),tracks=new Map();
 container.replaceChildren();container.classList.add('uge-direction-player');
 const toolbar=el('div');const button=(txt,fn)=>{const b=el('button',txt);b.type='button';b.addEventListener('click',fn);return b;};
 const playButton=button('播放演出',()=>play());const pauseButton=button('暫停演出',()=>pause());const endButton=button('完成演出',()=>set(s,finish(s),{autoplay:false}));
 const resetButton=button('重播本頁',()=>{seekTo(0);play();});
 const audioButton=button('啟用本機音訊',()=>{enabled=!enabled;for(const t of tracks.values())resetAttempt(t);refreshControls();draw(true);});audioButton.setAttribute('aria-pressed','false');
 const time=el('output');
 const slider=el('input');slider.type='range';slider.min='0';slider.step='1';slider.max='0';slider.value='0';slider.setAttribute('aria-label','敘事演出時間');
 slider.addEventListener('input',()=>seekTo(Number(slider.value)));
 const stage=el('div');stage.setAttribute('role','img');stage.setAttribute('aria-label','敘事演出舞台');
 style(stage,{aspectRatio:'16 / 9',width:'100%',position:'relative',overflow:'hidden',background:'#0d1418',border:'1px solid #85909a',borderRadius:'6px'});
 const world=el('div');world.setAttribute('data-stage-world','');style(world,{position:'absolute',inset:'0',transformOrigin:'50% 50%'});stage.append(world);
 const veil=el('div');veil.setAttribute('data-transition','');style(veil,{position:'absolute',inset:'0',pointerEvents:'none',opacity:'0',zIndex:'100'});stage.append(veil);
 const folder=el('input');folder.type='file';folder.multiple=true;folder.setAttribute('webkitdirectory','');folder.setAttribute('aria-label','敘事演出素材資料夾');
 const status=el('pre');status.setAttribute('role','status');status.textContent='未載入本機素材，將使用圖層占位框。';
 folder.addEventListener('change',()=>{
  const entries=[...folder.files].filter(f=>f.webkitRelativePath.includes('/')).map(f=>({path:f.webkitRelativePath.slice(f.webkitRelativePath.indexOf('/')+1),file:f}));
  setFiles(entries).catch(e=>{if(!destroyed)status.textContent=e.message;});
 });
 const unloadButton=button('卸載本機素材',()=>{clearMedia();draw(true);status.textContent='已卸載本機素材。';});
 const trackBox=el('div');trackBox.setAttribute('aria-label','敘事演出音軌');
 for(const ch of D.channels){
  const row=el('div'),desc=el('span'),audio=el('audio');audio.preload='metadata';audio.hidden=true;audio.setAttribute('data-channel',ch);row.append(desc,audio);trackBox.append(row);
  const track={audio,desc,asset:null,url:null,attempted:false,warning:'',serial:0};tracks.set(ch,track);
  audio.addEventListener('loadedmetadata',()=>{if(!destroyed)draw(true);});audio.addEventListener('error',()=>{if(track.url){track.warning='解碼失敗';track.attempted=true;if(!destroyed)refreshTrackText(ch,track,sample(s).audio[ch]);}});
 }
 toolbar.append(playButton,pauseButton,resetButton,endButton,audioButton,time);
 const fileControls=el('div');fileControls.append(el('p','選取本機專案根資料夾後才載入核准媒體；不連網。音訊需手動啟用。'),folder,unloadButton);
 function showFiles(show){fileControls.hidden=!show;fileControls.style.display=show?'block':'none';}
 showFiles(opts.showFileControls!==false);container.append(el('h3','敘事影音演出'),toolbar,slider,stage,trackBox,fileControls,status);
 function resetAttempt(track){track.attempted=false;track.warning='';}
 function stopTrack(track,clear=false){
  track.audio.pause();
  if(clear){track.serial++;track.asset=null;track.url=null;track.audio.removeAttribute('src');track.audio.load();resetAttempt(track);}
 }
 function clearMedia(){
  epoch++;for(const t of tracks.values())stopTrack(t,true);
  for(const entry of sprites.values()){entry.url=null;entry.asset=null;entry.wrap.replaceChildren();}
  for(const u of urls.values())URL.revokeObjectURL(u);urls.clear();local.clear();
 }
 async function setFiles(entries){
  if(destroyed)throw Error('播放器已關閉');if(!Array.isArray(entries)||entries.length>20000)throw Error('本機素材清單超限或無效');
  clearMedia();const run=epoch,descriptors=[],candidates=new Map(),approved=new Set(project.assets.filter(a=>a?.status==='approved').map(a=>a.path));
  for(const value of entries){
   if(!value||typeof value.path!=='string'||!(value.file instanceof Blob))throw Error('必須指定本機 File / Blob 與相對路徑');
   const {path,file}=value,descriptor={path,size:file.size,type:file.type};
   if(approved.has(path)){descriptor.head=new Uint8Array(await file.slice(0,32).arrayBuffer());candidates.set(path,file);}
   descriptors.push(descriptor);if(destroyed||run!==epoch)return null;
  }
  const report=D.auditFileManifest(project,descriptors);if(destroyed||run!==epoch)return null;
  for(const aid of report.headerVerified){const a=project.assets.find(x=>x.id===aid),file=candidates.get(a?.path);if(file)local.set(aid,{file,path:a.path,kind:a.kind});}
  status.textContent='檔頭核對：'+report.headerVerified.length+' 筆\n'+report.errors.concat(report.warnings).join('\n')+'\n檔頭僅識別，不保證完整解碼。';draw(true);return report;
 }
 function urlFor(aid,kind){
  const item=local.get(aid),a=project.assets.find(a=>a.id===aid);
  if(!item||!a||a.status!=='approved'||item.path!==a.path||item.kind!==kind||!D.safeMediaPath(a.path,kind))return null;
  if(!urls.has(aid))urls.set(aid,URL.createObjectURL(item.file));return urls.get(aid);
 }
 function renderSprites(state){
  const present=new Set(state.sprites.map(x=>x.slot));
  for(const [slot,entry] of sprites)if(!present.has(slot)){entry.wrap.remove();sprites.delete(slot);}
  for(const x of state.sprites){
   let entry=sprites.get(x.slot);
   if(!entry){const wrap=el('div');wrap.setAttribute('data-slot',x.slot);entry={wrap,url:null,asset:null};sprites.set(x.slot,entry);world.append(wrap);}
   const url=urlFor(x.asset,'image'),a=project.assets.find(v=>v.id===x.asset),isBackground=x.role==='background',title=(a?.name||x.asset)+' · '+x.slot;
   if(entry.asset!==x.asset||entry.url!==url){
    entry.asset=x.asset;entry.url=url;entry.wrap.replaceChildren();
    if(url){const im=el('img');im.src=url;im.alt=title;style(im,{width:'100%',height:'100%',objectFit:isBackground?'cover':'contain',objectPosition:'center bottom'});entry.wrap.append(im);}
    else entry.wrap.textContent=title;
   }
   const img=entry.wrap.firstElementChild;if(img?.tagName==='IMG')img.style.objectFit=isBackground?'cover':'contain';
   style(entry.wrap,{position:'absolute',left:x.x*100+'%',top:x.y*100+'%',transform:'translate(-50%, '+(isBackground?'-50%':'-100%')+') scale('+x.scale+')',transformOrigin:isBackground?'50% 50%':'50% 100%',opacity:String(x.opacity),width:isBackground?'100%':x.role==='expression'?'32%':'50%',height:isBackground?'100%':x.role==='expression'?'45%':'88%',display:'grid',placeItems:'center',zIndex:String(x.layer),border:url?'none':'1px dashed #d5be80',background:url?'transparent':isBackground?'#26364066':'#4f5d6266',color:'#f6efda',textAlign:'center',overflow:'hidden',fontSize:'12px'});
  }
  // Equal-layer order must follow deterministic sample order. Avoid DOM churn on every frame.
  const wanted=state.sprites.map(x=>sprites.get(x.slot).wrap),existing=[...world.children];
  if(wanted.some((n,i)=>existing[i]!==n))for(const n of wanted)world.append(n);
  stage.setAttribute('aria-label','敘事演出舞台：'+state.sprites.map(x=>x.slot).join('、'));
 }
 function refreshTrackText(ch,t,a){
  const name=project.assets.find(x=>x.id===a.asset)?.name||a.asset;
  t.desc.textContent=ch+'：'+(a.asset?name:'靜音')+' · '+Math.round(a.volume*100)+'%'+(a.asset?' · '+Math.round(a.elapsedMs)+' ms':'')+(a.loop?' · 循環':'')+(a.asset&&!t.url?' · 尚無本機檔案':'')+(t.warning?' · '+t.warning:'');
 }
 function syncTrack(ch,t,a,force){
  const url=a.asset&&urlFor(a.asset,'audio');
  if(t.asset!==a.asset||t.url!==url){stopTrack(t,true);t.asset=a.asset;t.url=url||null;if(url)t.audio.src=url;}
  t.audio.volume=a.volume;t.audio.loop=a.loop;
  let playable=!!(url&&a.asset&&enabled&&playing);
  const d=t.audio.duration;
  if(url&&Number.isFinite(d)&&d>0){
   const logical=a.elapsedMs/1000,target=a.loop?logical%d:Math.min(logical,d);
   if(!a.loop&&logical>=d)playable=false;
   if(force||Math.abs(t.audio.currentTime-target)>0.25){try{t.audio.currentTime=target;}catch{}}
  }
  if(!playable){t.audio.pause();t.attempted=false;}
  else if(t.audio.paused&&!t.attempted){
   t.attempted=true;const token=t.serial;
   Promise.resolve(t.audio.play()).then(()=>{if(token===t.serial)t.attempted=false;}).catch(()=>{
    if(token===t.serial&&!destroyed&&enabled&&playing){t.warning='瀏覽器拒絕播放；請重試音訊';refreshTrackText(ch,t,a);}
   });
  }
  refreshTrackText(ch,t,a);
 }
 function refreshControls(){
  const d=s.timeline?.durationMs??0;slider.max=String(d);slider.value=String(Math.round(s.timeMs));slider.disabled=!s.timeline;
  time.textContent=Math.round(s.timeMs)+' / '+d+' ms';playButton.disabled=!s.timeline||playing||d===0;pauseButton.disabled=!playing;
  resetButton.disabled=!s.timeline;endButton.disabled=!s.timeline;audioButton.textContent=enabled?'停用本機音訊':'啟用本機音訊';audioButton.setAttribute('aria-pressed',String(enabled));
 }
 function draw(force=false){
  const state=sample(s),c=state.camera;
  world.style.transform='translate('+((0.5-c.x)*100*c.zoom)+'%, '+((0.5-c.y)*100*c.zoom)+'%) scale('+c.zoom+')';
  renderSprites(state);veil.style.background=state.transition?.color??'transparent';veil.style.opacity=String(state.transition?.opacity??0);
  for(const [ch,t] of tracks)syncTrack(ch,t,state.audio[ch],force);
  refreshControls();
 }
 function notify(){onChange(s);}
 function cancel(){if(frame!==null){cancelAnimationFrame(frame);frame=null;}}
 function tick(now){
  if(destroyed||!playing)return;const delta=Math.max(0,now-last);last=now;s=seek(s,s.timeMs+delta);
  if(s.timeMs>=s.timeline.durationMs){playing=false;frame=null;draw(true);notify();return;}
  draw();notify();frame=requestAnimationFrame(tick);
 }
 function pause(announce=true){if(destroyed)return;playing=false;cancel();draw(true);if(announce)notify();}
 function play(){
  if(destroyed||!s.timeline||!s.timeline.durationMs||playing)return;if(s.timeMs>=s.timeline.durationMs)s=seek(s,0);
  for(const t of tracks.values())resetAttempt(t);
  playing=true;last=performance.now();draw(true);notify();frame=requestAnimationFrame(tick);
 }
 function seekTo(ms){if(destroyed)return;const running=playing;s=seek(s,ms);if(running){last=performance.now();if(s.timeMs>=s.timeline?.durationMs){playing=false;cancel();}}draw(true);notify();}
 function set(_old,next,{autoplay=false}={}){
  if(destroyed)return;check(next);if(next.projectId!==project.id||next.stamp!==stamp(project))throw Error('演出工作階段與專案不相容');
  playing=false;cancel();s=next;for(const t of tracks.values())resetAttempt(t);draw(true);notify();if(autoplay)play();
 }
 const api={getSession:()=>s,setSession:(next,settings)=>set(s,next,settings),play,pause,seek:seekTo,setFiles,destroy(){if(destroyed)return;destroyed=true;playing=false;cancel();clearMedia();container.replaceChildren();if(controllers.get(container)?.api===api)controllers.delete(container);}};
 controllers.set(container,{project,api,updateOptions(next){if(typeof next.onChange==='function')onChange=next.onChange;if(next.showFileControls!==undefined)showFiles(next.showFileControls!==false);if(next.session&&next.session!==s)set(s,next.session,{autoplay:next.autoPlay===true});}});
 draw(true);if(opts.autoPlay===true)play();return api;
}
return {create,enter,seek,finish,sample,snapshot,restore,mount,stamp,MAX_ROUTE};
});
