"""The two rockets: rocket-light.glb and rocket-heavy.glb. Run through `node assets/blender/build.mjs launch/rockets.py`.

Original designs without any mark. Numbers must agree with web/src/game/places/rocket/spec.ts (a test compares them).
Nodes: first, engine (one, the game sets the nine of them), second, vac (its engine) and cargo (the deck and all on it) under it,
half_l (+x side), half_r, dispenser_door. The outside wears one wrapped picture (skin_heavy, skin_light): where welds, doors and
raceways sit is in _skin.py, shared with the painter of that picture (assets/textures/launch.py).
Vertex colours: r = sky seen, g = how hot the vacuum nozzle runs, b = heat tint of the bells.
Origin = middle of the first stage's base."""
from __future__ import annotations

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _skin  # noqa: E402
from _site import Geo, R, T, V, export, hand_over, np, rect, round_rect, shade, soup, unit, K  # noqa: E402

SPECS = {
    "light": dict(kind="light", file="rocket-light", h=18.0, r=0.6, rf=0.62, split=12.1, fairing=15.5, exit1=-0.34, exit2=10.8, re=0.125, re2=0.42, ring=0.4,
                  skin="skin_light", nose="skin_light", seg=72),
    "heavy": dict(kind="heavy", file="rocket-heavy", h=70.0, r=1.83, rf=2.6, split=42.5, fairing=56.8, exit1=-1.0, exit2=39.0, re=0.46, re2=1.3, ring=1.22,
                  skin="skin_heavy", nose="skin_heavy", seg=96),
}
for _k, _s in SPECS.items():
    _s["on"] = _skin.SKIN[_k]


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


def turned(g, rad, ys, n, mat, inside=False):
    """Surface of revolution whose radius may vary round the ring: rad(angle, row) -> metres. Closes without a seam in its shading."""
    a = -np.linspace(0, 2 * math.pi, n + 1)
    Rr = np.stack([rad(a, i) for i in range(len(ys))], 1)
    G = np.stack([np.cos(a)[:, None] * Rr, np.broadcast_to(ys, Rr.shape), np.sin(a)[:, None] * Rr], 2)
    E = np.concatenate([G[-2:-1], G, G[1:2]])
    nm = np.cross(np.gradient(E, axis=0), np.gradient(E, axis=1))[1:-1]
    nm /= np.maximum(np.linalg.norm(nm, axis=2, keepdims=True), 1e-12)
    g.sheet(G, mat=mat, flip=inside, normals=nm)


def contour(r0, r1, k):
    return r0 + (r1 - r0) * (1 - (1 - k) ** 1.75)


def engine(g, s):
    """One first-stage engine, origin at the middle of its nozzle exit: a bell brazed from tubes, hoops round it, the pump beside it."""
    re, up = s["re"], -s["exit1"]
    k = re / 0.46
    big = s["r"] > 1
    thr, rt = up * 0.98, re * 0.34
    with g.node("engine"):
        q = np.linspace(1, 0, 11)
        ys, rs = thr * (1 - q), contour(rt, re, q) + 0.02 * k
        tubes = 28
        turned(g, lambda a, i: rs[i] + 0.007 * k * np.abs(np.cos(a * tubes / 2)), ys, tubes * 4 if big else 28, "engine_metal")
        g.lathe([(r - 0.02 * k, y) for r, y in zip(rs[::-1], ys[::-1])], 36 if big else 20, mat="engine_dark")
        g.lathe([(re, 0), (re + 0.03 * k, -0.012 * k), (re + 0.045 * k, 0.012 * k), (re + 0.045 * k, 0.05 * k), (re + 0.02 * k, 0.06 * k)], 36 if big else 20, crease=20, mat="engine_metal")
        for c in (0.24, 0.42, 0.60, 0.78):
            band(g, float(contour(rt, re, c)) + 0.026 * k, thr * (1 - c), 0.035 * k, 0.016 * k, 36 if big else 20, "engine_metal")
        # chamber, its injector dome, the blanket that closes the hole in the heat shield
        g.lathe([(rt + 0.03 * k, thr - 0.02 * k), (rt + 0.09 * k, thr + 0.1 * k), (rt + 0.09 * k, thr + 0.5 * k), (rt * 0.7, thr + 0.62 * k), (0.0, thr + 0.62 * k)], 20, mat="engine_metal")
        boot = [(re * 0.60, thr - 0.16 * k)]
        for i in range(5):
            boot += [(re * (0.70 + 0.07 * i), thr - (0.145 - 0.06 * i) * k), (re * (0.71 + 0.07 * i), thr - (0.10 - 0.06 * i) * k)]
        g.lathe(boot, 28 if big else 18, crease=70, mat="foam_black")
        # inlet manifold with its feed, wrapped exhaust duct of the turbine, pump and volutes, actuators, harness
        a = np.linspace(0, 2 * math.pi, 29)[:-1]
        rr = float(contour(rt, re, 0.33)) + 0.045 * k
        g.tube(np.stack([np.cos(a) * rr, np.full(28, thr * 0.67), np.sin(a) * rr], 1), 0.034 * k, 8 if big else 6, mat="engine_metal", closed=True)
        w = np.linspace(0.5, 2.3, 12)
        ex = [(math.cos(b) * (rr + 0.10 * k), thr * (0.86 - 0.16 * i / 11), math.sin(b) * (rr + 0.10 * k)) for i, b in enumerate(w)]
        g.tube(ex, np.linspace(0.05, 0.085, 12) * k, 10 if big else 7, mat="engine_dark")
        b = 2.3
        g.tube(K.fillet([ex[-1], (math.cos(b + 0.25) * re * 1.0, thr * 0.60, math.sin(b + 0.25) * re * 1.0), (math.cos(b + 0.3) * re * 1.08, thr * 0.22, math.sin(b + 0.3) * re * 1.08)], 0.12 * k), 0.075 * k, 10 if big else 7, mat="engine_dark")
        c, d = math.cos(3.9), math.sin(3.9)
        px, pz = c * re * 0.86, d * re * 0.86
        with g.at(T(px, 0, pz)):
            g.lathe([(0, thr * 0.50), (0.05 * k, thr * 0.50), (0.06 * k, thr * 0.55), (0.10 * k, thr * 0.58), (0.10 * k, thr * 0.66), (0.065 * k, thr * 0.69), (0.065 * k, thr * 0.76), (0.115 * k, thr * 0.79), (0.115 * k, thr * 0.90), (0.06 * k, thr * 0.95)], 18 if big else 10, crease=30, mat="engine_metal")
        for y, r_ in ((thr * 0.62, 0.032), (thr * 0.845, 0.040)):
            v = np.linspace(0, 5.2, 14)
            g.tube([(px + math.cos(3.9 + 2 + t) * 0.12 * k, y, pz + math.sin(3.9 + 2 + t) * 0.12 * k) for t in v], np.linspace(0.6, 1.1, 14) * r_ * k, 7, mat="engine_metal")
        g.tube(K.fillet([(px, thr * 0.62, pz), (px * 0.95 + 0.1 * k, thr * 0.60, pz * 0.80), (c * rr * 0.98 + 0.12 * k, thr * 0.67, d * rr)], 0.05 * k), 0.036 * k, 8, mat="engine_metal")
        for b in (0.0, 5.2):
            c, d = math.cos(b), math.sin(b)
            g.rod((c * re * 1.0, thr * 1.02, d * re * 1.0), (c * re * 0.80, thr * 0.58, d * re * 0.80), 0.026 * k, 8, "alu_machined")
            g.rod((c * re * 1.0, thr * 1.02, d * re * 1.0), (c * re * 0.90, thr * 0.80, d * re * 0.90), 0.048 * k, 8, "engine_dark")
        if big:
            g.tube(K.spline([(re * 0.25, thr, -re * 0.6), (re * 0.10, thr * 0.7, -re * 0.80), (re * 0.02, thr * 0.45, -re * 0.92), (-re * 0.2, thr * 0.40, -re * 0.93)], 4), 0.013, 5, mat="foam_black")


def raceway(g, s, a, y0, y1, w, h, mat):
    """Cable duct up the side: covers of unequal length with a clamp over every joint, on a flange with screws."""
    r = s["r"]
    k = r / 1.83
    L = 2.35 if r > 1 else 0.98
    n = max(1, round((y1 - y0) / L))
    prof = lambda w, h: np.array([(w / 2, 0), (w / 2 * 0.94, -h * 0.70), (w / 2 * 0.78, -h * 0.95), (w / 2 * 0.60, -h), (-w / 2 * 0.60, -h), (-w / 2 * 0.78, -h * 0.95), (-w / 2 * 0.94, -h * 0.70), (-w / 2, 0)])[::-1]
    with g.at(on_skin(a, r - 0.012 * k), R("x", -90)):
        for i in range(n):
            p, q = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n
            with g.at(T(0, 0, p + 0.008)):
                g.extrude(prof(w, h), q - p - 0.016, cap=0.006 * k, mat=mat, caps=(i == 0, i == n - 1))
                g.extrude(np.array([(w / 2 + 0.05 * k, 0), (w / 2 + 0.05 * k, -0.022 * k), (-w / 2 - 0.05 * k, -0.022 * k), (-w / 2 - 0.05 * k, 0)])[::-1], q - p - 0.016, mat=mat, caps=(False, False))
            if i:
                with g.at(T(0, 0, p - 0.045 * k)):
                    g.extrude(prof(w + 0.03 * k, h + 0.014 * k), 0.09 * k, cap=0.005 * k, mat="alu_machined")
            m = 5 if r > 1 else 3
            for j in range(m):
                for sx in (-1, 1):
                    g.bolt((sx * (w / 2 + 0.028 * k), -0.022 * k, p + (q - p) * (j + 0.5) / m), (0, -1, 0), 0.013 * k + 0.001, n=5, mat="alu_machined")


def panel(g, a, y, w, h, r, out, mat, c=0.012, bolts=0, bolt=0.011):
    """A plate bent to the hull, its edge a chamfer that shades round. bolts = screws along each side."""
    c = min(c, w * 0.2, h * 0.2)
    xs = np.concatenate([[-w / 2], np.linspace(-w / 2 + c, w / 2 - c, max(3, int(w / (0.16 * r)) + 2)), [w / 2]])
    ys = np.array([-h / 2, -h / 2 + c, h / 2 - c, h / 2])
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    ex = np.where(np.arange(len(xs)) == 0, -1, np.where(np.arange(len(xs)) == len(xs) - 1, 1, 0))[:, None] * np.ones(4)
    ey = np.ones((len(xs), 1)) * np.array([-1, 0, 0, 1])
    o = np.where((ex != 0) | (ey != 0), -0.004, out)
    b = X / r
    G = np.stack([np.sin(b) * (r + o), y + Y, np.cos(b) * (r + o) - r], 2)
    nm = np.stack([np.sin(b) + ex * 1.3, ey * 1.3, np.cos(b)], 2)
    nm /= np.linalg.norm(nm, axis=2, keepdims=True)
    with g.at(on_skin(a, r)):
        g.sheet(G, mat=mat, normals=nm)
        if bolts:
            pts = [(sx * (w / 2 - 2.6 * c), yy) for sx in (-1, 1) for yy in np.linspace(-h / 2 + 2.6 * c, h / 2 - 2.6 * c, bolts)]
            pts += [(x, sy * (h / 2 - 2.6 * c)) for sy in (-1, 1) for x in np.linspace(-w / 2 + 2.6 * c, w / 2 - 2.6 * c, max(2, round(bolts * w / h)))[1:-1]]
            for x, yy in pts:
                b = x / r
                g.bolt((math.sin(b) * (r + out), y + yy, math.cos(b) * (r + out) - r), (math.sin(b), 0, math.cos(b)), bolt, n=5, mat="alu_machined")


def door(g, a, y, w, h, r, mat, big, handle=True):
    """An access door the height of a man's arm: a raised frame, the lid in it, screws, a sunk handle and two hinges."""
    k = 1.0 if big else 0.36
    panel(g, a, y, w, h, r, 0.014 * k + 0.001, mat, 0.012 * k, 6 if big else 4, 0.009 * k + 0.001)
    panel(g, a, y, w * 0.70, h * 0.72, r + 0.013 * k, 0.010 * k, mat, 0.008 * k)
    if handle:
        with g.at(on_skin(a, r + 0.022 * k), T(0, y, 0)):
            g.box((w * 0.20, 0, 0.004 * k), (0.035 * k, 0.12 * k, 0.012 * k), mat="engine_dark")
            for sy in (-1, 1):
                g.cyl((-w * 0.37, sy * h * 0.24 - 0.04 * k, 0.002), (-w * 0.37, sy * h * 0.24 + 0.04 * k, 0.002), 0.013 * k, 6, mat="alu_machined")


def port(g, a, y, r, k):
    """Umbilical plate: a frame, three couplings, a hinged flap standing open."""
    panel(g, a, y, 0.86 * k, 1.06 * k, r, 0.02 * k, "alu_machined", 0.014 * k, 5, 0.012 * k)
    with g.at(on_skin(a, r - 0.02), T(0, y, 0)):
        g.extrude(round_rect(0.62 * k, 0.82 * k, 0.05 * k, 3), 0.07 * k + 0.02, cap=0.008 * k, mat="alu_machined", caps=(False, True))
        for x, yy, q in ((-0.14, 0.2, 0.1), (0.14, 0.2, 0.075), (0, -0.14, 0.13)):
            with g.at(T(x * k, yy * k, 0.07 * k), R("x", 90)):
                g.lathe([(q * k, 0), (q * k, 0.09 * k), (q * k * 0.72, 0.09 * k), (q * k * 0.72, 0.02 * k), (0, 0.02 * k)], 16, mat="alu_machined")
        with g.at(T(0.34 * k, 0, 0.07 * k), R("y", -60)):
            g.box((0.13 * k, 0, 0), (0.26 * k, 0.6 * k, 0.02 * k), mat="engine_dark")


def vent_valve(g, a, y, r, k):
    """Where the cold vapour leaves: a plate, a short polished stub with a lip, its mouth dark."""
    panel(g, a, y, 0.46 * k, 0.46 * k, r, 0.02 * k, "alu_machined", 0.012 * k, 4, 0.012 * k)
    with g.at(on_skin(a, r), T(0, y, 0), R("x", 90)):
        g.lathe([(0.13 * k, 0), (0.12 * k, 0.05 * k), (0.12 * k, 0.12 * k), (0.145 * k, 0.13 * k), (0.145 * k, 0.17 * k), (0.105 * k, 0.17 * k), (0.10 * k, 0.03 * k), (0, 0.03 * k)], 20, crease=30, mat="alu_machined")


def antenna(g, a, y, r, k, mat="hull_white"):
    """A flat patch under its cover."""
    panel(g, a, y, 0.24 * k, 0.34 * k, r, 0.035 * k, mat, 0.03 * k)


def lug(g, a, y, r, k):
    """A lifting point: a pad, an ear with a hole."""
    with g.at(on_skin(a, r - 0.004), T(0, y, 0)):
        g.box((0, 0, 0.012 * k), (0.20 * k, 0.26 * k, 0.03 * k), 0.006 * k, mat="alu_machined")
        with g.at(T(-0.02 * k, 0, 0.02 * k), R("y", 90)):
            g.extrude(round_rect(0.13 * k, 0.12 * k, 0.05 * k, 3), 0.04 * k, cap=0.006 * k, mat="alu_machined")
        g.cyl((-0.026 * k, 0, 0.045 * k), (0.026 * k, 0, 0.045 * k), 0.025 * k, 10, mat="engine_dark")


def leg(g, a, r):
    """Folded landing leg: a hollow shell with a flat crown and a raised spine, hinged at the foot of the rocket, latched along its edges."""
    y0, y1 = 0.80, 9.6
    ys = np.concatenate([[y0, y0 + 0.02], np.linspace(y0 + 0.35, y1 - 0.25, 11), [y1 - 0.02, y1]])
    # across: foot of the side, side, edge of the crown, crown, spine
    tx = np.array([1.0, 0.985, 0.93, 0.80, 0.34, 0.27, 0.0])
    tz = np.array([0.0, 0.42, 0.62, 0.80, 0.86, 1.0, 1.0])
    tx, tz = np.concatenate([-tx, tx[-2::-1]]), np.concatenate([tz, tz[-2::-1]])
    G, W = [], []
    for y in ys:
        k = (y - y0) / (y1 - y0)
        w = 0.80 * (1 - k) ** 0.85 + 0.15
        h = 0.32 * (1 - k) ** 0.8 + 0.10
        end = 0.0 if y in (y0, y1) else 1.0
        x = tx * w
        G.append(np.stack([x, np.full(len(x), y), tz * h * end - (r - np.sqrt(np.maximum(r * r - x * x, 0))) - 0.01], 1))
        W.append((w, h))
    with g.at(on_skin(a, r)):
        g.sheet(np.array(G), mat="hull_carbon", flip=True)
        # hinge: a beam across, three knuckles, the pin; two short struts folded beside
        g.box((0, 0.66, 0.12), (1.45, 0.20, 0.22), 0.03, mat="engine_dark")
        g.cyl((-0.70, 0.80, 0.20), (0.70, 0.80, 0.20), 0.055, 12, 0.01, mat="alu_machined")
        for x in (-0.55, 0, 0.55):
            g.box((x, 0.80, 0.18), (0.16, 0.26, 0.22), 0.03, mat="engine_dark")
        # the foot, folded up, in its latch
        g.box((0, 9.72, 0.08), (0.42, 0.34, 0.20), 0.05, mat="engine_dark")
        g.box((0, 9.95, 0.05), (0.26, 0.22, 0.12), 0.02, mat="alu_machined")
        for i in range(2, len(ys) - 2):
            w, h = W[i]
            for sx in (-1, 1):
                x = sx * (w + 0.03)
                z = -(r - math.sqrt(max(r * r - x * x, 0)))
                if i % 3 == 0:
                    g.box((x, ys[i], z + 0.03), (0.09, 0.20, 0.07), 0.01, mat="alu_machined")
                for dy in (-0.2, 0.2):
                    g.bolt((sx * w * 0.865, ys[i] + dy, 0.72 * h - (r - math.sqrt(r * r - (0.865 * w) ** 2)) - 0.008), (sx * 0.55, 0, 1), 0.016, n=5, mat="alu_machined")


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
        g.cyl((-0.3, -h / 2 - 0.16, 0.02), (0.3, -h / 2 - 0.16, 0.02), 0.07, 12, 0.01, mat="alu_machined")


def first_stage(g, s):
    r, split, seg, big, on = s["r"], s["split"], s["seg"], s["r"] > 1, s["on"]
    skin = s["skin"]
    k = r / 1.83
    d = 1.0 if big else 0.36         # size of the things a hand works on
    inter = split - (5.2 if big else 1.7)
    skirt = 1.25 if big else 0.42
    with g.node("first"):
        # engine bay: eight-sided at the bottom, round where it meets the tank; panels, a scorched lip, a row of screws
        ap, corner = r * 0.992, r * 1.045
        def octo(t):
            return lambda a, i: r + (np.minimum(ap / np.cos((a + math.pi / 8) % (math.pi / 4) - math.pi / 8), corner) - r) * t[i]
        ys = np.array([0.0, 0.03, 0.30, 0.62, 0.84, 1.0]) * skirt
        turned(g, octo([0.8, 1, 1, 0.9, 0.45, 0.0]), ys, 96 if big else 64, skin)
        turned(g, lambda a, i: (np.minimum(ap / np.cos((a + math.pi / 8) % (math.pi / 4) - math.pi / 8), corner)) * (1.012 if i in (1, 2) else 1.0), np.array([-0.02, -0.01, 0.10, 0.115]) * k, 96 if big else 64, "engine_dark")
        g.lathe([(0, 0.10 * k), (r * 0.93, 0.10 * k), (r * 0.98, -0.02 * k)], seg, mat="foam_black")
        for i in range(8):
            a = i / 8 * 2 * math.pi
            if big:
                panel(g, a, skirt * 0.44, 0.96, 0.62, ap, 0.016, skin, 0.014, 5)
            else:
                panel(g, a, skirt * 0.44, 0.30, 0.20, ap, 0.005, skin, 0.006, 3, 0.004)
        for i in range(-1, 8):
            a = i / 8 * 2 * math.pi
            c = (0, 0) if i < 0 else (math.cos(a) * s["ring"], math.sin(a) * s["ring"])
            with g.at(T(c[0], 0, c[1])):
                g.lathe([(s["re"] * 0.96, 0.10 * k), (s["re"] * 0.98, -0.05 * k), (s["re"] * 1.05, -0.05 * k), (s["re"] * 1.08, 0.10 * k)][::-1], 24, mat="engine_dark")
        # heat-shield ribs between the collars
        for i in range(8):
            a = (i + 0.5) / 8 * 2 * math.pi
            g.bar((math.cos(a) * s["ring"] * 0.45, 0.085 * k, math.sin(a) * s["ring"] * 0.45), (math.cos(a) * r * 0.95, 0.085 * k, math.sin(a) * r * 0.95), 0.05 * k, 0.05 * k, mat="engine_dark")
        # hold-down fittings between the flats
        for i in range(8 if big else 4):
            a = (i + 0.5) / (8 if big else 4) * 2 * math.pi
            with g.at(on_skin(a, r * 1.02)):
                g.box((0, 0.26 * k, 0.05 * k), (0.32 * k, 0.42 * k, 0.16 * k), 0.03 * k, mat="engine_dark")
                g.cyl((-0.20 * k, 0.18 * k, 0.12 * k), (0.20 * k, 0.18 * k, 0.12 * k), 0.05 * k, 10, mat="alu_machined")
        # tanks; the frames at their ends stand proud
        tube_wall(g, r, skirt, inter, 1.5 if big else 0.6, seg, skin)
        for y in ((skirt, 19.9, 20.5, 36.4) if big else (skirt, 5.1, 5.55, 10.38)):
            band(g, r, y, 0.11 * k + 0.01, 0.012 * k + 0.002, seg, skin)
        a, y0, y1 = on["race"]
        raceway(g, s, a, y0, y1, 0.40 * k + 0.02, 0.16 * k + 0.015, skin)
        a, y0, y1 = on["race_small"]
        raceway(g, s, a, y0, y1, 0.20 * k + 0.015, 0.09 * k + 0.01, skin)
        if on["feed"]:
            # the oxygen line comes out of the upper tank and runs down outside the lower one, under a half-round fairing with straps
            a, y0, y1 = on["feed"]
            pr = [(0.21, y0), (0.21, y1 - 0.8), (0.17, y1 - 0.35), (0.07, y1 - 0.08), (0.0, y1)]
            with g.at(on_skin(a, r - 0.02)):
                g.lathe(pr, 20, crease=50, mat=skin)
                for y in rows(y0 + 0.9, y1 - 1.2, 1.9):
                    g.lathe([(0.21, y - 0.05), (0.222, y - 0.04), (0.222, y + 0.04), (0.21, y + 0.05)], 20, crease=20, mat="alu_machined")
                    for sx in (-1, 1):
                        g.box((sx * 0.25, y, 0.018), (0.10, 0.12, 0.03), 0.008, mat="alu_machined")
        for a, y, q in on["ports"]:
            port(g, a, y, r, q)
        for a, y, w, h in on["doors"]:
            door(g, a, y, w, h, r, skin, big, handle=w > 0.3 * d)
        a, y = on["vent"]
        vent_valve(g, a, y, r, k if big else 0.42)
        for i in range(4):
            lug(g, i * math.pi / 2 + (0.2 if big else 0.62), (20.2 if big else 5.33), r, d)
        for a, y in (((2.55, 33.9), (5.6, 33.9), (2.9, 20.2), (1.35, 36.9)) if big else ((2.8, 5.33), (5.8, 5.33))):
            antenna(g, a, y, r, d)
        # interstage: composite skin, its inside, frames, the pushers in the middle, the dome under it
        top = split - 0.04 * k
        tube_wall(g, r * 1.002, inter, top, 0.9 if big else 0.45, seg, skin)
        g.lathe([(r * 0.965, y) for y in rows(top, inter + 0.1, 0.9 if big else 0.4)], seg, mat="engine_dark")
        g.lathe([(r * 1.002, top), (r * 0.995, split), (r * 0.97, split), (r * 0.965, top)], seg, mat="alu_machined")
        for y in rows(inter + 0.6 * k, split - 0.5 * k, 1.1 if big else 0.5):
            g.lathe([(r * 0.965, y - 0.05 * k), (r * 0.925, y - 0.03 * k), (r * 0.925, y + 0.03 * k), (r * 0.965, y + 0.05 * k)][::-1], seg // 2, mat="engine_metal")
        t = np.linspace(0, math.pi / 2, 10)
        g.lathe([(r * 0.965 * math.cos(q), inter - 0.1 * k + math.sin(q) * r * 0.42) for q in t], seg // 2, mat="alu_machined")
        for i in range(4):
            a = i / 4 * 2 * math.pi + 0.4
            g.cyl((math.cos(a) * r * 0.86, inter + 0.1, math.sin(a) * r * 0.86), (math.cos(a) * r * 0.86, split - 0.1, math.sin(a) * r * 0.86), 0.055 * k + 0.008, 10, mat="alu_machined")
            # where a pusher is served from outside: a cover with a cap in it
            panel(g, a, split - 1.05 * k, 0.34 * k + 0.02, 0.62 * k + 0.02, r, 0.022 * k + 0.002, skin, 0.014 * k, 5, 0.011 * k + 0.001)
            with g.at(on_skin(a, r + 0.02 * k), T(0, split - 1.05 * k, 0), R("x", 90)):
                g.lathe([(0.10 * k, 0), (0.095 * k, 0.018 * k), (0.03 * k, 0.018 * k), (0.02 * k, 0.03 * k), (0, 0.03 * k)], 16, mat="alu_machined")
        band(g, r, inter + 0.10 * k, 0.16 * k, 0.016 * k + 0.002, seg, "alu_machined")
        band(g, r, split - 0.12 * k, 0.12 * k, 0.016 * k + 0.002, seg, "alu_machined")
        n = 24 if big else 12
        for i in range(n):                   # latches over the joint
            a = (i + 0.5) / n * 2 * math.pi
            with g.at(on_skin(a, r)):
                g.box((0, split - 0.20 * k, 0.03 * k), (0.085 * k + 0.006, 0.26 * k, 0.06 * k), 0.012 * k, mat="engine_metal")
                g.cyl((-0.06 * k, split - 0.29 * k, 0.05 * k), (0.06 * k, split - 0.29 * k, 0.05 * k), 0.022 * k, 8, mat="alu_machined")
        for i in range(n):                   # holes that let the air out of the interstage: a rim, and dark behind it
            a = (i + 0.5) / n * 2 * math.pi
            if min(abs((a - q + math.pi) % (2 * math.pi) - math.pi) for q in (3.14, 4.93)) < 0.16:
                continue
            with g.at(on_skin(a, r), T(0, inter + 0.55 * k, 0), R("x", 90)):
                g.lathe([(0.085 * k, 0.0), (0.080 * k, 0.016 * k), (0.062 * k, 0.016 * k), (0.056 * k, 0.004 * k), (0, 0.004 * k)], 14, crease=30, mat="engine_dark")
        if big:
            for i in range(4):
                a = math.pi / 4 + i * math.pi / 2
                leg(g, a, r)
                grid_fin(g, a, inter + 3.3, r)
                # cold-gas pod: a blister with its nozzles sunk in the sides
                with g.at(on_skin(a + 0.55, r - 0.03), T(0, inter + 1.35, 0)):
                    g.extrude(round_rect(0.46, 0.74, 0.12, 4), 0.27, cap=0.075, mat="hull_white", caps=(False, True))
                    g.extrude(round_rect(0.60, 0.88, 0.10, 3), 0.05, cap=0.01, mat="hull_white", caps=(False, True))
                    for yy in (-0.20, 0, 0.20):
                        for sx in (-1, 1):
                            with g.at(T(sx * 0.222, yy, 0.13), R("z", -90 * sx)):
                                g.lathe([(0.045, 0), (0.062, 0.03), (0.055, 0.03), (0.02, 0.002), (0, 0.002)], 14, crease=30, mat="engine_dark")
        else:
            for a in (1.2, 2.77, 4.34, 5.9):
                with g.at(on_skin(a, r - 0.006), T(0, inter + 0.62, 0)):
                    g.extrude(round_rect(0.11, 0.15, 0.03, 3), 0.05, cap=0.016, mat="alu_machined", caps=(False, True))
                    for sx in (-1, 1):
                        with g.at(T(sx * 0.054, 0, 0.026), R("z", -90 * sx)):
                            g.lathe([(0.010, 0), (0.017, 0.012), (0.014, 0.012), (0.004, 0.001), (0, 0.001)], 10, crease=30, mat="engine_dark")


def dome(r, y, k, down, n=9):
    t = np.linspace(0, math.pi / 2, n)
    return [(r * math.cos(q), y - math.sin(q) * k) for q in t][::-1] if down else [(r * math.cos(q), y + math.sin(q) * k) for q in t]


def second_stage(g, s):
    r, split, fair, seg, big, on = s["r"], s["split"], s["fairing"], s["seg"], s["r"] > 1, s["on"]
    k, rf = r / 1.83, s["rf"]
    d = 1.0 if big else 0.36
    skin = s["skin"]
    neck = fair - (1.5 if big else 0.3)
    with g.node("second"):
        tube_wall(g, r, split + 0.02, neck, 1.2 if big else 0.5, seg, skin)
        g.lathe([(r * 0.955, split), (r, split + 0.02)], seg, mat="alu_machined")
        for y in ((42.62, 48.2, 48.7, 54.6) if big else (12.2, 13.25, 14.95)):
            band(g, r, y, 0.11 * k + 0.01, 0.012 * k + 0.002, seg, skin)
        raceway(g, s, 3.14, split + 0.25 * k, neck - 0.2 * k, 0.32 * k + 0.02, 0.13 * k + 0.015, skin)
        port(g, *on["port2"][:2], r, on["port2"][2])
        for a, y, w, h in on["doors2"]:
            door(g, a, y, w, h, r, skin, big, handle=w > 0.3 * d)
        a, y = on["vent2"]
        vent_valve(g, a, y, r, k * 0.85 if big else 0.36)
        for i in range(4):
            lug(g, i * math.pi / 2 + 0.2, 48.45 if big else 13.05, r, d)
            antenna(g, i * math.pi / 2 + 0.9, 55.0 if big else 15.08, r, d * 0.8, skin)
        # small thrusters of the upper stage, two pairs
        for a in (1.25, 4.45):
            with g.at(on_skin(a, r - 0.01 * k), T(0, split + 0.62 * k, 0)):
                g.extrude(round_rect(0.30 * k, 0.40 * k, 0.08 * k, 3), 0.15 * k, cap=0.05 * k, mat="alu_machined", caps=(False, True))
                for sy in (-1, 1):
                    with g.at(T(0, sy * 0.19 * k, 0.08 * k), R("x", 0 if sy > 0 else 180)):
                        g.lathe([(0.025 * k, 0), (0.05 * k, 0.07 * k), (0.043 * k, 0.07 * k), (0.012 * k, 0.005 * k), (0, 0.005 * k)], 12, crease=30, mat="engine_dark")
        # boat-tail up to the fairing
        g.lathe([(r, neck), (r + (rf - r) * 0.5, neck + (fair - 0.06 * k - neck) * 0.5), (rf, fair - 0.06 * k), (rf, fair)], seg, crease=8, mat=skin)
        band(g, rf, fair - 0.03 * k, 0.05 * k + 0.01, 0.01 * k + 0.003, seg, "alu_machined")
        with g.node("vac"):
            vacuum_engine(g, s)
        with g.node("cargo", (0, fair, 0)):
            cargo(g, s)


def vacuum_engine(g, s):
    """What the staging shows: aft dome in foil, thrust cone, bottles, plumbing, the engine and its long, thin nozzle."""
    r, split, big = s["r"], s["split"], s["r"] > 1
    k = r / 1.83
    dk = r * 0.42
    g.lathe(dome(r * 0.955, split, dk, True), 64, mat="mli_silver")
    thr = split - dk - 0.42 * k
    g.lathe([(0.2 * k, thr), (0.34 * k, thr + 0.12 * k), (0.34 * k, thr + 0.34 * k), (0.62 * k, split - dk * 0.93)], 24, mat="engine_metal")
    for i in range(6):
        a = i / 6 * 2 * math.pi
        c, d = math.cos(a), math.sin(a)
        g.rod((c * 0.3 * k, thr + 0.05 * k, d * 0.3 * k), (c * r * 0.62, split - dk * 0.76, d * r * 0.62), 0.03 * k + 0.003, 8, "alu_machined")
        if i % 2:
            with g.at(T(c * r * 0.66, split - dk * 0.80 - 0.1 * k, d * r * 0.66)):
                t = np.linspace(-math.pi / 2, math.pi / 2, 11)
                g.lathe([(0.27 * k * math.cos(q), 0.27 * k * math.sin(q)) for q in t], 18, mat="engine_dark")
        else:
            g.tube(K.fillet([(c * r * 0.5, split - dk * 0.84, d * r * 0.5), (c * r * 0.42, thr + 0.1 * k, d * r * 0.42), (c * 0.3 * k, thr - 0.08 * k, d * 0.3 * k)], 0.2 * k), 0.05 * k, 10, mat="engine_metal")
    # chamber side in metal, then one thin dark cone with four hoops
    bell(g, thr, 0.17 * k, s["exit2"], s["re2"], 0.010 * k + 0.002, "niobium", "niobium", 72, 24, [(0.30, 0.05 * k, 0.022 * k), (0.50, 0.035 * k, 0.012 * k), (0.70, 0.035 * k, 0.012 * k), (0.86, 0.035 * k, 0.012 * k), (0.992, 0.03 * k, 0.012 * k)])
    a = np.linspace(0, 2 * math.pi, 29)[:-1]
    for q, w in ((0.12, 0.055), (0.30, 0.035)):
        rr = float(contour(0.17 * k, s["re2"], q)) + 0.05 * k
        g.tube(np.stack([np.cos(a) * rr, np.full(28, thr + (s["exit2"] - thr) * q), np.sin(a) * rr], 1), w * k, 8, mat="engine_metal", closed=True)
    g.tube(K.fillet([(0.3 * k, thr + 0.2 * k, 0.1 * k), (0.62 * k, thr + 0.1 * k, 0.2 * k), (0.70 * k, thr - 0.5 * k, 0.26 * k), (1.0 * k, thr - 1.2 * k, 0.36 * k)], 0.2 * k), 0.07 * k, 10, mat="engine_metal")
    with g.at(T(-0.55 * k, thr - 0.1 * k, 0.3 * k)):
        g.lathe([(0, -0.34 * k), (0.10 * k, -0.34 * k), (0.15 * k, -0.24 * k), (0.15 * k, -0.02 * k), (0.09 * k, 0.03 * k), (0.09 * k, 0.12 * k), (0.17 * k, 0.17 * k), (0.17 * k, 0.32 * k), (0.07 * k, 0.40 * k)], 18, crease=30, mat="engine_metal")


def cargo(g, s):
    """The deck inside, the adapter cone, the dispenser and the others who share the ride."""
    rf, fair, big = s["rf"], s["fairing"], s["r"] > 1
    seg = 72 if big else 48
    with g.at():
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
        with g.node("dispenser_door", (w / 2 + 0.004, top - 0.01, 0), "second"):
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
    on, skin, d = s["on"], s["nose"], 1.0 if big else 0.36
    with g.node(name, (0, fair, 0)):
        with g.at(T(0, fair, 0), R("y", -90 + turn)):
            g.lathe(prof, seg, arc=180, mat=s["nose"])
            g.lathe(inn[::-1], seg, arc=180, mat="foam_quilt")
            # the edge where the halves meet: the shell's thickness, a flange inside, latches
            for sx in (1, -1):
                G = np.stack([np.stack([prof[:, 0] * sx, prof[:, 1], np.zeros(len(prof))], 1), np.stack([inn[:, 0] * sx, inn[:, 1], np.zeros(len(prof))], 1)])
                g.sheet(G, mat="alu_machined", flip=sx > 0, normals=np.broadcast_to([0.0, 0.0, -1.0 if sx > 0 else 1.0], G.shape))
                off = [(p[0] * sx, p[1], -0.035 * k - 0.004) for p in prof[:-1] - nm[:-1] * (0.022 * k + 0.004)]
                g.tube(off, 0.018 * k + 0.003, 6, mat="alu_machined")
                for i, y in enumerate(rows(0.4 * k, h * 0.5, 0.95 * k + 0.1)):
                    x = (rf - th - 0.05 * k) * sx
                    g.box((x, y, -0.07 * k), (0.09 * k, 0.2 * k, 0.11 * k), 0.01 * k, mat="alu_machined")
                    if i % 2:
                        g.cyl((x, y + 0.25 * k, -0.02 * k), (x, y + 0.25 * k, -0.34 * k), 0.035 * k, 10, mat="alu_machined")
            # ribs: rings and stringers, standing in from the skin
            for y in rows(0.35 * k, h * 0.88, 1.15 * k + 0.12):
                j = float(np.interp(y, inn[:, 1], inn[:, 0]))
                d = 0.055 * k + 0.004
                g.lathe([(j + 0.01, y + 0.035 * k), (j - d, y + 0.025 * k), (j - d, y - 0.025 * k), (j + 0.01, y - 0.035 * k)], seg, arc=180, mat="alu_extrusion")
            for i in range(1, 8):
                a = math.radians(i * 180 / 8)
                n = int(len(inn) * 0.86)
                g.tube([(math.cos(a) * p[0], p[1], -math.sin(a) * p[0]) for p in inn[:n]], 0.022 * k + 0.003, 4, mat="alu_extrusion")
                # outside: a cover strip along the joint, screwed down, with latches
                st = (0.17 * k + 0.004) / rf
                an = np.array([0.0, st * 0.92, st]) if sx > 0 else math.pi - np.array([st, st * 0.92, 0.0])
                lift = np.array([0.012, 0.012, -0.004])[:: sx] * k + 0.0005
                cut = [i for i in range(len(prof)) if 0.16 * k < prof[i, 1] < h * 0.985]
                cx, cy = prof[cut, 0], prof[cut, 1]
                G = np.array([np.stack([np.cos(t) * (cx + nm[cut, 0] * o), cy + nm[cut, 1] * o, -np.sin(t) * (cx + nm[cut, 0] * o)], 1) for t, o in zip(an, lift)])
                Ng = np.array([np.stack([np.cos(t) * nm[cut, 0], nm[cut, 1], -np.sin(t) * nm[cut, 0]], 1) for t in an])
                g.sheet(G, mat=skin, normals=Ng)
                for y in rows(0.6 * k, h * 0.52, 1.05 * k + 0.02):
                    with g.at(K.frame((math.cos(an[1]) * rf, y, -math.sin(an[1]) * rf), (math.cos(an[1]), 0, -math.sin(an[1])))):
                        g.box((0, 0, 0.02 * k), (0.13 * k, 0.17 * k, 0.045 * k + 0.002), 0.01 * k, mat="alu_machined")
            # vents near the base, outside
            for i in range(8 if big else 5):
                a = (i + 0.5) / (8 if big else 5) * math.pi
                with g.at(K.frame((math.cos(a) * (rf - 0.01), 0.5 * k + 0.1, -math.sin(a) * (rf - 0.01)), (math.cos(a), 0, -math.sin(a)))):
                    g.extrude(round_rect(0.30 * k, 0.21 * k, 0.05 * k, 3), 0.010 + 0.012 * k, cap=0.004 * k + 0.001, mat=skin, caps=(False, True))
                    for q in range(3):
                        g.box((0, (q - 1) * 0.055 * k, 0.012 + 0.012 * k), (0.23 * k, 0.03 * k, 0.012 * k), mat="engine_dark")
            g.lathe([(rf + 0.004, 0.0), (rf + 0.012 * k + 0.004, 0.01), (rf + 0.012 * k + 0.004, 0.12 * k), (rf - 0.001, 0.13 * k)], seg, arc=180, mat="alu_machined")


def nose_doors(g, s, name, turn):
    """Doors in the shell belong to the half they are cut in."""
    with g.at():
        old, g.node_ = g.node_, name
        for a, y, w, h in s["on"]["nose_doors"]:
            if (math.cos(a) > 0) == (turn == 0):
                door(g, a, y, w, h, s["rf"], s["nose"], s["r"] > 1, handle=False)
        g.node_ = old


def wrap(g, kind):
    """Gives everything that wears the skin its place in the picture. Triangles across the cut at a = 0 get corners of their own."""
    for i, (node, mat, P, N, F, U0, U1, ch) in enumerate(g.parts):
        if not mat.startswith("skin_"):
            continue
        a = np.arctan2(P[:, 2], P[:, 0]) % (2 * math.pi)
        c = P[F].mean(1)
        ca = np.arctan2(c[:, 2], c[:, 0]) % (2 * math.pi)
        col = (c[:, 1] > _skin.SKIN[kind]["cut"]).astype(int)
        turn = np.round((ca[:, None] - a[F]) / (2 * math.pi)).astype(int)
        key = F * 8 + (turn + 1) * 2 + col[:, None]
        u, back = np.unique(key, return_inverse=True)
        v, t, cc = u // 8, (u % 8) // 2 - 1, u % 2
        A = a[v] + t * 2 * math.pi
        U = np.where(cc[:, None] == 0, np.stack(_skin.uv(kind, A, P[v, 1], 0), 1), np.stack(_skin.uv(kind, A, P[v, 1], 1), 1))
        g.parts[i] = (node, mat, P[v], N[v], back.reshape(F.shape), U, U1[v], ch[v])


def build(s):
    g = Geo(s["file"], None)
    engine(g, s)
    first_stage(g, s)
    second_stage(g, s)
    half(g, s, "half_l", 0)
    half(g, s, "half_r", 180)
    nose_doors(g, s, "half_l", 0)
    nose_doors(g, s, "half_r", 180)
    wrap(g, s["kind"])
    return g


def only(g, *names):
    h = Geo("part", None)
    h.nodes, h.parts = g.nodes, [p for p in g.parts if p[0] in names]
    return h


entries = []
for kind, s in SPECS.items():
    g = build(s)
    group = {"engine": ("engine",), "first": ("first",), "second": ("second",), "vac": ("second", "vac"), "cargo": ("cargo", "dispenser_door"), "dispenser_door": ("cargo", "dispenser_door"), "half_l": ("half_l",), "half_r": ("half_r",)}
    trees = {n: soup([only(g, *q)]) for n, q in group.items()}
    k = s["r"] / 1.83
    rng = np.random.default_rng(3)

    def color(P, N, mat, node):
        ao = shade(P, N, trees[node], sky=26, reach=3.2 * k if node != "half_l" and node != "half_r" else 9 * k)[:, 0]
        # shade() darkens the ground half; here only what the rocket itself hides may count
        base = shade(P, N, FREE, sky=26, reach=1)[:, 0]
        ao = np.clip(ao / np.maximum(base, 0.05), 0, 1)
        y = P[:, 1]
        hot, tint = np.zeros(len(P)), np.zeros(len(P))
        if mat == "niobium":            # the throat end glows, the lip stays dark
            q = np.clip((y - s["exit2"]) / (s["split"] - s["r"] * 0.42 - 0.42 * k - s["exit2"]), 0, 1)
            hot = np.clip(1.25 * q ** 0.8, 0, 1) * (0.35 + 0.65 * (q > 0.02))
        if node == "engine" and mat == "engine_metal":
            near = np.hypot(P[:, 0], P[:, 2]) < contour(s["re"] * 0.34, s["re"], np.clip(1 + y / s["exit1"], 0, 1)) + 0.05 * k
            tint = np.clip(1 - y / (-s["exit1"] * 0.80), 0, 1) * near
        return np.stack([np.sqrt(ao), hot, tint], 1)

    from mathutils.bvhtree import BVHTree
    FREE = BVHTree.FromPolygons([(0, -900, 0), (0.001, -900, 0), (0, -900, 0.001)], [(0, 1, 2)])
    entries.append(export(g, color, "rockets.py"))
hand_over(entries)
