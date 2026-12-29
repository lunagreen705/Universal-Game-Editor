#!/usr/bin/env python3
"""Offline environment presence check; never runs engine executables."""
import argparse
import json
import os
import platform
import shutil
import subprocess
import sys
from pathlib import Path

CANDIDATES = {
    "node": ("node", "node.exe"),
    "godot": ("godot4", "godot", "godot.exe", "godot4.exe"),
    "renpy": ("renpy", "renpy.sh", "renpy.exe"),
    "unity": ("Unity", "Unity.exe", "unity"),
    "unreal": ("UnrealEditor", "UnrealEditor.exe", "UnrealEditor-Cmd", "UnrealEditor-Cmd.exe"),
}


def executable(path):
    """Presence and execution-bit/Windows path check, not a launch test."""
    try:
        given = Path(path).expanduser()
        resolved = given.resolve(strict=True)
        if not resolved.is_file():
            return None, "不是一般可執行檔案"
        if os.name == "nt":
            # Match Windows execution types; do not run user-provided scripts.
            if resolved.suffix.lower() not in {".exe", ".com", ".bat", ".cmd"}:
                return None, "Windows 路徑須指向可執行檔（exe/com/bat/cmd）"
        elif not os.access(resolved, os.X_OK):
            return None, "檔案沒有目前使用者的執行權限"
        return str(resolved), None
    except (OSError, RuntimeError, ValueError) as error:
        return None, str(error)


def detect(name, explicit):
    if explicit is not None:
        path, error = executable(explicit)
        if error:
            return {
                "status": "invalid_explicit_path",
                "source": "explicit",
                "path": None,
                "requested_path": str(explicit),
                "detail": error,
                "version": None,
                "launched": False,
            }
        source = "explicit"
    else:
        path = None
        source = "PATH"
        for candidate in CANDIDATES[name]:
            found = shutil.which(candidate)
            if found:
                path, error = executable(found)
                if path:
                    break
        if not path:
            return {
                "status": "not_found_on_path",
                "source": source,
                "path": None,
                "detail": "未在 PATH 找到；仍可能安裝於未加入 PATH 的位置。",
                "version": None,
                "launched": False,
            }
    return {
        "status": "executable_found",
        "source": source,
        "path": path,
        "detail": "僅發現檔案；版本、授權、可成功啟動與引擎建置皆未驗證。",
        "version": None,
        "launched": False,
    }


def probe_node_version(node):
    """Optional bounded, no-shell version probe only for Node itself."""
    if node["status"] != "executable_found":
        return
    # Running arbitrary user-provided wrappers would defeat the presence-only
    # contract. Only actual node executable names can receive --version.
    name = Path(node["path"]).name.lower()
    if name not in {"node", "node.exe"}:
        node["detail"] += " Node 版本探查未執行：實體檔名不是 node/node.exe。"
        return
    node['probe_attempted'] = True
    try:
        result = subprocess.run(
            [node["path"], "--version"], shell=False, capture_output=True,
            text=True, timeout=4, check=False,
        )
        node["launched"] = True
        value = result.stdout.strip()
        import re
        match = re.fullmatch(r"v(\d+)\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?", value)
        if result.returncode == 0 and match:
            node["version"] = value
            node["minimum_version_met"] = int(match[1]) >= 18
            node["detail"] = "Node --version 探查通過；尚未執行轉接器或引擎。"
        else:
            node["detail"] = "Node 版本輸出不明確；不能確認 Node 版本。"
    except (OSError, subprocess.TimeoutExpired) as error:
        if isinstance(error, subprocess.TimeoutExpired):
            node['launched'] = True
        node["detail"] = "Node 版本探查無法完成：" + str(error)


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="UGE 離線環境檢查（不下載、不安裝、不啟動遊戲引擎）"
    )
    for name in CANDIDATES:
        parser.add_argument("--" + name, metavar="EXECUTABLE", help="明確指定可執行檔的路徑；不搜尋其他資料夾")
    parser.add_argument(
        "--probe-node-version", action="store_true",
        help="額外執行 Node --version（4 秒上限）；預設僅檢查檔案，不啟動任何外部程式",
    )
    opts = parser.parse_args(argv)
    python_version = platform.python_version()
    report = {
        "platform": platform.system(),
        "python": {
            "status": "running",
            "path": str(Path(sys.executable).resolve()),
            "version": python_version,
            "minimum_version_met": sys.version_info >= (3, 10),
        },
        "tools": {name: detect(name, getattr(opts, name)) for name in CANDIDATES},
        "engineExecutablesLaunched": False,
        "downloadsAttempted": False,
        "engineBuildVerified": False,
    }
    if opts.probe_node_version:
        probe_node_version(report["tools"]["node"])
    # JSON is the user-facing machine-readable doctor output. Explicit bad
    # paths fail the command; merely missing optional tools on PATH is useful
    # information and not a doctor failure.
    print(json.dumps(report, ensure_ascii=True, indent=2))
    invalid = any(tool["status"] == "invalid_explicit_path" for tool in report["tools"].values())
    return 1 if invalid else 0


if __name__ == "__main__":
    raise SystemExit(main())
