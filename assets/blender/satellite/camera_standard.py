"""The camera: the part the player lifts and seats. Local axes: +y out of the end of the satellite, origin on the flange."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _kit import *  # noqa: F401,F403,E402
from _layout import *  # noqa: F401,F403,E402

begin()
c = Node("camera_standard")
add = c.add


def ay(y):
    return frame((0, y, 0), (0, 1, 0), (0, 0, 1))


UP = ay(0)
SEG = 84

# --- flange with four corner tabs
add("alu_machined", plate(round_poly(cut_square(83, 83, 5), 2.5), [circle(28, 48)] + [(circle(1.3, 12, (a * 37, b * 12)), 0.3) for a in (-1, 1) for b in (-1, 1)], 0, 2.2, 0.35, dens=7), T=UP)
for i, (x, z) in enumerate([(-36.4, -36.4), (36.4, -36.4), (36.4, 36.4), (-36.4, 36.4)]):
    add("alu_machined", plate(rrect(11, 11, 2.2), [circle(2.0, 16)], 2.0, 4.0, 0.4), T=frame((x, 0, z), (0, 1, 0)))
    s = Node(f"screw_{i + 1}", c, move(x, 4.0, z))
    s.add("steel_screw", cap_screw((0, 0, 0), (0, 1, 0), 2.7, 2.9, n=28), put(lathe([(0, -7), (1.2, -7), (1.5, -6.4), (1.5, 0.5)], 12, 0.2), UP))

# --- kapton collar round the barrel, pulled by the tabs
add("kapton_gold", foil(70, 70, 41, 1.1, 1.0, hold=1.6, outline=[round_poly(cut_square(69, 69, 13), 3), circle(32.4, 72)],
                       cap=lambda p: 0.25 + np.maximum(0, np.hypot(p[..., 0], p[..., 1]) - 33.4) * 0.7), T=ay(2.25))
for a, (px, pz, t) in enumerate(((0, -33.4, 4), (32.8, 2, 93), (-3, 33.2, -3))):  # strips of tape hold its edge
    add("kapton_gold", foil(17, 7, 50 + a, 0.12, 1.6), T=frame((px, 2.75, pz), (0, 1, 0), (0, 0, 1), turn=t))

# --- barrel, outside then down the bore with baffle rings
out = [(33.2, 2.6), (33.2, 4.0), (30.4, 4.6), (30.4, 6.6), (29.6, 7.0), (29.6, 9.4), (30.8, 9.8), (30.8, 12.4), (29.2, 13.0), (28.0, 13.0), (27.6, 12.2)]
bore, r, y = [], 27.2, 12.0
for k in range(6):  # filter thread, then steps
    bore += [(r, y), (r - 0.45, y - 0.25), (r, y - 0.5)]
    y -= 0.55
bore += [(26.6, 8.4), (24.6, 8.0), (24.6, 5.4)]
add("anodised_black", lathe(out + bore, SEG, 0.22), T=UP)
inner, r, y = [], 23.8, 2.2
for k in range(6):  # anti-reflection rings closing in on the second element
    inner += [(r, y), (r - 1.1, y - 0.35), (r - 0.85, y - 1.25)]
    r, y = r - 0.85, y - 1.3
add("anodised_black", lathe([(24.6, 5.4), (24.6, 2.4), *inner, (18.4, y), (17.6, y - 0.4), (17.6, y - 3)], SEG, 0.12), T=UP)
add("alu_machined", lathe([(24.62, 5.9), (23.4, 5.9), (23.0, 5.2)], SEG, 0.2), T=UP)  # bright retaining ring


def dome(r, sag, n=12):
    R = (r * r + sag * sag) / (2 * sag)
    return [(r * math.cos(t), math.sqrt(R * R - (r * math.cos(t)) ** 2) - (R - sag)) for t in np.linspace(0, math.pi / 2, n)]


add("glass_clear", lathe(dome(23.7, 3.6), SEG, 0), T=ay(3.4))
add("glass_lens", lathe(dome(18.4, 4.2), 72, 0), T=ay(y + 0.6))
add("alu_machined", lathe([(19.2, -0.2), (18.9, 0.6), (18.0, 0.6)], 72, 0.1), T=ay(y + 0.5))

# --- behind the flange: barrel, clamp, focus ring with its lock screws
add("anodised_black", lathe([(24, -39), (28.6, -39), (28.6, -33.4), (29.6, -32.8), (29.6, -30.4), (28.2, -30), (28.2, -26.6), (28.2, -14), (29.8, -13), (29.8, -10.6),
                             (28.6, -10), (28.6, -6.4), (30.6, -5.2), (31.6, -3.0), (31.6, 0.1)], SEG, 0.3), T=UP)
k = 72
kn = np.array([(math.cos(t) * R, math.sin(t) * R) for i in range(k) for o, R in ((0, 31.2), (0.22, 32.0), (0.5, 32.0), (0.72, 31.2)) for t in [2 * math.pi * (i + o) / k]])
add("anodised_black", plate(kn, [circle(28, 60)], -23.4, -16.4, 0.5), T=UP)
for a in range(3):
    ang = math.radians(38 + 120 * a)
    d = np.array([math.cos(ang), 0, math.sin(ang)])
    add("alu_machined", cap_screw(d * 28.0 + (0, -28.2, 0), d, 1.5, 2.4, washer=False), cap_screw(d * 31.7 + (0, -19.9, 0), d, 1.3, 0.9, washer=False))
# split clamp ring in bright metal with one pinch bolt
t = np.linspace(math.radians(4), math.radians(356), 90)
cl = np.concatenate([np.stack([np.cos(t), np.sin(t)], 1) * 31.4, np.stack([np.cos(t), np.sin(t)], 1)[::-1] * 28.0])
add("alu_machined", plate(cl, [], -12.8, -10.8, 0.3), T=UP)
for s in (-1, 1):
    add("alu_machined", rbox((31.0, -11.8, s * 3.0), (3.6, 4.4, 2.4), 0.4))
add("alu_machined", cap_screw((31.2, -11.8, 4.2), (0, 0, 1), 1.2, 1.4, washer=False))

# --- electronics housing, 64 x 64, with cooling fins, a bright rear lid and the kapton sleeve
B = 64.0
add("anodised_black", plate(rrect(B, B, 5), [], -78, -42, 0.7), plate(rrect(B - 6, B - 6, 6), [], -42.2, -38.6, 0.8), T=UP)
for s in (-1, 1):
    for q in (-1, 1):
        add("anodised_black", rbox((s * 24, -40.6, q * 24), (9, 3.4, 9), 0.7))
        add("alu_machined", cap_screw((s * 24, -38.9, q * 24), (0, 1, 0), 1.9, 1.7))
    for k in range(5):
        add("anodised_black", rbox((s * 32.1, -69.0 - k * 2.0, 0), (1.5, 0.9, 46), 0.25))

rad = 5.0
per = 4 * (B - 2 * rad) + 2 * math.pi * rad


def wrap(p):
    """Perimeter of the housing (x of the sheet) and height (y of the sheet) to a place on it."""
    s = (p[..., 0] + per / 2) % per
    st, ar = B - 2 * rad, math.pi / 2 * rad
    side = np.minimum((s // (st + ar)).astype(int), 3)
    t = s - side * (st + ar)
    line = t < st
    a = np.where(line, 0, (t - st) / rad)
    x = np.where(line, t - st / 2, st / 2 + rad * np.sin(a))
    zz = np.where(line, st / 2 + rad, st / 2 + rad * np.cos(a))
    nx, nz = np.sin(a), np.cos(a)
    cs, sn = np.cos(side * math.pi / 2), np.sin(side * math.pi / 2)
    return np.stack([x * cs + zz * sn, p[..., 1], -x * sn + zz * cs], -1), np.stack([nx * cs + nz * sn, np.zeros_like(nx), -nx * sn + nz * cs], -1)


ank = [(-per / 2 + (i + 0.5) * per / 4 + o, s * 12) for i in range(4) for o in (-27, 27) for s in (-1, 1)]
add("kapton_gold", put(foil(per, 23, 47, 1.0, 1.35, hold=1.4, anchors=ank, surface=wrap, period=True, cap=lambda p: 1.75), move(0, -55, 0)))
for x0, seed in ((-70, 61), (14, 62)):  # tape over the edge of the sleeve
    add("kapton_gold", put(foil(20, 8, seed, 0.1, 1.6, surface=lambda p, x0=x0: wrap(p + (x0, 0))), move(0, -66.4, 0)))

lid = [(a * 26, b * 26) for a in (-1, 1) for b in (-1, 1)] + [(0, 26), (0, -26), (26, 0), (-26, 0)]
DN = frame((0, -78, 0), (0, -1, 0), (0, 0, 1))


def dn(u, v, w):
    return on(DN, u, v, w)


add("alu_machined", plate(round_poly(cut_square(59, 59, 6), 2), screw_holes(lid, 1.6) + [rrect(27, 9.5, 1.5, (0, 12))], 0, 1.8, 0.35, dens=8), T=DN)
for u, v in lid:
    add("alu_machined", csk(dn(u, v, 1.8), (0, -1, 0), 1.6))
# etched tag
add("alu_machined", plate(rrect(26, 10, 1), [], 1.8, 2.2, 0.12), T=DN @ move(8, -13))
g = np.random.default_rng(4)
x = -10
while x < 9:
    b = g.uniform(0.3, 1.0)
    add("anodised_black", rbox((8 + x + b / 2, -11.8, 2.2), (b, 4, 0.06), 0.01), T=DN)
    x += b + g.uniform(0.35, 0.8)
add("anodised_black", rbox((4, -15.8, 2.2), (12, 0.5, 0.06), 0.01), T=DN)
# connector and pigtail
add("anodised_black", plate(rrect(26.6, 9.1, 1.4, (0, 12)), z0=-2, z1=2.4, ch=0.3), rbox((0, 12, 4.2), (21, 6.4, 4.2), 0.6), T=DN)
for a in (-1, 1):
    add("alu_machined", hexnut(dn(a * 11.9, 12, 2.4), (0, -1, 0), 1.3, 2.6))
gp, C, R = bundle([dn(-7, 12, 5.5), (-9, -86.3, 15), (-13, -86.8, 19), (-20, -86.4, 22), (-24, -85.6, 25)], 7, 0.5, step=1.8, spread=0.5)
add("wire_white", gp)
add("wire_white", lacing(C, 0.45, R), lacing(C, 0.75, R))
add("anodised_black", plug(C[-1], C[-1] - C[-3], 7.5, 4.0, 6.0))

hand_over(finish("camera-standard", "optical module: lens with depth, focus ring, kapton, electronics housing", "camera", tris_max=80000, screws=["screw_1", "screw_2", "screw_3", "screw_4"]))
