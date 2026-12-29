"""Actual native reader shell regression (Godot 4.8)."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT=Path(__file__).resolve().parents[1]
NATIVE=r'''
extends SceneTree

func check(ok: bool, note: String) -> bool:
    if not ok:
        print("NATIVE_READER_FAIL: " + note)
        quit(1)
        return false
    return true

func _initialize() -> void:
    call_deferred("run_test")

func press(key: Key) -> void:
    var event := InputEventKey.new()
    event.pressed = true
    event.keycode = key
    Input.parse_input_event(event)
    await process_frame
    var release := InputEventKey.new()
    release.keycode = key
    release.pressed = false
    Input.parse_input_event(release)
    await process_frame

func run_test() -> void:
    var packed: PackedScene = load("res://main.tscn")
    var main = packed.instantiate()
    root.add_child(main)
    await process_frame
    await process_frame
    if not check(main.player != null and main.av_errors.is_empty() and main.story_label.text == "Literal [unknown] {tag} <b>alpha</b> — 閱讀", "native startup and literal story"):
        return
    if not check(main.history_records().size() == 1 and not main.backlog_panel.visible, "initial current visible page, backlog closed"):
        return
    main.change_reader_font(100)
    if not check(main.reader_font == 36 and main.story_label.get_theme_font_size("font_size") == 36 and main.actions.get_child(0).get_theme_font_size("font_size") == 36, "font upper bound and visible choice/read button size"):
        return
    main.change_reader_font(-100)
    if not check(main.reader_font == 16 and main.backlog_label.get_theme_font_size("font_size") == 16, "font lower bound and backlog font"):
        return
    main.reset_reader_font()
    if not check(main.reader_font == 20 and main.font_summary.text == "20 px", "reset font size"):
        return
    await press(KEY_F2)
    if not check(main.backlog_panel.visible and main.backlog_label.text.contains("[unknown] {tag} <b>alpha</b>") and not main.backlog_label.text.contains("UNVISITED_RIGHT"), "backlog literal text, no undisclosed path"):
        return
    var before: Array = main.player.route.duplicate()
    await press(KEY_N)
    if not check(main.player.route == before, "manual advance blocked while backlog open"):
        return
    await press(KEY_ESCAPE)
    await press(KEY_N)
    if not check(main.player.current()["display"]["type"] == "choice", "explicit keyboard advance reaches choice"):
        return
    before = main.player.route.duplicate()
    await press(KEY_N)
    if not check(main.player.route == before and not main.manual_advance(), "keyboard never automatically chooses"):
        return
    var button: Button = main.actions.get_child(0)
    if not check(button.focus_mode == Control.FOCUS_ALL, "choice explicitly keyboard-focusable"):
        return
    button.grab_focus()
    await process_frame
    if not check(main.get_viewport().gui_get_focus_owner() == button, "actual native keyboard focus"):
        return
    await press(KEY_ENTER)
    await process_frame
    if not check(main.history_records().size() == 2 and main.history_records()[1]["text"] == "Visible left", "explicit choice; only selected branch added"):
        return
    main.toggle_backlog()
    if not check(main.backlog_label.text.contains("Visible left") and not main.backlog_label.text.contains("UNVISITED_RIGHT"), "actual selected branch shown, unvisited hidden"):
        return
    main.save_game()
    main.rollback()
    if not check(main.history_records().size() == 1 and not main.backlog_label.text.contains("Visible left"), "rollback removes future backlog"):
        return
    main.load_game()
    if not check(main.history_records().size() == 2 and main.backlog_label.text.contains("Visible left"), "native load restores exact route backlog"):
        return
    main.toggle_backlog()
    # Repeated genuine Core edges; render once rather than rebuilding UI 200 times.
    for i in range(450):
        var node: Dictionary = main.player.current()
        var action: String = node["edges"][0]["action"]
        if not main.player.advance(action):
            return
    main.render()
    var items: Array = main.history_records()
    if not check(items.size() == 100, "bounded latest 100 visible pages"):
        return
    main.toggle_backlog()
    if not check(main.backlog_label.text.length() <= 24000 and not main.backlog_label.text.contains("UNVISITED_RIGHT"), "bounded backlog rendering"):
        return
    main.restart()
    if not check(main.history_records().size() == 1 and main.reader_font == 20 and not main.backlog_label.text.contains("Visible left"), "restart clears route history, session font retained"):
        return
    main.toggle_backlog()
    if not check(main.manual_advance(), "restart reaches choice"):
        return
    main.choose("right")
    main.toggle_backlog()
    if not check(main.history_records().size() == 1 and main.backlog_label.text.contains("UNVISITED_RIGHT") and main.backlog_label.text.ends_with("…") and main.backlog_label.text.length() <= 24000, "long revealed page truncates within character budget"):
        return
    main.queue_free()
    await process_frame
    await create_timer(0.1).timeout
    print("NATIVE_GODOT_READER_OK")
    quit(0)
'''

def run():
    engine=os.environ.get("GODOT") or shutil.which("godot") or shutil.which("godot4")
    if not engine: raise RuntimeError("Godot 4.8 not installed; actual native verification NOT completed")
    with tempfile.TemporaryDirectory(prefix="uge-godot-reader-native-") as tmp:
        root=Path(tmp);project=root/"project";project.mkdir()
        env=os.environ.copy()
        for key in ("HOME","XDG_DATA_HOME","XDG_CONFIG_HOME","XDG_CACHE_HOME"):
            folder=root/key.lower();folder.mkdir();env[key]=str(folder)
        env["GODOT_SILENCE_ROOT_WARNING"]="1"
        subprocess.run(["node",str(ROOT/"tests/godot-reader.test.cjs"),"--fixture",str(project)],cwd=ROOT,check=True,timeout=30)
        (project/"native_reader_test.gd").write_text(NATIVE,encoding="utf-8")
        result=subprocess.run([engine,"--headless","--path",str(project),"--script","res://native_reader_test.gd"],cwd=project,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=60)
        print(result.stdout)
        assert result.returncode==0 and "NATIVE_GODOT_READER_OK" in result.stdout,result.stdout
        assert "SCRIPT ERROR" not in result.stdout and "ERROR:" not in result.stdout,result.stdout
    print("OK actual Godot 4.8 native reader backlog, font, keyboard focus/manual advance, exact route rollback/load/restart.")

if __name__=="__main__": run()
