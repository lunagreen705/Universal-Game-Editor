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
        env=dict(os.environ,RENPY_PATH_TO_SAVES=str(root/'saves'),SDL_AUDIO_DRIVER='dummy')
        if os.name!='nt' and not(env.get('DISPLAY') or env.get('WAYLAND_DISPLAY')):env.setdefault('SDL_VIDEO_DRIVER','offscreen')
        subprocess.run([str(exe),str(project),'lint','--error-code'],check=True,timeout=120,env=env,cwd=root)
        subprocess.run([str(exe),str(project),'test','uge_route','--nopersist','--report-detailed'],check=True,timeout=120,env=env,cwd=root)
        assert '[rpytest] Status: PASSED' in (project/'log.txt').read_text(encoding='utf8',errors='replace'),'native test did not pass'
    print('OK native RenPy lint, event choices, rollback and save/load.')
if __name__=='__main__':main()
