(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./direction.js'):root.UGEDirection,typeof module==='object'?require('./renpy-graph-av.js'):root.UGERenpyGraphAV,typeof module==='object'?require('./godot-adapter.js'):root.UGEGodot);if(typeof module==='object')module.exports=api;else root.UGERenpyGraphAVAudio=api;})(globalThis,function(C,D,A,G){
'use strict';
const FORMAT='uge-renpy-graph-av-audio',AUDIO_RUNTIME_REVISION='3',MAX_WAV=16*1024*1024,MAX_MEDIA=32*1024*1024,MAX_SECONDS=30,encoder=new TextEncoder();
const loops=['bgm','ambience'],transients=['sfx','voice'],channels=[...loops,...transients];
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),ascii=(a,i,t)=>[...t].every((c,k)=>a[i+k]===c.charCodeAt(0)),u16=(a,i)=>a[i]+a[i+1]*256,u32=(a,i)=>a[i]+a[i+1]*256+a[i+2]*65536+a[i+3]*16777216;
function wavInfo(b){
 if(b.length<44||!ascii(b,0,'RIFF')||!ascii(b,8,'WAVE')||u32(b,4)+8!==b.length)return null;
 let i=12,fmt=null,data=0,hasData=false;
 while(i+8<=b.length){
  const len=u32(b,i+4),o=i+8,end=o+len;if(end+(len%2)>b.length)return null;
  if(ascii(b,i,'fmt ')){if(fmt||len!==16||u16(b,o)!==1||u16(b,o+14)!==16)return null;
   const channels=u16(b,o+2),rate=u32(b,o+4),align=u16(b,o+12);
   if(![1,2].includes(channels)||rate<8000||rate>192000||align!==channels*2||u32(b,o+8)!==rate*align)return null;
   fmt={channels,rate,align};
  }else if(ascii(b,i,'data')){if(hasData||!fmt)return null;hasData=true;data=len;}
  i=end+(len%2);
 }
 if(i!==b.length||!fmt||!data||data%fmt.align!==0)return null;
 return {...fmt,frames:data/fmt.align,durationSeconds:data/fmt.align/fmt.rate};
}
function neededMedia(p){return [...new Set(p.scenes.flatMap(s=>s.pages.flatMap(pg=>pg.cues.filter(c=>c.type==='sprite.set'||c.type==='audio.play').map(c=>c.asset))))].sort();}
function visualProject(p){const q=C.clone(p);q.assets=q.assets.filter(a=>a.kind!=='audio');for(const s of q.scenes)for(const pg of s.pages)pg.cues=pg.cues.filter(c=>!c.type.startsWith('audio.'));return q;}
function partition(p,options={}){
 const errors=[],warnings=[],visual=[],audio=[],metadata=new Map(),seen=new Set(),required=new Set(neededMedia(p)),assets=new Map(p.assets.map(a=>[a.id,a]));
 if(!plain(options)||Object.keys(options).some(k=>k!=='media')||!Array.isArray(options.media??[]))return {errors:['RenPy Graph AV Audio 素材選項須為 {media:[{id,mime,bytes}]}'],warnings,visual,audio};
 let total=0;
 for(const a of p.assets)if(a.kind==='audio'&&!required.has(a.id))warnings.push('未引用音訊素材不打包：'+a.id);
 for(const m of options.media??[]){
  if(!plain(m)||Object.keys(m).length!==3||Object.keys(m).some(k=>!['id','mime','bytes'].includes(k))||typeof m.id!=='string'||typeof m.mime!=='string'){errors.push('素材項目格式錯誤');continue;}
  if(seen.has(m.id)){errors.push('重複供應素材：'+m.id);continue;}seen.add(m.id);
  if(!required.has(m.id)){errors.push('不應供應未引用素材：'+m.id);continue;}
  const a=assets.get(m.id),b=m.bytes instanceof Uint8Array?m.bytes:m.bytes instanceof ArrayBuffer?new Uint8Array(m.bytes):null;
  if(!b){errors.push('素材必須為位元組：'+m.id);continue;}total+=b.byteLength;if(total>MAX_MEDIA)continue;
  if(a?.kind==='image'){visual.push({...m,bytes:b});continue;}
  if(!a||a.kind!=='audio'||a.status!=='approved'||!D.safeMediaPath(a.path,'audio')||!a.path.toLowerCase().endsWith('.wav')||!['audio/wav','audio/x-wav','audio/wave','audio/vnd.wave'].includes(m.mime.toLowerCase())||b.byteLength>MAX_WAV){errors.push('只支援核准 PCM WAV 音訊：'+m.id);continue;}
  const info=wavInfo(b);if(!info){errors.push('音訊不是合法 16-bit PCM WAV：'+m.id);continue;}
  metadata.set(m.id,info);audio.push({id:m.id,path:'uge_media/'+m.id+'.wav',bytes:new Uint8Array(b),...info});
 }
 for(const id of required)if(!seen.has(id))errors.push('缺少核准素材實檔：'+id);
 if(total>MAX_MEDIA)errors.push('素材合計超過 32 MiB');
 for(const s of p.scenes)for(const pg of s.pages)for(const c of pg.cues)if(c.type==='audio.play'&&transients.includes(c.channel)&&metadata.get(c.asset)?.durationSeconds>MAX_SECONDS)errors.push('單次音效或語音不得超過 30 秒：'+c.id);
 return {errors,warnings,visual,audio:audio.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)};
}
function preflight(p,options={}){
 const errors=[],warnings=[];
 try{const v=C.validate(p);errors.push(...v.errors);warnings.push(...v.warnings);}catch{errors.push('專案驗證失敗');}
 if(errors.length)return {errors,warnings};
 for(const a of p.assets)if(Object.keys(a).some(k=>!['id','name','kind','path','status','notes'].includes(k)))errors.push('不支援額外素材欄位：'+a.id);
 for(const scene of p.scenes)for(const pg of scene.pages){
  const seenTransient=new Set();
  for(const c of pg.cues)if(c.type.startsWith('audio.')){
   if(c.at!==0||(c.durationMs??0)!==0)errors.push('本版只支援頁入口即時音訊，不支援延遲／音量內插：'+c.id);
   if(c.type==='audio.play'&&c.loop!==loops.includes(c.channel))errors.push('BGM／環境聲必須循環，SFX／語音必須單次播放：'+c.id);
   if(transients.includes(c.channel)){
    if(seenTransient.has(c.channel)||c.type==='audio.volume')errors.push('單次通道每頁只允許一個 play 或 stop；不支援獨立音量 cue：'+c.id);
    seenTransient.add(c.channel);
   }
  }
 }
 if(errors.length)return {errors,warnings};
 const m=partition(p,options);errors.push(...m.errors);warnings.push(...m.warnings);
 if(errors.length)return {errors,warnings};
 const v=A.preflight(visualProject(p),{media:m.visual});errors.push(...v.errors);warnings.push(...v.warnings);
 warnings.push('原生即時 PCM WAV 音訊非樣本精確：背景循環還原來源／音量，回退／載入從頭播放；單次音效與語音不重播。玩家使用 Graph Back 回退，停用原生 RenPy 歷史回退。');
 return {errors,warnings};
}
function canonical(x){if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';if(plain(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';return JSON.stringify(x);}
function rev(p,base,media){let a=2166136261,b=2246822507,n=0;const feed=x=>{a=Math.imul(a^x,16777619)>>>0;b=Math.imul(b^x,3266489909)>>>0;n++;};const text=FORMAT+'\0'+AUDIO_RUNTIME_REVISION+'\0'+base.revision+'\0'+canonical(p);for(let i=0;i<text.length;i++)feed(text.charCodeAt(i));for(const m of media){for(const c of m.path+'\0')feed(c.charCodeAt(0));for(const v of m.bytes)feed(v);feed(256);}return 'renpy-graph-av-audio'+AUDIO_RUNTIME_REVISION+'-'+n+'-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');}
const initialLoops=()=>Object.fromEntries(loops.map(c=>[c,{asset:null,volume:1}]));
function nextLoops(prior,commands){const next=C.clone(prior);for(const c of commands)if(loops.includes(c.channel)){
 if(c.type==='audio.play')next[c.channel]={asset:c.asset,volume:c.volume};
 else if(c.type==='audio.stop')next[c.channel].asset=null;
 else next[c.channel].volume=c.volume;
}return next;}
function expand(base,p,audio){
 const nodes={},index=new Map(),queue=[],sceneMap=new Map(p.scenes.map(s=>[s.id,s]));let bytes=0;
 function add(baseId,prior){const key=baseId+'\0'+canonical(prior);if(index.has(key))return index.get(key);if(index.size>=G.MAX_NODES)throw Error('音訊舞台狀態圖超過節點上限');const id='aud'+index.size;index.set(key,id);queue.push({id,baseId,prior});return id;}
 const entry=add(base.entry,initialLoops());
 for(let i=0;i<queue.length;i++){
  const {id,baseId,prior}=queue[i],src=base.nodes[baseId],page=src.display.type==='page'?sceneMap.get(src.position.scene).pages[src.position.index]:null;
  const commands=page?page.cues.filter(c=>c.type.startsWith('audio.')):[],audioLoops=nextLoops(prior,commands);
  const node={...src,audioCommands:commands,audioLoops,edges:src.edges.map(e=>({...e,target:add(e.target,audioLoops)}))};
  bytes+=encoder.encode(JSON.stringify(node)).length+id.length+8;if(bytes>A.MAX_NODE_BYTES)throw Error('音訊舞台狀態圖超過 24 MiB');nodes[id]=node;
 }
 const graph={...base,format:FORMAT,revision:rev(p,base,audio),entry,nodes,audioMedia:Object.fromEntries(audio.map(({id,path,channels,rate,frames})=>[id,{path,channels,rate,frames}]))};
 if(encoder.encode(JSON.stringify(graph)).length>A.MAX_NODE_BYTES)throw Error('音訊舞台狀態圖超過 24 MiB');
 return graph;
}
function buildGraph(p,options={}){const v=preflight(p,options);if(v.errors.length)throw Error(v.errors.join('\n'));const m=partition(p,options);return expand(A.buildGraph(visualProject(p),{media:m.visual}),p,m.audio);}
const AUDIO_PY=`
    UGE_AUDIO_CHANNELS = ("bgm", "ambience", "sfx", "voice")
    UGE_AUDIO_LOOPS = ("bgm", "ambience")
    UGE_AUDIO_TRANSIENTS = ("sfx", "voice")

    def uge_graph_audio_plan(route, mode):
        # Pure data projection: forward only plays newly entered page cues;
        # recovery never plays previous one-shot commands.
        node = uge_graph["nodes"][route[-1]]
        if mode not in ("forward", "start", "restore"):
            raise ValueError("Invalid audio transition")
        out = []
        if mode != "forward":
            for ch in UGE_AUDIO_CHANNELS:
                out.append({"type": "audio.stop", "channel": ch})
            for ch in UGE_AUDIO_LOOPS:
                value = node["audioLoops"][ch]
                if value["asset"] is not None:
                    out.append({"type": "audio.play", "channel": ch, "asset": value["asset"], "loop": True, "volume": value["volume"]})
                else:
                    out.append({"type": "audio.volume", "channel": ch, "volume": value["volume"]})
        if mode == "forward":
            out.extend(node["audioCommands"])
        elif mode == "start":
            out.extend(c for c in node["audioCommands"] if c["channel"] in UGE_AUDIO_TRANSIENTS)
        return uge_copy.deepcopy(out)

    import os as uge_slot_os
    import tempfile as uge_slot_tempfile
    import stat as uge_slot_stat
    UGE_AUDIO_SLOT_NAME = "uge-audio-route-slot.json"

    def uge_graph_audio_slot_path():
        # Native configured save namespace; fixed adapter-owned name.
        root = renpy.config.savedir
        if not isinstance(root, str) or not root:
            raise ValueError("Save directory not available")
        return uge_slot_os.path.join(root, UGE_AUDIO_SLOT_NAME)

    def uge_graph_audio_slot_exists():
        try:
            path = uge_graph_audio_slot_path()
            info = uge_slot_os.lstat(path)
            return uge_slot_stat.S_ISREG(info.st_mode) and info.st_size <= UGE_GRAPH_MAX_SAVE_BYTES
        except (OSError, ValueError):
            return False

    def uge_graph_audio_write_slot(route):
        data = uge_graph_save_text(route).encode("utf-8")
        path = uge_graph_audio_slot_path()
        folder = uge_slot_os.path.dirname(path)
        uge_slot_os.makedirs(folder, exist_ok=True)
        temp = None
        try:
            # A failed write cannot truncate an existing valid slot.
            with uge_slot_tempfile.NamedTemporaryFile(dir=folder, prefix=".uge-route-", delete=False) as handle:
                temp = handle.name
                handle.write(data)
                handle.flush()
                uge_slot_os.fsync(handle.fileno())
            uge_slot_os.replace(temp, path)
            temp = None
        finally:
            if temp is not None:
                try:
                    uge_slot_os.unlink(temp)
                except OSError:
                    pass

    def uge_graph_audio_read_slot():
        path = uge_graph_audio_slot_path()
        if not uge_graph_audio_slot_exists():
            raise ValueError("Save missing, invalid, or too large")
        with open(path, "rb") as handle:
            raw = handle.read(UGE_GRAPH_MAX_SAVE_BYTES + 1)
        if len(raw) > UGE_GRAPH_MAX_SAVE_BYTES:
            raise ValueError("Save too large")
        return uge_graph_restore_text(raw.decode("utf-8"))

    def uge_graph_audio_save_ui(route):
        try:
            uge_graph_audio_write_slot(route)
            renpy.notify("Story route saved.")
        except (OSError, UnicodeError, ValueError):
            renpy.notify("Could not save story route.")

    def uge_graph_audio_load_ui():
        try:
            return uge_graph_audio_read_slot()
        except (OSError, UnicodeError, ValueError):
            renpy.notify("Could not load story route.")
            return None

    def uge_graph_audio_apply(route, mode):
        for a in uge_graph_audio_plan(route, mode):
            channel = "uge_graph_" + a["channel"]
            if a["type"] == "audio.stop":
                renpy.music.stop(channel=channel, fadeout=0)
            elif a["type"] == "audio.play":
                renpy.music.stop(channel=channel, fadeout=0)
                renpy.music.set_volume(a["volume"], delay=0, channel=channel)
                renpy.music.play(uge_graph["audioMedia"][a["asset"]]["path"], channel=channel, loop=a["loop"], fadeout=0, fadein=0)
            elif a["type"] == "audio.volume":
                renpy.music.set_volume(a["volume"], delay=0, channel=channel)
            else:
                raise ValueError("Unsupported audio operation")
`;
const REGISTER=`
# Rollback uses the exact graph Back button: disable RenPy historical rollback
# so that its automatic music-history restoration cannot replay transient cues.
define config.rollback_enabled = False
define config.save = False
define config.has_autosave = False
define config.has_sync = False
init -1 python:
    renpy.music.register_channel("uge_graph_bgm", mixer="music", loop=True)
    renpy.music.register_channel("uge_graph_ambience", mixer="music", loop=True)
    renpy.music.register_channel("uge_graph_sfx", mixer="sfx", loop=False)
    renpy.music.register_channel("uge_graph_voice", mixer="voice", loop=False)
`;
function compile(p,options={}){
 const graph=buildGraph(p,options),m=partition(p,options),base=A.compile(visualProject(p),{media:m.visual});let r=base['game/uge_graph_runtime.rpy'];
 const replace=(from,to)=>{if(!r.includes(from))throw Error('RenPy Graph AV Audio template changed: '+from);r=r.replace(from,to);};
 replace('"uge-renpy-graph-av" or uge_graph.get','"'+FORMAT+'" or uge_graph.get');
 replace('\ndefault uge_graph_route',AUDIO_PY+'\ndefault uge_graph_route');
 replace('    $ uge_graph_save_revision = uge_graph["revision"]','    $ uge_graph_save_revision = uge_graph["revision"]\n    $ uge_graph_audio_apply(uge_graph_route, "start")');
 replace('    $ uge_graph_route = uge_graph_command(uge_graph_route, _return)',`    if _return == ("load_slot", None):
        $ uge_graph_loaded_route = uge_graph_audio_load_ui()
        if uge_graph_loaded_route is not None:
            $ uge_graph_route = uge_graph_loaded_route
            $ uge_graph_audio_apply(uge_graph_route, "restore")
    else:
        $ uge_graph_route = uge_graph_command(uge_graph_route, _return)
        $ uge_graph_audio_apply(uge_graph_route, "forward" if _return[0] == "edge" else "start" if _return[0] == "restart" else "restore")`);
 replace('textbutton "Save" action FileSave(1, confirm=False)', 'textbutton "Save" action Function(uge_graph_audio_save_ui, uge_graph_route)');
 replace('textbutton "Load" action FileLoad(1, confirm=False) sensitive FileLoadable(1)', 'textbutton "Load" action Return(("load_slot", None)) sensitive uge_graph_audio_slot_exists()');
 replace('label after_load:\n    if uge_graph_save_revision != uge_graph["revision"]:\n        $ renpy.error("Incompatible UGE graph save revision")\n    $ uge_graph_validate_route(uge_graph_route)\n    return',`label after_load:
    $ renpy.error("Native saves are disabled. Use the story JSON slot.")
    return

label uge_graph_start_from_slot:
    $ uge_graph_loaded_route = uge_graph_audio_load_ui()
    if uge_graph_loaded_route is None:
        jump start
    $ uge_graph_route = uge_graph_loaded_route
    $ uge_graph_save_revision = uge_graph["revision"]
    $ uge_graph_audio_apply(uge_graph_route, "restore")
    jump uge_graph_loop`);
 const old=JSON.parse(base['game/uge_graph.json']).revision;
 const out={...base,'game/uge_graph.json':JSON.stringify(graph),'game/uge_graph_runtime.rpy':r,'game/uge_graph_shell.rpy':base['game/uge_graph_shell.rpy'].replace(old,graph.revision).replace('UGE-graph-av1','UGE-graph-av-audio'+AUDIO_RUNTIME_REVISION).replace('textbutton "Load" action FileLoad(1, confirm=False) sensitive FileLoadable(1)','textbutton "Load" action Start("uge_graph_start_from_slot") sensitive uge_graph_audio_slot_exists()')+REGISTER,'README.txt':'Isolated RenPy AV Audio exact narrative graph. Immediate PCM WAV BGM/ambience loops and one-shot SFX/voice; visual PNG and 50ms direction; route Back/load restore loops but never explicitly replay old one-shots. Native engine historical rollback and native pickle saves disabled; use Graph Back and single atomic route JSON slot. No sample-accurate timing. SDK not included.\n'};
 for(const a of m.audio)out['game/'+a.path]=a.bytes;
 return out;
}
return {neededMedia,preflight,buildGraph,compile,MAX_WAV,MAX_MEDIA,MAX_SECONDS};
});
