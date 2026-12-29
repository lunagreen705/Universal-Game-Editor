"""Optional Unity batch native verification. Requires an existing licensed Editor.
This test never downloads Unity, obtains a license, logs in or changes user credentials.
Set UNITY_EDITOR to the actual executable path.
"""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]

# This fixture verifier is written into a temporary generated project's Editor
# directory only; it is not part of the player's exported production scripts.
FEATURE_TEST = r''' 
using System;
using System.Linq;
using UnityEditor;
using UnityEngine;
namespace UGE {
    public static class UGEFeatureVerifier {
        static void Check(bool value,string message){if(!value)throw new Exception(message);}
        public static void Run(){
            try {
                var raw=Resources.Load<TextAsset>("UGEStory");
                Check(raw!=null,"Story unavailable");
                var runtime=new NarrativeRuntime(raw.text);
                Check(runtime.CurrentInteraction()!=null,"Missing interaction projection");
                Check(!runtime.InteractionSummary().Contains("FOUND_TITLE"),"Entry disclosed unretrieved record");
                var row=runtime.GetRow("facts","first");
                Check(row!=null && row.cells.Single(c=>c.column=="number").intValue==9007199254740991L,"Large safe int");
                Check(row.cells.Single(c=>c.column=="flag").boolValue,"Boolean");
                Check(row.cells.Single(c=>c.column=="line").stringValue=="漢字","Unicode text");
                Check(row.cells.Single(c=>c.column=="asset").isNull,"Explicit null");
                var second=runtime.GetRow("facts","second");
                Check(second!=null&&!second.cells.Any(c=>c.column=="asset")&&second.cells.Single(c=>c.column=="owner").isNull,"Absent vs null");
                row.cells[0].intValue=4;
                Check(runtime.GetRow("facts","first").cells.Single(c=>c.column=="number").intValue==9007199254740991L,"Read-only copy");
                Check(runtime.GetRow("facts","missing")==null && runtime.GetTable("missing")==null,"Missing row/table");
                Check(runtime.Advance(""),"Enter first selection");
                Check(runtime.Advance("inspect"),"Enter interaction branch");
                var unread=runtime.Current();
                Check(unread.display.text=="ORDER_AB_TEXT","Resolved author dialogue");
                Check(unread.rpgJson.Contains("\"coins\":45")||unread.rpgJson.Contains("\"coins\": 45"),"RPG transaction state");
                Check(runtime.InteractionSummary().Contains("FOUND_TITLE")&&!runtime.InteractionSummary().Contains("FOUND_BODY"),"Unread record leaked");
                Check(runtime.InteractionSummary().Contains("EVIDENCE_BODY")&&!runtime.InteractionSummary().Contains("HIDDEN_BODY"),"Evidence gating");
                Check(runtime.Advance("")&&runtime.Advance("read"),"Read authored record");
                Check(runtime.InteractionSummary().Contains("FOUND_BODY")&&runtime.InteractionSummary().Contains("NOTE_BODY")&&runtime.InteractionSummary().Contains("JOURNAL_BODY"),"Read/unlocked view");
                string save=runtime.SaveText();var final=runtime.Current();
                Check(runtime.Back()&&!runtime.InteractionSummary().Contains("FOUND_BODY"),"Rollback hides read body");
                Check(runtime.LoadText(save)&&runtime.Current().snapshotJson==final.snapshotJson,"Exact save replay");
                Check(!runtime.LoadText(save.Replace(runtime.Revision,"badrevision")),"Incompatible save accepted");
                runtime.Restart();Check(runtime.Advance("")&&runtime.Advance("leave"),"Alternate branch");
                Check(runtime.Current().display.text=="ORDER_BA_TEXT"&&!runtime.InteractionSummary().Contains("FOUND_TITLE"),"Alternate trace projection");
                Debug.Log("UGE_UNITY_FEATURE_OK");
                EditorApplication.Exit(0);
            }catch(Exception e){Debug.LogException(e);EditorApplication.Exit(1);}
        }
    }
}
'''


def run():
    engine = os.environ.get("UNITY_EDITOR") or shutil.which("Unity") or shutil.which("unity-editor") or shutil.which("unity")
    if not engine or not Path(engine).is_file():
        raise RuntimeError("Unity Editor not installed; native compile/engine verification NOT completed")
    with tempfile.TemporaryDirectory(prefix="uge-unity-native-") as tmp:
        folder = Path(tmp)
        generator = r"""
const fs=require('node:fs'),path=require('node:path'),U=require('./src/unity-adapter.js'),T=require('./tests/unity-adapter.test.cjs');
const dir=process.argv[1],p=process.argv[2]==="features"?T.featureFixture():T.fixture();
for(const [name,s] of Object.entries(U.compile(p))){const f=path.join(dir,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,s);}
"""
        for mode in ("legacy", "features"):
            project = folder / mode
            project.mkdir()
            subprocess.run(["node", "-e", generator, str(project), mode], cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
            if mode == "features":
                (project / "Assets/Editor/UGEFeatureVerifier.cs").write_text(FEATURE_TEST, encoding="utf-8")
            logfile = folder / (mode + ".log")
            method = "UGE.UGEFeatureVerifier.Run" if mode == "features" else "UGE.UGEEditorTools.Verify"
            marker = "UGE_UNITY_FEATURE_OK" if mode == "features" else "UGE_UNITY_RUNTIME_OK"
            # Unity may use the existing editor installation/license. This harness
            # never invokes activation or login and does not substitute a mock editor.
            proc = subprocess.run([engine, "-batchmode", "-nographics", "-quit", "-projectPath", str(project),
                                   "-executeMethod", method, "-logFile", str(logfile)],
                                  cwd=project, timeout=300, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
            log = logfile.read_text(errors="replace") if logfile.exists() else proc.stdout
            assert proc.returncode == 0, log[-10000:]
            assert marker in log, log[-10000:]
            assert "error CS" not in log, log[-10000:]
        print("OK Unity native legacy and feature compile/runtime verification")


if __name__ == "__main__":
    run()
