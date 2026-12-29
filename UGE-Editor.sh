#!/bin/sh
set -eu
cd "$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$PWD/index.html"
elif command -v open >/dev/null 2>&1; then
  open "$PWD/index.html"
else
  printf 'Open this file in your browser: %s/index.html\n' "$PWD"
  exit 1
fi
