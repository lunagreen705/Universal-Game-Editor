"""Exact emitted Python graph runtime parity, plus actual generated Ren'Py SDK UI and native saves."""
import argparse
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import textwrap
import copy

ROOT=Path(__file__).resolve().parents[1]

def check_parity(project):
    # Run the actual Python from the emitted RPY, with only renpy.open_file substituted.
    class FakeRenpy:
        def open_file(self, path):
            return io.BytesIO((project/"game"/path).read_bytes())
    text=(project/"game"/"uge_graph_runtime.rpy").read_text(encoding="utf8")
    source=textwrap.dedent(text.split("init python:\n",1)[1].split("\ndefault uge_graph_route",1)[0])
    ns={"renpy":FakeRenpy()}
    exec(compile(source,"<generated uge_graph_runtime.rpy>","exec"),ns)
    graph=ns["uge_graph"];original=copy.deepcopy(graph)
    expected=json.loads((project/"expected.json").read_text(encoding="utf8"))
    current=ns["uge_graph_current"];advance=ns["uge_graph_advance"];back=ns["uge_graph_back"]
    save=ns["uge_graph_save_text"];restore=ns["uge_graph_restore_text"];view=ns["uge_graph_interaction_view"]
    route_paths={}
    for branch in ("ab","ba"):
        route=[graph["entry"]]
        old=copy.deepcopy(route)
        for i,item in enumerate(expected[branch]):
            if i:
                route=advance(route,item["action"])
                assert route[:-1]==old
                old=copy.deepcopy(route)
            assert ns["uge_graph_validate_route"](route)
            node=current(route)
            assert node["position"]==item["position"]
            assert node["display"]["text"]==item["dialogue"]
            assert view(route)==item["view"]
            assert "interaction" not in ns["uge_graph_public_state"](route)
            assert ns["uge_graph_reader_view"](route)=={"display":node["display"],"edges":node["edges"],"hasInteraction":True}
            assert restore(save(route))==route
            if i:
                previous=back(route)
                assert current(previous)["position"]==expected[branch][i-1]["position"]
            else:assert back(route)==route
            if i==2:route_paths[branch]=copy.deepcopy(route)
            # Returned values do not mutate the baked data graph.
            node["position"].clear()
            projection=view(route);projection.clear()
            assert current(route)["position"]==item["position"]
            assert view(route)==item["view"]
        assert current(route)["position"]["ended"]
        try:advance(route,"")
        except ValueError:pass
        else:raise AssertionError("ended route incorrectly accepts another edge")
    a=route_paths["ab"];b=route_paths["ba"]
    assert a[-1]!=b[-1]
    for bad in ([graph["entry"],a[-1]],[],["n-forged"],[graph["entry"],None]):
        try:ns["uge_graph_validate_route"](bad)
        except ValueError:pass
        else:raise AssertionError("forged route accepted")
    for raw in ('{}', '{"format":"uge-renpy-route","format":"uge-renpy-route"}', "x"*(1024*1024+1),json.dumps({**json.loads(save(a)),"revision":"bad"}),json.dumps({**json.loads(save(a)),"route":[graph["entry"],a[-1]]})):
        try:restore(raw)
        except (ValueError,json.JSONDecodeError):pass
        else:raise AssertionError("bad portable route save accepted")
    try:advance(a,"leave")
    except ValueError:pass
    else:raise AssertionError("unauthorized choice accepted")
    assert ns["uge_graph_command"](a,("back",None))==a[:-1]
    assert ns["uge_graph_command"](a,("restart",None))==[graph["entry"]]
    table=ns["uge_graph_table"]("records");row=ns["uge_graph_row"]("records","first")
    assert type(row["values"]["score"]) is int and row["values"]["score"]==9007199254740991
    assert type(row["values"]["active"]) is bool and row["values"]["active"] is True
    assert ns["uge_graph_row"]("records","second")["values"]["owner"] is None
    table["rows"].clear();row["values"]["score"]=0
    assert ns["uge_graph_row"]("records","first")["values"]["score"]==9007199254740991
    assert ns["uge_graph_table"]("missing") is None
    assert ns["uge_graph_row"]("records","missing") is None
    panel=ns["uge_graph_table_text_slice"]("records",0,0)
    assert "9007199254740991" in panel["text"]
    panel_text=ns["uge_graph_panel"](a,"interaction",0)["text"]
    assert "CLUE_BODY" in panel_text and "RECORD_FOUND" in panel_text and "RECORD_READ_BODY" not in panel_text
    assert "HIDDEN_TITLE_NEVER_SHIP" not in panel_text
    assert ns["uge_graph_literal"]("[no_eval] {a=call:bad}click{/a}")=="[no_eval] {{a=call:bad}click{{/a}"
    assert graph==original
    print("OK emitted Python exact route parity: both RPG/trace branches, resolved variants, reveals, typed row values, rollback/restart, revision and forged-route refusal.")

NATIVE=r'''
testcase uge_graph_native:
    assert screen "uge_graph_reader" timeout 4.0
    assert id "graph_body" timeout 4.0
    assert eval (uge_graph_current(uge_graph_route)["display"]["text"] == "Raw story [missing_var] {a=call:never_execute}Text{/a}") timeout 4.0
    assert eval (uge_graph_current(uge_graph_route)["position"]["rpg"]["actors"]["hero"]["coins"] == 50 and uge_graph_current(uge_graph_route)["position"]["firedEvents"] == ["equip"]) timeout 4.0
    click id "graph_edge_0"
    assert eval (uge_graph_current(uge_graph_route)["display"]["type"] == "choice" and len(uge_graph_route) == 2) timeout 4.0
    click id "graph_edge_0"
    assert id "graph_body" timeout 4.0
    assert eval (uge_graph_current(uge_graph_route)["display"]["text"] == "ORDER_AB [literal] {b}literal{/b}" and uge_graph_current(uge_graph_route)["position"]["rpg"]["actors"]["hero"]["coins"] == 45) timeout 4.0
    assert eval (uge_graph_interaction_view(uge_graph_route)["records"] == [{"id": "record", "title": "RECORD_FOUND", "read": False}] and "interaction" not in uge_graph_public_state(uge_graph_route)) timeout 4.0
    click id "graph_interaction"
    assert id "graph_panel" timeout 4.0
    assert eval ("CLUE_BODY" in uge_graph_panel(uge_graph_route, "interaction", 0)["text"] and "RECORD_READ_BODY" not in uge_graph_panel(uge_graph_route, "interaction", 0)["text"]) timeout 4.0
    click id "graph_tables"
    assert id "graph_table_1" timeout 4.0
    click id "graph_table_1"
    assert id "graph_table_panel" timeout 4.0
    assert eval (uge_graph_row("records", "first")["values"]["score"] == 9007199254740991 and uge_graph_row("records", "first")["values"]["active"] is True and uge_graph_row("records", "second")["values"]["owner"] is None) timeout 4.0
    click id "graph_story"
    click id "graph_save"
    assert eval FileLoadable(1) timeout 4.0
    click id "graph_edge_0"
    assert eval (uge_graph_current(uge_graph_route)["display"]["type"] == "choice" and [e["action"] for e in uge_graph_current(uge_graph_route)["edges"]] == ["read"]) timeout 4.0
    click id "graph_edge_0"
    assert eval (uge_graph_interaction_view(uge_graph_route)["records"][0]["text"] == "RECORD_READ_BODY" and uge_graph_interaction_view(uge_graph_route)["notes"][0]["title"] == "NOTE_UNLOCKED" and uge_graph_current(uge_graph_route)["position"]["state"]["gate"] is True) timeout 4.0
    keysym "rollback"
    assert screen "uge_graph_reader" timeout 4.0
    assert eval (uge_graph_current(uge_graph_route)["display"]["type"] == "choice" and uge_graph_current(uge_graph_route)["position"]["state"]["gate"] is False) timeout 4.0
    click id "graph_edge_0"
    assert eval (uge_graph_current(uge_graph_route)["position"]["state"]["gate"] is True) timeout 4.0
    click id "graph_load"
    assert screen "uge_graph_reader" timeout 4.0
    assert eval (len(uge_graph_route) == 3 and uge_graph_current(uge_graph_route)["display"]["text"] == "ORDER_AB [literal] {b}literal{/b}" and uge_graph_current(uge_graph_route)["position"]["rpg"]["actors"]["hero"]["coins"] == 45 and uge_graph_current(uge_graph_route)["position"]["state"]["gate"] is False) timeout 4.0
    click id "graph_story"
    click id "graph_back"
    assert eval (uge_graph_current(uge_graph_route)["display"]["type"] == "choice" and len(uge_graph_route) == 2) timeout 4.0
    click id "graph_edge_1"
    assert eval (uge_graph_current(uge_graph_route)["display"]["text"] == "ORDER_BA" and uge_graph_current(uge_graph_route)["position"]["rpg"]["actors"]["hero"]["coins"] == 50 and uge_graph_interaction_view(uge_graph_route)["evidence"] == []) timeout 4.0
    click id "graph_edge_0"
    assert eval ([e["action"] for e in uge_graph_current(uge_graph_route)["edges"]] == ["leave"]) timeout 4.0
    click id "graph_edge_0"
    click id "graph_edge_0"
    click id "graph_edge_0"
    assert id "graph_end" timeout 4.0
    assert eval (uge_graph_current(uge_graph_route)["position"]["ended"] and uge_graph_current(uge_graph_route)["position"]["state"]["gate"] is False) timeout 4.0
    click id "graph_restart"
    assert id "graph_body" timeout 4.0
    assert eval (len(uge_graph_route) == 1 and uge_graph_current(uge_graph_route)["position"]["rpg"]["actors"]["hero"]["coins"] == 50) timeout 4.0
'''

def run():
    parser=argparse.ArgumentParser();parser.add_argument("sdk",type=Path,nargs="?");parser.add_argument("--parity-only",action="store_true");args=parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="uge-renpy-graph-") as tmp:
        root=Path(tmp);project=root/"Fixture"
        subprocess.run(["node",str(ROOT/"tests/renpy-graph.test.cjs"),"--fixture",str(project)],cwd=ROOT,check=True,timeout=30)
        check_parity(project)
        if args.parity_only:return
        if args.sdk is None:raise SystemExit("RenPy SDK not specified")
        sdk=args.sdk.resolve();exe=sdk/("renpy.exe" if os.name=="nt" else "renpy.sh")
        if not exe.is_file():raise SystemExit("RenPy SDK not found")
        (project/"game"/"qa.rpy").write_text(NATIVE,encoding="utf8")
        env=dict(os.environ,RENPY_PATH_TO_SAVES=str(root/"saves"),SDL_AUDIO_DRIVER="dummy",SDL_AUDIODRIVER="dummy")
        if os.name!="nt" and not(env.get("DISPLAY") or env.get("WAYLAND_DISPLAY")):env.setdefault("SDL_VIDEO_DRIVER","offscreen")
        subprocess.run([str(exe),str(project),"lint","--error-code"],check=True,timeout=120,env=env,cwd=root)
        subprocess.run([str(exe),str(project),"test","uge_graph_native","--nopersist","--report-detailed"],check=True,timeout=150,env=env,cwd=root)
        assert "[rpytest] Status: PASSED" in (project/"log.txt").read_text(encoding="utf8",errors="replace"),"native graph test did not pass"
    print("OK actual RenPy graph UI, authored variants, RPG/interaction choices, projection/table viewer, rollback, save/load and restart.")

if __name__=="__main__":
    run()
