"""The 3U body: rails, plates, body cells, cover, rods, harness and every mount."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _kit import *  # noqa: F401,F403,E402
from _layout import *  # noqa: F401,F403,E402
from _cells import module  # noqa: E402

RINGS = (-80, -35, 24, 66, 121)  # cross members, between the bays the parts slide into


def inset(P, d):
    P = np.asarray(P, float)
    e = np.roll(P, -1, 0) - P
    n = np.stack([-e[:, 1], e[:, 0]], 1) / np.linalg.norm(e, axis=1)[:, None]
    m = np.roll(n, 1, 0)
    return P + (n + m) / (1 + (n * m).sum(1))[:, None] * d


def truss(cx, cy, w, h, bar=6.5, r=3.0):
    """Four rounded triangles that leave an X."""
    a, b, o = w / 2 + bar / 2, h / 2 + bar / 2, np.array([cx, cy], float)
    c = [np.array(p) + o for p in ((-a, -b), (a, -b), (a, b), (-a, b))]
    return [round_poly(inset([c[i], c[(i + 1) % 4], o], bar / 2), r) for i in range(4)]


begin()
root = Node("frame_3u")
add = root.add


# --- rails
for sx in (-1, 1):
    for sz in (-1, 1):
        x, z = sx * 45.75, sz * 45.75
        T = frame((x, 0, z), (0, 1, 0))
        add("anodised_black", plate(rrect(RAIL, RAIL, 0.75, n=3), z0=-END + 0.2, z1=END - 0.2, ch=0.35), T=T)
        for sy in (-1, 1):
            add("anodised_black", rbox((x, sy * (H - 3.1), z), (RAIL, 6.2, RAIL), 1.15), rbox((x, sy * END, z), (RAIL - 0.9, 1.4, RAIL - 0.9), 0.1))
            tip = frame((x, sy * H, z), (0, sy, 0))
            if sy > 0 and sx == sz:  # two spring plungers push the satellites apart
                add("alu_machined", lathe([(2.5, -0.3), (2.5, 0.25), (1.6, 0.25), (1.6, 0.7), (0.9, 1.25), (0, 1.35)], 20, 0.12), T=tip)
            else:
                add("alu_machined", csk((0, 0, 0.16), (0, 0, 1), 1.6), T=tip)
        for y in (-146, -124, -98, -14, 14, 98, 124, 152):
            add("alu_machined", csk((x, y, z + sz * 4.25), (0, 0, sz), 1.5, sink=-0.05))
            if abs(y) not in (14, 98):
                add("alu_machined", csk((x + sx * 4.25, y, z), (sx, 0, 0), 1.5, sink=-0.05))

# --- end plates
for sy, hole in ((-1, 68), (1, 72)):
    P = [(sx * a, sz * b) for sx in (-1, 1) for sz in (-1, 1) for a, b in ((45, 24), (24, 45))] + [(sx * 45, 0) for sx in (-1, 1)]
    T = frame((0, sy * END, 0), (0, sy, 0), (0, 0, 1))
    add("alu_brushed", plate(notched(97.4, 97.4, 7.2, 7.2), [rrect(hole, hole, 5)] + screw_holes(P, 1.5), -3, 0, 0.3, dens=7), T=T)
    for p in P:
        add("alu_machined", csk(on(T, *p, 0), (0, sy, 0), 1.5))

# --- cross members and the rod corners
for y in RINGS:
    for s in (-1, 1):
        add("alu_machined", rbox((s * 45.8, y, 0), (3.4, 5, 82.6), 0.4), rbox((0, y, s * 45.8), (82.6, 5, 3.4), 0.4))
        for t in (-1, 1):
            add("alu_machined", rbox((s * 40.4, y, t * 36.6), (13, 2.4, 5.4), 0.5),
                hexnut((s * ROD, y + 1.2, t * ROD), (0, 1, 0)), hexnut((s * ROD, y - 1.2, t * ROD), (0, -1, 0)))
for sx in (-1, 1):
    for sz in (-1, 1):
        T = frame((sx * ROD, 0, sz * ROD), (0, 1, 0))
        add("alu_machined", lathe([(0, -83), (1.5, -83), (1.5, 124), (0, 124)], 12, 0.4), T=T)
        for a, b in ((-32, 21), (27, 35), (51.5, 63), (69, 118)):  # spacers between the bays
            add("alu_machined", lathe([(1.55, a), (2.7, a), (2.7, b), (1.55, b)], 14, 0.25), T=T)
for s in (-1, 1):  # card guides of the computer bay
    for y in (36, 50):
        for d in (-1, 1):
            add("anodised_black", rbox((s * 45.9, y + d * 1.9, -4), (3, 1.9, 66), 0.3))
        add("anodised_black", rbox((s * 46.9, y, -4), (1.0, 4.6, 66), 0.2))

# --- side plates with their trusses
edge_y = [-152, -128, -104, -80, -35, 0, 24, 66, 104, 121, 152]
for s in (-1, 1):
    T = frame((s * (SKIN - PLATE), 0, 0), (s, 0, 0))
    P = [(a * 38.4, y) for a in (-1, 1) for y in edge_y]
    holes = [h for y in (-105, 0, 105) for h in truss(0, y, 62, 80 if y else 82)]
    holes += [rrect(44, 7, 3.4, (0, y)) for y in (-52.5, 52.5)] + screw_holes(P, 1.7)
    add("alu_brushed", plate(rrect(82.4, 320, 1.2), holes, 0, PLATE, 0.25, dens=11), T=T)
    for u, v in P:
        add("alu_machined", csk(on(T, u, v, PLATE), (s, 0, 0), 1.7))
    for y, seed in ((-52.5, 4), (52.5, 7)):
        add("kapton_gold", foil(56, 16, seed + s, 0.8, 1.5), T=T @ move(0, y, -0.9))

# --- back: plate, three cell modules, kapton strips with wires, nozzle port
T = frame((0, 0, -SKIN + PLATE), (0, 0, -1))
add("alu_brushed", plate(rrect(82.4, 320, 1.2), [circle(7.4, 28, (0, GAP_Y[0]))], 0, PLATE, 0.25, dens=20), T=T)
for i, y in enumerate(CELLS_Y):
    q = [(a * 37.2, b * 40.6) for a in (-1, 1) for b in (-1, 1)]
    add("alu_brushed", plate(rrect(82, 88, 2.2), screw_holes(q, 2.1), 0, 1.0, 0.3, dens=12), T=T @ move(0, y, PLATE))
    for u, v in q:
        add("alu_machined", csk(on(T, u, y + v, PLATE + 1.0), (0, 0, -1), 2.1))
    for m, g in module(seed=i + 1).items():
        add(m, g, T=T @ move(0, y, PLATE + 1.0))
for g in GAP_Y:
    for a in (-1, 1):
        q = [(0, b * 6.6) for b in (-1, 0, 1)]
        add("alu_machined", plate(rrect(7.8, 21.6, 1), screw_holes(q, 1.4), 0, 0.9, 0.25), T=T @ move(a * 37.2, g, PLATE))
        for _, v in q:
            add("alu_machined", csk(on(T, a * 37.2, g + v, PLATE + 0.9), (0, 0, -1), 1.4))
add("kapton_gold", foil(65.5, 22.6, 21, 0.85, 1.15), T=T @ move(0, GAP_Y[1], PLATE))
add("kapton_gold", foil(65.5, 22.6, 22, 0.75, 1.15, outline=[rrect(65.5, 22.6, 0.4), circle(9.6, 28)], cap=lambda p: 0.15 + np.maximum(0, np.hypot(p[..., 0], p[..., 1]) - 9.6) * 0.5), T=T @ move(0, GAP_Y[0], PLATE))
add("alu_machined", lathe([(7.0, 0), (10.6, 0), (10.6, 1.3), (7.0, 1.3), (7.0, -1.15)], 40, 0.25), T=T @ move(0, GAP_Y[0], PLATE))
for a in range(4):
    c = math.radians(45 + 90 * a)
    add("alu_machined", csk(on(T, math.cos(c) * 8.8, GAP_Y[0] + math.sin(c) * 8.8, PLATE + 1.3), (0, 0, -1), 0.95, sink=0, n=12))

# --- the fixed strip above the cover: status lights, test plug, arming pin
T = frame((0, 155, SKIN - PLATE), (0, 0, 1))
P = [(-37.5, 0), (37.5, 0)]
add("alu_brushed", plate(rrect(82.4, 10.6, 1), screw_holes(P, 1.6) + [circle(1.5, 14, (-27, 0)), circle(1.5, 14, (-19, 0)), rrect(17, 5.2, 0.8, (8, 0)),
                                                                        circle(2.0, 16, (26, 0))], 0, PLATE, 0.25, dens=6), T=T)
for u, _ in P:
    add("alu_machined", csk(on(T, u, 0, PLATE), (0, 0, 1), 1.6))
for x in (-27, -19):
    add("anodised_black", lathe([(2.5, 0), (2.5, 0.7), (1.5, 0.7), (1.35, -1.2)], 24, 0.2), T=T @ move(x, 0, PLATE))
add("anodised_black", rbox((8, 0, -0.6), (16.6, 4.8, 3), 0.3), T=T)
for k in range(12):
    add("kapton_gold", rbox((8 + (k % 6 - 2.5) * 2.4, (k // 6 - 0.5) * 1.7, 0.95), (0.7, 0.7, 0.4), 0.15), T=T)
add("alu_machined", lathe([(3.4, 0), (3.4, 0.9), (2.0, 0.9), (2.0, -3), (0, -3)], 28, 0.2), T=T @ move(26, 0, PLATE))
for name, m, x in (("led_power", "led_green", -27), ("led_radio", "led_blue", -19)):
    Node(name, root, T @ move(x, 0, PLATE)).add(m, lathe([(1.4, -0.9), (1.4, 0.3), (1.15, 0.8), (0.65, 1.12), (0, 1.22)], 20, 0.1))

# --- the cover, its own node
cover = Node("cover_z", root)
y0, y1 = COVER_Y
mid, hy = (y0 + y1) / 2, (y1 - y0) / 2
T = frame((0, mid, SKIN - PLATE), (0, 0, 1))
T0 = frame((0, 0, SKIN), (0, 0, 1))  # on the skin, in body x and y
P = [(a * 38.4, v) for a in (-1, 1) for v in np.linspace(-hy + 5, hy - 5, 8)] + [(0, -hy + 5), (0, hy - 5)]
holes = [circle(20, 56, (0, WHEEL_Y - mid)), rrect(58, 14, 3, (0, 44 - mid)), rrect(20.5, 8.4, 2.2, (18, -14 - mid)), rrect(13, 26, 4, (25, -44 - mid))] + screw_holes(P, 1.9)
cover.add("alu_brushed", plate(rrect(82.2, 2 * hy, 1.6), holes, 0, PLATE, 0.28, dens=8), T=T)
for u, v in P:
    cover.add("alu_machined", csk(on(T, u, v, PLATE), (0, 0, 1), 1.9))
cover.add("alu_machined", lathe([(20, 0), (25.4, 0), (25.4, 1.1), (21.2, 1.1), (20, 0.4), (20, -1.2)], 72, 0.25), T=T0 @ move(0, WHEEL_Y))
for a in range(8):
    c = math.radians(22.5 + 45 * a)
    cover.add("alu_machined", cap_screw(on(T0, math.cos(c) * 23.2, WHEEL_Y + math.sin(c) * 23.2, 1.05), (0, 0, 1), 1.15, 0.9, washer=False, n=14))
# connector window: a stepped bezel; the board edge shows behind it
cover.add("anodised_black", plate(rrect(64, 20, 4), [rrect(57, 13, 2.6)], 0, 0.9, 0.3), T=T0 @ move(0, 44))
for a in (-1, 1):
    cover.add("alu_machined", csk(on(T0, a * 30.4, 44, 0.9), (0, 0, 1), 1.0, n=12))
# D connector with jack screws
D = round_poly([(-7.9, -3.6), (7.9, -3.6), (9.2, 3.6), (-9.2, 3.6)], 1.3)
cover.add("alu_machined", plate(rrect(31, 11.6, 2), [D * 0.93], 0, 0.8, 0.25), plate(D, [D * 0.93], 0.6, 5.0, 0.25), T=T0 @ move(18, -14))
cover.add("anodised_black", plate(D * 0.93, z0=-1.5, z1=3.0, ch=0.2), T=T0 @ move(18, -14))
for k in range(9):
    r = k < 5
    cover.add("kapton_gold", lathe([(0.75, 3), (0.75, 3.25), (0.4, 3.25), (0.35, 3.05), (0, 3.05)], 10, 0.05),
              T=T0 @ move(18 + ((k - 2) * 2.75 if r else (k - 6.5) * 2.75), -14 + (1.35 if r else -1.35), 0))
for a in (-1, 1):
    cover.add("alu_machined", hexnut(on(T0, 18 + a * 12.6, -14, 0.8), (0, 0, 1), 2.3, 3.2))
# two coax test ports in a milled pocket
cover.add("alu_machined", plate(rrect(13.4, 26.4, 4.2), [circle(3.4, 24, (0, 6)), circle(3.4, 24, (0, -6))], -PLATE, -0.5, 0.2), T=T0 @ move(25, -44))
for a in (-1, 1):
    cover.add("kapton_gold", lathe([(3.4, -1.2), (3.4, 1.8), (2.7, 1.8), (2.7, -0.6), (1.0, -0.6), (1.0, 0.8), (0, 0.8)], 24, 0.2), T=T0 @ move(25, -44 + a * 6))
# the cell module at the camera end, as on the reference
q = [(a * 36.4, b * 40.6) for a in (-1, 1) for b in (-1, 1)]
cover.add("alu_brushed", plate(rrect(81, 88, 2.2), screw_holes(q, 2.1), 0, 1.0, 0.3, dens=9), T=T0 @ move(0, -112))
for u, v in q:
    cover.add("alu_machined", csk(on(T0, u, v - 112, 1.0), (0, 0, 1), 2.1))
for m, g in module(seed=9).items():
    cover.add(m, g, T=T0 @ move(0, -112, 1.0))
# kapton blanket held by screws, with the cell leads going into it; a small patch and a strip of tape
SOCK = ((-27, -46, 6), (-10, -49, 5))
cover.add("kapton_gold", foil(35, 60, 31, 1.15, 1.35, cap=lambda p: np.min([0.5 + np.maximum(0, np.maximum(np.abs(p[..., 0] - x - 18.5) - 6.4, np.abs(p[..., 1] - y - 36) - 4.2)) for x, y, _ in SOCK], 0)), T=T0 @ move(-18.5, -36))
cover.add("kapton_gold", foil(24, 20, 33, 0.9, 1.1), T=T0 @ move(-22, 15))
cover.add("kapton_gold", foil(9, 17, 35, 0.12, 1.6), T=frame((3.5, -31, SKIN + 0.4), (0, 0, 1), turn=86))
for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
    cover.add("alu_machined", cap_screw(on(T0, -18.5 + sx * 14.2, -36 + sy * 26.6, 0.3), (0, 0, 1), 1.6, 1.1))


def saddle(node, T, x, y):
    """A strain-relief clamp over the end of a wire run."""
    node.add("alu_machined", rbox((x, y, 1.75), (5.6, 3.3, 3.5), 0.7), rbox((x, y, 0.4), (9.6, 3.3, 0.8), 0.2), T=T)
    for s_ in (-1, 1):
        node.add("alu_machined", csk(on(T, x + s_ * 3.8, y, 0.8), T[:3, 2], 0.75, sink=-0.04, n=10))


for x0, y1_, n in SOCK:
    cover.add("anodised_black", plate(rrect(12, 7.6, 1), [rrect(9.4, 5, 0.6)], 0.2, 4.8, 0.3), rbox((0, 0, 1.6), (9.6, 5.2, 2.8), 0.2), T=T0 @ move(x0, y1_))
    g, C, R = bundle([(x0 - 1, -70.5, SKIN + 2.4), (x0 - 0.4, -66, SKIN + 2.8), (x0 + 0.8, -58, SKIN + 3.2), (x0, y1_ - 4.6, SKIN + 5.4), (x0, y1_ - 0.4, SKIN + 5.0), (x0, y1_ + 0.6, SKIN + 2.6)], n, 0.42, step=1.8, seg=5, spread=0.25)
    cover.add("wire_white", g, lacing(C, 0.32, R), lacing(C, 0.55, R))
    saddle(cover, T0 @ move(0, 0, 1.0), x0 - 1, -70.0)
# etched tag: bars and squares, no words
cover.add("alu_machined", plate(rrect(27, 12, 1), [circle(0.6, 8, (a * 12.2, 0)) for a in (-1, 1)], 0, 0.5, 0.15), T=T0 @ move(14, 15))
g = np.random.default_rng(8)
x = -9.5
while x < 9:
    b = g.uniform(0.3, 1.1)
    cover.add("anodised_black", rbox((14 + x + b / 2, 16.4, 0.5), (b, 4.4, 0.06), 0.01), T=T0)
    x += b + g.uniform(0.4, 0.8)
for k, ln in enumerate((17, 12, 15)):
    cover.add("anodised_black", rbox((14 - 9.5 + ln / 2, 13 - k * 1.25, 0.5), (ln, 0.4, 0.06), 0.01), T=T0)

# --- harness: a trunk behind the cover, branches to every bay, and the laced runs on the back
hn = Node("harness", root)


def run(P, n, at, spread=0.0, r=0.46, plugged=False, step=2.8):
    g, C, R = bundle(P, n, r, step=step, seg=5, spread=spread)
    hn.add("wire_white", g)
    for a in at:
        hn.add("lacing_cord", lacing(C, a, R))
    if plugged:
        hn.add("chip_black", plug(C[-1], C[-1] - C[-3], max(5.0, n * 1.15)))


X, Z = -38.6, 41.4
run([(X, -72, Z - 6), (X, -55, Z - 1), (X, -20, Z), (X + 0.5, 20, Z), (X, 60, Z), (X, 100, Z), (X + 1, 122, Z - 3), (-30, 134, 34)], 9,
    [0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84, 0.94], plugged=True, step=4.2)
run([(X, -50, Z - 1), (X + 2, -66, Z - 4), (-30, -76, 33), (-21, -77.5, 26)], 5, [0.3, 0.7], plugged=True)
run([(X, -46, Z), (X + 3, -52, Z), (-31, -58, 38), (-29, -60, 30)], 4, [0.4], plugged=True)
run([(X, 4, Z), (X + 3, 10, Z + 0.6), (-31, 9, 41.5), (-27, 6, 38)], 5, [0.45], plugged=True)
run([(X, 26, Z), (X + 4, 34, Z + 1.0), (-29, 38, 42.8), (-24, 39.4, 40)], 5, [0.45], plugged=True)
run([(X, 100, Z), (X + 2, 109, Z + 0.4), (-35, 117.6, 41.0), (-30.5, 119.8, 38.4)], 4, [0.45], plugged=True)
zb, zi = -SKIN - 2.6, -SKIN - 0.45  # over the foil; under the plates
run([(-36, 59.3, zb), (-31, 59.8, zb), (-22, 59.5, zb), (-9, 55, zb), (4, 55.5, zb - 0.3), (17, 57.4, zb), (30, 59.6, zb), (36, 59.3, zb)], 8, [0.42, 0.5, 0.62], spread=0.3, r=0.42)
for x in (-35.6, 35.6):  # clamps on the end brackets
    root.add("alu_machined", rbox((x, 59.3, -SKIN - 2.7), (5.4, 3.7, 4.4), 0.7))
zs = -SKIN - 2.8  # inside the saddles on the module plates
run([(-27, 41.6, zs), (-25.5, 46.5, zb), (-19, 50, zb), (-9, 53, zb - 0.6), (6, 56.5, zb - 0.6)], 4, [], spread=0.4, r=0.42)
run([(26, 41.6, zs), (24, 46, zb), (19, 51, zb), (12, 55.5, zb - 0.6), (4, 56, zb - 0.8)], 4, [], spread=0.4, r=0.42)
for sx, n in ((-1, 5), (1, 6)):
    run([(sx * 30, -41.6, zs), (sx * 28, -47, zb), (sx * 24.5, -52, zb), (sx * 23, -58, zb), (sx * 25.5, -65, zb), (sx * 27, -70.4, zs)], n, [0.38, 0.6], spread=0.7, r=0.42)

Bk = frame((0, 0, -SKIN - 1.0), (0, 0, -1))
for x, y in ((27, 42), (-26, 42), (-30, -42), (30, -42), (-27, -70), (27, -70)):
    saddle(root, Bk, x, y)

for i, T in MOUNTS.items():
    Node(i, root, T)

# the finger lines sit in their own node so that the game can drop them at a distance
Node("frame_fingers", root).geo["solar_finger"] = root.geo.pop("solar_finger")
Node("cover_fingers", cover).geo["solar_finger"] = cover.geo.pop("solar_finger")

hand_over(finish("frame-3u", "3U body: rails, plates, body cells, cover, rods, harness, mounts", tris_max=135000, merge={"solar_grid": "alu_machined"}, hideFar=["frame_fingers", "cover_fingers"]))
