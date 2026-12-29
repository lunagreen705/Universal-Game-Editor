"""Cross-language ZIP acceptance using Python's standard ZIP implementation."""
import tempfile,subprocess,zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
    out=Path(d)/'test.zip'
    subprocess.run(['node',str(root/'tests/package.test.cjs'),'--fixture',str(out)],check=True)
    with zipfile.ZipFile(out) as z:
        assert z.testzip() is None and z.read('src/資料.txt').decode()=='中文'
        assert z.read('data/blob.bin')==bytes([0,1,2,255])
print('OK generated ZIP independently extracted and CRC checked.')
