/* Distinct visual-only RenPy exact-graph export; no authored executable source. */
(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./direction.js'):root.UGEDirection,typeof module==='object'?require('./renpy-graph.js'):root.UGERenpyGraph,typeof module==='object'?require('./godot-adapter.js'):root.UGEGodot);if(typeof module==='object')module.exports=api;else root.UGERenpyGraphAV=api;})(globalThis,function(C,D,A,G){
'use strict';
const FORMAT='uge-renpy-graph-av',TICK_MS=50,MAX_NODE_BYTES=A.MAX_GRAPH_BYTES,MAX_IMAGE=8*1024*1024,MAX_MEDIA=32*1024*1024,MAX_DIM=8192,MAX_PIXELS=16*1024*1024;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),ascii=(b,n,t)=>[...t].every((c,i)=>b[n+i]===c.charCodeAt(0)),read32=(b,i)=>b[i]*16777216+b[i+1]*65536+b[i+2]*256+b[i+3],encoder=new TextEncoder();
function neededMedia(p){return [...new Set(p.scenes.flatMap(s=>s.pages.flatMap(pg=>pg.cues.filter(c=>c.type==='sprite.set').map(c=>c.asset))))].sort();}
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc32(b,start,end){let c=0xffffffff;for(let i=start;i<end;i++)c=(c>>>8)^crcTable[(c^b[i])&255];return (c^0xffffffff)>>>0;}
function pngInfo(b){
 if(b.length<45||!D.signatureMatches('asset.png',b.subarray(0,64))||read32(b,8)!==13||!ascii(b,12,'IHDR'))return null;
 const w=read32(b,16),h=read32(b,20);
 if(w<1||h<1||w>MAX_DIM||h>MAX_DIM||w*h>MAX_PIXELS)return null;
 let p=8,idat=false,done=false;
 while(p+12<=b.length){const len=read32(b,p),end=p+12+len;
  if(end>b.length||crc32(b,p+4,end-4)!==read32(b,end-4)||ascii(b,p+4,'acTL')||ascii(b,p+4,'fcTL')||ascii(b,p+4,'fdAT'))return null;
  if(ascii(b,p+4,'IDAT'))idat=true;
  if(ascii(b,p+4,'IEND')){if(len!==0||end!==b.length)return null;done=true;break;}
  p=end;
 }
 return idat&&done?{width:w,height:h}:null;
}
function mediaCheck(p,options){
 const errors=[],warnings=[],media=[],required=new Set(neededMedia(p)),assets=new Map(p.assets.map(a=>[a.id,a])),seen=new Set();
 if(!plain(options)||Object.keys(options).some(k=>k!=='media')||!Array.isArray(options.media??[]))return {errors:['RenPy Graph AV 素材選項須為 {media:[{id,mime,bytes}]}'],warnings,media};
 for(const a of p.assets)if(!required.has(a.id))warnings.push('未引用素材保留於作者清冊，不打包：'+a.id);
 for(const id of required){const a=assets.get(id);if(!a||a.kind!=='image'||a.status!=='approved'||!D.safeMediaPath(a.path,'image')||!a.path.toLowerCase().endsWith('.png'))errors.push('RenPy Graph AV 只支援核准靜態 PNG：'+id);}
 let total=0;
 for(const m of options.media??[]){
  if(!plain(m)||Object.keys(m).length!==3||Object.keys(m).some(k=>!['id','mime','bytes'].includes(k))||typeof m.id!=='string'||typeof m.mime!=='string'){errors.push('素材項目格式錯誤');continue;}
  if(seen.has(m.id)){errors.push('重複供應素材：'+m.id);continue;}seen.add(m.id);
  if(!required.has(m.id)){errors.push('不應供應未引用素材：'+m.id);continue;}
  const a=assets.get(m.id),b=m.bytes instanceof Uint8Array?m.bytes:m.bytes instanceof ArrayBuffer?new Uint8Array(m.bytes):null;
  if(!b||b.byteLength>MAX_IMAGE||!a?.path?.toLowerCase().endsWith('.png')||m.mime.toLowerCase()!=='image/png'){errors.push('素材 MIME、路徑或大小不符：'+m.id);continue;}
  total+=b.byteLength;if(total>MAX_MEDIA)continue;
  const info=pngInfo(b);if(!info){errors.push('素材 PNG 結構、靜態或尺寸不符：'+m.id);continue;}
  media.push({id:m.id,path:'uge_media/'+m.id+'.png',bytes:new Uint8Array(b),...info});
 }
 for(const id of required)if(!seen.has(id))errors.push('缺少核准素材實檔：'+id);
 if(total>MAX_MEDIA)errors.push('RenPy Graph AV 素材總大小超過 32 MiB');
 return {errors,warnings,media:media.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)};
}
function stripped(p){const q=C.clone(p);q.assets=[];for(const s of q.scenes)for(const pg of s.pages){pg.cues=[];delete pg.direction;}return q;}
function preflight(p,options={}){
 const errors=[],warnings=[];
 try{const v=C.validate(p);errors.push(...v.errors);warnings.push(...v.warnings);}catch{errors.push('RenPy Graph AV 專案驗證失敗');}
 if(errors.length)return {errors,warnings};
 for(const a of p.assets)if(Object.keys(a).some(k=>!['id','name','kind','path','status','notes'].includes(k)))errors.push('RenPy Graph AV 不支援額外素材欄位：'+a.id);
 for(const t of p.tables)if(t.columns.some(c=>c.type==='asset'))errors.push('RenPy Graph AV 尚不支援資料表的素材引用：'+t.id);
 if(p.playerCommands!=null)errors.push('RenPy Graph AV 不支援玩家自由指令');
 for(const s of p.scenes)for(const pg of s.pages){
  if(pg.direction&&pg.direction.durationMs%TICK_MS!==0)errors.push('頁時長須為 50ms 的倍數：'+pg.id);
  for(const c of pg.cues){
   if(c.type.startsWith('audio.'))errors.push('RenPy Graph AV 本版僅視覺，不支援音訊 cue：'+c.id);
   else if(c.at%TICK_MS!==0||(c.durationMs??0)%TICK_MS!==0)errors.push('視覺 cue 時間須為 50ms 的倍數：'+c.id);
  }
 }
 if(errors.length)return {errors,warnings};
 const m=mediaCheck(p,options);errors.push(...m.errors);warnings.push(...m.warnings);
 if(errors.length)return {errors,warnings};
 const base=A.preflight(stripped(p));errors.push(...base.errors);warnings.push(...base.warnings);
 warnings.push('RenPy Graph AV 使用 50ms 的確定性取樣畫面；原生顯示更新率、fit 與像素捨入依引擎。退回／載入可復原路線與對應舞台；頁面演出不保存牆鐘進度。提前翻頁套用上頁演出終值。');
 return {errors,warnings};
}
function canonical(x){if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';if(plain(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';return JSON.stringify(x);}
function revision(p,media){
 let a=2166136261,b=2246822507,n=0;const feed=x=>{a=Math.imul(a^x,16777619)>>>0;b=Math.imul(b^x,3266489909)>>>0;n++;};
 const text=FORMAT+'\0'+canonical(p);for(let i=0;i<text.length;i++)feed(text.charCodeAt(i));
 for(const m of media){for(const c of m.path+'\0')feed(c.charCodeAt(0));for(const v of m.bytes)feed(v);feed(256);}
 return 'renpy-graph-av1-'+n+'-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
}
const direction=D.portableRuntime(),stageOnly=s=>({sprites:s.sprites,camera:s.camera,transition:s.transition});
function expand(base,p,media){
 const nodes={},index=new Map(),queue=[],sceneMap=new Map(p.scenes.map(s=>[s.id,s]));let totalBytes=0;
 function add(nodeId,prior){
  // Distinguish the same story state reached with different inherited stage.
  const key=nodeId+'\0'+canonical(prior),existing=index.get(key);if(existing)return existing;
  if(index.size>=G.MAX_NODES)throw Error('RenPy Graph AV 舞台擴展節點超過上限');
  const id='av'+index.size;index.set(key,id);queue.push({id,nodeId,prior});return id;
 }
 const entry=add(base.entry,direction.initial());
 for(let i=0;i<queue.length;i++){
  const {id,nodeId,prior}=queue[i],src=base.nodes[nodeId],pg=src.display.type==='page'?sceneMap.get(src.position.scene).pages[src.position.index]:null;
  const timeline=pg?direction.compile(pg,prior):null,end=timeline?timeline.end:prior,frames=[];
  const timed=pg&&(pg.direction!==undefined||pg.cues.some(c=>c.at>0||(c.durationMs??0)>0)),duration=timed?timeline.durationMs:0;
  for(let ms=0;ms<=duration;ms+=TICK_MS){
   const frame=stageOnly(timeline?direction.sample(timeline,ms):prior);frames.push(frame);
   totalBytes+=encoder.encode(JSON.stringify(frame)).length+1;
   if(totalBytes>MAX_NODE_BYTES)throw Error('RenPy Graph AV 狀態圖超過 24 MiB');
  }
  const node={...src,avFrames:frames,avDurationMs:duration,edges:src.edges.map(e=>({...e,target:add(e.target,end)}))};
  totalBytes+=encoder.encode(JSON.stringify({...node,avFrames:[]})).length+id.length+8;
  if(totalBytes>MAX_NODE_BYTES)throw Error('RenPy Graph AV 狀態圖超過 24 MiB');
  nodes[id]=node;
 }
 const graph={...base,format:FORMAT,revision:revision(p,media),entry,nodes,media:Object.fromEntries(media.map(m=>[m.id,{path:m.path,width:m.width,height:m.height}]))};
 if(encoder.encode(JSON.stringify(graph)).length>MAX_NODE_BYTES)throw Error('RenPy Graph AV 狀態圖超過 24 MiB');
 return graph;
}
function buildGraph(p,options={}){const v=preflight(p,options);if(v.errors.length)throw Error(v.errors.join('\n'));return expand(A.buildGraph(stripped(p)),p,mediaCheck(p,options).media);}
const AV_PY=`
    def uge_graph_av_frame(route, tick):
        node = uge_graph["nodes"][route[-1]]
        return uge_copy.deepcopy(node["avFrames"][max(0, min(int(tick), len(node["avFrames"])-1))])

    def uge_graph_av_count(route):
        return len(uge_graph["nodes"][route[-1]]["avFrames"])

    def uge_graph_av_sprite(sprite, camera):
        width, height = 720, 405
        bg = sprite["role"] == "background"
        face = sprite["role"] == "expression"
        fitted = Transform(uge_graph["media"][sprite["asset"]]["path"], xysize=(int(width * (1 if bg else 0.32 if face else 0.5)), int(height * (1 if bg else 0.45 if face else 0.88))), fit="cover" if bg else "contain")
        return Transform(fitted, xpos=float((sprite["x"] - camera["x"]) * camera["zoom"] + 0.5), ypos=float((sprite["y"] - camera["y"]) * camera["zoom"] + 0.5), xanchor=0.5, yanchor=0.5 if bg else 1.0, zoom=sprite["scale"]*camera["zoom"], alpha=sprite["opacity"])

screen uge_graph_av_stage(stage):
    viewport:
        xysize (720, 405)
        mousewheel False
        draggable False
        fixed:
            xysize (720, 405)
            add Solid("#111820")
            for sprite in stage["sprites"]:
                add uge_graph_av_sprite(sprite, stage["camera"]) id ("graph_av_slot_" + sprite["slot"])
            if stage["transition"] is not None:
                add Transform(Solid(stage["transition"]["color"]), alpha=stage["transition"]["opacity"]) id "graph_av_veil"
`;
function compile(p,options={}){
 const graph=buildGraph(p,options),media=mediaCheck(p,options).media,base=A.compile(stripped(p));
 // Rewrite only known static template anchors. Refuse rather than silently produce
 // a graph without the intended visual presentation if the base template changes.
 let r=base['game/uge_graph_runtime.rpy'];
 const replace=(a,b)=>{if(!r.includes(a))throw Error('RenPy Graph AV runtime template changed: '+a);r=r.replace(a,b);};
 replace('"uge-renpy-graph" or uge_graph.get','"'+FORMAT+'" or uge_graph.get');
 const split='\ndefault uge_graph_route';replace(split,AV_PY.split('\nscreen uge_graph_av_stage')[0]+split);
 r+='\nscreen uge_graph_av_stage'+AV_PY.split('\nscreen uge_graph_av_stage')[1];
 replace('    default tab = "story"','    default tab = "story"\n    default av_tick = 0');
 replace('    $ display = view["display"]','    $ display = view["display"]\n    $ av_stage = uge_graph_av_frame(uge_graph_route, av_tick)\n    if av_tick + 1 < uge_graph_av_count(uge_graph_route):\n        timer 0.05 repeat True action SetScreenVariable("av_tick", av_tick + 1)');
 // Keep controls and full RPG/table tabs. Story tab divides stage and dialogue.
 const start=r.indexOf('            if tab == "story":'),end=r.indexOf('            elif tab == "state"',start);
 if(start<0||end<0)throw Error('RenPy Graph AV story template changed');
 const original=r.slice(start,end),body=original.split('\n').slice(1).filter((line,i,all)=>i<all.length-1).map(line=>'        '+line).join('\n');
 const story=body.replace('ysize (300 if display["type"] == "choice" else 450)','ysize (220 if display["type"] == "choice" else 360)').replace('                    xfill True','                    xfill True');
 r=r.slice(0,start)+'            if tab == "story":\n                hbox:\n                    spacing 12\n                    use uge_graph_av_stage(av_stage)\n                    vbox:\n                        xsize 455\n'+story+'\n'+r.slice(end);
 const oldRevision=JSON.parse(base['game/uge_graph.json']).revision;
 const shell=base['game/uge_graph_shell.rpy'].replace(oldRevision,graph.revision).replaceAll('Universal Game Editor Narrative Graph','Universal Game Editor Visual Narrative Graph').replace('UGE-graph1','UGE-graph-av1');
 const out={'game/uge_graph.json':JSON.stringify(graph),'game/uge_graph_runtime.rpy':r,'game/uge_graph_shell.rpy':shell,'README.txt':'Isolated RenPy Visual Narrative Graph. Exact authored RPG/interaction/state routes with precomputed 50ms visual PNG sprite/camera/transition frames. No audio or free-player commands. Extract into a new folder; SDK not included. Native wall-clock animation and screen fit are approximate.\n'};
 for(const m of media)out['game/'+m.path]=m.bytes;
 return out;
}
return {neededMedia,preflight,buildGraph,compile,TICK_MS,MAX_NODE_BYTES,MAX_IMAGE,MAX_MEDIA};
});
