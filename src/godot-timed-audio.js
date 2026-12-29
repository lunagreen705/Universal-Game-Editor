/* Opt-in Godot timed audio adapter: authored 50ms cue clock plus native bounded PCM playback. */
(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./direction.js'):root.UGEDirection,typeof module==='object'?require('./godot-adapter.js'):root.UGEGodot,typeof module==='object'?require('./godot-av.js'):root.UGEGodotAV,typeof module==='object'?require('./godot-timed.js'):root.UGEGodotTimed);if(typeof module==='object')module.exports=api;else root.UGEGodotTimedAudio=api;})(globalThis,function(C,D,G,A,T){
'use strict';
const STEP_MS=T.STEP_MS,MAX_PAGE_MS=T.MAX_PAGE_MS,MAX_FRAMES=T.MAX_FRAMES,enc=new TextEncoder();
const isAudio=c=>c.type.startsWith('audio.'),neededMedia=T.neededMedia;
function stripped(p){const q=C.clone(p);q.assets=[];for(const s of q.scenes)for(const pg of s.pages){pg.cues=[];delete pg.direction;}return q;}
function surrogate(p){const q=C.clone(p);for(const s of q.scenes)for(const pg of s.pages)pg.cues=pg.cues.map(c=>isAudio(c)?{...c,at:0,...(c.durationMs!==undefined?{durationMs:0}:{}),...(c.type==='audio.play'?{loop:true}:{})}:c);return q;}
function preflight(p,options={}){
 const errors=[],warnings=[];
 try{const v=C.validate(p);errors.push(...v.errors);warnings.push(...v.warnings);}catch{errors.push('專案資料無法驗證');}
 if(errors.length)return {errors,warnings};
 for(const s of p.scenes)for(const pg of s.pages)for(const c of pg.cues){
  if(isAudio(c)&&(c.at%STEP_MS||(c.durationMs??0)%STEP_MS||c.at+(c.durationMs??0)>MAX_PAGE_MS))errors.push('Godot Timed Audio cue 須為 50 ms 倍數、至多 30 秒：'+c.id);
  if(c.type==='audio.play'&&!c.loop&&!['sfx','voice'].includes(c.channel))errors.push('Godot Timed Audio 單次音效僅支援 sfx／voice：'+c.id);
 }
 if(errors.length)return {errors,warnings};
 const v=T.preflight(surrogate(p),options);errors.push(...v.errors);warnings.push(...v.warnings);
 warnings.push('Godot Timed Audio 以 20 Hz 執行音訊命令與音量取樣；原生 PCM 非樣本級同步。單次音效限本頁；回退、載入、重來及跳過不重播舊單次音效。');
 return {errors,warnings:[...new Set(warnings)]};
}
function canonical(x){if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';if(x!==null&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';return JSON.stringify(x);}
function revision(p,mediaRevision){let a=2166136261,b=2246822507;const x='uge-godot-timed-audio1\0'+mediaRevision+'\0'+canonical(p);for(let i=0;i<x.length;i++){a=Math.imul(a^x.charCodeAt(i),16777619)>>>0;b=Math.imul(b^x.charCodeAt(i),3266489909)>>>0;}return 'timed-audio1-'+x.length+'-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');}
function timeline(pg,prior){
 const data=T.stageTimeline(pg,prior);
 // Stable author tie ordering, including zero-duration and same-channel replacement.
 data.audioCommands=data.audioCommands.map((c,i)=>({c,i})).sort((a,b)=>a.c.at-b.c.at||a.i-b.i).map(({c})=>c);
 return data;
}
function expand(base,p,mediaGraph){
 const ids=new Map(),queue=[],nodes={},scenes=new Map(p.scenes.map(s=>[s.id,s]));let frames=0,bytes=0,queued=0;
 function add(baseId,prior){
  const key=baseId+'\0'+canonical(prior);if(ids.has(key))return ids.get(key);
  if(ids.size>=G.MAX_NODES)throw Error('Godot Timed Audio 狀態圖節點超限');
  const source=base.nodes[baseId],pos=source.position,pg=source.display.type==='page'?scenes.get(pos.scene).pages[pos.index]:null;
  const data=timeline(pg,prior);frames+=data.frames.length;if(frames>MAX_FRAMES)throw Error('Godot Timed Audio 影格總數超限');
  queued+=enc.encode(JSON.stringify(data)).length;if(queued>G.MAX_GRAPH_BYTES)throw Error('Godot Timed Audio 影格資料超過 24 MiB');
  const id='u'+ids.size;ids.set(key,id);queue.push({id,source,...data});return id;
 }
 const entry=add(base.entry,A.projectStage(D.initial()));
 for(let i=0;i<queue.length;i++){
  const {id,source,stage,frames,audioCommands}=queue[i];
  const node={...source,stage,frames,audioCommands,edges:source.edges.map(e=>({...e,target:add(e.target,stage)}))};
  bytes+=enc.encode(JSON.stringify(node)).length+id.length+8;if(bytes>G.MAX_GRAPH_BYTES)throw Error('Godot Timed Audio 狀態圖超過 24 MiB');nodes[id]=node;
 }
 const graph={...base,entry,nodes,media:mediaGraph.media,stepMs:STEP_MS,revision:revision(p,mediaGraph.revision)};
 if(enc.encode(JSON.stringify(graph)).length>G.MAX_GRAPH_BYTES)throw Error('Godot Timed Audio 狀態圖超過 24 MiB');return graph;
}
const PLAYER=`extends "res://timed_main.gd"
# Logical audio samples are authored; the native device clock is deliberately separate.
var audio_ready: bool = false
var audio_index: int = -1
var suppress_transients: bool = false
var transient_streams: Dictionary = {}
var active_transients: Dictionary = {}

func _ready() -> void:
    super._ready()
    if player == null:
        return
    for id in streams:
        var stream: AudioStreamWAV = streams[id].duplicate()
        stream.loop_mode = AudioStreamWAV.LOOP_DISABLED
        transient_streams[id] = stream
    audio_ready = true
    enter_audio(false)

func stop_channel(channel: String) -> void:
    var ap: AudioStreamPlayer = audio_players[channel]
    ap.stop()
    ap.stream = null
    active_transients.erase(channel)

func play_channel(channel: String, asset: String, volume: float, loop: bool) -> void:
    stop_channel(channel)
    var ap: AudioStreamPlayer = audio_players[channel]
    var bank: Dictionary = streams if loop else transient_streams
    if not bank.has(asset):
        return
    ap.stream = bank[asset]
    set_track_volume(ap, volume)
    if not loop:
        active_transients[channel] = true
    ap.play()

func restore_audio(state: Dictionary) -> void:
    # Base startup attempts to restore the final stage; defer until our own initialization.
    if not audio_ready:
        return
    for channel in CHANNELS:
        var track: Dictionary = state[channel]
        stop_channel(channel)
        if track["asset"] != null and track["loop"]:
            play_channel(channel, str(track["asset"]), float(track["volume"]), true)
        else:
            set_track_volume(audio_players[channel], float(track["volume"]))

func apply_audio_frame(index: int, allow_transients: bool) -> void:
    var node: Dictionary = player.current()
    for cue in node["audioCommands"]:
        if int(cue["at"]) != index * 50:
            continue
        var channel: String = cue["channel"]
        match cue["type"]:
            "audio.play":
                if cue["loop"] or allow_transients:
                    play_channel(channel, str(cue["asset"]), float(cue["volume"]), bool(cue["loop"]))
                else:
                    # Even a suppressed transient replaced the previous track logically.
                    stop_channel(channel)
            "audio.stop":
                stop_channel(channel)
            "audio.volume":
                pass
    var data: Dictionary = node["frames"][index]["audio"]
    for channel in CHANNELS:
        set_track_volume(audio_players[channel], float(data[channel]["volume"]))

func enter_audio(recovery: bool) -> void:
    audio_index = -1
    suppress_transients = recovery
    if player.current()["position"]["ended"]:
        for channel in CHANNELS:
            stop_channel(channel)
        audio_index = 0
    elif recovery:
        restore_audio(player.current()["frames"][0]["audio"])
        audio_index = 0
    else:
        apply_audio_frame(0, true)
        audio_index = 0
    reset_visual()

func advance_audio_to(target: int, allow_transients: bool) -> void:
    if not audio_ready or target <= audio_index:
        return
    for i in range(audio_index + 1, target + 1):
        # A render stall can skip earlier transient sounds, never replay them late in a burst.
        apply_audio_frame(i, allow_transients and not suppress_transients and i == target)
    audio_index = target

func advance_visual_steps(steps: int) -> void:
    if player == null or steps <= 0:
        return
    var target := mini(visual_index + steps, player.current()["frames"].size() - 1)
    advance_audio_to(target, true)
    super.advance_visual_steps(steps)

func finish_visual() -> void:
    var target: int = player.current()["frames"].size() - 1
    advance_audio_to(target, false)
    super.advance_visual_steps(target - visual_index)

func leave_audio() -> void:
    # Carry final authored loop state, but skip future one-shots and stop page-local transients.
    advance_audio_to(player.current()["frames"].size() - 1, false)
    for channel in active_transients.keys():
        stop_channel(channel)

func choose(action: String) -> void:
    # Check an actual available edge before doing any audio side effects.
    var valid: bool = false
    for edge in player.current()["edges"]:
        if edge["action"] == action:
            valid = true
            break
    if not valid:
        player.advance(action)
        render()
        return
    leave_audio()
    if player.advance(action):
        enter_audio(false)
    render()

func rollback() -> void:
    if player.back():
        enter_audio(true)
    render()

func restart() -> void:
    player.restart()
    enter_audio(true)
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
        enter_audio(true)
        render()
        status.text = "已載入" if av_errors.is_empty() else "\\n".join(av_errors)
    else:
        status.text = player.error

func _exit_tree() -> void:
    transient_streams.clear()
    active_transients.clear()
    super._exit_tree()
`;
function compile(p,options={}){
 const v=preflight(p,options);if(v.errors.length)throw Error(v.errors.join('\n'));
 const files=T.compile(surrogate(p),options),mediaGraph=JSON.parse(files['story.json']),base=G.buildGraph(stripped(p)),graph=expand(base,p,mediaGraph);
 if(!files['main.tscn'].includes('res://timed_main.gd'))throw Error('Godot Timed 轉接契約已改，需重新驗收');
 files['main.tscn']=files['main.tscn'].replace('res://timed_main.gd','res://timed_audio_main.gd');
 files['timed_audio_main.gd']=PLAYER;files['story.json']=JSON.stringify(graph);
 files['README.txt']='Universal Game Editor Godot 4.8 timed audiovisual subset: 50ms authored visual and PCM audio commands, delayed starts/stops and sampled gains; page-local one-shot sfx/voice. Visual replay does not repeat past audio. Restore replays loops, not transient sounds; forward/finish skips future transients. No sample-exact audio seek.\n';
 return files;
}
function buildGraph(p,options){return JSON.parse(compile(p,options)['story.json']);}
return {compile,preflight,buildGraph,neededMedia,timeline,STEP_MS,MAX_PAGE_MS,MAX_FRAMES};
});
