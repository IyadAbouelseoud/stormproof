#!/bin/sh
# Builds satellite models into a work folder (qa/play/shots/sat-work), so that nobody else's game sees half of a change.
#   sh qa/play/sat-build.sh camera_sharp.py frame_6u.py    then: sh qa/play/sat-build.sh --ship   copies models and sat.json into the game
cd "$(dirname "$0")/../.." || exit 1
W=qa/play/shots/sat-work; mkdir -p $W/manifests
if [ "$1" = --ship ]; then
  rm -f web/public/models/sat/*.glb; cp $W/sat/*.glb web/public/models/sat/ && cp $W/manifests/sat.json web/public/models/manifests/sat.json
  python - <<'P'
import json
a, b = 'web/public/models/manifests/models.json', 'qa/play/shots/sat-work/manifests/models.json'
A, B = json.load(open(a, encoding='utf8')), json.load(open(b, encoding='utf8'))
A['models'] = sorted([m for m in A['models'] if not m['file'].startswith('sat/')] + [m for m in B['models'] if m['file'].startswith('sat/')], key=lambda m: m['id'])
open(a, 'w', encoding='utf8', newline='\n').write(json.dumps(A, indent=2, sort_keys=True, ensure_ascii=False) + '\n')
P
  exit; fi
for s in "$@"; do set -- "$@" "satellite/$s"; shift; done
SAT_JSON="$PWD/$W/manifests/sat.json" BLENDER_BIN=${BLENDER_BIN:-D:/blender.exe} sh qa/play/turn.sh blender node assets/blender/build.mjs "$@" --out $W 2>&1 | grep -v "^$\|^Blender runner"
