"""Everything that is seen when the satellite is small on screen: a light body per frame (far_1U, far_3U, far_6U) and a light
part per catalogue id that shows from outside (cameras, radios, panels). Five materials in all, so a whole satellite is a
handful of draws. Wings and radar carry the same hinge nodes; wing names have a prefix (m_wing_px) that the game takes off."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _kit import *  # noqa: F401,F403,E402
from _layout import *  # noqa: F401,F403,E402
from _wings import wing_nodes  # noqa: E402

A, K, G, S, W = "alu_brushed", "anodised_black", "kapton_gold", "solar_cell", "radiator_white"


_g = np.random.default_rng(7)


def facing(m, n):
    """Normals of n corners. Foil is never flat: it catches light from any side, as the creased one of the near model does."""
    N = np.tile((0.0, 0, 1), (n, 1))
    if m == G:
        N[:, :2] += _g.normal(0, 0.42, (n, 2))
        N /= np.linalg.norm(N, axis=1, keepdims=True)
    return N


def flat(node, m, T, loop, z=0.0):
    v, f = fill([_ccw_(loop)])
    node.add(m, geo(np.c_[v, np.full(len(v), z)], facing(m, len(v)), f), T=T)


def _ccw_(P):
    P = np.asarray(P, float)
    x, y = P[:, 0], P[:, 1]
    return P if (x * np.roll(y, -1) - np.roll(x, -1) * y).sum() > 0 else P[::-1]


def quad(node, m, T, x, y, w, h, z=0.0):
    a, b = w / 2, h / 2
    if m == G:  # a few creases' worth of corners
        nx, ny = max(1, round(w / 9)), max(1, round(h / 9))
        V = [(x - a + w * i / nx, y - b + h * j / ny, z) for i in range(nx + 1) for j in range(ny + 1)]
        k = lambda i, j: i * (ny + 1) + j
        F = [t for i in range(nx) for j in range(ny) for t in ((k(i, j), k(i + 1, j), k(i + 1, j + 1)), (k(i, j), k(i + 1, j + 1), k(i, j + 1)))]
        node.add(m, geo(V, facing(m, len(V)), F), T=T)
        return
    node.add(m, geo([(x - a, y - b, z), (x + a, y - b, z), (x + a, y + b, z), (x - a, y + b, z)], [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)]), T=T)


def cell(node, T, x, y, w=74.0, h=74.0, z=0.5):
    """Dark halves with cut corners on a gold edge; the split is on the local y = 0, as the cell shader needs."""
    M = T @ move(x, y, z)
    flat(node, G, M, cut_square(w + 6, h + 6, 9), 0.3)
    for s in (-1, 1):
        b = s * h / 2
        flat(node, S, M, [(-w / 2, s * 0.8), (w / 2, s * 0.8), (w / 2, b - s * 8), (w / 2 - 8, b), (-w / 2 + 8, b), (-w / 2, b - s * 8)], 0.8)


def disc(node, m, T, x, y, r, z, n=20):
    flat(node, m, T @ move(x, y), circle(r, n), z)


def ring(node, m, T, x, y, r0, r1, h, n=24):
    node.add(m, lathe([(r1, 0), (r1, h), (r0, h), (r0, -1)], n, 0), T=T @ move(x, y))


def body(ff):
    X, Hh = HALF[ff]
    E = END[ff]
    b = Node(f"far_{ff}")
    F, B = frame((0, 0, SKIN), (0, 0, 1)), frame((0, 0, -SKIN), (0, 0, -1))
    w = 2 * X - 17.6
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.add(K, rbox((sx * (X - RAIL / 2), 0, sz * 45.75), (RAIL, 2 * Hh, RAIL), 0.8))
        T = frame((sx * (X - 1.2), 0, 0), (sx, 0, 0))
        b.add(A, slab((0, 0, -0.6), (82.6, 2 * E - 6, PLATE)), T=T)
        for y in ((-105, 0, 105) if ff != "1U" else (0,)):  # the truss windows read as dark triangles
            for u, v in ((1, 0), (0, 1), (-1, 0), (0, -1)):
                if u:
                    tri = [(u * 31, y - 30), (u * 31, y + 30), (u * 7, y)]
                else:
                    tri = [(-24, y + v * 37), (24, y + v * 37), (0, y + v * 7)]
                flat(b, K, T, tri, 0.1)
        if ff != "1U":
            for y in (-52.5, 52.5):
                quad(b, G, T, 0, y, 42, 6, 0.15)
    for T in (F, B):
        b.add(A, slab((0, 0, -0.6), (w, 2 * E - 6, PLATE)), T=T)
    for sy in (-1, 1):
        b.add(A, slab((0, sy * (E - 1.5), 0), (2 * X - 3, 3, 82)), slab((0, sy * (E - 1.5), 0), (w, 3, 97)))
    if ff == "1U":
        cell(b, B, 0, 12.5, 74, 58)
        quad(b, G, B, 0, -36, 64, 19, 0.6)
        disc(b, K, B, 0, -36, 7, 0.8)
        quad(b, G, F, -18.5, -29, 34, 30, 0.6)
        ring(b, A, F, 0, 14, 20, 25.4, 1.1)
        disc(b, K, F, 0, 14, 20, 0.2)
    elif ff == "3U":
        for y in (-112, 0, 112):
            cell(b, B, 0, y)
        for y in (-56, 56):
            quad(b, G, B, 0, y, 65, 22, 0.6)
        disc(b, K, B, 0, -56, 7, 0.8)
        cell(b, F, 0, -112)
        quad(b, G, F, -18.5, -36, 35, 60, 0.7)
        quad(b, G, F, -22, 15, 24, 20, 0.6)
        quad(b, K, F, 0, 44, 64, 20, 0.6)
        quad(b, K, F, 18, -14, 20, 9, 1.0)
        ring(b, A, F, 0, 94, 20, 25.4, 1.1)
        disc(b, K, F, 0, 94, 20, 0.2)
    else:
        for x, y in ((-62.5, -112), (-62.5, 0), (-62.5, 112), (62.5, -112), (62.5, 0)):
            cell(b, B, -x, y)
        for y in (-56, 56):
            for x in (-62.5, 62.5):
                quad(b, G, B, x, y, 70, 21, 0.6)
        quad(b, G, B, -62, 112, 66, 72, 0.8)
        ring(b, A, B, -62, 112, 7, 10.6, 2.4, 16)
        disc(b, K, B, -62, 112, 7, 0.9)
        for y in (-132, 132):
            b.add(K, rbox((0, y, 3), (24, 19, 5), 0.6), T=B)
            ring(b, G, B @ move(0, 0, 5), 0, y, 6, 7.6, 0.9, 14)
        for y in (-62, 62):
            b.add(K, tube([(0, y - 28, 0.6), (0, y - 27, 12), (0, y - 22, 14), (0, y + 22, 14), (0, y + 27, 12), (0, y + 28, 0.6)], 2.4, 6), T=B)
        b.add(W, rbox((0, 0, 3), (24, 24, 5), 0.5), T=B)
        quad(b, G, B, 0, 0, 17, 17, 5.7)
        # access side
        b.add(W, slab((-53, -88, 0.5), (88, 130, 1)), T=F)
        for i in range(4):
            for j in range(6):
                quad(b, A, F, -53 + (i - 1.5) * 20.8, -88 + (j - 2.5) * 20.8, 19.4, 19.4, 1.15)
        b.add(A, slab((53, -122, 0.6), (88, 60, 1.2)), T=F)
        disc(b, K, F, 53, -122, 9, 2.0)
        quad(b, G, F, 41, -52, 54, 54, 0.7)
        for x, y in ((34, -58), (52, -58), (85, -60), (-75, 45), (-28, 36)):
            b.add(K, slab((x, y, 2), (13, 9, 4)), T=F)
        b.add(K, rbox((85, -36, 3), (24, 19, 5), 0.6), T=F)
        b.add(W, slab((53, 31, 0.9), (80, 66, 1.8)), T=F)
        b.add(A, slab((44, 112, 0.7), (50, 34, 1.4)), T=F)
        for s in (-1, 1):
            b.add(G, lathe([(6.8, 1.4), (6.8, 7.5), (0, 8)], 12, 0), T=F @ move(44 + s * 10.5, 112))
        quad(b, G, F, 86, 112, 22, 46, 0.7)
        quad(b, G, F, -75, 40, 34, 32, 0.7)
        quad(b, K, F, -53, 8, 64, 20, 0.6)
        ring(b, A, F, -53, 92, 20, 25.4, 1.1)
        disc(b, K, F, -53, 92, 20, 0.2)
        # payload end and radio end
        p = Node("payload_plate_far", b)
        C = frame((0, -E, 0), (0, -1, 0), (0, 0, 1))
        p.add(A, slab((-73, 14, 1.5), (40, 40, 3)), T=C)
        for a in (-1, 1):
            for c in (-1, 1):
                p.add(G, lathe([(8, 3), (8, 5), (0, 5)], 10, 0), T=C @ move(-73 + a * 9.4, 14 + c * 9.4))
        p.add(K, rbox((-73, -22, 2.5), (24, 19, 5), 0.6), rbox((66, 10, 5), (30, 42, 10), 0.8), T=C)
        for s in (-1, 1):
            p.add(K, lathe([(8.4, 10), (8.4, 17), (6, 17), (6, 11), (0, 11)], 14, 0), T=C @ move(66, 10 + s * 10))
        p.add(K, tube([(91, -22, 0), (91, -21, 12), (91, 21, 12), (91, 22, 0)], 2.4, 6), T=C)
        quad(p, G, C, 66, -25, 30, 22, 0.8)
        R = frame((0, E, 0), (0, 1, 0), (0, 0, -1))
        ring(b, A, R, 36, 14, 13.2, 18, 5, 18)
        disc(b, K, R, 36, 14, 13.2, 1.2)
        b.add(W, slab((82, 12, 0.6), (46, 46, 1.2)), T=R)
        b.add(K, tube([(60, -30, 0), (61, -30, 12), (99, -30, 12), (100, -30, 0)], 2.4, 6), T=R)


UP = frame((0, 0, 0), (0, 1, 0), (0, 0, 1))


def cameras():
    n = Node("far_camera-budget")
    n.add(A, slab((0, 1.6, 0), (83, 3.2, 83)))
    n.add(K, lathe([(16.6, 2), (16.6, 8.4), (13.6, 8.4), (10, 1), (0, 1.5)], 20, 0.2), T=UP)
    n = Node("far_camera-standard")
    n.add(A, slab((0, 1.6, 0), (83, 3.2, 83)))
    flat(n, G, UP, cut_square(68, 68, 12), 3.5)
    n.add(K, lathe([(33, 2.6), (30.4, 4.6), (30.8, 12.6), (28, 13), (24, 6), (24, 3), (0, 6)], 24, 0.2), T=UP)
    n = Node("far_camera-sharp")
    n.add(A, slab((0, 1.6, 0), (83, 3.2, 83)))
    n.add(K, lathe([(43.6, 3), (43.6, 34), (40.6, 34), (40, -20), (0, -20)], 28, 0.3), T=UP)
    n.add(A, lathe([(43.6, 17), (44.4, 17), (44.4, 20), (43.6, 20)], 28, 0), T=UP)
    n.add(K, lathe([(11.6, 6), (11.6, 20), (6, 23), (0, 23)], 14, 0), slab((0, 16, 0), (80, 8, 1.4)), slab((0, 16, 0), (1.4, 8, 80)), T=UP @ rot("z", 45) @ np.linalg.inv(UP))
    n.geo[K][-3] = put(lathe([(11.6, 6), (11.6, 20), (6, 23), (0, 23)], 14, 0), UP)
    # the radar, with the same folding map as the near one
    r = Node("far_camera-radar")
    r.add(K, slab((0, -30, 0), (190, 60, 72)))
    P0, ST, HZ, T0 = 6.0, 4.0, 47.0, 2.6

    def leaf(node, y, z, up):
        U = frame((0, y, z), (0, up, 0), (0, 0, 1))
        node.add(K, slab((0, 0, -T0 / 2), (212, 90, T0)), T=U)
        quad(node, W, U, 0, 0, 208, 86, 0.15)
        for i in range(12):
            for j in range(5):
                quad(node, G, U, (i - 5.5) * 17.2, (j - 2) * 16.8, 12.6, 12.6, 0.4)
        for i in range(4):
            quad(node, A, U @ move(0, 0, -T0) @ rot("x", 180), (i - 1.5) * 44, 0, 26, 52, 0.3)

    leaf(r, P0, 0, 1)
    for s, t in ((1, "pz"), (-1, "nz")):
        yi, yo = P0 + ST * (2 if s > 0 else 4), P0 + ST * (1 if s > 0 else 3)
        fi = yi - T0
        h1, h2 = (P0 + fi) / 2, (yo + fi) / 2
        i = Node(f"radar_{t}_inner", r, move(0, h1, s * HZ))
        leaf(i, fi - h1, -s * HZ, -1)
        o = Node(f"radar_{t}_outer", i, move(0, h2 - h1, -2 * s * HZ))
        leaf(o, yo - h2, s * HZ, 1)


def tape(n, x, z, d, ln):
    """A tape antenna, always out: it is a hair from here, and only seen in orbit."""
    c, s = math.cos(math.radians(20)), math.sin(math.radians(20))
    n.add(G, rbox((0, 0, ln / 2), (5.6, 0.5, ln), 0.1), T=frame((x, 4.2, z), (d[0] * c, s, d[1] * c), up=(0, 1, 0)))


def radios():
    n = Node("far_radio-slow")
    n.add(K, slab((0, 0.8, 0), (82, 1.6, 82)))
    n.add(W, slab((0, 2, 0), (12, 4, 12)))
    t = Node("tapes_slow", n)
    for x, z, d in ((35, -35.5, (1, 0)), (-35.5, -35, (0, -1)), (-35, 35.5, (-1, 0)), (35.5, 35, (0, 1))):
        tape(t, x, z, d, 115)
    n = Node("far_radio-standard")
    n.add(K, slab((0, 0.8, 0), (82, 1.6, 82)))
    n.add(W, slab((0, 3.4, 0), (27, 3.6, 27)))
    quad(n, G, UP, 0, 0, 20.5, 20.5, 5.4)
    for s in (-1, 1):
        n.add(A, slab((s * 25, 2.9, s * 6), (11, 2.6, 14)))
    t = Node("tapes_standard", n)
    tape(t, 35.5, -35, (1, 0), 134), tape(t, -35.5, 35, (-1, 0), 134)
    n = Node("far_radio-fast")
    n.add(A, slab((0, 0.8, 0), (82, 1.6, 82)))
    n.add(W, slab((-7, 3.6, 0), (60, 4, 60)))
    for i in range(4):
        for j in range(4):
            quad(n, G, UP, -7 + (i - 1.5) * 14.2, (j - 1.5) * 14.2, 9.4, 9.4, 5.9)
    n.add(G, lathe([(4.4, 2), (9.2, 19), (8, 19), (3, 6), (0, 6)], 4, 0), T=UP @ move(31, 0) @ rot("z", 45))


def wings():
    for kind, pre in (("small", "s"), ("medium", "m"), ("large", "l")):
        for ff in ("3U", "1U"):
            q = pre + ("1" if ff == "1U" else "") + "_"
            root = Node(f"far_panels-{kind}" + ("_1U" if ff == "1U" else ""))
            L, n = PANEL_L[ff], 4 if ff == "3U" else 1
            for side, sx in (("px", -1), ("nx", 1)):
                w, inner, outer = wing_nodes(side, root, ff, kind != "small", kind == "large", q)
                T = np.eye(4)
                T[:3, 0], T[:3, 1], T[:3, 2] = (sx, 0, 0), (0, 0, -1), (0, 1, 0)
                if kind == "small":
                    leaves = [(w, -HINGE_Z, 82.0, 3.2, 1)]
                else:
                    for v in ((-126, 0, 126) if n > 1 else (-30, 30)):
                        w.add(K, slab((0, v, HINGE_OUT / 2), (6, 28, HINGE_OUT + 3)), T=T)
                    leaves = [(inner, sum(INNER_Z) / 2 - HINGE_Z, INNER_Z[1] - INNER_Z[0], INNER_OUT - HINGE_OUT, 1)]
                    if outer:
                        leaves.append((outer, sum(OUTER_Z) / 2 - FOLD_Z, OUTER_Z[1] - OUTER_Z[0], OUTER_OUT - FOLD_OUT, -1))
                for node, u, wd, wc, sg in leaves:
                    node.add(K, slab((u, 0, wc), (wd, L, PANEL_T)), T=T)
                    F = T @ move(u, 0, wc + sg * PANEL_T / 2) @ (np.eye(4) if sg > 0 else rot("y", 180))
                    for i in range(n):
                        cell(node, F, 0, (i - (n - 1) / 2) * 78, 70, 70, 0)
                    if kind != "small":
                        Bk = T @ move(u, 0, wc - sg * PANEL_T / 2) @ (rot("y", 180) if sg > 0 else np.eye(4))
                        for i in range(n):
                            y = (i - (n - 1) / 2) * 78
                            quad(node, G, Bk, 1, y + 16, 30, 17, 0.3), quad(node, G, Bk, -29.5, y, 8, 40, 0.3)
                            quad(node, G, Bk, -3, y + 30, 52, 1.4, 0.3), quad(node, G, Bk, -1, y - 30, 46, 1.4, 0.3)
                        quad(node, G, Bk, 22, 0, 2, L - 26, 0.35), quad(node, G, Bk, -22, 0, 3.4, L - 26, 0.35)


begin()
for q in HALF:
    body(q)
cameras(), radios(), wings()
hand_over(finish("far", "light bodies and outside parts for when the satellite is small on screen", tris_max=24000))
