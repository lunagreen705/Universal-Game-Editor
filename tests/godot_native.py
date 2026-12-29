"""Test the generated project with a locally installed Godot 4 engine.
No download or editor license needed. Set GODOT to choose the local executable.
"""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
NATIVE_TEST = r'''
extends SceneTree
const Runtime = preload("res://runtime.gd")

func check(ok: bool, note: String) -> bool:
	if not ok:
		print("NATIVE_FAIL: " + note)
		quit(1)
		return false
	return true

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://story.json"))
	var expected: Array = JSON.parse_string(FileAccess.get_file_as_string("res://expected.json"))
	var player = Runtime.new(data)
	if data.has("tables"):
		var row: Variant = player.get_row("records", "first")
		if not check(row is Dictionary, "typed row exists"):
			return
		var values: Dictionary = row["values"]
		if not check(typeof(values["score"]) == TYPE_INT and values["score"] == 9007199254740991, "safe integer type/value"):
			print("ACTUAL SCORE: ", values["score"])
			return
		if not check(typeof(values["active"]) == TYPE_BOOL and values["active"] and values["text"] == "合成文字" and values["owner"] == "hero" and values["place"] == "town", "typed row data/references"):
			return
		values["score"] = 0
		var copy: Array = player.get_tables()
		copy.clear()
		if not check(player.get_tables().size() == 2 and player.get_row("records", "first")["values"]["score"] == 9007199254740991, "read-only defensive copies"):
			return
		if not check(player.get_row("records", "missing") == null and player.get_table("missing") == null and player.get_row("records", "second")["values"]["owner"] == null, "missing and nullable rows"):
			return
		if not check(player.current()["position"].has("rpg"), "RPG snapshot exists"):
			return
	else:
		if not check(player.get_tables().is_empty(), "old graph no new fields"):
			return
	var with_interaction: bool = player.get_interaction_view() != null
	if with_interaction:
		if not check(player.get_interaction_view() == expected[0]["view"] and not player.interaction_summary().contains("RECORD_FOUND_TITLE") and not player.interaction_summary().contains("EVIDENCE_VISIBLE_AFTER_REVEAL"), "entry hides locked interaction content"):
			return
		var v: Dictionary = player.get_interaction_view()
		v.clear()
		if not check(player.get_interaction_view() == expected[0]["view"], "projection getter defensive copy"):
			return
	else:
		if not check(player.interaction_summary() == "", "legacy interaction absent"):
			return
	if not check(player.current()["position"] == expected[0]["position"], "entry snapshot"):
		return
	for i in range(1, expected.size()):
		if not check(player.advance(expected[i]["action"]), "native step " + str(i)):
			return
		if not check(player.current()["position"] == expected[i]["position"], "snapshot " + str(i)):
			print("ACTUAL: ", player.current()["position"])
			print("EXPECT: ", expected[i]["position"])
			return
		if with_interaction:
			if not check(player.get_interaction_view() == expected[i]["view"] and player.current()["display"]["text"] == expected[i]["text"], "visible projection/author dialogue " + str(i)):
				return
			var summary: String = player.interaction_summary()
			if not check(not summary.contains("UNREVEALED_TEXT") and not summary.contains("UNFOUND_TEXT") and not summary.contains("LOCKED_NOTE_CONTENT"), "locked content not rendered"):
				return
			if i == 2:
				if not check(summary.contains("RECORD_FOUND_TITLE") and summary.contains("EVIDENCE_VISIBLE_AFTER_REVEAL") and not summary.contains("RECORD_READ_CONTENT") and not summary.contains("NOTE_UNLOCKED_CONTENT"), "found-but-unread record body gated"):
					return
			elif i >= 4:
				if not check(summary.contains("RECORD_READ_CONTENT") and summary.contains("NOTE_UNLOCKED_CONTENT") and summary.contains("PERSONAL_NOTE_CONTENT"), "read and notes are displayed"):
					return
	var save: String = player.save_text()
	var last: Dictionary = player.current()
	if not check(last["position"]["ended"], "ending"):
		return
	if not check(not player.advance("illegal") and player.current() == last, "invalid advance is nonmutating"):
		return
	var restored = Runtime.new(data)
	if not check(restored.load_text(save) and restored.current() == last, "round-trip save"):
		return
	if not check(restored.back() and restored.current()["position"] == expected[-2]["position"], "rollback"):
		return
	var bad: Dictionary = JSON.parse_string(save)
	bad["route"] = [data["entry"], player.route.back()]
	var before: Dictionary = restored.current()
	if not check(not restored.load_text(JSON.stringify(bad)) and before == restored.current(), "forged jump rejected"):
		return
	bad = JSON.parse_string(save)
	bad["revision"] = "bad"
	if not check(not restored.load_text(JSON.stringify(bad)) and before == restored.current(), "version mismatch rejected"):
		return
	if not check(restored.load_text(save) and restored.current() == last, "restore after rollback"):
		return
	if with_interaction:
		while restored.route.size() > 3:
			restored.back()
		if not check(restored.get_interaction_view() == expected[2]["view"] and not restored.interaction_summary().contains("RECORD_READ_CONTENT"), "rollback hides later interaction content"):
			return
		if not check(restored.load_text(save) and restored.current() == last, "restore full interaction state"):
			return
		# Actual native UI method entry, compare visible control text and rollback.
		var scene: PackedScene = preload("res://main.tscn")
		var ui = scene.instantiate()
		root.add_child(ui)
		await process_frame
		ui.toggle_interaction()
		if not check(ui.interaction_label.visible and not ui.interaction_label.text.contains("RECORD_FOUND_TITLE"), "native entry panel"):
			return
		ui.choose("")
		ui.choose("ab")
		if not check(ui.story_label.text == "DIALOGUE_ORDER_AB" and ui.interaction_label.text.contains("RECORD_FOUND_TITLE") and not ui.interaction_label.text.contains("RECORD_READ_CONTENT"), "native unread panel"):
			return
		ui.choose("")
		ui.choose("read")
		if not check(ui.interaction_label.text.contains("RECORD_READ_CONTENT") and ui.interaction_label.text.contains("PERSONAL_NOTE_CONTENT"), "native unlocked panel"):
			return
		ui.rollback()
		if not check(not ui.interaction_label.text.contains("RECORD_READ_CONTENT"), "native UI rollback hides unread body"):
			return
		ui.queue_free()
	print("NATIVE_PARITY_OK")
	quit(0)
'''

def run():
    engine = os.environ.get("GODOT") or shutil.which("godot") or shutil.which("godot4")
    if not engine:
        raise RuntimeError("Godot 4 not installed; native verification NOT completed")
    with tempfile.TemporaryDirectory(prefix="uge-godot-native-") as tmp:
        project = Path(tmp) / "project"
        project.mkdir()
        # Isolate generated project and user:// save location.
        env = os.environ.copy()
        for k in ("HOME", "XDG_DATA_HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME"):
            path = Path(tmp) / k.lower()
            path.mkdir()
            env[k] = str(path)
        env["GODOT_SILENCE_ROOT_WARNING"] = "1"
        gen = r"""
const fs=require('node:fs'),path=require('node:path'),G=require('./src/godot-adapter.js'),T=require('./tests/godot-adapter.test.cjs');
const dir=process.argv[1],mode=process.argv[2],p=mode==="rpg"?T.rpgFixture():mode==="interaction"?T.interactionFixture():T.fixture();
for(const [name,s] of Object.entries(G.compile(p)))fs.writeFileSync(path.join(dir,name),s);
fs.writeFileSync(path.join(dir,'expected.json'),JSON.stringify(mode==='rpg'?T.rpgExpected(p):mode==='interaction'?T.interactionExpected(p):T.expected(p)));
"""
        for mode in ("legacy", "rpg", "interaction"):
            project = Path(tmp) / mode
            project.mkdir()
            subprocess.run(["node", "-e", gen, str(project), mode], cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
            (project / "native_test.gd").write_text(NATIVE_TEST, encoding="utf-8")
            def invoke(*args):
                result = subprocess.run([engine, "--headless", "--path", str(project), *args], cwd=project, env=env,
                                        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=45)
                print(result.stdout)
                assert result.returncode == 0, result.stdout
                assert "SCRIPT ERROR" not in result.stdout and "Parse Error" not in result.stdout and "NATIVE_FAIL" not in result.stdout, result.stdout
                return result.stdout
            invoke("--quit-after", "3") # actual generated UI scene/script startup
            output = invoke("--script", "res://native_test.gd")
            assert "NATIVE_PARITY_OK" in output, output
    print("OK native Godot 4: generated UI starts, core route/once-event/RPG parity, typed table getter, interaction gating/native UI, save/rollback/rejection.")

if __name__ == "__main__":
    run()
