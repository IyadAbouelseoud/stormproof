"""The control room put together, in site metres: x east, y up, z south. Positions the game relies on are the ones of
ROOM in web/src/game/places/ControlRoom.tsx; the named empties here carry them into the model."""
from __future__ import annotations

import math

import numpy as np

import _parts as P
from _kit import Geo, R, T, V, catenary, fillet, frame, rect, round_rect, spline, unit
from _parts import BLACK, BRASS, CREAM, GREY, NAVY, PUTTY, RUB, SCREW, SIDE, WOOD, W

X0, X1, Y0, Y1, Z0, Z1 = 2.0, 11.0, 2.75, 5.65, -15.0, -8.12
TABLE = (6.5, 3.55, -11.5)
GLOBE = (6.5, 3.98, -11.5)
SUN = ((2.1, 4.35, -11.5), 1.5)
CORK = ((6.4, 4.3, -14.9), (4.6, 1.5))
EAST = (-14.2, -9.0, 3.55, 5.10)          # window over the pad: z0, z1, y0, y1
SOUTH = (3.4, 9.6, 3.60, 5.15)            # window into the hall: x0, x1, y0, y1
DOOR = (9.62, 10.54, 2.10)                # x0, x1, height
PICTURE_LAMPS = [(CORK[0][0] + s * 1.15, 5.33, CORK[0][2] + 0.30) for s in (-1, 1)]
CARDS = [(CORK[0][0] + (i % 6 - 2.5) * 0.72, CORK[0][1] + 0.30 - (i // 6) * 0.52, CORK[0][2] + 0.01) for i in range(12)]
LAMPS: list = []                          # (bulb, beam) of every desk lamp, filled while building

# as you face each wall: s to the right, y up from the floor, n into the room
WALL = {"n": T(0, Y0, Z0), "s": T(0, Y0, Z1) @ R("y", 180), "w": T(X0, Y0, 0) @ R("y", 90), "e": T(X1, Y0, 0) @ R("y", -90)}
H = Y1 - Y0


def panel(g, s0, s1, y0, y1, holes, mat, d):
    """A wall in one light-map chart, with openings."""
    ss = sorted({s0, s1, *(h[k] for h in holes for k in (0, 1))})
    ys = sorted({y0, y1, *(h[k] for h in holes for k in (2, 3))})
    P_, F, U = [], [], []
    for a, b in zip(ss, ss[1:]):
        for c, d_ in zip(ys, ys[1:]):
            if any(h[0] <= a and b <= h[1] and h[2] <= c and d_ <= h[3] for h in holes):
                continue
            k = len(P_)
            P_ += [(a, c, 0), (b, c, 0), (b, d_, 0), (a, d_, 0)]
            F += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    U = np.array(P_)[:, :2] - (s0, y0)
    with g.at(d=d):
        g.add(P_, [(0, 0, 1)] * len(P_), F, U + g.off(), U, g.chart(s1 - s0, y1 - y0), mat)


def tiles(g, x0, x1, z0, z1, y, size, mat, d, up, skip=()):
    """Square tiles in one chart; each takes its own piece of the texture and its own quarter turn."""
    r = np.random.default_rng(11)
    P_, N, F, U0, U1 = [], [], [], [], []
    nx, nz = math.ceil((x1 - x0) / size), math.ceil((z1 - z0) / size)
    for i in range(nx):
        for j in range(nz):
            if (i, j) in skip:
                continue
            a, b, c, e = x0 + i * size, min(x0 + (i + 1) * size, x1), z0 + j * size, min(z0 + (j + 1) * size, z1)
            k = len(P_)
            q = [(a, y, e), (b, y, e), (b, y, c), (a, y, c)]
            P_ += q
            N += [(0, 1 if up else -1, 0)] * 4
            F += [(k, k + 1, k + 2), (k, k + 2, k + 3)] if up else [(k, k + 2, k + 1), (k, k + 3, k + 2)]
            o = r.random(2) * 4
            t = ((i + j) % 2 if up else int(r.integers(4))) * math.pi / 2
            ct, st = round(math.cos(t)), round(math.sin(t))
            for px, _y, pz in q:
                u, v = px - a, e - pz
                U0.append((o[0] + u * ct - v * st, o[1] + u * st + v * ct))
                U1.append((px - x0, z1 - pz))
    with g.at(d=d):
        g.add(P_, N, F, U0, U1, g.chart(x1 - x0, z1 - z0), mat)


def shell(g):
    tiles(g, X0, X1, Z0, Z1, Y0, 0.5, "carpet_tile", 62, True)
    lift = (9, 6)
    tiles(g, X0, X1, Z0, Z1, Y1, 0.6, "ceiling_tile", 40, False, {lift, *LUMI, *VENTS})
    dx0, dx1, dh = DOOR
    with g.at(WALL["n"]):
        panel(g, X0, X1, 0, H, [(dx0, dx1, 0, dh)], "wall_plaster", 58)
    with g.at(WALL["s"]):
        panel(g, -X1, -X0, 0, H, [(-SOUTH[1], -SOUTH[0], SOUTH[2] - Y0, SOUTH[3] - Y0)], "wall_plaster", 46)
    with g.at(WALL["w"]):
        panel(g, -Z1, -Z0, 0, H, [], "wall_plaster", 62)
    with g.at(WALL["e"]):
        panel(g, Z0, Z1, 0, H, [(EAST[0], EAST[1], EAST[2] - Y0, EAST[3] - Y0)], "wall_plaster", 52)
    # rubber skirting with a foot
    for w, spans in (("n", ((X0, dx0 - 0.06), (dx1 + 0.06, X1))), ("s", ((-X1, -X0),)), ("w", ((-Z1, -Z0),)), ("e", ((Z0, Z1),))):
        with g.at(WALL[w], d=40, mat=RUB):
            for a, b in spans:
                with g.at(T(a, 0, 0) @ np.array([[0, 0, 1, 0], [0, 1, 0, 0], [-1, 0, 0, 0], [0, 0, 0, 1.0]])):
                    g.extrude(np.array([(-0.022, 0), (0, 0), (0, 0.105), (-0.006, 0.105), (-0.007, 0.02), (-0.013, 0.007)]), b - a, caps=(False, False))
    ceiling(g)


GRID = 0.6
LUMI = {(4, 3), (4, 4), (10, 3), (10, 4), (4, 8), (10, 8)}        # ceiling lights, off at night: lens panels
VENTS = {(7, 2), (7, 9)}


def ceiling(g):
    cx = lambda i: X0 + GRID * (i + 0.5)
    cz = lambda j: Z0 + GRID * (j + 0.5)
    with g.at(d=30, mat=CREAM):
        for i in range(1, 15):
            g.box((X0 + GRID * i, Y1 - 0.004, (Z0 + Z1) / 2), (0.024, 0.010, Z1 - Z0), 0)
        for j in range(1, 12):
            for i in range(15):
                g.box((X0 + GRID * (i + 0.5), Y1 - 0.004, Z0 + GRID * j), (GRID - 0.024, 0.010, 0.024), 0)
        for z in (Z0 + 0.012, Z1 - 0.012):
            g.box(((X0 + X1) / 2, Y1 - 0.004, z), (X1 - X0, 0.010, 0.024), 0)
        for x in (X0 + 0.012, X1 - 0.012):
            g.box((x, Y1 - 0.004, (Z0 + Z1) / 2), (0.024, 0.010, Z1 - Z0), 0)
    for i, j in LUMI:
        g.quad((cx(i) - 0.288, Y1 + 0.004, cz(j) - 0.288), (0.576, 0, 0), (0, 0, 0.576), mat="plastic_white")
    for i, j in VENTS:                                             # square cones one inside the other
        with g.at(T(cx(i), Y1, cz(j)), d=60, mat=CREAM):
            for k in range(5):
                a, b, y = 0.285 - 0.055 * k, 0.285 - 0.055 * k - 0.052, 0.012 * (k % 2)
                for q in range(4):
                    with g.at(R("y", 90 * q)):
                        P_ = [(-a, -0.008, a), (a, -0.008, a), (b, 0.045, b), (-b, 0.045, b)]
                        n = unit(np.cross(V(*P_[3]) - P_[0], V(*P_[1]) - P_[0]))
                        U = np.array([(0, 0), (2 * a, 0), (a + b, 0.08), (a - b, 0.08)])
                        g.add(P_, [n] * 4, [(0, 2, 1), (0, 3, 2)], U, U, g.chart(2 * a, 0.08))
            g.quad((-0.29, 0.05, -0.29), (0.58, 0, 0), (0, 0, 0.58), mat=BLACK)
    # the tile somebody pushed up to pull a cable and never put back straight
    i, j = 9, 6
    g.quad((cx(i) - 0.30, Y1 + 0.35, cz(j) - 0.30), (0.6, 0, 0), (0, 0, 0.6), mat=BLACK)
    with g.at(T(cx(i) - 0.28, Y1 + 0.005, cz(j)), R("z", 5.5)):
        g.quad((0, 0, -0.295), (0.585, 0, 0), (0, 0, 0.59), mat="ceiling_tile")
        g.box((0.29, 0.010, 0), (0.585, 0.014, 0.59), 0, mat="paper")
    for k, (x, z) in enumerate(((3.9, -12.3), (6.9, -9.7), (8.7, -13.3), (5.1, -14.1))):   # sprinklers and a smoke detector
        with g.at(T(x, Y1 - 0.004, z) @ R("x", 180), d=60):
            if k == 1:
                g.lathe([(0, 0), (0.062, 0), (0.060, 0.012), (0.046, 0.034), (0.020, 0.042), (0, 0.042)][::1], 28, mat="plastic_white")
            else:
                g.lathe([(0, 0), (0.034, 0), (0.030, 0.008), (0.010, 0.010), (0.008, 0.030), (0.004, 0.034), (0.004, 0.048), (0.017, 0.050), (0.017, 0.052), (0, 0.052)], 14, mat=SCREW)


def windows(g):
    # east: an aluminium window in three lights, blinds pulled up, a wide sill
    a, b, y0, y1 = EAST[0], EAST[1], EAST[2] - Y0, EAST[3] - Y0
    with g.at(WALL["e"], d=62):
        for p0, u, v, w in (((a, y0, 0), (0, 0, -0.20), (0, 1, 0), y1 - y0), ((b, y0, -0.20), (0, 0, 0.20), (0, 1, 0), y1 - y0)):
            g.quad(p0, u, V(*v) * w, mat="wall_plaster")
        g.quad((a, y1, 0), (0, 0, -0.20), (b - a, 0, 0), mat="wall_plaster")
        g.box(((a + b) / 2, y0 - 0.012, -0.075), (b - a + 0.10, 0.032, 0.29), 0.007, mat=PUTTY)
        n = -0.15
        third = (b - a) / 3
        with g.at(mat="steel_paint_grey"):
            for s in (a + 0.025, a + third, b - third, b - 0.025):
                g.box((s, (y0 + y1) / 2, n), (0.050, y1 - y0, 0.075), 0.004)
            for y in (y0 + 0.028, y1 - 0.025):
                g.box(((a + b) / 2, y, n), (b - a, 0.050, 0.070), 0.004)
            for k in range(3):                                      # sash inside each light
                l, r = a + third * k + 0.028, a + third * (k + 1) - 0.028
                for s in (l + 0.014, r - 0.014):
                    g.box((s, (y0 + y1) / 2, n - 0.008), (0.022, y1 - y0 - 0.10, 0.040), 0.003, mat=BLACK)
                for y in (y0 + 0.062, y1 - 0.059):
                    g.box(((l + r) / 2, y, n - 0.008), (r - l, 0.020, 0.040), 0.003, mat=BLACK)
                g.quad((l + 0.02, y0 + 0.07, n), (r - l - 0.04, 0, 0), (0, y1 - y0 - 0.136, 0), mat="glass_pane")
                g.cyl((r - 0.06, y0 + 0.30, n + 0.036), (r - 0.06, y0 + 0.36, n + 0.050), 0.007, 10, 0.002, mat=SCREW)
        for k in range(3):                                          # blinds: head rail, the stack of slats, cords
            l, r = a + third * k + 0.035, a + third * (k + 1) - 0.035
            with g.at(d=70):
                g.box(((l + r) / 2, y1 - 0.028, -0.060), (r - l, 0.036, 0.050), 0.003, mat=PUTTY)
                drop = (0.070, 0.078, 0.070)[k]
                m = 13
                for q in range(m):
                    y = y1 - 0.052 - drop * (q + 0.5) / m
                    g.box(((l + r) / 2 + 0.002 * math.sin(q * 2.3), y, -0.060 + 0.0015 * math.sin(q * 1.7)), (r - l - 0.02, 0.0018, 0.046), 0, mat=PUTTY)
                g.box(((l + r) / 2, y1 - 0.058 - drop, -0.060), (r - l - 0.01, 0.014, 0.048), 0.003, mat=PUTTY)
                x = l + 0.035
                g.tube([(x, y1 - 0.05, -0.030), (x + 0.004, y1 - 0.5, -0.026), (x, y0 + 0.36 + 0.1 * k, -0.026)], 0.0013, 4, mat="lacing_cord")
                g.cyl((x, y0 + 0.33 + 0.1 * k, -0.026), (x, y0 + 0.365 + 0.1 * k, -0.026), 0.0055, 8, 0.002, mat=CREAM)
        binoculars(g, T(b - 0.62, y0 + 0.004, -0.02) @ R("y", 24))
    # south: a painted wooden casing round one long pane, tilted like a studio's
    a, b, y0, y1 = -SOUTH[1], -SOUTH[0], SOUTH[2] - Y0, SOUTH[3] - Y0
    with g.at(WALL["s"], d=52, mat=CREAM):
        for s in (a, b):
            g.box((s, (y0 + y1) / 2, 0.012), (0.090, y1 - y0 + 0.18, 0.028), 0.005)
            g.box((s + (0.02 if s == a else -0.02), (y0 + y1) / 2, -0.10), (0.040, y1 - y0, 0.24), 0.004)
        for y in (y0, y1):
            g.box(((a + b) / 2, y, 0.012), (b - a + 0.09, 0.090, 0.026), 0.005)
            g.box(((a + b) / 2, y + (0.02 if y == y0 else -0.02), -0.10), (b - a, 0.040, 0.24), 0.004)
        g.box(((a + b) / 2, y0 - 0.052, 0.040), (b - a + 0.16, 0.028, 0.10), 0.006)
        g.quad((a + 0.04, y0 + 0.04, -0.03), (b - a - 0.08, 0, 0), (0, y1 - y0 - 0.08, -0.07), mat="glass_pane")
        for s in np.linspace(a + 0.4, b - 0.4, 3)[1:2]:
            g.box((s, (y0 + y1) / 2, -0.07), (0.045, y1 - y0, 0.05), 0.004, mat=NAVY)
        g.box(((a + b) / 2 - 0.4, 0.28, 0.075), (3.6, 0.44, 0.13), 0.008, mat=PUTTY)        # convector under it
        for k in range(30):
            g.box(((a + b) / 2 - 0.4 - 1.65 + k * 0.114, 0.4995, 0.075), (0.085, 0.004, 0.014), 0, mat=BLACK)
            g.box(((a + b) / 2 - 0.4 - 1.65 + k * 0.114, 0.12, 0.1402), (0.085, 0.014, 0.002), 0, mat=BLACK)


def binoculars(g, m):
    with g.at(m, d=130):
        for s in (-1, 1):
            g.cyl((s * 0.036, 0.034, 0.055), (s * 0.036, 0.034, -0.010), 0.021, 20, 0.003, mat=RUB)
            g.cyl((s * 0.036, 0.034, -0.008), (s * 0.044, 0.034, -0.095), 0.030, 24, 0.004, mat=RUB)
            g.cyl((s * 0.044, 0.034, -0.0952), (s * 0.044, 0.034, -0.0960), 0.024, 20, mat="glass_lens")
            g.cyl((s * 0.036, 0.034, 0.055), (s * 0.036, 0.034, 0.068), 0.019, 20, 0.004, mat=BLACK)
        g.cyl((0, 0.036, 0.040), (0, 0.036, -0.050), 0.009, 14, 0.002, mat=BLACK)
        for z in (0.03, -0.04):
            g.box((0, 0.034, z), (0.06, 0.012, 0.016), 0.003, mat=RUB)
        P.lead(g, (0.055, 0.03, 0.02), (0.11, 0.006, 0.04), (0.13, 0.004, 0.12), (0.03, 0.004, 0.15), (-0.09, 0.004, 0.11), (-0.10, 0.006, 0.04), (-0.056, 0.03, 0.02), r=0.0022)


def door(g):
    x0, x1, h = DOOR
    with g.at(WALL["n"], d=70):
        with g.at(mat=NAVY):
            for s in (x0, x1):
                g.box((s, h / 2, -0.01), (0.060, h, 0.14), 0.005)
            g.box(((x0 + x1) / 2, h + 0.02, -0.01), (x1 - x0 + 0.06, 0.060, 0.14), 0.005)
        g.box(((x0 + x1) / 2, 0.004, -0.03), (x1 - x0, 0.010, 0.09), 0.002, mat=SCREW)
        cx, w, z = (x0 + x1) / 2, x1 - x0 - 0.066, -0.035
        vx0, vx1, vy0, vy1 = cx + 0.10, cx + 0.28, 1.12, 1.82          # narrow wired light
        ss, ys = [cx - w / 2, vx0, vx1, cx + w / 2], [0.012, vy0, vy1, h - 0.012]
        P_, F = [], []
        for i in range(3):
            for j in range(3):
                if i == j == 1:
                    continue
                k = len(P_)
                P_ += [(ss[i], ys[j], 0), (ss[i + 1], ys[j], 0), (ss[i + 1], ys[j + 1], 0), (ss[i], ys[j + 1], 0)]
                F += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
        U = np.array(P_)[:, :2] - (cx - w / 2, 0)
        with g.at(T(0, 0, z)):
            g.add(P_, [(0, 0, 1)] * len(P_), F, U[:, ::-1] + g.off(), U, g.chart(w, h), WOOD)
            for s in (vx0, vx1):
                g.box((s, (vy0 + vy1) / 2, 0.002), (0.018, vy1 - vy0 + 0.018, 0.012), 0.003, mat=BLACK)
            for y in (vy0, vy1):
                g.box(((vx0 + vx1) / 2, y, 0.002), (vx1 - vx0, 0.018, 0.012), 0.003, mat=BLACK)
            g.quad((vx0, vy0, -0.012), (vx1 - vx0, 0, 0), (0, vy1 - vy0, 0), mat=NAVY)
            g.quad((vx0, vy0, -0.004), (vx1 - vx0, 0, 0), (0, vy1 - vy0, 0), mat="glass_pane")
            for k in range(1, 9):
                g.beam((vx0 + (vx1 - vx0) * k / 9, vy0, -0.007), (vx0 + (vx1 - vx0) * k / 9, vy1, -0.007), rect(0.0008, 0.0008), mat=SCREW, caps=(False, False))
            for k in range(1, 35):
                g.beam((vx0, vy0 + (vy1 - vy0) * k / 35, -0.007), (vx1, vy0 + (vy1 - vy0) * k / 35, -0.007), rect(0.0008, 0.0008), mat=SCREW, caps=(False, False))
            g.box((cx, 0.12, 0.002), (w - 0.04, 0.20, 0.003), 0.001, mat=SCREW)
            hx = cx + w / 2 - 0.065                                    # rose and lever, worn bright
            g.box((hx, 1.0, 0.004), (0.046, 0.20, 0.008), 0.002, mat="alu_machined")
            g.tube(fillet([(hx, 1.035, 0.006), (hx, 1.035, 0.058), (hx - 0.125, 1.032, 0.060)], 0.018, 5), 0.0095, 12, mat="alu_machined")
            g.cyl((hx, 0.955, 0.006), (hx, 0.955, 0.013), 0.011, 16, 0.002, mat=BRASS)
            g.box((cx - 0.20, h - 0.075, 0.030), (0.26, 0.058, 0.050), 0.006, mat=GREY)      # closer
            g.beam((cx - 0.10, h - 0.040, 0.045), (cx + 0.13, h - 0.030, 0.085), rect(0.020, 0.006), mat=GREY)
            g.beam((cx + 0.13, h - 0.030, 0.085), (cx - 0.02, h + 0.02, 0.050), rect(0.020, 0.006), mat=GREY)
        # clock over the door, a switch beside it
        with g.at(T(cx, h + 0.40, 0) @ R("x", 90), d=130):
            g.lathe([(0, 0), (0.150, 0), (0.156, 0.006), (0.156, 0.036), (0.148, 0.044), (0.138, 0.036)], 40, mat=BLACK)
        with g.at(T(cx, h + 0.40, 0.036), d=130):
            r = 0.139
            a = np.linspace(0, 2 * np.pi, 41)[:-1]
            u = P.region("clock")
            Pq = np.stack([r * np.cos(a), r * np.sin(a), 0 * a], 1)
            U0 = np.stack([(u[0] + u[2]) / 2 + (u[2] - u[0]) / 2 * np.cos(a) * 0.96, (u[1] + u[3]) / 2 + (u[3] - u[1]) / 2 * np.sin(a) * 0.96], 1)
            g.add(Pq, [(0, 0, 1)] * 40, [(0, i, i + 1) for i in range(1, 39)], U0, Pq[:, :2] + r, g.chart(2 * r, 2 * r), "sheet")
            for L, w_, deg in ((0.075, 0.008, -145), (0.112, 0.0055, -300)):      # ten to five
                q = math.radians(deg)
                g.beam((-0.02 * math.sin(-q), -0.02 * math.cos(q), 0.004), (L * math.sin(-q), L * math.cos(q), 0.004), rect(w_, 0.0015), up=(0, 0, 1), mat=BLACK)
            g.cyl((0, 0, 0.002), (0, 0, 0.007), 0.007, 14, 0.001, mat=BRASS)
        with g.at(T(x0 - 0.20, 1.22, 0), d=130):
            g.box((0, 0, 0.004), (0.080, 0.120, 0.008), 0.002, mat=CREAM)
            for s in (-1, 1):
                g.box((s * 0.016, 0, 0.010), (0.010, 0.024, 0.012), 0.002, mat=CREAM)


def table(g):
    """The Earth table: smoked glass in a brass rim, and a well in the middle deep enough for the lowest orbit to dip into."""
    tx, ty, tz = TABLE
    with g.at(T(tx, ty, tz), d=105):
        with g.at(mat=BRASS):
            g.lathe([(0.930, -0.052), (0.990, -0.052), (0.998, -0.046), (1.000, -0.036), (1.000, 0.006), (0.997, 0.014), (0.988, 0.018), (0.965, 0.018), (0.957, 0.013), (0.955, 0.003)], 120, 30)
            g.lathe([(0.545, 0.002), (0.545, 0.008), (0.540, 0.013), (0.512, 0.013), (0.506, 0.008), (0.505, -0.020)], 96, 30)
        for k in range(120):                                       # graduations cut into the rim
            a = 2 * math.pi * k / 120
            L = 0.018 if k % 10 == 0 else 0.011
            c, s = math.cos(a), math.sin(a)
            g.beam((c * (0.985 - L), 0.0182, s * (0.985 - L)), (c * 0.985, 0.0182, s * 0.985), rect(0.0022 if k % 10 == 0 else 0.0012, 0.0006), mat=BLACK, caps=(False, False))
        g.lathe([(0.957, 0.002), (0.543, 0.002)], 96, mat="glass_table")
        g.lathe([(0.890, -0.125), (0.925, -0.125), (0.925, -0.052), (0.890, -0.052)], 96, mat="bronze_dark")
        # the well
        g.lathe([(0.505, -0.018), (0.505, -0.085)], 72, mat="anodised_black")
        g.lathe([(0.505, -0.085), (0.502, -0.094)], 72, mat="well_light")
        g.lathe([(0.502, -0.094), (0.490, -0.130), (0.450, -0.160), (0.380, -0.172), (0.0, -0.172)], 72, mat="anodised_black")
        for r in (0.40, 0.30, 0.20):
            g.lathe([(r + 0.004, -0.1712), (r, -0.1712)], 72, mat=BRASS)
        for k in range(72):
            a = 2 * math.pi * k / 72
            r1 = 0.445 if k % 6 == 0 else 0.425
            y = -0.1700 if k % 6 else -0.166
            g.beam((math.cos(a) * 0.402, -0.1712, math.sin(a) * 0.402), (math.cos(a) * r1, y, math.sin(a) * r1), rect(0.002, 0.0008), mat=BRASS, caps=(False, False))
        g.lathe([(0.130, -0.172), (0.130, -0.156), (0.124, -0.148), (0.108, -0.146), (0.100, -0.138), (0.060, -0.126), (0.034, -0.108), (0.024, -0.080), (0.020, -0.030),
                 (0.024, -0.022), (0.030, -0.016), (0.030, -0.008), (0.024, -0.002), (0.018, 0.010), (0.016, 0.052), (0.022, 0.062), (0.026, 0.070), (0.026, 0.078), (0.018, 0.084), (0, 0.084)], 48, mat=BRASS)
        for k in range(3):                                         # the three projectors that hold the picture up
            a = 2 * math.pi * k / 3 + 0.5
            c = V(math.cos(a) * 0.30, -0.172, math.sin(a) * 0.30)
            u = unit(V(0, 0.45, 0) - c)
            g.cyl(c + (0, 0.0, 0), c + (0, 0.016, 0), 0.036, 24, 0.003, mat="steel_dark")
            g.cyl(c + u * 0.012, c + u * 0.052, 0.024, 24, 0.003, mat=BLACK)
            g.cyl(c + u * 0.0515, c + u * 0.0525, 0.016, 20, mat="led_blue")
            P.lead(g, c + (0, 0.008, 0), c * (0.8, 1, 0.8) + (0, 0.004, 0.02), V(c[0] * 0.45, -0.168, c[2] * 0.45), r=0.004)
        g.lathe([(0, -0.215), (0.440, -0.215), (0.500, -0.190), (0.525, -0.140), (0.525, -0.030)], 72, mat="bronze_dark")
        # four square legs, a cross between them, a post up the middle for the cable
        base = -(ty - Y0)
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2 + 0.12
            c, s = math.cos(a) * 0.80, math.sin(a) * 0.80
            with g.at(R("y", -math.degrees(a))):
                g.box((0.80, base / 2 - 0.045, 0), (0.060, -base - 0.12, 0.060), 0.006, mat="bronze_dark")
                g.box((0.42, base + 0.155, 0), (0.72, 0.050, 0.034), 0.005, mat="bronze_dark")
                g.beam((0.80, -0.105, 0), (0.915, -0.105, 0), rect(0.06, 0.03), mat="bronze_dark")
                g.beam((0.80, -0.115, 0), (0.50, -0.170, 0), rect(0.022, 0.034), mat="bronze_dark")
            with g.at(T(c, base, s)):
                g.lathe([(0, 0), (0.040, 0), (0.042, 0.008), (0.034, 0.016), (0.022, 0.020), (0.022, 0.034)], 20, mat=BRASS)
        g.lathe([(0, base), (0.12, base), (0.125, base + 0.008), (0.105, base + 0.018), (0.034, base + 0.030), (0.030, base + 0.05), (0.030, -0.215)], 28, mat="bronze_dark")
        g.lathe([(0.030, base + 0.115), (0.085, base + 0.118), (0.088, base + 0.125), (0.088, base + 0.185), (0.085, base + 0.192), (0.030, base + 0.195)], 28, mat=BRASS)
        P.lead(g, (0.11, base + 0.010, 0.02), (0.5, base + 0.006, 0.18), (1.1, base + 0.006, 0.02), (1.6, base + 0.006, 0.15), r=0.006)
        # what lies on it. Bearings: 90 = south, 0 = east, seen from above
        def on(deg, r, yaw=0.0):
            a = math.radians(deg)
            return T(math.cos(a) * r, 0.0025, math.sin(a) * r) @ R("y", yaw)
        # the front third stays clear: planning lays its track of the Sun there (SEAT in scenes/planning/SunTrack.tsx) and the rocket models
        with g.at(on(206, 0.77, 70)):
            P.mug(g)
        with g.at(on(163, 0.755, 70), d=140):
            P.paper(g, "plot", 0.36, 0.27, (0, 0, 0), 0, 0.010, seed=4)
            with g.at(T(0.05, 0.002, -0.02) @ R("y", 40)):
                P.dividers(g, 26)
            P.pencil(g, (-0.12, 0.0055, 0.10), (-0.02, 0.0055, 0.06))
        with g.at(on(229, 0.76, 205), d=130):
            P.paper(g, "strip", 0.34, 0.125, (0, 0, 0), 0, 0.02, seed=9)
        with g.at(on(254, 0.77, 25), d=130):
            P.clipboard(g, (0, 0, 0), 0)
        with g.at(on(278, 0.78)):
            P.pens(g)
        with g.at(on(311, 0.76, 60)):
            P.headset(g)
    g.empty("table_earth", GLOBE)
    g.empty("table_top", TABLE)


def sun_wall(g):
    (cx, cy, cz), size = SUN
    with g.at(WALL["w"] @ T(-cz, cy - Y0, 0), d=75):
        o = size + 0.13
        g.box((0, 0, 0.050), (o - 0.03, o - 0.03, 0.100), 0.006, mat=BLACK)
        for s in (-1, 1):
            g.box((s * (o / 2 - 0.028), 0, 0.105), (0.056, o, 0.076), 0.008, mat="steel_dark")
            g.box((0, s * (o / 2 - 0.028), 0.105), (o - 0.112, 0.056, 0.076), 0.008, mat="steel_dark")
            g.box((s * (size / 2 + 0.0035), 0, 0.136), (0.007, size + 0.014, 0.006), 0.001, mat=BRASS)
            g.box((0, s * (size / 2 + 0.0035), 0.136), (size, 0.007, 0.006), 0.001, mat=BRASS)
            for q in (-0.55, 0, 0.55):
                g.bolt((s * (o / 2 - 0.028), q, 0.143), (0, 0, 1), 0.007, 0.004, 6, SCREW)
        g.quad((-size / 2, -size / 2, 0.132), (size, 0, 0), (0, size, 0), mat="glass_pane")
        g.box((0, 0.0, 0.030), (0.5, o + 0.20, 0.050), 0.004, mat="steel_dark")            # rail it hangs on
        # a small control box under it, its cable up the wall
        g.box((0.36, -o / 2 - 0.16, 0.030), (0.20, 0.12, 0.060), 0.005, mat=GREY)
        for k in range(3):
            g.cyl((0.30 + 0.045 * k, -o / 2 - 0.15, 0.060), (0.30 + 0.045 * k, -o / 2 - 0.15, 0.074), 0.011, 16, 0.002, mat=BLACK)
        g.cyl((0.43, -o / 2 - 0.19, 0.060), (0.43, -o / 2 - 0.19, 0.063), 0.003, 8, 0.0005, mat="led_green")
        P.lead(g, (0.36, -o / 2 - 0.10, 0.03), (0.355, -o / 2 - 0.05, 0.05), (0.33, -o / 2 + 0.01, 0.03), r=0.005)
    g.empty("wall_sun", (cx, cy, cz))


def flights_wall(g):
    (cx, cy, cz), (w, h) = CORK
    with g.at(T(cx, cy, cz), d=95):
        g.quad((-w / 2, -h / 2, -0.012), (w, 0, 0), (0, h, 0), mat="cork_board")
        g.box((0, 0, -0.058), (w, h, 0.08), 0, mat=BLACK)
        for s in (-1, 1):
            g.box((s * (w / 2 + 0.018), 0, -0.020), (0.052, h + 0.088, 0.080), 0.008, mat=WOOD)
            g.box((0, s * (h / 2 + 0.018), -0.020), (w - 0.016, 0.052, 0.080), 0.008, mat=WOOD)
        for y in (0.30 + 0.236, -0.22 + 0.236):                    # two brass rails the cards hang from
            g.box((0, y, -0.006), (w - 0.10, 0.016, 0.006), 0.0015, mat=BRASS)
            g.box((0, y - 0.006, 0.000), (w - 0.10, 0.004, 0.010), 0.001, mat=BRASS)
            for x in np.linspace(-w / 2 + 0.09, w / 2 - 0.09, 7):
                g.bolt((x, y + 0.002, -0.003), (0, 0, 1), 0.0042, 0.002, 8, BRASS)
        r = np.random.default_rng(8)
        for _ in range(26):                                        # pins left over from older flights
            x, y = r.uniform(-w / 2 + 0.05, w / 2 - 0.05), r.choice([-0.66, -0.70, 0.62, 0.67]) + r.uniform(-0.02, 0.02)
            with g.at(T(x, y, -0.012) @ R("x", 90)):
                g.lathe([(0.0032, 0), (0.0030, 0.007), (0.0052, 0.009), (0.0050, 0.0115), (0, 0.012)], 8, mat=str(r.choice([BRASS, SCREW, NAVY])))
    with g.at(T(cx, cy, cz - 0.0115), d=120):                      # what the crew before left along the foot of the board
        for k, (n, x, y, w_, h_, a) in enumerate((("strip", -1.98, -0.60, 0.44, 0.16, -2.0), ("sticky_a", -1.60, -0.585, 0.08, 0.08, 5.0), ("log_b", -1.36, -0.585, 0.17, 0.215, 1.5),
                                                  ("meter", -1.10, -0.61, 0.16, 0.096, -3.0), ("coast", -0.80, -0.592, 0.205, 0.205, 2.2), ("sticky_b", -0.60, -0.625, 0.08, 0.08, -8.0),
                                                  ("graph", -0.28, -0.595, 0.26, 0.195, -1.0), ("schematic", 0.13, -0.595, 0.235, 0.205, 1.8), ("sticky_a", 0.345, -0.56, 0.08, 0.08, 4.0),
                                                  ("strip", 0.68, -0.615, 0.40, 0.145, 1.2), ("check", 1.05, -0.585, 0.16, 0.21, -2.4), ("plot", 1.42, -0.592, 0.27, 0.203, 0.8),
                                                  ("log", 1.78, -0.585, 0.165, 0.215, 2.6), ("sticky_b", 1.99, -0.60, 0.08, 0.08, -5.0))):
            with g.at(T(x, y, 0.0006 * (k % 3)) @ R("z", a)):
                P.pinned(g, n, w_, h_, curl=0.010 if h_ > 0.1 else 0.006, pins=((0, 0.42),) if w_ < 0.3 else ((-0.46, 0.40), (0.46, 0.38)), seed=k)
        P.lead(g, (-0.80, -0.49, 0.010), (-0.55, -0.515, 0.012), (-0.28, -0.50, 0.010), r=0.0011, mat="lacing_cord")
        P.lead(g, (0.13, -0.50, 0.010), (0.42, -0.53, 0.012), (0.68, -0.545, 0.010), r=0.0011, mat="lacing_cord")
    g.empty("wall_flights", CORK[0])
    for i, c in enumerate(CARDS):
        g.empty(f"cards_{i:02d}", c)
    for x, y, z in PICTURE_LAMPS:                                  # picture lights on brass arms
        with g.at(d=110):
            for s in (-1, 1):
                g.tube(fillet([(x + s * 0.24, y + 0.03, Z0), (x + s * 0.24, y + 0.07, Z0 + 0.12), (x + s * 0.24, y + 0.05, z - 0.02)], 0.08, 6), 0.0065, 8, mat=BRASS)
                g.cyl((x + s * 0.24, y + 0.03, Z0), (x + s * 0.24, y + 0.03, Z0 + 0.010), 0.024, 18, 0.002, mat=BRASS)
            a = np.radians(np.linspace(-30, 210, 13))
            pr = np.stack([0.038 * np.cos(a), 0.038 * np.sin(a)], 1)
            with g.at(T(x - 0.40, y, z) @ np.array([[0, 0, 1, 0], [0, 1, 0, 0], [-1, 0, 0, 0], [0, 0, 0, 1.0]]) @ R("z", 24)):
                g.extrude(pr, 0.80, caps=(False, False), closed=False, smooth=True, mat=BRASS)
                g.extrude(pr[::-1] * 0.94, 0.80, caps=(False, False), closed=False, smooth=True, mat="lamp_enamel")
                for q in (0.0, 0.797):
                    with g.at(T(0, 0, q)):
                        g.extrude(pr, 0.003, mat=BRASS)
            g.cyl((x - 0.36, y - 0.002, z), (x + 0.36, y - 0.002, z), 0.0125, 12, 0.003, mat="bulb_desk")
    # low cupboards under it, and what has collected on them
    for x in (4.98, 5.93, 6.88, 7.83):
        with g.at(T(x, Y0, Z0 + 0.225)):
            P.cabinet(g, 0.945)
    top = Y0 + 0.682
    with g.at(T(6.02, top, Z0 + 0.20), d=110):
        for k, (w_, h_, m) in enumerate(((0.34, 0.035, NAVY), (0.32, 0.05, CREAM), (0.30, 0.028, WOOD))):
            y = sum((0.035, 0.05, 0.028)[:k])
            with g.at(T(0.01 * k, y + h_ / 2, 0) @ R("y", 5 * k - 4)):
                g.box((0, 0, 0), (w_, h_ - 0.008, 0.24), 0, mat="paper")
                for s in (-1, 1):
                    g.box((0.004, s * (h_ / 2 - 0.002), 0.002), (w_ + 0.012, 0.004, 0.252), 0.001, mat=m)
                g.box((-w_ / 2 - 0.001, 0, 0.002), (0.005, h_, 0.252), 0.001, mat=m)
    with g.at(T(6.75, top, Z0 + 0.22), d=120):                     # card file, its lid open
        g.box((0, 0.06, 0), (0.18, 0.12, 0.26), 0.004, mat=WOOD)
        for k in range(16):
            with g.at(T(0, 0.118, 0.11 - 0.0145 * k) @ R("x", -10 - (k % 5) * 1.5)):
                g.box((0, 0.012, 0), (0.155, 0.030 + 0.006 * (k % 4 == 0), 0.0022), 0, mat="paper")
    with g.at(T(7.02, top, Z0 + 0.25), d=120):                     # string for the wall, pins in a tin
        g.lathe([(0, 0), (0.034, 0), (0.034, 0.006), (0.020, 0.010), (0.020, 0.012)], 24, mat=WOOD)
        g.lathe([(0.020, 0.010), (0.031, 0.013), (0.033, 0.030), (0.031, 0.050), (0.020, 0.053)], 24, mat="lacing_cord")
        g.lathe([(0.020, 0.053), (0.034, 0.056), (0.034, 0.063), (0.008, 0.063), (0.008, 0.050)], 24, mat=WOOD)
        P.lead(g, (0.030, 0.03, 0.0), (0.05, 0.006, 0.05), (0.02, 0.002, 0.10), (-0.05, 0.002, 0.08), (-0.10, 0.002, 0.11), r=0.0012, mat="lacing_cord")
        with g.at(T(0.13, 0, 0.02)):
            g.lathe([(0, 0), (0.036, 0), (0.037, 0.002), (0.037, 0.016), (0.035, 0.016), (0.035, 0.004), (0, 0.004)], 26, mat=SCREW)
            r = np.random.default_rng(2)
            for _ in range(16):
                q, a = 0.026 * r.random() ** 0.5, r.random() * 6.28
                g.cyl((q * math.cos(a), 0.004, q * math.sin(a)), (q * math.cos(a) + 0.004, 0.013, q * math.sin(a)), 0.0042, 7, 0.001, mat=BRASS)
    with g.at(T(4.70, top, Z0 + 0.20)):
        P.tray(g, 2)


def stations(g):
    global LAMPS
    LAMPS.clear()
    # Science, west wall by the hall window: prints, a loupe, colour chips, more binders than shelf
    with g.at(T(2.45, Y0, -9.55) @ R("y", 90)):
        P.desk(g, ped=1)
        with g.at(T(0, 0.75, 0)):
            with g.at(T(-0.52, 0, -0.21) @ R("y", 6)):
                P.console(g, 3)
            with g.at(T(0.18, 0, -0.20) @ R("y", 5)):
                P.monitor(g, 0)
            with g.at(T(0.62, 0, -0.10) @ R("y", -30)):
                P.monitor(g, 3, 0.44, 0.28)
            with g.at(T(0.22, 0, 0.13) @ R("y", 3)):
                P.keyboard(g)
            with g.at(T(0.54, 0, 0.16) @ R("y", 14)):
                P.mouse(g)
            P.lead(g, (0.53, 0.016, 0.105), (0.52, 0.004, 0.02), (0.42, 0.004, -0.10), (0.36, 0.004, -0.34), r=0.0022)
            with g.at(d=140):
                P.paper(g, "coast", 0.26, 0.26, (-0.30, 0, 0.16), 9, 0.010, seed=1)
                P.paper(g, "log_b", 0.20, 0.27, (-0.56, 0, 0.17), -6, 0.014, seed=6)
                with g.at(T(-0.27, 0.002, 0.13)):                  # loupe
                    g.lathe([(0.018, 0), (0.024, 0), (0.024, 0.006), (0.020, 0.030), (0.022, 0.038), (0.016, 0.040)], 24, mat=BLACK)
                    g.lathe([(0.016, 0.037), (0.010, 0.040), (0, 0.041)], 20, mat="glass_lens")
                P.pencil(g, (-0.18, 0.004, 0.25), (-0.06, 0.004, 0.20))
            LAMPS.append(P.desk_lamp(g, (-0.17, 0, -0.30), (-0.20, 0.44, -0.36), (-0.27, 0.56, -0.02), (-0.36, 0.0, 0.14)))
            with g.at(T(-0.76, 0, 0.27) @ R("y", 60)):
                P.mug(g, NAVY)
        with g.at(T(-0.36, 0.60, 0.402) @ R("x", 0)):
            pass
        with g.at(T(-0.60, 0.665, 0.402)):
            P.badge(g, "science")
        with g.at(T(-0.05, 0, 0.78)):
            P.chair(g, 16)
        cables(g, 0.18, 0.62)
    with g.at(WALL["w"] @ T(9.55, 1.72, 0)):                       # shelf of binders over the desk
        g.box((0, 0, 0.13), (1.66, 0.026, 0.26), 0.004, mat=WOOD)
        for s in (-0.66, 0, 0.66):
            g.beam((s, -0.013, 0.22), (s, -0.20, 0.004), rect(0.022, 0.006), up=(1, 0, 0), mat=NAVY)
            g.box((s, -0.11, 0.004), (0.022, 0.22, 0.006), 0, mat=NAVY)
        with g.at(T(-0.80, 0.013, 0.255)):
            P.books(g, 1.06, 5)
        with g.at(T(0.42, 0.013, 0.14) @ R("y", -14)):
            P.radio(g, 0.26, 0.14, 0.18)
        with g.at(T(0.70, 0.013, 0.13)):
            P.tray(g, 1, 0.2, 0.2)
    # Power and Spacecraft, north-west corner: the big board, a meter, cells on charge
    with g.at(T(3.12, Y0, -14.55)):
        P.desk(g, ped=-1)
        with g.at(T(0, 0.75, 0)):
            with g.at(T(-0.42, 0, -0.21) @ R("y", 8)):
                P.console(g, 5, 0.66, 0.40)
            with g.at(T(0.24, 0, -0.18) @ R("y", 2)):
                P.monitor(g, 2)
            with g.at(T(0.24, 0, 0.13) @ R("y", -4)):
                P.keyboard(g)
            with g.at(T(0.55, 0, 0.15) @ R("y", -10)):
                P.mouse(g)
            with g.at(T(0.67, 0, -0.16) @ R("y", -16)):
                P.radio(g, 0.28, 0.15, 0.22)
            LAMPS.append(P.desk_lamp(g, (-0.01, 0, -0.31), (-0.06, 0.46, -0.36), (-0.02, 0.58, 0.02), (-0.16, 0.0, 0.20)))
            with g.at(T(-0.30, 0, 0.21) @ R("y", 12), d=150):       # multimeter and its leads
                with g.at(R("x", -90)):
                    g.extrude(round_rect(0.082, 0.155, 0.012, 3), 0.032, 0, 0.004, mat=RUB)
                    g.extrude(round_rect(0.068, 0.140, 0.006, 2), 0.0335, 0, 0.0005, mat=CREAM)
                g.box((0, 0.0338, -0.044), (0.056, 0.0016, 0.036), 0.0005, mat="screen")
                g.cyl((0, 0.0335, 0.016), (0, 0.040, 0.016), 0.019, 28, 0.0015, mat=BLACK)
                for x, c, q in ((-0.016, RUB, 0.0), (0.016, "wire_white", 0.03)):
                    P.lead(g, (x, 0.036, 0.056), (x, 0.045, 0.070), (x + 0.03, 0.006, 0.10 + q * 0.3), (0.12 + q, 0.003, 0.07), (0.15 + q, 0.003, -0.03), (0.09, 0.003, -0.09 - q), r=0.0018, mat=c)
            with g.at(T(-0.60, 0, 0.17) @ R("y", -8), d=140):       # battery cells standing in a tray
                g.box((0, 0.012, 0), (0.17, 0.024, 0.10), 0.003, mat=NAVY)
                for i in range(6):
                    for j in range(3):
                        g.cyl((-0.064 + 0.0255 * i, 0.014, -0.028 + 0.028 * j), (-0.064 + 0.0255 * i, 0.079, -0.028 + 0.028 * j), 0.0092, 14, 0.001, mat="plastic_blue" if (i * j) % 4 else CREAM)
                        g.cyl((-0.064 + 0.0255 * i, 0.079, -0.028 + 0.028 * j), (-0.064 + 0.0255 * i, 0.0805, -0.028 + 0.028 * j), 0.0042, 10, mat=SCREW)
            P.paper(g, "schematic", 0.30, 0.26, (0.0, 0, 0.17), 5, 0.012, seed=3)
            with g.at(T(0.74, 0, 0.18) @ R("y", 200)):
                P.mug(g)
        with g.at(T(0.62, 0.665, 0.402)):
            P.badge(g, "power-spacecraft")
        with g.at(T(0.12, 0, 0.80)):
            P.chair(g, -24)
        cables(g, 0.24, 0.6)
    with g.at(WALL["n"], d=80):                                    # breaker box in the corner, a big drawing beside it
        g.box((2.42, 1.62, 0.055), (0.46, 0.62, 0.110), 0.006, mat=PUTTY)
        g.box((2.42, 1.62, 0.112), (0.42, 0.58, 0.006), 0.002, mat=PUTTY)
        g.box((2.60, 1.60, 0.120), (0.018, 0.09, 0.014), 0.003, mat=BLACK)
        for k in range(4):
            g.cyl((2.28 + 0.035 * k, 1.84, 0.113), (2.28 + 0.035 * k, 1.84, 0.119), 0.005, 10, 0.001, mat=("led_green", "led_green", "led_amber", "led_green")[k])
        P.conduit(g, [(2.34, 1.93, 0.030), (2.34, H - 0.005, 0.030)])
        P.conduit(g, [(2.50, 1.93, 0.030), (2.50, H - 0.005, 0.030)])
        with g.at(T(3.40, 1.74, 0), d=110):
            g.box((0, 0, 0.008), (0.80, 0.70, 0.016), 0.002, mat=WOOD)
            P.grid(g, np.array([[(-0.375, -0.325, 0.0172), (-0.375, 0.325, 0.0172)], [(0.375, -0.325, 0.0172), (0.375, 0.325, 0.0172)]]), P.region("schematic"))
    # Orbit and Comms, under the pad window: receiver, plotting papers, the second headset
    with g.at(T(10.56, Y0, -11.62) @ R("y", -90)):
        P.desk(g, ped=1)
        with g.at(T(0, 0.75, 0)):
            with g.at(T(-0.53, 0, -0.21) @ R("y", 7)):
                P.console(g, 8)
            with g.at(T(0.10, 0, -0.19) @ R("y", 3)):
                P.monitor(g, 1)
            with g.at(T(0.62, 0, -0.14) @ R("y", -22)):
                P.monitor(g, 4, 0.48, 0.30)
            with g.at(T(0.16, 0, 0.14)):
                P.keyboard(g)
            with g.at(T(0.47, 0, 0.17) @ R("y", 8)):
                P.mouse(g)
            LAMPS.append(P.desk_lamp(g, (0.80, 0, 0.02), (0.84, 0.44, -0.10), (0.70, 0.58, 0.10), (0.52, 0.0, 0.20)))
            P.paper(g, "plot", 0.32, 0.24, (-0.28, 0, 0.20), -7, 0.012, seed=8)
            with g.at(T(-0.62, 0, 0.18) @ R("y", 80)):
                P.headset(g)
            with g.at(T(0.36, 0, -0.30)):
                P.pens(g)
        with g.at(T(-0.60, 0.665, 0.402)):
            P.badge(g, "orbit-comms")
        with g.at(T(0.0, 0, 0.84)):
            P.chair(g, 30)
        cables(g, 0.10, 0.62)
    # the Lead stands
    with g.at(T(8.15, Y0, -13.0) @ R("y", -32)):
        P.lectern(g)
        LAMPS.append(P.desk_lamp(g, (-0.285, 1.115, -0.17), (-0.33, 1.46, -0.27), (-0.12, 1.60, -0.15), (0.0, 1.06, 0.06)))
        with g.at(T(0, 0.86, 0.045)):
            P.badge(g, "systems-lead")
        P.lead(g, (0.02, 0.05, -0.20), (0.05, 0.006, -0.32), (0.3, 0.006, -0.55), (0.25, 0.006, -1.1), (0.1, 0.006, -1.55), r=0.0045)
    g.empty("lead_stand", (7.62, Y0, -12.25))


def cables(g, *xs):
    """What hangs down behind a desk and runs to the wall."""
    r = np.random.default_rng(int(xs[0] * 100) + 7)
    for x in xs:
        for q in range(2):
            x0 = x + 0.03 * q
            P.lead(g, (x0, 0.86, -0.28), (x0 + 0.01, 0.74, -0.415), (x0 + r.uniform(-0.06, 0.06), 0.35, -0.42), (x0 + r.uniform(-0.12, 0.12), 0.03, -0.36), (0.02 + 0.03 * q, 0.012, -0.30 + 0.05 * q), r=0.0038, mat=RUB if q else "wire_white")
    g.box((0.02, 0.025, -0.28), (0.34, 0.045, 0.058), 0.005, mat=CREAM)       # a power strip on the floor
    for k in range(4):
        g.box((-0.10 + 0.075 * k, 0.062, -0.28), (0.036, 0.032, 0.032), 0.005, mat=BLACK)
    g.cyl((0.175, 0.048, -0.28), (0.175, 0.051, -0.28), 0.004, 8, mat="led_amber")
    P.lead(g, (-0.15, 0.02, -0.28), (-0.30, 0.007, -0.24), (-0.42, 0.007, -0.30), (-0.46, 0.05, -0.36), (-0.46, 0.20, -0.375), r=0.0045)


def services(g):
    with g.at(WALL["w"], d=60):
        P.conduit(g, [(8.42, H, 0.028), (8.42, 0.33, 0.028)])
        P.conduit(g, [(12.62, H, 0.028), (12.62, 0.36, 0.028), (13.45, 0.36, 0.028)])
        P.conduit(g, [(12.70, H, 0.028), (12.70, 1.27, 0.028)])
        for s, y, n in ((8.42, 0.30, 2), (13.50, 0.36, 2), (12.70, 1.23, 1)):
            with g.at(T(s, y, 0)):
                P.socket(g, n)
    with g.at(WALL["n"], d=60):
        P.conduit(g, [(4.00, H, 0.028), (4.00, 0.30, 0.028)])
        P.conduit(g, [(8.98, H, 0.028), (8.98, 1.32, 0.028)])
        for s, y, n in ((4.00, 0.28, 2), (8.98, 1.26, 1)):
            with g.at(T(s, y, 0)):
                P.socket(g, n)
    with g.at(WALL["e"], d=50):
        P.conduit(g, [(-14.62, H, 0.028), (-14.62, 0.34, 0.028), (-12.6, 0.34, 0.028)])
        P.conduit(g, [(-8.55, H, 0.028), (-8.55, 1.32, 0.028)])
        for s, y, n in ((-12.55, 0.34, 2), (-8.55, 1.26, 2)):
            with g.at(T(s, y, 0)):
                P.socket(g, n)
        # a speaker box over the window and a thermostat
        g.box((-11.6, H - 0.27, 0.075), (0.34, 0.24, 0.15), 0.008, mat=WOOD)
        g.box((-11.6, H - 0.27, 0.151), (0.29, 0.19, 0.004), 0.002, mat=BLACK)
        for k in range(12):
            g.box((-11.6, H - 0.27 - 0.077 + 0.014 * k, 0.1535), (0.27, 0.005, 0.003), 0, mat=GREY)
    # coffee, on a filing cabinet in the south-east corner
    with g.at(T(10.42, Y0, Z1 - 0.34) @ R("y", 180), d=70):
        for x in (-0.24, 0.24):
            g.box((x, 0.51, 0), (0.46, 1.02, 0.60), 0.005, mat=PUTTY)
            for k in range(3):
                g.box((x, 0.20 + 0.32 * k, 0.303), (0.43, 0.30, 0.012), 0.004, mat=PUTTY)
                g.box((x, 0.27 + 0.32 * k, 0.311), (0.09, 0.034, 0.004), 0.001, mat=SCREW)
                g.box((x, 0.185 + 0.32 * k, 0.318), (0.11, 0.012, 0.018), 0.004, mat=SCREW)
        with g.at(T(-0.20, 1.02, 0.02), d=110):
            g.box((0, 0.015, 0), (0.20, 0.03, 0.27), 0.006, mat=BLACK)
            g.box((0, 0.17, -0.09), (0.20, 0.32, 0.09), 0.010, mat=BLACK)
            g.box((0, 0.29, 0.02), (0.20, 0.09, 0.22), 0.012, mat=BLACK)
            with g.at(T(0, 0.032, 0.03)):
                g.lathe([(0, 0), (0.060, 0), (0.070, 0.012), (0.074, 0.06), (0.058, 0.115), (0.056, 0.130)], 28, mat="glass_pane")
                g.lathe([(0, 0.003), (0.066, 0.010), (0.070, 0.045), (0, 0.045)], 28, mat=WOOD)
                g.lathe([(0.057, 0.108), (0.060, 0.108), (0.059, 0.128), (0.050, 0.136), (0, 0.136)], 28, mat=BLACK)
                g.tube(fillet([(0.058, 0.115, 0), (0.115, 0.11, 0), (0.105, 0.03, 0), (0.070, 0.035, 0)], 0.02, 4), 0.006, 8, mat=BLACK)
            g.cyl((0.07, 0.03, 0.128), (0.07, 0.03, 0.131), 0.004, 8, mat="led_amber")
        for k, (x, z) in enumerate(((0.10, 0.05), (0.20, -0.04), (0.29, 0.07))):
            with g.at(T(x, 1.02, z) @ R("y", 70 * k)):
                P.mug(g, ("ceramic_mug", NAVY, CREAM)[k], k == 1, 22)


# ---- what each mission leaves here -----------------------------------------------------------------
PRINTS = ((13.12, 1.66), (13.98, 1.62))                             # on the west wall: -z, height


def prints(g, a, b):
    with g.at(WALL["w"], d=110):
        for k, ((s, y), n) in enumerate(zip(PRINTS, (a, b))):
            with g.at(T(s, y, 0.001) @ R("z", (-1.2, 1.6)[k])):
                P.pinned(g, n, 0.70, 0.875, curl=0.022, pins=((-0.46, 0.475), (0.46, 0.475), (0.46 if k else -0.46, -0.475)), seed=k)
            if k == 0:                                             # a thread from one to the other, a note by it
                P.lead(g, (s + 0.30, y + 0.10, 0.012), ((s + PRINTS[1][0]) / 2, y + 0.02, 0.012), (PRINTS[1][0] - 0.20, y + 0.08, 0.012), r=0.0012, mat="lacing_cord")
                with g.at(T(s + 0.29, y - 0.30, 0.012) @ R("z", 7)):
                    P.pinned(g, "sticky_a", 0.085, 0.085, curl=0.016, pins=())
    g.empty(f"print_{a}", (X0, PRINTS[0][1] + Y0, -PRINTS[0][0]))
    g.empty(f"print_{b}", (X0, PRINTS[1][1] + Y0, -PRINTS[1][0]))


def dress_angola(g):
    top = Y0 + 0.682
    with g.node("dress_angola", (0, 0, 0)):
        prints(g, "river_dry", "river_green")
        with g.at(T(5.42, top, Z0 + 0.22), d=150):                 # jar of red soil
            g.empty("jar_red_soil", (0, 0, 0))
            g.lathe([(0, 0.004), (0.053, 0.004), (0.056, 0.010), (0.056, 0.092), (0.046, 0.100), (0.022, 0.106), (0, 0.108)], 32, mat="soil_red")
            g.lathe([(0, 0), (0.056, 0), (0.060, 0.005), (0.060, 0.135), (0.052, 0.152), (0.047, 0.156), (0.047, 0.166)], 32, mat="glass_pane")
            g.lathe([(0.050, 0.158), (0.052, 0.158), (0.052, 0.180), (0.049, 0.183), (0, 0.183)], 32, mat=SCREW)
            g.quad((-0.030, 0.04, 0.0605), (0.060, 0, 0), (0, 0.040, 0), mat="sheet", uv=P.region("log", (0.05, 0.12, 0.6, 0.35)))
        with g.at(T(5.62, top, Z0 + 0.27), d=150):                 # acacia pods, curled as they dry
            g.empty("acacia_pods", (0, 0, 0))
            r = np.random.default_rng(6)
            for k in range(6):
                t = np.linspace(0, 1, 16)
                turn, rad = r.uniform(2.2, 4.6), r.uniform(0.026, 0.045)
                p = np.stack([rad * np.cos(turn * t), 0.008 + 0.012 * np.sin(t * 7 + k) ** 2 + 0.004 * (k % 3), rad * np.sin(turn * t)], 1) + (0.045 * (k % 3) - 0.04, 0, 0.04 * (k // 3) - 0.02)
                g.tube(p, 0.0058 * (0.35 + 0.65 * np.sin(np.pi * np.clip(t, 0.04, 0.96)) ** 0.4) * (1 + 0.22 * np.sin(t * 38)), 7, mat="cardboard" if k % 2 else WOOD)
        with g.at(T(7.42, top, Z0 + 0.21) @ R("y", -14), d=150):   # rain gauge gone dusty
            g.empty("rain_gauge", (0, 0, 0))
            g.box((0, 0.010, 0), (0.12, 0.020, 0.10), 0.004, mat=WOOD)
            g.box((0, 0.16, -0.030), (0.045, 0.30, 0.012), 0.003, mat=WOOD)
            g.lathe([(0, 0.022), (0.016, 0.022), (0.017, 0.026), (0.017, 0.250), (0.036, 0.285), (0.037, 0.300), (0.034, 0.300), (0.033, 0.287), (0.014, 0.252)], 24, mat="canvas")
            for y in (0.09, 0.21):
                g.lathe([(0.0175, y), (0.0195, y), (0.0195, y + 0.012), (0.0175, y + 0.012)], 20, mat=BRASS)
            for k in range(14):
                g.box((0.024, 0.05 + 0.012 * k, -0.0235), (0.006 if k % 5 else 0.012, 0.0012, 0.001), 0, mat=BLACK)
        with g.at(WALL["n"] @ T(9.24, 1.62, 0), d=130):
            P.pinned(g, "graph", 0.34, 0.255, curl=0.018, seed=2)
            with g.at(T(0.02, -0.33, 0)):
                P.pinned(g, "log_b", 0.22, 0.28, curl=0.022, seed=3)
        tx, ty, tz = TABLE
        with g.at(T(tx - 0.76, ty + 0.0028, tz - 0.05) @ R("y", 86), d=130):
            P.paper(g, "log", 0.21, 0.28, (0, 0, 0), 0, 0.012, seed=5)
            p = np.stack([0.05 * np.cos(np.linspace(0, 3.4, 16)), 0.007 + 0 * np.linspace(0, 1, 16), 0.05 * np.sin(np.linspace(0, 3.4, 16))], 1)
            g.tube(p, 0.0062 * (0.4 + 0.6 * np.sin(np.pi * np.linspace(0.05, 0.95, 16)) ** 0.4), 8, mat=WOOD)


def dress_jeddah(g):
    top = Y0 + 0.682
    with g.node("dress_jeddah", (0, 0, 0)):
        prints(g, "city_coast", "valleys")
        with g.at(T(5.48, top, Z0 + 0.23), d=150):                 # a piece of an old coral-stone wall
            g.empty("coral_stone", (0, 0, 0))
            r = np.random.default_rng(12)
            n, m = 26, 15
            th, ph = np.meshgrid(np.linspace(0, 2 * np.pi, n), np.linspace(-0.5 * np.pi, 0.5 * np.pi, m), indexing="ij")
            d = np.stack([np.cos(ph) * np.cos(th), np.sin(ph), -np.cos(ph) * np.sin(th)], 2)
            q = (np.abs(d) ** 5).sum(2) ** (-1 / 5)                    # nearly a block
            bump = sum(a * np.sin(d @ (k * unit(r.normal(size=3))) + r.random() * 6) for a, k in ((0.05, 5), (0.04, 9), (0.03, 17), (0.025, 26)))
            pit = np.zeros_like(q)
            for _ in range(26):
                pit -= 0.16 * np.exp(-((1 - d @ unit(r.normal(size=3))) / 0.010))
            G = d * (q * (1 + bump) + pit)[..., None] * (0.092, 0.064, 0.070)
            G[-1] = G[0]
            G[..., 1] = np.maximum(G[..., 1] + 0.060, 0.001)
            g.sheet(G, mat="coral_stone")
        with g.at(T(7.45, top, Z0 + 0.215) @ R("x", -14), d=130):   # tide chart, framed, leaning on the wall
            g.empty("tide_chart", (0, 0.13, 0.01))
            g.box((0, 0.13, 0), (0.56, 0.25, 0.012), 0.002, mat=WOOD)
            P.grid(g, np.array([[(-0.262, 0.022, 0.0072), (-0.262, 0.238, 0.0072)], [(0.262, 0.022, 0.0072), (0.262, 0.238, 0.0072)]]), P.region("tide"))
        with g.at(T(5.72, top, Z0 + 0.26) @ R("y", 30), d=150):    # a shell beside it
            t = np.linspace(0, 1, 60)
            a = t * 6 * np.pi
            rad = 0.026 * (1 - t) ** 0.9
            g.tube(np.stack([rad * np.cos(a) + 0.055 * t, 0.018 + rad * np.sin(a) * 0.9 - 0.008 * t, 0 * t], 1), np.maximum(0.0125 * (1 - t) ** 1.0, 0.0008), 9, mat="paper")
        with g.at(WALL["n"] @ T(9.24, 1.56, 0), d=140):            # wall calendar with one date ringed
            g.empty("calendar_ringed", (0, 0, 0))
            g.box((0, 0, 0.003), (0.355, 0.40, 0.006), 0.001, mat="paper")
            with g.at(T(0, 0, 0.0055)):
                P.pinned(g, "calendar", 0.35, 0.394, curl=0.016, pins=((0, 0.485),))
        tx, ty, tz = TABLE
        with g.at(T(tx - 0.76, ty + 0.0028, tz - 0.05) @ R("y", 86), d=130):
            P.paper(g, "tide", 0.34, 0.1275, (0, 0, 0), 0, 0.012, seed=5)
            P.pencil(g, (-0.08, 0.0055, 0.03), (0.02, 0.0055, -0.02), NAVY)


def build_room():
    g = Geo("room", "control")
    for f in (shell, windows, door, table, sun_wall, flights_wall, stations, services, dress_angola, dress_jeddah):
        f(g)
    g.empty("window_pad", (X1, (EAST[2] + EAST[3]) / 2, (EAST[0] + EAST[1]) / 2))
    g.empty("window_hall", ((SOUTH[0] + SOUTH[1]) / 2, (SOUTH[2] + SOUTH[3]) / 2, Z1))
    for i, (b, _) in enumerate(LAMPS):
        g.empty(f"lamp_{i}", b)
    return g
