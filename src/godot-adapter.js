/* Godot 4 standalone authored narrative export. Exact UGE state expansion,
   no GDScript interpretation of user rules and no user-controlled source code. */
(function(root,f){const api=f(typeof module==='object'?require('./core.js'):root.UGE,typeof module==='object'?require('./interaction.js'):root.UGEInteraction);if(typeof module==='object')module.exports=api;else root.UGEGodot=api;})(globalThis,function(C,I){
'use strict';
const MAX_NODES=50000,MAX_GRAPH_BYTES=24*1024*1024,MAX_HISTORY=10000;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function preflight(p){
 const errors=[],warnings=[];
 try{const v=C.validate(p);errors.push(...v.errors);warnings.push(...v.warnings);}catch(e){errors.push('專案資料無法驗證');}
 if(errors.length)return {errors,warnings};
 const keys=(o,allowed,where)=>{if(!plain(o)){errors.push('資料錯誤：'+where);return;}for(const k of Object.keys(o))if(!allowed.includes(k))errors.push('Godot 輸出不支援欄位：'+where+'.'+k);};
 keys(p,['format','schemaVersion','id','title','entry','characters','variables','assets','tables','scenes','events','rpg','rpgSeed','interaction'],'專案');
 if(p.assets.length)errors.push('Godot 目前不支援素材清冊或實檔');
 for(const t of p.tables){keys(t,['id','name','columns','rows'],'資料表 '+t.id);for(const c of t.columns)keys(c,['id','name','type','required',...(c.type==='row'?['table']:[])],'資料欄 '+t.id+'/'+c.id);for(const r of t.rows)keys(r,['id','values'],'資料列 '+t.id+'/'+r.id);}
 const rules=(arr,where)=>arr.forEach(r=>keys(r,['variable','op','value'],where));
 for(const c of p.characters)keys(c,['id','name'],'角色 '+c.id);
 for(const v of p.variables)keys(v,['id','name','type','initial',...(v.type==='int'?['min','max']:v.type==='enum'?['options']:[])],'變數 '+v.id);
 for(const s of p.scenes){
  keys(s,['id','title','pages','choices','next'],'場次 '+s.id);
  for(const pg of s.pages){keys(pg,['id','speaker','text','effects','cues'],'台詞頁 '+pg.id);if(pg.cues.length)errors.push('Godot 目前不支援演出 cue：'+pg.id);rules(pg.effects,'台詞效果 '+pg.id);}
  for(const c of s.choices){keys(c,['id','label','target','when','effects','interactionWhen'],'選項 '+c.id);rules(c.when,'選項條件 '+c.id);rules(c.effects,'選項效果 '+c.id);}
 }
 for(const e of p.events||[]){keys(e,['id','name','trigger','once','when','effects','rpgActions','interactionWhen','interactionActions'],'事件 '+e.id);keys(e.trigger,['kind','target'],'事件觸發 '+e.id);rules(e.when,'事件條件 '+e.id);rules(e.effects,'事件效果 '+e.id);}
 if(errors.length)return {errors,warnings};
 const s=C.scan(p);
 errors.push(...s.errors);
 if(s.eventFailures?.length&&!s.errors.length)errors.push('Godot 路線含失敗的 RPG／敘事互動事件：'+s.eventFailures.map(f=>f.eventId).join(', '));
 if(s.truncated)errors.push('路線掃描超限，不能保證完整 Godot 狀態圖');
 if(s.dead?.length)errors.push('存在無可用選項的場次：'+s.dead.join(', '));
 if(s.unreachable?.length)warnings.push('未抵達的場次：'+s.unreachable.join(', '));
 if(!s.endings?.length)warnings.push('未找到結局；可能是有意設計的循環。');
 return {errors,warnings};
}
function canonical(x){
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(plain(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 return JSON.stringify(x);
}
function fingerprint(p){
 const s=canonical(p);let a=2166136261,b=2246822507;
 for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b^s.charCodeAt(i),3266489909);}
 return s.length+'-'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
function buildGraph(p){
 const v=preflight(p);if(v.errors.length)throw Error(v.errors.join('\n'));
 const ids=new Map(),queue=[],nodes={},encoder=new TextEncoder();let positionBytes=0,nodeBytes=0;const scenes=new Map(p.scenes.map(s=>[s.id,s])),chars=new Map(p.characters.map(c=>[c.id,c.name]));
 // All future behavior depends only on this full core position, including once-event set.
 const key=pos=>JSON.stringify([pos.scene,pos.index,p.variables.map(v=>pos.state[v.id]),pos.firedEvents||[],pos.ended,...(pos.rpg!==undefined?[canonical(pos.rpg)]:[]),...(pos.interaction!==undefined?[canonical(pos.interaction)]:[])]);
 function add(pos){
  const k=key(pos);if(ids.has(k))return ids.get(k);
  if(ids.size>=MAX_NODES)throw Error('Godot 狀態圖超過 '+MAX_NODES+' 個節點，拒絕不完整匯出');
  positionBytes+=encoder.encode(JSON.stringify(pos)).length;if(positionBytes>MAX_GRAPH_BYTES)throw Error('Godot 狀態圖超過 24 MB，拒絕不完整匯出');
  const n='n'+ids.size;ids.set(k,n);queue.push([n,pos]);return n;
 }
 const entry=add(C.start(p));
 for(let i=0;i<queue.length;i++){
  const [nid,pos]=queue[i],s=scenes.get(pos.scene),page=s.pages[pos.index];let edges=[],display;
  if(pos.ended)display={type:'end',speaker:'',text:'',sceneTitle:s.title};
  else if(page){const d=pos.interaction!==undefined?C.dialogue(p,pos):page;display={type:'page',speaker:d.speaker?chars.get(d.speaker):'',text:d.text,sceneTitle:s.title};
   edges=[{action:'',label:'繼續',target:add(C.next(p,pos))}];}
  else if(s.choices.length){display={type:'choice',speaker:'',text:'',sceneTitle:s.title};
   const choices=C.available(p,pos);if(!choices.length)throw Error('Godot 圖遇到死路：'+s.id);
   edges=choices.map(c=>({action:c.id,label:c.label,target:add(C.next(p,pos,c.id))}));}
  else{display={type:'continue',speaker:'',text:'',sceneTitle:s.title};edges=[{action:'',label:s.next?'繼續':'結束',target:add(C.next(p,pos))}];}
  const node={position:C.clone(pos),display,edges,...(pos.interaction!==undefined?{interactionView:I.view(p,pos.interaction)}:{})};
  nodeBytes+=encoder.encode(JSON.stringify(node)).length;if(nodeBytes>MAX_GRAPH_BYTES)throw Error('Godot 狀態圖超過 24 MB，拒絕不完整匯出');
  nodes[nid]=node;
 }
 const graph={schema:1,format:'uge-godot-graph',projectId:p.id,title:p.title,revision:fingerprint(p),entry,nodes,...(p.tables.length?{tables:C.clone(p.tables)}:{})};
 if(encoder.encode(JSON.stringify(graph)).length>MAX_GRAPH_BYTES)throw Error('Godot 狀態圖超過 24 MB，拒絕不完整匯出');
 return graph;
}
const PROJECT=`; Engine configuration file.
config_version=5

[application]
config/name="Universal Game Editor Narrative"
run/main_scene="res://main.tscn"
config/features=PackedStringArray("4.3", "GL Compatibility")

[display]
window/size/viewport_width=1000
window/size/viewport_height=700
window/stretch/mode="canvas_items"

[rendering]
renderer/rendering_method="gl_compatibility"
renderer/rendering_method.mobile="gl_compatibility"
`;
const SCENE=`[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://main.gd" id="1"]

[node name="Narrative" type="Control"]
layout_mode = 3
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
script = ExtResource("1")
`;
const RUNTIME=`extends RefCounted
# Graph baked by the exact UGE core. This native runtime follows only declared
# edges; never interprets story text, expressions or author-supplied source.
const MAX_HISTORY = 10000
const MAX_SAVE_BYTES = 1048576
var graph: Dictionary
var route: Array[String] = []
var table_index: Dictionary = {}
var error: String = ""

func _init(data: Dictionary) -> void:
	graph = data.duplicate(true)
	for t in graph.get("tables", []):
		# Godot JSON parses numbers as floats; restore authored int column types.
		for c in t["columns"]:
			if c["type"] == "int":
				for row in t["rows"]:
					if row["values"].get(c["id"]) != null:
						row["values"][c["id"]] = int(row["values"][c["id"]])
		table_index[t["id"]] = t
	restart()

func restart() -> void:
	route = [str(graph["entry"])]
	error = ""

func current() -> Dictionary:
	return graph["nodes"][route.back()].duplicate(true)

# Defensive copies for read-only authored data. Row references stay stable IDs.
func get_tables() -> Array:
	return graph.get("tables", []).duplicate(true)

func table_summaries() -> Array:
	var summary: Array = []
	for t in graph.get("tables", []):
		summary.append({"id": t["id"], "name": t["name"], "rows": t["rows"].size(), "columns": t["columns"].duplicate(true)})
	return summary

func get_table(table_id: String) -> Variant:
	if not table_index.has(table_id):
		return null
	return table_index[table_id].duplicate(true)

func get_row(table_id: String, row_id: String) -> Variant:
	if not table_index.has(table_id):
		return null
	for row in table_index[table_id]["rows"]:
		if row["id"] == row_id:
			return row.duplicate(true)
	return null

# Return only the core-authored visible projection. Do not render raw interaction
# snapshots; later reachable nodes may contain future information in this offline graph.
func get_interaction_view() -> Variant:
	var projection: Variant = graph["nodes"][route.back()].get("interactionView")
	return projection.duplicate(true) if projection is Dictionary else null

func interaction_summary() -> String:
	var v: Variant = get_interaction_view()
	if v == null:
		return ""
	var lines: Array[String] = []
	if not v["traceOrder"].is_empty():
		lines.append("留痕")
		for trace in v["traceOrder"]:
			lines.append("- " + str(trace["name"]))
	if not v["toneScores"].is_empty():
		lines.append("語氣數值：" + JSON.stringify(v["toneScores"]))
	if not v["evidence"].is_empty():
		lines.append("已揭露證據")
		for evidence in v["evidence"]:
			lines.append(str(evidence["title"]) + ("（已取得）" if evidence["collected"] else "（已揭露）"))
			lines.append(str(evidence["text"]))
	if not v["records"].is_empty():
		lines.append("搜尋紀錄")
		for record in v["records"]:
			lines.append(str(record["title"]) + ("（已讀）" if record["read"] else "（未讀）"))
			if record["read"] and record.has("text"):
				lines.append(str(record["text"]))
	if not v["notes"].is_empty():
		lines.append("已解鎖手記")
		for note in v["notes"]:
			lines.append(str(note["title"]) + ": " + str(note["text"]))
	if not v["journal"].is_empty():
		lines.append("個人手記")
		for note in v["journal"]:
			lines.append(str(note["title"]) + ": " + str(note["text"]))
	if not v["queries"].is_empty():
		lines.append("已搜尋的字詞")
		for query in v["queries"]:
			var tokens: Array[String] = []
			for token in query["tokens"]:
				tokens.append(str(token))
			lines.append("- " + ", ".join(tokens))
	return "\\n".join(lines) if not lines.is_empty() else "尚未取得互動紀錄"

func advance(action: String = "") -> bool:
	if route.size() >= MAX_HISTORY:
		error = "已達回溯記錄上限"
		return false
	for edge in current()["edges"]:
		if edge["action"] == action:
			route.append(edge["target"])
			error = ""
			return true
	error = "目前沒有這個可用選項"
	return false

func back() -> bool:
	if route.size() <= 1:
		error = "已在入口"
		return false
	route.pop_back()
	error = ""
	return true

func save_text() -> String:
	return JSON.stringify({"format": "uge-godot-save", "schema": 1, "projectId": graph["projectId"], "revision": graph["revision"], "route": route})

func load_text(raw: String) -> bool:
	# Replay adjacency strictly: a supplied node ID alone never grants state.
	if raw.to_utf8_buffer().size() > MAX_SAVE_BYTES:
		error = "存檔過大"
		return false
	var parsed: Variant = JSON.parse_string(raw)
	if not parsed is Dictionary:
		error = "存檔非 JSON 物件"
		return false
	if parsed.size() != 5 or parsed.get("format") != "uge-godot-save" or parsed.get("schema") != 1 or parsed.get("projectId") != graph["projectId"] or parsed.get("revision") != graph["revision"]:
		error = "存檔不相容"
		return false
	var candidate: Variant = parsed.get("route")
	if not candidate is Array or candidate.is_empty() or candidate.size() > MAX_HISTORY:
		error = "存檔路徑格式錯誤"
		return false
	if candidate[0] != graph["entry"]:
		error = "存檔入口無效"
		return false
	var validated: Array[String] = []
	for n in candidate:
		if not n is String or not graph["nodes"].has(n):
			error = "存檔節點不存在"
			return false
		if not validated.is_empty():
			var permitted: bool = false
			for edge in graph["nodes"][validated.back()]["edges"]:
				if edge["target"] == n:
					permitted = true
					break
			if not permitted:
				error = "存檔路線不連續"
				return false
		validated.append(n)
	route = validated
	error = ""
	return true
`;
const MAIN=`extends Control

const Runtime = preload("res://runtime.gd")
var player
var title_label: Label
var scene_label: Label
var speaker_label: Label
var story_label: Label
var actions: VBoxContainer
var status: Label
var state_label: Label
var interaction_label: Label
var data_label: Label
var data_panel: VBoxContainer
var table_picker: OptionButton
var row_id: LineEdit
var undo_button: Button
var save_path: String

func _ready() -> void:
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://story.json"))
	if not parsed is Dictionary:
		push_error("Invalid narrative graph")
		return
	player = Runtime.new(parsed)
	save_path = "user://uge_" + str(parsed["projectId"]) + "_" + str(parsed["revision"]) + ".json"
	var scroll = ScrollContainer.new()
	scroll.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(scroll)
	var body = VBoxContainer.new()
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	body.add_theme_constant_override("separation", 12)
	scroll.add_child(body)
	title_label = Label.new()
	title_label.text = parsed["title"]
	title_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	title_label.add_theme_font_size_override("font_size", 28)
	body.add_child(title_label)
	scene_label = Label.new()
	body.add_child(scene_label)
	speaker_label = Label.new()
	body.add_child(speaker_label)
	story_label = Label.new()
	story_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	story_label.custom_minimum_size.y = 160
	story_label.add_theme_font_size_override("font_size", 20)
	body.add_child(story_label)
	actions = VBoxContainer.new()
	body.add_child(actions)
	var controls = HBoxContainer.new()
	body.add_child(controls)
	undo_button = add_button(controls, "回退", rollback)
	add_button(controls, "重來", restart)
	add_button(controls, "儲存", save_game)
	add_button(controls, "載入", load_game)
	state_label = Label.new()
	state_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	body.add_child(state_label)
	if player.get_interaction_view() != null:
		add_button(body, "敘事互動紀錄（唯讀）", toggle_interaction)
		interaction_label = Label.new()
		interaction_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		body.add_child(interaction_label)
		interaction_label.hide()
	var summaries: Array = player.table_summaries()
	if not summaries.is_empty():
		add_button(body, "資料圖鑑（唯讀）", toggle_tables)
		data_panel = VBoxContainer.new()
		body.add_child(data_panel)
		table_picker = OptionButton.new()
		for t in summaries:
			table_picker.add_item(t["name"] + " (" + t["id"] + ")")
			table_picker.set_item_metadata(table_picker.item_count - 1, t["id"])
		data_panel.add_child(table_picker)
		row_id = LineEdit.new()
		row_id.placeholder_text = "輸入資料列 ID"
		data_panel.add_child(row_id)
		add_button(data_panel, "查詢資料列", query_row)
		data_label = Label.new()
		data_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		data_panel.add_child(data_label)
		table_picker.item_selected.connect(show_table)
		show_table(0)
		data_panel.hide()
	status = Label.new()
	status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	body.add_child(status)
	render()

func add_button(parent: Container, label: String, callback: Callable) -> Button:
	var b = Button.new()
	b.text = label
	b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	b.pressed.connect(callback)
	parent.add_child(b)
	return b

func render() -> void:
	var d: Dictionary = player.current()
	var display: Dictionary = d["display"]
	scene_label.text = display["sceneTitle"]
	speaker_label.text = display["speaker"]
	story_label.text = display["text"]
	if display["type"] == "choice":
		story_label.text = "請選擇"
	elif display["type"] == "end":
		story_label.text = "故事結束"
	for old in actions.get_children():
		actions.remove_child(old)
		old.queue_free()
	for edge in d["edges"]:
		add_button(actions, str(edge["label"]), choose.bind(str(edge["action"])))
	undo_button.disabled = player.route.size() <= 1
	state_label.text = "狀態：" + JSON.stringify(d["position"]["state"]) + "\\n已觸發：" + JSON.stringify(d["position"]["firedEvents"])
	if d["position"].has("rpg"):
		state_label.text += "\nRPG：" + JSON.stringify(d["position"]["rpg"])
	if interaction_label != null and interaction_label.visible:
		interaction_label.text = player.interaction_summary()
	status.text = player.error

func toggle_interaction() -> void:
	if interaction_label != null:
		interaction_label.visible = not interaction_label.visible
		if interaction_label.visible:
			interaction_label.text = player.interaction_summary()
		else:
			interaction_label.text = ""

func show_table(index: int) -> void:
	var id: String = table_picker.get_item_metadata(index)
	for info in player.table_summaries():
		if info["id"] == id:
			data_label.text = JSON.stringify(info, "  ")
			return

func query_row() -> void:
	var id: String = table_picker.get_item_metadata(table_picker.selected)
	var row: Variant = player.get_row(id, row_id.text)
	data_label.text = "找不到資料列" if row == null else JSON.stringify(row, "  ")

func toggle_tables() -> void:
	if data_panel != null:
		data_panel.visible = not data_panel.visible

func choose(action: String) -> void:
	player.advance(action)
	render()

func rollback() -> void:
	player.back()
	render()

func restart() -> void:
	player.restart()
	render()

func save_game() -> void:
	var f = FileAccess.open(save_path, FileAccess.WRITE)
	if f == null:
		status.text = "存檔失敗"
		return
	f.store_string(player.save_text())
	f.close()
	status.text = "已儲存"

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
		render()
		status.text = "已載入"
	else:
		status.text = player.error
`;
function compile(p){
 const graph=buildGraph(p);
 return {'project.godot':PROJECT,'main.tscn':SCENE,'main.gd':MAIN,'runtime.gd':RUNTIME,'story.json':JSON.stringify(graph),'README.txt':'Universal Game Editor Godot 4 narrative subset. Open project.godot in Godot 4. Authored RPG and narrative interaction event state, visible dialogue/interaction records and read-only typed tables supported. No assets or audio/visual cues. Project state is derived from the exact UGE state graph.\n'};
}
return {compile,buildGraph,preflight,MAX_NODES,MAX_GRAPH_BYTES,MAX_HISTORY};
});
