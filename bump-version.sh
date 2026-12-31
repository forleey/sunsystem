#!/bin/sh
# Bust the module cache before a deploy: ./bump-version.sh 8
set -eu
N=${1:?usage: ./bump-version.sh <new-version-number>}
case "$N" in *[!0-9]*) echo 'The version must be a number.' >&2; exit 1;; esac
cd "$(dirname "$0")"
python3 - "$N" <<'PY'
from pathlib import Path
import sys
import re

version = '?v=' + sys.argv[1]
for path in [Path('index.html'), Path('preview.html'), *Path('js').rglob('*.js')]:
    before = path.read_text()
    after = re.sub(r'\?v=[0-9]+', version, before)
    if before != after:
        path.write_text(after)
        print(path, version)
PY
