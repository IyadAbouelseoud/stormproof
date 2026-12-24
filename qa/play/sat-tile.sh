#!/bin/sh
# Puts captures of qa/play/shots/sat side by side: sh qa/play/sat-tile.sh out columns width name name ...
cd "$(dirname "$0")/shots/sat" && python - "$@" <<'P'
import sys
from pathlib import Path
from PIL import Image
d = Path(".")
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
I = [Image.open(d / f"{n}.jpg") for n in sys.argv[4:] if (d / f"{n}.jpg").exists()]
h = int(w * I[0].height / I[0].width)
o = Image.new("RGB", (w * cols, h * -(-len(I) // cols)))
for i, x in enumerate(I):
    o.paste(x.resize((w, h), Image.LANCZOS), (i % cols * w, i // cols * h))
o.save(d / f"_{out}.jpg", quality=90)
print(o.size, len(I))
P
