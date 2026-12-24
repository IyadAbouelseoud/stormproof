"""What stands along the way from the hall to the pad and tells the eye how far it is: the fence and its open gate, a guard's
booth, the power line, marker posts, the covered cable trench, barriers. roadside.glb, and wires and lamps in roadside.json.
Run through `node assets/blender/build.mjs launch/roadside.py`. Site metres. Heights from ground.py."""
from __future__ import annotations

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _site import ROOT, K, Geo, T, coded, export, hand_over, np, shade, soup, unit  # noqa: E402
import ground  # noqa: E402

GATE = 118.0
rng = np.random.default_rng(3)
g, wires, lamps = Geo("roadside", None), [], []


def h(x, z):
    return float(ground.fields(np.array([float(x)]), np.array([float(z)]))["h"][0])


# fence: posts every three metres, straining posts with braces, wires and three strands on the arms
for s in (-1, 1):
    zs = np.arange(9.2, 172, 3.0)
    tops = []
    for i, z in enumerate(zs):
        y, strain = h(GATE, s * z), i % 9 == 0
        p = np.array([GATE, y, s * z])
        g.rod(p - (0, 0.2, 0), p + (0, 2.45, 0), 0.05 if strain else 0.032, 6, "pad_galv")
        g.bar(p + (0, 2.42, 0), p + (-0.32, 2.78, 0), 0.03, mat="pad_galv")
        if strain and i:
            for e in (-1, 1):
                g.bar(p + (0, 1.9, 0), p + (0, 0.05, e * 1.7), 0.035, mat="pad_galv")
        tops.append(p)
    for q in np.linspace(0.12, 2.36, 9):
        wires.append([p + (0, q, 0) for p in tops])
    for k in (0.35, 0.68, 1.0):
        wires.append([p + (-0.32 * k, 2.42 + 0.36 * k, 0) for p in tops])
    # the mesh itself, thinned to what still reads: slanting lines both ways
    for a, b in zip(tops, tops[1:]):
        for t in np.linspace(0, 1, 7)[:-1]:
            for u in (-1, 1):
                p0, p1 = a + (b - a) * t, a + (b - a) * np.clip(t + 0.72 * u, 0, 1)
                rise = 2.36 * min(1.0, abs((1 if u > 0 else 0) - t) / 0.72)
                wires.append([p0 + (0, 0.08, 0), p1 + (0, 0.08 + rise * 0.96, 0)])
    # gate leaf, standing open along the road
    z = s * 8.5
    g.cyl((GATE, -0.2, z), (GATE, 2.9, z), 0.1, 14, 0.02, "pad_galv")
    for y in (0.22, 1.25, 2.3):
        g.rod((GATE + 0.1, y, z), (GATE + 7.6, y, z), 0.035, 6, "pad_galv")
    for x in np.linspace(0.1, 7.6, 6):
        g.rod((GATE + x, 0.22, z), (GATE + x, 2.3, z), 0.03, 6, "pad_galv")
        if x < 7:
            wires.append([np.array([GATE + x, 0.25, z]), np.array([GATE + x + 1.5, 2.28, z])])
            wires.append([np.array([GATE + x + 1.5, 0.25, z]), np.array([GATE + x, 2.28, z])])
    for x in (106, 110):
        g.cyl((x, 0, z), (x, 1.1, z), 0.11, 14, 0.03, "pad_yellow")

# booth beside the gate, a light left on inside and one under the eave
bx, bz = 124.0, -12.6
by = h(bx, bz)
g.box((bx, by + 0.1, bz), (3.2, 0.35, 3.0), 0.03, "pad_concrete")
for y, t in ((0.72, 0.95), (2.45, 0.25)):
    g.box((bx, by + y + 0.05, bz), (2.3, t, 2.1), 0.02, "pad_white")
for x in (-1.1, 1.1):
    for z in (-1.0, 1.0):
        g.bar((bx + x, by + 1.1, bz + z), (bx + x, by + 2.5, bz + z), 0.09, mat="pad_navy")
g.box((bx, by + 2.72, bz), (2.9, 0.14, 2.7), 0.03, "pad_navy")
g.box((bx, by + 2.3, bz), (0.6, 0.04, 0.25), mat="flood_lens")
g.box((bx + 0.3, by + 1.24, bz), (1.0, 0.05, 1.7), mat="steel_dark")
lamps.append(dict(at=(bx, by + 2.2, bz), dir=(0, -1, 0), cd=12, cone=88, core=60, kind="work", size=0.1))
g.box((bx - 1.0, by + 2.6, bz + 1.42), (0.3, 0.1, 0.2), mat="steel_dark")
g.box((bx - 1.0, by + 2.54, bz + 1.45), (0.2, 0.03, 0.14), mat="flood_lens")
lamps.append(dict(at=(bx - 1.0, by + 2.48, bz + 1.5), dir=tuple(unit((-0.1, -1, 0.5))), cd=13, cone=84, core=40, kind="work", size=0.1))

# power line on concrete poles, north of the road
last = None
for i, x in enumerate(np.arange(40, 446, 40.0)):
    z = -37.0 + 0.6 * rng.uniform(-1, 1)
    y = h(x, z)
    lean = rng.uniform(-0.12, 0.12, 2)
    top = np.array([x + lean[0], y + 9.6, z + lean[1]])
    g.cyl((x, y - 0.4, z), top, 0.17, 12, mat="pad_concrete")
    g.box(top - (0, 0.55, 0), (0.12, 0.14, 2.5), 0.01, "pad_galv")
    g.bar(top - (0, 1.35, 0), top + (0, -0.6, 0.9), 0.04, mat="pad_galv")
    g.bar(top - (0, 1.35, 0), top + (0, -0.6, -0.9), 0.04, mat="pad_galv")
    pins = [top + (0, -0.28, -1.1), top + (0, 0.16, 0), top + (0, -0.28, 1.1), top - (0, 2.6, 0.2)]
    for p in pins[:3]:
        g.cyl(p - (0, 0.2, 0), p, 0.05, 8, mat="pad_white")
        g.cyl(p - (0, 0.12, 0), p - (0, 0.06, 0), 0.085, 8, mat="pad_white")
    if i in (2, 9):
        g.cyl(top + (0.42, -2.5, 0), top + (0.42, -1.4, 0), 0.3, 18, 0.03, "pad_galv")
    if last is not None:
        for a, b in zip(last, pins):
            wires.append(K.catenary(a, b, 0.75, 14))
    last = pins

# marker posts with a dark band, trench covers, barriers before the pad
for x in np.arange(40, 436, 24.0):
    if abs(x - GATE) < 14:
        continue
    for z in (-8.4, 8.4):
        y = h(x, z)
        t = rng.uniform(-0.05, 0.05, 2)
        g.bar((x, y - 0.1, z), (x + t[0], y + 1.02, z + t[1]), 0.1, 0.035, "pad_yellow", up=(1, 0, 0), caps=True)
        g.bar((x + t[0] * 0.8, y + 0.80, z + t[1] * 0.8), (x + t[0] * 0.93, y + 0.93, z + t[1] * 0.93), 0.106, 0.04, "pad_white", up=(1, 0, 0))
for x in np.arange(30, 436, 3.05):
    if GATE - 3 < x < GATE + 3:
        continue
    y = max(h(x, 10.9), h(x, 11.5)) + 0.05
    g.box((x, y, 11.2 + rng.uniform(-0.02, 0.02)), (2.98, 0.2, 0.95), 0.015, "pad_concrete")
for x, z, a in ((417, -9.6, 0), (420.6, -9.7, 2), (424.1, -9.5, -1), (417.5, 9.4, 1), (421, 9.5, 0)):
    y = h(x, z)
    with g.at(T(x, y, z), K.R("y", a)):
        g.box((0, 0.17, 0), (3.4, 0.34, 0.56), 0.05, "pad_concrete")
        g.box((0, 0.55, 0), (3.4, 0.55, 0.2), 0.04, "pad_concrete")

tree = soup([g])
e = export(g, lambda P, N, m, node: np.ones((len(P), 3)) if m == "flood_lens" else coded(shade(P, N, tree, lamps, sky=14, reach=12)), "roadside.py")
with open(os.path.join(ROOT, "web/src/game/places/pad/roadside.json"), "w", newline="\n") as f:
    r2 = lambda v: [round(float(q), 2) for q in v]  # noqa: E731
    json.dump({"_note": "Written by assets/blender/launch/roadside.py. Do not edit.", "lamps": [{**l, "at": r2(l["at"]), "dir": [round(float(q), 3) for q in l["dir"]]} for l in lamps], "wires": [[r2(p) for p in w] for w in wires]}, f, separators=(",", ":"))
    f.write("\n")
hand_over([e])
