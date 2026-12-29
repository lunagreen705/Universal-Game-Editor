/* Author-only character portrait/component registry. The compiler materializes
   explicitly chosen looks as ordinary, fully validated direction cues. */
(function(root,f){const api=f(typeof module==='object'?require('./direction.js'):root.UGEDirection);if(typeof module==='object')module.exports=api;else root.UGECharacterComponents=api;})(globalThis,function(D){
'use strict';
const KINDS=['pose','expression','clothing','accessory'],ROLES=['body','expression','accessory'];
const MAX_PROFILES=256,MAX_COMPONENTS=64,MAX_VARIANTS=128,MAX_LOOKS=128,MAX_TOTAL_VARIANTS=20000;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const name=x=>typeof x==='string'&&x.trim().length>0&&x.length<=256;
const num=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const clone=x=>JSON.parse(JSON.stringify(x)),fail=s=>{throw Error(s);};
const empty=()=>({schemaVersion:1,profiles:[]});
function validate(p){
 const errors=[],warnings=[],err=x=>errors.push(x);
 if(p?.characterComponents===undefined)return {errors,warnings};
 if(!plain(p)||!Array.isArray(p.characters)||!Array.isArray(p.assets))return {errors:['角色組件專案無效'],warnings};
 const registry=p.characterComponents;
 if(!exact(registry,['schemaVersion','profiles'])||registry.schemaVersion!==1||!Array.isArray(registry.profiles)||registry.profiles.length>MAX_PROFILES)return {errors:['角色組件清冊格式／版本／容量無效'],warnings};
 const chars=new Set(p.characters.filter(plain).map(c=>c.id)),assets=new Map(p.assets.filter(plain).map(a=>[a.id,a]));
 const profiles=new Set(),slots=new Set();let totalVariants=0;
 for(const profile of registry.profiles){
  if(!exact(profile,['character','components','looks'])||!id(profile.character)||!chars.has(profile.character)||profiles.has(profile.character)||!Array.isArray(profile.components)||profile.components.length>MAX_COMPONENTS||!Array.isArray(profile.looks)||profile.looks.length>MAX_LOOKS){err('角色組件角色或清冊格式錯誤');continue;}
  profiles.add(profile.character);
  const componentMap=new Map(),layers=new Set(),variantIds=new Set(),lookIds=new Set();
  for(const c of profile.components){
   const where=profile.character+'/'+String(c?.slot);
   if(!exact(c,['slot','kind','role','layer','variants'])||!id(c.slot)||slots.has(c.slot)||!KINDS.includes(c.kind)||!ROLES.includes(c.role)||!integer(c.layer,0,99)||layers.has(c.layer)||!Array.isArray(c.variants)||c.variants.length>MAX_VARIANTS){err('組件 slot、種類、渲染角色、明確圖層或變體無效／重複：'+where);continue;}
   slots.add(c.slot);layers.add(c.layer);
   const validVariants=new Set();
   for(const v of c.variants){
    const place=where+'/'+String(v?.id);
    if(!exact(v,['id','name','asset','x','y','scale','opacity'])||!id(v.id)||variantIds.has(v.id)||!name(v.name)||!id(v.asset)||!num(v.x,0,1)||!num(v.y,0,1)||!num(v.scale,.1,4)||!num(v.opacity,0,1)){err('組件變體 ID、名稱或明確幾何無效：'+place);continue;}
    variantIds.add(v.id);validVariants.add(v.id);totalVariants++;
    const a=assets.get(v.asset);
    if(!a||a.kind!=='image'||a.status!=='approved'||!D.safeMediaPath(a.path,'image'))err('組件必須引用已核准、相對路徑安全的圖片素材：'+place);
   }
   componentMap.set(c.slot,validVariants);
  }
  for(const look of profile.looks){
   const where=profile.character+'/'+String(look?.id);
   if(!exact(look,['id','name','parts'])||!id(look.id)||lookIds.has(look.id)||!name(look.name)||!Array.isArray(look.parts)||look.parts.length!==componentMap.size||!componentMap.size){err('造型 ID、名稱或完整組件選擇無效：'+where);continue;}
   lookIds.add(look.id);const chosen=new Set();
   for(const part of look.parts){
    if(!exact(part,['slot','variant'])||!componentMap.has(part.slot)||chosen.has(part.slot)||(part.variant!==null&&!componentMap.get(part.slot).has(part.variant))){err('造型須為每個 slot 明確選擇變體或移除（null）：'+where+'/'+String(part?.slot));continue;}
    chosen.add(part.slot);
   }
   if(chosen.size!==componentMap.size)err('造型有未明確選擇的組件：'+where);
  }
 }
 if(totalVariants>MAX_TOTAL_VARIANTS)err('角色組件變體總數超限');
 return {errors,warnings};
}
function checked(p){const v=validate(p);if(v.errors.length)fail(v.errors.join('；'));return p.characterComponents;}
function compileLook(p,request){
 const registry=checked(p);
 if(!exact(request,['character','look','at','durationMs','batchId'])||!id(request.character)||!id(request.look)||!id(request.batchId)||request.batchId.length>58||!integer(request.at,0,D.maxMs)||!integer(request.durationMs,0,D.maxMs)||request.at+request.durationMs>D.maxMs)fail('造型輸出需明確指定角色、造型、時間、時長及唯一批次 ID');
 const profile=registry?.profiles.find(x=>x.character===request.character),look=profile?.looks.find(x=>x.id===request.look);
 if(!profile||!look)fail('找不到已登記角色造型');
 const selections=new Map(look.parts.map(x=>[x.slot,x.variant]));
 const ordered=[...profile.components].sort((a,b)=>a.layer-b.layer||a.slot.localeCompare(b.slot));
 const usedIds=new Set((p.scenes||[]).flatMap(s=>(s.pages||[]).flatMap(pg=>(pg.cues||[]).map(c=>c?.id))));
 if(request.durationMs>0&&ordered.every(c=>selections.get(c.slot)===null))fail('全部移除造型只支援立即移除，時長須為 0');
 const cues=ordered.map((c,index)=>{
  const cueId=request.batchId+'_'+(index+1);if(!id(cueId)||usedIds.has(cueId))fail('造型輸出 cue ID 已存在：'+cueId);
  const selected=selections.get(c.slot);
  if(selected===null)return {id:cueId,type:'sprite.remove',at:request.at,slot:c.slot};
  const v=c.variants.find(x=>x.id===selected);
  return {id:cueId,type:'sprite.set',at:request.at,slot:c.slot,asset:v.asset,layer:c.layer,x:v.x,y:v.y,scale:v.scale,opacity:v.opacity,character:profile.character,role:c.role,durationMs:request.durationMs};
 });
 return clone(cues);
}
function insertLook(p,request){
 if(!exact(request,['scene','page','character','look','at','durationMs','batchId'])||!id(request.scene)||!id(request.page))fail('造型插入需要明確的目標場次／頁 ID');
 const v=D.validate(p);if(v.errors.length)fail('既有演出無效：'+v.errors.join('；'));
 const scene=p.scenes.find(s=>s.id===request.scene),page=scene?.pages.find(pg=>pg.id===request.page);
 if(!page)fail('找不到目標演出頁');
 const {scene:sceneId,page:pageId,...plan}=request,cues=compileLook(p,plan);
 if(page.cues.length+cues.length>D.maxCues)fail('插入造型後，本頁演出 cue 超過容量');
 const slots=new Set(cues.map(c=>c.slot)),layers=new Set(cues.filter(c=>c.type==='sprite.set').map(c=>c.layer));
 // Existing manually-authored sets may already claim a slot. Do not take
 // over an unowned or other character's stable slot by guessing.
 for(const sc of p.scenes)for(const pg of sc.pages)for(const c of pg.cues){
  if(c.type==='sprite.set'&&slots.has(c.slot)&&c.character!==request.character)fail('既有演出 slot 不屬於此角色，先明確修正角色配置：'+c.slot);
 }
 for(const c of page.cues){
  if(c.at!==request.at)continue;
  if((c.type==='sprite.set'||c.type==='sprite.remove')&&slots.has(c.slot))fail('目標頁同時序已有相同 slot，請先明確處理既有 cue：'+c.slot);
  if(c.type==='sprite.set'&&layers.has(c.layer))fail('目標頁同時序已有相同圖層，請明確調整圖層次序：'+c.layer);
 }
 const end=Math.max(request.at,...cues.map(c=>c.at+(c.durationMs??0)));
 if(page.direction&&page.direction.durationMs<end)fail('目標頁作者指定的演出時長不足，請先調整，不自動改動');
 const next=clone(p),target=next.scenes.find(s=>s.id===sceneId).pages.find(pg=>pg.id===pageId);
 target.cues.push(...clone(cues));
 const check=D.validate(next);if(check.errors.length)fail('造型插入後演出無效：'+check.errors.join('；'));
 return {project:next,cues:clone(cues),scene:sceneId,page:pageId};
}
function runtimeProjection(p,{acknowledgeAuthoringOnly=false}={}){
 checked(p);
 const d=D.validate(p);if(d.errors.length)fail(d.errors.join('；'));
 if(p.characterComponents!==undefined&&acknowledgeAuthoringOnly!==true)fail('須明確核准建立執行副本：造型清冊只是作者工具，未插入的造型不會成為遊戲演出');
 const next=clone(p),had=next.characterComponents!==undefined;
 delete next.characterComponents;
 return {project:next,warnings:had?['執行副本省略作者角色組件清冊；只保留作者已明確插入的普通演出 cue。']:[]};
}
return {empty,validate,compileLook,insertLook,runtimeProjection,KINDS,ROLES,MAX_PROFILES,MAX_COMPONENTS,MAX_VARIANTS,MAX_LOOKS,MAX_TOTAL_VARIANTS};
});
