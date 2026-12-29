"""Exact emitted audio operation plan plus opt-in native PCM playback and restore QA."""
import argparse,copy,io,json,os,subprocess,tempfile,textwrap
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

def parity(project):
    class Music:
        def __init__(self):self.calls=[];self.playing={}
        def stop(self,**kw):self.calls.append(('stop',kw));self.playing.pop(kw['channel'],None)
        def play(self,path,**kw):self.calls.append(('play',path,kw));self.playing[kw['channel']]=path
        def get_playing(self,channel):return self.playing.get(channel)
        def set_volume(self,value,**kw):self.calls.append(('volume',value,kw))
    class Renpy:
        config=type('Config',(),{'savedir':str(project/'test-saves')})()
        music=Music()
        def notify(self,message):pass
        def open_file(self,name):return io.BytesIO((project/'game'/name).read_bytes())
    renpy=Renpy();script=(project/'game/uge_graph_runtime.rpy').read_text(encoding='utf8')
    source=textwrap.dedent(script.split('init python:\n',1)[1].split('\ndefault uge_graph_route',1)[0])
    ns={'renpy':renpy};exec(compile(source,'<emitted graph audio>','exec'),ns)
    graph=ns['uge_graph'];original=copy.deepcopy(graph);expected=json.loads((project/'expected.json').read_text())
    for branch,steps in expected.items():
        route=[graph['entry']]
        for index,step in enumerate(steps):
            if index:route=ns['uge_graph_advance'](route,step['action'])
            current=ns['uge_graph_current'](route)
            assert current['position']==step['position'] and current['interactionView']==step['view']
            assert current['audioLoops']==step['audioLoops']
            assert ns['uge_graph_audio_plan'](route,'forward')==step['audioCommands']
            restored=ns['uge_graph_restore_text'](ns['uge_graph_save_text'](route))
            assert restored==route
            plan=ns['uge_graph_audio_plan'](restored,'restore')
            assert [x['channel'] for x in plan[:4]]==['bgm','ambience','sfx','voice']
            assert all(x['type']=='audio.stop' for x in plan[:4])
            assert all(x['channel'] in ('bgm','ambience') for x in plan[4:])
            for ch,value in step['audioLoops'].items():
                command=next(x for x in plan[4:] if x['channel']==ch)
                assert command['volume']==value['volume'];assert command.get('asset')==value['asset']
            renpy.music.calls.clear();ns['uge_graph_audio_apply'](restored,'restore')
            assert not any(call[0]=='play' and call[-1]['channel'] in ('uge_graph_sfx','uge_graph_voice') for call in renpy.music.calls)
            ns['uge_graph_audio_write_slot'](route)
            assert ns['uge_graph_audio_slot_exists']() and ns['uge_graph_audio_read_slot']()==route
            if index:
                previous=ns['uge_graph_back'](route)
                assert ns['uge_graph_current'](previous)['audioLoops']==steps[index-1]['audioLoops']
            ns['uge_graph_audio_plan'](route,'restore').clear()
        assert ns['uge_graph_current'](route)['position']['ended']
    ns['uge_graph_audio_apply']([graph['entry']],'start')
    assert renpy.music.get_playing('uge_graph_sfx')=='uge_media/sound.wav'
    start=ns['uge_graph_audio_plan']([graph['entry']],'start')
    assert any(x['channel']=='sfx' and x['type']=='audio.play' for x in start)
    path=Path(ns['uge_graph_audio_slot_path']())
    keep=path.read_bytes()
    try:ns['uge_graph_audio_write_slot'](['forged'])
    except ValueError:pass
    else:raise AssertionError('forged route was saved')
    assert path.read_bytes()==keep
    path.write_text('{"format":"uge-renpy-route","format":"bad"}')
    assert ns['uge_graph_audio_load_ui']() is None
    path.write_bytes(keep)
    assert graph==original
    print('OK emitted Python audio graph: exact loop state and original Core routes, forward/restore/restart plan, no transient replay on restore or rollback.')

NATIVE=r'''
testcase uge_graph_av_audio_native:
    assert screen "uge_graph_reader" timeout 4.0
    assert eval (renpy.music.get_playing(channel="uge_graph_bgm") == "uge_media/music.wav") timeout 4.0
    assert eval (renpy.music.get_playing(channel="uge_graph_sfx") == "uge_media/sound.wav") timeout 4.0
    click id "graph_edge_0"
    click id "graph_edge_0"
    assert eval (uge_graph_current(uge_graph_route)["position"]["rpg"]["actors"]["hero"]["coins"] == 45) timeout 4.0
    assert eval (renpy.music.get_playing(channel="uge_graph_ambience") == "uge_media/ambient.wav") timeout 4.0
    assert eval (renpy.music.get_playing(channel="uge_graph_voice") == "uge_media/voice.wav") timeout 4.0
    click id "graph_save"
    assert eval (uge_graph_audio_slot_exists() and uge_graph_audio_read_slot() == uge_graph_route) timeout 4.0
    click id "graph_edge_0"
    click id "graph_edge_0"
    assert eval (uge_graph_interaction_view(uge_graph_route)["records"][0]["text"] == "RECORD_READ_BODY") timeout 4.0
    assert eval (renpy.music.get_playing(channel="uge_graph_bgm") is None and renpy.music.get_playing(channel="uge_graph_ambience") is None) timeout 4.0
    click id "graph_load"
    assert eval (len(uge_graph_route) == 3 and uge_graph_current(uge_graph_route)["position"]["rpg"]["actors"]["hero"]["coins"] == 45) timeout 4.0
    assert eval (renpy.music.get_playing(channel="uge_graph_bgm") == "uge_media/music.wav" and renpy.music.get_playing(channel="uge_graph_ambience") == "uge_media/ambient.wav") timeout 4.0
    assert eval (renpy.music.get_playing(channel="uge_graph_voice") is None and renpy.music.get_playing(channel="uge_graph_sfx") is None) timeout 4.0
    click id "graph_back"
    assert eval (len(uge_graph_route) == 2 and renpy.music.get_playing(channel="uge_graph_ambience") is None) timeout 4.0
    click id "graph_back"
    assert eval (len(uge_graph_route) == 1 and renpy.music.get_playing(channel="uge_graph_sfx") is None) timeout 4.0
    click id "graph_restart"
    assert eval (len(uge_graph_route) == 1 and renpy.music.get_playing(channel="uge_graph_sfx") == "uge_media/sound.wav") timeout 4.0
'''

def run():
    parser=argparse.ArgumentParser();parser.add_argument('sdk',nargs='?',type=Path);parser.add_argument('--parity-only',action='store_true');args=parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='uge-renpy-audio-') as temp:
        root=Path(temp);project=root/'Fixture'
        subprocess.run(['node',str(ROOT/'tests/renpy-graph-av-audio.test.cjs'),'--audio-fixture',str(project)],check=True,cwd=ROOT)
        parity(project)
        if args.parity_only:return
        if not args.sdk:raise SystemExit('RenPy SDK path required')
        exe=args.sdk.resolve()/('renpy.exe' if os.name=='nt' else 'renpy.sh')
        if not exe.is_file():raise SystemExit('RenPy SDK not found')
        (project/'game/qa.rpy').write_text(NATIVE,encoding='utf8')
        env=dict(os.environ,RENPY_PATH_TO_SAVES=str(root/'saves'),SDL_AUDIO_DRIVER='dummy',SDL_AUDIODRIVER='dummy')
        if os.name!='nt' and not(env.get('DISPLAY') or env.get('WAYLAND_DISPLAY')):env.setdefault('SDL_VIDEO_DRIVER','offscreen')
        subprocess.run([str(exe),str(project),'lint','--error-code'],cwd=root,env=env,check=True,timeout=120)
        subprocess.run([str(exe),str(project),'test','uge_graph_av_audio_native','--nopersist','--report-detailed'],cwd=root,env=env,check=True,timeout=150)
        assert '[rpytest] Status: PASSED' in (project/'log.txt').read_text(encoding='utf8',errors='replace')
        print('OK native RenPy graph audio channel playback, explicit route Back, loop restore and one-shot stop on native load.')
if __name__=='__main__':run()
