/* Optional native Godot static AV graph extension. Reuses the base narrative adapter;
   emits data-only stage-expanded nodes and adapter-owned native player code. */
(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./direction.js'):root.UGEDirection,typeof module==='object'?require('./godot-adapter.js'):root.UGEGodot);if(typeof module==='object')module.exports=api;else root.UGEGodotAV=api;})(globalThis,function(C,D,G){
'use strict';
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),MAX_IMAGE=8*1024*1024,MAX_WAV=16*1024*1024,MAX_MEDIA=32*1024*1024,MAX_DIM=8192,MAX_PIXELS=16*1024*1024;
const MIME={png:['image/png'],jpg:['image/jpeg'],jpeg:['image/jpeg'],webp:['image/webp'],wav:['audio/wav','audio/x-wav','audio/wave','audio/vnd.wave']};
const bytesOf=x=>x instanceof Uint8Array?x:x instanceof ArrayBuffer?new Uint8Array(x):null;
const ext=path=>path.toLowerCase().split('.').pop(),ascii=(b,i,t)=>[...t].every((c,k)=>b[i+k]===c.charCodeAt(0));
const u16be=(b,i)=>b[i]*256+b[i+1],u16le=(b,i)=>b[i]+b[i+1]*256,u24le=(b,i)=>b[i]+b[i+1]*256+b[i+2]*65536,u32le=(b,i)=>b[i]+b[i+1]*256+b[i+2]*65536+b[i+3]*16777216,u32be=(b,i)=>b[i]*16777216+b[i+1]*65536+b[i+2]*256+b[i+3];
function dimensions(bytes,format){
 let w=0,h=0;const n=bytes.length;
 if(format==='png'){
  if(n<33||u32be(bytes,8)!==13||!ascii(bytes,12,'IHDR'))return null;w=u32be(bytes,16);h=u32be(bytes,20);
  let i=8,done=false;while(i+12<=n){const len=u32be(bytes,i),end=i+12+len;if(end>n||ascii(bytes,i+4,'acTL')||ascii(bytes,i+4,'fcTL')||ascii(bytes,i+4,'fdAT'))return null;if(ascii(bytes,i+4,'IEND')){if(len!==0||end!==n)return null;done=true;break;}i=end;}if(!done)return null;
 }else if(format==='jpg'||format==='jpeg'){
  let i=2;while(i<n){if(bytes[i++]!==255)return null;while(i<n&&bytes[i]===255)i++;const marker=bytes[i++];if(marker===0xda||marker===0xd9)break;if(marker===1||marker>=0xd0&&marker<=0xd7)continue;if(i+2>n)return null;const sz=u16be(bytes,i);if(sz<2||i+sz>n)return null;
   if([0xc0,0xc1,0xc2].includes(marker)){if(sz<8)return null;h=u16be(bytes,i+3);w=u16be(bytes,i+5);break;}i+=sz;
  }
 }else if(format==='webp'){
  if(n<20||u32le(bytes,4)+8!==n)return null;
  let i=12;while(i+8<=n){const len=u32le(bytes,i+4),data=i+8,end=data+len;if(end>n||end+(len%2)>n)return null;
   if(ascii(bytes,i,'ANIM')||ascii(bytes,i,'ANMF'))return null;
   if(ascii(bytes,i,'VP8X')){if(len!==10||(bytes[data]&2))return null;w=1+u24le(bytes,data+4);h=1+u24le(bytes,data+7);}
   else if(ascii(bytes,i,'VP8 ')&&len>=10&&bytes[data+3]===0x9d&&bytes[data+4]===1&&bytes[data+5]===0x2a){const x=u16le(bytes,data+6)&0x3fff,y=u16le(bytes,data+8)&0x3fff;if(w&&w!==x||h&&h!==y)return null;w=x;h=y;}
   else if(ascii(bytes,i,'VP8L')&&len>=5&&bytes[data]===0x2f){const bits=u32le(bytes,data+1),x=1+(bits&0x3fff),y=1+((bits>>>14)&0x3fff);if(w&&w!==x||h&&h!==y)return null;w=x;h=y;}
   i=end+(len%2);
  }
  if(i!==n)return null;
 }
 return Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w<=MAX_DIM&&h<=MAX_DIM&&w*h<=MAX_PIXELS?{width:w,height:h}:null;
}
function pcmWav(b){
 // Conservative validated 16-bit integer PCM mono/stereo WAV, with full chunk bounds.
 if(b.length<44||!ascii(b,0,'RIFF')||!ascii(b,8,'WAVE')||u32le(b,4)+8!==b.length)return null;
 let i=12,fmt=null,data=null;
 while(i+8<=b.length){const len=u32le(b,i+4),o=i+8,end=o+len;if(end>b.length||end+(len%2)>b.length)return null;
  if(ascii(b,i,'fmt ')){if(fmt||len<16||u16le(b,o)!==1||u16le(b,o+14)!==16)return null;
   const channels=u16le(b,o+2),rate=u32le(b,o+4),byteRate=u32le(b,o+8),align=u16le(b,o+12);
   if(![1,2].includes(channels)||rate<8000||rate>192000||align!==channels*2||byteRate!==rate*align)return null;
   fmt={channels,rate,align};
  }else if(ascii(b,i,'data')){if(data!==null)return null;data=len;}
  i=end+(len%2);
 }
 if(i!==b.length||!fmt||!data||data%fmt.align!==0)return null;
 return {channels:fmt.channels,rate:fmt.rate,frames:data/fmt.align};
}
function neededMedia(p){return [...new Set(p.scenes.flatMap(s=>s.pages.flatMap(pg=>pg.cues.filter(c=>c.type==='sprite.set'||c.type==='audio.play').map(c=>c.asset))))].sort();}
function mediaCheck(p,options={}){
 const errors=[],warnings=[],normalized=[],media=plain(options)?options.media??[]:null;
 if(!plain(options)||Object.keys(options).some(k=>k!=='media')||!Array.isArray(media))return {errors:['Godot AV 素材需 {media:[{id,mime,bytes}]}。'],warnings,normalized};
 const required=new Set(neededMedia(p)),seen=new Set(),assets=new Map(p.assets.map(a=>[a.id,a]));
 for(const a of p.assets)if(!required.has(a.id))warnings.push('未引用素材保留於作者清冊、不打包：'+a.id);
 for(const id of required){const a=assets.get(id);if(!a||!MIME[ext(a.path)])errors.push('Godot AV 暫限 PNG/JPEG/靜態 WebP、16-bit PCM WAV：'+id);}
 let total=0;
 for(const m of media){
  if(!plain(m)||Object.keys(m).some(k=>!['id','mime','bytes'].includes(k))||typeof m.id!=='string'||typeof m.mime!=='string'){errors.push('Godot AV 素材格式無效');continue;}
  if(seen.has(m.id)){errors.push('重複供應素材：'+m.id);continue;}seen.add(m.id);
  if(!required.has(m.id)){errors.push('不應供應未引用素材：'+m.id);continue;}
  const a=assets.get(m.id),b=bytesOf(m.bytes),format=a?ext(a.path):'';
  if(!a||a.status!=='approved'||!D.safeMediaPath(a.path,a.kind)||!MIME[format]){errors.push('素材未核准或不支援格式：'+m.id);continue;}
  if(!b||b.byteLength<12||b.byteLength>(a.kind==='image'?MAX_IMAGE:MAX_WAV)){errors.push('素材空白、位元組或大小無效：'+m.id);continue;}
  total+=b.byteLength;if(total>MAX_MEDIA)continue;
  if(!MIME[format].includes(m.mime.toLowerCase())||!D.signatureMatches(a.path,b.subarray(0,64))){errors.push('素材 MIME／檔頭不符：'+m.id);continue;}
  const info=a.kind==='image'?dimensions(b,format):pcmWav(b);
  if(!info){errors.push('素材尺寸、靜態圖片結構或 16-bit PCM WAV 結構無效：'+m.id);continue;}
  normalized.push({id:m.id,kind:a.kind,mime:MIME[format][0],path:'uge_media/'+m.id+'.'+format,info,bytes:new Uint8Array(b)});
 }
 for(const id of required)if(!seen.has(id))errors.push('缺少核准素材實檔：'+id);
 if(total>MAX_MEDIA)errors.push('Godot AV 素材合計超過 32 MiB');
 normalized.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return {errors,warnings,normalized};
}
function stripped(p){
 const q=C.clone(p);q.assets=[];
 for(const s of q.scenes)for(const pg of s.pages){pg.cues=[];delete pg.direction;}
 return q;
}
function preflight(p,options={}){
 const errors=[],warnings=[];
 try{const v=C.validate(p);errors.push(...v.errors);warnings.push(...v.warnings);}catch{errors.push('專案資料無法驗證');}
 if(errors.length)return {errors,warnings};
 for(const a of p.assets)if(Object.keys(a).some(k=>!['id','name','kind','path','status','notes'].includes(k)))errors.push('Godot AV 尚不支援額外素材欄位：'+a.id);
 for(const t of p.tables)if(t.columns.some(c=>c.type==='asset'))errors.push('Godot AV 目前尚不支援資產引用欄位：'+t.id);
 for(const scene of p.scenes)for(const pg of scene.pages){
  if(pg.direction!==undefined)errors.push('Godot AV 靜態模式不支援明定頁演出時長：'+pg.id);
  for(const c of pg.cues){
   if(c.at!==0||(c.durationMs??0)!==0||c.type==='transition'&&c.style!=='cut')errors.push('Godot AV 尚不支援延時、內插及動畫轉場：'+c.id);
   if(c.type==='audio.play'&&!c.loop)errors.push('Godot AV 目前只支援可循環的音軌，不支援單次音效回放：'+c.id);
  }
 }
 if(errors.length)return {errors,warnings};
 const m=mediaCheck(p,options);errors.push(...m.errors);warnings.push(...m.warnings);
 if(errors.length)return {errors,warnings};
 const base=G.preflight(stripped(p));errors.push(...base.errors);warnings.push(...base.warnings);
 if(neededMedia(p).some(id=>p.assets.find(a=>a.id===id)?.kind==='audio'))warnings.push('Godot AV 以原生實時播放器循環 WAV；回退／載入復原邏輯來源與音量、從頭播放，不承諾牆鐘或樣本級 seek。');
 return {errors,warnings};
}
function canonical(x){if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';if(plain(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';return JSON.stringify(x);}
function revision(p,media){
 let a=2166136261,b=2246822507,n=0;const feed=x=>{a=Math.imul(a^x,16777619)>>>0;b=Math.imul(b^x,3266489909)>>>0;n++;};
 const text='uge-godot-static-av1\0'+canonical(p);for(let i=0;i<text.length;i++)feed(text.charCodeAt(i));
 for(const m of media){const h=m.id+'\0'+m.mime+'\0';for(let i=0;i<h.length;i++)feed(h.charCodeAt(i));for(const v of m.bytes)feed(v);feed(256);}
 return 'av1-'+n+'-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
}
const runtime=D.portableRuntime();
function projectStage(s){return {sprites:C.clone(s.sprites),camera:C.clone(s.camera),audio:Object.fromEntries(Object.entries(s.audio).map(([ch,{asset,volume,loop}])=>[ch,{asset,volume,loop}])),transition:s.transition};}
function stageEntry(pg,prior){
 if(!pg||!pg.cues.length)return prior;
 // Authored elapsed ms is not equivalent to native audio playback time. The
 // static contract carries only sources/volume/loop, not unbounded elapsed time.
 const input={...prior,audio:Object.fromEntries(Object.entries(prior.audio).map(([ch,x])=>[ch,{...x,elapsedMs:0}]))};
 return projectStage(runtime.compile(pg,input).end);
}
function expandGraph(base,p,media){
 const ids=new Map(),queue=[],nodes={},scenes=new Map(p.scenes.map(s=>[s.id,s]));let graphBytes=0;const encoder=new TextEncoder();
 function add(baseId,prior){
  const source=base.nodes[baseId],position=source.position,pg=source.display.type==='page'?scenes.get(position.scene).pages[position.index]:null;
  const stage=stageEntry(pg,prior),key=baseId+'\0'+canonical(stage);
  if(ids.has(key))return ids.get(key);
  if(ids.size>=G.MAX_NODES)throw Error('Godot AV 舞台擴展狀態圖超限，拒絕不完整匯出');
  const id='a'+ids.size;ids.set(key,id);queue.push({id,source,stage,audioCommands:pg?pg.cues.filter(c=>c.type.startsWith('audio.')):[]});return id;
 }
 const entry=add(base.entry,projectStage(runtime.initial()));
 for(let i=0;i<queue.length;i++){
  const {id,source,stage,audioCommands}=queue[i];
  const node={...source,stage,audioCommands,edges:source.edges.map(e=>({...e,target:add(e.target,stage)}))};
  graphBytes+=encoder.encode(JSON.stringify(node)).length+id.length+8;
  if(graphBytes>G.MAX_GRAPH_BYTES)throw Error('Godot AV 擴展狀態圖超過 24 MiB，拒絕不完整匯出');
  nodes[id]=node;
 }
 const graph={...base,revision:revision(p,media),entry,nodes,media:Object.fromEntries(media.map(m=>[m.id,{path:'res://'+m.path,kind:m.kind,...m.info}]))};
 if(encoder.encode(JSON.stringify(graph)).length>G.MAX_GRAPH_BYTES)throw Error('Godot AV 擴展狀態圖超過 24 MiB');
 return graph;
}
const AV_MAIN=`extends "res://main.gd"
# Native AV shell extends the exact base narrative player and its route-based saves.
const CHANNELS = ["bgm", "ambience", "sfx", "voice"]
var stage_panel: Control
var textures: Dictionary = {}
var streams: Dictionary = {}
var audio_players: Dictionary = {}
var av_errors: Array[String] = []

func _ready() -> void:
    super._ready()
    if player == null:
        return
    var media: Dictionary = player.graph.get("media", {})
    for id in media:
        var meta: Dictionary = media[id]
        if meta["kind"] == "image":
            var image := Image.load_from_file(meta["path"])
            if image == null or image.is_empty() or image.get_width() != int(meta["width"]) or image.get_height() != int(meta["height"]):
                av_errors.append("Cannot decode image: " + str(id))
            else:
                textures[id] = ImageTexture.create_from_image(image)
        elif meta["kind"] == "audio":
            var stream := AudioStreamWAV.load_from_file(meta["path"])
            if stream == null or stream.mix_rate != int(meta["rate"]) or stream.stereo != (int(meta["channels"]) == 2) or absf(stream.get_length() - float(meta["frames"]) / float(meta["rate"])) > 0.001:
                av_errors.append("Cannot decode WAV: " + str(id))
            else:
                stream.loop_mode = AudioStreamWAV.LOOP_FORWARD
                stream.loop_begin = 0
                stream.loop_end = int(meta["frames"])
                streams[id] = stream
    for channel in CHANNELS:
        var ap := AudioStreamPlayer.new()
        ap.name = "Audio_" + channel
        add_child(ap)
        audio_players[channel] = ap
    var frame := PanelContainer.new()
    frame.name = "AVFrame"
    frame.custom_minimum_size.y = 420.0
    frame.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    var body = title_label.get_parent()
    body.add_child(frame)
    body.move_child(frame, story_label.get_index())
    var aspect := AspectRatioContainer.new()
    aspect.ratio = 16.0 / 9.0
    aspect.stretch_mode = AspectRatioContainer.STRETCH_FIT
    aspect.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    aspect.size_flags_vertical = Control.SIZE_EXPAND_FILL
    frame.add_child(aspect)
    stage_panel = Control.new()
    stage_panel.name = "AVStage"
    stage_panel.clip_contents = true
    stage_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
    stage_panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    stage_panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
    aspect.add_child(stage_panel)
    stage_panel.resized.connect(redraw_av)
    redraw_av()
    restore_audio(player.current()["stage"]["audio"])
    for error in av_errors:
        push_error(error)
    if not av_errors.is_empty():
        status.text = "\\n".join(av_errors)

func _exit_tree() -> void:
    for channel in audio_players:
        var ap: AudioStreamPlayer = audio_players[channel]
        ap.stop()
        ap.stream = null
    audio_players.clear()
    streams.clear()
    textures.clear()

func redraw_av() -> void:
    if stage_panel == null or player == null:
        return
    var data: Dictionary = player.current()["stage"]
    var camera: Dictionary = data["camera"]
    for child in stage_panel.get_children():
        stage_panel.remove_child(child)
        child.queue_free()
    var panel_size := stage_panel.size
    if panel_size.x <= 0.0 or panel_size.y <= 0.0:
        return
    for sprite in data["sprites"]:
        var slot := str(sprite["slot"])
        var aspect_role = sprite["role"]
        var bg: bool = aspect_role == "background"
        var face: bool = aspect_role == "expression"
        var box := Control.new()
        box.name = "Slot_" + slot
        box.mouse_filter = Control.MOUSE_FILTER_IGNORE
        box.clip_contents = true
        var zoom_factor: float = float(camera["zoom"])
        var factor: float = zoom_factor * float(sprite["scale"])
        var box_size := Vector2(panel_size.x * (1.0 if bg else 0.32 if face else 0.5), panel_size.y * (1.0 if bg else 0.45 if face else 0.88)) * factor
        var anchor := Vector2((float(sprite["x"]) - float(camera["x"])) * zoom_factor + 0.5, (float(sprite["y"]) - float(camera["y"])) * zoom_factor + 0.5) * panel_size
        box.position = anchor - Vector2(box_size.x * 0.5, box_size.y * (0.5 if bg else 1.0))
        box.size = box_size
        box.modulate = Color(1, 1, 1, float(sprite["opacity"]))
        stage_panel.add_child(box)
        if textures.has(sprite["asset"]):
            var image: Texture2D = textures[sprite["asset"]]
            var tex := TextureRect.new()
            tex.name = "Image"
            tex.mouse_filter = Control.MOUSE_FILTER_IGNORE
            tex.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
            tex.stretch_mode = TextureRect.STRETCH_SCALE
            tex.texture = image
            var source_size := image.get_size()
            var fit: float = maxf(box_size.x / source_size.x, box_size.y / source_size.y) if bg else minf(box_size.x / source_size.x, box_size.y / source_size.y)
            var actual := source_size * fit
            tex.size = actual
            tex.position = Vector2((box_size.x - actual.x) * 0.5, box_size.y - actual.y)
            box.add_child(tex)

func set_track_volume(ap: AudioStreamPlayer, volume: float) -> void:
    ap.volume_linear = volume

func start_track(channel: String, asset: String, volume: float) -> void:
    var ap: AudioStreamPlayer = audio_players[channel]
    ap.stop()
    if not streams.has(asset):
        ap.stream = null
        return
    ap.stream = streams[asset]
    set_track_volume(ap, volume)
    ap.play()

func restore_audio(state: Dictionary) -> void:
    # Native decoder wall-clock offsets are not authored state; restore from track start.
    for channel in CHANNELS:
        var ap: AudioStreamPlayer = audio_players[channel]
        var track: Dictionary = state[channel]
        if track["asset"] == null:
            ap.stop()
            ap.stream = null
            set_track_volume(ap, float(track["volume"]))
        else:
            start_track(channel, str(track["asset"]), float(track["volume"]))

func apply_audio_commands(commands: Array) -> void:
    # Each forward enter executes ordered entry commands, including replay of the same asset.
    for cue in commands:
        var ch: String = cue["channel"]
        var ap: AudioStreamPlayer = audio_players[ch]
        match cue["type"]:
            "audio.play":
                start_track(ch, str(cue["asset"]), float(cue["volume"]))
            "audio.stop":
                ap.stop()
                ap.stream = null
            "audio.volume":
                set_track_volume(ap, float(cue["volume"]))

func render() -> void:
    super.render()
    if stage_panel != null:
        redraw_av()
        if not av_errors.is_empty():
            status.text = "\\n".join(av_errors)

func choose(action: String) -> void:
    if player.advance(action):
        if player.current()["position"]["ended"]:
            for ch in CHANNELS:
                audio_players[ch].stop()
        else:
            apply_audio_commands(player.current()["audioCommands"])
    render()

func rollback() -> void:
    if player.back():
        restore_audio(player.current()["stage"]["audio"])
    render()

func restart() -> void:
    player.restart()
    restore_audio(player.current()["stage"]["audio"])
    render()

func load_game() -> void:
    if not FileAccess.file_exists(save_path):
        status.text = "沒有存檔"
        return
    var f = FileAccess.open(save_path, FileAccess.READ)
    if f == null:
        status.text = "讀取存檔失敗"
        return
    if f.get_length() > Runtime.MAX_SAVE_BYTES:
        f.close()
        status.text = "存檔過大"
        return
    var raw: String = f.get_as_text()
    f.close()
    if player.load_text(raw):
        if player.current()["position"]["ended"]:
            for channel in CHANNELS:
                audio_players[channel].stop()
        else:
            restore_audio(player.current()["stage"]["audio"])
        render()
        status.text = "已載入" if av_errors.is_empty() else "\\n".join(av_errors)
    else:
        status.text = player.error
`;
function compile(p,options={}){
 const v=preflight(p,options);if(v.errors.length)throw Error(v.errors.join('\n'));
 const media=mediaCheck(p,options).normalized,files=G.compile(stripped(p)),base=JSON.parse(files['story.json']);
 const graph=expandGraph(base,p,media);
 if(!files['main.tscn'].includes('res://main.gd'))throw Error('Godot 基礎場景轉接契約已改；請重新驗收');
 files['main.tscn']=files['main.tscn'].replace('res://main.gd','res://av_main.gd');files['av_main.gd']=AV_MAIN;files['story.json']=JSON.stringify(graph);
 files['README.txt']='Universal Game Editor Godot 4.8 isolated narrative and static audiovisual subset. Open project.godot in Godot 4.8. Approved local PNG/JPEG/static WebP and looping 16-bit PCM WAV only. No delayed cues, animated transitions, one-shot audio or exact audio time seek. Route graph includes static stage; save/load and rollback recover logical stage and looping audio state. SDK not included.\n';
 for(const m of media)files[m.path]=m.bytes;
 return files;
}
function buildGraph(p,options){return JSON.parse(compile(p,options)['story.json']);}
return {preflight,compile,buildGraph,neededMedia,projectStage,stageEntry,dimensions,pcmWav};
});
