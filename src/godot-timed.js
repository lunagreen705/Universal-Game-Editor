/* Opt-in Godot 4.8 timed visual adapter. All visual frames originate in the shared pure sampler. */
(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./direction.js'):root.UGEDirection,typeof module==='object'?require('./godot-adapter.js'):root.UGEGodot,typeof module==='object'?require('./godot-av.js'):root.UGEGodotAV);if(typeof module==='object')module.exports=api;else root.UGEGodotTimed=api;})(globalThis,function(C,D,G,A){
'use strict';
const STEP_MS=50,MAX_PAGE_MS=30000,MAX_FRAMES=100000,runtime=D.portableRuntime();
const clone=C.clone,encoding=new TextEncoder();
const isAudio=c=>c.type.startsWith('audio.');
const isTimed=pg=>pg.direction!==undefined||pg.cues.some(c=>c.at!==0||(c.durationMs??0)!==0);
const neededMedia=A.neededMedia;
function surrogate(p){
 const q=clone(p);
 for(const s of q.scenes)for(const pg of s.pages){
  delete pg.direction;
  pg.cues=pg.cues.map((c,i)=>({c,i})).sort((a,b)=>a.c.at-b.c.at||a.i-b.i).map(({c})=>({...c,at:0,...(c.durationMs!==undefined?{durationMs:0}:{}),...(c.type==='transition'?{style:'cut'}:{})}));
 }
 return q;
}
function stripped(p){const q=clone(p);q.assets=[];for(const s of q.scenes)for(const pg of s.pages){pg.cues=[];delete pg.direction;}return q;}
function preflight(p,options={}){
 const errors=[],warnings=[];
 try{const v=C.validate(p);errors.push(...v.errors);warnings.push(...v.warnings);}catch{errors.push('專案資料無法驗證');}
 if(errors.length)return {errors,warnings};
 for(const s of p.scenes)for(const pg of s.pages){
  if(pg.direction&&(pg.direction.durationMs%STEP_MS||pg.direction.durationMs>MAX_PAGE_MS))errors.push('Godot Timed 頁演出時長須為 50 ms 倍數、至多 30 秒：'+pg.id);
  for(const c of pg.cues){
   if(c.at%STEP_MS||(c.durationMs??0)%STEP_MS||c.at+(c.durationMs??0)>MAX_PAGE_MS)errors.push('Godot Timed cue 時間須為 50 ms 倍數、至多 30 秒：'+c.id);
   if(isAudio(c)&&(c.at!==0||(c.durationMs??0)!==0))errors.push('Godot Timed 不支援延時或內插音訊：'+c.id);
   if(c.type==='audio.play'&&!c.loop)errors.push('Godot Timed 尚不支援單次音效回放：'+c.id);
  }
 }
 if(errors.length)return {errors,warnings};
 const v=A.preflight(surrogate(p),options);errors.push(...v.errors);warnings.push(...v.warnings);
 warnings.push('Godot Timed 視覺以 20 Hz 取樣；前進採本頁終態，回退、重新開始與載入從頁首重播，不保存牆鐘時間。');
 return {errors,warnings:[...new Set(warnings)]};
}
function canonical(x){if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';if(x!==null&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';return JSON.stringify(x);}
function revision(p,mediaRevision){
 let a=2166136261,b=2246822507;const x='uge-godot-timed1\0'+mediaRevision+'\0'+canonical(p);
 for(let i=0;i<x.length;i++){a=Math.imul(a^x.charCodeAt(i),16777619)>>>0;b=Math.imul(b^x.charCodeAt(i),3266489909)>>>0;}
 return 'timed1-'+x.length+'-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
}
function stageTimeline(pg,prior){
 if(!pg)return {stage:prior,frames:[prior],audioCommands:[]};
 const input={...prior,audio:Object.fromEntries(Object.entries(prior.audio).map(([ch,a])=>[ch,{...a,elapsedMs:0}]))};
 const timeline=runtime.compile(pg,input),stage=A.projectStage(timeline.end),frames=[];
 if(isTimed(pg))for(let t=0;t<=timeline.durationMs;t+=STEP_MS)frames.push(A.projectStage(runtime.sample(timeline,t)));
 else frames.push(stage);
 return {stage,frames,audioCommands:pg.cues.filter(isAudio)};
}
function expand(base,p,mediaGraph){
 const ids=new Map(),queue=[],nodes={},scenes=new Map(p.scenes.map(s=>[s.id,s]));let totalFrames=0,totalBytes=0,pendingBytes=0;
 function add(baseId,prior){
  const key=baseId+'\0'+canonical(prior);if(ids.has(key))return ids.get(key);
  if(ids.size>=G.MAX_NODES)throw Error('Godot Timed 擴展狀態圖節點超限');
  const source=base.nodes[baseId],pos=source.position,pg=source.display.type==='page'?scenes.get(pos.scene).pages[pos.index]:null;
  const data=stageTimeline(pg,prior);
  totalFrames+=data.frames.length;if(totalFrames>MAX_FRAMES)throw Error('Godot Timed 視覺影格總數超限');
  pendingBytes+=encoding.encode(JSON.stringify(data)).length;if(pendingBytes>G.MAX_GRAPH_BYTES)throw Error('Godot Timed 視覺影格資料超過 24 MiB');
  const id='t'+ids.size;ids.set(key,id);queue.push({id,source,...data});return id;
 }
 const entry=add(base.entry,A.projectStage(runtime.initial()));
 for(let i=0;i<queue.length;i++){
  const {id,source,stage,frames,audioCommands}=queue[i];
  const node={...source,stage,frames,audioCommands,edges:source.edges.map(e=>({...e,target:add(e.target,stage)}))};
  totalBytes+=encoding.encode(JSON.stringify(node)).length+id.length+8;if(totalBytes>G.MAX_GRAPH_BYTES)throw Error('Godot Timed 擴展狀態圖超過 24 MiB');
  nodes[id]=node;
 }
 const graph={...base,entry,nodes,media:mediaGraph.media,stepMs:STEP_MS,revision:revision(p,mediaGraph.revision)};
 if(encoding.encode(JSON.stringify(graph)).length>G.MAX_GRAPH_BYTES)throw Error('Godot Timed 擴展狀態圖超過 24 MiB');
 return graph;
}
const PLAYER=`extends "res://av_main.gd"
# Native timer displays precomputed shared visual frames; narrative state stays route-based.
var visual_index: int = 0
var visual_accumulator: float = 0.0
var timed_status: Label
var ready_for_ticks: bool = false

func _ready() -> void:
    super._ready()
    if player == null:
        return
    var body = title_label.get_parent()
    var controls := HBoxContainer.new()
    body.add_child(controls)
    body.move_child(controls, story_label.get_index())
    timed_status = Label.new()
    controls.add_child(timed_status)
    add_button(controls, "演出重播", reset_visual)
    add_button(controls, "完成演出", finish_visual)
    ready_for_ticks = true
    reset_visual()

func stage_for_render() -> Dictionary:
    var frames: Array = player.current()["frames"]
    return frames[mini(visual_index, frames.size() - 1)]

func redraw_av() -> void:
    super.redraw_av()
    if stage_panel == null or player == null:
        return
    var stage: Dictionary = stage_for_render()
    var transition: Variant = stage["transition"]
    if transition != null:
        var overlay := ColorRect.new()
        overlay.name = "TransitionOverlay"
        overlay.mouse_filter = Control.MOUSE_FILTER_IGNORE
        overlay.size = stage_panel.size
        overlay.color = Color(str(transition["color"]))
        overlay.color.a = float(transition["opacity"])
        stage_panel.add_child(overlay)
    if timed_status != null:
        timed_status.text = "演出 %d / %d ms" % [visual_index * 50, (player.current()["frames"].size() - 1) * 50]

func advance_visual_steps(steps: int) -> void:
    if player == null or steps <= 0:
        return
    var next_index := mini(visual_index + steps, player.current()["frames"].size() - 1)
    if next_index != visual_index:
        visual_index = next_index
        redraw_av()

func _process(delta: float) -> void:
    if not ready_for_ticks or visual_index >= player.current()["frames"].size() - 1:
        return
    visual_accumulator += delta
    var steps := int(visual_accumulator / 0.05)
    if steps > 0:
        visual_accumulator -= float(steps) * 0.05
        advance_visual_steps(steps)

func reset_visual() -> void:
    visual_index = 0
    visual_accumulator = 0.0
    redraw_av()

func finish_visual() -> void:
    advance_visual_steps(player.current()["frames"].size())

func choose(action: String) -> void:
    var old_length: int = player.route.size()
    super.choose(action)
    if player.route.size() != old_length:
        reset_visual()

func rollback() -> void:
    var old_length: int = player.route.size()
    super.rollback()
    if player.route.size() != old_length:
        reset_visual()

func restart() -> void:
    super.restart()
    reset_visual()

func load_game() -> void:
    super.load_game()
    if status.text == "已載入":
        reset_visual()
`;
function compile(p,options={}){
 const v=preflight(p,options);if(v.errors.length)throw Error(v.errors.join('\n'));
 const files=A.compile(surrogate(p),options),mediaGraph=JSON.parse(files['story.json']),base=G.buildGraph(stripped(p));
 const graph=expand(base,p,mediaGraph);
 // Checked narrow hook in generated copy, not source modification or unchecked project code.
 const marker='var data: Dictionary = player.current()["stage"]';
 if(files['av_main.gd'].split(marker).length!==2||!files['main.tscn'].includes('res://av_main.gd'))throw Error('Godot AV 轉接契約已改，需重新驗收');
 files['av_main.gd']=files['av_main.gd'].replace(marker,'var data: Dictionary = stage_for_render()')+'\nfunc stage_for_render() -> Dictionary:\n    return player.current()["stage"]\n';
 files['main.tscn']=files['main.tscn'].replace('res://av_main.gd','res://timed_main.gd');
 files['timed_main.gd']=PLAYER;files['story.json']=JSON.stringify(graph);
 files['README.txt']='Universal Game Editor Godot 4.8 timed visual subset: exact UGE 50ms sampled motion and transitions, immediate loop PCM audio only. Save/load and rollback route replay from page start; forward carries final page stage. No timed audio, one-shot or sample-exact audio seek.\n';
 return files;
}
function buildGraph(p,options){return JSON.parse(compile(p,options)['story.json']);}
return {compile,preflight,buildGraph,neededMedia,stageTimeline,STEP_MS,MAX_PAGE_MS,MAX_FRAMES};
});
