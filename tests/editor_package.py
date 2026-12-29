"""Actual deterministic private package test; no release or user content."""
import hashlib,json,subprocess,tempfile,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
    d=Path(d);one=d/'editor.zip';two=d/'again.zip'
    cmd=['python',str(ROOT/'tools/package_editor.py'),'--output']
    first=subprocess.run(cmd+[str(one)],capture_output=True,text=True,check=True);subprocess.run(cmd+[str(two)],capture_output=True,text=True,check=True)
    assert one.read_bytes()==two.read_bytes()
    with zipfile.ZipFile(one) as z:
        assert z.testzip() is None
        m=json.loads(z.read('MANIFEST.json'));assert not m['contains_user_projects']
        assert 'index.html' in z.namelist() and not any('.github/' in x or x.startswith('tests/') for x in z.namelist())
        for f in m['files']:assert hashlib.sha256(z.read(f['path'])).hexdigest()==f['sha256']
    before=one.read_bytes();assert subprocess.run(cmd+[str(one)],capture_output=True).returncode!=0 and one.read_bytes()==before
    print('OK deterministic private editor distribution package, manifest SHA256 and no overwrite/user project.')
