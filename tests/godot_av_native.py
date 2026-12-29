"""Actual standalone Godot 4.8 static audiovisual fixture, route-stage save/rollback, decoded media."""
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
        print("NATIVE_AV_FAIL: " + note)
        quit(1)
        return false
    return true

func _initialize() -> void:
    call_deferred("run_test")

func run_test() -> void:
    var packed: PackedScene = load("res://main.tscn")
    var main = packed.instantiate()
    root.add_child(main)
    await process_frame
    await process_frame
    var expected: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://expected.json"))
    if not check(main.player != null and main.av_errors.is_empty(), "actual stage startup and media decode"):
        return
    if not check(main.textures["png"].get_width() == 2 and main.textures["jpeg"].get_height() == 3 and main.textures["webp"].get_width() == 4, "all three actual image decodes"):
        return
    if not check(main.streams["silent"].mix_rate == 8000 and main.streams["silent"].loop_mode == AudioStreamWAV.LOOP_FORWARD and main.streams["silent"].loop_end == 16000, "actual loop PCM data"):
        return
    if not check(main.audio_players["bgm"].playing and is_equal_approx(main.audio_players["bgm"].volume_linear, 0.8), "entry native audio playing and gain"):
        return
    if not check(main.stage_panel.size.x > 0.0 and main.stage_panel.size.y > 0.0 and main.stage_panel.get_node("Slot_back/Image").texture == main.textures["webp"], "actual backdrop texture mounted"):
        return
    if not check(absf(main.stage_panel.size.x / main.stage_panel.size.y - 16.0 / 9.0) < 0.01, "native stage keeps author 16:9 ratio"):
        return
    if not check(main.player.current()["position"] == expected["left"][0]["position"] and main.player.current()["stage"] == expected["left"][0]["stage"], "entry baked parity"):
        return

    for i in range(1, 5):
        main.choose(expected["left"][i]["action"])
        await process_frame
        if not check(main.player.current()["position"] == expected["left"][i]["position"] and main.player.current()["stage"] == expected["left"][i]["stage"], "left core + stage sample " + str(i)):
            return
    var left_state: Dictionary = main.player.current()
    var left_merge: String = main.player.route.back()
    if not check(main.stage_panel.get_node("Slot_hero/Image").texture == main.textures["png"] and main.audio_players["bgm"].playing and is_equal_approx(main.audio_players["bgm"].volume_linear, 0.4), "left mounted PNG and logical gain"):
        return
    var hero: Control = main.stage_panel.get_node("Slot_hero")
    if not check(absf(hero.position.x - (main.stage_panel.size.x * 0.25 - hero.size.x * 0.5)) < 1.1 and is_equal_approx(hero.modulate.a, 1.0), "left normalized anchor"):
        return
    if not check(main.player.get_row("notes", "record")["values"]["text"] == "Synthetic", "base read-only data preserved"):
        return
    main.save_game()
    if not check(FileAccess.file_exists(main.save_path), "actual native save file"):
        return
    main.rollback()
    if not check(main.player.current()["stage"] == expected["left"][3]["stage"], "native rollback of logical stage"):
        return
    main.restart()
    if not check(main.player.current()["stage"] == expected["right"][0]["stage"] and main.audio_players["bgm"].playing, "restart resets stage and audio"):
        return
    for i in range(1, 5):
        main.choose(expected["right"][i]["action"])
        await process_frame
        if not check(main.player.current()["position"] == expected["right"][i]["position"] and main.player.current()["stage"] == expected["right"][i]["stage"], "right core + stage sample " + str(i)):
            return
    if not check(main.player.current()["position"] == left_state["position"] and main.player.route.back() != left_merge and main.player.current()["stage"] != left_state["stage"], "merge preserves different AV histories"):
        return
    if not check(main.stage_panel.get_node("Slot_hero/Image").texture == main.textures["jpeg"] and not main.audio_players["bgm"].playing and is_equal_approx(main.stage_panel.get_node("Slot_hero").modulate.a, 0.6), "right mounted JPEG, opacity, stopped BGM"):
        return
    var right_hero: Control = main.stage_panel.get_node("Slot_hero")
    if not check(absf(right_hero.position.x - (main.stage_panel.size.x * 0.5 - right_hero.size.x * 0.5)) < 1.1 and absf(right_hero.size.x - main.stage_panel.size.x * 0.5 * 0.8 * 1.5) < 1.1, "camera and sprite normalized transform"):
        return
    main.load_game()
    await process_frame
    if not check(main.player.current() == left_state and main.player.route.back() == left_merge and main.stage_panel.get_node("Slot_hero/Image").texture == main.textures["png"] and main.audio_players["bgm"].playing and is_equal_approx(main.audio_players["bgm"].volume_linear, 0.4), "native save/load recovers exact route stage and loop audio"):
        return
    var bad: Dictionary = JSON.parse_string(main.player.save_text())
    bad["route"] = [main.player.graph["entry"], left_merge]
    if not check(not main.player.load_text(JSON.stringify(bad)) and main.player.current() == left_state, "forged route remains rejected"):
        return
    for i in range(5, expected["left"].size()):
        main.choose(expected["left"][i]["action"])
        await process_frame
        if not check(main.player.current()["position"] == expected["left"][i]["position"] and main.player.current()["stage"] == expected["left"][i]["stage"], "end core + stage sample " + str(i)):
            return
    if not check(main.stage_panel.get_node_or_null("Slot_hero") == null and not main.audio_players["bgm"].playing and main.player.current()["position"]["ended"], "ending sprite removal and audio stop"):
        return
    # Dummy audio mixing runs on a separate thread; allow pending playback to release.
    await create_timer(0.25).timeout
    main.queue_free()
    await process_frame
    await create_timer(0.15).timeout
    print("NATIVE_GODOT_AV_OK")
    quit(0)
'''

def run():
    engine=os.environ.get("GODOT") or shutil.which("godot") or shutil.which("godot4")
    if not engine:raise RuntimeError("Godot 4.8 not installed; actual native verification NOT completed")
    with tempfile.TemporaryDirectory(prefix="uge-godot-av-native-") as tmp:
        root=Path(tmp);project=root/"project";project.mkdir()
        env=os.environ.copy()
        for key in ("HOME","XDG_DATA_HOME","XDG_CONFIG_HOME","XDG_CACHE_HOME"):
            d=root/key.lower();d.mkdir();env[key]=str(d)
        env["GODOT_SILENCE_ROOT_WARNING"]="1"
        subprocess.run(["node",str(ROOT/"tests/godot-av.test.cjs"),"--fixture",str(project)],cwd=ROOT,check=True,timeout=30)
        (project/"native_av_test.gd").write_text(NATIVE,encoding="utf-8")
        def invoke(*args):
            result=subprocess.run([engine,"--headless","--path",str(project),*args],cwd=project,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=60)
            print(result.stdout)
            assert result.returncode==0,result.stdout
            assert "SCRIPT ERROR" not in result.stdout and "Parse Error" not in result.stdout and "ERROR:" not in result.stdout and "NATIVE_AV_FAIL" not in result.stdout,result.stdout
            return result.stdout
        # Test script instantiates the real generated main.tscn, then stops/frees
        # audio before exiting (forced --quit-after while playing leaks native engine playback).
        output=invoke("--script","res://native_av_test.gd")
        assert "NATIVE_GODOT_AV_OK" in output,output
    print("OK actual Godot 4.8 static AV startup, media decode, native playback, branch-specific stage/anchor, rollback, restart, save/load and forged-route rejection.")

if __name__=="__main__":
    run()
