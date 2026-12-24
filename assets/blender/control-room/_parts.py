"""What stands in the control room, one function per thing. Local frames: metres, y up, the user at +z looking at -z,
origin on the surface the thing stands on. The kit is the hall's (assets/blender/hall/_kit.py)."""
from __future__ import annotations

import ast
import math
import os
import re

import numpy as np

from _kit import R, T, V, catenary, fillet, frame, rect, round_rect, spline, unit

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
_SRC = open(os.path.join(ROOT, "assets/textures/control.py"), encoding="utf8").read()
PAGE = ast.literal_eval(re.sub(r"#.*", "", re.search(r"^PAGE = (\{.*?^\})", _SRC, re.S | re.M)[1]))

PUTTY, CREAM, NAVY, GREY = "desk_putty", "console_cream", "steel_paint_navy", "steel_paint_grey"
BLACK, RUB, SCREW, BRASS, WOOD = "chip_black", "rubber_black", "steel_screw", "brass", "wood_dark"
SIDE = np.array([[0, 0, 1, 0], [0, 1, 0, 0], [-1, 0, 0, 0], [0, 0, 0, 1.0]])   # local z runs along +x, local x towards the back (-z)
FLAT = R("x", -90)                                                              # local z points up, local y towards -z


def W(m, p):
    return (m @ np.append(np.asarray(p, float), 1))[:3]


# ---- paper ---------------------------------------------------------------------------------------
def region(name, crop=(0, 0, 1, 1)):
    x, y, w, h = PAGE[name]
    x0, x1, y0, y1 = x + 1 + (w - 2) * crop[0], x + 1 + (w - 2) * crop[2], y + 1 + (h - 2) * crop[1], y + 1 + (h - 2) * crop[3]
    return x0 / 1024, y1 / 1024, x1 / 1024, y0 / 1024                          # left, bottom, right, top; v counts down the page


def grid(g, G, uv, mat="sheet", flip=False):
    """Points (nu, nv, 3), u to the right, v up, as one sheet with a page region on it."""
    G = np.asarray(G, float)
    nu, nv = G.shape[:2]
    n = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1))
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-12)
    a, b = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing="ij")
    U0 = np.stack([uv[0] + (uv[2] - uv[0]) * a, uv[1] + (uv[3] - uv[1]) * b], 2).reshape(-1, 2)
    w, h = np.linalg.norm(G[-1, 0] - G[0, 0]), np.linalg.norm(G[0, -1] - G[0, 0])
    U1 = np.stack([a * w, b * h], 2).reshape(-1, 2)
    i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing="ij")
    k = (i * nv + j).ravel()
    F = np.concatenate([np.stack([k, k + nv, k + nv + 1], 1), np.stack([k, k + nv + 1, k + 1], 1)])
    g.add(G.reshape(-1, 3), n.reshape(-1, 3), F, U0, U1, g.chart(w, h), mat)


def paper(g, name, w, h, at=(0, 0, 0), yaw=0.0, curl=0.012, crop=(0, 0, 1, 1), seed=0):
    """A sheet lying on something, top edge away from the reader, corners lifting a little."""
    r = np.random.default_rng(seed + len(name))
    n = 7
    a, b = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n), indexing="ij")
    c = r.uniform(0.1, 1.0, 4)
    lift = sum(c[k] * np.clip((a * sx + b * sz) / 2 - 0.25, 0, 1) ** 1.6 for k, (sx, sz) in enumerate(((1, 1), (-1, 1), (1, -1), (-1, -1))))
    with g.at(T(*at), R("y", yaw)):
        grid(g, np.stack([a * w / 2, 0.0014 + curl * lift, -b * h / 2], 2), region(name, crop))


def pinned(g, name, w, h, crop=(0, 0, 1, 1), curl=0.010, pins=((-0.42, 0.46), (0.42, 0.46)), seed=0):
    """A sheet on a wall, facing +z, centre at the origin, held along its top."""
    n = 7
    a, b = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n), indexing="ij")
    r = np.random.default_rng(seed + 5)
    z = 0.002 + curl * np.clip(0.5 - b, 0, 2) ** 1.7 * (0.35 + 0.65 * np.abs(a) ** 2 * r.uniform(0.4, 1.0)) * 0.6
    grid(g, np.stack([a * w / 2, b * h / 2, z], 2), region(name, crop))
    for x, y in pins:
        with g.at(T(x * w, y * h, 0.002), R("x", 90)):
            g.lathe([(0, 0), (0.0045, 0), (0.0032, 0.003), (0.0030, 0.007), (0.0052, 0.009), (0.0050, 0.0115), (0, 0.012)], 10, mat=BRASS)


def clipboard(g, at, yaw, name="check"):
    with g.at(T(*at), R("y", yaw), d=150):
        g.box((0, 0.002, 0), (0.23, 0.004, 0.32), 0.001, mat=WOOD)
        paper(g, name, 0.205, 0.275, (0, 0.004, 0.012), 0.6, 0.004)
        g.box((0, 0.009, -0.142), (0.11, 0.008, 0.024), 0.003, mat=SCREW)
        g.cyl((-0.05, 0.011, -0.152), (0.05, 0.011, -0.152), 0.005, 10, 0.001, mat=SCREW)


def pencil(g, a, b, mat="tape_antenna"):
    a, b = V(*a), V(*b)
    u = unit(b - a)
    g.cyl(a, b - u * 0.018, 0.0035, 6, mat=mat, caps=(True, False))
    with g.at(frame(b - u * 0.018, u) @ R("x", 90)):
        g.lathe([(0.0035, 0), (0.0008, 0.015), (0, 0.018)], 6, mat="paper")


def book(g, w, h, d, mat, label=None, lean=0.0):
    """A binder standing on its edge, its spine to the front. Origin: bottom left of the spine."""
    with g.at(R("z", lean), d=90):
        for x in (0.0015, w - 0.0015):
            g.box((x, h / 2, -d / 2), (0.003, h, d), 0.0008, mat=mat)
        g.box((w / 2, h / 2, -0.002), (w - 0.002, h, 0.004), 0.001, mat=mat)
        g.box((w / 2, h / 2 - 0.006, -d / 2 - 0.004), (w - 0.012, h - 0.025, d - 0.02), 0, mat="paper")
        if label:
            g.quad((w * 0.18, h * 0.52, 0.0006), (w * 0.64, 0, 0), (0, h * 0.30, 0), mat="sheet", uv=region("blank" if label == 1 else "log_b", (0.1, 0.06, 0.6, 0.35)))
        if w > 0.045:
            g.cyl((w / 2, h * 0.17, -0.002), (w / 2, h * 0.17, 0.0012), 0.010, 14, 0.0006, mat=BLACK)


def books(g, length, seed, h=(0.26, 0.32), d=0.23):
    r = np.random.default_rng(seed)
    x, k = 0.0, 0
    mats = [NAVY, CREAM, "plastic_blue", WOOD, RUB, PUTTY, NAVY, "canvas"]
    while x < length:
        w = float(r.choice([0.022, 0.035, 0.05, 0.07, 0.07]))
        if x + w > length:
            break
        lean = -7.0 if k and r.random() < 0.10 else 0.0
        if lean:
            x += 0.03
        with g.at(T(x, 0, -0.01 - 0.02 * r.random())):
            book(g, w, float(r.uniform(*h)), d, mats[int(r.integers(len(mats)))], 1 if w > 0.045 and r.random() < 0.7 else 2 if w > 0.03 else None, lean)
        x += w + 0.002
        k += 1


# ---- small things --------------------------------------------------------------------------------
def mug(g, mat="ceramic_mug", full=True, seg=28):
    with g.at(d=150):
        g.lathe([(0, 0.0), (0.030, 0.0), (0.0325, 0.002), (0.0375, 0.012), (0.0400, 0.030), (0.0410, 0.092), (0.0400, 0.0945), (0.0385, 0.093), (0.0370, 0.070)], seg, mat=mat)
        g.lathe([(0.0370, 0.070), (0.0, 0.070)], seg, mat=WOOD if full else BLACK)
        a = np.linspace(-1.35, 1.35, 11)
        g.tube(np.stack([0.037 + 0.030 * np.cos(a), 0.048 + 0.028 * np.sin(a), 0 * a], 1), 0.0052, 8, mat=mat)


def pens(g):
    with g.at(d=130):
        mug(g, "ceramic_mug", False, 24)
        for k, (x, z, t, m) in enumerate(((0.01, 0.0, 0.2, "tape_antenna"), (-0.012, 0.008, -0.22, NAVY), (0.0, -0.014, 0.05, BRASS), (0.014, -0.012, 0.3, RUB), (-0.01, -0.01, -0.1, "tape_antenna"))):
            g.cyl((x, 0.05, z), (x + t * 0.11, 0.155 + 0.012 * (k % 3), z * 2.0), 0.0035, 6, 0.0006, mat=m)


def headset(g):
    """Lying on its side: band, two cups, a boom, a curled lead."""
    with g.at(d=150):
        a = np.linspace(0.12, math.pi - 0.12, 17)
        band = np.stack([0.085 * np.cos(a), 0.030 + 0 * a, -0.095 * np.sin(a)], 1)
        g.tube(band, 0.0045, 8, mat=RUB)
        g.tube(band * (0.93, 1, 0.93) + (0, 0.003, 0), 0.0075, 8, mat="vinyl_navy")
        for s in (-1, 1):
            c = V(s * 0.085, 0.033, 0.012)
            g.cyl(c - (s * 0.004, 0, 0), c + (s * 0.022, 0, 0), 0.031, 24, 0.006, mat=RUB)
            g.cyl(c - (s * 0.020, 0, 0), c - (s * 0.004, 0, 0), 0.034, 24, 0.007, mat="vinyl_navy")
            g.box(c + (s * 0.010, 0, -0.018), (0.006, 0.012, 0.045), 0.002, mat=SCREW)
        g.tube(spline([(0.105, 0.030, 0.016), (0.112, 0.024, 0.06), (0.070, 0.018, 0.115), (0.030, 0.016, 0.128)], 6), 0.0022, 6, mat=SCREW)
        g.cyl((0.036, 0.016, 0.126), (0.014, 0.016, 0.130), 0.0075, 12, 0.003, mat=RUB)
        t = np.linspace(0, 1, 90)
        base = spline([(-0.10, 0.012, 0.03), (-0.16, 0.007, 0.02), (-0.20, 0.007, -0.06), (-0.27, 0.007, -0.10)], 30)
        i = (t * (len(base) - 1)).astype(int)
        w = 2 * np.pi * 15 * t
        g.tube(base[i] + 0.0045 * np.stack([np.cos(w) * 0.6, 1 + np.cos(w), np.sin(w)], 1), 0.0014, 4, mat=RUB, caps=False)


def dividers(g, spread=16):
    with g.at(T(0, 0.006, 0), d=150):
        for s in (-1, 1):
            u = V(math.sin(math.radians(spread / 2)) * s, 0, math.cos(math.radians(spread / 2)))
            g.beam(u * 0.004, u * 0.085, rect(0.006, 0.0045), bevel=0.001, mat=BRASS)
            with g.at(frame(u * 0.085, u) @ R("x", 90)):
                g.lathe([(0.0026, 0), (0.0022, 0.01), (0.0004, 0.055), (0, 0.056)], 8, mat=SCREW)
        g.cyl((0, -0.005, 0), (0, 0.006, 0), 0.0085, 18, 0.0015, mat=BRASS)
        g.cyl((0, 0, -0.006), (0, 0, -0.024), 0.0032, 10, 0.001, mat=BRASS)


def tray(g, n=3, w=0.25, d=0.33):
    """Letter trays in wire, with paper in them."""
    with g.at(d=90):
        for k in range(n):
            y = 0.012 + 0.062 * k
            loop = [(-w / 2, y + 0.032, d / 2 - 0.04), (-w / 2, y + 0.032, -d / 2), (w / 2, y + 0.032, -d / 2), (w / 2, y + 0.032, d / 2 - 0.04)]
            g.tube(loop, 0.0022, 5, mat=RUB)
            g.box((0, y, 0), (w, 0.0025, d), 0, mat=RUB)
            if k < n - 1 or n == 1:
                g.box((0.003 * k, y + 0.007, 0.004), (w - 0.035, 0.011, d - 0.035), 0, mat="paper")
                paper(g, ("log", "check", "graph")[k % 3], w - 0.036, d - 0.036, (0.003 * k, y + 0.0128, 0.004), 1.2 * (k - 1), 0.004)
        for sx in (-1, 1):
            for sz in (-1, 0.6):
                g.cyl((sx * w / 2, 0, sz * d / 2), (sx * w / 2, 0.062 * n - 0.018, sz * d / 2), 0.0026, 5, mat=RUB)


def radio(g, w=0.34, h=0.12, d=0.24):
    """A rack receiver out of its rack: dial, two big knobs, meter, handles."""
    with g.at(d=140):
        g.box((0, h / 2 + 0.008, 0), (w, h, d), 0.004, mat=GREY)
        z = d / 2
        g.box((0, h / 2 + 0.008, z + 0.002), (w + 0.012, h + 0.006, 0.005), 0.0012, mat=NAVY)
        for s in (-1, 1):
            g.tube(fillet([(s * (w / 2 - 0.008), 0.03, z + 0.004), (s * (w / 2 - 0.008), 0.03, z + 0.034), (s * (w / 2 - 0.008), h - 0.014, z + 0.034), (s * (w / 2 - 0.008), h - 0.014, z + 0.004)], 0.01, 4), 0.0035, 8, mat=SCREW)
            g.cyl((s * 0.11, 0, 0.07), (s * 0.11, 0.008, 0.07), 0.012, 10, mat=RUB)
        g.quad((-0.060, 0.070, z + 0.0052), (0.12, 0, 0), (0, 0.044, 0), mat="sheet", uv=region("meter", (0, 0.0, 1, 0.72)))
        g.box((0, 0.092, z + 0.0050), (0.13, 0.053, 0.004), 0.001, mat=BLACK)
        g.beam((0.0, 0.074, z + 0.0085), (0.012, 0.110, z + 0.0085), rect(0.001, 0.001), mat=BLACK)
        for x, r in ((-0.105, 0.024), (0.105, 0.016)):
            g.cyl((x, 0.066, z + 0.004), (x, 0.066, z + 0.024), r, 28, 0.003, mat=BLACK)
            g.cyl((x, 0.066, z + 0.024), (x, 0.066, z + 0.0255), r * 0.62, 20, 0.0005, mat="alu_machined")
        for k in range(5):
            g.cyl((-0.05 + 0.025 * k, 0.040, z + 0.004), (-0.05 + 0.025 * k, 0.040, z + 0.013), 0.0055, 12, 0.001, mat=BLACK)
        g.cyl((0.135, 0.030, z + 0.004), (0.135, 0.030, z + 0.007), 0.0032, 10, 0.001, mat="led_green")


def badge(g, role, r=0.05):
    """The station's plate, facing +z: the outline and the mark of hud/icons.tsx, in brass on enamel."""
    k = r / 16
    p = {"systems-lead": [(0, 14.5), (13.5, 9), (13.5, -1.5), (9, -10.5), (0, -15), (-9, -10.5), (-13.5, -1.5), (-13.5, 9)],
         "power-spacecraft": [(-13, -13), (13, -13), (13, 13), (-13, 13)],
         "orbit-comms": [(-7, 13.5), (-14.5, 0), (-7, -13.5), (7, -13.5), (14.5, 0), (7, 13.5)]}.get(role)
    p = np.array(p, float) * k if p else np.stack([np.cos(np.arange(28) * np.pi / 14), np.sin(np.arange(28) * np.pi / 14)], 1) * 14.5 * k
    if ((np.roll(p, -1, 0)[:, 0] - p[:, 0]) * (np.roll(p, -1, 0)[:, 1] + p[:, 1])).sum() > 0:
        p = p[::-1]
    with g.at(d=200):
        g.extrude(p * 1.07, 0.004, 0, 0.001, mat=BRASS)
        g.extrude(p * 0.95, 0.005, 0, 0.0004, mat=NAVY)
        z, t = 0.0056, 0.0018

        def ln(*pts):
            g.tube([(x * k, y * k, z) for x, y in pts], t * r / 0.05, 5, mat=BRASS)
        a = np.linspace(0, 2 * np.pi, 25)[:-1]
        if role == "systems-lead":
            ln((0, 9), (0, -8)), ln((-7, 3.5), (0, 8), (7, 3.5)), ln((-5, -8), (5, -8))
        elif role == "science":
            g.tube(np.stack([8 * k * np.cos(a), 8 * k * np.sin(a), 0 * a + z], 1), t * r / 0.05, 5, mat=BRASS, closed=True)
            for q in range(6):
                c, s = math.cos(q * math.pi / 3), math.sin(q * math.pi / 3)
                ln((8 * c, 8 * s), (4.4 * math.cos(q * math.pi / 3 + 0.9), 4.4 * math.sin(q * math.pi / 3 + 0.9)))
        elif role == "power-spacecraft":
            ln((-8, 5), (6, 5), (6, -5), (-8, -5), (-8, 5)), ln((6, 2), (8.5, 2), (8.5, -2), (6, -2)), ln((0, 5), (-3, -0.5), (1, -0.5), (-2, -5))
        else:
            g.tube(np.stack([3.5 * k * np.cos(a), 3.5 * k * np.sin(a), 0 * a + z], 1), t * r / 0.05, 5, mat=BRASS, closed=True)
            c, s = math.cos(0.49), math.sin(0.49)
            x, y = 10 * np.cos(a), 4.5 * np.sin(a)
            g.tube(np.stack([(x * c - y * s) * k, (x * s + y * c) * k, 0 * a + z], 1), t * r / 0.05, 5, mat=BRASS, closed=True)


# ---- the desk's equipment --------------------------------------------------------------------------
def toggle(g, x, y, up, tall=0.013):
    g.bolt((x, y, 0), (0, 0, 1), 0.0058, 0.003, 6, SCREW)
    t = 0.42 if up else -0.42
    with g.at(T(x, y, 0.002), R("x", 90 - math.degrees(t))):
        g.lathe([(0.0017, 0), (0.0020, tall * 0.6), (0.0030, tall), (0.0020, tall + 0.0022), (0, tall + 0.0026)], 7, mat=SCREW)


def console(g, seed, w=0.60, h=0.37, d=0.30):
    """The old half: a sloping steel box, a cream face in a wooden frame, switches that have been thrown for thirty years."""
    r = np.random.default_rng(seed)
    with g.at(d=150):
        prof = np.array([(-d / 2, 0), (d / 2, 0), (d / 2, h), (d / 2 - 0.10, h), (-d / 2, 0.05)])
        with g.at(T(-w / 2, 0, 0), SIDE):
            g.extrude(prof, w, 0.003, 0.003, mat=PUTTY)
        for s in (-1, 1):                                                    # wooden cheeks
            with g.at(T(s * (w / 2 + 0.007) - 0.007, 0, 0), SIDE):
                g.extrude(prof + (np.array([(-1, 0), (1, 0), (1, 1), (0, 1), (-1, 0.6)]) * 0.008), 0.014, 0.003, 0.003, mat=WOOD)
        for k in range(9):                                                   # louvres in the back edge of the lid
            g.box((-0.16 + 0.04 * k, h + 0.0005, -d / 2 + 0.05), (0.026, 0.002, 0.004), 0, mat=BLACK)
        lo, hi = V(0, 0.05, d / 2), V(0, h, -(d / 2 - 0.10))
        L = float(np.linalg.norm(hi - lo))
        u = unit(hi - lo)
        m = np.eye(4)
        m[:3, 1], m[:3, 2], m[:3, 3] = u, np.cross((1, 0, 0), u), lo
        with g.at(m, d=210):
            fw = w - 0.03
            g.box((0, L / 2, 0.002), (fw, L - 0.03, 0.004), 0.001, mat=CREAM)
            for s in (-1, 1):
                g.box((s * (fw / 2 + 0.004), L / 2, 0.005), (0.012, L - 0.014, 0.014), 0.003, mat=WOOD)
                g.box((0, L / 2 + s * (L / 2 - 0.013), 0.005), (fw + 0.006, 0.012, 0.014), 0.003, mat=WOOD)
            pw, ph = 0.55, 0.55 * 144 / 512
            y0, x0, px = 0.030, -pw / 2, 0.55 / 512
            g.quad((x0, y0, 0.0044), (pw, 0, 0), (0, ph, 0), mat="sheet", uv=region("legend"))
            at = lambda a, b: (x0 + a * px, y0 + ph - b * px)
            for j in range(3):
                for i in range(8):
                    x, y = at(31 + i * 27, 26 + j * 38 + 16)
                    with g.at(T(0, 0, 0.0044)):
                        toggle(g, x, y, r.random() < 0.72)
            for i in range(5):
                x, y = at(270 + i * 27, 44)
                m_ = ("led_green", "led_green", "led_amber", "led_green", "led_blue")[(i + seed) % 5] if r.random() < 0.7 else "glass_lens"
                g.cyl((x, y, 0.004), (x, y, 0.0075), 0.0062, 14, 0.0008, mat=SCREW)
                g.cyl((x, y, 0.007), (x, y, 0.0115), 0.0042, 12, 0.0016, mat=m_)
                x, y = at(270 + i * 27, 92)
                g.cyl((x, y, 0.004), (x, y, 0.014), 0.0085, 16, 0.0016, mat=BLACK)
                q = r.uniform(-2, 2)
                g.beam((x, y, 0.0144), (x + 0.0075 * math.sin(q), y + 0.0075 * math.cos(q), 0.0144), rect(0.0014, 0.0008), mat=CREAM)
            x, y = at(454, 72)
            g.cyl((x, y, 0.004), (x, y, 0.008), 0.027, 28, 0.001, mat=SCREW)
            g.cyl((x, y, 0.008), (x, y, 0.024), 0.019, 28, 0.003, mat=BLACK)
            g.beam((x - 0.013, y + 0.014, 0.0246), (x + 0.013, y - 0.014, 0.0246), rect(0.006, 0.006), bevel=0.001, mat=BLACK)
            # the meters
            yy = y0 + ph + 0.012 + 0.036
            for i, x in enumerate((-0.195, -0.075, 0.045)):
                g.box((x, yy, 0.009), (0.108, 0.072, 0.012), 0.003, mat=BLACK)
                g.quad((x - 0.047, yy - 0.024, 0.0153), (0.094, 0, 0), (0, 0.053, 0), mat="sheet", uv=region("meter"))
                q = math.radians(-38 + 60 * r.random())
                b = V(x, yy - 0.022, 0.0165)
                g.beam(b, b + V(math.sin(q), math.cos(q), 0) * 0.043, rect(0.0009, 0.0006), mat=BLACK)
                g.box((x, yy - 0.030, 0.0160), (0.108, 0.013, 0.004), 0.001, mat=BLACK)
            for i in range(2):                                              # a jack field with two leads
                for j in range(3):
                    g.cyl((0.130 + i * 0.030, yy - 0.022 + j * 0.022, 0.004), (0.130 + i * 0.030, yy - 0.022 + j * 0.022, 0.008), 0.0065, 12, 0.001, mat=BRASS)
            for a, b, c in (((0.130, yy - 0.022), (0.160, yy + 0.022), "wire_white"), ((0.160, yy - 0.022), (0.222, yy - 0.09), RUB)):
                p, q = V(*a, 0.008), V(*b, 0.008)
                g.tube(spline([p, p + (0, 0, 0.022), (p + q) / 2 + (0, -0.028, 0.034), q + (0, 0, 0.022), q], 6), 0.0022, 6, mat=c)
            for s in (-1, 1):
                for y in (0.022, L - 0.022):
                    g.bolt((s * (fw / 2 - 0.010), y, 0.004), (0, 0, 1), 0.0042, 0.002, 8, BRASS)


def monitor(g, pic, w=0.52, h=0.325, y=0.13, tilt=-4):
    with g.at(d=120):
        g.box((0, 0.006, 0.0), (0.24, 0.012, 0.17), 0.004, mat=BLACK)
        g.box((0, y * 0.62, -0.035), (0.055, y * 1.2, 0.022), 0.005, mat=BLACK)
        with g.at(T(0, y + h / 2, 0), R("x", tilt)):
            with g.at(T(0, 0, -0.030)):
                g.extrude(round_rect(w, h, 0.007, 2), 0.030, 0, 0.003, mat=BLACK)
            with g.at(T(0, 0, -0.048)):
                g.extrude(round_rect(w * 0.6, h * 0.6, 0.02, 2), 0.020, 0, 0.006, mat=BLACK)
            sw, sh, dy = w - 0.024, h - 0.036, 0.006
            i, j = pic % 3, pic // 3
            uv = (i / 3 + 0.002, 1 - (j + 1) / 2 + 0.004, (i + 1) / 3 - 0.002, 1 - j / 2 - 0.004)
            g.quad((-sw / 2, -sh / 2 + dy, 0.0004), (sw, 0, 0), (0, sh, 0), mat="monitor_pic", uv=uv)
            g.quad((-sw / 2, -sh / 2 + dy, 0.0014), (sw, 0, 0), (0, sh, 0), mat="glass_pane")
            g.box((w / 2 - 0.03, -h / 2 + 0.010, 0.0004), (0.008, 0.002, 0.001), 0, mat="led_green")
        if (pic * 7) % 3 == 1:
            g.quad((w / 2 - 0.075, y + 0.004, 0.0225), (0.052, 0.004, 0), (-0.004, 0.052, 0.004), mat="sheet", uv=region("sticky_a"))


def keyboard(g, w=0.44, d=0.145):
    with g.at(R("x", 3), d=150):
        g.box((0, 0.008, 0), (w, 0.016, d), 0.003, mat=PUTTY)
        P, N, F, U = [], [], [], []
        for j in range(6):
            x = -w / 2 + 0.010
            while x < w / 2 - 0.018:
                kw = 0.0185 if not (j == 0 and -0.13 < x < 0.02) else 0.115
                if j == 5 and int((x + 1) / 0.0185) % 5 == 0:
                    x += 0.012
                    continue
                z = d / 2 - 0.016 - j * 0.0215
                a, b = min(kw - 0.0025, w / 2 - 0.01 - x), 0.017
                q = len(P)
                for y, s in ((0.0155, 1.0), (0.0235, 0.80)):
                    for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
                        P.append((x + a / 2 + sx * (a / 2 - (1 - s) * 0.009), y, z + sz * b / 2 * s))
                        N.append((sx * 0.4, 0.8, sz * 0.4) if s == 1.0 else (sx * 0.12, 1, sz * 0.12))
                        U.append((P[-1][0] + w / 2, d / 2 - P[-1][2]))
                F += [(q + 4, q + 5, q + 6), (q + 4, q + 6, q + 7)]
                for k in range(4):
                    k1 = (k + 1) % 4
                    F += [(q + k, q + k1, q + 4 + k1), (q + k, q + 4 + k1, q + 4 + k)]
                x += kw
        g.add(P, N, F, np.array(U) * 3, U, g.chart(w, d), CREAM)


def mouse(g):
    n = 9
    a, b = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n), indexing="ij")
    k = np.sqrt(np.clip(1 - np.maximum(np.abs(a), np.abs(b)) ** 6, 0, 1))
    r = np.hypot(a, b).clip(1e-6)
    s = np.maximum(np.abs(a), np.abs(b)) / r
    with g.at(d=120):
        g.sheet(np.stack([a * 0.031 * (0.45 + 0.55 * s * 1.15), 0.034 * k * (1 - 0.18 * b), -b * 0.055 * (0.45 + 0.55 * s * 1.15)], 2), mat=PUTTY)
        g.cyl((-0.002, 0.030, -0.028), (0.002, 0.030, -0.028), 0.009, 12, 0.001, mat=RUB)


def desk_lamp(g, base, p2, p3, aim, mat=BRASS):
    """Balanced-arm lamp in worn brass, in world points. Returns bulb and beam for the bake."""
    b, p2, p3, aim = V(*base), V(*p2), V(*p3), V(*aim)
    p1 = b + (0, 0.075, 0)
    d1, beam = unit(p2 - p1), unit(aim - p3)
    side = unit(np.cross(d1, unit(p3 - p2)))
    with g.at(d=130):
        with g.at(T(*b)):
            g.lathe([(0, 0), (0.080, 0), (0.084, 0.004), (0.082, 0.015), (0.060, 0.021), (0.022, 0.026), (0.013, 0.034), (0.011, 0.062), (0, 0.062)], 32, mat=mat)
        g.cyl(p1 - side * 0.018, p1 + side * 0.018, 0.013, 16, 0.002, mat=mat)
        for p, q in ((p1, p2), (p2, p3)):
            u = unit(q - p)
            w = unit(np.cross(side, u))
            for sd in (-1, 1):
                g.cyl(p + w * 0.010 * sd, q + w * 0.010 * sd, 0.0038, 8, mat=mat, caps=(False, False))
            n = 15
            a, z = p + u * 0.045 + side * 0.010, p + u * 0.17 + side * 0.010
            th = np.linspace(0, 2 * math.pi * n, n * 6 + 1)
            g.tube(a + np.outer(th / th[-1], z - a) + 0.0055 * (np.outer(np.cos(th), side) + np.outer(np.sin(th), w)), 0.0010, 3, mat=SCREW, caps=False)
            g.cyl(q - side * 0.014, q + side * 0.014, 0.013, 16, 0.002, mat=mat)
            g.cyl(q + side * 0.014, q + side * 0.026, 0.0085, 14, 0.002, mat=BLACK)
        w = unit(np.cross(side, d1))
        g.tube(spline([p1, p1 + d1 * 0.08 - w * 0.02, p2 - d1 * 0.06 - w * 0.022, p2 - w * 0.03 + d1 * 0.02, p3 - unit(p3 - p2) * 0.08 + w * 0.02, p3 - beam * 0.05], 5), 0.0026, 5, mat=RUB)
        with g.at(frame(p3 - beam * 0.055, beam) @ R("x", 90)):
            g.lathe([(0, 0), (0.013, 0.0), (0.021, 0.004), (0.024, 0.012), (0.024, 0.070), (0.032, 0.082), (0.052, 0.105), (0.070, 0.135), (0.083, 0.172), (0.0885, 0.198), (0.0905, 0.201), (0.0895, 0.204), (0.0868, 0.202)], 32, mat=mat)
            g.lathe([(0.0868, 0.202), (0.0790, 0.172), (0.0650, 0.136), (0.0470, 0.107), (0.030, 0.090), (0, 0.088)], 32, mat="lamp_enamel")
            a = np.radians(np.linspace(90, -78, 8))
            g.lathe([(0.012, 0.100), (0.014, 0.118)] + [(0.0275 * math.cos(t), 0.150 - 0.0275 * math.sin(t)) for t in a][::-1][1:], 18, 60, mat="bulb_desk")
    return (g.m @ np.append(p3 + beam * 0.098, 1))[:3], g.m[:3, :3] @ beam


# ---- furniture -----------------------------------------------------------------------------------
def desk(g, w=1.70, d=0.80, h=0.75, ped=1):
    """Steel office desk: laminate top in a wooden edge, two foot rails, a drawer pedestal on one side."""
    with g.at(d=110):
        g.box((0, h - 0.0165, 0), (w - 0.03, 0.033, d - 0.03), 0.001, mat="bench_top", )
        for s in (-1, 1):
            g.box((0, h - 0.017, s * (d / 2 - 0.007)), (w, 0.036, 0.016), 0.005, mat=WOOD)
            g.box((s * (w / 2 - 0.007), h - 0.017, 0), (0.016, 0.036, d - 0.030), 0.005, mat=WOOD)
    with g.at(d=70, mat=PUTTY):
        g.box((0, h - 0.055, 0), (w - 0.10, 0.040, d - 0.10), 0.003)
        g.box((0, 0.44, -d / 2 + 0.06), (w - 0.16, 0.50, 0.018), 0.003)
        for s in (-1, 1):
            x = s * (w / 2 - 0.07)
            g.box((x, 0.36, -0.08), (0.045, 0.64, 0.30), 0.006)
            with g.at(T(x - 0.032, 0, 0), SIDE):
                g.extrude(np.array([(-d / 2 + 0.03, 0.008), (d / 2 - 0.02, 0.008), (d / 2 - 0.02, 0.045), (0.24, 0.085), (-0.10, 0.085), (-d / 2 + 0.03, 0.032)]), 0.064, 0.004, 0.004)
            for z in (-d / 2 + 0.06, d / 2 - 0.08):
                g.cyl((x, 0, z), (x, 0.010, z), 0.020, 12, 0.002, mat=RUB)
        x = ped * (w / 2 - 0.33)
        g.box((x, 0.445, 0.02), (0.40, 0.56, 0.60), 0.004)
        for k, (y, a) in enumerate(((0.665, 0.10), (0.545, 0.115), (0.325, 0.30))):
            g.box((x, y, 0.324), (0.376, a, 0.012), 0.004)
            g.tube(fillet([(x - 0.05, y + a * 0.18, 0.330), (x - 0.05, y + a * 0.18 - 0.004, 0.352), (x + 0.05, y + a * 0.18 - 0.004, 0.352), (x + 0.05, y + a * 0.18, 0.330)], 0.012, 3), 0.0045, 7, mat=SCREW)
            if k == 2:
                g.box((x, y + 0.10, 0.3315), (0.078, 0.034, 0.003), 0.0008, mat=SCREW)
                g.quad((x - 0.034, y + 0.087, 0.3335), (0.068, 0, 0), (0, 0.026, 0), mat="sheet", uv=region("log", (0.05, 0.03, 0.55, 0.12)))
        g.cyl((x + 0.15, 0.697, 0.330), (x + 0.15, 0.697, 0.334), 0.007, 12, 0.001, mat=BRASS)


def cushion(g, w, d, h, crown, mat="vinyl_navy"):
    """Upholstered pad with piping, lying flat. Origin at its underside."""
    p = round_rect(w, d, 0.05, 3)
    with g.at(FLAT):
        g.extrude(p, h, 0, 0.006, smooth=True, caps=(True, False), mat=mat)
    n = 11
    s = np.sin(np.linspace(-1, 1, n) * np.pi / 2)
    a, b = np.meshgrid(s, s, indexing="ij")
    q = np.maximum(np.abs(a), np.abs(b)) + 1e-9                                 # square to rounded square
    ang = np.arctan2(b, a)
    lim = np.array([_edge(p, t) for t in ang.ravel()]).reshape(n, n)
    x, z = np.cos(ang) * lim * q, np.sin(ang) * lim * q
    y = h - 0.005 + crown * (1 - q ** 3.2) + 0.0012 * np.sin(x * 60) * np.sin(z * 47)
    g.sheet(np.stack([x, y, -z], 2), mat=mat)
    c = np.array([(px, h - 0.005, -pz) for px, pz in p * 0.995])
    g.tube(c, 0.0045, 6, mat=mat, closed=True)


def _edge(p, t):
    """Distance from the centre to the outline in direction t."""
    dx, dy = math.cos(t), math.sin(t)
    a, e = p, np.roll(p, -1, 0) - p
    den = dx * e[:, 1] - dy * e[:, 0]
    den = np.where(np.abs(den) < 1e-12, 1e-12, den)
    s = (a[:, 0] * e[:, 1] - a[:, 1] * e[:, 0]) / den
    k = (a[:, 0] * dy - a[:, 1] * dx) / den
    ok = (s > 0) & (k >= -1e-6) & (k <= 1 + 1e-6)
    return float(s[ok].min())


def chair(g, turn=0.0, tilt=6):
    """Tanker chair: five feet on castors, steel arms, navy vinyl gone shiny."""
    with g.at(R("y", turn), d=80):
        for k in range(5):
            a = 2 * math.pi * k / 5 + 0.3
            c, s = math.cos(a), math.sin(a)
            g.beam((c * 0.03, 0.118, s * 0.03), (c * 0.285, 0.082, s * 0.285), rect(0.036, 0.024), bevel=0.005, mat="alu_machined")
            with g.at(T(c * 0.275, 0, s * 0.275), R("y", 70 * k)):
                for sx in (-1, 1):
                    g.cyl((sx * 0.006, 0.026, 0.012), (sx * 0.022, 0.026, 0.012), 0.026, 14, 0.004, mat=RUB)
                g.cyl((0, 0.03, 0), (0, 0.078, 0), 0.008, 8, mat=SCREW)
        g.cyl((0, 0.09, 0), (0, 0.24, 0), 0.030, 18, 0.004, mat="alu_machined")
        g.cyl((0, 0.24, 0), (0, 0.41, 0), 0.018, 16, mat=SCREW)
        g.box((0, 0.412, 0), (0.22, 0.024, 0.26), 0.006, mat="steel_dark")
        g.cyl((0.10, 0.405, 0.05), (0.27, 0.398, 0.07), 0.005, 8, 0.001, mat=SCREW)
        with g.at(T(0, 0.424, 0.01), R("x", 1.5)):
            cushion(g, 0.49, 0.47, 0.045, 0.026)
        with g.at(T(0, 0.735, 0.268), R("x", tilt)):
            g.box((0, 0, 0), (0.40, 0.28, 0.006), 0.002, mat="steel_dark")
        with g.at(T(0, 0.735, 0.262), R("x", -90 + tilt)):
            cushion(g, 0.45, 0.33, 0.034, 0.020)
        for s in (-1, 1):
            g.tube(fillet([(s * 0.10, 0.410, 0.05), (s * 0.285, 0.412, 0.05), (s * 0.285, 0.655, 0.10), (s * 0.285, 0.655, -0.12), (s * 0.285, 0.55, -0.17), (s * 0.285, 0.412, 0.02)], 0.05, 4), 0.0105, 8, mat="alu_machined")
            g.box((s * 0.285, 0.672, -0.02), (0.050, 0.026, 0.23), 0.009, mat="vinyl_navy")
        g.tube(fillet([(0, 0.405, 0.10), (0, 0.42, 0.29), (0, 0.80, 0.31)], 0.06, 5), 0.014, 8, mat="alu_machined")


def cabinet(g, w=0.90, h=0.68, d=0.42, doors=2):
    """Low steel cupboard with sliding fronts."""
    with g.at(d=70, mat=PUTTY):
        g.box((0, h / 2 + 0.02, 0), (w - 0.004, h - 0.04, d), 0.004)
        g.box((0, 0.02, -0.02), (w - 0.04, 0.04, d - 0.06), 0, mat=BLACK)
        g.box((0, h - 0.008, 0.003), (w, 0.020, d + 0.014), 0.004, mat=WOOD)
        for k in range(doors):
            x = -w / 2 + w * (k + 0.5) / doors
            g.box((x, h / 2 + 0.012, d / 2 + 0.004), (w / doors - 0.012, h - 0.085, 0.010), 0.003)
            g.box((x + (0.5 - (k % 2)) * (w / doors - 0.12), h / 2 + 0.05, d / 2 + 0.0095), (0.020, 0.11, 0.003), 0.001, mat=BLACK)


def lectern(g):
    """The Lead's place: a sloping wooden top on one post, an open log, a microphone on a neck."""
    with g.at(d=130, mat=WOOD):
        g.box((0, 0.022, 0), (0.50, 0.044, 0.42), 0.008)
        g.box((0, 0.53, -0.01), (0.105, 0.98, 0.105), 0.008)
        with g.at(T(0, 1.06, 0), R("x", 17)):
            g.box((0, 0, 0), (0.66, 0.030, 0.48), 0.005)
            g.box((0, 0.024, 0.232), (0.66, 0.030, 0.016), 0.004)
            g.box((0, -0.03, 0), (0.30, 0.03, 0.30), 0.004)
            for s, n in ((-1, "log"), (1, "log_b")):
                g.box((s * 0.118, 0.022, 0.02), (0.222, 0.014 + 0.006 * (s > 0), 0.300), 0, mat="paper")
                paper(g, n, 0.220, 0.298, (s * 0.118, 0.0295 + 0.003 * (s > 0), 0.02), 0, 0.012, seed=s + 1)
            g.box((0, 0.0165, 0.02), (0.475, 0.003, 0.315), 0.001, mat=NAVY)
            g.cyl((0.27, 0.014, -0.17), (0.27, 0.030, -0.17), 0.024, 20, 0.003, mat=BLACK)
        g.tube(spline([(0.27, 1.12, -0.17), (0.275, 1.25, -0.19), (0.26, 1.36, -0.12), (0.225, 1.385, -0.03)], 7), 0.0045, 8, mat=SCREW)
        g.cyl((0.232, 1.386, -0.045), (0.205, 1.375, 0.012), 0.012, 14, 0.004, mat=RUB)


def socket(g, n=2):
    """Wall box facing +z, with n outlets and a lead or two."""
    g.box((0, 0, 0.018), (0.075 * n, 0.080, 0.036), 0.004, mat="steel_screw")
    for k in range(n):
        x = (k - (n - 1) / 2) * 0.072
        g.box((x, 0, 0.037), (0.046, 0.046, 0.003), 0.001, mat=CREAM)
        for s in (-1, 1):
            g.box((x + s * 0.008, 0, 0.0388), (0.0035, 0.011, 0.001), 0, mat=BLACK)


def conduit(g, pts, r=0.0125, boxes=(), n=(0, 0, 1)):
    """Bent steel conduit on a wall with straps and couplings; pts already on the wall's axis line."""
    p = fillet(pts, 0.09, 6)
    g.tube(p, r, 9, mat="alu_extrusion")
    pts = [V(*q) for q in pts]
    n = V(*n)
    for a, b in zip(pts, pts[1:]):
        L = np.linalg.norm(b - a)
        u = unit(b - a)
        for t in np.arange(0.35, L - 0.2, 0.9):
            c = a + u * t
            s = np.cross(n, u)
            g.beam(c - u * 0.009, c + u * 0.009, rect(0.030, 0.030), up=n, mat="alu_extrusion")
            g.beam(c - s * 0.034 - n * r * 0.8, c + s * 0.034 - n * r * 0.8, rect(0.018, 0.003), up=n, mat="alu_extrusion")


def lead(g, *pts, r=0.0032, mat=RUB, k=6):
    g.tube(spline(pts, k), r, 5, mat=mat)
