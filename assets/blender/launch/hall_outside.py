"""The integration hall and the control room as seen from the pad: hall-outside.glb. The rooms inside are other files; walls here stand just outside them.
Run through `node assets/blender/build.mjs launch/hall_outside.py`. Site metres. Light in the vertex colours (_site.py)."""
from __future__ import annotations

import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _site import ROOT, K, T, Geo, coded, export, hand_over, np, shade, soup, unit  # noqa: E402

lamps = []


def clad(g, axis, at, span, ys, out, mat="pad_white"):
    """Trapezoid sheeting on a wall piece in the plane of `axis`; `out` = +1 or -1, the side that looks outdoors."""
    a, b = span
    n = max(1, int(round((b - a) / 0.33)))
    u, d = [], []
    for i in range(n):
        s = a + (b - a) * i / n
        p = (b - a) / n
        u += [s, s + p * 0.52, s + p * 0.62, s + p * 0.9]
        d += [0, 0, 0.042, 0.042]
    u.append(b)
    d.append(0)
    G = []
    for q, e in zip(u, d):
        w = at + out * (0.1 + e)
        G.append([(q, y, w) if axis == "x" else (w, y, q) for y in ys])
    g.sheet(np.array(G), mat=mat, flip=(axis == "x") == (out < 0), normals=None)
    c, L, t = (a + b) / 2, b - a, 0.18
    yc, hh = (ys[0] + ys[1]) / 2, ys[1] - ys[0]
    g.box((c, yc, at) if axis == "x" else (at, yc, c), (L, hh, t) if axis == "x" else (t, hh, L), mat="steel_paint_grey")


def wall(g, axis, at, span, ys, out, hole=None):
    if not hole:
        return clad(g, axis, at, span, ys, out)
    a, b, y0, y1 = hole
    clad(g, axis, at, (span[0], a), ys, out)
    clad(g, axis, at, (b, span[1]), ys, out)
    if y0 > ys[0]:
        clad(g, axis, at, (a, b), (ys[0], y0), out)
    clad(g, axis, at, (a, b), (y1, ys[1]), out)


def pack(g, p, d, cd=60, size=0.13):
    """Wall light: hood, lens and its light."""
    d = np.asarray(d, float)
    p = np.asarray(p, float)
    g.box(p + (0, 0.1, 0) + d * 0.12, (0.36, 0.14, 0.36), 0.02, "steel_dark")
    g.box(p + d * 0.14, (0.26, 0.05, 0.26), mat="flood_lens")
    lamps.append(dict(at=tuple(p + d * 0.2 - (0, 0.1, 0)), dir=tuple(unit(d * 0.5 + (0, -1, 0))), cd=cd, cone=84, core=35, kind="work", size=size))


g = Geo("hall-outside", None)
wall(g, "z", 12.3, (-8.5, 8.5), (0, 10.4), 1, (-2.5, 2.5, 0, 6))
wall(g, "x", 8.4, (-12.4, 12.4), (0, 10.4), 1)
wall(g, "z", -12.4, (-8.8, 8.5), (0, 10.4), -1)
wall(g, "x", -8.7, (-12.4, 1.7), (0, 10.4), -1)
wall(g, "x", -8.7, (1.7, 12.4), (5.95, 10.4), -1)
wall(g, "z", 11.35, (-15.4, -8.8), (0, 5.95), 1, (-14.2, -9.0, 3.55, 5.1))
wall(g, "x", -15.4, (1.7, 11.45), (0, 5.95), -1)
wall(g, "z", 1.7, (-15.4, -8.8), (0, 5.95), -1)
# roofs, flashings, gutters, plinth
for (x, y, z), (w, d) in (((0, 10.55, -0.15), (25.3, 17.8)), ((6.5, 6.08, -12.1), (10.3, 7.1))):
    g.box((x, y, z), (w, 0.22, d), 0.03, "steel_paint_grey")
    for s in (-1, 1):
        g.box((x, y + 0.12, z + s * d / 2), (w + 0.16, 0.34, 0.14), 0.02, "pad_navy")
        g.box((x + s * w / 2, y + 0.12, z), (0.14, 0.34, d + 0.16), 0.02, "pad_navy")
for x, z, y in ((12.55, 8.2, 10.3), (12.55, -8.3, 10.3), (-12.65, 8.2, 10.3), (11.62, -15.1, 5.9), (4.0, 8.66, 10.3)):
    g.cyl((x, 0.1, z), (x, y, z), 0.07, 10, mat="pad_galv")
for a, b in (((12.4, -8.6), (12.4, -2.7)), ((12.4, 2.7), (12.4, 8.6)), ((-12.5, 8.5), (12.4, 8.5)), ((11.45, -15.5), (11.45, -8.8))):
    g.box(((a[0] + b[0]) / 2, 0.15, (a[1] + b[1]) / 2), (abs(b[0] - a[0]) + 0.2, 0.55, abs(b[1] - a[1]) + 0.2), 0.03, "pad_concrete")
# the big door's frame, track housing, and the guards beside it
for z in (-2.62, 2.62):
    g.box((12.5, 3.05, z), (0.3, 6.1, 0.26), 0.02, "pad_navy")
    g.cyl((13.4, 0, z * 1.12), (13.4, 1.15, z * 1.12), 0.12, 14, 0.03, "pad_yellow")
g.box((12.62, 6.35, 0), (0.62, 0.75, 5.9), 0.04, "pad_navy")
# window frame of the control room, with a drip and a hood
g.box((11.52, 5.16, -11.6), (0.24, 0.1, 5.5), 0.01, "pad_navy")
g.box((11.52, 3.49, -11.6), (0.24, 0.1, 5.5), 0.01, "pad_navy")
g.box((11.75, 5.3, -11.6), (0.7, 0.05, 5.7), 0.01, "pad_galv")
# a side door with steps, air handling, ducts, roof fans, the radio mast
g.box((12.44, 1.35, 5.6), (0.08, 2.2, 1.05), 0.01, "steel_paint_navy")
g.box((13.0, 0.12, 5.6), (1.1, 0.24, 1.6), 0.03, "pad_concrete")
for i, (x, z) in enumerate(((3.6, -16.6), (6.4, -16.6), (9.0, -16.8))):
    g.box((x, 0.75, z), (1.9, 1.3, 1.1), 0.04, "steel_paint_grey")
    g.cyl((x, 1.4, z), (x, 1.46, z), 0.42, 20, mat="steel_dark")
    g.box((x, 0.05, z), (2.2, 0.12, 1.4), mat="pad_concrete")
g.box((6.4, 2.4, -15.9), (0.6, 3.4, 0.5), 0.03, "pad_galv")
for x in (-8, -3, 2, 7):
    with g.at(T(x, 10.66, 1.5)):
        g.lathe([(0.55, 0), (0.55, 0.35), (0.42, 0.5), (0.7, 0.62), (0.7, 0.95), (0.3, 1.2), (0, 1.22)], 20, mat="pad_galv")
g.box((-6, 11.2, -5), (3.4, 1.1, 1.9), 0.04, "steel_paint_grey")
g.lattice(8.6, -13.2, 6.1, 17.5, 0.9, 0.42, 1.1, 0.06, 0.03, "pad_galv")
g.cyl((8.6, 17.5, -13.2), (8.6, 20.2, -13.2), 0.03, 8, mat="pad_white")
g.box((8.6, 17.7, -12.9), (0.2, 0.24, 0.2), 0.02, "beacon_red")
for y, d in ((12.6, (0.95, 0.25, 0.2)), (14.6, (0.98, 0.1, -0.1))):
    with g.at(K.frame(np.array([8.6, y, -13.2]) + unit(d) * 0.55, d), K.R("x", 90)):
        t = np.linspace(0, 1, 9)
        g.lathe([(0.75 * q + 1e-6, 0.22 * q * q) for q in t], 28, mat="pad_white")
        g.lathe([(0.75 * q + 1e-6, 0.22 * q * q + 0.012) for q in t[::-1]], 28, mat="pad_white")
        g.rod((0, 0.01, 0), (0, 0.42, 0), 0.025, 6, "steel_dark")
# concrete in front
G = np.array([[(x, 0.02, z) for z in np.linspace(-9.5, 9.5, 16)] for x in np.linspace(12.3, 27, 13)])
k = len(g.parts)
g.sheet(G, mat="pad_apron", flip=True)
g.parts[k] = (*g.parts[k][:5], np.stack([G[..., 0], G[..., 2]], -1).reshape(-1, 2), *g.parts[k][6:])
pack(g, (12.45, 7.2, 0), (1, 0, 0), 150, 0.2)
pack(g, (12.45, 2.8, 5.6), (1, 0, 0), 30)
pack(g, (11.5, 2.9, -13.6), (1, 0, 0), 30)
pack(g, (-4, 6.5, 8.55), (0, 0, 1), 70)
tree = soup([g])
e = export(g, lambda P, N, m, node: np.ones((len(P), 3)) if m in ("flood_lens", "beacon_red") else coded(shade(P, N, tree, lamps, sky=18, reach=30)), "hall_outside.py")
with open(os.path.join(ROOT, "web/src/game/places/pad/hall.json"), "w", newline="\n") as f:
    json.dump({"_note": "Written by assets/blender/launch/hall_outside.py. Do not edit.", "lamps": [{**l, "at": [round(float(q), 3) for q in l["at"]], "dir": [round(float(q), 3) for q in l["dir"]]} for l in lamps]}, f, separators=(",", ":"))
    f.write("\n")
hand_over([e])
