/* Optional native Godot reader shell: route-aware visible backlog and readable manual controls. */
(function(root,f){const api=f(typeof module==='object'?require('./godot-timed-audio.js'):root.UGEGodotTimedAudio);if(typeof module==='object')module.exports=api;else root.UGEGodotReader=api;})(globalThis,function(A){
'use strict';
const MAX_BACKLOG_PAGES=100,MAX_BACKLOG_CHARS=24000,MIN_FONT=16,MAX_FONT=36;
const PLAYER=`extends "res://timed_audio_main.gd"
# Presentation-only reader controls. Core route/audio transitions remain in the parent.
const MAX_BACKLOG_PAGES = 100
const MAX_BACKLOG_CHARS = 24000
const MIN_FONT = 16
const MAX_FONT = 36
var reader_font: int = 20
var reader_controls: HBoxContainer
var font_summary: Label
var backlog_panel: VBoxContainer
var backlog_label: Label

func _ready() -> void:
    super._ready()
    if player == null:
        return
    var body = title_label.get_parent()
    reader_controls = HBoxContainer.new()
    reader_controls.name = "ReaderControls"
    body.add_child(reader_controls)
    body.move_child(reader_controls, story_label.get_index())
    add_button(reader_controls, "閱讀紀錄 (F2)", toggle_backlog)
    add_button(reader_controls, "A−", change_reader_font.bind(-2))
    font_summary = Label.new()
    reader_controls.add_child(font_summary)
    add_button(reader_controls, "A+", change_reader_font.bind(2))
    add_button(reader_controls, "預設字體", reset_reader_font)
    var keyboard_help := Label.new()
    keyboard_help.text = "N：下一頁（不代選）　F2：閱讀紀錄"
    keyboard_help.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    body.add_child(keyboard_help)
    body.move_child(keyboard_help, story_label.get_index())
    backlog_panel = VBoxContainer.new()
    backlog_panel.name = "ReaderBacklog"
    body.add_child(backlog_panel)
    body.move_child(backlog_panel, story_label.get_index())
    var heading := Label.new()
    heading.text = "本次路線的閱讀紀錄（最近 100 頁）"
    backlog_panel.add_child(heading)
    var scroll := ScrollContainer.new()
    scroll.custom_minimum_size.y = 260.0
    scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    backlog_panel.add_child(scroll)
    backlog_label = Label.new()
    backlog_label.name = "BacklogText"
    backlog_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    backlog_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    scroll.add_child(backlog_label)
    backlog_panel.hide()
    apply_reader_font()
    refresh_backlog()

func apply_reader_font() -> void:
    if story_label == null:
        return
    story_label.add_theme_font_size_override("font_size", reader_font)
    speaker_label.add_theme_font_size_override("font_size", maxi(16, reader_font - 2))
    for child in actions.get_children():
        if child is Button:
            child.add_theme_font_size_override("font_size", reader_font)
            child.focus_mode = Control.FOCUS_ALL
    if backlog_label != null:
        backlog_label.add_theme_font_size_override("font_size", reader_font)
    if font_summary != null:
        font_summary.text = "%d px" % reader_font

func change_reader_font(delta: int) -> void:
    reader_font = clampi(reader_font + delta, MIN_FONT, MAX_FONT)
    apply_reader_font()

func reset_reader_font() -> void:
    reader_font = 20
    apply_reader_font()

func history_records() -> Array[Dictionary]:
    var records: Array[Dictionary] = []
    if player == null:
        return records
    var total_chars: int = 0
    for i in range(player.route.size() - 1, -1, -1):
        if records.size() >= MAX_BACKLOG_PAGES or total_chars >= MAX_BACKLOG_CHARS:
            break
        var node: Dictionary = player.graph["nodes"][player.route[i]]
        var display: Dictionary = node["display"]
        if display["type"] != "page":
            continue
        # Only authored visible projection, never raw variables/notes/unvisited branch data.
        var scene_title: String = str(display["sceneTitle"]).left(1000)
        var speaker: String = str(display["speaker"]).left(1000)
        var overhead: int = scene_title.length() + speaker.length() + 12
        var budget: int = MAX_BACKLOG_CHARS - total_chars - overhead
        if budget <= 0:
            break
        var original: String = str(display["text"])
        var content: String = original
        if content.length() > budget:
            content = content.left(maxi(0, budget - 1)) + "…"
        total_chars += content.length() + overhead
        records.append({"sceneTitle": scene_title, "speaker": speaker, "text": content})
    records.reverse()
    return records

func refresh_backlog() -> void:
    if backlog_label == null:
        return
    var sections: Array[String] = []
    for record in history_records():
        var speaker: String = record["speaker"]
        sections.append("【" + str(record["sceneTitle"]) + "】" + (" " + speaker if not speaker.is_empty() else "") + "\\n" + str(record["text"]))
    backlog_label.text = "\\n\\n".join(sections) if not sections.is_empty() else "目前沒有已讀頁面"

func toggle_backlog() -> void:
    if backlog_panel == null:
        return
    backlog_panel.visible = not backlog_panel.visible
    if backlog_panel.visible:
        refresh_backlog()

func manual_advance() -> bool:
    if player == null or backlog_panel != null and backlog_panel.visible:
        return false
    var node: Dictionary = player.current()
    var kind: String = node["display"]["type"]
    if not ["page", "continue"].has(kind) or node["edges"].size() != 1 or node["edges"][0]["action"] != "":
        return false
    var previous: int = player.route.size()
    choose("")
    return player.route.size() != previous

func _unhandled_key_input(event: InputEvent) -> void:
    if not event is InputEventKey or not event.pressed or event.echo or event.ctrl_pressed or event.alt_pressed or event.meta_pressed:
        return
    var focus := get_viewport().gui_get_focus_owner()
    if focus is LineEdit or focus is TextEdit:
        return
    if event.keycode == KEY_F2:
        toggle_backlog()
        get_viewport().set_input_as_handled()
    elif event.keycode == KEY_ESCAPE and backlog_panel != null and backlog_panel.visible:
        toggle_backlog()
        get_viewport().set_input_as_handled()
    elif event.keycode == KEY_N:
        if manual_advance():
            get_viewport().set_input_as_handled()

func render() -> void:
    super.render()
    apply_reader_font()
    if backlog_panel != null and backlog_panel.visible:
        refresh_backlog()
`;
function preflight(p,options={}){return A.preflight(p,options);}
function compile(p,options={}){
 const files=A.compile(p,options),graph=JSON.parse(files['story.json']);
 if(!files['main.tscn'].includes('res://timed_audio_main.gd'))throw Error('Godot Timed Audio 轉接契約已改，需重新驗收');
 graph.revision='reader1-'+graph.revision;
 files['main.tscn']=files['main.tscn'].replace('res://timed_audio_main.gd','res://reader_main.gd');
 files['story.json']=JSON.stringify(graph);files['reader_main.gd']=PLAYER;
 files['README.txt']='Universal Game Editor Godot 4.8 native reader edition. Existing timed audiovisual controls and exact core route plus on-demand visible route backlog, text-size controls and N key for manual page/continue advance; F2 opens/closes backlog. Choices always require explicit selection. Reader font/backlog display preferences are session-only.\n';
 return files;
}
function buildGraph(p,options){return JSON.parse(compile(p,options)['story.json']);}
return {compile,preflight,buildGraph,neededMedia:A.neededMedia,MAX_BACKLOG_PAGES,MAX_BACKLOG_CHARS,MIN_FONT,MAX_FONT};
});
