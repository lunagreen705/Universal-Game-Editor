"""Actual Ren'Py isolated generated-project lint and narrative choice/state/rollback regression."""
import os, subprocess, tempfile, argparse
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def main():
    parser=argparse.ArgumentParser();parser.add_argument('sdk',type=Path);args=parser.parse_args()
    sdk=args.sdk.resolve();exe=sdk/('renpy.exe' if os.name=='nt' else 'renpy.sh')
    if not exe.is_file():raise SystemExit('RenPy SDK not found')
    with tempfile.TemporaryDirectory(prefix='uge-renpy-') as d:
        root=Path(d);project=root/'Fixture';game=project/'game';game.mkdir(parents=True)
        subprocess.run(['node',str(ROOT/'tests/renpy.test.cjs'),'--fixture',str(game/'generated.rpy')],check=True)
        (game/'harness.rpy').write_text('''
define config.name = "UGE Synthetic QA"
define config.version = "0.0-test"
define config.save_directory = "UGE-Synthetic-QA"
define config.screen_width = 1280
define config.screen_height = 720
default preferences.text_cps = 0
screen main_menu():
    tag menu
    add Solid("#111111")
    textbutton "Start test" action Start() pos (100, 100)
screen say(who, what):
    window:
        id "window"
        pos (100, 400)
        vbox:
            if who:
                text who id "who"
            text what id "what"
    textbutton "Next" action Return() pos (900, 600)
    textbutton "Save test" action FileSave(1, confirm=False) pos (700, 50)
    textbutton "Load test" action FileLoad(1, confirm=False) pos (900, 50)
screen choice(items):
    vbox:
        pos (100, 300)
        for item in items:
            textbutton item.caption action item.action
testcase uge_route:
    assert screen "say" timeout 4.0
    assert eval (uge_state["n"] == 6 and uge_fired == ["evt_scene"])
    click "Next"
    assert screen "choice" timeout 4.0
    click "Continue"
    assert screen "say" timeout 4.0
    assert eval (uge_state["n"] == 47 and uge_fired == ["evt_choice", "evt_scene"])
    click "Save test"
    assert eval FileLoadable(1) timeout 4.0
    keysym "rollback"
    assert screen "choice" timeout 4.0
    assert eval (uge_state["n"] == 6 and uge_fired == ["evt_scene"])
    click "Continue"
    assert screen "say" timeout 4.0
    click "Load test"
    assert screen "say" timeout 4.0
    assert eval (uge_state["n"] == 47 and uge_fired == ["evt_choice", "evt_scene"])
''',encoding='utf8')
        env=dict(os.environ,RENPY_PATH_TO_SAVES=str(root/'saves'),SDL_AUDIO_DRIVER='dummy',SDL_AUDIODRIVER='dummy')
        if os.name!='nt' and not(env.get('DISPLAY') or env.get('WAYLAND_DISPLAY')):env.setdefault('SDL_VIDEO_DRIVER','offscreen')
        subprocess.run([str(exe),str(project),'lint','--error-code'],check=True,timeout=120,env=env,cwd=root)
        subprocess.run([str(exe),str(project),'test','uge_route','--nopersist','--report-detailed'],check=True,timeout=120,env=env,cwd=root)
        assert '[rpytest] Status: PASSED' in (project/'log.txt').read_text(encoding='utf8',errors='replace'),'native test did not pass'
        # The actual isolated AV export includes its own UI, not the test-only shell.
        av=root/'AVFixture'
        subprocess.run(['node',str(ROOT/'tests/renpy.test.cjs'),'--av-fixture',str(av)],check=True)
        (av/'game'/'qa.rpy').write_text('''
testcase uge_direction:
    assert screen "say" timeout 4.0
    assert screen "uge_direction_stage" timeout 4.0
    assert id "uge_slot_hero" timeout 4.0
    assert id "uge_slot_back" timeout 4.0
    assert eval (uge_state["n"] == 6 and uge_fired == ["evt_scene"])
    assert eval ([s["slot"] for s in uge_direction_state["sprites"]] == ["back", "hero"] and uge_direction_state["camera"]["zoom"] == 1.25 and uge_direction_state["transition"] is None)
    assert eval (renpy.image_size("uge_media/actor.png") == (2, 2) and renpy.loadable("uge_media/quiet.wav"))
    assert eval (uge_direction_state["audio"]["bgm"] == {"asset": "quiet", "volume": 0.6, "loop": True})
    assert eval (renpy.music.get_playing("uge_bgm") == "uge_media/quiet.wav") timeout 4.0
    click "Next"
    assert screen "choice" timeout 4.0
    click "Continue"
    assert screen "say" timeout 4.0
    assert id "uge_slot_back" timeout 4.0
    assert eval (renpy.get_displayable("uge_direction_stage", "uge_slot_hero") is None)
    assert eval (uge_state["n"] == 47 and uge_fired == ["evt_choice", "evt_scene"])
    assert eval ([s["slot"] for s in uge_direction_state["sprites"]] == ["back"] and uge_direction_state["camera"]["zoom"] == 1 and uge_direction_state["audio"]["bgm"] == {"asset": None, "volume": 0.3, "loop": False})
    assert eval (renpy.music.get_playing("uge_bgm") is None) timeout 4.0
    click "Save"
    assert eval FileLoadable(1) timeout 4.0
    keysym "rollback"
    assert screen "choice" timeout 4.0
    assert id "uge_slot_hero" timeout 4.0
    assert eval (uge_state["n"] == 6 and uge_fired == ["evt_scene"] and uge_direction_state["audio"]["bgm"]["asset"] == "quiet" and uge_direction_state["camera"]["zoom"] == 1.25)
    click "Continue"
    assert screen "say" timeout 4.0
    click "Load"
    assert screen "say" timeout 4.0
    assert eval (uge_state["n"] == 47 and uge_fired == ["evt_choice", "evt_scene"] and uge_direction_state["audio"]["bgm"]["asset"] is None and uge_direction_state["camera"]["zoom"] == 1)
    assert eval (renpy.get_displayable("uge_direction_stage", "uge_slot_hero") is None)
''',encoding='utf8')
        subprocess.run([str(exe),str(av),'lint','--error-code'],check=True,timeout=120,env=env,cwd=root)
        subprocess.run([str(exe),str(av),'test','uge_direction','--nopersist','--report-detailed'],check=True,timeout=120,env=env,cwd=root)
        assert '[rpytest] Status: PASSED' in (av/'log.txt').read_text(encoding='utf8',errors='replace'),'native audiovisual test did not pass'
    print('OK native RenPy lint, narrative and isolated immediate audiovisual project, choices, stage/audio state, rollback and save/load.')
if __name__=='__main__':main()
