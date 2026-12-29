"""Actual Godot 4.8 timed visual player fixture (native layout, timer, route/save replay)."""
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
        print("NATIVE_TIMED_FAIL: " + note)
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
    if not check(main.player != null and main.av_errors.is_empty() and main.textures["tile"].get_width() == 4 and main.audio_players["bgm"].playing, "real native image and silent PCM"):
        return
    main.choose("")
    await process_frame
    # Core may enter a scene on separate step before its first page.
    while main.player.current()["frames"].size() == 1:
        main.choose("")
        await process_frame
    main.ready_for_ticks = false
    main.reset_visual()
    var frames: Array = main.player.current()["frames"]
    if not check(frames.size() == 21 and main.visual_index == 0 and main.stage_for_render() == frames[0], "page starts at frame zero"):
        return
    main.advance_visual_steps(6)
    var overlay: ColorRect = main.stage_panel.get_node("TransitionOverlay")
    var sprite: Control = main.stage_panel.get_node("Slot_hero")
    var data: Dictionary = frames[6]
    var panel: Vector2 = main.stage_panel.size
    var calculated := (float(data["sprites"][0]["x"]) - float(data["camera"]["x"])) * float(data["camera"]["zoom"]) * panel.x + panel.x * 0.5 - sprite.size.x * 0.5
    if not check(main.stage_for_render() == data and overlay.color.is_equal_approx(Color("#112233")) and absf(sprite.position.x - calculated) < 1.1 and is_equal_approx(sprite.modulate.a, float(data["sprites"][0]["opacity"])), "midpoint real native motion, camera, opacity and overlay"):
        return
    if not check(is_equal_approx(main.audio_players["bgm"].volume_linear, 0.4), "immediate loop gain"):
        return
    main.advance_visual_steps(9)
    overlay = main.stage_panel.get_node("TransitionOverlay")
    if not check(main.visual_index == 15 and is_equal_approx(overlay.color.a, 0.75), "actual flash opacity"):
        return
    main.save_game()
    var saved = main.player.route.duplicate()
    main.finish_visual()
    if not check(main.visual_index == 20 and main.stage_panel.get_node_or_null("TransitionOverlay") == null, "finished actual stage"):
        return
    main.rollback()
    if not check(main.visual_index == 0, "rollback resets playback"):
        return
    main.load_game()
    if not check(main.player.route == saved and main.visual_index == 0 and main.stage_for_render() == frames[0], "save/load restores exact route and replays page"):
        return
    # Native timer runs unassisted; no direct tick calls in this part.
    main.ready_for_ticks = true
    await create_timer(0.22).timeout
    if not check(main.visual_index >= 2 and main.visual_index <= 8, "real native delta clock advances"):
        return
    main.ready_for_ticks = false
    main.reset_visual()
    main.choose("")
    await process_frame
    while main.player.current()["frames"].size() == 1 and not main.player.current()["position"]["ended"]:
        main.choose("")
        await process_frame
    if not check(main.visual_index == 0 and main.player.current()["frames"][0]["sprites"][0]["x"] == 0.8 and not main.audio_players["bgm"].playing, "early forward carries completed prior stage; immediate stop"):
        return
    main.advance_visual_steps(2)
    if not check(main.stage_panel.get_node_or_null("Slot_hero") == null, "actual delayed removal"):
        return
    main.restart()
    if not check(main.visual_index == 0 and main.audio_players["bgm"].playing, "native restart"):
        return
    await create_timer(0.25).timeout
    main.queue_free()
    await process_frame
    await create_timer(0.15).timeout
    print("NATIVE_GODOT_TIMED_OK")
    quit(0)
'''

def run():
    engine=os.environ.get("GODOT") or shutil.which("godot") or shutil.which("godot4")
    if not engine: raise RuntimeError("Godot 4.8 not installed; actual native verification NOT completed")
    with tempfile.TemporaryDirectory(prefix="uge-godot-timed-native-") as tmp:
        root=Path(tmp);project=root/"project";project.mkdir()
        env=os.environ.copy()
        for key in ("HOME","XDG_DATA_HOME","XDG_CONFIG_HOME","XDG_CACHE_HOME"):
            folder=root/key.lower();folder.mkdir();env[key]=str(folder)
        env["GODOT_SILENCE_ROOT_WARNING"]="1"
        subprocess.run(["node",str(ROOT/"tests/godot-timed.test.cjs"),"--fixture",str(project)],cwd=ROOT,check=True,timeout=30)
        (project/"native_timed_test.gd").write_text(NATIVE,encoding="utf-8")
        result=subprocess.run([engine,"--headless","--path",str(project),"--script","res://native_timed_test.gd"],cwd=project,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=60)
        print(result.stdout)
        assert result.returncode==0 and "NATIVE_GODOT_TIMED_OK" in result.stdout,result.stdout
        assert "SCRIPT ERROR" not in result.stdout and "ERROR:" not in result.stdout,result.stdout
    print("OK actual Godot 4.8 timed visual stage, 50ms native timer, camera, fade/flash, route replay and immediate loop PCM.")

if __name__=="__main__": run()
