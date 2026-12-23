"""The launch pad, once for each rocket: pad-light.glb and pad-heavy.glb. Run through `node assets/blender/build.mjs launch/pad.py`.

Built from numbers with assets/incoming/gemini/ref-pad-01-hero.jpeg as the picture to look at, never as a surface.
Positions are metres from the middle of the mount (x east, y up from the ground, z south); the file is in site metres.
Nodes: arm_1.. (turn about y), strongback (leans about z), everything else still. Light is in the vertex colours (_site.py).
Lamps, wires and glare points go to web/src/game/places/pad/built.json."""
from __future__ import annotations

import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _site import APRON, K, PAD, ROOT, Geo, R, T, coded, export, frame, h_section, hand_over, np, rect, round_rect, shade, soup, unit  # noqa: E402

KINDS = {
    "light": dict(file="pad-light", r=0.6, h=18.0, hole=1.15, table=6.0, tower=(-1.0, -9.6, 5.0, 24.0, 4.0), arms=(13.4,), arm_r=0.62, back=14.6,
                  masts=[(110, 27), (215, 27), (290, 30), (35, 29)], mast=(30.0, 44.0, 2.6), pole=11.0,
                  floods=[(-31, -12), (-15, -31), (22, -28), (-15, 33), (20, 32), (34, 9)], cd=950, tank=(30, 21, 3.6)),
    "heavy": dict(file="pad-heavy", r=1.83, h=70.0, hole=2.75, table=7.4, tower=(-1.5, -13.6, 8.4, 78.0, 6.0), arms=(37.4, 58.0), arm_r=2.6, back=54.0,
                  masts=[(110, 48), (215, 48), (290, 50), (35, 50)], mast=(64.0, 98.0, 4.4), pole=17.0,
                  floods=[(-60, -22), (-26, -50), (36, -49), (-24, 56), (32, 54), (58, 14)], cd=3000, tank=(33, 22, 5.0)),
}
TW, T0, T1, T2, FLOOR = 4.0, -6.5, 18.0, 44.0, -4.5      # trench: half width, closed end, foot and top of the ramp, floor


def apron(g):
    """Slabs with a cut corner; fine enough to hold the pools of light. Joints and water are drawn by the shader."""
    lim = lambda z: 62 - max(0.0, abs(z) - 36) * 1.0  # noqa: E731
    step = 1.3

    def patch(z0, z1, side):
        nz = max(1, round((z1 - z0) / step))
        zs = np.linspace(z0, z1, nz + 1)
        n = 45 if side else 6
        G = np.zeros((nz + 1, n + 1, 3))
        for i, z in enumerate(zs):
            xs = np.linspace(TW, lim(z), n + 1) if side else np.linspace(-TW, TW, n + 1)
            G[i, :, 0] = xs if side >= 0 else -xs[::-1]
            G[i, :, 1] = APRON - 0.0022 * np.maximum(np.abs(G[i, :, 0]) - 12, 0)      # falls away for the rain
            G[i, :, 2] = z
        k = len(g.parts)
        g.sheet(G, mat="pad_apron")
        g.parts[k] = (*g.parts[k][:5], np.stack([G[..., 0], G[..., 2]], -1).reshape(-1, 2), *g.parts[k][6:])
    for a, b in ((-52, T0), (T0, T1), (T1, T2), (T2, 52)):
        patch(a, b, 1)
        patch(a, b, -1)
    patch(-52, T0, 0)
    patch(T2, 52, 0)
    out = [(lim(z), z) for z in np.linspace(-52, 52, 27)]
    ring = [(x, z) for x, z in out] + [(-x, z) for x, z in out[::-1]]
    for (x0, z0), (x1, z1) in zip(ring, ring[1:] + ring[:1]):
        y0, y1 = (APRON - 0.0022 * max(abs(x) - 12, 0) for x in (x0, x1))
        g.add([(x0, y0, z0), (x1, y1, z1), (x1, -1.2, z1), (x0, -1.2, z0)], [unit((z1 - z0, 0, -(x1 - x0)))] * 4, [(0, 1, 2), (0, 2, 3)],
              [(0, 0), (5, 0), (5, 1.4), (0, 1.4)], [(0, 0), (1, 0), (1, 1), (0, 1)], g.chart(1, 1), "pad_concrete")


def trench(g):
    ramp = lambda z: FLOOR if z <= T1 else FLOOR + (APRON - FLOOR) * ((z - T1) / (T2 - T1)) ** 1.15  # noqa: E731
    zs = np.concatenate([np.arange(T0, T1, 1.4), np.linspace(T1, T2, 22)])
    for sx in (-1, 1):
        G = np.array([[(sx * TW, ramp(z) + (APRON - ramp(z)) * k, z) for k in np.linspace(0, 1, 6)] for z in zs])
        g.sheet(G, mat="pad_concrete", flip=sx < 0)
        # coping, a pipe with heads, brackets
        g.box((sx * (TW + 0.22), APRON + 0.09, (T0 + 10 + T2) / 2), (0.44, 0.18, T2 - T0 - 10), 0.03, "pad_concrete")
        g.cyl((sx * (TW - 0.28), 0.1, 4), (sx * (TW - 0.28), 0.1, 26), 0.16, 12, mat="pad_pipe")
        for z in (8, 13, 18, 23):
            g.cyl((sx * (TW - 0.3), 0.1, z), (sx * (TW - 0.75), -0.12, z), 0.09, 10, 0.01, "pad_pipe")
            g.cyl((sx * (TW - 0.72), -0.1, z), (sx * (TW - 0.95), -0.21, z), 0.15, 12, 0.02, "steel_dark")
        for z in np.arange(5, 27, 3.0):
            g.box((sx * (TW - 0.14), 0.1, z), (0.28, 0.4, 0.09), mat="pad_steel")
    g.sheet(np.array([[(x, ramp(z), z) for x in np.linspace(-TW, TW, 7)] for z in np.concatenate([[3.5], zs[zs > 3.6]])]), mat="pad_concrete")
    # deflector: steel plates on a curve that turns the flame south
    t = np.linspace(0, math.pi / 2, 14)
    prof = [(1.9 - 6.4 * math.sin(q), 4.0 - 10.2 * math.cos(q)) for q in t]
    g.sheet(np.array([[(x, max(y, FLOOR + 0.02), z) for x in np.linspace(-TW, TW, 7)] for y, z in prof]), mat="steel_dark")
    for x in np.linspace(-TW + 0.7, TW - 0.7, 6):
        g.tube([(x, max(y, FLOOR) + 0.03, z) for y, z in prof], 0.035, 5, "engine_dark")
    g.quad((-TW, FLOOR, T0), (2 * TW, 0, 0), (0, APRON - FLOOR, 0), "pad_concrete")


def stairs(g, x, z, y0, y1, dx, dz, w=0.9, mat="pad_galv", rail=True):
    """One straight flight from (x, y0, z) rising to y1 while going (dx, dz)."""
    n = max(2, round((y1 - y0) / 0.21))
    run = math.hypot(dx, dz)
    u = np.array([dx / run, 0, dz / run])
    v = np.array([-u[2], 0, u[0]])
    a, b = np.array([x, y0, z]), np.array([x + dx, y1, z + dz])
    for s in (-1, 1):
        g.bar(a + v * s * w / 2, b + v * s * w / 2, 0.05, 0.24, mat)
        if rail:
            for h in (0.55, 1.05):
                g.bar(a + v * s * w / 2 + (0, h, 0), b + v * s * w / 2 + (0, h, 0), 0.04, mat=mat)
            for k in np.linspace(0.04, 0.96, max(3, n // 5)):
                p = a + (b - a) * k + v * s * w / 2
                g.bar(p, p + (0, 1.05, 0), 0.04, mat=mat)
    for i in range(n):
        c = a + (b - a) * (i + 0.5) / n
        with g.at(frame(c - v * w / 2, v)):
            g.extrude(rect(0.26, 0.03), w, mat=mat, caps=(False, False))


def table(g, s):
    """Launch table: round steel deck on piers astride the trench, the opening, hold-down arms, water heads, rail and stairs."""
    top, r, hole = PAD[1] - APRON, s["table"], s["hole"]
    y1 = PAD[1] - 0.3
    g.lathe([(hole, y1 - 0.75), (r - 0.05, y1 - 0.75), (r, y1 - 0.7), (r, y1 - 0.04), (r - 0.04, y1), (hole + 0.02, y1), (hole, y1 - 0.02), (hole, y1 - 0.75)], 56, mat="pad_steel")
    g.lathe([(hole, y1 - 0.75), (hole + 0.4, y1 - 1.5), (hole + 0.55, y1 - 1.5), (hole + 0.45, y1 - 0.75)][::-1], 40, mat="steel_dark")
    for a in np.arange(12) * math.pi / 6:                      # plates of the deck
        c, d = math.cos(a), math.sin(a)
        g.bar((c * (hole + 0.45), y1 + 0.006, d * (hole + 0.45)), (c * (r - 0.3), y1 + 0.006, d * (r - 0.3)), 0.012, 0.05, "steel_dark", up=(0, 1, 0))
    for sx in (-1, 1):
        for z in (-3.6, 0, 3.6):
            g.box((sx * (TW + 0.9), (APRON + y1 - 0.75) / 2, z), (1.2, y1 - 0.75 - APRON, 1.5), 0.06, "pad_concrete")
        g.box((sx * (TW + 0.9), y1 - 0.95, 0), (0.6, 0.4, 9.4), 0.02, "pad_steel")
    for z in (-3.4, 3.4):
        g.beam((-TW - 1.2, y1 - 1.0, z), (TW + 1.2, y1 - 1.0, z), h_section(0.4, 0.5, 0.05, 0.03), mat="pad_steel")
    # hold-down arms round the rocket
    rr = s["r"]
    k = 0.55 + 0.45 * min(1, rr / 1.83)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        with g.at(T(math.cos(a) * (rr + 0.06), y1, math.sin(a) * (rr + 0.06)), R("y", -math.degrees(a))):
            g.box((0.85 * k, 0.09, 0), (1.5 * k, 0.18, 0.9 * k), 0.02, "steel_dark")
            for dz in (-0.24, 0.24):
                with g.at(T(0.25 * k, 0.1, dz * k - 0.05 * k)):
                    g.extrude(np.array([(0, 0), (1.15, 0), (1.05, 0.35), (0.45, 1.1), (0.12, 1.18), (-0.02, 0.95)]) * k, 0.1 * k, mat="pad_yellow")
            g.box((0.12 * k, 0.72 * k + 0.05, 0), (0.5 * k, 0.26 * k, 0.4 * k), 0.03 * k, "steel_dark")
            g.cyl((0.45 * k, 0.5 * k, -0.42 * k), (0.45 * k, 0.5 * k, 0.42 * k), 0.09 * k, 12, 0.01, "steel_screw")
            g.cyl((1.35 * k, 0.2, 0), (0.7 * k, 0.85 * k, 0), 0.085 * k, 12, 0.01, "pad_pipe")
            g.cyl((1.35 * k, 0.2, 0), (1.0 * k, 0.55 * k, 0), 0.13 * k, 12, 0.01, "pad_steel")
    # water: ring main under the edge, eight heads, two risers from the ground
    n = 40
    a = np.arange(n) / n * 2 * math.pi
    g.tube(np.stack([np.cos(a) * 5.45, np.full(n, y1 + 0.16), np.sin(a) * 5.45], 1), 0.13, 8, "pad_pipe", closed=True)
    for i in range(8):
        b = (i + 0.5) / 8 * 2 * math.pi
        c, d = math.cos(b), math.sin(b)
        g.tube(K.fillet([(c * 5.45, y1 + 0.16, d * 5.45), (c * 5.45, y1 + 0.75, d * 5.45), (c * 4.9, y1 + 0.85, d * 4.9)], 0.2), 0.09, 8, "pad_pipe")
        g.cyl((c * 5.0, y1 + 0.835, d * 5.0), (c * 4.72, y1 + 0.89, d * 4.72), 0.17, 12, 0.02, "steel_dark")
        g.box((c * 5.45, y1 + 0.04, d * 5.45), (0.3, 0.08, 0.3), mat="pad_steel")
    # rail with a gap for the stairs, west and north
    m = 26
    pts = [(math.cos(q) * (r - 0.12), y1, math.sin(q) * (r - 0.12)) for q in np.linspace(math.radians(196), math.radians(262), m // 4)]
    g.rail(pts, mat="pad_yellow", post=1.4)
    for lo, hi in ((285, 340), (20, 165)):
        g.rail([(math.cos(q) * (r - 0.12), y1, math.sin(q) * (r - 0.12)) for q in np.linspace(math.radians(lo), math.radians(hi), max(5, (hi - lo) // 10))], mat="pad_yellow", post=1.4)
    stairs(g, -r - 3.6, -0.7, APRON, y1, 3.6, 0, 1.2, "pad_yellow")
    return top


def tower(g, s, lamps):
    cx, cz, w, H, bay = s["tower"]
    h = w / 2
    n = round(H / bay)
    big = w > 6
    col, brc = (0.46, 0.2) if big else (0.28, 0.13)
    corners = [(cx - h, cz - h), (cx + h, cz - h), (cx + h, cz + h), (cx - h, cz + h)]
    for x, z in corners:
        g.box((x, APRON + 0.35, z), (1.5, 0.7, 1.5), 0.05, "pad_concrete")
    ys = [APRON + 0.7 + (H - 0.7) * i / n for i in range(n + 1)]
    for i, y in enumerate(ys):
        if i < n:
            for x, z in corners:
                with g.at(T(x, y, z), R("x", -90)):
                    g.extrude(h_section(col, col, 0.05, 0.04), ys[i + 1] - y, mat="pad_steel", caps=(False, False))
        for j in range(4):
            a, b = np.array([corners[j][0], y, corners[j][1]]), np.array([corners[(j + 1) % 4][0], y, corners[(j + 1) % 4][1]])
            if i:
                g.beam(a, b, h_section(0.2, 0.36 if big else 0.24, 0.03, 0.025), mat="pad_steel", caps=(False, False))
            if i < n:
                up = np.array([0, ys[i + 1] - y, 0])
                m = (a + b) / 2
                if j == 2 and i < 2:
                    continue                                    # the side towards the rocket stays open at the bottom
                if (i + j) % 2:
                    g.bar(a, m + up, brc, mat="pad_steel")
                    g.bar(b, m + up, brc, mat="pad_steel")
                else:
                    g.bar(m, a + up, brc, mat="pad_steel")
                    g.bar(m, b + up, brc, mat="pad_steel")
        if i == 0:
            continue
        # deck: grating in panels round a stair well, set out a little beyond the columns on the working levels
        wide = 1.15 if (i % 2 == 0 or i == n) else 0.0
        o = h + wide * (1.0 if big else 0.6)
        well = (cx - h * 0.1, cx + h * 0.92, cz - h * 0.92, cz - h * 0.1)
        for x0, x1, z0, z1 in ((cx - o, well[0], cz - o, cz + o), (well[1], cx + o, cz - o, cz + o), (well[0], well[1], cz - o, well[2]), (well[0], well[1], well[3], cz + o)):
            g.box(((x0 + x1) / 2, y + 0.2, (z0 + z1) / 2), (x1 - x0, 0.05, z1 - z0), mat="deck_grate")
        for k in np.arange(-o + 0.6, o, 1.25):
            g.bar((cx + k, y + 0.12, cz - o), (cx + k, y + 0.12, cz + o), 0.05, 0.12, "pad_steel")
        ring = [(cx - o, y + 0.22, cz - o), (cx + o, y + 0.22, cz - o), (cx + o, y + 0.22, cz + o), (cx - o, y + 0.22, cz + o)]
        g.rail(ring, mat="pad_galv" if i < n else "pad_yellow", post=1.5 if big else 1.2, closed=True)
        if i == n:
            g.rail([(well[0], y + 0.22, well[2]), (well[1], y + 0.22, well[2]), (well[1], y + 0.22, well[3])], mat="pad_galv")
        # two flights a level inside the well
        y0 = ys[i - 1] + 0.22
        mid = (y0 + y + 0.22) / 2
        L = (well[1] - well[0]) - 1.1
        zc = (well[2] + well[3]) / 2
        q = (well[3] - well[2]) / 4
        stairs(g, well[0] + 0.1, zc - q, y0, mid, L, 0, min(0.9, q * 1.6))
        stairs(g, well[0] + 0.1 + L, zc + q, mid, y + 0.22, -L, 0, min(0.9, q * 1.6))
        g.box((well[1] - 0.45, mid - 0.03, zc), (0.95, 0.05, q * 4), mat="deck_grate")
        # what people left on the decks: cabinets, a hose reel, boxes; more low down than high up
        rng = np.random.default_rng(i * 7 + n)
        for _ in range(int(rng.integers(1, 4))):
            bx, bh = rng.uniform(0.5, 1.3), rng.uniform(0.7, 1.9)
            g.box((cx + rng.choice([-1, 1]) * (h - 0.75) * rng.uniform(0.75, 1), y + 0.23 + bh / 2, cz + h * rng.uniform(0.25, 0.75)), (bx, bh, 0.5), 0.02, ("pad_white", "steel_paint_grey", "pad_galv")[int(rng.integers(3))])
        # work lights under the deck above and at the corners of the wide decks
        spots = [(cx - h * 0.45, cz + h * 0.5), (cx + h * 0.55, cz + h * 0.55)] if i % 2 else [(cx - o + 0.15, cz + o - 0.15), (cx + o - 0.15, cz + o - 0.15), (cx - o + 0.15, cz - o + 0.15)]
        if big and i % 2 and i % 3:
            spots = spots[:1]
        for k, (x, z) in enumerate(spots):
            if i % 2:
                yy, dr = y - 0.32, (0.05, -1, 0.1)
            else:
                yy = y + 2.35
                g.bar((x, y + 0.22, z), (x, yy, z), 0.07, mat="pad_galv")
                dr = unit((cx - x, -2.2, cz - z))
            lamps.append(dict(at=(x, yy - 0.06, z), dir=tuple(dr), cd=46 if big else 24, cone=86, core=40, kind="work", size=0.13))
            g.box((x, yy + 0.04, z), (0.30, 0.10, 0.20), 0.01, "steel_dark")
            g.box((x, yy - 0.03, z), (0.24, 0.04, 0.14), mat="flood_lens")
    # risers: pipes and cable ladders up the back and the side, tied at every level
    y0, y1 = APRON, ys[-1]
    for k, (rp, mt) in enumerate(((0.16, "pad_pipe"), (0.11, "pad_pipe"), (0.22, "pad_white"), (0.08, "steel_dark"))):
        x = cx - h + 1.0 + k * 0.62
        stop = y1 - (0, bay * 2, bay * 1, bay * 3)[k]
        g.cyl((x, y0, cz + h + 0.38), (x, stop, cz + h + 0.38), rp if big else rp * 0.7, 10, mat=mt)
        for y in ys[1:-1]:
            if y < stop:
                g.bar((x - 0.2, y, cz + h + 0.2), (x + 0.2, y, cz + h + 0.2), 0.08, 0.2, "pad_galv")
    for sx, zz in ((-1, -0.35), (1, 0.3)):
        x = cx + sx * (h + 0.32)
        for dz in (-0.3, 0.3):
            g.bar((x, y0 + 0.4, cz + zz * h + dz), (x, y1, cz + zz * h + dz), 0.05, 0.12, "pad_galv")
        for y in np.arange(y0 + 1, y1, 1.1):
            g.bar((x, y, cz + zz * h - 0.3), (x, y, cz + zz * h + 0.3), 0.035, mat="pad_galv")
        for j in range(5):
            g.tube([(x + sx * 0.06, y0 + 0.4, cz + zz * h - 0.2 + j * 0.1), (x + sx * 0.06, y1 - bay * (j % 3), cz + zz * h - 0.2 + j * 0.1)], 0.028, 5, "rubber_black")
    # top: a hoist, a water header tank, a rod
    g.cyl((cx - h * 0.3, y1 + 0.3, cz - h * 0.1), (cx - h * 0.3, y1 + 0.3 + 0.34 * w, cz - h * 0.1), 0.18 * w, 24, 0.05, "pad_white")
    g.bar((cx + h * 0.5, y1 + 0.2, cz - h * 0.4), (cx + h * 0.5, y1 + 0.52 * w, cz - h * 0.4), 0.25, mat="pad_yellow")
    g.bar((cx + h * 0.5, y1 + 0.5 * w, cz - h * 0.7), (cx + h * 0.5, y1 + 0.5 * w, cz + h * 1.5), 0.2, 0.32, "pad_yellow")
    g.cyl((cx + h * 0.9, y1, cz + h * 0.9), (cx + h * 0.9, y1 + w * 0.95, cz + h * 0.9), 0.05, 8, mat="pad_white")
    for x in (cx - h, cx + h):
        g.box((x, y1 + 1.5, cz + h), (0.22, 0.26, 0.22), 0.03, "beacon_red")
    return ys


def arm(g, s, i, y):
    """Umbilical bridge: a truss on hinges at the tower, its hood and hoses reaching the hull."""
    cx, cz, w, _H, _b = s["tower"]
    big = w > 6
    x, z0 = cx + w / 2 - (1.6 if big else 0.9), cz + w / 2 + 0.3
    end = -(s["arm_r"] if y - PAD[1] > s["h"] * 0.81 else s["r"]) - 0.35
    k = 1.0 if big else 0.52
    a = np.array([x, y, z0])
    # aims at the rocket's axis from where it hangs
    d = unit(np.array([0, y, 0]) - a)
    L = float(np.linalg.norm(np.array([0, y, 0]) - a)) + end
    with g.node(f"arm_{i}", tuple(a)):
        with g.at(frame(a, d)):
            W, H = 1.5 * k, 2.3 * k
            g.box((0, 0, 0.1), (0.36 * k, H * 1.5, 0.36 * k), 0.02, "steel_dark")
            for sx in (-1, 1):
                for yy in (0, H):
                    g.beam((sx * W / 2, yy, 0), (sx * W / 2, yy, L - 0.7 * k), rect(0.12 * k, 0.12 * k), mat="pad_steel")
                n = max(3, round(L / (1.5 * k)))
                for j in range(n + 1):
                    z = (L - 0.7 * k) * j / n
                    g.bar((sx * W / 2, 0, z), (sx * W / 2, H, z), 0.08 * k, mat="pad_steel", up=(0, 0, 1))
                    if j < n:
                        g.bar((sx * W / 2, 0 if j % 2 else H, z), (sx * W / 2, H if j % 2 else 0, z + (L - 0.7 * k) / n), 0.06 * k, mat="pad_steel")
                g.bar((sx * W / 2, 1.05 * k, 0), (sx * W / 2, 1.05 * k, L - 0.7 * k), 0.04, mat="pad_galv")
            g.box((0, 0.03, (L - 0.7 * k) / 2), (W, 0.04, L - 0.7 * k), mat="deck_grate")
            # hood at the hull
            g.box((0, 0.75 * k, L - 0.42 * k), (0.95 * k, 0.9 * k, 0.6 * k), 0.05 * k, "pad_white")
            g.box((0, 0.75 * k, L - 0.06 * k), (0.75 * k, 0.7 * k, 0.14 * k), 0.02 * k, "rubber_black")
            for j, (r, sag) in enumerate(((0.12, 1.7), (0.09, 1.35), (0.09, 2.1), (0.05, 1.0), (0.05, 1.55))):
                p = K.catenary((-W * 0.4 + j * W * 0.2, 0.1, 0.4 * k), (-0.3 * k + j * 0.15 * k, 0.5 * k, L - 0.5 * k), sag * k, 14)
                g.tube(p, r * k, 7, "rubber_black" if j % 2 else "mli_silver")
    return a, L


def strongback(g, s):
    """Erector on the east side: a box truss with cradles, umbilicals up its middle, two rams."""
    r, H = s["r"], s["back"]
    k = 1.0 if r > 1 else 0.42
    x0, w, d = r + 0.75 * k + 0.12, 2.7 * k, 1.9 * k
    y0, top = PAD[1] - 0.3, PAD[1] + H
    piv = (x0 + d / 2 + 0.4 * k, y0 + 0.7 * k, 0)
    for z in (-1, 1):                                          # hinge blocks stay on the table
        g.box((piv[0], y0 + 0.35 * k, z * (w / 2 + 0.38 * k)), (1.5 * k, 0.7 * k + 0.02, 0.5 * k), 0.03, "steel_dark")
        g.cyl((piv[0], piv[1], z * (w / 2 + 0.1 * k)), (piv[0], piv[1], z * (w / 2 + 0.7 * k)), 0.24 * k, 18, 0.03, "steel_screw")
    with g.node("strongback", piv):
        n = max(5, round(H / (3.0 * k + 0.35)))
        ys = np.linspace(y0 + 0.4 * k, top, n + 1)
        at = lambda i, c: np.array([x0 + (0 if c in (0, 3) else d * (1 - 0.45 * i / n)), ys[i], (-1 if c < 2 else 1) * w / 2 * (1 - 0.22 * i / n)])  # noqa: E731
        for c in range(4):
            g.bar(at(0, c), at(n, c), 0.27 * k, mat="pad_navy")
        for i in range(n + 1):
            for c in range(4):
                e = (c + 1) % 4
                g.bar(at(i, c), at(i, e), 0.16 * k, mat="pad_navy")
                if i < n:
                    g.bar(at(i, c if (i + c) % 2 else e), at(i + 1, e if (i + c) % 2 else c), 0.13 * k, mat="pad_navy")
        for j, (q, m) in enumerate(((0.14, "mli_silver"), (0.10, "pad_pipe"), (0.10, "mli_silver"), (0.06, "rubber_black"), (0.06, "rubber_black"))):
            g.cyl((x0 + d * 0.4, y0 + 0.6 * k, (-0.5 + j * 0.25) * k), (x0 + d * 0.3, y0 + H * (0.94 - 0.1 * (j % 3)), (-0.5 + j * 0.25) * k * 0.8), q * k, 8, mat=m)
        # cradles that hold the hull at two heights, with pads
        for y in (y0 + H * 0.45, y0 + H * 0.93):
            a = np.linspace(-1.15, 1.15, 13)
            for dy in (-0.22 * k, 0.22 * k):
                g.tube([(math.cos(q) * (r + 0.2 * k + 0.05), y + dy, math.sin(q) * (r + 0.2 * k + 0.05)) for q in a], 0.1 * k, 8, "pad_navy")
            for q in (-1.05, -0.55, 0.0, 0.55, 1.05):
                with g.at(K.frame((math.cos(q) * (r + 0.03), y, math.sin(q) * (r + 0.03)), (math.cos(q), 0, math.sin(q)))):
                    g.box((0, 0, 0.09 * k), (0.42 * k, 0.6 * k, 0.16 * k), 0.02 * k, "rubber_black")
            for z in (-1, 1):
                g.bar((x0 + 0.05, y - 0.7 * k, z * w * 0.38), (math.cos(0.75) * (r + 0.2 * k), y, z * math.sin(0.75) * (r + 0.2 * k)), 0.15 * k, mat="pad_navy")
        # two umbilical plates towards the hull
        for y in (y0 + 1.9 * k, y0 + H * 0.66):
            g.box((r + 0.3 * k + 0.04, y, 0), (0.44 * k, 0.8 * k, 0.7 * k), 0.03 * k, "pad_steel")
            for z in (-0.18, 0.02, 0.2):
                g.tube(K.catenary((x0 + d * 0.35, y + 0.5 * k, z * 2 * k), (r + 0.42 * k + 0.04, y, z * k), 0.5 * k, 8), 0.05 * k, 6, "rubber_black")
        for z in (-1, 1):
            g.box((x0 + d * 0.9, y0 + H * 0.2, z * w * 0.42), (0.5 * k, 0.6 * k, 0.4 * k), 0.03, "steel_dark")
    for z in (-1, 1):                                          # rams: seen from the west only as two bright rods behind
        a, b = np.array([x0 + d + H * 0.16 + 1.2, APRON + 0.45, z * w * 0.42]), np.array([x0 + d * 0.95, y0 + H * 0.2, z * w * 0.42])
        m = a + (b - a) * 0.55
        g.cyl(a, m, 0.24 * k, 14, 0.03, "pad_yellow")
        g.cyl(m, b, 0.15 * k, 12, mat="pad_pipe")
        g.box(a - (0, 0.1, 0), (1.3 * k + 0.2, 0.7, 0.9 * k + 0.1), 0.05, "pad_concrete")


def masts(g, s, wires):
    low, top, w = s["mast"]
    tips = []
    for i, (deg, rad) in enumerate(s["masts"]):
        x, z = math.cos(math.radians(deg)) * rad, math.sin(math.radians(deg)) * rad
        t = math.radians(deg) + 0.3
        for c in range(4):
            u, v = [(-1, -1), (1, -1), (1, 1), (-1, 1)][c]
            px, pz = (u * math.cos(t) - v * math.sin(t)) * w / 2, (u * math.sin(t) + v * math.cos(t)) * w / 2
            g.box((x + px, APRON + 0.2, z + pz), (1.3, 1.5, 1.3), 0.06, "pad_concrete")
        ys = g.lattice(x, z, APRON + 0.9, low, w, w * 0.27, w * 0.95, 0.2 if w > 4 else 0.12, 0.09 if w > 4 else 0.055, "pad_galv", t)
        ww = w * 0.27
        g.box((x, low + 0.05, z), (ww + 0.7, 0.1, ww + 0.7), mat="deck_grate")
        k = ww / 2 + 0.32
        g.rail([(x - k, low + 0.1, z - k), (x + k, low + 0.1, z - k), (x + k, low + 0.1, z + k), (x - k, low + 0.1, z + k)], mat="pad_galv", closed=True, toe=False)
        rb = 0.42 if w > 4 else 0.2
        with g.at(T(x, 0, z)):
            g.lathe([(rb * 1.4, low), (rb * 1.4, low + 0.4), (rb, low + 0.5), (rb * 0.62, top - 1.2), (rb * 0.9, top - 1.1), (rb * 0.9, top - 0.5), (0.04, top - 0.4), (0.03, top + 3.2), (0, top + 3.2)], 14, crease=35, mat="pad_white")
        for sx, yy in ((1, low + 1.4), (-1, low + 1.4), (1, low * 0.5)):
            c = np.array([x + sx * k * math.cos(t), yy, z + sx * k * math.sin(t)])
            g.box(c, (0.24, 0.3, 0.24), 0.03, "beacon_red")
        # ladder up one leg
        for dz in (-0.2, 0.2):
            g.bar((x + w * 0.44 * math.cos(t), APRON + 1, z + w * 0.44 * math.sin(t) + dz), (x + ww * 0.46 * math.cos(t), low, z + ww * 0.46 * math.sin(t) + dz), 0.04, mat="pad_galv")
        tips.append(np.array([x, top - 0.8, z]))
    order = sorted(range(4), key=lambda i: math.atan2(tips[i][2], tips[i][0]))
    for i in range(4):
        a, b = tips[order[i]], tips[order[(i + 1) % 4]]
        wires.append(K.catenary(a, b, np.linalg.norm(a - b) * 0.055, 22))
    for p in tips:                                             # down to the sand, outwards
        e = p * (1.55, 0, 1.55)
        wires.append(K.catenary(p, (e[0], -0.2, e[2]), 2.4, 14))


def floods(g, s, lamps):
    H = s["pole"]
    aim = np.array([0, PAD[1] + s["h"] * 0.42, 0])
    for i, (x, z) in enumerate(s["floods"]):
        g.box((x, 0.35, z), (1.0, 1.1, 1.0), 0.05, "pad_concrete")
        g.cyl((x, 0.8, z), (x, H, z), 0.13, 12, mat="pad_galv")
        d = unit(aim - (x, H, z))
        flat = unit((d[2], 0, -d[0]))
        g.bar(np.array([x, H, z]) - flat * 1.3, np.array([x, H, z]) + flat * 1.3, 0.12, 0.12, "pad_galv")
        g.box((x, 1.7, z + 0.22), (0.4, 0.6, 0.22), 0.02, "steel_paint_grey")
        for k in ((-1.0, -0.33, 0.33, 1.0) if i % 2 == 0 else (-0.8, 0.0, 0.8)):
            up = (0.15 + 0.2 * abs(k)) * s["h"] / 70
            dd = unit(d + (0, (0.12 if k > 0 else -0.34) * (0.6 + up), 0))
            c = np.array([x, H + 0.36, z]) + flat * k
            with g.at(frame(c, dd)):
                g.box((0, 0, -0.14), (0.52, 0.44, 0.3), 0.04, "steel_dark")
                g.box((0, 0, 0.02), (0.44, 0.36, 0.03), mat="flood_lens")
                g.box((0, 0.27, 0.1), (0.54, 0.02, 0.26), mat="steel_dark")
        lamps.append(dict(at=(x, H + 0.4, z), dir=tuple(unit(d + (0, -0.12, 0))), cd=s["cd"], cone=66, core=18, kind="flood", size=0.55))
        g.box((x, H - 0.4, z), (0.18, 0.18, 0.18), mat="beacon_red") if H > 14 else None


def flange(g, p, axis, r):
    a = np.asarray(p, float)
    u = unit(axis)
    g.cyl(a - u * 0.05, a + u * 0.05, r * 1.55, 16, 0.012, "steel_paint_grey")


def valve(g, p, r):
    """Gate valve on a pipe that runs along x or z: body, bonnet, hand wheel."""
    x, y, z = p
    g.box((x, y, z), (r * 3.0, r * 2.8, r * 3.0), r * 0.4, "steel_dark")
    g.cyl((x, y, z), (x, y + r * 6, z), r * 0.45, 8, mat="steel_screw")
    a = np.arange(16) / 16 * 2 * math.pi
    g.tube(np.stack([x + np.cos(a) * r * 2.2, np.full(16, y + r * 5.6), z + np.sin(a) * r * 2.2], 1), r * 0.24, 5, "beacon_off", closed=True)
    g.bar((x - r * 2.2, y + r * 5.6, z), (x + r * 2.2, y + r * 5.6, z), r * 0.3, mat="beacon_off")


def line(g, pts, r, mat="pad_pipe", feet=True, flanges=True):
    p = K.fillet(pts, r * 4, 6)
    g.tube(p, r, 14, mat)
    for a, b in zip(pts, pts[1:]):
        a, b = np.asarray(a, float), np.asarray(b, float)
        L = np.linalg.norm(b - a)
        if L < 3:
            continue
        u = (b - a) / L
        if flanges:
            for q in np.arange(2.2, L - 1, 5.6):
                flange(g, a + u * q, u, r)
        if feet and abs(u[1]) < 0.2 and a[1] < 3.2:
            for q in np.arange(1.4, L, 3.4):
                c = a + u * q
                g.box((c[0], (APRON + c[1] - r) / 2, c[2]), (0.3, c[1] - r - APRON, 0.3), mat="pad_concrete")
                g.box((c[0], c[1] - r * 0.6, c[2]), (0.4 if abs(u[2]) > 0.5 else 0.12, r * 1.4, 0.12 if abs(u[2]) > 0.5 else 0.4), mat="pad_steel")


def tank_farm(g, s, lamps):
    x, z, r = s["tank"]
    cy = APRON + r * 1.42
    t = np.linspace(-math.pi / 2, math.pi / 2, 26)
    with g.at(T(x, cy, z)):
        g.lathe([(max(r * math.cos(q), 0), r * math.sin(q)) for q in t], 56, mat="pad_white")
        for q in (-0.5, 0.0, 0.5):                              # weld bands
            g.lathe([(r * math.cos(q + e) + 0.012, r * math.sin(q + e)) for e in (-0.012, 0.012)], 56, mat="pad_white")
        # walkway on the crown, ladder over the shoulder
        for rr, yy in ((r * 0.34, r * 0.955),):
            a = np.arange(14) / 14 * 2 * math.pi
            g.rail([(math.cos(q) * rr, yy, math.sin(q) * rr) for q in a], h=0.9, mat="pad_yellow", closed=True, post=1.2)
            g.lathe([(rr + 0.12, yy - 0.02), (rr + 0.12, yy + 0.02), (0, yy + 0.05)], 28, mat="deck_grate")
        for dz in (-0.25, 0.25):
            g.tube([(-math.cos(q) * (r + 0.18), math.sin(q) * (r + 0.18), dz) for q in np.linspace(-0.15, 1.25, 14)], 0.03, 5, "pad_galv")
        for q in np.linspace(-0.1, 1.22, int(r * 5)):
            c = np.array([-math.cos(q) * (r + 0.18), math.sin(q) * (r + 0.18), 0])
            g.bar(c - (0, 0, 0.25), c + (0, 0, 0.25), 0.03, mat="pad_galv")
    for i in range(8):
        a = (i + 0.5) / 8 * 2 * math.pi
        c, d = math.cos(a), math.sin(a)
        g.cyl((x + c * r * 0.93, APRON + 0.8, z + d * r * 0.93), (x + c * r * 0.93, cy + 0.15 * r, z + d * r * 0.93), 0.055 * r, 14, mat="pad_white")
        g.box((x + c * r * 0.93, APRON + 0.45, z + d * r * 0.93), (0.95, 0.9, 0.95), 0.05, "pad_concrete")
        b = (i + 1.5) / 8 * 2 * math.pi
        p, q = np.array([x + c * r * 0.93, 0, z + d * r * 0.93]), np.array([x + math.cos(b) * r * 0.93, 0, z + math.sin(b) * r * 0.93])
        g.rod(p + (0, APRON + 1.1, 0), q + (0, cy - 0.25 * r, 0), 0.028, 6, "pad_galv")
        g.rod(q + (0, APRON + 1.1, 0), p + (0, cy - 0.25 * r, 0), 0.028, 6, "pad_galv")
    # vent riser over the crown and down, and the lines to the table and the tower
    line(g, [(x + 0.4, cy + r, z), (x + 0.4, cy + r + 1.6, z), (x - r - 1.5, cy + r + 1.6, z), (x - r - 1.5, APRON + 0.9, z), (x - r - 1.5, APRON + 0.9, z - 9)], 0.16, feet=False)
    y = APRON + 0.85
    line(g, [(x, cy - r - 0.02, z), (x, y, z), (x, y, z - r - 3.5), (11.5, y, z - r - 3.5), (11.5, y, 3.4), (8.6, y, 3.4), (7.0 if s["r"] > 1 else 5.7, PAD[1] - 0.55, 3.4)], 0.2, "mli_silver")
    line(g, [(x - 1.2, y, z - 2), (x - 1.2, y, z - r - 4.4), (12.6, y, z - r - 4.4), (12.6, y, -9.5), (4.5, y, -9.5), (s["tower"][0] + s["tower"][2] / 2, y, -9.5)], 0.13)
    line(g, [(x + r + 4, y, z + 1), (x + r + 4, y, z - r - 5.3), (13.6, y, z - r - 5.3), (13.6, y, -10.4), (s["tower"][0] + s["tower"][2] / 2, y, -10.4)], 0.1, "pad_galv")
    for p in ((x - 3.2, y, z - r - 3.5), (x - 6, y, z - r - 4.4), (11.5, y, 8.0), (12.6, y, -4.0), (18, y, z - r - 3.5), (20.5, y, z - r - 5.3)):
        valve(g, p, 0.16)
    # pump skid, a rack of gas bottles, a low bund
    g.box((x - 4, APRON + 0.12, z - r - 7.6), (5.5, 0.24, 2.6), 0.04, "pad_concrete")
    for i in range(2):
        px = x - 5.2 + i * 2.6
        g.cyl((px - 0.7, APRON + 0.8, z - r - 7.6), (px + 0.8, APRON + 0.8, z - r - 7.6), 0.42, 18, 0.06, "pad_navy")
        g.cyl((px + 0.8, APRON + 0.8, z - r - 7.6), (px + 1.25, APRON + 0.8, z - r - 7.6), 0.6, 18, 0.06, "steel_dark")
        g.box((px, APRON + 0.36, z - r - 7.6), (1.9, 0.26, 0.9), 0.02, "pad_steel")
    for i in range(3):
        cyx = x + r + 8.5
        yy, zz = APRON + 1.5 + (i == 2) * 1.75, z - 6 + (i % 2) * 2.1 + (i == 2) * 1.05
        with g.at(T(cyx - 5, yy, zz), R("z", -90)):
            L = 10
            g.lathe([(0, 0), (0.55, 0.08), (0.88, 0.35), (0.95, 0.7), (0.95, L - 0.7), (0.88, L - 0.35), (0.55, L - 0.08), (0, L)], 24, crease=50, mat="pad_white")
        for q in (-3.4, 3.4):
            if i < 2:
                g.box((cyx + q, APRON + 0.5, zz), (0.4, 1.0, 1.9), 0.04, "pad_concrete")
            else:
                g.box((cyx + q, APRON + 1.5, zz), (0.24, 1.9, 4.2), 0.02, "pad_steel")
    for a, b in (((x - r - 2.6, z + r + 2.4), (x + r + 2.6, z + r + 2.4)), ((x + r + 2.6, z + r + 2.4), (x + r + 2.6, z + 3))):
        g.box(((a[0] + b[0]) / 2, APRON + 0.3, (a[1] + b[1]) / 2), (abs(b[0] - a[0]) + 0.25, 0.6, abs(b[1] - a[1]) + 0.25), 0.04, "pad_concrete")
    lamps.append(dict(at=(x - r - 2.2, APRON + 5.0, z - r - 2.4), dir=tuple(unit((0.75, -0.55, 0.55))), cd=95, cone=80, core=30, kind="work", size=0.16))
    g.bar((x - r - 2.2, APRON, z - r - 2.5), (x - r - 2.2, APRON + 5.1, z - r - 2.5), 0.1, mat="pad_galv")
    g.box((x - r - 2.2, APRON + 5.02, z - r - 2.36), (0.3, 0.2, 0.08), mat="flood_lens")


def water_tower(g, s, lamps):
    """Deluge tank on six legs, north-west, and the big main that crosses to the table."""
    k = 1.0 if s["r"] > 1 else 0.62
    x, z, H, r = -30 * k - 6, -40 * k, 24 * k, 4.4 * k
    with g.at(T(x, 0, z)):
        g.lathe([(0.7 * k, H - 1.6 * k), (r * 0.7, H - 0.9 * k), (r, H + 0.6 * k), (r, H + 6.2 * k), (r + 0.12, H + 6.25 * k), (r + 0.12, H + 6.4 * k), (r * 0.5, H + 7.5 * k), (0, H + 7.8 * k)], 40, crease=25, mat="pad_white")
        g.lathe([(r + 0.02, H + 0.62 * k), (r + 0.8 * k, H + 0.62 * k), (r + 0.8 * k, H + 0.72 * k), (r + 0.02, H + 0.72 * k)], 40, mat="deck_grate")
        g.rail([(math.cos(a) * (r + 0.75 * k), H + 0.72 * k, math.sin(a) * (r + 0.75 * k)) for a in np.arange(20) / 20 * 2 * math.pi], mat="pad_galv", closed=True, toe=False)
        g.cyl((0, APRON, 0), (0, H - 1.5 * k, 0), 0.62 * k, 18, mat="pad_white")
        P = [[(math.cos(a) * (r * (0.94 + 0.34 * (1 - f))), APRON + (H + 1.5 * k - APRON) * f, math.sin(a) * (r * (0.94 + 0.34 * (1 - f)))) for f in (0, 0.36, 0.7, 1.0)] for a in np.arange(6) / 6 * 2 * math.pi + 0.2]
        for i in range(6):
            q = P[(i + 1) % 6]
            g.box((P[i][0][0], APRON + 0.25, P[i][0][2]), (1.1 * k, 0.8, 1.1 * k), 0.05, "pad_concrete")
            for j in range(3):
                g.rod(P[i][j], P[i][j + 1], 0.2 * k, 10, "pad_white")
                g.rod(P[i][j], q[j + 1], 0.03, 5, "pad_galv")
                g.rod(q[j], P[i][j + 1], 0.03, 5, "pad_galv")
                if j:
                    g.rod(P[i][j], q[j], 0.08 * k, 8, "pad_white")
        g.box((0, H + 8.2 * k, 0), (0.24, 0.3, 0.24), 0.02, "beacon_red")
    line(g, [(x, APRON + 1.0, z), (x + 9 * k, APRON + 1.0, z), (x + 9 * k, APRON + 1.0, -3.0), (-9.5, APRON + 1.0, -3.0), (-5.6, PAD[1] - 0.75, -3.0)], 0.42 * (0.6 + 0.4 * k), "pad_white")
    valve(g, (x + 9 * k, APRON + 1.0, -14 * k), 0.3)
    return x, z


def yard(g, s, lamps):
    """Sheds, cabinets and the things left where people work: crowded by the tower's foot and the road, empty elsewhere."""
    tx, tz, w = s["tower"][:3]
    # electrical house behind the tower
    for x, z, a, b, h, m in ((tx - w * 0.5 - 7, tz - 3, 8.5, 3.6, 3.1, "pad_white"), (tx + w * 0.5 + 6, tz - 4, 5.2, 2.8, 2.7, "steel_paint_grey"), (-49, -33, 7, 3.4, 2.9, "pad_white")):
        g.box((x, APRON + 0.14, z), (a + 0.8, 0.28, b + 0.8), 0.04, "pad_concrete")
        n = int(a / 0.3)
        G = []
        for i in range(n * 2 + 1):
            G.append([(x - a / 2 + a * i / (2 * n), APRON + 0.28 + h * f, z + b / 2 + (0.03 if i % 2 else 0)) for f in (0, 1)])
        g.sheet(np.array(G), mat=m)
        g.box((x, APRON + 0.28 + h / 2, z), (a, h, b), mat=m)
        g.box((x, APRON + 0.36 + h, z), (a + 0.5, 0.14, b + 0.5), 0.02, "pad_galv")
        g.box((x - a * 0.3, APRON + 1.3, z + b / 2 + 0.05), (0.95, 2.05, 0.08), 0.01, "steel_paint_navy")
        g.box((x + a * 0.2, APRON + 0.75, z + b / 2 + 0.5), (1.1, 0.95, 0.8), 0.04, "steel_paint_grey")
        g.cyl((x + a * 0.2, APRON + 0.75, z + b / 2 + 0.9), (x + a * 0.2, APRON + 0.75, z + b / 2 + 0.93), 0.34, 18, mat="steel_dark")
        lamps.append(dict(at=(x - a * 0.3, APRON + h - 0.25, z + b / 2 + 0.3), dir=(0, -0.92, 0.38), cd=26, cone=84, core=35, kind="work", size=0.1))
        g.box((x - a * 0.3, APRON + h - 0.15, z + b / 2 + 0.2), (0.32, 0.12, 0.34), 0.01, "steel_dark")
        g.box((x - a * 0.3, APRON + h - 0.23, z + b / 2 + 0.24), (0.24, 0.04, 0.2), mat="flood_lens")
    rng = np.random.default_rng(11)
    for i in range(9):                                          # cabinets in a row on the way to the tower
        x = tx - w * 0.5 - 1.6 - i * 0.95
        hh = 1.9 if i % 4 else 1.4
        g.box((x, APRON + 0.12 + hh / 2, tz + w * 0.5 + 0.6), (0.82, hh, 0.6), 0.02, ("steel_paint_grey", "pad_white")[i % 5 == 2])
    g.box((tx - w * 0.5 - 5.4, APRON + 0.06, tz + w * 0.5 + 0.6), (9.2, 0.12, 1.0), mat="pad_concrete")
    # barriers and bollards along the road's end, drums, pallets, a coil of hose
    for i in range(7):
        x, z = -57 + rng.uniform(-0.2, 0.2), -26 + i * 2.35 + rng.uniform(-0.15, 0.15)
        if i in (3,):
            continue
        with g.at(T(x, APRON - 0.1, z), R("y", 90 + rng.uniform(-6, 6))):
            with g.at(R("y", 90), T(0, 0, -1.05)):
                g.extrude(np.array([(-0.3, 0), (0.3, 0), (0.3, 0.12), (0.12, 0.34), (0.09, 0.85), (-0.09, 0.85), (-0.12, 0.34), (-0.3, 0.12)]), 2.1, 0.015, mat="pad_concrete")
    for x, z in ((-61, 7.2), (-61, -7.2), (-58, 8.4), (-58, -8.4), (-9.6, 2.2), (-9.6, -2.2), (9.4, 6.2), (9.4, 7.8), (9.4, 9.4)):
        g.cyl((x, APRON - 0.1, z), (x, APRON + 1.0, z), 0.11, 12, 0.03, "pad_yellow")
    for i, (x, z, r) in enumerate(((-17.5, -8.0, 0.9), (-19.8, -7.2, 0.7), (-15.8, -9.6, 0.6))):
        with g.at(T(x, APRON + r, z), R("y", (20, 75, -30)[i]), R("x", 90), T(0, -0.4, 0)):
            g.lathe([(0, 0), (r, 0), (r, 0.06), (r * 0.5, 0.06), (r * 0.5, 0.74), (r, 0.74), (r, 0.8), (0, 0.8)], 24, mat="wood_dark")
            g.lathe([(r * 0.8, 0.07), (r * 0.82, 0.1), (r * 0.82, 0.7), (r * 0.8, 0.73)], 24, mat="rubber_black")
    for i in range(3):
        a = np.arange(26) / 26 * 2 * math.pi
        g.tube(np.stack([13.5 + np.cos(a) * (0.8 - i * 0.05), np.full(26, APRON + 0.06 + i * 0.11), 27 + np.sin(a) * (0.8 - i * 0.05)], 1), 0.055, 6, "rubber_black", closed=True)
    for i in range(6):                                          # covers over the cable trench from the tower to the west
        g.box((-13 - i * 6.1, APRON + 0.03, 6.4), (6.0, 0.07, 0.9), 0.01, "steel_dark")


def build(s):
    g, lamps, wires = Geo(s["file"], None), [], []
    apron(g)
    trench(g)
    table(g, s)
    tower(g, s, lamps)
    reach = [arm(g, s, i + 1, y + PAD[1]) for i, y in enumerate(s["arms"])]
    strongback(g, s)
    masts(g, s, wires)
    floods(g, s, lamps)
    tank_farm(g, s, lamps)
    water_tower(g, s, lamps)
    yard(g, s, lamps)
    return g, lamps, wires, reach


def shifted(g):
    """From pad metres to site metres."""
    o = np.array([PAD[0], 0, 0])
    g.parts = [(n, m, P + o, *rest) for n, m, P, *rest in g.parts]
    g.nodes = {k: (np.asarray(p) + o, par) for k, (p, par) in g.nodes.items()}
    return g


if __name__ == "__main__":
    entries, built = [], {}
    draft = "--draft" in sys.argv
    for kind, s in KINDS.items():
        g, lamps, wires, reach = build(s)
        print(f"LAUNCH {kind}: arms {[(np.round(a, 2).tolist(), round(L, 2)) for a, L in reach]}, {len(lamps)} lamps")
        tree = soup([g])

        def color(P, N, mat, node):
            if draft:
                return np.full((len(P), 3), 0.5)
            if mat in ("flood_lens", "beacon_red"):
                return np.ones((len(P), 3))
            return coded(shade(P - [PAD[0], 0, 0], N, tree, lamps, sky=18))

        entries.append(export(shifted(g), color, "pad.py"))
        r3 = lambda v: [round(float(q), 3) for q in v]  # noqa: E731
        built[kind] = {"lamps": [{"at": r3(np.asarray(l["at"]) + [PAD[0], 0, 0]), "dir": r3(l["dir"]), "cd": l["cd"], "cone": l["cone"], "core": l["core"], "kind": l["kind"], "size": l["size"]} for l in lamps],
                       "wires": [[r3(p + [PAD[0], 0, 0]) for p in w] for w in wires]}
    if not draft:
        with open(os.path.join(ROOT, "web/src/game/places/pad/built.json"), "w", newline="\n") as f:
            json.dump({"_note": "Written by assets/blender/launch/pad.py. Do not edit.", "floodMax": 6.0, "workMax": 6.0, **built}, f, separators=(",", ":"))
            f.write("\n")
    hand_over(entries)
