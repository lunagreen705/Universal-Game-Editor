"""Generated visual graph Python parity; optional native SDK lint/UI/save regression."""
import argparse,copy,io,json,os,subprocess,tempfile,textwrap
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

def check(project):
    class Renpy:
        def open_file(self,name):return io.BytesIO((project/'game'/name).read_bytes())
    script=(project/'game/uge_graph_runtime.rpy').read_text(encoding='utf8')
    source=textwrap.dedent(script.split('init python:\n',1)[1].split('\ndefault uge_graph_route',1)[0])
    ns={'renpy':Renpy()};exec(compile(source,'<emitted graph AV>','exec'),ns)
    graph=ns['uge_graph'];original=copy.deepcopy(graph);expected=json.loads((project/'expected.json').read_text())
    for branch,steps in expected.items():
        route=[graph['entry']]
        for index,step in enumerate(steps):
            if index:route=ns['uge_graph_advance'](route,step['action'])
            current=ns['uge_graph_current'](route)
            assert current['position']==step['position'] and current['interactionView']==step['view']
            assert ns['uge_graph_av_count'](route)==len(step['avFrames'])
            for tick,frame in enumerate(step['avFrames']):
                assert ns['uge_graph_av_frame'](route,tick)==frame
            assert ns['uge_graph_av_frame'](route,999999)==step['avFrames'][-1]
            restored=ns['uge_graph_restore_text'](ns['uge_graph_save_text'](route))
            assert restored==route
            if index:
                previous=ns['uge_graph_back'](route)
                assert ns['uge_graph_current'](previous)['position']==steps[index-1]['position']
                assert ns['uge_graph_av_frame'](previous,0)==steps[index-1]['avFrames'][0]
            ns['uge_graph_av_frame'](route,0).clear()
        assert ns['uge_graph_current'](route)['position']['ended']
    assert graph==original
    print('OK emitted Python AV graph: exact Core routes, every authored 50ms frame, rollback, save/restore, mutation resistance.')

NATIVE=r'''
testcase uge_graph_av_native:
    assert screen "uge_graph_reader" timeout 4.0
    assert id "graph_body" timeout 4.0
    assert id "graph_av_slot_background" timeout 4.0
    click id "graph_edge_0"
    assert id "graph_av_slot_background" timeout 4.0
    click id "graph_edge_0"
    assert eval (uge_graph_current(uge_graph_route)["position"]["rpg"]["actors"]["hero"]["coins"] == 45) timeout 4.0
    assert eval (uge_graph_current(uge_graph_route)["display"]["text"].startswith("ORDER_AB")) timeout 4.0
    assert id "graph_av_slot_background" timeout 4.0
    assert eval (uge_graph_av_count(uge_graph_route) == 5 and uge_graph_av_frame(uge_graph_route, 4)["camera"]["zoom"] == 1.5) timeout 4.0
    assert eval (renpy.get_screen("uge_graph_reader").scope["av_tick"] == 4) timeout 4.0
    click id "graph_save"
    assert eval FileLoadable(1) timeout 4.0
    click id "graph_edge_0"
    assert eval ([e["action"] for e in uge_graph_current(uge_graph_route)["edges"]] == ["read"]) timeout 4.0
    click id "graph_edge_0"
    assert eval (uge_graph_interaction_view(uge_graph_route)["records"][0]["text"] == "RECORD_READ_BODY") timeout 4.0
    assert eval (uge_graph_av_frame(uge_graph_route, 0)["sprites"] == []) timeout 4.0
    click id "graph_load"
    assert eval (uge_graph_current(uge_graph_route)["position"]["rpg"]["actors"]["hero"]["coins"] == 45 and len(uge_graph_route) == 3) timeout 4.0
    assert id "graph_av_slot_background" timeout 4.0
    click id "graph_back"
    assert eval (len(uge_graph_route) == 2) timeout 4.0
    click id "graph_edge_1"
    assert eval (uge_graph_current(uge_graph_route)["display"]["text"] == "ORDER_BA" and uge_graph_current(uge_graph_route)["position"]["rpg"]["actors"]["hero"]["coins"] == 50) timeout 4.0
'''

def run():
    args=argparse.ArgumentParser();args.add_argument('sdk',nargs='?',type=Path);args.add_argument('--parity-only',action='store_true');a=args.parse_args()
    with tempfile.TemporaryDirectory(prefix='uge-renpy-graph-av-') as temp:
        root=Path(temp);project=root/'Fixture'
        subprocess.run(['node',str(ROOT/'tests/renpy-graph-av.test.cjs'),'--av-fixture',str(project)],check=True,cwd=ROOT)
        check(project)
        if a.parity_only:return
        if a.sdk is None:raise SystemExit('RenPy SDK path required')
        exe=a.sdk.resolve()/('renpy.exe' if os.name=='nt' else 'renpy.sh')
        if not exe.is_file():raise SystemExit('RenPy SDK not found')
        (project/'game/qa.rpy').write_text(NATIVE,encoding='utf8')
        env=dict(os.environ,RENPY_PATH_TO_SAVES=str(root/'saves'),SDL_AUDIO_DRIVER='dummy',SDL_AUDIODRIVER='dummy')
        if os.name!='nt' and not(env.get('DISPLAY') or env.get('WAYLAND_DISPLAY')):env.setdefault('SDL_VIDEO_DRIVER','offscreen')
        subprocess.run([str(exe),str(project),'lint','--error-code'],cwd=root,env=env,check=True,timeout=120)
        subprocess.run([str(exe),str(project),'test','uge_graph_av_native','--nopersist','--report-detailed'],cwd=root,env=env,check=True,timeout=150)
        assert '[rpytest] Status: PASSED' in (project/'log.txt').read_text(encoding='utf8',errors='replace')
        print('OK native RenPy Graph AV UI, stage timer, authored route, save/load and rollback.')

if __name__=='__main__':run()
