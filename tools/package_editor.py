"""Create a private, reproducible offline editor package; never include user projects."""
from __future__ import annotations
import argparse, hashlib, io, json, re, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE_EXTENSIONS = {".js", ".cjs", ".py", ".md", ".html", ".cmd", ".sh"}

def package(root: Path = ROOT) -> tuple[bytes, dict]:
    root=root.resolve()
    names={"index.html","README.md","HANDOFF.md","UGE-Editor.cmd","UGE-Editor.sh"}
    for directory in ("src","docs","tools"):
        folder=root/directory
        for f in folder.iterdir():
            if f.is_file() and f.suffix in SOURCE_EXTENSIONS and not f.name.startswith("."):
                names.add(f.relative_to(root).as_posix())
    files={}
    for name in sorted(names):
        f=root/name
        if f.is_symlink() or not f.is_file() or not f.resolve().is_relative_to(root):
            raise ValueError(f"不安全或缺少編輯器檔案：{name}")
        if f.stat().st_size>8*1024*1024:
            raise ValueError(f"編輯器檔案過大：{name}")
        files[name]=f.read_bytes()
    version=re.search(r"Universal Game Editor\s*<small>([0-9]+\.[0-9]+\.[0-9]+)</small>",files["index.html"].decode("utf-8"))
    if not version:raise ValueError("無法確定工作台版本")
    manifest={"format":"uge-private-editor-package","version":version.group(1),"contains_user_projects":False,"files":[{"path":k,"bytes":len(v),"sha256":hashlib.sha256(v).hexdigest()} for k,v in files.items()]}
    files["MANIFEST.json"]=json.dumps(manifest,ensure_ascii=False,indent=2).encode("utf8")
    out=io.BytesIO()
    with zipfile.ZipFile(out,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for name,data in sorted(files.items()):
            info=zipfile.ZipInfo(name,date_time=(2026,1,1,0,0,0))
            info.external_attr=(0o100755 if name.endswith(".sh") else 0o100644)<<16
            info.compress_type=zipfile.ZIP_DEFLATED
            z.writestr(info,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    raw=out.getvalue()
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        if z.testzip() is not None or set(z.namelist())!=set(files):raise ValueError("ZIP 核對失敗")
        for k,v in files.items():
            if z.read(k)!=v:raise ValueError(f"ZIP 檔案核對失敗：{k}")
    return raw,manifest

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--output",required=True,type=Path);args=parser.parse_args()
    dst=args.output.expanduser()
    if not dst.parent.is_dir() or dst.is_symlink() or dst.exists() or dst.suffix.lower()!=".zip" or dst.resolve().is_relative_to(ROOT):
        parser.error("輸出須為倉庫外、既存資料夾下的全新 ZIP，不覆寫。")
    raw,manifest=package()
    with dst.open("xb") as stream:stream.write(raw)
    print(json.dumps({"version":manifest["version"],"files":len(manifest["files"]),"sha256":hashlib.sha256(raw).hexdigest(),"bytes":len(raw),"private":True,"contains_user_projects":False},ensure_ascii=False))
if __name__=="__main__":main()
