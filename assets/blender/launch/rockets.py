"""The two rockets: rocket-light.glb and rocket-heavy.glb. Run through `node assets/blender/build.mjs launch/rockets.py`.

Original designs without any mark. Numbers must agree with web/src/game/places/rocket/spec.ts (a test compares them).
Nodes: first, engine (one, the game sets the nine of them), second, half_l (+x side), half_r, dispenser_door.
Origin = middle of the first stage's base."""
from __future__ import annotations

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _site import Geo, R, T, V, export, hand_over, np, rect, round_rect, shade, soup, unit, K  # noqa: E402

SPECS = {
    "light": dict(file="rocket-light", h=18.0, r=0.6, rf=0.62, split=12.1, fairing=15.5, exit1=-0.34, exit2=10.8, re=0.125, re2=0.42, ring=0.4,
                  skin="hull_carbon", nose="hull_carbon", lox=[(5.6, 10.35), (13.3, 14.9)], seg=48),
    "heavy": dict(file="rocket-heavy", h=70.0, r=1.83, rf=2.6, split=42.5, fairing=56.8, exit1=-1.0, exit2=39.0, re=0.46, re2=1.3, ring=1.22,
                  skin="hull_white", nose="hull_white", lox=[(20.5, 36.4), (48.6, 54.6)], seg=72),
}


def rows(a, b, step):
    n = max(1, int(round(abs(b - a) / step)))
    return [a + (b - a) * i / n for i in range(n + 1)]


def tube_wall(g, r, a, b, step, seg, mat):
    g.lathe([(r, y) for y in rows(a, b, step)], seg, mat=mat)


def band(g, r, y, h, out, seg, mat):
    """A frame ring standing a little proud of the skin."""
    c = min(out, h * 0.3)
    g.lathe([(r - 0.002, y - h / 2), (r + out, y - h / 2 + c), (r + out, y + h / 2 - c), (r - 0.002, y + h / 2)], seg, crease=20, mat=mat)


def on_skin(a, r):
    """Frame on the hull at bearing a (radians, x towards z): local z outwards, local y up."""
    return K.frame((math.cos(a) * r, 0, math.sin(a) * r), (math.cos(a), 0, math.sin(a)))


def bell(g, y0, r0, y1, r1, wall, outer, inner, seg=36, n=14, bands=()):
    """Nozzle from the throat (y0, r0) down to the exit (y1, r1): steep at first, then flaring like a real contour."""
    k = np.linspace(0, 1, n)
    r = r0 + (r1 - r0) * (1 - (1 - k) ** 1.75)
    y = y0 + (y1 - y0) * k
    out = [(r[i] + wall, y[i]) for i in range(n)][::-1]
    ins = [(r[i], y[i]) for i in range(n)]
    g.lathe(out, seg, mat=outer)
    g.lathe(ins, seg, mat=inner)
    g.lathe([(r1, y1), (r1 + wall, y1)], seg, mat=outer)
    for q, h, o in bands:
        rr = r0 + (r1 - r0) * (1 - (1 - q) ** 1.75) + wall
        band(g, rr, y0 + (y1 - y0) * q, h, o, seg, outer)


def engine(g, s):
    """One first-stage engine, origin at the middle of its nozzle exit."""
    re, up = s["re"], -s["exit1"]
    k = re / 0.46
    thr, rt = up * 0.98, re * 0.34
    with g.node("engine"):
        bell(g, thr, rt, 0, re, 0.022 * k, "engine_metal", "engine_dark", 32, 12, [(0.5, 0.05 * k, 0.02 * k), (0.78, 0.04 * k, 0.016 * k), (0.985, 0.045 * k, 0.018 * k)])
        # chamber, manifold round the throat, the blanket that closes the hole in the heat shield
        g.lathe([(rt + 0.03 * k, thr - 0.02 * k), (rt + 0.09 * k, thr + 0.1 * k), (rt + 0.09 * k, thr + 0.5 * k), (rt * 0.7, thr + 0.62 * k), (0.0, thr + 0.62 * k)], 20, mat="engine_copper")
        g.lathe([(re * 0.62, thr - 0.13 * k), (re * 0.72, thr - 0.06 * k), (re * 0.98, thr + 0.05 * k), (re * 1.02, thr + 0.16 * k)], 28, crease=60, mat="foam_black")
        a = np.linspace(0, 2 * math.pi, 25)[:-1]
        rr = re * 0.665
        g.tube(np.stack([np.cos(a) * rr, np.full(24, thr * 0.62), np.sin(a) * rr], 1), 0.032 * k, 8, mat="engine_metal", closed=True)
        # turbine exhaust beside the bell, feed line, two actuators, sensor harness
        g.tube(K.fillet([(re * 0.5, thr * 1.04, re * 0.5), (re * 0.82, thr * 0.8, re * 0.82), (re * 0.84, thr * 0.28, re * 0.84)], 0.1 * k), 0.062 * k, 10, mat="engine_dark")
        g.tube(K.fillet([(-re * 0.3, thr * 1.05, re * 0.5), (-re * 0.72, thr * 0.92, re * 0.42), (-re * 0.66, thr * 0.62, re * 0.1)], 0.08 * k), 0.04 * k, 8, mat="engine_metal")
        for b in (3.6, 5.2):
            c, d = math.cos(b), math.sin(b)
            g.rod((c * re * 0.9, thr * 1.06, d * re * 0.9), (c * re * 0.78, thr * 0.56, d * re * 0.78), 0.028 * k, 8, "steel_screw")
            g.rod((c * re * 0.9, thr * 1.06, d * re * 0.9), (c * re * 0.84, thr * 0.8, d * re * 0.84), 0.045 * k, 8, "engine_dark")
        g.tube([(re * 0.2, thr, -re * 0.6), (re * 0.05, thr * 0.7, -re * 0.74), (-re * 0.1, thr * 0.45, -re * 0.86)], 0.012 * k, 5, mat="rubber_black")


def raceway(g, s, a, y0, y1, w, h, mat):
    """Cable duct up the side: covers with gaps between them and a rounded crown."""
    r = s["r"]
    L = 3.2 if r > 1 else 1.35
    n = max(1, round((y1 - y0) / L))
    with g.at(on_skin(a, r - 0.01), R("x", -90)):
        for i in range(n):
            p = y0 + (y1 - y0) * i / n
            q = y0 + (y1 - y0) * (i + 1) / n
            with g.at(T(0, 0, p + 0.012)):
                prof = np.array([(w / 2, 0), (w / 2 * 0.9, -h * 0.75), (w / 2 * 0.62, -h), (-w / 2 * 0.62, -h), (-w / 2 * 0.9, -h * 0.75), (-w / 2, 0)])[::-1]
                g.extrude(prof, q - p - 0.024, mat=mat)
    return n


def plate(g, a, y, w, h, r, out=0.02, mat="hull_white", bolts=True):
    with g.at(on_skin(a, r - 0.012), T(0, y, 0)):
        g.extrude(round_rect(w, h, min(w, h) * 0.12, 2), out + 0.012, cap=0.004, mat=mat, caps=(False, True))
        if bolts:
            for sx in (-1, 1):
                for sy in (-1, 0, 1):
                    g.bolt((sx * w * 0.42, sy * h * 0.42, out + 0.012), (0, 0, 1), 0.012 if r > 1 else 0.007)


def port(g, a, y, r, k):
    """Umbilical plate: a frame, three couplings, a hinged flap standing open."""
    with g.at(on_skin(a, r - 0.02), T(0, y, 0)):
        g.extrude(round_rect(0.62 * k, 0.82 * k, 0.05 * k, 3), 0.05 * k + 0.02, cap=0.008 * k, mat="alu_machined", caps=(False, True))
        for x, yy, q in ((-0.14, 0.2, 0.1), (0.14, 0.2, 0.075), (0, -0.14, 0.13)):
            with g.at(T(x * k, yy * k, 0.05 * k), R("x", 90)):
                g.lathe([(q * k, 0), (q * k, 0.09 * k), (q * k * 0.72, 0.09 * k), (q * k * 0.72, 0.02 * k), (0, 0.02 * k)], 16, mat="engine_metal")
        with g.at(T(0.34 * k, 0, 0.05 * k), R("y", -60)):
            g.box((0.3 * k, 0, 0), (0.6 * k, 0.78 * k, 0.02 * k), mat="alu_brushed")


def grid_fin(g, a, y, r):
    """Folded flat against the interstage: a cast frame with a real lattice."""
    w, h, d = 1.15, 1.45, 0.16
    with g.at(on_skin(a, r + 0.09), T(0, y, 0)):
        for sx in (-1, 1):
            g.box((sx * w / 2, 0, d / 2), (0.05, h, d), mat="engine_metal")
        for sy in (-1, 1):
            g.box((0, sy * h / 2, d / 2), (w, 0.05, d), mat="engine_metal")
        n = 5
        for i in range(-n, n + 1):
            for sg in (-1, 1):
                # diagonal webs clipped to the frame
                x0, y0 = i * w / n, -h / 2
                pts = []
                for t in np.linspace(0, h, 40):
                    x = x0 + sg * t * w / h
                    if -w / 2 <= x <= w / 2:
                        pts.append((x, y0 + t))
                if len(pts) > 3:
                    p, q = pts[0], pts[-1]
                    g.beam((*p, d / 2), (*q, d / 2), rect(0.012, d * 0.9), up=(0, 0, 1), mat="engine_metal", caps=(False, False))
        g.box((0, -h / 2 - 0.16, 0.0), (0.34, 0.34, 0.24), 0.03, mat="engine_dark")
        g.cyl((-0.3, -h / 2 - 0.16, 0.02), (0.3, -h / 2 - 0.16, 0.02), 0.07, 12, 0.01, mat="steel_screw")


def leg(g, a, r):
    """Folded landing leg: a long hollow shell that narrows upwards, with its strut and foot."""
    y0, y1 = 0.75, 9.6
    ys = np.linspace(y0, y1, 12)
    G = []
    for y in ys:
        k = (y - y0) / (y1 - y0)
        w = 0.78 * (1 - k) ** 0.8 + 0.13
        h = 0.34 * (1 - k) ** 0.9 + 0.07
        t = np.linspace(-1, 1, 9)
        x = t * w
        z = h * (1 - np.abs(t) ** 2.6) - (r - np.sqrt(np.maximum(r * r - x * x, 0)))
        G.append(np.stack([x, np.full(9, y), z], 1))
    with g.at(on_skin(a, r)):
        g.sheet(np.array(G), mat="hull_carbon", flip=True)
        g.box((0, 0.62, 0.1), (1.25, 0.3, 0.3), 0.05, mat="engine_dark")
        g.cyl((-0.5, 0.78, 0.2), (0.5, 0.78, 0.2), 0.09, 12, 0.01, mat="steel_screw")
        g.box((0, 9.75, 0.06), (0.36, 0.4, 0.14), 0.03, mat="alu_machined")


def first_stage(g, s):
    r, split, seg, big = s["r"], s["split"], s["seg"], s["r"] > 1
    skin = s["skin"]
    k = r / 1.83
    inter = split - (5.2 if big else 1.7)
    skirt = 1.25 if big else 0.42
    with g.node("first"):
        # engine bay: skirt, recessed heat shield with a collar for each engine
        g.lathe([(r * 0.965, 0.0), (r * 1.012, 0.03 * k), (r * 1.012, skirt - 0.05 * k), (r, skirt)], seg, mat="engine_dark")
        g.lathe([(0, 0.16 * k), (r * 0.955, 0.16 * k), (r * 0.965, 0.0)], seg, mat="foam_black")
        for i in range(-1, 8):
            a = i / 8 * 2 * math.pi
            c = (0, 0) if i < 0 else (math.cos(a) * s["ring"], math.sin(a) * s["ring"])
            with g.at(T(c[0], 0, c[1])):
                g.lathe([(s["re"] * 0.96, 0.15 * k), (s["re"] * 0.98, 0.02 * k), (s["re"] * 1.06, 0.02 * k), (s["re"] * 1.08, 0.15 * k)][::-1], 24, mat="engine_dark")
        # hold-down fittings and drain lines round the skirt
        for i in range(8 if big else 4):
            a = (i + 0.5) / (8 if big else 4) * 2 * math.pi
            with g.at(on_skin(a, r)):
                g.box((0, 0.24 * k, 0.05 * k), (0.34 * k, 0.4 * k, 0.16 * k), 0.03 * k, mat="steel_dark")
                g.cyl((-0.12 * k, 0.16 * k, 0.12 * k), (0.12 * k, 0.16 * k, 0.12 * k), 0.05 * k, 10, mat="steel_screw")
        # tanks
        tube_wall(g, r, skirt, inter, 0.9 if big else 0.4, seg, skin)
        for y in [skirt, inter] + ([13.1, 19.9, 36.6] if big else [5.1, 10.4]):
            band(g, r, y, 0.16 * k + 0.02, 0.018 * k + 0.004, seg, "alu_machined" if not big else skin)
        # raceways, one large and one small, and the lines that cross at the inter-tank
        raceway(g, s, 0.62, skirt + 0.2, inter - 0.1, 0.42 * k + 0.02, 0.17 * k + 0.02, skin)
        raceway(g, s, 3.9, skirt + 0.2, inter * 0.52, 0.2 * k + 0.02, 0.1 * k + 0.01, skin)
        port(g, -1.35, 2.1 * (1 if big else 0.42), r, 0.9 if big else 0.36)
        port(g, -1.35, inter - (1.1 if big else 0.55), r, 0.8 if big else 0.32)
        for a, y, w, h in ((1.4, 3.0, 0.7, 0.9), (2.3, 2.2, 0.5, 0.5), (4.6, 18.4, 0.6, 0.8), (1.9, 19.0, 0.45, 0.6), (5.4, 36.0, 0.5, 0.5), (2.7, 14.2, 0.4, 0.4)):
            plate(g, a, y * (1 if big else inter / 37.3), w * (1 if big else 0.4), h * (1 if big else 0.4), r, 0.016 * k + 0.004, skin)
        # vents: a short stub with a guard
        for y in ((34.6,) if big else (9.9,)):
            with g.at(on_skin(2.5, r - 0.02), T(0, y, 0)):
                with g.at(R("x", 90)):
                    g.lathe([(0.10 * k + 0.02, 0), (0.10 * k + 0.02, 0.12 * k + 0.03), (0.075 * k + 0.012, 0.12 * k + 0.03), (0.075 * k + 0.012, 0.02), (0, 0.02)], 18, mat="engine_metal")
        # interstage: composite skin, its inside, frames, the pusher in the middle, the dome under it
        tube_wall(g, r * 1.002, inter, split - 0.04 * k, 0.8 if big else 0.4, seg, "hull_carbon")
        g.lathe([(r * 0.965, y) for y in rows(split - 0.04 * k, inter + 0.1, 0.9 if big else 0.4)], seg, mat="engine_dark")
        g.lathe([(r * 1.002, split - 0.04 * k), (r * 0.995, split), (r * 0.97, split), (r * 0.965, split - 0.04 * k)], seg, mat="alu_machined")
        for y in rows(inter + 0.6 * k, split - 0.5 * k, 1.1 if big else 0.5):
            g.lathe([(r * 0.965, y - 0.05 * k), (r * 0.925, y - 0.03 * k), (r * 0.925, y + 0.03 * k), (r * 0.965, y + 0.05 * k)][::-1], seg, mat="alu_extrusion")
        t = np.linspace(0, math.pi / 2, 10)
        g.lathe([(r * 0.965 * math.cos(q), inter - 0.1 * k + math.sin(q) * r * 0.42) for q in t], seg, mat="alu_brushed")
        for i in range(4):
            a = i / 4 * 2 * math.pi + 0.4
            g.cyl((math.cos(a) * r * 0.86, inter + 0.1, math.sin(a) * r * 0.86), (math.cos(a) * r * 0.86, split - 0.1, math.sin(a) * r * 0.86), 0.055 * k + 0.008, 10, mat="alu_machined")
        band(g, r, split - 0.14 * k, 0.1 * k, 0.014 * k + 0.003, seg, "alu_machined")
        for i in range(12 if big else 8):
            plate(g, (i + 0.5) / (12 if big else 8) * 2 * math.pi, split - 0.5 * k, 0.16 * k + 0.02, 0.26 * k + 0.02, r, 0.03 * k + 0.004, "alu_machined", bolts=False)
        if big:
            for i in range(4):
                a = math.pi / 4 + i * math.pi / 2
                leg(g, a, r)
                grid_fin(g, a, inter + 3.4, r)
                with g.at(on_skin(a + 0.5, r), T(0, inter + 1.0, 0)):
                    g.box((0, 0, 0.1), (0.5, 0.62, 0.24), 0.06, mat="hull_white")
                    for yy in (-0.14, 0.14):
                        g.cyl((-0.27, yy, 0.12), (-0.2, yy, 0.12), 0.06, 10, mat="engine_dark")


def dome(r, y, k, down, n=9):
    t = np.linspace(0, math.pi / 2, n)
    return [(r * math.cos(q), y - math.sin(q) * k) for q in t][::-1] if down else [(r * math.cos(q), y + math.sin(q) * k) for q in t]


def second_stage(g, s):
    r, split, fair, seg, big = s["r"], s["split"], s["fairing"], s["seg"], s["r"] > 1
    k, rf = r / 1.83, s["rf"]
    neck = fair - (1.5 if big else 0.3)
    with g.node("second"):
        tube_wall(g, r, split + 0.02, neck, 0.8 if big else 0.35, seg, s["skin"])
        g.lathe([(r * 0.955, split), (r, split + 0.02)], seg, mat="alu_machined")
        for y in [split + 0.1 * k, split + 1.5 * k, neck - 0.05 * k]:
            band(g, r, y, 0.14 * k + 0.015, 0.016 * k + 0.004, seg, "alu_machined" if not big else s["skin"])
        raceway(g, s, 0.62, split + 0.25 * k, neck - 0.2 * k, 0.36 * k + 0.02, 0.15 * k + 0.015, s["skin"])
        port(g, -1.35, neck - 1.0 * k - 0.1, r, 0.7 if big else 0.3)
        for a, y, w in ((1.6, 0.8, 0.5), (2.9, 1.1, 0.4), (4.4, 0.7, 0.45)):
            plate(g, a, split + y * k + 0.15, w * k + 0.05, w * k + 0.05, r, 0.014 * k + 0.004, s["skin"])
        with g.at(on_skin(2.3, r - 0.02), T(0, 53.2 if big else 14.3, 0), R("x", 90)):
            g.lathe([(0.08 * k + 0.02, 0), (0.08 * k + 0.02, 0.1 * k + 0.03), (0.06 * k + 0.012, 0.1 * k + 0.03), (0.06 * k + 0.012, 0.02), (0, 0.02)], 16, mat="engine_metal")
        # what the staging shows: aft dome in foil, thrust cone, bottles, plumbing, engine and its long vacuum nozzle
        dk = r * 0.42
        g.lathe(dome(r * 0.955, split, dk, True), seg, mat="mli_silver")
        thr = split - dk - 0.42 * k
        g.lathe([(0.2 * k, thr), (0.34 * k, thr + 0.12 * k), (0.34 * k, thr + 0.34 * k), (0.62 * k, split - dk * 0.93)], 24, mat="engine_copper")
        for i in range(6):
            a = i / 6 * 2 * math.pi
            c, d = math.cos(a), math.sin(a)
            g.rod((c * 0.3 * k, thr + 0.05 * k, d * 0.3 * k), (c * r * 0.62, split - dk * 0.76, d * r * 0.62), 0.03 * k + 0.003, 8, "alu_machined")
            if i % 2:
                with g.at(T(c * r * 0.66, split - dk * 0.80 - 0.1 * k, d * r * 0.66)):
                    t = np.linspace(-math.pi / 2, math.pi / 2, 11)
                    g.lathe([(0.27 * k * math.cos(q), 0.27 * k * math.sin(q)) for q in t], 18, mat="kapton_gold")
            else:
                g.tube(K.fillet([(c * r * 0.5, split - dk * 0.84, d * r * 0.5), (c * r * 0.42, thr + 0.1 * k, d * r * 0.42), (c * 0.3 * k, thr - 0.08 * k, d * 0.3 * k)], 0.2 * k), 0.05 * k, 10, mat="engine_metal")
        bell(g, thr, 0.17 * k, s["exit2"], s["re2"], 0.014 * k + 0.002, "engine_dark", "engine_dark", 56, 20, [(0.12, 0.09 * k, 0.03 * k), (0.42, 0.05 * k, 0.018 * k), (0.68, 0.04 * k, 0.014 * k), (0.86, 0.04 * k, 0.014 * k), (0.99, 0.05 * k, 0.02 * k)])
        a = np.linspace(0, 2 * math.pi, 29)[:-1]
        rr = 0.17 * k + (s["re2"] - 0.17 * k) * (1 - 0.88 ** 1.75) + 0.05 * k
        g.tube(np.stack([np.cos(a) * rr, np.full(28, thr + (s["exit2"] - thr) * 0.12), np.sin(a) * rr], 1), 0.05 * k, 8, mat="engine_metal", closed=True)
        g.tube(K.fillet([(0.3 * k, thr + 0.2 * k, 0.1 * k), (0.62 * k, thr + 0.1 * k, 0.2 * k), (0.66 * k, thr - 0.7 * k, 0.24 * k)], 0.2 * k), 0.07 * k, 10, mat="engine_dark")
        # boat-tail up to the fairing, the deck inside, the adapter cone, the dispenser
        g.lathe([(r, neck), (rf, fair - 0.06 * k), (rf, fair)], seg, crease=8, mat="hull_carbon" if big else s["skin"])
        band(g, rf, fair - 0.03 * k, 0.05 * k + 0.01, 0.01 * k + 0.003, seg, "alu_machined")
        g.lathe([(rf, fair), (rf * 0.80, fair), (rf * 0.78, fair + 0.02), (rf * 0.62, fair + 0.02)], seg, mat="hull_carbon")
        g.lathe([(rf * 0.62, fair + 0.02), (rf * 0.44, fair + 0.15), (0, fair + 0.15)], seg, crease=20, mat="hull_carbon")
        deck_detail(g, rf, fair, big)
        n = 24 if big else 12
        for i in range(n):
            a = i / n * 2 * math.pi
            g.bolt((math.cos(a) * rf * 0.72, fair + 0.02, math.sin(a) * rf * 0.72), (0, 1, 0), 0.028 if big else 0.009, washer=True)
        # dispenser: an open box on a foot, its lid swung back, two latches, a harness to the deck. The satellite stands 0.6 m up.
        top, w, d = fair + 0.60, 0.17, 0.29
        g.box((0, fair + 0.165, 0), (w + 0.1, 0.03, d + 0.1), 0.006, mat="alu_machined")
        for x, z, a, b in ((-w / 2, 0, 0.008, d), (w / 2, 0, 0.008, d), (0, -d / 2, w, 0.008), (0, d / 2, w, 0.008)):
            g.box((x, (fair + 0.18 + top) / 2, z), (a, top - fair - 0.18, b), 0.002, mat="anodised_black")
        g.box((0, fair + 0.2, 0), (w, 0.02, d), mat="alu_brushed")
        for y in (0.26, 0.40, 0.54):
            for x in (-1, 1):
                g.box((x * (w / 2 + 0.008), fair + y, 0), (0.012, 0.018, d + 0.02), 0.003, mat="alu_machined")
        for z in (-0.1, 0.1):
            g.cyl((w / 2 + 0.004, top - 0.01, z - 0.02), (w / 2 + 0.004, top - 0.01, z + 0.02), 0.009, 10, mat="steel_screw")
        g.tube(K.spline([(-w / 2 - 0.02, fair + 0.3, 0.05), (-w / 2 - 0.1, fair + 0.2, 0.08), (-0.26, fair + 0.165, 0.14), (-0.31, fair + 0.16, 0.02)], 6), 0.007, 6, mat="wire_white")
        if big:
            # the others who share the ride, each on its own ring
            # Five have left already: their rings stay, and the gaps leave ours free to be seen and to go.
            for i in range(7):
                a = (i + 0.5) / 7 * 2 * math.pi + 0.25
                h, ww = 0.5 + 0.35 * ((i * 5) % 3) / 2, 0.44 + 0.14 * (i % 2)
                with g.at(T(math.cos(a) * 1.42, fair + 0.16, math.sin(a) * 1.42), R("y", -math.degrees(a))):
                    if i not in (3, 4):
                        g.lathe([(0.2, 0), (0.2, 0.05), (0.185, 0.06), (0.17, 0.05), (0.17, 0)], 32, crease=30, mat="alu_machined")
                        for j in range(12):
                            q = j / 12 * 2 * math.pi
                            g.bolt((math.cos(q) * 0.185, 0.058, math.sin(q) * 0.185), (0, 1, 0), 0.006)
                    else:
                        neighbour(g, i, ww, h)
        with g.node("dispenser_door", (w / 2 + 0.004, top - 0.01, 0)):
            with g.at(T(w / 2 + 0.004, top - 0.01, 0), R("z", -118)):
                g.box((-w / 2, 0.012, 0), (w, 0.008, d), 0.002, mat="alu_brushed")
                for z in (-0.08, 0.08):
                    g.box((-w / 2, 0.02, z), (w * 0.9, 0.01, 0.012), 0.002, mat="alu_machined")


def deck_detail(g, rf, fair, big):
    """The payload deck as it is built: panels with a sealed seam between them, rows of inserts, trays with cable, clamps."""
    k = rf / 2.6
    lean = math.atan2(0.13, rf * 0.18)
    n = 14 if big else 6
    for i in range(n):
        a = (i + 0.5) / n * 2 * math.pi
        c, d = math.cos(a), math.sin(a)
        g.bar((c * rf * 0.44, fair + 0.152, d * rf * 0.44), (c * rf * 0.62, fair + 0.024, d * rf * 0.62), 0.030 * k + 0.004, 0.006, mat="alu_machined")
        g.bar((c * rf * 0.16, fair + 0.152, d * rf * 0.16), (c * rf * 0.44, fair + 0.152, d * rf * 0.44), 0.022 * k + 0.003, 0.005, mat="alu_machined")
        for q in (0.24, 0.32, 0.40):
            for e in (-0.05, 0.05):
                x, z = math.cos(a + e / q * 0.4), math.sin(a + e / q * 0.4)
                g.bolt((x * rf * q, fair + 0.150, z * rf * q), (0, 1, 0), 0.007 if big else 0.004)
    for q, y in ((0.62, 0.024), (0.44, 0.153), (0.17, 0.153)):
        g.lathe([(rf * q + 0.02 * k + 0.003, fair + y - 0.004), (rf * q + 0.016 * k + 0.002, fair + y + 0.006), (rf * q - 0.016 * k - 0.002, fair + y + 0.006), (rf * q - 0.02 * k - 0.003, fair + y - 0.004)], 72 if big else 40, crease=20, mat="alu_machined")
    # two cable trays from the dispenser to the edge: a bundle of three, tied down, ending in connectors
    for a in ((0.62, 3.75) if big else (0.9,)):
        c, d = math.cos(a), math.sin(a)
        for j, m in enumerate(("rubber_black", "wire_white", "rubber_black")):
            o = (j - 1) * (0.008 * k + 0.003)
            r = 0.003 * k + 0.0015
            y = r + 0.004
            path = [(c * 0.2 - d * o, fair + 0.15 + y, d * 0.2 + c * o), (c * rf * 0.44 - d * o, fair + 0.152 + y, d * rf * 0.44 + c * o), (c * rf * 0.62 - d * o, fair + 0.026 + y, d * rf * 0.62 + c * o), (c * rf * 0.76 - d * o, fair + 0.022 + y, d * rf * 0.76 + c * o)]
            g.tube(path, r, 6, mat=m)
        for q in (0.2, 0.28, 0.36, 0.44):
            with g.at(T(c * rf * q, fair + 0.156, d * rf * q), R("y", -math.degrees(a))):
                g.box((0, 0.008 * k, 0), (0.02 * k + 0.004, 0.022 * k + 0.004, 0.09 * k + 0.012), 0.002, mat="anodised_black")
        with g.at(T(c * rf * 0.74, fair + 0.03, d * rf * 0.74), R("y", -math.degrees(a))):
            g.box((0, 0.02 * k, 0), (0.10 * k + 0.01, 0.05 * k + 0.008, 0.16 * k + 0.01), 0.004, mat="alu_machined")
    # a camera and two small boxes of the stage's own, so that the open floor is not empty
    for a, q, w in ((2.4, 0.34, 0.16), (5.35, 0.30, 0.12)) if big else ((2.5, 0.3, 0.07),):
        with g.at(T(math.cos(a) * rf * q, fair + 0.15, math.sin(a) * rf * q), R("y", -math.degrees(a) + 12)):
            g.box((0, w * 0.35, 0), (w, w * 0.7, w * 1.3), w * 0.04, mat="anodised_black")
            for e in (-0.4, 0.0, 0.4):
                g.cyl((w * 0.5, w * 0.35, e * w), (w * 0.64, w * 0.35, e * w), w * 0.10, 12, mat="alu_machined")
            for sx in (-1, 1):
                g.box((0, 0.004, sx * w * 0.78), (w * 0.8, 0.008, w * 0.28), 0.002, mat="alu_machined")
                g.bolt((0, 0.008, sx * w * 0.80), (0, 1, 0), 0.006)


def neighbour(g, i, ww, h):
    """Another satellite that shares the ride. Origin on its separation ring; +x points away from the middle of the deck."""
    b, t = 0.12, 0.12 + h      # bottom and top of the body
    skin = ("kapton_gold", "alu_brushed", "anodised_black")[i % 3]
    e = ww / 2
    # ring with its clamp band
    g.lathe([(0.2, 0), (0.2, 0.05), (0.13, 0.08), (0.13, b)], 24, mat="alu_machined")
    g.lathe([(0.2, 0.012), (0.212, 0.018), (0.212, 0.036), (0.2, 0.042)], 24, crease=20, mat="steel_screw")
    for j in range(8):
        q = j / 8 * 2 * math.pi
        g.box((math.cos(q) * 0.21, 0.027, math.sin(q) * 0.21), (0.02, 0.03, 0.02), 0.002, mat="anodised_black")
    g.box((0, (b + t) / 2, 0), (ww - 0.03, h - 0.02, ww - 0.03), 0.01, mat=skin)
    # the frame: four posts and eight rails with screws, standing proud of the panels
    for x in (-1, 1):
        for z in (-1, 1):
            g.box((x * (e - 0.012), (b + t) / 2, z * (e - 0.012)), (0.024, h, 0.024), 0.003, mat="alu_machined")
        for y in (b + 0.012, t - 0.012):
            g.box((x * (e - 0.012), y, 0), (0.022, 0.024, ww - 0.05), 0.002, mat="alu_machined")
            g.box((0, y, x * (e - 0.012)), (ww - 0.05, 0.024, 0.022), 0.002, mat="alu_machined")
    for s in range(4):         # the four sides: solar panel, solar panel, radiator with boxes, folded antenna
        with g.at(R("y", 90 * s), T(0, 0, e - 0.014)):
            kind = (s + i) % 4
            pw, ph, y0 = ww - 0.07, h - 0.07, (b + t) / 2
            for x in (-1, 1):
                for y in np.linspace(b + 0.03, t - 0.03, 5):
                    g.bolt((x * (e - 0.012), y, 0.014), (0, 0, 1), 0.0045)
            if kind in (0, 1):
                g.box((0, y0, 0.006), (pw, ph, 0.010), 0.001, mat="anodised_black")
                nx = max(3, round(pw / 0.075))
                ny = max(4, round(ph / 0.075))
                cw, ch = pw / nx, ph / ny
                for a in range(nx):
                    for c in range(ny):
                        g.quad((-pw / 2 + a * cw + 0.003, y0 - ph / 2 + c * ch + 0.003, 0.0118), (cw - 0.006, 0, 0), (0, ch - 0.006, 0), mat="solar_cell")
                    for f in (0.3, 0.7):
                        g.quad((-pw / 2 + (a + f) * cw - 0.0009, y0 - ph / 2 + 0.003, 0.0124), (0.0018, 0, 0), (0, ph - 0.006, 0), mat="alu_brushed")
            elif kind == 2:
                # the body's own skin shows between these
                g.box((-pw * 0.18, y0 + ph * 0.16, 0.006), (pw * 0.56, ph * 0.6, 0.010), 0.002, mat="mli_silver")
                for y in np.linspace(y0 - ph * 0.08, y0 + ph * 0.40, 6):
                    g.box((-pw * 0.18, y, 0.013), (pw * 0.5, 0.005, 0.006), mat="alu_machined")
                g.cyl((pw * 0.30, y0 + ph * 0.28, 0), (pw * 0.30, y0 + ph * 0.28, 0.075), 0.036, 20, 0.003, mat="anodised_black")
                g.cyl((pw * 0.30, y0 + ph * 0.28, 0.07), (pw * 0.30, y0 + ph * 0.28, 0.0762), 0.028, 20, mat="engine_dark")
                g.box((pw * 0.22, y0 - ph * 0.28, 0.022), (pw * 0.4, ph * 0.22, 0.044), 0.004, mat="alu_machined")
                for q in range(4):
                    g.cyl((pw * (0.08 + 0.095 * q), y0 - ph * 0.28, 0.044), (pw * (0.08 + 0.095 * q), y0 - ph * 0.28, 0.058), 0.011, 12, mat="anodised_black")
                g.tube(K.spline([(pw * 0.08, y0 - ph * 0.28, 0.056), (0, y0 - ph * 0.32, 0.066), (-pw * 0.2, y0 - ph * 0.34, 0.016), (-pw * 0.38, y0 - ph * 0.30, 0.012), (-pw * 0.42, y0 + ph * 0.1, 0.012)], 6), 0.0045, 6, mat="wire_white")
            else:
                # a flat antenna folded against the side, on two hinges, held down at the corners
                g.box((0, y0, 0.026), (pw * 0.86, ph * 0.84, 0.014), 0.003, mat="hull_white")
                for a in range(4):
                    for c in range(5):
                        g.box((pw * 0.86 * (a - 1.5) / 4.3, y0 + ph * 0.84 * (c - 2) / 5.4, 0.0345), (pw * 0.13, pw * 0.13, 0.003), mat="engine_copper")
                for x in (-1, 1):
                    g.cyl((x * pw * 0.28 - 0.03, y0 - ph * 0.45, 0.024), (x * pw * 0.28 + 0.03, y0 - ph * 0.45, 0.024), 0.011, 12, mat="steel_screw")
                    g.box((x * pw * 0.37, y0 + ph * 0.37, 0.036), (0.03, 0.03, 0.012), 0.003, mat="alu_machined")
    # the top: a lid with its own seams, a patch antenna, a horn, a lifting point at each corner
    g.box((0, t + 0.003, 0), (ww - 0.05, 0.012, ww - 0.05), 0.002, mat="alu_brushed" if i % 2 else "kapton_gold")
    g.box((-ww * 0.18, t + 0.016, ww * 0.16), (ww * 0.3, 0.014, ww * 0.3), 0.002, mat="hull_white")
    g.box((-ww * 0.18, t + 0.025, ww * 0.16), (ww * 0.18, 0.004, ww * 0.18), 0.001, mat="engine_copper")
    g.lathe([(0.016, t), (0.018, t + 0.03), (0.045, t + 0.09), (0.042, t + 0.09), (0.014, t + 0.03)], 20, mat="alu_machined")
    for x in (-1, 1):
        for z in (-1, 1):
            g.cyl((x * ww * 0.38, t, z * ww * 0.38), (x * ww * 0.38, t + 0.024, z * ww * 0.38), 0.010, 10, mat="steel_screw")


def half(g, s, name, turn):
    rf, fair, h, big = s["rf"], s["fairing"], s["h"] - s["fairing"], s["r"] > 1
    k = rf / 2.6
    th = 0.05 * k + 0.012
    # straight for a little over half, then a blunt ogive
    prof = [(rf, y) for y in rows(0, h * 0.52, 0.7 * (h / 13.2) + 0.1)]
    for i in range(1, 21):
        q = 1 - (1 - i / 20) ** 1.8
        prof.append((max(rf * (1 - q ** 1.85) ** 0.62, 0.0), h * (0.52 + 0.48 * q)))
    prof = np.array(prof)
    tg = np.gradient(prof, axis=0)
    nm = np.stack([tg[:, 1], -tg[:, 0]], 1) / np.linalg.norm(tg, axis=1, keepdims=True)
    inn = prof - nm * th
    inn[:, 0] = np.maximum(inn[:, 0], 0)
    seg = s["seg"] // 2
    with g.node(name, (0, fair, 0)):
        with g.at(T(0, fair, 0), R("y", -90 + turn)):
            g.lathe(prof, seg, arc=180, mat=s["nose"])
            g.lathe(inn[::-1], seg, arc=180, mat="foam_quilt")
            # the edge where the halves meet: the shell's thickness, a flange inside, latches
            for sx in (1, -1):
                G = np.stack([np.stack([prof[:, 0] * sx, prof[:, 1], np.zeros(len(prof))], 1), np.stack([inn[:, 0] * sx, inn[:, 1], np.zeros(len(prof))], 1)])
                g.sheet(G, mat="alu_machined", flip=sx > 0, normals=np.broadcast_to([0.0, 0.0, -1.0 if sx > 0 else 1.0], G.shape))
                off = [(p[0] * sx, p[1], -0.035 * k - 0.004) for p in prof[:-1] + nm[:-1] * 0.004]
                g.tube(off, 0.018 * k + 0.003, 6, mat="alu_machined")
                for i, y in enumerate(rows(0.4 * k, h * 0.5, 0.95 * k + 0.1)):
                    x = (rf - th - 0.05 * k) * sx
                    g.box((x, y, -0.07 * k), (0.09 * k, 0.2 * k, 0.11 * k), 0.01 * k, mat="alu_machined")
                    if i % 2:
                        g.cyl((x, y + 0.25 * k, -0.02 * k), (x, y + 0.25 * k, -0.34 * k), 0.035 * k, 10, mat="steel_screw")
            # ribs: rings and stringers, standing in from the skin
            for y in rows(0.35 * k, h * 0.88, 1.15 * k + 0.12):
                j = float(np.interp(y, inn[:, 1], inn[:, 0]))
                d = 0.055 * k + 0.004
                g.lathe([(j + 0.01, y + 0.035 * k), (j - d, y + 0.025 * k), (j - d, y - 0.025 * k), (j + 0.01, y - 0.035 * k)], seg, arc=180, mat="alu_extrusion")
            for i in range(1, 8):
                a = math.radians(i * 180 / 8)
                n = int(len(inn) * 0.86)
                g.tube([(math.cos(a) * p[0], p[1], -math.sin(a) * p[0]) for p in inn[:n]], 0.022 * k + 0.003, 4, mat="alu_extrusion")
            # vents near the base, outside
            for i in range(5 if big else 3):
                a = (i + 1) / (6 if big else 4) * math.pi
                with g.at(K.frame((math.cos(a) * (rf - 0.01), 0.5 * k + 0.1, -math.sin(a) * (rf - 0.01)), (math.cos(a), 0, -math.sin(a)))):
                    g.extrude(round_rect(0.26 * k, 0.16 * k, 0.03 * k, 2), 0.022, cap=0.004, mat="engine_dark", caps=(False, True))
            g.lathe([(rf + 0.004, 0.0), (rf + 0.012 * k + 0.004, 0.01), (rf + 0.012 * k + 0.004, 0.12 * k), (rf - 0.001, 0.13 * k)], seg, arc=180, mat="alu_machined")


def build(s):
    g = Geo(s["file"], None)
    engine(g, s)
    first_stage(g, s)
    second_stage(g, s)
    half(g, s, "half_l", 0)
    half(g, s, "half_r", 180)
    return g


def only(g, *names):
    h = Geo("part", None)
    h.nodes, h.parts = g.nodes, [p for p in g.parts if p[0] in names]
    return h


entries = []
for kind, s in SPECS.items():
    g = build(s)
    group = {"engine": ("engine",), "first": ("first",), "second": ("second", "dispenser_door"), "dispenser_door": ("second", "dispenser_door"), "half_l": ("half_l",), "half_r": ("half_r",)}
    trees = {n: soup([only(g, *q)]) for n, q in group.items()}
    k = s["r"] / 1.83
    rng = np.random.default_rng(3)

    def color(P, N, mat, node):
        ao = shade(P, N, trees[node], sky=26, reach=3.2 * k if node != "half_l" and node != "half_r" else 9 * k)[:, 0]
        # shade() darkens the ground half; here only what the rocket itself hides may count
        base = shade(P, N, FREE, sky=26, reach=1)[:, 0]
        ao = np.clip(ao / np.maximum(base, 0.05), 0, 1)
        y = P[:, 1]
        frost = np.zeros(len(P))
        if node in ("first", "second") and mat in ("hull_white", "hull_carbon", "alu_machined"):
            for a, b in s["lox"]:
                e = 0.7 * k + 0.12
                frost = np.maximum(frost, np.clip((y - a) / e, 0, 1) * np.clip((b - y) / e, 0, 1))
        soot = np.exp(-np.maximum(y, 0) / (s["r"] * 2.6)) if node == "first" else (np.full(len(P), 0.6) if node == "engine" else np.zeros(len(P)))
        if node == "first" and mat == "hull_carbon" and s["r"] > 1:
            soot = np.maximum(soot, 0.25)
        return np.stack([np.sqrt(ao), frost, np.sqrt(np.clip(soot, 0, 1))], 1)

    from mathutils.bvhtree import BVHTree
    FREE = BVHTree.FromPolygons([(0, -900, 0), (0.001, -900, 0), (0, -900, 0.001)], [(0, 1, 2)])
    entries.append(export(g, color, "rockets.py"))
hand_over(entries)
