"""Actual Godot 4.8 timed PCM player fixture using only synthetic silence."""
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
        print("NATIVE_TIMED_AUDIO_FAIL: " + note)
        quit(1)
        return false
    return true

func _initialize() -> void:
    call_deferred("run_test")

func run_test() -> void:
    var packed: PackedScene = load("res://main.tscn")
    var main = packed.instantiate()
    root.add_child(main)
    main.ready_for_ticks = false
    await process_frame
    if not check(main.player != null and main.av_errors.is_empty(), "native startup"):
        return
    var sfx: AudioStreamPlayer = main.audio_players["sfx"]
    var bgm: AudioStreamPlayer = main.audio_players["bgm"]
    var voice: AudioStreamPlayer = main.audio_players["voice"]
    if not check(sfx.playing and sfx.stream.loop_mode == AudioStreamWAV.LOOP_DISABLED and not bgm.playing and not voice.playing, "immediate true one-shot PCM, delayed tracks not yet started"):
        return
    main.advance_visual_steps(2)
    if not check(bgm.playing and bgm.stream.loop_mode == AudioStreamWAV.LOOP_FORWARD and is_equal_approx(bgm.volume_linear, 0.8), "delayed loop"):
        return
    main.advance_visual_steps(2)
    if not check(voice.playing and voice.stream.loop_mode == AudioStreamWAV.LOOP_DISABLED, "delayed voice one-shot"):
        return
    main.advance_visual_steps(4)
    if not check(not sfx.playing and sfx.stream == null and is_equal_approx(bgm.volume_linear, 0.5), "delayed stop and sampled tween"):
        return
    main.save_game()
    main.finish_visual()
    if not check(main.audio_index == 20 and not sfx.playing and is_equal_approx(bgm.volume_linear, 0.2), "finish skips future one-shot but completes loop gain"):
        return
    main.reset_visual()
    main.advance_visual_steps(16)
    if not check(main.audio_index == 20 and not sfx.playing, "visual replay does not repeat earlier audio"):
        return
    main.load_game()
    if not check(main.audio_index == 0 and main.visual_index == 0 and not sfx.playing and not bgm.playing and not voice.playing and main.suppress_transients, "load suppresses old immediate transient"):
        return
    main.advance_visual_steps(4)
    if not check(bgm.playing and not voice.playing, "restored page replays delayed loop but suppresses old voice"):
        return
    main.choose("")
    if not check(not sfx.playing and not voice.playing and bgm.playing and is_equal_approx(bgm.volume_linear, 0.2), "early forward completes final loop state and skips future one-shots"):
        return
    main.choose("")
    if not check(main.player.current()["display"]["type"] == "page" and sfx.playing and not main.suppress_transients and is_equal_approx(sfx.volume_linear, 0.5), "new page genuinely plays new transient"):
        return
    main.ready_for_ticks = true
    await create_timer(0.32).timeout
    main.ready_for_ticks = false
    if not check(main.audio_index >= 5 and not bgm.playing and sfx.playing, "actual native timer triggers delayed stop"):
        return
    # Natural end, not a loop. Audio length is exactly two seconds.
    await create_timer(2.1).timeout
    if not check(not sfx.playing and sfx.stream.loop_mode == AudioStreamWAV.LOOP_DISABLED, "actual one-shot ends naturally"):
        return
    main.rollback()
    if not check(main.suppress_transients and not sfx.playing and not voice.playing and bgm.playing, "rollback restores loop without replaying old transient"):
        return
    main.restart()
    if not check(main.audio_index == 0 and not sfx.playing and not voice.playing and not bgm.playing, "restart suppresses previous immediate transient"):
        return
    main.advance_visual_steps(16)
    if not check(not sfx.playing and not voice.playing and bgm.playing, "restart suppresses delayed transient events too"):
        return
    await create_timer(0.25).timeout
    main.queue_free()
    await process_frame
    await create_timer(0.15).timeout
    print("NATIVE_GODOT_TIMED_AUDIO_OK")
    quit(0)
'''

def run():
    engine=os.environ.get("GODOT") or shutil.which("godot") or shutil.which("godot4")
    if not engine: raise RuntimeError("Godot 4.8 not installed; actual native verification NOT completed")
    with tempfile.TemporaryDirectory(prefix="uge-godot-timed-audio-native-") as tmp:
        root=Path(tmp);project=root/"project";project.mkdir()
        env=os.environ.copy()
        for key in ("HOME","XDG_DATA_HOME","XDG_CONFIG_HOME","XDG_CACHE_HOME"):
            folder=root/key.lower();folder.mkdir();env[key]=str(folder)
        env["GODOT_SILENCE_ROOT_WARNING"]="1"
        subprocess.run(["node",str(ROOT/"tests/godot-timed-audio.test.cjs"),"--fixture",str(project)],cwd=ROOT,check=True,timeout=30)
        (project/"native_timed_audio_test.gd").write_text(NATIVE,encoding="utf-8")
        result=subprocess.run([engine,"--headless","--path",str(project),"--script","res://native_timed_audio_test.gd"],cwd=project,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=60)
        print(result.stdout)
        assert result.returncode==0 and "NATIVE_GODOT_TIMED_AUDIO_OK" in result.stdout,result.stdout
        assert "SCRIPT ERROR" not in result.stdout and "ERROR:" not in result.stdout,result.stdout
    print("OK actual Godot 4.8 timed PCM startup, delayed play/stop/gain, natural one-shot completion, skip, visual replay, rollback/load/restart.")

if __name__=="__main__": run()
