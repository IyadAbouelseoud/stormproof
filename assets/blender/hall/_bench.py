"""The bench corner: bench, mat, fixture, lamp, trays, tools and the clean tent. All in the `bench` atlas.
Bench top is y = 0.900; the 3U stands with its centre at (-2, 1.2, 0)."""
from __future__ import annotations

import math

import numpy as np

from _kit import Geo, R, T, V, c_section, fillet, frame, l_section, ngon, rect, round_rect, spline, tslot, unit

BX, BY = -2.0, 0.90                       # bench centre and top
TENT = (-4.5, 0.5, -2.0, 2.0, 2.8)        # x0, x1, z0, z1, height
P = 0.06                                  # tent post
LAMP = dict(base=(-2.79, 0.90, -0.29), p1=(-2.79, 0.985, -0.29), p2=(-2.90, 1.50, -0.10), p3=(-2.44, 1.70, 0.21), aim=(-1.99, 1.12, 0.01))
PANELS = [(-2.0, 2.66, -0.62), (-2.0, 2.66, 0.62)]
PANEL = (1.2, 0.30)
TURN_Y = 0.945


def bench(g):
    with g.at(T(BX, BY, 0), mat="steel_paint_grey", d=60):
        with g.at(d=330):
            g.box((0, -0.0225, 0), (2.0, 0.045, 0.9), 0.004, mat="bench_top")
        for sx in (-1, 1):
            for sz in (-1, 1):
                x, z = sx * 0.92, sz * 0.38
                g.box((x, -0.455, z), (0.06, 0.82, 0.06), 0.005)
                g.cyl((x, -0.89, z), (x, -0.865, z), 0.032, 16, 0.004, mat="steel_dark")
                g.cyl((x, -0.875, z), (x, -0.85, z), 0.010, 8, mat="steel_screw")
                for y in (-0.095, -0.125):
                    g.bolt((x + sx * 0.03, y, z), (sx, 0, 0), 0.008)
                    g.bolt((x, y, z + sz * 0.03), (0, 0, sz), 0.008)
        for sz in (-1, 1):
            g.box((0, -0.085, sz * 0.38), (1.78, 0.08, 0.035), 0.004)
            g.box((0, -0.68, sz * 0.38), (1.78, 0.045, 0.03), 0.004)
        for sx in (-1, 1):
            g.box((sx * 0.92, -0.085, 0), (0.035, 0.08, 0.70), 0.004)
            g.box((sx * 0.92, -0.68, 0), (0.03, 0.045, 0.70), 0.004)
        with g.at(d=110):
            g.box((0, -0.645, 0), (1.80, 0.022, 0.80), 0.003)                       # lower shelf
        # drawer unit under the right end
        with g.at(T(0.63, -0.30, 0.0), d=130):
            g.box((0, 0.01, 0), (0.46, 0.33, 0.68), 0.005)
            for k in range(3):
                g.box((0, 0.115 - 0.105 * k, 0.346), (0.43, 0.095, 0.016), 0.004)
                g.box((0, 0.140 - 0.105 * k, 0.362), (0.16, 0.012, 0.020), 0.004, mat="alu_machined")
        # socket rail along the back edge
        with g.at(T(0, 0, -0.41), d=160):
            g.box((0.02, 0.045, 0), (1.5, 0.07, 0.045), 0.006, mat="alu_extrusion")
            for k in range(6):
                g.box((-0.55 + 0.17 * k, 0.045, 0.0235), (0.062, 0.05, 0.004), 0.002, mat="steel_paint_grey")
                for dx in (-0.012, 0.012):
                    g.cyl((-0.55 + 0.17 * k + dx, 0.045, 0.0245), (-0.55 + 0.17 * k + dx, 0.045, 0.0262), 0.0035, 8, mat="chip_black")
            g.box((0.62, 0.045, 0.0235), (0.035, 0.03, 0.006), 0.002, mat="chip_black")
            g.cyl((0.68, 0.045, 0.022), (0.68, 0.045, 0.026), 0.004, 10, 0.001, mat="led_green")
        # earth point on the front edge for the wrist strap
        g.cyl((-0.62, -0.022, 0.449), (-0.62, -0.022, 0.462), 0.011, 16, 0.002, mat="brass")
        g.cyl((-0.62, -0.022, 0.46), (-0.62, -0.022, 0.470), 0.006, 12, 0.002, mat="brass")
        # things on the lower shelf
        s = -0.634
        with g.at(T(-0.45, s, 0.02), d=80):
            crate(g, 0.52, 0.22, 0.36)
        with g.at(T(0.12, s, 0.05), R("y", 12), d=80):
            carton(g, 0.36, 0.24, 0.30)
        with g.at(T(-0.02, s, -0.2), d=60):
            coil(g, 0.11, 5, 0.008, "rubber_black")


def crate(g, w, h, d, mat="plastic_blue"):
    """Lidded storage box: ribs, latches, handle."""
    g.box((0, h * 0.44, 0), (w, h * 0.86, d), 0.012, mat=mat)
    g.box((0, h * 0.93, 0), (w + 0.02, h * 0.13, d + 0.02), 0.010, mat=mat)
    for x in np.linspace(-w * 0.4, w * 0.4, 5):
        g.box((x, h * 0.42, d / 2 + 0.004), (0.014, h * 0.6, 0.010), 0.003, mat=mat)
    for x in (-w * 0.28, w * 0.28):
        g.box((x, h * 0.86, d / 2 + 0.014), (0.05, 0.06, 0.010), 0.003, mat="steel_screw")
    g.tube(fillet([(-0.07, h, 0), (-0.07, h + 0.035, 0), (0.07, h + 0.035, 0), (0.07, h, 0)], 0.02), 0.007, 8, mat="rubber_black")


def carton(g, w, h, d):
    g.box((0, h / 2, 0), (w, h, d), 0.003, mat="cardboard")
    for sz in (-1, 1):                                     # flaps, not quite flat
        with g.at(T(0, h + 0.001, sz * d / 2), R("x", sz * 4)):
            g.box((0, 0.002, -sz * d / 4 + sz * 0.002), (w, 0.004, d / 2 - 0.004), 0.001, mat="cardboard")
    g.box((0, h * 0.5, d / 2 + 0.0006), (0.05, h * 0.99, 0.0012), mat="lacing_cord")


def coil(g, r, turns, wire, mat, jitter=0.35):
    a = np.linspace(0, turns * 2 * math.pi, turns * 22)
    k = a / a[-1]
    rr = r + wire * 1.4 * np.sin(a * 0.37 + 1) * jitter * 2
    y = wire + wire * 1.7 * np.abs(np.sin(k * math.pi * 1.4)) * turns / 3
    g.tube(np.stack([rr * np.cos(a), y, rr * np.sin(a)], 1), wire, 7, mat=mat)


def mat_(g):
    """Anti-static mat, one front corner curling up."""
    w, d = 1.36, 0.66
    nu, nv = 41, 21
    u, v = np.meshgrid(np.linspace(-w / 2, w / 2, nu), np.linspace(d / 2, -d / 2, nv), indexing="ij")
    s = np.clip(((-u - w / 2 + 0.17) + (v - d / 2 + 0.13)) / 0.17, 0, None)   # front-left corner
    y = 0.0030 + 0.035 * s**2 + 0.0004 * np.sin(u * 9) * np.sin(v * 13)
    top = np.stack([u + 0.02 * s**2, y, v - 0.02 * s**2], 2)
    with g.at(T(BX + 0.03, BY, 0.045), mat="esd_mat", d=340):
        g.sheet(top)
        rim = np.concatenate([top[:, 0], top[-1, 1:], top[::-1, -1][1:], top[0, ::-1][1:]])
        low = rim - (0, 0.0026, 0)
        g.sheet(np.stack([low, rim], 1))
        g.sheet(np.stack([top[:12, :10] - (0, 0.0026, 0)], 0)[0], flip=True)        # underside of the curl
        for x, z in ((w / 2 - 0.03, d / 2 - 0.03), (w / 2 - 0.03, -d / 2 + 0.03)):
            g.cyl((x, 0.0028, z), (x, 0.0062, z), 0.0075, 14, 0.001, mat="steel_screw")


def fixture(g):
    c = (BX, BY, 0)
    with g.at(T(*c), d=360):
        # base: cast plate on three levelling screws, on the mat
        with g.at(R("x", -90), T(0, 0, 0.010)):
            g.extrude(round_rect(0.30, 0.26, 0.03, 4), 0.012, 0, 0.0015, mat="anodised_black")
        for x, z in ((-0.125, 0.105), (0.125, 0.105), (-0.125, -0.105), (0.125, -0.105)):
            g.cyl((x, 0.0035, z), (x, 0.010, z), 0.013, 16, 0.0015, mat="steel_dark")
            g.cyl((x, 0.022, z), (x, 0.029, z), 0.010, 16, 0.0015, mat="brass")
            g.cyl((x, 0.029, z), (x, 0.034, z), 0.004, 8, mat="steel_screw")
        g.lathe([(0.112, 0.022), (0.112, 0.026), (0.108, 0.030), (0.100, 0.030)], 64, mat="alu_machined")     # scale ring
        for k in range(72):
            a = math.radians(5 * k)
            L = 0.0065 if k % 6 else 0.011
            n = V(math.cos(a), 0, math.sin(a))
            q = V(math.cos(a), 0, math.sin(a)) * 0.1121
            g.beam((q[0], 0.0222, q[2]), (q[0], 0.0222 + L * 0.34, q[2]), rect(0.0009 if k % 6 else 0.0014, 0.0008), up=n, mat="chip_black")
        # vernier pointer and lock lever
        g.box((0, 0.0255, 0.121), (0.014, 0.007, 0.014), 0.001, mat="brass")
        g.cyl((0.118, 0.022, 0.055), (0.118, 0.036, 0.055), 0.008, 14, 0.001, mat="steel_dark")
        g.tube(fillet([(0.118, 0.033, 0.055), (0.135, 0.035, 0.075), (0.158, 0.047, 0.098)], 0.02), 0.0035, 8, mat="steel_screw")
        g.cyl((0.155, 0.0455, 0.0955), (0.165, 0.051, 0.106), 0.007, 14, 0.003, mat="rubber_black")
    with g.node("turntable", (BX, TURN_Y, 0)), g.at(T(BX, TURN_Y, 0), d=360):
        g.lathe([(0.0, -0.015), (0.098, -0.015), (0.098, -0.012), (0.1035, -0.010), (0.105, -0.008), (0.105, -0.0015), (0.1035, 0.0), (0, 0.0)], 72, mat="alu_brushed")
        for r in (0.050, 0.075, 0.094):
            g.lathe([(r + 0.0005, 0.00015), (r - 0.0005, 0.00015)], 64, mat="chip_black")
        for k in range(8):
            a = math.radians(22.5 + 45 * k)
            g.cyl((0.0845 * math.cos(a), 0, 0.0845 * math.sin(a)), (0.0845 * math.cos(a), 0.0004, 0.0845 * math.sin(a)), 0.0034, 12, mat="chip_black")
        for sz in (-1, 1):                              # dovetail ways for the jaws
            g.box((0, 0.0035, sz * 0.066), (0.030, 0.007, 0.062), 0.001, mat="steel_dark")
        g.empty("sat_mount", (0, 1.2 - TURN_Y, 0), "turntable")
        for sz, name in ((-1, "fixture_clamp_l"), (1, "fixture_clamp_r")):
            jaw(g, sz, name, 0.050)                     # 3U
            jaw(g, sz, name + "_6u", 0.11315)           # 6U: the game shows one pair or the other


def jaw(g, sz, name, half):
    """One side of the cradle for a body `half` wide in x. It stays inside |x| < half (the wings fold over the x faces),
    holds only the +-z faces of the outer rails on their lowest 40 mm, and carries the feet from below."""
    rail, up = half - 0.0043, half - 0.0115
    S, bar = "steel_screw", 2 * half - 0.014
    with g.node(name, (0, 0, sz * 0.066)), g.at(I if sz > 0 else R("y", 180), mat="alu_machined"):
        g.box((0, 0.0135, 0.070), (bar, 0.013, 0.040), 0.0015)
        for sx in (-1, 1):
            x = sx * rail
            g.box((sx * up, 0.062, 0.0725), (0.011, 0.090, 0.012), 0.0012, mat=S)               # uprights
            g.box((x, 0.105, 0.0580), (0.0083, 0.038, 0.0110), 0.0008, mat=S)                   # fork prongs
            g.box((x, 0.105, 0.0512), (0.0083, 0.036, 0.0022), 0.0004, mat="plastic_white")
            g.box((sx * (half - 0.0075), 0.105, 0.0690), (0.0145, 0.038, 0.0130), 0.0010, mat=S)
            g.cyl((x, 0.018, 0.0482), (x, 0.0815, 0.0482), 0.0022, 10, mat=S)                   # clear of |z| < 0.045: the tape antennas open here
            g.cyl((x, 0.0805, 0.0482), (x, 0.0846, 0.0482), 0.0026, 12, 0.0005, mat="plastic_white")
            g.box((x, 0.0165, 0.0500), (0.0083, 0.007, 0.010), 0.0008)
            for y in (0.095, 0.115):
                g.bolt((sx * (half - 0.0075), y, 0.0755), (0, 0, 1), 0.0024, 0.002, 10)
        for y, h in ((0.093, 0.012), (0.034, 0.010)):                                           # cross-bars
            g.box((0, y, 0.0725), (2 * up - 0.007, h, 0.010), 0.0012, mat=S)
        if half > 0.08:                                                                         # middle posts and braces on the wide one
            for sx in (-1, 1):
                g.box((sx * 0.030, 0.0635, 0.0725), (0.008, 0.050, 0.008), 0.001, mat=S)
                g.beam((sx * 0.036, 0.088, 0.0725), (sx * (up - 0.004), 0.040, 0.0725), rect(0.006, 0.006), up=(0, 0, 1), mat=S)
        g.cyl((0, 0.0135, 0.089), (0, 0.0135, 0.101), 0.0035, 10, mat=S)                        # screw and knurled knob
        kn = ngon(0.0105, 24)
        kn[::2] *= 0.93
        with g.at(T(0, 0.0135, 0.1005)):
            g.extrude(kn, 0.012, 0, 0.001, mat="brass")


I = np.eye(4)


def lamp(g):
    """Balanced-arm lamp. Four nodes, each with its pivot at the joint before it."""
    b, p1, p2, p3, aim = (V(*LAMP[k]) for k in ("base", "p1", "p2", "p3", "aim"))
    d1, d2, beam = unit(p2 - p1), unit(p3 - p2), unit(aim - p3)
    side = unit(np.cross(d1, d2))
    E, S = "lamp_enamel", "steel_screw"
    with g.at(d=260), g.node("lamp_base", b):
        with g.at(T(*b)):
            g.lathe([(0, 0.0), (0.088, 0.0), (0.092, 0.004), (0.092, 0.014), (0.086, 0.021), (0.03, 0.028), (0.016, 0.034), (0.014, 0.060), (0, 0.060)], 40, mat=E)
            g.lathe([(0.0925, 0.0), (0.0925, 0.003), (0.090, 0.003)], 40, mat="rubber_black")
            g.cyl((0.045, 0.022, 0.045), (0.045, 0.031, 0.045), 0.009, 16, 0.002, mat="brass")
        for sd in (-1, 1):
            q = p1 + side * 0.016 * sd
            with g.at(frame(q - side * 0.0015, side, (0, 1, 0))):
                g.extrude(np.array([(-0.014, -0.045), (0.014, -0.045), (0.014, 0.004), (0.008, 0.013), (-0.008, 0.013), (-0.014, 0.004)]), 0.003, 0, 0.0005, mat=E)
        g.cyl(p1 - side * 0.024, p1 + side * 0.024, 0.0055, 12, 0.001, mat="brass")
        g.cyl(p1 + side * 0.022, p1 + side * 0.036, 0.011, 18, 0.002, mat="brass")
        cable = [b + (-0.085, 0.008, -0.01), b + (-0.12, 0.006, -0.02), b + (-0.12, 0.006, -0.11), (BX - 0.60, BY + 0.008, -0.375), (BX - 0.55, BY + 0.03, -0.385)]
        g.tube(spline(cable, 6), 0.0032, 7, mat="rubber_black")
        g.box((BX - 0.55, BY + 0.045, -0.375), (0.045, 0.038, 0.03), 0.006, mat="chip_black")

        def arm(p, q, up):
            """Twin rods, spring between them, fork ends."""
            u = unit(q - p)
            w = unit(np.cross(side, u))
            for sd in (-1, 1):
                g.cyl(p + w * 0.013 * sd + u * 0.012, q + w * 0.013 * sd - u * 0.012, 0.0042, 10, mat="steel_screw")
            for t in (0.0, 1.0):
                c = p + (q - p) * t
                g.beam(c + w * 0.024 - u * 0.0, c - w * 0.024, rect(0.012, 0.020), up=u, bevel=0.002, mat=E)
            a, z = p + u * 0.05 + side * 0.012, p + u * 0.21 + side * 0.012
            n = 22
            th = np.linspace(0, 2 * math.pi * n, n * 7 + 1)
            e1, e2 = side, w
            g.tube(a + np.outer(th / th[-1], z - a) + 0.0062 * (np.outer(np.cos(th), e1) + np.outer(np.sin(th), e2)), 0.0010, 4, mat=S, caps=False)
            g.cyl(p + u * 0.012 + side * 0.012, a, 0.0012, 5, mat=S)
            g.cyl(z, p + u * 0.33 + side * 0.012, 0.0012, 5, mat=S)
            g.beam(p + u * 0.33 - w * 0.018, p + u * 0.33 + w * 0.018, rect(0.030, 0.006), up=u, mat=E)

        with g.node("lamp_arm_1", p1):
            arm(p1, p2, 1)
            c = p2
            g.cyl(c - side * 0.018, c + side * 0.018, 0.017, 20, 0.002, mat=E)
            g.cyl(c + side * 0.018, c + side * 0.032, 0.010, 18, 0.002, mat="brass")
            w = unit(np.cross(side, d1))
            g.tube(spline([p1 + (0, -0.05, 0), p1 + d1 * 0.06 - w * 0.024, p1 + d1 * 0.28 - w * 0.022, p2 - d1 * 0.05 - w * 0.024, p2 - w * 0.05 + d1 * 0.03], 5), 0.0028, 6, mat="rubber_black")
            with g.node("lamp_arm_2", p2):
                arm(p2, p3, 1)
                g.cyl(p3 - side * 0.015, p3 + side * 0.015, 0.013, 18, 0.002, mat=E)
                g.cyl(p3 + side * 0.015, p3 + side * 0.028, 0.009, 18, 0.002, mat="brass")
                w2 = unit(np.cross(side, d2))
                g.tube(spline([p2 - w * 0.05 + d1 * 0.03, p2 + d2 * 0.06 + w2 * 0.026, p2 + d2 * 0.3 + w2 * 0.022, p3 - d2 * 0.05 + w2 * 0.03, p3 - beam * 0.055 + w2 * 0.01], 5), 0.0028, 6, mat="rubber_black")
                with g.node("lamp_head", p3):
                    top = p3 - beam * 0.055
                    with g.at(frame(top, beam) @ R("x", 90)):           # local y runs down the beam
                        g.lathe([(0, 0.0), (0.012, 0.0), (0.020, 0.004), (0.024, 0.012), (0.024, 0.075), (0.030, 0.082)], 28, mat=E)
                        for y in (0.028, 0.038, 0.048, 0.058):          # cooling slots
                            g.lathe([(0.0243, y), (0.0243, y + 0.004)], 28, mat="chip_black")
                        g.lathe([(0.030, 0.082), (0.036, 0.086), (0.050, 0.105), (0.068, 0.135), (0.082, 0.172), (0.0885, 0.200), (0.0905, 0.203), (0.0900, 0.206), (0.0870, 0.205)], 48, mat=E)
                        g.lathe([(0.0870, 0.205), (0.0800, 0.172), (0.0660, 0.136), (0.0480, 0.107), (0.034, 0.090), (0.0, 0.088)], 48, mat=E)
                        g.lathe([(0.0, 0.088), (0.0, 0.088)][:1] + [(0.017, 0.0881), (0.017, 0.110), (0.0, 0.110)], 20, mat="brass")
                        a = np.radians(np.linspace(90, -78, 10))
                        bulb = [(0.0275 * math.cos(t), 0.152 - 0.0275 * math.sin(t)) for t in a][::-1]
                        g.lathe([(0.013, 0.110), (0.015, 0.120)] + bulb[1:], 24, 60, mat="light_lamp")
                    g.empty("lamp_bulb", p3 + beam * 0.10, "lamp_head")
                    g.empty("lamp_aim", aim)
                    g.beam(p3 - d2 * 0.004, p3 + beam * 0.02, rect(0.016, 0.012), up=side, bevel=0.002, mat=E)


def foam(g, w, d, h, holes):
    """Foam block with rectangular cut-outs: holes = [(x, z, w, d, depth)] about the centre."""
    xs = sorted({-w / 2, w / 2, *(x + s * a / 2 for x, z, a, b, _ in holes for s in (-1, 1))})
    zs = sorted({-d / 2, d / 2, *(z + s * b / 2 for x, z, a, b, _ in holes for s in (-1, 1))})
    with g.at(mat="foam_black"):
        for x0, x1 in zip(xs, xs[1:]):
            for z0, z1 in zip(zs, zs[1:]):
                cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
                if not any(abs(cx - x) < a / 2 and abs(cz - z) < b / 2 for x, z, a, b, _ in holes):
                    g.quad((x0, h, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1))
        for x, z, a, b, depth in holes:
            y = h - depth
            x0, x1, z0, z1 = x - a / 2, x + a / 2, z - b / 2, z + b / 2
            g.quad((x0, y, z1), (a, 0, 0), (0, 0, -b))
            g.quad((x0, y, z0), (a, 0, 0), (0, depth, 0))
            g.quad((x1, y, z1), (-a, 0, 0), (0, depth, 0))
            g.quad((x0, y, z1), (0, 0, -b), (0, depth, 0))
            g.quad((x1, y, z0), (0, 0, b), (0, depth, 0))


def tray(g):
    """Parts tray. The camera part stands in its hole lens up: 82 mm square, mounting face 79 mm over the hole's floor."""
    w, d, h = 0.31, 0.25, 0.058
    with g.at(T(BX + 0.44, BY + 0.0032, 0.16), d=330):
        g.box((0, 0.0013, 0), (w, 0.0026, d), 0.001, mat="plastic_white")
        for sx in (-1, 1):
            g.box((sx * (w / 2 - 0.003), h / 2, 0), (0.006, h, d), 0.002, mat="plastic_white")
            g.box((0, h / 2, sx * (d / 2 - 0.003)), (w - 0.012, h, 0.006), 0.002, mat="plastic_white")
            g.box((sx * (w / 2 + 0.008), h - 0.004, 0), (0.022, 0.006, 0.11), 0.002, mat="plastic_white")
        # hole centre x, z, size x, z, depth from the foam's top at 0.0625
        top = 0.0625
        holes = [(-0.06, 0.0, 0.084, 0.084, top - 0.0028), (0.070, -0.055, 0.100, 0.084, 0.034), (0.070, 0.050, 0.100, 0.076, 0.034), (-0.06, 0.088, 0.110, 0.030, 0.020)]
        foam(g, w - 0.013, d - 0.013, top, holes)
        g.empty("tray_camera", (-0.06, 0.985 - BY - 0.0032, 0.0))
        for name, (x, z, _a, _b, dep) in zip(("tray_1", "tray_2", "tray_3"), holes[1:]):
            g.empty(name, (x, top - dep, z))
        for k in range(4):                               # spare standoffs in the small slot
            g.cyl((-0.095 + 0.024 * k, top - 0.0155, 0.079), (-0.094 + 0.024 * k, top - 0.0155, 0.098), 0.0045, 6, 0.0005, mat="brass")


def grip(r, n=48, flutes=6):
    a = np.arange(n) * 2 * math.pi / n
    k = r * (1 - 0.10 * np.clip(np.cos(a * flutes), 0, 1) ** 2)
    return np.stack([np.cos(a) * k, np.sin(a) * k], 1)


def tools(g):
    with g.at(T(BX, BY + 0.0034, 0), d=320):
        # torque driver, lying on the mat
        with g.at(T(-0.36, 0.0165, 0.285), R("y", 14), R("z", -1.2)):
            with g.at(frame((0, 0, 0), (1, 0, 0))):
                g.extrude(grip(0.0165), 0.095, 0, 0.003, smooth=True, mat="anodised_black")
            g.cyl((0.095, 0, 0), (0.118, 0, 0), 0.0150, 24, 0.0015, mat="alu_machined")
            for k in range(3):
                g.cyl((0.099 + 0.006 * k, 0, 0), (0.1005 + 0.006 * k, 0, 0), 0.0153, 24, mat="chip_black")
            g.cyl((0.118, 0, 0), (0.134, 0, 0), 0.0095, 18, 0.001, mat="steel_dark")
            g.cyl((0.134, 0, 0), (0.205, 0, 0), 0.0031, 6, 0.0006, mat="steel_screw")
            g.cyl((-0.004, 0, 0), (0.0, 0, 0), 0.0125, 20, 0.001, mat="brass")
        # hex keys in their holder
        with g.at(T(-0.10, 0, 0.30), R("y", -8)):
            g.box((0, 0.013, 0), (0.115, 0.026, 0.030), 0.004, mat="wood_dark")
            for k in range(7):
                x, r, L = -0.046 + 0.0152 * k, 0.0010 + 0.00033 * k, 0.060 + 0.009 * k
                g.cyl((x, 0.026, 0), (x, 0.0265, 0), r * 1.9, 10, mat="chip_black")
                g.tube(fillet([(x, 0.012, 0), (x, L, 0), (x + 0.004, L, -0.016 - 0.0012 * k)], 0.004 + r, 4), r, 6, mat="steel_dark")
        # tweezers
        for sd in (-1, 1):
            n = 12
            t = np.linspace(0, 1, n)
            x = -0.075 + 0.125 * t
            z = 0.215 + sd * (0.0005 + 0.0055 * np.sin(np.clip(t * 1.05, 0, 1) * math.pi) ** 0.8)
            wd = np.interp(t, [0, 0.55, 0.85, 1], [0.0045, 0.0045, 0.002, 0.0004])
            y = 0.0055
            p = np.stack([np.stack([x, y - wd, z], 1), np.stack([x, y + wd, z], 1)], 1)
            g.sheet(p + (0, 0, sd * 0.0005), flip=sd > 0, mat="steel_screw")
            g.sheet(p - (0, 0, sd * 0.0005), flip=sd < 0, mat="steel_screw")
        # dish of spare screws
        with g.at(T(0.235, 0, 0.335)):
            g.lathe([(0, 0), (0.030, 0), (0.036, 0.004), (0.040, 0.014), (0.0385, 0.0145), (0.0345, 0.0055), (0.029, 0.002), (0, 0.002)], 36, mat="alu_brushed")
            r = np.random.default_rng(4)
            for k in range(26):
                a, q = r.random() * 6.28, 0.026 * math.sqrt(r.random())
                p = V(q * math.cos(a), 0.0038 + 0.0032 * r.random() + (0.003 if q < 0.012 else 0), q * math.sin(a))
                d = unit((r.normal(), r.normal() * 0.35, r.normal()))
                g.cyl(p, p + d * 0.0075, 0.0011, 5, mat="steel_screw")
                g.bolt(p, -d, 0.0022, 0.002, 8)
        # kapton tape, on its side
        with g.at(T(0.375, 0, -0.17)):
            g.lathe([(0.030, 0.0), (0.043, 0.0), (0.0435, 0.0005), (0.0435, 0.0185), (0.043, 0.019), (0.030, 0.019)], 40, mat="kapton_gold")
            g.lathe([(0.030, 0.019), (0.027, 0.019), (0.027, 0.0), (0.030, 0.0)], 32, mat="cardboard")
            t = np.linspace(0, 1, 8)
            c = np.stack([0.0436 + 0 * t, 0 * t, 0.045 * t], 1) + np.stack([0.010 * t**2, 0 * t, 0 * t], 1)
            g.sheet(np.stack([c + (0, 0.001, 0), c + (0, 0.0185, 0)], 1), flip=True, mat="kapton_gold")
            g.sheet(np.stack([c + (0.0002, 0.001, 0), c + (0.0002, 0.0185, 0)], 1), mat="kapton_gold")
        # connector savers in a row, two of them out of line
        for k in range(5):
            x, z = -0.42 + 0.036 * k, 0.175 + (0.012 if k == 3 else 0)
            with g.at(T(x, 0, z), R("y", 7 * k)):
                g.box((0, 0.0045, 0), (0.026, 0.009, 0.012), 0.001, mat="plastic_white" if k % 2 else "chip_black")
                g.box((0, 0.011, 0), (0.020, 0.005, 0.0070), 0.0008, mat="gold_contact")
                for sx in (-1, 1):
                    g.cyl((sx * 0.0112, 0.009, 0), (sx * 0.0112, 0.0125, 0), 0.0018, 8, mat="steel_screw")
        # wrist strap: band and coiled lead to the earth point
        with g.at(T(-0.55, 0, 0.33)):
            a = np.linspace(0, 2 * math.pi, 33)
            ring = np.stack([0.034 * np.cos(a) * (1 + 0.1 * np.sin(a)), 0 * a, 0.027 * np.sin(a)], 1)
            g.sheet(np.stack([ring, ring + (0, 0.018, 0)], 1), flip=False, mat="esd_mat")
            g.sheet(np.stack([ring * 0.95, ring * 0.95 + (0, 0.018, 0)], 1), flip=True, mat="esd_mat")
            g.box((0.036, 0.009, 0.004), (0.006, 0.014, 0.018), 0.002, mat="steel_screw")
        path = spline([(-0.514, 0.010, 0.335), (-0.47, 0.007, 0.36), (-0.50, 0.007, 0.405), (-0.58, 0.007, 0.43), (-0.615, 0.004, 0.462), (-0.62, -0.024, 0.476)], 30)
        n = len(path)
        th = np.arange(n) * 2 * math.pi / 5
        tg = np.gradient(path, axis=0)
        tg /= np.linalg.norm(tg, axis=1, keepdims=True)
        e1 = np.cross(tg, (0.1, 1, 0.05))
        e1 /= np.linalg.norm(e1, axis=1, keepdims=True)
        amp = 0.0042 * np.clip(np.minimum(np.arange(n) / 12, (n - 1 - np.arange(n)) / 12), 0, 1)
        g.tube(path + amp[:, None] * (np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * np.cross(tg, e1)), 0.0013, 5, mat="rubber_black")
        # switch box for the first power-on
    with g.at(T(BX + 0.10, BY, 0.365), R("y", 6), d=340):
        g.box((0, 0.020, 0), (0.088, 0.034, 0.062), 0.004, mat="steel_paint_grey")
        g.box((0, 0.0375, 0), (0.078, 0.002, 0.052), 0.001, mat="anodised_black")
        for sx in (-1, 1):
            for sz in (-1, 1):
                g.bolt((sx * 0.034, 0.0385, sz * 0.021), (0, 1, 0), 0.0024, 0.0015, 10)
                g.cyl((sx * 0.034, 0.0, sz * 0.022), (sx * 0.034, 0.004, sz * 0.022), 0.006, 12, mat="rubber_black")
        g.lathe([(0.0195, 0.0385), (0.0195, 0.0445), (0.0180, 0.0460), (0.0160, 0.0460), (0.0160, 0.0390)], 36, mat="brass")
        with g.node("button_power", (0, 0.050, 0)):
            g.lathe([(0.0152, 0.0390), (0.0152, 0.0485), (0.0142, 0.0500), (0.008, 0.0494), (0, 0.0492)], 32, mat="plastic_white")
        g.cyl((0.031, 0.0385, 0), (0.031, 0.0402, 0), 0.0030, 12, 0.0006, mat="steel_screw")
        g.cyl((0.031, 0.0395, 0), (0.031, 0.0410, 0), 0.0020, 10, 0.0006, mat="led_amber")
        g.cyl((-0.02, 0.018, -0.031), (-0.02, 0.018, -0.040), 0.0055, 12, 0.001, mat="rubber_black")
    # its lead runs behind the fixture to the socket rail
    lead = [(BX + 0.079, BY + 0.018, 0.327), (BX + 0.075, BY + 0.007, 0.30), (BX + 0.16, BY + 0.0065, 0.235), (BX + 0.205, BY + 0.0065, 0.10), (BX + 0.20, BY + 0.0065, -0.12), (BX + 0.12, BY + 0.0065, -0.27), (BX + 0.13, BY + 0.008, -0.345), (BX + 0.13, BY + 0.045, -0.375)]
    g.d = 200
    g.tube(spline(lead, 8), 0.0026, 7, mat="rubber_black")
    g.box((BX + 0.13, BY + 0.045, -0.372), (0.04, 0.036, 0.028), 0.006, mat="chip_black")


def meter(g):
    """Small multimeter, blank display, no words. Leads coiled beside it."""
    with g.at(T(BX - 0.785, BY, 0.10), R("y", 14), d=320):
        with g.at(R("x", -90)):
            g.extrude(round_rect(0.082, 0.155, 0.012, 3), 0.032, 0, 0.004, mat="rubber_black")
            g.extrude(round_rect(0.068, 0.140, 0.006, 2), 0.0335, 0, 0.0005, mat="plastic_white")
        g.box((0, 0.0338, -0.044), (0.056, 0.0016, 0.036), 0.0005, mat="screen")
        g.cyl((0, 0.0335, 0.016), (0, 0.040, 0.016), 0.019, 32, 0.0015, mat="chip_black")
        g.box((0, 0.0415, 0.016), (0.006, 0.006, 0.036), 0.0015, mat="chip_black")
        for k in range(12):
            a = math.radians(-150 + 300 / 11 * k)
            g.cyl((0.024 * math.sin(a), 0.0335, 0.016 - 0.024 * math.cos(a)), (0.024 * math.sin(a), 0.0338, 0.016 - 0.024 * math.cos(a)), 0.0011, 8, mat="chip_black")
        for x, m in ((-0.016, "chip_black"), (0.016, "brass")):
            g.cyl((x, 0.0335, 0.056), (x, 0.0385, 0.056), 0.0050, 14, 0.0008, mat=m)
        for x, dz in ((-0.016, 0), (0.016, 0.02)):
            g.tube(spline([(x, 0.036, 0.056), (x, 0.046, 0.066), (x * 1.3, 0.012, 0.10 + dz), (0.05 + dz, 0.0, 0.13), (0.10, 0.0, 0.10 + dz), (0.11 + dz, 0.0, 0.03), (0.085, 0.001, -0.02 - dz)], 7), 0.0019, 6, mat="rubber_black")


def microscope(g):
    """Stereo microscope on a stand, back right."""
    with g.at(T(BX + 0.80, BY, -0.20), R("y", -28), d=230):
        with g.at(R("x", -90)):
            g.extrude(round_rect(0.20, 0.25, 0.02, 4), 0.018, 0, 0.003, mat="lamp_enamel")
        g.cyl((0, 0.018, 0.035), (0, 0.0195, 0.035), 0.045, 36, 0.0005, mat="glass_lens")
        for x in (-0.055, 0.055):
            g.beam((x, 0.021, 0.085), (x * 0.55, 0.023, 0.04), rect(0.010, 0.002), bevel=0.0005, mat="steel_screw")
            g.cyl((x, 0.018, 0.085), (x, 0.026, 0.085), 0.006, 12, 0.001, mat="steel_screw")
        g.cyl((0, 0.018, -0.085), (0, 0.33, -0.085), 0.0125, 24, 0.002, mat="steel_screw")
        g.cyl((0, 0.018, -0.085), (0, 0.032, -0.085), 0.024, 24, 0.003, mat="lamp_enamel")
        g.box((0, 0.20, -0.072), (0.058, 0.085, 0.060), 0.007, mat="lamp_enamel")
        for sx in (-1, 1):
            g.cyl((sx * 0.029, 0.20, -0.07), (sx * 0.056, 0.20, -0.07), 0.0205, 28, 0.003, mat="rubber_black")
            g.cyl((sx * 0.056, 0.20, -0.07), (sx * 0.061, 0.20, -0.07), 0.0100, 20, 0.0015, mat="alu_machined")
        g.cyl((0, 0.245, -0.107), (0, 0.245, -0.125), 0.009, 16, 0.002, mat="rubber_black")
        g.box((0, 0.225, -0.018), (0.040, 0.030, 0.070), 0.005, mat="lamp_enamel")
        with g.at(T(0, 0.225, 0.035)):
            g.lathe([(0, -0.075), (0.021, -0.075), (0.026, -0.070), (0.026, -0.045), (0.034, -0.036), (0.040, -0.030), (0.040, 0.030), (0.036, 0.036), (0, 0.036)], 36, mat="lamp_enamel")
            g.lathe([(0.0405, -0.020), (0.0415, -0.018), (0.0415, 0.004), (0.0405, 0.006)], 36, mat="rubber_black")
            g.lathe([(0.020, -0.0752), (0.0, -0.0752)][::-1], 28, mat="glass_lens")
            g.lathe([(0.026, -0.082), (0.037, -0.082), (0.038, -0.080), (0.038, -0.066), (0.026, -0.064)], 32, mat="chip_black")
            g.box((0, 0.055, 0.012), (0.090, 0.040, 0.075), 0.010, mat="lamp_enamel")
            for sx in (-1, 1):
                a, u = V(sx * 0.031, 0.062, 0.034), unit((sx * -0.10, 0.62, 0.78))
                g.cyl(a, a + u * 0.060, 0.0155, 24, 0.001, mat="lamp_enamel")
                g.cyl(a + u * 0.058, a + u * 0.088, 0.0175, 24, 0.002, mat="chip_black")
                g.cyl(a + u * 0.086, a + u * 0.100, 0.0190, 24, 0.004, mat="rubber_black")
                g.cyl(a + u * 0.0995, a + u * 0.1004, 0.0105, 20, mat="glass_lens")


def harness(g):
    """Cable tree on its peg board, leaning at the back."""
    with g.at(T(BX - 0.40, BY + 0.112, -0.318), R("x", 64), d=260):   # local x right, z down the board, y out of it
        g.box((0, 0.006, 0), (0.42, 0.012, 0.24), 0.002, mat="steel_paint_navy")
        for x in np.linspace(-0.18, 0.18, 10):
            for z in np.linspace(-0.09, 0.09, 5):
                g.cyl((x, 0.0119, z), (x, 0.0124, z), 0.0018, 6, mat="chip_black")
        trunk = [(-0.17, 0.021, 0.0), (-0.08, 0.021, -0.008), (0.02, 0.021, 0.004), (0.12, 0.021, 0.0)]
        ends = [((-0.08, -0.008), (-0.05, -0.085)), ((-0.08, -0.008), (-0.10, 0.088)), ((0.02, 0.004), (0.045, -0.09)), ((0.02, 0.004), (0.03, 0.092)), ((0.12, 0.0), (0.175, -0.06)), ((0.12, 0.0), (0.175, 0.055)), ((-0.17, 0.0), (-0.185, 0.07))]
        r = np.random.default_rng(3)
        for k in range(7):
            a = 2 * math.pi * k / 7
            o = V(0, math.cos(a), math.sin(a)) * 0.0036
            g.tube(spline(V(*trunk) + o + r.normal(0, 0.0004, (4, 3)), 7), 0.0014, 5, mat="wire_white" if k % 3 else "kapton_gold")
        for (x, z), (ex, ez) in ends:
            for j in range(3):
                o = 0.0022 * (j - 1)
                m = [(x - 0.02, 0.021, z), (x + (ex - x) * 0.25, 0.020, z + (ez - z) * 0.25 + o), (ex + o, 0.018, ez - math.copysign(0.02, ez - z)), (ex + o, 0.018, ez)]
                g.tube(spline(m, 6), 0.0013, 5, mat="wire_white" if j else "rubber_black")
            s = math.copysign(1, ez - z)
            g.box((ex, 0.018, ez + s * 0.006), (0.018, 0.007, 0.014), 0.001, mat="plastic_white" if ex > 0 else "chip_black")
            g.cyl((ex - 0.012, 0.012, ez - s * 0.012), (ex - 0.012, 0.030, ez - s * 0.012), 0.0018, 8, 0.0005, mat="steel_screw")
        for x, z in ((-0.14, -0.002), (-0.05, -0.004), (-0.01, 0.001), (0.05, 0.003), (0.09, 0.002)):
            for dx in (-0.0016, 0.0016):
                a = np.linspace(0, 2 * math.pi, 9)[:-1]
                g.tube(np.stack([0 * a + x + dx, 0.021 + 0.0056 * np.cos(a), z + 0.0056 * np.sin(a)], 1), 0.0006, 4, mat="lacing_cord", closed=True)
        for sx in (-1, 1):                                       # the stand it leans on
            g.beam((sx * 0.15, 0.0, -0.06), (sx * 0.15, -0.052, 0.094), rect(0.012, 0.004), mat="steel_dark")


# ---- the clean tent --------------------------------------------------------------------------------
def tent(g):
    x0, x1, z0, z1, H = TENT
    h = P / 2
    prof, thin = tslot(P), tslot(0.03, 0.27, 0.2, 0.1)
    X, Z = (x0 + h, x1 - h), (z0 + h, z1 - h)
    yt, cx, cz = H - h, (x0 + x1) / 2, 0.0
    with g.at(mat="alu_extrusion", d=36):
        for x in X:
            for z in Z:
                g.beam((x, 0.016, z), (x, H - P, z), prof, up=(0, 0, 1))
                g.box((x, 0.008, z), (0.15, 0.016, 0.15), 0.003, mat="steel_paint_grey")
                for dx in (-0.055, 0.055):
                    for dz in (-0.055, 0.055):
                        g.bolt((x + dx, 0.016, z + dz), (0, 1, 0), 0.007, 0.006, washer=True)
                g.box((x, H - 0.0, z), (P + 0.004, 0.004, P + 0.004), 0.001, mat="chip_black")
        for z in Z:
            g.beam((x0 + P, yt, z), (x1 - P, yt, z), prof)
        for x in X:
            g.beam((x, yt, z0), (x, yt, z1), prof)
        for x in (cx - 0.85, cx + 0.85):
            g.beam((x, yt, z0 + P), (x, yt, z1 - P), tslot(0.045, 0.2, 0.18))
        for x, sx in zip(X, (1, -1)):                                 # knee braces and corner brackets
            for z, sz in zip(Z, (1, -1)):
                g.beam((x + sx * 0.02, yt - 0.40, z), (x + sx * 0.40, yt - 0.02, z), thin, up=(0, 0, 1))
                g.beam((x, yt - 0.40, z + sz * 0.02), (x, yt - 0.02, z + sz * 0.40), thin, up=(1, 0, 0))
                for u, w in (((sx, 0, 0), (0, 0, sz)), ((0, 0, sz), (sx, 0, 0))):
                    u, w = V(*u), V(*w)
                    c = V(x, H - P, z) + u * h
                    tri = np.array([(0, 0), (0.05, 0), (0, -0.05)])
                    for off in (-0.021, 0.017):
                        m = np.eye(4)
                        m[:3, 0], m[:3, 1], m[:3, 2] = u, (0, 1, 0), np.cross(u, (0, 1, 0))
                        m[:3, 3] = c + m[:3, 2] * off
                        with g.at(m):
                            g.extrude(tri[::-1], 0.004, mat="alu_machined")
                    g.bolt(c + V(0, -0.028, 0) + u * 0.0, u, 0.0065, 0.005)
                    g.bolt(c + u * 0.028, (0, -1, 0), 0.0065, 0.005)
        # ceiling: white panels on the frame, light panels hung through it
        for a, b in ((x0 + P, cx - 0.873), (cx - 0.827, cx + 0.827), (cx + 0.873, x1 - P)):
            g.box(((a + b) / 2, yt + 0.0, 0), (b - a - 0.004, 0.008, z1 - z0 - 2 * P - 0.004), mat="lamp_enamel")
        for i, (x, y, z) in enumerate(PANELS):
            w, d = PANEL
            for s in (-1, 1):
                g.box((x, y + 0.02, z + s * (d / 2 + 0.012)), (w + 0.048, 0.05, 0.024), 0.004)
                g.box((x + s * (w / 2 + 0.012), y + 0.02, z), (0.024, 0.05, d), 0.004)
            g.quad((x - w / 2, y, z - d / 2), (w, 0, 0), (0, 0, d), mat="light_panel")
            g.box((x, y + 0.055, z), (w + 0.03, 0.03, d + 0.03), 0.004, mat="steel_paint_grey")
            g.empty(f"panel_{i + 1}", (x, y, z))
            for s in (-0.5, 0.5):
                g.cyl((x + s, y + 0.07, z), (x + s, yt, z), 0.005, 8, mat="steel_screw")
        # filter unit on the roof
        with g.at(T(cx + 0.05, H, -0.35), d=60):
            g.box((0, 0.03, 0), (1.30, 0.05, 0.72), 0.006)
            g.box((0, 0.215, 0), (1.22, 0.32, 0.64), 0.010, mat="plastic_white")
            for k in range(9):
                g.box((-0.38, 0.12 + 0.024 * k, 0.323), (0.30, 0.010, 0.010), 0.002, mat="chip_black")
            g.box((0.36, 0.22, 0.325), (0.22, 0.16, 0.014), 0.004, mat="steel_paint_grey")
            g.cyl((0.29, 0.25, 0.332), (0.29, 0.25, 0.338), 0.007, 12, 0.001, mat="led_green")
            g.cyl((0.42, 0.21, 0.332), (0.42, 0.21, 0.350), 0.016, 18, 0.003, mat="chip_black")
            for sx in (-1, 1):
                g.tube(fillet([(sx * 0.609, 0.24, -0.09), (sx * 0.650, 0.24, -0.09), (sx * 0.650, 0.24, 0.09), (sx * 0.609, 0.24, 0.09)], 0.02), 0.007, 8, mat="steel_dark")
            g.cyl((-0.10, 0.375, -0.02), (-0.10, 0.42, -0.02), 0.16, 28, 0.01, mat="steel_paint_grey")
        cab = [(cx + 0.66, H + 0.12, -0.45), (cx + 1.2, H + 0.02, -0.6), (x1 - 0.2, H + 0.012, -1.6), (x1 - 0.02, H + 0.012, z0 + 0.05)]
        g.tube(np.vstack([spline(cab, 7), [(x1 + 0.012, H - 0.02, z0 + 0.03), (x1 + 0.012, 0.03, z0 + 0.03)]]), 0.007, 7, mat="rubber_black")
        for y in (0.5, 1.2, 1.9, 2.5):
            g.box((x1 + 0.008, y, z0 + 0.03), (0.022, 0.006, 0.03), 0.001, mat="chip_black")
        # mains lead from the bench out under the curtain to a floor box, taped down where people walk
        lead = [(BX - 0.70, BY - 0.02, -0.455), (BX - 0.70, 0.30, -0.47), (BX - 0.69, 0.012, -0.56), (BX - 0.66, 0.008, -1.1), (BX - 0.72, 0.008, -1.7), (BX - 0.69, 0.008, -2.2), (BX - 0.70, 0.02, -2.36)]
        g.tube(spline(lead, 8), 0.0065, 7, mat="rubber_black")
        g.box((BX - 0.70, 0.022, -2.40), (0.16, 0.044, 0.10), 0.008, mat="steel_paint_grey")
        g.box((BX - 0.70, 0.0445, -2.40), (0.11, 0.003, 0.06), 0.001, mat="chip_black")
        for z, w, a in ((-0.98, 0.24, 6), (-1.42, 0.21, -9), (-1.80, 0.26, 3)):
            t = np.linspace(-w / 2, w / 2, 13)
            hump = 0.0008 + 0.0146 * np.exp(-((t / 0.013) ** 2))
            with g.at(T(BX - 0.685, 0, z), R("y", a)):
                g.sheet(np.stack([np.stack([t, hump, 0 * t + 0.024], 1), np.stack([t, hump, 0 * t - 0.024], 1)], 1), mat="lacing_cord")
        # tacky mat at the way in, a corner lifting
        nu, nv = 21, 13
        u, v = np.meshgrid(np.linspace(-0.6, 0.6, nu), np.linspace(0.25, -0.25, nv), indexing="ij")
        s = np.clip((u - 0.6 + 0.12 + v - 0.25 + 0.10) / 0.12, 0, None)
        with g.at(T(-2.5, 0, 1.55), d=90):
            g.sheet(np.stack([u, 0.003 + 0.02 * s**2, v], 2), mat="plastic_blue")
        # curtain rails
        for a, b in (((x0 + P, z0 + 0.075), (x1 - P, z0 + 0.075)), ((x0 + P, z1 - 0.075), (x1 - P, z1 - 0.075)), ((x0 + 0.075, z0 + P), (x0 + 0.075, z1 - P)), ((x1 - 0.075, z0 + P), (x1 - 0.075, z1 - P))):
            g.beam((a[0], H - P - 0.012, a[1]), (b[0], H - P - 0.012, b[1]), rect(0.018, 0.020))
    c = 0.075
    # (name, start, end hung, end bunched): drawn back wherever the camera comes in
    curtain(g, "n", (x0 + 0.08, z0 + c), (x1 - 0.08, z0 + c), None, 1)
    curtain(g, "w", (x0 + c, z0 + 0.08), (x0 + c, 0.90), (x0 + c, 1.16), 2)
    curtain(g, "e", (x1 - c, z0 + 0.08), (x1 - c, 0.10), (x1 - c, 0.36), 3)
    curtain(g, "s", None, (x1 - 0.42, z1 - c), (x1 - 0.10, z1 - c), 4)


def curtain(g, name, a, b, c, seed):
    """Clear vinyl hung in folds from a to b, gathered and tied from b to c."""
    top, tie = TENT[4] - P - 0.024, 1.12
    segs = []
    if a:
        L = math.dist(a, b)
        n = round(L / 0.205)
        segs.append((V(*a), V(*b), n, 0.030))
    if c:
        segs.append((V(*b), V(*c), 6, 0.075))
    rng = np.random.default_rng(seed)
    ph = rng.random(6) * 6.28
    K = 8
    base, amp, phase, gath = [], [], [], []
    k0 = 0
    for p, q, n, A in segs:
        m = n * K + 1
        t = np.linspace(0, 1, m)
        warp = t + (0.35 / n) * np.sin(t * 2 * math.pi * 3 + ph[0]) * np.sin(t * math.pi) if A < 0.05 else t
        i0 = 1 if base else 0
        base += list((p + np.outer(warp, q - p))[i0:])
        amp += [A] * (m - i0)
        gath += [A > 0.05] * (m - i0)
        phase += list((k0 + np.arange(m) * 2 * math.pi / K)[i0:])
        k0 = phase[-1]
    base, amp, phase, gath = np.array(base), np.array(amp), np.array(phase), np.array(gath)
    amp = np.convolve(np.pad(amp, 4, "edge"), np.ones(9) / 9, "valid")
    d = unit(segs[0][1] - segs[0][0])
    nrm = V(-d[1], d[0])
    s = base @ d
    ys = np.array([0.0, 0.045, 0.25, 0.6, 0.95, 1.3, 1.7, 2.1, 2.45, 1.0 * top - 0.05, top])
    G = np.zeros((len(base), len(ys), 3))
    mid = base[gath].mean(0) if gath.any() else base[0]
    for j, y in enumerate(ys):
        f = np.interp(y, [0, 1.2, 2.3, top], [1.0, 0.92, 0.62, 0.42])
        drift = 0.55 * np.sin(1.9 * y + ph[1] + s * 1.3) * (1 - y / top)
        wob = 1 + 0.35 * np.sin(phase * 0.37 + ph[2]) + 0.12 * np.sin(phase * 0.81 + y)
        off = amp * f * wob * np.sin(phase + drift)
        along = 0.30 * amp * f * np.sin(2 * (phase + drift))
        billow = np.where(gath, 0, 0.016 * np.sin(s * 1.7 + ph[3]) * math.sin(math.pi * y / top))
        pt = base.copy()
        if gath.any():
            q = 0.62 * math.exp(-(((y - tie) / 0.45) ** 2))
            w = np.convolve(np.pad(gath.astype(float), 6, "edge"), np.ones(13) / 13, "valid")[:, None]
            pt = pt + (mid - pt) * q * w
            off = off * (1 - q * w[:, 0])
        xz = pt + np.outer(off + billow, nrm) + np.outer(along, d)
        yy = y if j > 1 else y + 0.018 + 0.010 * np.sin(s * 2.1 + ph[4]) + 0.004 * np.sin(phase)
        G[:, j] = np.stack([xz[:, 0], np.broadcast_to(yy, len(s)), xz[:, 1]], 1)
    c0 = base.mean(0)
    with g.node(f"tent_curtain_{name}", (c0[0], 0, c0[1])), g.at(mat="vinyl_clear", d=44):
        g.sheet(G)
        nn = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1))
        nn /= np.linalg.norm(nn, axis=2, keepdims=True)
        for a_, b_ in ((0, 2), (9, 11)):                        # welded hems, double thickness
            g.sheet(G[:, a_:b_] + nn[:, a_:b_] * 0.0015)
    with g.at(d=60):
        for i in range(0, len(base), K):
            x, y, z = G[i, -1]
            g.box((x, y + 0.004, z), (0.012, 0.022, 0.012), 0.002, mat="plastic_white")
        if gath.any():
            a = np.linspace(0, 2 * math.pi, 21)[:-1]
            j = int(np.argmin(abs(ys - tie)))
            ext = np.abs((G[gath, j][:, [0, 2]] - mid) @ d).max() + 0.004
            wid = np.abs((G[gath, j][:, [0, 2]] - mid) @ nrm).max() + 0.004
            xz = mid + np.outer(np.cos(a) * ext, d) + np.outer(np.sin(a) * wid, nrm)
            for dy in (-0.006, 0.006):
                g.tube(np.stack([xz[:, 0], 0 * a + ys[j] + dy, xz[:, 1]], 1), 0.0045, 5, mat="lacing_cord", closed=True)


def build_bench():
    g = Geo("bench", "bench")
    for f in (bench, mat_, fixture, lamp, tray, tools, meter, microscope, harness, tent):
        f(g)
    return g
