// Engine-neutral, offline audiovisual timeline. No URL loading, timers or media I/O.
(function(root,f){const api=f(typeof module==='object'?require('./catalog.js'):root.UGECatalog);if(typeof module==='object')module.exports=api;else root.UGEDirection=api;})(globalThis,function(K){
'use strict';
const ID=/^[a-z][a-z0-9_]{0,63}$/,id=x=>typeof x==='string'&&ID.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const own=(x,k)=>Object.hasOwn(x,k),record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const maxMs=600000,maxCues=256,channels=['bgm','ambience','sfx','voice'];
const roles=['background','body','expression','accessory','foreground'];
const types=['sprite.set','sprite.remove','camera.set','transition','audio.play','audio.stop','audio.volume'];
const ext={image:['png','jpg','jpeg','webp','gif','avif'],audio:['wav','ogg','mp3','m4a','flac']};
const mime={png:['image/png'],jpg:['image/jpeg'],jpeg:['image/jpeg'],webp:['image/webp'],gif:['image/gif'],avif:['image/avif'],wav:['audio/wav','audio/x-wav','audio/wave','audio/vnd.wave'],ogg:['audio/ogg','application/ogg'],mp3:['audio/mpeg','audio/mp3'],m4a:['audio/mp4','audio/x-m4a','audio/m4a'],flac:['audio/flac','audio/x-flac']};
const number=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
const ms=x=>Number.isInteger(x)&&number(x,0,maxMs),unit=x=>number(x,0,1);
const clone=x=>JSON.parse(JSON.stringify(x)),extension=p=>p.toLowerCase().split('.').pop();
function safeMediaPath(path,kind){
 return K.safePath(path)&&!/[%"<>|*\x7f]/.test(path)&&path.split('/').every(s=>s.trim()===s&&!s.endsWith('.')&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(s))&&ext[kind]?.includes(extension(path))===true;
}
function validate(p){
 const errors=[],warnings=[],err=x=>errors.push(x);
 if(!record(p)||!Array.isArray(p.scenes)||!Array.isArray(p.assets)||!Array.isArray(p.characters))return {errors:['演出專案格式無效'],warnings};
 const aMap=new Map(p.assets.filter(record).map(a=>[a.id,a])),charSet=new Set(p.characters.filter(record).map(c=>c.id)),seen=new Set();
 const media=(aid,kind,where)=>{
  const a=aMap.get(aid);
  if(!a||a.kind!==kind||a.status!=='approved'||!safeMediaPath(a.path,kind))err('演出須引用已核准、格式安全的'+kind+'素材：'+where);
 };
 const allowedKeys=(obj,keys,where)=>{for(const key of Object.keys(obj))if(!keys.includes(key))err('未知演出欄位：'+where+'/'+key);};
 const tween=(c,where)=>{if(own(c,'durationMs')&&!ms(c.durationMs))err('演出時長無效：'+where);};
 for(const scene of p.scenes){if(!record(scene)||!Array.isArray(scene.pages))continue;
  for(const page of scene.pages){if(!record(page))continue;
   const pw=String(scene.id)+'/'+String(page.id);
   const config=page.direction;
   if(config!==undefined){
    if(!record(config))err('演出設定無效：'+pw);
    else{allowedKeys(config,['durationMs'],pw);if(!ms(config.durationMs))err('頁演出時長無效：'+pw);}
   }
   if(!Array.isArray(page.cues)||page.cues.length>maxCues){err('演出 cue 不是陣列或超限：'+pw);continue;}
   let end=0;
   for(const c of page.cues){
    const where=pw+'/'+String(c?.id);
    if(!record(c)||!id(c.id)||seen.has(c.id)||!ms(c.at)||!types.includes(c.type)){err('演出 cue ID／時間／類型無效：'+where);continue;}
    seen.add(c.id);
    const common=['id','at','type'];
    switch(c.type){
     case 'sprite.set':
      allowedKeys(c,[...common,'slot','asset','layer','x','y','scale','opacity','character','role','durationMs'],where);
      if(!id(c.slot)||!Number.isInteger(c.layer)||!number(c.layer,0,99)||!unit(c.x)||!unit(c.y)||!number(c.scale,0.1,4)||!unit(c.opacity))err('立繪圖層參數無效：'+where);
      if(own(c,'character')&&(!id(c.character)||!charSet.has(c.character)))err('演出角色不存在：'+where);
      if(own(c,'role')&&!roles.includes(c.role))err('角色組件角色無效：'+where);
      media(c.asset,'image',where);tween(c,where);break;
     case 'sprite.remove':
      allowedKeys(c,[...common,'slot'],where);
      if(!id(c.slot))err('圖層識別碼無效：'+where);break;
     case 'camera.set':
      allowedKeys(c,[...common,'x','y','zoom','durationMs'],where);
      if(!unit(c.x)||!unit(c.y)||!number(c.zoom,0.5,4))err('鏡頭參數無效：'+where);tween(c,where);break;
     case 'transition':
      allowedKeys(c,[...common,'style','color','durationMs'],where);
      if(!['fade','flash','cut'].includes(c.style)||typeof c.color!=='string'||!/^#[0-9a-f]{6}$/i.test(c.color)||!ms(c.durationMs)||(c.style==='cut'?c.durationMs!==0:c.durationMs===0))err('轉場參數無效：'+where);
      break;
     case 'audio.play':
      allowedKeys(c,[...common,'channel','asset','loop','volume'],where);
      if(!channels.includes(c.channel)||typeof c.loop!=='boolean'||!unit(c.volume))err('音軌參數無效：'+where);media(c.asset,'audio',where);break;
     case 'audio.stop':
      allowedKeys(c,[...common,'channel'],where);
      if(!channels.includes(c.channel))err('音軌不存在：'+where);break;
     case 'audio.volume':
      allowedKeys(c,[...common,'channel','volume','durationMs'],where);
      if(!channels.includes(c.channel)||!unit(c.volume))err('音軌音量無效：'+where);tween(c,where);break;
    }
    end=Math.max(end,c.at+(ms(c.durationMs)?c.durationMs:0));
   }
   if(end>maxMs)err('頁演出超過十分鐘：'+pw);
   if(record(config)&&ms(config.durationMs)&&config.durationMs<end)err('頁演出時長早於 cue 結束：'+pw);
  }
 }
 return {errors,warnings};
}
// Fixed-source self-contained pure runtime for static adapters. compile assumes a validated page.
function portableRuntime(){
 'use strict';
 const channels=['bgm','ambience','sfx','voice'];
 const clone=x=>JSON.parse(JSON.stringify(x)),number=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
function initial(){return {sprites:[],camera:{x:0.5,y:0.5,zoom:1},audio:Object.fromEntries(channels.map(ch=>[ch,{asset:null,volume:1,loop:false,elapsedMs:0}])),transition:null};}
function listOrdered(page){return page.cues.map((c,index)=>({c,index})).sort((a,b)=>a.c.at-b.c.at||a.index-b.index).map(x=>clone(x.c));}
function duration(page,ordered=listOrdered(page)){return page.direction?.durationMs??Math.max(1000,...ordered.map(c=>c.at+(c.durationMs??0)));}
const sortSprites=map=>[...map.values()].sort((a,b)=>a.layer-b.layer||(a.slot<b.slot?-1:a.slot>b.slot?1:0));
const mix=(from,to,t)=>from+(to-from)*Math.max(0,Math.min(1,t));
function replay(timeline,time){
 const source=clone(timeline.initial),sprites=new Map(source.sprites.map(s=>[s.slot,s])),camera=source.camera,audio=source.audio;
 const tweens=new Map();let now=0,transition=null;
 function advance(target){
  for(const a of Object.values(audio))if(a.asset)a.elapsedMs+=target-now;
  for(const [key,t] of tweens){
   const progress=(target-t.at)/t.duration;
   for(const property of Object.keys(t.to))t.target[property]=mix(t.from[property],t.to[property],progress);
   if(progress>=1)tweens.delete(key);
  }
  now=target;
 }
 function animate(key,target,values,durationMs){
  tweens.delete(key);
  if(durationMs){const from={};for(const name of Object.keys(values))from[name]=target[name];tweens.set(key,{at:now,duration:durationMs,target,from,to:values});}
  else Object.assign(target,values);
 }
 for(const c of timeline.cues){
  if(c.at>time)break;
  advance(c.at);
  switch(c.type){
   case 'sprite.set':{
    const values={x:c.x,y:c.y,scale:c.scale,opacity:c.opacity},prior=sprites.get(c.slot);
    const next={slot:c.slot,asset:c.asset,layer:c.layer,character:c.character??null,role:c.role??null,...(prior?{x:prior.x,y:prior.y,scale:prior.scale,opacity:prior.opacity}:values)};
    sprites.set(c.slot,next);
    animate('sprite:'+c.slot,next,values,prior?(c.durationMs??0):0);break;
   }
   case 'sprite.remove':tweens.delete('sprite:'+c.slot);sprites.delete(c.slot);break;
   case 'camera.set':animate('camera',camera,{x:c.x,y:c.y,zoom:c.zoom},c.durationMs??0);break;
   case 'transition':transition=c.style==='cut'?null:{style:c.style,color:c.color,at:now,durationMs:c.durationMs};break;
   case 'audio.play':tweens.delete('audio:'+c.channel);audio[c.channel]={asset:c.asset,volume:c.volume,loop:c.loop,elapsedMs:0};break;
   case 'audio.stop':tweens.delete('audio:'+c.channel);Object.assign(audio[c.channel],{asset:null,loop:false,elapsedMs:0});break;
   case 'audio.volume':animate('audio:'+c.channel,audio[c.channel],{volume:c.volume},c.durationMs??0);break;
  }
 }
 advance(time);
 if(transition){
  const progress=(time-transition.at)/transition.durationMs;
  if(progress>=1)transition=null;
  else transition={style:transition.style,color:transition.color,progress,opacity:transition.style==='flash'?1-progress:1-Math.abs(progress*2-1)};
 }
 return {sprites:sortSprites(sprites),camera,audio,transition};
}
function sample(timeline,time){if(!timeline||!number(time,0,Number.MAX_SAFE_INTEGER))throw Error('試演時間無效');return replay(timeline,Math.min(time,timeline.durationMs));}
function compile(page,prior=initial()){
 const cues=listOrdered(page),timeline={durationMs:duration(page,cues),cues,initial:clone(prior)};
 timeline.end=sample(timeline,timeline.durationMs);return timeline;
}
return {initial,compile,sample};
}
const runtime=portableRuntime(),initial=runtime.initial,sample=runtime.sample;
function compilePage(project,page,prior=initial()){
 const v=validate(project);if(v.errors.length)throw Error(v.errors.join('；'));
 // Only compile an actual page in this project; an unrelated page cannot bypass validation.
 if(!project.scenes.some(s=>Array.isArray(s?.pages)&&s.pages.includes(page)))throw Error('演出頁不屬於專案');
 return runtime.compile(page,prior);
}
// Header signature checks only (not a full decode or a codec playback guarantee).
function signatureMatches(path,head){
 if(!(head instanceof Uint8Array))return false;
 const ascii=(str,offset=0)=>[...str].every((c,i)=>head[offset+i]===c.charCodeAt(0));
 const seq=(...bytes)=>bytes.every((b,i)=>head[i]===b);
 switch(extension(path)){
  case 'png':return seq(137,80,78,71,13,10,26,10);
  case 'jpg':case 'jpeg':return seq(255,216,255);
  case 'webp':return ascii('RIFF')&&ascii('WEBP',8);
  case 'gif':return ascii('GIF87a')||ascii('GIF89a');
  case 'avif':return ascii('ftyp',4)&&[8,16,20,24,28].some(o=>ascii('avif',o)||ascii('avis',o));
  case 'wav':return (ascii('RIFF')||ascii('RF64'))&&ascii('WAVE',8);
  case 'ogg':return ascii('OggS');
  case 'mp3':return ascii('ID3')||head.length>=3&&head[0]===255&&(head[1]&224)===224&&(head[1]&24)!==8&&(head[1]&6)!==0;
  case 'm4a':return ascii('ftyp',4)&&[8,16,20,24,28].some(o=>['M4A ','isom','mp41','mp42'].some(brand=>ascii(brand,o)));
  case 'flac':return ascii('fLaC');
  default:return false;
 }
}
// Manifest is selected locally by the director. Never infer existence from status alone.
function auditFileManifest(project,files){
 const errors=[],warnings=[],entries=new Map(),folded=new Map(),collisions=new Set();if(!Array.isArray(files))return {errors:['檔案清單無效'],warnings,verified:[],headerVerified:[]};
 for(const f of files){
  if(!record(f)||typeof f.path!=='string'||!K.safePath(f.path)||!Number.isSafeInteger(f.size)||f.size<0){errors.push('檔案項目無效');continue;}
  const foldedPath=f.path.toLowerCase();
  if(entries.has(f.path)||folded.has(foldedPath)){errors.push('重複或大小寫衝突檔案：'+f.path);collisions.add(foldedPath);}
  entries.set(f.path,f);folded.set(foldedPath,f.path);
 }
 const verified=[],headerVerified=[];
 for(const a of project.assets||[]){
  if(!record(a)||a.status!=='approved'||!['image','audio'].includes(a.kind))continue;
  if(!safeMediaPath(a.path,a.kind)){errors.push('素材路徑或格式不相容：'+a.id);continue;}
  const f=entries.get(a.path);
  if(!f){errors.push('缺少核准素材檔案：'+a.id+' ('+a.path+')');continue;}
  if(collisions.has(a.path.toLowerCase()))continue;
  if(f.size===0){errors.push('素材檔案空白：'+a.id);continue;}
  if(typeof f.type==='string'&&f.type&&f.type!=='application/octet-stream'&&!mime[extension(a.path)]?.includes(f.type.toLowerCase())){errors.push('素材 MIME 格式不合：'+a.id);continue;}
  if(!f.type||f.type==='application/octet-stream')warnings.push('素材 MIME 未提供：'+a.id);
  if(f.head!==undefined){if(!signatureMatches(a.path,f.head)){errors.push('素材檔頭不符：'+a.id);continue;}headerVerified.push(a.id);}
  else warnings.push('素材檔頭未檢查：'+a.id);
  verified.push(a.id);
 }
 return {errors,warnings,verified,headerVerified};
}
function preset(type,cueId,assetId=null){
 const c={id:cueId,at:0,type};
 switch(type){
  case 'sprite.set':return {...c,slot:'actor',asset:assetId,layer:10,x:0.5,y:1,scale:1,opacity:1,role:'body'};
  case 'sprite.remove':return {...c,slot:'actor'};
  case 'camera.set':return {...c,x:0.5,y:0.5,zoom:1,durationMs:0};
  case 'transition':return {...c,style:'fade',color:'#000000',durationMs:300};
  case 'audio.play':return {...c,channel:'bgm',asset:assetId,loop:true,volume:0.7};
  case 'audio.stop':return {...c,channel:'bgm'};
  case 'audio.volume':return {...c,channel:'bgm',volume:0.5,durationMs:300};
  default:throw Error('未知 cue 類型');
 }
}
return {types,channels,roles,validate,initial,compilePage,sample,portableRuntime,auditFileManifest,safeMediaPath,signatureMatches,preset,maxMs,maxCues};
});
