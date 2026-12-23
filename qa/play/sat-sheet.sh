#!/bin/sh
# A review picture of built parts, one row each: sh qa/play/sat-sheet.sh out "views" a.glb b.glb ...   (from the work folder)
cd "$(dirname "$0")/../.." || exit 1
out=$1; views=$2; shift 2; S=qa/play/shots/sheets; mkdir -p $S; rows=
for g in "$@"; do
  sh qa/play/turn.sh blender D:/blender.exe -b --factory-startup -P assets/blender/sheet.py -- qa/play/shots/sat-work/sat/$g.glb --views "$views" --out $S/_$g.png --size ${SIZE:-600} --samples 16 $EXTRA 2>&1 | grep -E "SHEET size|unknown|Error"
  rows="$rows $S/_$g.png"
done
python - $S/$out.png $rows <<'P'
import sys
from PIL import Image
I = [Image.open(p).convert('RGB') for p in sys.argv[2:]]
W = max(i.width for i in I); o = Image.new('RGB', (W, sum(i.height for i in I))); y = 0
for i in I: o.paste(i, (0, y)); y += i.height
o.save(sys.argv[1]); print(o.size)
P
