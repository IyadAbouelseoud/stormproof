"""Everything that stands about in the hall: shelving, cases, trolleys, ladder, gas bottles, cabinets, a covered pallet."""
from __future__ import annotations

import math

import numpy as np

from _bench import carton, coil, crate
from _kit import Geo, R, T, V, fillet, rect, round_rect, spline

GREY, NAVY = "steel_paint_grey", "steel_paint_navy"


def castor(g, x, z, r=0.05, yaw=0.0):
    with g.at(T(x, 0, z), R("y", yaw)):
        g.cyl((-0.014, r, 0.02), (0.014, r, 0.02), r, 18, 0.006, mat="rubber_black")
        g.cyl((-0.018, r, 0.02), (0.018, r, 0.02), r * 0.45, 12, 0.003, mat="steel_screw")
        for sx in (-1, 1):
            g.beam((sx * 0.022, r, 0.02), (sx * 0.022, r * 2.15, 0.0), rect(0.03, 0.003), up=(1, 0, 0), mat="steel_screw")
        g.box((0, r * 2.2, 0), (0.05, 0.006, 0.055), 0.001, mat="steel_screw")


def shelf(g, w=1.5, d=0.5, h=1.9, n=5):
    """Chromed wire shelving on castors. Returns the shelf heights."""
    ys = [0.22 + (h - 0.27) * i / (n - 1) for i in range(n)]
    with g.at(mat="steel_screw", d=16):
        for sx in (-1, 1):
            for sz in (-1, 1):
                x, z = sx * (w / 2 - 0.02), sz * (d / 2 - 0.02)
                g.cyl((x, 0.11, z), (x, h, z), 0.0125, 10, 0.003)
                castor(g, x, z, 0.05, 25 * sx * sz)
        for y in ys:
            for sz in (-1, 1):
                for dy in (0.0, -0.032):
                    g.cyl((-w / 2 + 0.03, y + dy, sz * (d / 2 - 0.012)), (w / 2 - 0.03, y + dy, sz * (d / 2 - 0.012)), 0.0035, 5, caps=(False, False))
                k = 12
                zz = [(-w / 2 + 0.03 + (w - 0.06) * i / k, y - 0.032 * (i % 2), sz * (d / 2 - 0.012)) for i in range(k + 1)]
                g.tube(zz, 0.0025, 4, caps=False)
            for sx in (-1, 1):
                for dy in (0.0, -0.032):
                    g.cyl((sx * (w / 2 - 0.012), y + dy, -d / 2 + 0.03), (sx * (w / 2 - 0.012), y + dy, d / 2 - 0.03), 0.0035, 5, caps=(False, False))
                for sz in (-1, 1):
                    g.cyl((sx * (w / 2 - 0.02), y - 0.040, sz * (d / 2 - 0.02)), (sx * (w / 2 - 0.02), y + 0.006, sz * (d / 2 - 0.02)), 0.0175, 10, 0.002)
            for x in np.arange(-w / 2 + 0.06, w / 2 - 0.03, 0.045):
                g.cyl((x, y + 0.002, -d / 2 + 0.012), (x, y + 0.002, d / 2 - 0.012), 0.0022, 4, caps=(False, False))
    return [y + 0.005 for y in ys]


def bin_(g, w=0.22, h=0.13, d=0.30, mat="plastic_blue"):
    """Open-fronted picking bin."""
    t = 0.004
    side = np.array([(-d / 2, 0), (d / 2 - 0.03, 0), (d / 2, h * 0.42), (d / 2 - 0.05, h * 0.55), (d / 2 - 0.11, h), (-d / 2, h)])
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2] = (0, 0, 1), (0, 1, 0), (-1, 0, 0)
    with g.at(mat=mat):
        for x in (-w / 2 + t, w / 2):
            with g.at(T(x, 0, 0) @ m):
                g.extrude(side, t)
        g.box((0, t / 2, -0.012), (w - 2 * t, t, d - 0.03))
        g.box((0, h / 2, -d / 2 + t / 2), (w - 2 * t, h, t))
        g.beam((-w / 2 + t, h * 0.21, d / 2 - 0.016), (w / 2 - t, h * 0.21, d / 2 - 0.016), rect(t, h * 0.42), up=(0, h * 0.42, 0.03))
        g.box((0, h * 0.44, d / 2 - 0.004), (w, 0.012, 0.014), 0.003)
        g.box((0, h * 0.24, d / 2), (w * 0.5, 0.032, 0.003), mat="paper")


def case(g, w=0.55, h=0.24, d=0.38, mat="alu_extrusion"):
    """Aluminium transport case: corner balls, latches, handle."""
    g.box((0, h / 2, 0), (w, h, d), 0.006, mat=mat)
    g.box((0, h * 0.66, 0), (w + 0.006, 0.010, d + 0.006), 0.002, mat="steel_screw")
    for sx in (-1, 1):
        for sz in (-1, 1):
            g.box((sx * w / 2, h / 2, sz * d / 2), (0.022, h + 0.004, 0.022), 0.004, mat="steel_screw")
            for y in (0.016, h - 0.016):
                g.box((sx * (w / 2 - 0.008), y, sz * (d / 2 - 0.008)), (0.046, 0.040, 0.046), 0.010, mat="steel_dark")
    for x in (-w * 0.3, w * 0.3):
        g.box((x, h * 0.64, d / 2 + 0.006), (0.045, 0.07, 0.010), 0.003, mat="steel_screw")
        g.box((x, h * 0.55, d / 2 + 0.013), (0.022, 0.03, 0.006), 0.002, mat="steel_dark")
    g.tube(fillet([(-0.07, h * 0.42, d / 2 + 0.004), (-0.07, h * 0.42, d / 2 + 0.034), (0.07, h * 0.42, d / 2 + 0.034), (0.07, h * 0.42, d / 2 + 0.004)], 0.015), 0.006, 8, mat="rubber_black")


def stocked(g, seed, **kw):
    ys = shelf(g, **kw)
    w = kw.get("w", 1.5)
    r = np.random.default_rng(seed)
    gap = ys[1] - ys[0]
    for i, y in enumerate(ys):
        x = -w / 2 + 0.05
        last = i == len(ys) - 1
        while x < w / 2 - 0.24:
            kind = r.choice(["bin", "case", "box", "crate", "gap", "coil"], p=[0.42, 0.17, 0.15, 0.10, 0.11, 0.05])
            top = 0.30 if last else gap - 0.07
            with g.at(d=24):
                if kind == "bin":
                    for k in range(int(r.integers(2, 4))):
                        if x + 0.21 > w / 2 - 0.02:
                            break
                        with g.at(T(x + 0.105, y, 0.06 + r.normal(0, 0.008)), R("y", r.normal(0, 1.5))):
                            bin_(g, 0.20, min(0.14, top), 0.31, "plastic_blue" if seed % 2 or i % 2 else GREY)
                            for _ in range(int(r.integers(0, 4))):
                                with g.at(T(r.uniform(-0.05, 0.05), 0.03, r.uniform(-0.1, 0.07)), R("y", r.uniform(0, 180))):
                                    g.box((0, 0, 0), (0.07, 0.045, 0.04), 0.004, mat=str(r.choice(["steel_dark", "plastic_white", "cardboard", "brass"])))
                        x += 0.214
                elif kind == "gap":
                    x += r.uniform(0.12, 0.3)
                elif kind == "coil":
                    with g.at(T(x + 0.15, y, 0)):
                        coil(g, 0.10, 4, 0.009, str(r.choice(["rubber_black", "wire_white"])))
                    x += 0.32
                else:
                    ww = float(r.uniform(0.30, 0.50))
                    if x + ww > w / 2 - 0.03:
                        break
                    hh = min(float(r.uniform(0.16, 0.30)), top)
                    with g.at(T(x + ww / 2, y, r.normal(0, 0.01)), R("y", r.normal(0, 2.2))):
                        if kind == "case":
                            case(g, ww - 0.02, hh, 0.38)
                        elif kind == "crate":
                            crate(g, ww - 0.04, min(hh, 0.24), 0.36, str(r.choice(["plastic_blue", GREY])))
                        else:
                            carton(g, ww - 0.03, hh * 0.95, 0.36)
                    x += ww + 0.02


def trolley(g, w=0.9, d=0.55, h=0.88, mat=GREY):
    """Two-deck workshop trolley with a push handle."""
    with g.at(mat=mat, d=60):
        for sx in (-1, 1):
            for sz in (-1, 1):
                g.box((sx * (w / 2 - 0.02), h / 2 + 0.055, sz * (d / 2 - 0.02)), (0.036, h - 0.11, 0.036), 0.004)
                castor(g, sx * (w / 2 - 0.05), sz * (d / 2 - 0.05), 0.055, 30 * sx + 12 * sz)
        for y in (0.22, h - 0.02):
            g.box((0, y - 0.03, 0), (w, 0.012, d), 0.002)
            for s in (-1, 1):
                g.box((0, y - 0.012, s * (d / 2 - 0.004)), (w, 0.048, 0.008), 0.002)
                g.box((s * (w / 2 - 0.004), y - 0.012, 0), (0.008, 0.048, d - 0.016), 0.002)
        g.tube(fillet([(w / 2 - 0.02, h - 0.02, -d / 2 + 0.05), (w / 2 + 0.11, h + 0.07, -d / 2 + 0.05), (w / 2 + 0.11, h + 0.07, d / 2 - 0.05), (w / 2 - 0.02, h - 0.02, d / 2 - 0.05)], 0.05), 0.012, 10, mat="steel_screw")
    return h - 0.044, 0.196


def mug(g):
    with g.at(d=200):
        g.lathe([(0, 0.0), (0.030, 0.0), (0.0325, 0.002), (0.0375, 0.012), (0.0400, 0.030), (0.0410, 0.092), (0.0400, 0.0945), (0.0385, 0.093), (0.0372, 0.075)], 40, mat="ceramic_mug")
        g.lathe([(0.0372, 0.075), (0.0, 0.075)], 40, mat="wood_dark")                  # what is left of the coffee
        a = np.linspace(-1.35, 1.35, 13)
        g.tube(np.stack([0.037 + 0.030 * np.cos(a), 0.048 + 0.028 * np.sin(a), 0 * a], 1), 0.0052, 10, mat="ceramic_mug")


def radio(g):
    """Old portable set: wooden case, slotted speaker, two knobs, tuning window, aerial up."""
    w, h, d = 0.30, 0.185, 0.085
    with g.at(d=180):
        with g.at(T(0, 0.006 + h / 2, -d / 2)):
            g.extrude(round_rect(w, h, 0.022, 4), d, 0, 0.003, mat="wood_dark")
            g.extrude(round_rect(w - 0.022, h - 0.022, 0.014, 3), d + 0.0025, 0, 0.001, caps=(False, True), mat="lamp_enamel")
        z = d / 2 + 0.0025
        for k in range(13):
            g.box((-0.058, 0.042 + 0.0095 * k, z), (0.128, 0.0052, 0.004), 0.001, mat="rubber_black")
        for x in (-0.130, 0.014):
            g.box((x, 0.099, z), (0.004, 0.13, 0.005), 0.001, mat="brass")
        g.box((0.080, 0.146, z), (0.096, 0.030, 0.004), 0.001, mat="brass")
        g.box((0.080, 0.146, z + 0.002), (0.086, 0.021, 0.002), mat="glass_lens")
        g.box((0.066, 0.146, z + 0.0034), (0.0012, 0.019, 0.001), mat="brass")
        for x, r in ((0.052, 0.018), (0.108, 0.018)):
            g.cyl((x, 0.085, z), (x, 0.085, z + 0.013), r, 28, 0.003, mat="chip_black")
            g.cyl((x, 0.085, z + 0.013), (x, 0.085, z + 0.0142), r * 0.7, 24, 0.0006, mat="brass")
        g.cyl((0.128, 0.045, z), (0.128, 0.045, z + 0.0025), 0.003, 10, 0.001, mat="led_amber")
        for x in (-0.12, 0.12):
            g.cyl((x, 0.0, 0), (x, 0.007, 0), 0.010, 12, mat="rubber_black")
        g.tube(fillet([(-0.135, 0.17, 0), (-0.135, 0.225, -0.01), (0.135, 0.225, -0.01), (0.135, 0.17, 0)], 0.03), 0.0055, 8, mat="wood_dark")
        p, u = V(0.125, 0.19, -0.032), V(0.42, 1, -0.10)
        u = u / np.linalg.norm(u)
        for k, (a, b) in enumerate(((0, 0.13), (0.13, 0.25), (0.25, 0.36), (0.36, 0.46))):
            g.cyl(p + u * a, p + u * b, 0.0032 - 0.0006 * k, 8, mat="steel_screw")
        g.cyl(p + u * 0.455, p + u * 0.462, 0.0032, 8, 0.001, mat="steel_screw")


def rag(g, w=0.26, d=0.2):
    n = 17
    u, v = np.meshgrid(np.linspace(-w / 2, w / 2, n), np.linspace(d / 2, -d / 2, n), indexing="ij")
    y = 0.004 + 0.010 * np.abs(np.sin(u * 31 + v * 17)) * np.exp(-((u / w) ** 2 + (v / d) ** 2) * 3) + 0.004 * np.sin(v * 40 - u * 9) ** 2
    g.sheet(np.stack([u + 0.012 * np.sin(v * 25), y, v + 0.012 * np.sin(u * 22)], 2), mat="canvas")


def cylinders(g):
    """Three gas bottles chained in a stand."""
    with g.at(d=36):
        g.box((0, 0.09, 0), (0.95, 0.03, 0.42), 0.004, mat=GREY)
        for sx in (-1, 1):
            g.box((sx * 0.46, 0.55, -0.18), (0.035, 0.95, 0.035), 0.004, mat=GREY)
            castor(g, sx * 0.40, 0.15, 0.036, 10)
            castor(g, sx * 0.40, -0.15, 0.036, -10)
        for y in (0.55, 0.98):
            g.box((0, y, -0.18), (0.92, 0.035, 0.03), 0.004, mat=GREY)
        for k, (x, m) in enumerate(((-0.29, "steel_dark"), (0.0, "steel_dark"), (0.29, GREY))):
            with g.at(T(x, 0.105, 0.0)):
                g.lathe([(0, 0), (0.105, 0), (0.115, 0.012), (0.115, 1.12), (0.108, 1.19), (0.085, 1.245), (0.05, 1.28), (0.042, 1.29), (0.042, 1.33), (0, 1.33)], 26, mat=m)
                g.lathe([(0.1158, 1.08), (0.1158, 1.12), (0.1088, 1.191), (0.098, 1.22)], 26, mat="plastic_white" if k < 2 else "plastic_blue")
                if k == 1:
                    g.cyl((0, 1.33, 0), (0, 1.42, 0), 0.016, 12, 0.002, mat="brass")
                    g.cyl((0, 1.38, 0), (0, 1.38, 0.07), 0.011, 10, 0.002, mat="brass")
                    g.cyl((0, 1.40, 0.07), (0, 1.40, 0.11), 0.034, 20, 0.004, mat="brass")
                    g.cyl((0, 1.40, 0.1101), (0, 1.40, 0.1105), 0.028, 20, mat="plastic_white")
                    g.cyl((0, 1.42, 0), (0, 1.44, 0), 0.032, 16, 0.004, mat="steel_dark")
                else:
                    g.lathe([(0.044, 1.30), (0.046, 1.32), (0.046, 1.42), (0.036, 1.46), (0, 1.47)], 18, mat=m)
        ch = [(-0.44, 0.93, -0.17), (-0.42, 0.91, 0.06), (-0.29, 0.89, 0.123), (-0.145, 0.875, 0.09), (0, 0.885, 0.123), (0.145, 0.875, 0.09), (0.29, 0.89, 0.123), (0.42, 0.91, 0.06), (0.44, 0.93, -0.17)]
        g.tube(spline(ch, 4), 0.005, 5, mat="steel_screw")


def ladder(g):
    """Rolling platform steps, five treads, hand rails."""
    with g.at(mat="alu_extrusion", d=30):
        W, n = 0.62, 5
        rise, run = 0.24, 0.20
        for sx in (-1, 1):
            x = sx * W / 2
            g.beam((x, 0.12, 0.62), (x, n * rise + 0.02, 0.62 - n * run), rect(0.05, 0.022), up=(1, 0, 0), bevel=0.002)
            g.tube(fillet([(x, 0.11, -0.62), (x, n * rise + 0.88, -0.62), (x, n * rise + 0.88, -0.30), (x, 0.92, 0.66), (x, 0.12, 0.62)], 0.12), 0.016, 10)
            g.cyl((x, n * rise, -0.62), (x, n * rise, 0.62 - n * run + 0.02), 0.014, 8)
            g.cyl((x, 0.35, -0.62), (x, 0.35, 0.44), 0.012, 8)
            g.cyl((x, 0.35, -0.60), (x, n * rise - 0.05, -0.30), 0.010, 8)
            for z in (0.58, -0.60):
                castor(g, x, z, 0.05, 0)
        for y in (0.35, n * rise + 0.88, n * rise + 0.45):
            g.cyl((-W / 2, y, -0.62), (W / 2, y, -0.62), 0.013, 8)
        for k in range(1, n + 1):
            y, z = k * rise, 0.62 - k * run
            deep = 0.21 if k < n else 0.42
            g.box((0, y, z + 0.09 - deep / 2), (W - 0.02, 0.028, deep), 0.004)
            for j in range(int(deep / 0.035)):
                g.box((0, y + 0.0155, z + 0.075 - 0.035 * j), (W - 0.06, 0.004, 0.012), 0.001, mat="rubber_black")


def cabinet(g, w=0.9, h=1.85, d=0.48, mat=GREY):
    with g.at(mat=mat, d=40):
        g.box((0, 0.05, -0.01), (w - 0.04, 0.10, d - 0.04), mat="steel_dark")
        g.box((0, h / 2 + 0.05, 0), (w, h - 0.10, d), 0.005)
        for sx in (-1, 1):
            g.box((sx * w / 4, h / 2 + 0.05, d / 2 + 0.006), (w / 2 - 0.012, h - 0.14, 0.014), 0.004)
            for k in range(5):
                g.box((sx * w / 4, h - 0.18 - 0.024 * k, d / 2 + 0.0135), (0.16, 0.007, 0.004), mat="steel_dark")
            for y in (0.32, h - 0.32):
                g.cyl((sx * (w / 2 - 0.004), y - 0.03, d / 2 + 0.008), (sx * (w / 2 - 0.004), y + 0.03, d / 2 + 0.008), 0.007, 8, mat="steel_screw")
        g.box((0.035, h * 0.55, d / 2 + 0.022), (0.022, 0.13, 0.020), 0.005, mat="steel_screw")


def tool_chest(g):
    """Roller chest, seven drawers."""
    w, d = 0.72, 0.46
    with g.at(mat="plastic_blue", d=50):
        g.box((0, 0.53, 0), (w, 0.80, d), 0.008)
        y = 0.90
        for h in (0.07, 0.07, 0.09, 0.09, 0.12, 0.15, 0.15):
            y -= h
            g.box((0, y + h / 2, d / 2 + 0.007), (w - 0.05, h - 0.010, 0.016), 0.003)
            g.box((0, y + h - 0.018, d / 2 + 0.018), (w - 0.07, 0.012, 0.012), 0.004, mat="alu_extrusion")
        g.box((0, 0.938, 0), (w + 0.01, 0.016, d + 0.01), 0.005, mat="rubber_black")
        for sx in (-1, 1):
            for sz in (-1, 1):
                castor(g, sx * 0.29, sz * 0.17, 0.055, 20 * sx)
        g.tube(fillet([(w / 2, 0.84, -0.15), (w / 2 + 0.055, 0.84, -0.15), (w / 2 + 0.055, 0.84, 0.15), (w / 2, 0.84, 0.15)], 0.02), 0.011, 8, mat="steel_screw")


def pallet(g, w=1.2, d=0.8):
    with g.at(mat="cardboard", d=26):
        for z in (-d / 2 + 0.05, 0, d / 2 - 0.05):
            g.box((0, 0.011, z), (w, 0.022, 0.1), 0.002)
            for x in (-w / 2 + 0.07, 0, w / 2 - 0.07):
                g.box((x, 0.061, z), (0.14, 0.078, 0.1), 0.002)
        for x in (-w / 2 + 0.07, 0, w / 2 - 0.07):
            g.box((x, 0.111, 0), (0.14, 0.022, d), 0.002)
        for z in np.linspace(-d / 2 + 0.05, d / 2 - 0.05, 6):
            g.box((0, 0.133, z), (w, 0.022, 0.1), 0.002)


def shroud(g, w=1.12, d=0.76, y0=0.145, h=1.0):
    """Canvas cover over something square: soft shoulders, folds at the corners, hem just off the pallet."""
    n = 145
    a = np.linspace(0, 2 * math.pi, n)
    ca, sa = np.cos(a), np.sin(a)
    k = 7.0                                       # superellipse: a box with round corners
    r = (np.abs(ca) ** k + np.abs(sa) ** k) ** (-1 / k)
    corner = np.exp(-(((np.abs(ca) - np.abs(sa)) / 0.42) ** 2))
    p = np.random.default_rng(8).random(4) * 6.28
    rows = [(0.02, 0), (0.5, 0.006), (0.86, 0.004), (0.96, 0.0), (0.995, -0.018), (1.0, -0.05)] + [(1.0, -t * h) for t in np.linspace(0.14, 1, 9)]
    G = np.zeros((n, len(rows), 3))
    for j, (s, dy) in enumerate(rows):
        drop = max(0.0, -dy / h)
        fold = drop * (0.030 * corner * (1 + 0.9 * np.sin(a * 24 + p[0])) + 0.011 * np.sin(a * 13 + p[1] + drop * 2) + 0.006 * np.sin(a * 29 + p[2]))
        rad = r * s + fold / 0.5
        y = y0 + h + dy + (0.010 * np.sin(ca * r * s * 5 + p[3]) * np.cos(sa * r * s * 4) if drop < 0.02 else 0) + (0.012 * np.sin(a * 5) if j == len(rows) - 1 else 0)
        G[:, j] = np.stack([ca * rad * w / 2, np.broadcast_to(y, n), sa * rad * d / 2], 1)
    G[-1] = G[0]
    wrap = np.concatenate([G[-2:-1], G, G[1:2]])
    nn = np.cross(np.gradient(wrap, axis=0), np.gradient(wrap, axis=1))[1:-1]
    nn /= np.maximum(np.linalg.norm(nn, axis=2, keepdims=True), 1e-9)
    nn[:, 0] = (0, 1, 0) if nn[:, 1, 1].mean() > 0 else (0, -1, 0)
    with g.at(d=34):
        g.sheet(G, mat="canvas", normals=nn, flip=nn[0, 1, 1] < 0)
        for y in (0.42, 0.86):                       # straps
            j = int(np.argmin(np.abs(G[0, :, 1] - (y0 + y))))
            g.tube((G[:-1, j] * (1.008, 1, 1.012))[::2], 0.007, 5, mat="lacing_cord", closed=True)


def build_props():
    g = Geo("props", "props")
    N, S = np.eye(4), R("y", 180)
    E, W = R("y", -90), R("y", 90)

    def place(x, z, *m):
        return g.at(T(x, 0, z), *m)

    # north wall
    with place(-9.75, -7.12, R("y", 1)):
        stocked(g, 11)
    with place(-8.05, -7.10, R("y", -2)):
        stocked(g, 4, w=1.2)
    with place(-5.95, -7.18, N):
        cabinet(g)
    with place(-5.02, -7.18, N):
        cabinet(g, 0.9, 1.85, 0.48, NAVY)
    with place(-3.95, -7.1, R("y", 3)):
        tool_chest(g)
        with g.at(T(-0.12, 0.946, 0.02), R("y", 9), d=30):
            case(g, 0.42, 0.16, 0.30)
    with place(-2.55, -6.75, R("y", 32)):
        ladder(g)
    with place(2.85, -7.2, R("y", -2)):
        cylinders(g)
    with place(4.7, -6.75, R("y", 4)):
        pallet(g)
        shroud(g)
    with place(6.5, -7.05, R("y", -1)):
        stocked(g, 21)
    # east wall, both sides of the door
    with place(11.22, -6.4, E):
        stocked(g, 8)
    with place(11.15, -4.75, E, R("y", 5)):
        for k, (dx, dz, a) in enumerate(((0, 0, 2), (0.02, -0.01, -3), (-0.03, 0.01, 5))):
            with g.at(T(dx, 0.36 * k, dz), R("y", a), d=30):
                case(g, 0.95 - 0.12 * k, 0.355, 0.60 - 0.06 * k, "alu_extrusion" if k != 1 else GREY)
    with place(10.9, 5.4, E, R("y", -6)):
        pallet(g)
        for x, y, z, w, h, d, a in ((-0.3, 0.145, -0.1, 0.55, 0.42, 0.55, 1), (0.31, 0.145, 0.02, 0.5, 0.5, 0.6, -2), (-0.28, 0.569, -0.08, 0.48, 0.3, 0.42, 8)):
            with g.at(T(x, y, z), R("y", a), d=28):
                carton(g, w, h, d)
    # south wall
    with place(-4.8, 7.1, S, R("y", 2)):
        stocked(g, 13)
    with place(-0.2, 7.1, S):
        stocked(g, 6)
    with place(1.5, 7.1, S, R("y", -2)):
        stocked(g, 15, w=1.2)
    with place(4.6, 6.95, S):                          # second bench, tidy
        with g.at(mat=GREY, d=36):
            g.box((0, 0.87, 0), (1.9, 0.045, 0.75), 0.004, mat="bench_top")
            for sx in (-1, 1):
                for sz in (-1, 1):
                    g.box((sx * 0.88, 0.425, sz * 0.31), (0.06, 0.85, 0.06), 0.004)
            g.box((0, 0.24, 0), (1.72, 0.022, 0.64), 0.003)
            g.box((0, 0.79, 0.31), (1.7, 0.09, 0.04), 0.004)
        with g.at(T(-0.55, 0.8925, 0), R("y", 4), d=36):
            case(g, 0.5, 0.2, 0.34)
        with g.at(T(0.35, 0.8925, 0.05), d=36):
            carton(g, 0.34, 0.22, 0.28)
        with g.at(T(0.0, 0.251, 0), d=30):
            crate(g, 0.55, 0.26, 0.4)
    with place(7.4, 7.05, S):
        cabinet(g)
    # west wall, either side of the board
    with place(-11.5, -5.9, W):
        cabinet(g, 0.9, 1.85, 0.48, NAVY)
    with place(-11.45, 5.6, W, R("y", 2)):
        tool_chest(g)
    # on the floor: a plain trolley near the walkway, and the one with the mug and the radio outside the clean line
    with place(-8.55, -2.0, R("y", 68)):
        top, low = trolley(g, mat=NAVY)
        with g.at(T(-0.16, top, 0.02), R("y", 5), d=50):
            case(g, 0.46, 0.18, 0.34)
        with g.at(T(0.0, low, 0.0), d=40):
            crate(g, 0.5, 0.22, 0.36, GREY)
    with place(1.62, 1.55, R("y", 24)):
        top, low = trolley(g)
        with g.at(T(-0.20, top, -0.06), R("y", 10)):
            radio(g)
        with g.at(T(0.17, top, 0.09), R("y", -35)):
            mug(g)
        with g.at(T(0.26, top, -0.12), R("y", 20), d=110):
            rag(g)
        with g.at(T(0.02, top, 0.16), R("y", 6), d=110):       # a few sheets of paper, blank side up
            for k in range(3):
                with g.at(R("y", 4 * k - 3)):
                    g.box((0, 0.0008 + 0.0011 * k, 0), (0.21, 0.001, 0.148), mat="paper")
        with g.at(T(-0.15, low, 0.0), R("y", -4), d=50):
            carton(g, 0.34, 0.2, 0.28)
        with g.at(T(0.24, low, 0.02), d=50):
            coil(g, 0.10, 4, 0.008, "wire_white")
    return g
