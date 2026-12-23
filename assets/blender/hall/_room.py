"""The hall's shell: floor, walls, windows, steelwork, roof, crane, services, control-room window, briefing board.
And the sectional door in its own file. Sizes from SITE in web/src/game/core/contracts.ts."""
from __future__ import annotations

import math

import numpy as np

from _kit import (Geo, R, T, V, c_section, catenary, fillet, h_section, l_section, rect, round_rect)

X, Z = 12.0, 8.0                      # inner half sizes
COLS = [-12 + 4.8 * i for i in range(6)]
RIDGE, EAVE = 10.1, 9.5               # underside of the roof sheet
WIN = (7.68, 9.12)                    # high windows
CTRL = ((2.65, 6.95), (7.45, 10.7))   # control-room window, two lights either side of a column
CTRL_Y = (5.0, 6.55)
BEAM_Y, BEAM_Z = (6.72, 7.14), 7.40   # crane runway
CRANE_X, HOIST_Z = 4.6, 1.5
DOOR_W, DOOR_H = 5.0, 6.0
SLATS, SLAT_H = 12, 0.5
DOOR_X = 11.93                        # inner face of the closed door
NAVY, GREY, CRANE = "steel_paint_navy", "steel_paint_grey", "steel_paint_crane"
WALLS = {"n": T(0, 0, -Z), "s": T(0, 0, Z) @ R("y", 180), "w": T(-X, 0, 0) @ R("y", 90), "e": T(X, 0, 0) @ R("y", -90)}
# wall frames: s to the right as you face the wall, y up, n into the room. s = x, -x, -z, z for n, s, w, e.
PENDANTS = [(x, z) for x in (-9.6, -4.8, 0.0, 4.8, 9.6) for z in (-3.6, 3.6)]
LIT = [(-4.8, 3.6), (0.0, -3.6), (9.6, 3.6)]       # none of them right over the crane
PENDANT_Y = 8.32


def roof_y(z):
    return RIDGE - (RIDGE - EAVE) * abs(z) / Z


def axes(x, y, z, o):
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, z, o
    return m


def ribbed(g, s0, s1, y0, y1):
    """Insulated panel: a joint every metre, fine ribs between."""
    pts = []
    for m in range(math.floor(s0), math.ceil(s1)):
        pts += [(m, 0.012), (m + 0.012, 0.012), (m + 0.02, 0)]
        for k in range(5):
            c = m + 0.1 + 0.2 * k
            pts += [(c - 0.028, 0), (c - 0.018, -0.006), (c + 0.018, -0.006), (c + 0.028, 0)]
        pts += [(m + 0.98, 0), (m + 0.988, 0.012)]
    p = np.array(pts)
    p = p[(p[:, 0] > s0 + 1e-4) & (p[:, 0] < s1 - 1e-4)]
    p = np.vstack([(s0, 0), p, (s1, 0)])
    with g.at(axes((1, 0, 0), (0, 0, -1), (0, 1, 0), (0, y0, 0)), mat="wall_panel", d=30):
        g.extrude(p, y1 - y0, caps=(False, False), closed=False)


def window(g, s0, s1, y0, y1, nx, ny, glass, bar=0.028):
    w, h = s1 - s0, y1 - y0
    with g.at(mat=NAVY, d=14):
        f = 0.07
        for y in (y0 + f / 2, y1 - f / 2):
            g.box(((s0 + s1) / 2, y, -0.02), (w, f, 0.11), 0.006)
        for s in (s0 + f / 2, s1 - f / 2):
            g.box((s, (y0 + y1) / 2, -0.02), (f, h - 2 * f, 0.11), 0.006)
        g.box(((s0 + s1) / 2, y0 - 0.02, 0.05), (w + 0.1, 0.03, 0.16), 0.004)
        for i in range(1, nx):
            wide = bar * (2.0 if i % 4 == 0 and nx >= 8 else 1)
            g.box((s0 + w * i / nx, (y0 + y1) / 2, -0.03), (wide, h - 2 * f, 0.05), 0.003)
        for j in range(1, ny):
            g.box(((s0 + s1) / 2, y0 + h * j / ny, -0.03), (w - 2 * f, bar, 0.046), 0.003)
    if glass:
        g.quad((s0 + 0.03, y0 + 0.03, -0.04), (w - 0.06, 0, 0), (0, h - 0.06, 0), mat=glass)


def girt_prof(h, d, t=0.01):
    """Channel with its back to the room and its flanges to the wall."""
    a = h / 2
    p = np.array([(-a, 0.0), (-a + t, 0.0), (-a + t, d - t), (a - t, d - t), (a - t, 0.0), (a, 0.0), (a, d), (-a, d)])
    return p if _ccw(p) else p[::-1]


def _ccw(p):
    q = np.roll(p, -1, 0)
    return (p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]).sum() > 0


def walls(g):
    win = [(a + 0.27, b - 0.27) for a, b in zip(COLS, COLS[1:])]
    for side in "ns":
        with g.at(WALLS[side], d=30):
            g.quad((-X, 0.12, 0.012), (2 * X, 0, 0), (0, 0.93, 0), mat="wall_panel")
            if side == "n":
                a, b = CTRL
                ribbed(g, -X, a[0], 1.05, WIN[0])
                ribbed(g, a[0], b[1], 1.05, CTRL_Y[0])
                ribbed(g, a[0], b[1], CTRL_Y[1], WIN[0])
                ribbed(g, a[1], b[0], *CTRL_Y)
                ribbed(g, b[1], X, 1.05, WIN[0])
            else:
                ribbed(g, -X, X, 1.05, WIN[0])
            ribbed(g, -X, X, WIN[1], EAVE + 0.05)
            edges = [-X] + [e for w in win for e in w] + [X]
            for a, b in zip(edges[::2], edges[1::2]):
                ribbed(g, a, b, *WIN)
            for a, b in win:
                window(g, a, b, *WIN, 12, 3, "glass_frosted")
    with g.at(WALLS["w"], d=30):
        g.quad((-Z, 0.12, 0.012), (2 * Z, 0, 0), (0, 0.93, 0), mat="wall_panel")
        ribbed(g, -Z, Z, 1.05, RIDGE + 0.1)
    with g.at(WALLS["e"], d=30):
        h = DOOR_W / 2
        for a, b in ((-Z, -h), (h, Z)):
            g.quad((a, 0.12, 0.012), (b - a, 0, 0), (0, 0.93, 0), mat="wall_panel")
            ribbed(g, a, b, 1.05, RIDGE + 0.1)
        ribbed(g, -h, h, DOOR_H, RIDGE + 0.1)
        # the opening's reveal, out through the wall
        with g.at(mat="concrete"):
            for sg in (-1, 1):
                g.box((sg * (h + 0.03), DOOR_H / 2, -0.2), (0.06, DOOR_H, 0.36), 0.004)
            g.box((0, DOOR_H + 0.03, -0.2), (DOOR_W + 0.12, 0.06, 0.36), 0.004)
    # concrete upstand all round, and a capping rail where the ribbed panel starts
    for side, L, gap in (("n", X, 0), ("s", X, 0), ("w", Z, 0), ("e", Z, DOOR_W / 2)):
        with g.at(WALLS[side], d=30):
            for a, b in ((-L, -gap), (gap, L)) if gap else ((-L, L),):
                g.box(((a + b) / 2, 0.075, 0.035), (b - a, 0.15, 0.07), 0.008, mat="concrete")
                g.box(((a + b) / 2, 1.06, 0.012), (b - a, 0.05, 0.03), 0.004, mat=NAVY)


def control_room(g):
    """Long window into the control room. The dark box behind is its own node: hide it where the real room stands."""
    with g.at(WALLS["n"]):
        for a, b in CTRL:
            window(g, a, b, *CTRL_Y, 3, 1, None, bar=0.05)
        g.box((6.68, CTRL_Y[0] - 0.09, 0.16), (8.3, 0.05, 0.34), 0.008, mat=GREY)
        with g.node("control_glass", (6.68, 5.78, -0.04)):
            for a, b in CTRL:
                g.quad((a + 0.03, CTRL_Y[0] + 0.03, -0.04), (b - a - 0.06, 0, 0), (0, CTRL_Y[1] - CTRL_Y[0] - 0.06, 0), mat="glass_clear")
        with g.node("control_dark", (6.68, 5.78, -0.6)), g.at(mat="carpet_navy", d=8):
            a, b, y0, y1, n = CTRL[0][0], CTRL[1][1], CTRL_Y[0], CTRL_Y[1], -1.3
            g.quad((a, y0, n), (b - a, 0, 0), (0, y1 - y0, 0))
            g.quad((a, y0, -0.06), (b - a, 0, 0), (0, 0, n + 0.06))
            g.quad((a, y1, n), (b - a, 0, 0), (0, 0, -n - 0.06))
            g.quad((a, y0, -0.06), (0, 0, n + 0.06), (0, y1 - y0, 0))
            g.quad((b, y0, n), (0, 0, -n - 0.06), (0, y1 - y0, 0))
            for s, w in ((3.6, 1.1), (5.3, 0.8), (8.6, 1.3)):   # desk and monitor shapes in the dark
                g.box((s, y0 + 0.05, -0.75), (w, 0.1, 0.5), 0.01, mat="steel_dark")
                g.box((s, y0 + 0.36, -0.7), (0.52, 0.32, 0.03), 0.006, mat="steel_dark")
                g.box((s, y0 + 0.14, -0.7), (0.05, 0.2, 0.03), mat="steel_dark")


def steel(g):
    H = h_section(0.24, 0.30, 0.018, 0.011)
    with g.at(mat=NAVY, d=14):
        for side in "ns":
            with g.at(WALLS[side]):
                for c in COLS:
                    s = max(min(c, X - 0.13), -X + 0.13)
                    g.beam((s, 0.03, 0.17), (s, EAVE - 0.28, 0.17), H, up=(0, 0, 1))
                    g.box((s, 0.015, 0.17), (0.42, 0.03, 0.46), 0.004)
                    for dx in (-0.16, 0.16):
                        for dz in (-0.08, 0.17):
                            g.bolt((s + dx, 0.03, 0.17 + dz), (0, 1, 0), 0.018, 0.03, washer=True)
                    # corbel under the runway beam, with stiffeners
                    y = BEAM_Y[0]
                    prof = np.array([(0.32, y - 0.42), (0.40, y - 0.42), (0.76, y - 0.16), (0.76, y - 0.02), (0.32, y - 0.02)])
                    with g.at(axes((0, 0, 1), (0, 1, 0), (-1, 0, 0), (s + 0.008, 0, 0))):
                        g.extrude(prof, 0.016)
                    g.box((s, y - 0.01, 0.55), (0.24, 0.02, 0.46), 0.003)
                    for yy in (y - 0.40, y - 0.06):
                        for dx in (-0.07, 0.07):
                            g.bolt((s + dx, yy, 0.32), (0, 0, 1), 0.016, 0.02)
                    for yy in (y - 0.44, y + 0.44, 8.6):    # web stiffeners
                        for sd in (-1, 1):
                            g.box((s + sd * 0.0625, yy, 0.17), (0.11, 0.012, 0.262))
                for a, b in zip(COLS, COLS[1:]):
                    p, q = a + (0.25 if a <= -X else 0.13), b - (0.25 if b >= X else 0.13)
                    ys = [1.95, 3.65, 5.35, 6.75] if side == "s" or b < CTRL[0][0] else [1.95, 3.65, 6.75]
                    for y in ys:
                        g.beam((p, y, 0.0), (q, y, 0.0), girt_prof(0.14, 0.15), up=(0, 0, 1))
                # cross-bracing: flat angles bolted to gussets
                for k in {"n": (0, 2), "s": (0, 3)}[side]:
                    a, b = COLS[k] + (0.28 if k == 0 else 0.14), COLS[k + 1] - 0.14
                    y0, y1 = 0.35, BEAM_Y[0] - 0.55
                    for j, (p, q) in enumerate((((a, y0), (b, y1)), ((a, y1), (b, y0)))):
                        n = 0.24 + 0.075 * j
                        g.beam((*p, n), (*q, n), l_section(0.11, 0.07, 0.01), up=(0, 0, 1))
                        for s, y, sg in ((*p, 1), (*q, -1)):
                            up = 1 if y < 2 else -1
                            tri = np.array([(0, -0.12 * up), (0.24 * sg, 0.12 * up), (0, 0.30 * up)])
                            with g.at(T(s, y, n - 0.012)):
                                g.extrude(tri if _ccw(tri) else tri[::-1], 0.012)
                            for t in (0.08, 0.2):
                                g.bolt((s + sg * t, y + up * t * (y1 - y0) / (b - a), n + 0.01), (0, 0, 1), 0.015, 0.018)
                    g.box(((a + b) / 2, (y0 + y1) / 2, 0.275), (0.34, 0.34, 0.012), 0.002)
                # runway beam and rail
                yc, h = sum(BEAM_Y) / 2, BEAM_Y[1] - BEAM_Y[0]
                n = Z - BEAM_Z
                g.beam((-X + 0.02, yc, n), (X - 0.02, yc, n), h_section(0.24, h, 0.022, 0.013))
                g.beam((-X + 0.05, BEAM_Y[1] + 0.03, n), (X - 0.05, BEAM_Y[1] + 0.03, n), h_section(0.055, 0.06, 0.018, 0.02), mat="steel_dark")
                for s in np.arange(-11.4, 11.6, 1.2):
                    for sd in (-1, 1):
                        g.box((s, BEAM_Y[1] + 0.012, n + sd * 0.055), (0.06, 0.024, 0.05), 0.003, mat="steel_dark")
                        g.bolt((s, BEAM_Y[1] + 0.024, n + sd * 0.06), (0, 1, 0), 0.013, 0.02)
                for s in (-X + 0.25, X - 0.25):
                    g.box((s, BEAM_Y[1] + 0.17, n), (0.12, 0.34, 0.16), 0.01)
                    g.cyl((s, BEAM_Y[1] + 0.2, n), (s - math.copysign(0.16, s), BEAM_Y[1] + 0.2, n), 0.05, 12, 0.006, mat="rubber_black")
                g.beam((-X, EAVE - 0.2, 0.12), (X, EAVE - 0.2, 0.12), c_section(0.08, 0.2, 0.01))
        # gable posts and rails
        for side, posts, gap in (("w", (-4.0, 4.0), None), ("e", (-2.68, 2.68), 2.68)):
            with g.at(WALLS[side]):
                for s in posts:
                    g.beam((s, 0.02, 0.15), (s, roof_y(s) - 0.35, 0.15), h_section(0.2, 0.24, 0.015, 0.01), up=(0, 0, 1))
                    g.box((s, 0.012, 0.15), (0.34, 0.024, 0.36), 0.004)
                    for dx in (-0.13, 0.13):
                        g.bolt((s + dx, 0.024, 0.28), (0, 1, 0), 0.017, 0.028, washer=True)
                for y in (1.95, 3.65, 5.35, 7.05, 8.75):
                    if gap and y < DOOR_H:
                        spans = [(-Z + 0.32, -gap - 0.1), (gap + 0.1, Z - 0.32)]
                    else:
                        q = [-Z + 0.32, *posts, Z - 0.32]
                        spans = [(a + (0.1 if a in posts else 0), b - (0.1 if b in posts else 0)) for a, b in zip(q, q[1:])]
                    if side == "w" and y < 2:          # the briefing board hangs here on its own battens
                        spans = [spans[0], spans[2]]
                    for a, b in spans:
                        g.beam((a, y, 0.0), (b, y, 0.0), girt_prof(0.14, 0.15), up=(0, 0, 1))
        with g.at(WALLS["w"]):
            for y in (1.55, 2.45):
                g.beam((-3.9, y, 0.0), (3.9, y, 0.0), girt_prof(0.10, 0.15), up=(0, 0, 1))
        with g.at(WALLS["e"]):   # door lintel
            g.beam((-2.58, DOOR_H + 0.30, 0.03), (2.58, DOOR_H + 0.30, 0.03), rect(0.12, 0.16))


def truss(g, x):
    zs = np.linspace(-7.7, 7.7, 13)
    ch = h_section(0.16, 0.12, 0.012, 0.01)
    yb = 8.62

    def top(z):
        return roof_y(z) - 0.23

    g.beam((x, yb, -7.72), (x, yb, 7.72), ch)
    g.beam((x, top(-7.72), -7.72), (x, top(0), 0), ch)
    g.beam((x, top(0), 0), (x, top(7.72), 7.72), ch)
    web = l_section(0.06, 0.06, 0.008)
    for i, z in enumerate(zs):
        if i % 2 == 0:
            g.beam((x + 0.012, yb, z), (x + 0.012, top(z), z), web, up=(1, 0, 0), caps=(False, False))
        if i < 12:
            a, b = z, zs[i + 1]
            p, q = (yb if i % 2 else top(a), a), (top(b) if i % 2 else yb, b)
            g.beam((x - 0.012, *p), (x - 0.012, *q), web, up=(1, 0, 0), caps=(False, False))
        if 0 < i < 12:                               # gussets
            y, sg = (yb, 1) if i % 2 else (top(z), -1)
            prof = np.array([(-0.17, 0), (0.17, 0), (0.09, 0.2 * sg), (-0.09, 0.2 * sg)])
            with g.at(axes((0, 0, 1), (0, 1, 0), (-1, 0, 0), (x + 0.005, y, z))):
                g.extrude(prof if sg > 0 else prof[::-1], 0.01)


def roof(g):
    p = []                                           # sheet: trapezoid ribs run down the slope
    for x in np.arange(-X, X, 0.25):
        p += [(x, 0), (x + 0.13, 0), (x + 0.155, 0.035), (x + 0.225, 0.035)]
    p = np.array(p + [(X, 0)])
    L = math.hypot(Z, RIDGE - EAVE)
    for sg in (-1, 1):
        d = V(0, (RIDGE - EAVE) / L, sg * -Z / L)      # from the eave up to the ridge
        y = np.cross(d, (1, 0, 0))
        prof = p if y[1] > 0 else (p * (1, -1))[::-1]
        with g.at(axes((1, 0, 0), y, d, (0, EAVE, sg * Z)), mat="wall_panel", d=9):
            g.extrude(prof, L, caps=(False, False), closed=False)
    with g.at(mat=NAVY, d=10):
        for z in (-7.4, -6.0, -4.6, -3.2, -1.8, -0.45, 0.45, 1.8, 3.2, 4.6, 6.0, 7.4):
            g.beam((-X, roof_y(z) - 0.09, z), (X, roof_y(z) - 0.09, z), c_section(0.07, 0.16, 0.008), caps=(False, False))
        for c in COLS:
            truss(g, max(min(c, X - 0.16), -X + 0.16))
        for z in (-4.6, 0.0, 4.6):      # bottom chord ties and sway bracing
            g.beam((-X + 0.1, 8.72, z), (X - 0.1, 8.72, z), l_section(0.08, 0.08, 0.008), caps=(False, False))
        for i, (a, b) in enumerate(zip(COLS, COLS[1:])):
            m = (a + b) / 2
            g.beam((a, 8.7, 0), (m, roof_y(0) - 0.2, 0), l_section(0.06, 0.06, 0.008), caps=(False, False))
            g.beam((m, roof_y(0) - 0.2, 0), (b, 8.7, 0), l_section(0.06, 0.06, 0.008), caps=(False, False))
            if i in (0, 2, 4):          # rod bracing in the roof plane
                for z0, z1 in ((-7.4, -0.45), (0.45, 7.4)):
                    g.cyl((a, roof_y(z0) - 0.19, z0), (b, roof_y(z1) - 0.19, z1), 0.011, 6, caps=(False, False))
                    g.cyl((a, roof_y(z1) - 0.19, z1), (b, roof_y(z0) - 0.19, z0), 0.011, 6, caps=(False, False))


def crane(g):
    x, yb = CRANE_X, BEAM_Y[1] + 0.06
    with g.at(mat=CRANE, d=22):
        y0, y1 = 7.36, 7.92              # box girder, flanges, stiffeners
        g.box((x, (y0 + y1) / 2, 0), (0.30, y1 - y0, 2 * BEAM_Z - 0.6), 0.006)
        g.box((x, y0 - 0.01, 0), (0.42, 0.022, 2 * BEAM_Z - 0.6), 0.003)
        g.box((x, y1 + 0.01, 0), (0.42, 0.022, 2 * BEAM_Z - 0.1), 0.003)
        for z in np.arange(-6.6, 6.7, 1.1):
            for sd in (-1, 1):
                g.box((x + sd * 0.156, (y0 + y1) / 2, z), (0.012, y1 - y0 - 0.05, 0.06), 0.002)
        for sg in (-1, 1):               # end carriages
            z = sg * BEAM_Z
            g.box((x, yb + 0.20, z), (2.3, 0.26, 0.22), 0.012)
            g.box((x, yb + 0.42, z - sg * 0.18), (0.7, 0.24, 0.5), 0.01)
            for dx in (-0.9, 0.9):
                g.cyl((x + dx, yb + 0.11, z - 0.05), (x + dx, yb + 0.11, z + 0.05), 0.11, 20, 0.01, mat="steel_dark")
            for dx in (-1.2, 1.2):
                g.cyl((x + dx * 0.955, yb + 0.2, z), (x + dx * 1.02, yb + 0.2, z), 0.045, 12, 0.01, mat="rubber_black")
            g.box((x + 0.62, yb + 0.44, z), (0.34, 0.2, 0.2), 0.02, mat=GREY)
            g.cyl((x + 0.79, yb + 0.44, z), (x + 1.02, yb + 0.44, z), 0.085, 14, 0.01, mat=GREY)
            for dx in (-0.25, -0.15, 0.15, 0.25):
                for dy in (0.34, 0.5):
                    g.bolt((x + dx, yb + dy, z - sg * 0.43), (0, 0, -sg), 0.014, 0.014)
        xt = x - 0.36                    # festoon: track, loops of cable, trolleys
        g.beam((xt, 7.98, -6.9), (xt, 7.98, 6.9), c_section(0.03, 0.035, 0.004), mat="alu_extrusion")
        for z in np.arange(-6.6, 6.7, 1.65):
            g.box(((x - 0.21 + xt) / 2, 7.965, z), (0.2, 0.02, 0.03), 0.002)
        stops = np.concatenate([np.linspace(-6.8, HOIST_Z - 0.4, 8), [HOIST_Z]])
        for a, b in zip(stops, stops[1:]):
            g.box((xt, 7.94, a), (0.05, 0.05, 0.07), 0.006, mat="rubber_black")
            g.tube(catenary((xt, 7.92, a), (xt, 7.92, b), 0.30 if b - a > 0.6 else 0.12, 11), 0.011, 6, mat="rubber_black", caps=False)
        g.tube(fillet([(xt, 7.92, HOIST_Z), (xt, 7.3, HOIST_Z), (x - 0.2, 7.12, HOIST_Z)], 0.1), 0.011, 6, mat="rubber_black")
        with g.at(T(x, 0, HOIST_Z), d=40):   # hoist under the girder
            g.box((0, 7.02, 0), (0.30, 0.30, 0.62), 0.02)
            g.cyl((0, 7.02, -0.31), (0, 7.02, -0.52), 0.13, 18, 0.015, mat=GREY)
            g.cyl((0, 7.02, 0.31), (0, 7.02, 0.46), 0.14, 18, 0.015, mat=GREY)
            for z in np.linspace(-0.34, -0.5, 7):
                g.cyl((0, 7.02, z - 0.004), (0, 7.02, z + 0.004), 0.138, 18, mat=GREY)
            for sx in (-1, 1):
                g.box((sx * 0.225, 7.26, 0), (0.02, 0.34, 0.44), 0.004, mat="steel_dark")
                for z in (-0.15, 0.15):
                    g.cyl((sx * 0.215, 7.40, z), (sx * 0.165, 7.40, z), 0.045, 14, 0.004, mat="steel_dark")
                    g.bolt((sx * 0.235, 7.40, z), (sx, 0, 0), 0.02, 0.016)
                g.box((sx * 0.19, 7.14, 0), (0.09, 0.04, 0.34), 0.004, mat="steel_dark")
        hook(g, x, HOIST_Z, 6.88, 5.15)
        px, pz = x - 0.5, HOIST_Z + 0.9      # push-button box on its cable
        g.tube(fillet([(x - 0.1, 6.95, HOIST_Z + 0.4), (px, 6.9, pz), (px, 5.6, pz), (px, 1.62, pz)], 0.25), 0.010, 6, mat="rubber_black")
        with g.at(T(px, 1.45, pz), d=60):
            g.box((0, 0, 0), (0.075, 0.30, 0.06), 0.012)
            for i in range(6):
                g.cyl((0, 0.115 - i * 0.043, 0.03), (0, 0.115 - i * 0.043, 0.042), 0.013, 12, 0.003, mat="rubber_black" if i else "steel_screw")
            g.lathe([(0, 0.15), (0.022, 0.15), (0.014, 0.20), (0.012, 0.21), (0, 0.21)], 12, mat="rubber_black")


def hook(g, x, z, ytop, y):
    with g.at(T(x, 0, z), d=50):
        for dx in (-0.035, 0.035):
            g.cyl((dx, y + 0.22, 0), (dx * 0.6, ytop, 0), 0.006, 6, mat="steel_screw", caps=(False, False))
        for dz in (-0.03, 0.03):       # sheave block cheeks
            with g.at(T(0, y + 0.13, dz - 0.007)):
                g.extrude(round_rect(0.17, 0.26, 0.05, 4), 0.014, 0, 0.003, smooth=False, mat=CRANE)
            for w in (-0.05, 0.02):    # warning bars, plain
                g.box((0, y + 0.13 + w, dz * 1.27), (0.15, 0.028, 0.002), mat="rubber_black")
        g.cyl((0, y + 0.17, -0.022), (0, y + 0.17, 0.022), 0.07, 18, 0.006, mat="steel_dark")
        g.cyl((0, y + 0.02, 0), (0, y - 0.09, 0), 0.022, 12, 0.003, mat="steel_dark")
        a = np.radians(np.linspace(90, -180, 16))
        pts = np.stack([0.055 * np.cos(a), y - 0.15 + 0.055 * np.sin(a), 0 * a], 1)
        g.tube(pts, np.interp(np.arange(16), [0, 5, 10, 15], [0.017, 0.022, 0.018, 0.008]), 8, mat="steel_dark")
        g.beam((0.012, y - 0.09, 0.0), (-0.055, y - 0.145, 0), rect(0.012, 0.004), up=(0, 0, 1), mat="steel_screw")


def pendants(g):
    for x, z in PENDANTS:
        lit = (x, z) in LIT
        top = roof_y(z) - 0.17 - PENDANT_Y
        with g.at(T(x, PENDANT_Y, z), d=40):
            g.cyl((0, 0.40, 0), (0, top, 0), 0.007, 6, mat="steel_dark", caps=(False, False))
            g.beam((0, top, -0.75), (0, top, 0.75), rect(0.05, 0.03), mat="steel_dark")
            g.lathe([(0, 0.18), (0.055, 0.18), (0.075, 0.21), (0.075, 0.33), (0.04, 0.38), (0.012, 0.41), (0, 0.41)], 16, mat="steel_dark")
            g.lathe([(0.225, 0.0), (0.232, 0.004), (0.222, 0.03), (0.17, 0.10), (0.10, 0.155), (0.06, 0.19), (0.055, 0.185), (0.095, 0.15), (0.165, 0.094), (0.214, 0.028), (0.225, 0.0)], 24, mat="lamp_enamel")
            a = np.radians(np.linspace(-90, 60, 7))
            g.lathe([(0.045 * math.cos(t), 0.075 + 0.045 * math.sin(t)) for t in a] + [(0.02, 0.15), (0.02, 0.2)], 14, 60, mat="light_panel" if lit else "glass_clear")
        if lit:
            g.empty(f"pendant_{LIT.index((x, z)) + 1}", (x, PENDANT_Y + 0.075, z))


def services(g):
    def pipe(pts, r, m=GREY, seg=8, f=0.15):
        g.tube(fillet(pts, f), r, seg, mat=m)

    with g.at(d=12):
        for i, (z, r) in enumerate(((-2.2, 0.045), (-2.36, 0.03), (-2.48, 0.022))):     # pipe run under the truss chords
            pipe([(-11.7, 8.5, z), (7.0 + 0.4 * i, 8.5, z), (7.0 + 0.4 * i, 8.5, -7.45)], r)
        for x in COLS[1:-1]:
            g.box((x, 8.50, -2.34), (0.05, 0.012, 0.5), mat="steel_dark")
        pipe([(-11.6, 8.46, 5.4), (11.5, 8.46, 5.4)], 0.055, "alu_extrusion", 10)           # sprinkler main and drops
        for x in np.arange(-10.5, 11, 3.0):
            g.cyl((x, 8.40, 5.4), (x, 8.24, 5.4), 0.012, 6, mat="alu_extrusion")
            g.cyl((x, 8.25, 5.4), (x, 8.24, 5.4), 0.03, 8, mat="brass")
        g.cyl((-11.5, 8.28, -6.4), (-1.6, 8.28, -6.4), 0.2, 20, 0.01, mat="alu_extrusion")  # spiral duct
        for x in np.linspace(-11.2, -1.8, 20):
            g.cyl((x - 0.006, 8.28, -6.4), (x + 0.006, 8.28, -6.4), 0.206, 20, mat="alu_extrusion")
        for x in (-9.9, -5.1):
            for dz in (-0.21, 0.21):
                g.cyl((x, 8.28, -6.4 + dz), (x, 9.45, -6.4 + dz), 0.005, 5, mat="steel_dark", caps=(False, False))
        for x in (-8.4, -3.6):
            g.box((x, 8.06, -6.4), (0.5, 0.14, 0.26), 0.01, mat="alu_extrusion")
            for k in range(6):
                g.box((x - 0.2 + 0.08 * k, 7.985, -6.4), (0.012, 0.02, 0.24), mat="steel_dark")
    with g.at(WALLS["n"], d=30):     # conduits, boxes and switchgear on the walls
        for s in (-6.85, -2.05, 1.95):
            pipe([(s, 1.55, 0.20), (s, 6.5, 0.20)], 0.013, "alu_extrusion", 6)
            g.box((s, 1.42, 0.19), (0.16, 0.24, 0.10), 0.01)
            g.box((s, 1.40, 0.245), (0.05, 0.08, 0.012), 0.003, mat="chip_black")
            for y in (2.6, 4.2, 5.9):
                g.box((s, y, 0.18), (0.06, 0.02, 0.06), mat="steel_screw")
        for n in (0.36, 0.60):       # cable ladder, on brackets off the columns
            g.beam((-11.7, 4.5, n), (2.1, 4.5, n), rect(0.016, 0.06))
        for s in np.arange(-11.5, 2.1, 0.45):
            g.box((s, 4.485, 0.48), (0.02, 0.014, 0.24))
        for c in COLS[:4]:
            g.box((max(c, -11.87), 4.45, 0.49), (0.05, 0.04, 0.34), 0.004, mat="steel_dark")
        for k, r in enumerate((0.014, 0.010, 0.016, 0.009, 0.012)):
            pts = [(-11.7 + 1.38 * i, 4.494 + r, 0.40 + 0.04 * k + 0.008 * math.sin(i * 1.7 + k)) for i in range(11)]
            g.tube(pts, r, 6, mat="rubber_black" if k % 3 else GREY)
        for s, w, h in ((0.55, 0.8, 1.9), (1.32, 0.62, 1.9)):      # switchgear
            g.box((s, h / 2 + 0.08, 0.36), (w, h, 0.42), 0.012)
            g.box((s, 0.04, 0.36), (w - 0.06, 0.08, 0.36), mat="steel_dark")
            g.box((s, h / 2 + 0.10, 0.575), (w - 0.07, h - 0.12, 0.014), 0.005)
            g.box((s + w / 2 - 0.09, 1.1, 0.592), (0.03, 0.16, 0.025), 0.006, mat="steel_dark")
            for k in range(7):
                g.box((s, 0.34 + 0.028 * k, 0.585), (w * 0.55, 0.012, 0.01), mat="steel_dark")
            for k, led in enumerate(("led_green", "led_amber", "led_green")):
                c = s - 0.12 + 0.06 * k
                g.cyl((c, 1.72, 0.58), (c, 1.72, 0.592), 0.014, 12, 0.002, mat="steel_screw")
                g.cyl((c, 1.72, 0.59), (c, 1.72, 0.600), 0.009, 10, 0.003, mat=led if (s < 1 or k == 0) else "chip_black")
            pipe([(s, 1.95, 0.40), (s, 4.5, 0.40)], 0.03, "alu_extrusion")
        s = 9.0                      # way out to the stairs: steel door, no words on it
        g.box((s, 1.06, 0.075), (1.16, 2.18, 0.13), 0.006, mat=NAVY)
        g.box((s, 1.03, 0.148), (0.98, 2.04, 0.03), 0.006)
        g.box((s, 1.62, 0.165), (0.30, 0.50, 0.012), 0.004, mat=NAVY)
        g.quad((s - 0.12, 1.40, 0.1725), (0.24, 0, 0), (0, 0.44, 0), mat="glass_lens")
        g.box((s, 0.16, 0.166), (0.92, 0.24, 0.006), 0.002, mat="alu_brushed")
        for y in (0.35, 1.05, 1.8):
            g.cyl((s - 0.5, y - 0.05, 0.165), (s - 0.5, y + 0.05, 0.165), 0.012, 8, mat="steel_screw")
        g.box((s + 0.41, 1.02, 0.168), (0.05, 0.2, 0.012), 0.004, mat="steel_screw")
        g.tube(fillet([(s + 0.41, 1.05, 0.17), (s + 0.41, 1.05, 0.225), (s + 0.29, 1.05, 0.225)], 0.02), 0.010, 8, mat="steel_screw")
        g.box((s, 2.38, 0.10), (0.42, 0.17, 0.10), 0.012, mat="plastic_white")
        g.quad((s - 0.18, 2.31, 0.1515), (0.36, 0, 0), (0, 0.13, 0), mat="led_green")
    with g.at(WALLS["s"], d=30):
        for s in (-6.8, 2.1, 6.9):
            pipe([(s, 1.35, 0.20), (s, 6.5, 0.20)], 0.013, "alu_extrusion", 6)
            g.box((s, 1.24, 0.19), (0.13, 0.2, 0.09), 0.01)
    with g.at(WALLS["e"], d=30):     # door control and a rain-water pipe
        g.box((3.1, 1.42, 0.17), (0.17, 0.34, 0.11), 0.012)
        for k, m in enumerate(("led_green", "chip_black", "steel_screw")):
            g.cyl((3.1, 1.52 - 0.09 * k, 0.225), (3.1, 1.52 - 0.09 * k, 0.243), 0.022, 14, 0.004, mat=m)
        pipe([(3.1, 1.6, 0.17), (3.1, 6.7, 0.17)], 0.013, "alu_extrusion", 6)
        g.tube(fillet([(-4.9, 0.2, 0.22), (-4.9, 6.4, 0.22), (-7.6, 6.4, 0.22)], 0.2), 0.05, 10)
        for y in (1.2, 3.2, 5.2):
            g.box((-4.9, y, 0.2), (0.14, 0.03, 0.12), 0.003, mat="steel_dark")


def floor(g):
    with g.at(mat="floor_epoxy", d=62):
        g.quad((-X, 0, Z), (2 * X, 0, 0), (0, 0, -2 * Z), uv=(-X, -Z, X, Z))
        g.quad((X, 0, DOOR_W / 2), (0.38, 0, 0), (0, 0, -DOOR_W), mat="concrete")

    def strip(p, q, w, mat, y=0.001):
        p, q = V(p[0], y, p[1]), V(q[0], y, q[1])
        n = np.cross(V(0, 1, 0), (q - p) / np.linalg.norm(q - p)) * w
        g.quad(p - n / 2, q - p, n, mat=mat)

    with g.at(d=62):
        for x in (-6.0, 0.0, 6.0):       # saw-cut joints
            strip((x, -7.9), (x, 7.9), 0.006, "rubber_black")
        for z in (-4.0, 4.0):
            strip((-11.9, z), (11.9, z), 0.006, "rubber_black")
        y, w = "line_yellow", 0.10
        strip((-11.6, -5.15), (11.0, -5.15), w, y)
        strip((-11.6, 3.55), (-6.2, 3.55), w * 0.9, "line_grey")       # nothing more on the north side: it sits behind the satellite
        strip((-11.6, 4.75), (11.0, 4.75), w, y)
        for a, b in (((-5.05, 2.55), (1.05, 2.55)), ((-5.0, -2.45), (-5.0, 2.5)), ((1.0, -2.45), (1.0, 2.5))):
            strip(a, b, w, y)
        for a, b in (((9.95, -2.75), (9.95, 2.75)), ((11.35, -2.75), (11.35, 2.75)), ((10.0, -2.7), (11.3, -2.7)), ((10.0, 2.7), (11.3, 2.7))):
            strip(a, b, w, y)            # keep-clear box inside the door
        for z in np.arange(-2.6, 1.6, 0.62):
            strip((10.02, z), (11.28, z + 1.05), 0.09, y)
        strip((6.0, 2.95), (9.9, 2.95), w * 0.9, "line_grey")

    for cx, cz, a, b in ((-6.9, 0.6, 1.1, 0.75), (3.4, 3.4, 1.3, 0.85), (7.8, -1.2, 0.8, 0.8)):   # floor hatches
        with g.at(T(cx, 0, cz), mat="steel_dark", d=70):
            f = 0.05
            for sx in (-1, 1):
                g.box((sx * (a + f) / 2, 0.002, 0), (f, 0.008, b + 2 * f), 0.002)
                g.box((0, 0.002, sx * (b + f) / 2), (a, 0.008, f), 0.002)
            g.quad((-a / 2, 0.003, b / 2), (a, 0, 0), (0, 0, -b))
            nx, nz = int(a / 0.055), int(b / 0.055)
            P, N, F = [], [], []
            for i in range(nx):          # raised tread
                for j in range(nz):
                    x, z = (i + 0.5) * a / nx - a / 2, (j + 0.5) * b / nz - b / 2
                    if (abs(x) < 0.1 and abs(z) < 0.06) or (abs(abs(x) - a / 2 + 0.09) < 0.04 and abs(abs(z) - b / 2 + 0.09) < 0.04):
                        continue
                    r = math.radians(45 if (i + j) % 2 else -45)
                    c, s, k = math.cos(r), math.sin(r), len(P)
                    for u, v, h in ((-0.019, 0, 0.003), (0, 0.006, 0.003), (0.019, 0, 0.003), (0, -0.006, 0.003), (0, 0, 0.006)):
                        P.append((x + u * c + v * s, h, z - u * s + v * c))
                        N.append(np.array((u * 14 * c + v * 60 * s, 1.0, -u * 14 * s + v * 60 * c)))
                    F += [(k + p, k + (p + 1) % 4, k + 4) for p in range(4)]
            U = np.array(P)[:, [0, 2]] * (1, -1) + (a / 2, b / 2)
            g.add(P, N, F, U, U, g.chart(a, b))
            for sx in (-1, 1):
                for sz in (-1, 1):
                    g.bolt((sx * (a / 2 - 0.09), 0.003, sz * (b / 2 - 0.09)), (0, 1, 0), 0.014, 0.003, 10)
            g.quad((-0.075, 0.0045, 0.035), (0.15, 0, 0), (0, 0, -0.07), mat="rubber_black")
            g.cyl((-0.06, 0.006, 0), (0.06, 0.006, 0), 0.005, 8, mat="steel_screw")

    for z in (-2.98, 2.98):              # bollards
        with g.at(T(11.1, 0, z), d=60):
            g.lathe([(0, 0), (0.13, 0), (0.13, 0.012), (0.075, 0.016), (0.07, 0.02), (0.07, 1.0), (0.062, 1.045), (0.035, 1.072), (0, 1.08)], 20, mat="line_yellow")
            for h in (0.78, 0.92):
                g.lathe([(0.0708, h), (0.0708, h + 0.06)], 20, mat="rubber_black")
            for k in range(4):
                a = math.radians(45 + 90 * k)
                g.bolt((0.105 * math.cos(a), 0.012, 0.105 * math.sin(a)), (0, 1, 0), 0.011, 0.014, washer=True)


def board(g):
    """Briefing board and the wall screen, on the west wall. Its face is at x = -11.8."""
    with g.at(WALLS["w"], d=70):
        w, h, y, n = 2.4, 1.3, 2.0, 0.20
        g.box((0, y, n - 0.026), (w, h, 0.04), mat="cork")
        f, yt = 0.035, y + h / 2
        for sy in (-1, 1):
            g.box((0, y + sy * (h / 2 + f / 2 - 0.004), n - 0.018), (w + 2 * f, f, 0.056), 0.006, mat="brass")
            g.box((sy * (w / 2 + f / 2 - 0.004), y, n - 0.018), (f, h, 0.056), 0.006, mat="brass")
        g.box((0, y - h / 2 - 0.05, n + 0.02), (1.6, 0.014, 0.10), 0.004, mat="wood_dark")       # ledge
        g.box((0, y - h / 2 - 0.036, n + 0.065), (1.6, 0.016, 0.010), 0.003, mat="brass")
        for k, (s, yy) in enumerate(((-0.86, 2.12), (-0.40, 2.20), (0.0, 1.96), (0.40, 2.20), (0.86, 2.12))):
            g.empty(f"card_{k + 1}", (s, yy, n - 0.003))
            g.bolt((s, yy + 0.20, n - 0.006), (0, 0, 1), 0.006, 0.010, 10, mat="brass")
        for s, yy in ((-1.08, 1.5), (-1.04, 1.47), (-1.1, 1.43), (1.05, 1.46), (1.1, 1.5)):
            g.bolt((s, yy, n - 0.006), (0, 0, 1), 0.005, 0.009, 10, mat="brass")
        g.tube(fillet([(0, yt + 0.02, n - 0.02), (0, yt + 0.22, n + 0.02), (0, yt + 0.24, n + 0.20)], 0.06), 0.008, 8, mat="brass")
        g.cyl((-0.35, yt + 0.235, n + 0.2), (0.35, yt + 0.235, n + 0.2), 0.024, 14, 0.005, mat="brass")      # picture lamp, unlit
        s, yy, sw = 2.55, 2.05, 1.7      # screen, 16:9
        sh = sw * 9 / 16
        g.box((s, yy, 0.205), (sw + 0.05, sh + 0.05, 0.05), 0.008, mat="chip_black")
        g.box((s, yy, 0.165), (0.5, 0.4, 0.04), 0.004, mat="steel_dark")
        c = (s + sw / 2 - 0.05, yy - sh / 2 - 0.0125)
        g.cyl((*c, 0.229), (*c, 0.2315), 0.003, 8, mat="led_blue")
        g.tube(fillet([(s, yy - 0.3, 0.17), (s, 1.12, 0.17), (s + 0.3, 1.0, 0.06), (s + 0.3, 0.42, 0.05)], 0.05), 0.007, 6, mat="rubber_black")
        g.box((s + 0.3, 0.38, 0.04), (0.09, 0.09, 0.05), 0.006, mat="plastic_white")
        with g.node("wall_screen", (s, yy, 0.2308)):
            g.quad((s - sw / 2, yy - sh / 2, 0.2308), (sw, 0, 0), (0, sh, 0), mat="screen", uv=(0, 0, 1, 1))


def build_room():
    g = Geo("room", "room")
    for f in (floor, walls, control_room, steel, roof, crane, pendants, services, board):
        f(g)
    return g


# ---- the door ------------------------------------------------------------------------------------
TRACK = fillet([(DOOR_X, 0, 0), (DOOR_X, 6.62, 0), (5.35, 6.62, 0)], 0.45, 10)[:, :2]


def build_door():
    g = Geo("door", "room")
    g.empty("door", (0, 0, 0))
    W, t = DOOR_W + 0.06, 0.045
    # one section seen from its end: x out of the door, y up, inner face at x = 0
    prof = [(0.0, -SLAT_H + 0.004)]
    for c in (-0.375, -0.25, -0.125):
        prof += [(0, c - 0.02), (0.008, c - 0.012), (0.008, c + 0.012), (0, c + 0.02)]
    prof = np.array(prof + [(0.0, -0.022), (0.010, -0.008), (0.010, -0.003), (t, -0.003), (t, -SLAT_H + 0.004)])
    prof = prof if _ccw(prof) else prof[::-1]
    for i in range(SLATS):
        y, yr = SLAT_H * (i + 1), 0.0 if i < SLATS - 1 else -0.04
        with g.node(f"door_slat_{i:02d}", (DOOR_X, y, 0), "door"), g.at(T(DOOR_X, y, 0), mat="door_panel", d=34):
            with g.at(T(0, 0, -W / 2)):
                g.extrude(prof, W)
            if i < SLATS - 1:
                for z in np.linspace(-W / 2 + 0.12, W / 2 - 0.12, 5):        # hinges across the joint
                    g.box((-0.004, 0.0, z), (0.010, 0.09, 0.07), 0.003)
                    g.cyl((-0.012, 0.0, z - 0.04), (-0.012, 0.0, z + 0.04), 0.008, 8)
            for sg in (-1, 1):                                              # rollers into the track
                g.cyl((-0.02, yr, sg * (W / 2 - 0.05)), (-0.02, yr, sg * (W / 2 + 0.05)), 0.007, 8)
                g.cyl((-0.02, yr, sg * (W / 2 + 0.03)), (-0.02, yr, sg * (W / 2 + 0.05)), 0.021, 12)
            if i == 0:
                g.box((0.02, -SLAT_H + 0.05, 0), (0.06, 0.07, W), 0.004, mat="alu_extrusion")
                g.box((0.022, -SLAT_H + 0.010, 0), (0.05, 0.02, W), 0.006, mat="rubber_black")
                g.tube(fillet([(-0.005, -0.33, -0.12), (-0.075, -0.33, -0.12), (-0.075, -0.33, 0.12), (-0.005, -0.33, 0.12)], 0.02), 0.009, 8, mat="alu_extrusion")
    with g.at(mat="steel_dark", d=20):
        tr = np.column_stack([TRACK - (0.02, 0), np.zeros(len(TRACK))])
        for sg in (-1, 1):
            z = sg * (W / 2 + 0.065)
            p = c_section(0.05, 0.062, 0.004)          # open towards the door
            p = p if sg < 0 else (p * (-1, 1))[::-1]
            for a, b in zip(tr, tr[1:]):
                u = (b - a) / np.linalg.norm(b - a)
                m = axes((0, 0, 1), np.cross(u, (0, 0, 1)), u, (*(a - u * 0.004)[:2], z))
                with g.at(m):
                    g.extrude(p, float(np.linalg.norm(b - a)) + 0.008)
            for y in np.arange(0.5, 6.1, 0.9):
                g.box((DOOR_X + 0.025, y, z), (0.07, 0.05, 0.04), 0.003)
            for x in (10.2, 7.2, 5.5):                  # hangers for the level part
                g.cyl((x, 6.65, z), (x, 8.56 if x == 7.2 else roof_y(z) - 0.17, z), 0.008, 6, caps=(False, False))
                g.box((x, 6.67, z), (0.05, 0.05, 0.08), 0.004)
        g.box((5.40, 6.62, 0), (0.05, 0.07, W + 0.2), 0.004)
        x, y = 11.74, 7.02                               # torsion shaft with springs, cable drums, motor
        g.cyl((x, y, -2.85), (x, y, 2.98), 0.014, 10, mat="steel_screw")
        for a, b in ((-1.9, -0.35), (0.35, 1.9)):
            g.cyl((x, y, a), (x, y, b), 0.045, 14, 0.004)
            for z in np.arange(a + 0.03, b, 0.05):
                g.cyl((x, y, z - 0.009), (x, y, z + 0.009), 0.051, 12)
        for z in (-2.62, 2.62):
            g.cyl((x, y, z - 0.05), (x, y, z + 0.05), 0.09, 18, 0.01, mat="alu_machined")
        for z in (-2.2, 0.0, 2.2):
            g.box((x + 0.09, y, z), (0.2, 0.09, 0.012), 0.002)
            g.cyl((x, y, z - 0.02), (x, y, z + 0.02), 0.035, 12, 0.004)
        g.box((x, y - 0.02, 3.1), (0.2, 0.28, 0.22), 0.015, mat=GREY)
        g.box((x + 0.17, y - 0.02, 3.1), (0.18, 0.2, 0.06), 0.004)
        g.cyl((x, y - 0.16, 3.1), (x, y - 0.46, 3.1), 0.08, 16, 0.012, mat=GREY)
        for k in range(8):
            g.cyl((x, y - 0.2 - 0.03 * k, 3.1), (x, y - 0.208 - 0.03 * k, 3.1), 0.088, 16, mat=GREY)
        g.tube(fillet([(x - 0.06, y - 0.1, 3.23), (x - 0.06, 1.2, 3.23), (x - 0.0, 1.1, 3.23), (x - 0.0, y - 0.1, 3.23)], 0.03), 0.004, 5, mat="steel_screw")
    return g
