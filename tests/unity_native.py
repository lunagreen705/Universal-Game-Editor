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


def run():
    engine = os.environ.get("UNITY_EDITOR") or shutil.which("Unity") or shutil.which("unity-editor") or shutil.which("unity")
    if not engine or not Path(engine).is_file():
        raise RuntimeError("Unity Editor not installed; native compile/engine verification NOT completed")
    with tempfile.TemporaryDirectory(prefix="uge-unity-native-") as tmp:
        folder = Path(tmp)
        project = folder / "project"
        project.mkdir()
        generator = r"""
const fs=require('node:fs'),path=require('node:path'),U=require('./src/unity-adapter.js'),T=require('./tests/unity-adapter.test.cjs');
const dir=process.argv[1],p=T.fixture();
for(const [name,s] of Object.entries(U.compile(p))){const f=path.join(dir,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,s);}
"""
        subprocess.run(["node", "-e", generator, str(project)], cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
        logfile = folder / "unity.log"
        # Unity may use the existing editor installation/license. This harness
        # never invokes activation or login and does not substitute a mock editor.
        proc = subprocess.run([engine, "-batchmode", "-nographics", "-quit", "-projectPath", str(project),
                               "-executeMethod", "UGE.UGEEditorTools.Verify", "-logFile", str(logfile)],
                              cwd=project, timeout=300, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        log = logfile.read_text(errors="replace") if logfile.exists() else proc.stdout
        assert proc.returncode == 0, log[-10000:]
        assert "UGE_UNITY_RUNTIME_OK" in log, log[-10000:]
        assert "error CS" not in log, log[-10000:]
        print("OK Unity native compile and runtime smoke verification")


if __name__ == "__main__":
    run()
