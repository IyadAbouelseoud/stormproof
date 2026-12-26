"""The grade as a table. `make`: a chart of every colour (33 steps a side) above a strip of real frames, to be graded in an image editor.
`read`: the graded chart back into grade.cube.      uv run --no-project --with numpy --with pillow python trailer/lut.py make|read"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
H = Path(__file__).resolve().parent; D = H / "out/grade"; N, Z = 33, 6     # 33 squares of 33 x 33 colours, each colour 6 pixels wide, in 11 x 3
def spot(r, g, b): return ((b % 11) * N + r) * Z, ((b // 11) * N + g) * Z
if sys.argv[1] == "make":
    im = np.zeros((3 * N * Z + 1200, 11 * N * Z, 3), "u1"); v = np.round(np.arange(N) / (N - 1) * 255).astype("u1")
    for b in range(N):
        for g in range(N):
            for r in range(N): x, y = spot(r, g, b); im[y:y + Z, x:x + Z] = v[r], v[g], v[b]
    im = Image.fromarray(im); w = im.width // 4
    for i, f in enumerate(sys.argv[2:10]): p = Image.open(f).convert("RGB").resize((w, w * 9 // 16), Image.LANCZOS); im.paste(p, ((i % 4) * w, 3 * N * Z + (i // 4) * (w * 9 // 16)))
    im.save(D / "chart.png"); print(im.size)
else:
    a = np.asarray(Image.open(sys.argv[2]).convert("RGB")).astype("f8") / 255; t = np.zeros((N, N, N, 3))
    for b in range(N):
        for g in range(N):
            for r in range(N): x, y = spot(r, g, b); t[b, g, r] = a[y + 2:y + Z - 2, x + 2:x + Z - 2].mean((0, 1))
    for _ in range(2):                                 # eight-bit steps are smoothed out of the table
        for ax in range(3): q = np.moveaxis(t, ax, 0); q[1:-1] = q[1:-1] * .5 + (q[:-2] + q[2:]) * .25
    (H / "grade.cube").write_text('TITLE "Stormproof trailer"\nLUT_3D_SIZE 33\n' + "\n".join(" ".join(f"{x:.6f}" for x in c) for c in t.reshape(-1, 3)) + "\n"); print("black", t[0, 0, 0], "grey", t[16, 16, 16], "white", t[-1, -1, -1])
