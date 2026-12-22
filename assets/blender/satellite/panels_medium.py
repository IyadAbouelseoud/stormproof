"""Two double wings. The inner panel shows its cells when stowed; the outer hides behind it, cells to the body.
Written once in panel axes: u across from the hinge, v up the body, w out of the body; the -x wing is its mirror."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _kit import *  # noqa: F401,F403,E402
from _layout import *  # noqa: F401,F403,E402
from _cells import module  # noqa: E402
from _wings import wing_nodes  # noqa: E402

HINGES_V = (-126, 0, 126)
FOLDS_V = (-138, -46, 46, 138)
CELL, PITCH = 70.0, 78.0


def coil(r, n, ln, w=0.34):
    t = np.linspace(0, 2 * np.pi * n, int(8 * n))
    return tube(np.stack([np.cos(t) * r, np.sin(t) * r, (t / t[-1] - 0.5) * ln], 1), w, 4)


def knuckles(r, spans, pin, ln):
    """Hinge barrel along local z in pieces, with its pin."""
    out = [lathe([(pin, a), (r, a), (r, b), (pin, b)], 14, 0.2) for a, b in spans]
    if ln:
        out.append(lathe([(0, -ln / 2 - 0.7), (pin * 1.5, -ln / 2 - 0.7), (pin * 1.5, -ln / 2), (pin, -ln / 2), (pin, ln / 2), (pin * 1.5, ln / 2), (pin * 1.5, ln / 2 + 0.7), (0, ln / 2 + 0.7)], 10, 0.12))
    return join(*out)


def panel(node, fingers, T, u0, u1, wc, side, seed):
    """Substrate, four cell modules on the `side` face (+1 = +w), wiring on the other."""
    cu, W = (u0 + u1) / 2, u1 - u0
    marks = [(a * (W / 2 - 2.2), b * 78) for a in (-1, 1) for b in (-1, 0, 1)]
    node.add("pcb_black", plate(rrect(W, PANEL_L, 2.0), [circle(0.8, 10, m) for m in marks], wc - PANEL_T / 2, wc + PANEL_T / 2, 0.2, dens=16), T=T @ move(cu, 0, 0))
    F = T @ move(cu, 0, wc + side * PANEL_T / 2) @ (np.eye(4) if side > 0 else rot("y", 180))
    for i in range(4):
        for m, g in module(CELL, CELL, 7.6, seed=seed + i, cell=5.5).items():
            (fingers if m == "solar_finger" else node).add(m, g, T=F @ move(0, (i - 1.5) * PITCH, 0))
    for a, b in marks:  # edge pads
        node.add("solar_grid", plate(circle(1.5, 14), [circle(0.8, 10)], -0.05, 0.08, 0.02), T=F @ move(a, b, 0))
    # back: bus bars, cell feedthroughs, diodes, a laced lead
    K = T @ move(cu, 0, wc - side * PANEL_T / 2) @ (rot("y", 180) if side > 0 else np.eye(4))
    for x in (-24, -20.5, 22):
        node.add("solar_grid", rbox((x, 0, 0.05), (1.7, PANEL_L - 26, 0.12), 0.03), T=K)
    for i in range(4):
        y = (i - 1.5) * PITCH
        node.add("solar_grid", rbox((-3, y + 30, 0.05), (52, 1.1, 0.12), 0.03), rbox((-1, y - 30, 0.05), (46, 1.1, 0.12), 0.03), T=K)
        node.add("kapton_gold", foil(30, 17, seed + 20 + i, 0.16, 3.2, hold=1.0), T=K @ move(1, y + 16, 0))
        node.add("kapton_gold", foil(9, 40, seed + 30 + i, 0.10, 4, hold=1.0), T=K @ move(-29.5, y, 0))
        for x in (-10, 0, 10):
            node.add("solar_grid", lathe([(1.5, 0), (1.5, 0.12), (0.7, 0.45), (0, 0.5)], 12, 0.05), T=K @ move(x, y - 30, 0.05))
        node.add("pcb_black", rbox((12, y + 30, 0.35), (4.6, 2.6, 0.7), 0.12), rbox((-12, y + 30, 0.35), (4.6, 2.6, 0.7), 0.12), T=K)
        for x in (12, -12):
            node.add("solar_grid", rbox((x - 2.7, y + 30, 0.12), (0.9, 1.4, 0.24), 0.06), rbox((x + 2.7, y + 30, 0.12), (0.9, 1.4, 0.24), 0.06), T=K)
    g, C, R = bundle([on(K, -26 + 1.6 * math.sin(v / 23), v, 0.42) for v in range(-140, 141, 14)], 2, 0.24, pitch=18, step=7, seg=5)
    node.add("wire_white", g)
    for v in range(-120, 121, 30):  # cord stitched through the board
        x = -26 + 1.6 * math.sin(v / 23)
        node.add("wire_white", tube([on(K, x - 1.4, v, 0), on(K, x - 0.7, v, 0.72), on(K, x + 0.7, v + 0.3, 0.72), on(K, x + 1.4, v + 0.3, 0)], 0.16, 4))


begin()
root = Node("panels_medium")
hide = []
for side, sx in (("px", -1), ("nx", 1)):
    w, inner, outer = wing_nodes(side, root)
    T = np.eye(4)
    T[:3, 0], T[:3, 1], T[:3, 2] = (sx, 0, 0), (0, 0, -1), (0, 1, 0)
    H1 = T @ move(0, 0, HINGE_OUT)
    # panels
    fi, fo = Node(f"wing_{side}_inner_fingers", inner), Node(f"wing_{side}_outer_fingers", outer)
    hide += [fi.name, fo.name]
    panel(inner, fi, T, INNER_Z[0] - HINGE_Z, INNER_Z[1] - HINGE_Z, INNER_OUT - HINGE_OUT, 1, 40)
    panel(outer, fo, T, OUTER_Z[0] - FOLD_Z, OUTER_Z[1] - FOLD_Z, OUTER_OUT - FOLD_OUT, -1, 60)
    # body hinges: fixed leaf on the rail, moving leaf on the back of the inner panel, spring between
    back = INNER_OUT - HINGE_OUT - PANEL_T / 2
    for v in HINGES_V:
        ax = lambda q=v: T @ frame((0, q, 0), (0, 1, 0))
        q = [(-5.0, -8), (-5.0, 8)]
        w.add("alu_machined", plate(rrect(7.6, 28, 1.2, (-3.8, 0)), screw_holes(q, 1.25), 0, 0.8, 0.2), T=T @ move(0, v, 0))
        for a, b in q:
            w.add("alu_machined", put(csk((a, b, 0.8), (0, 0, 1), 1.25, n=14), T @ move(0, v, 0)))
        for s in (-1, 1):
            w.add("alu_machined", rbox((-0.5, v + s * 11, HINGE_OUT / 2), (2.6, 5.4, HINGE_OUT), 0.25), T=T)
        w.add("alu_machined", knuckles(1.9, [(-14, -8.2), (8.2, 14)], 0.8, 28), T=H1 @ frame((0, v, 0), (0, 1, 0)))
        inner.add("alu_machined", knuckles(1.9, [(-8, -3.4), (3.4, 8)], 0.8, 0), T=ax())
        w.add("alu_machined", coil(1.45, 6, 6.2), T=H1 @ frame((0, v, 0), (0, 1, 0)))
        inner.add("alu_machined", plate(rrect(6.4, 17, 1.0, (3.2, 0)), [], back - 0.75, back, 0.2), T=T @ move(0, v, 0))
        for s in (-1, 1):
            inner.add("alu_machined", rbox((0.9, v + s * 5.7, 0.7), (2.0, 4.4, 1.3), 0.2), T=T)
            inner.add("alu_machined", put(csk((4.4, v + s * 5.4, back + PANEL_T + 0.1), (0, 0, 1), 1.2, sink=-0.02, n=14), T))
    # fold hinges, in the gap between the two backs
    F1 = T @ move(FOLD_Z - HINGE_Z, 0, FOLD_OUT - HINGE_OUT)
    gap = (INNER_OUT - OUTER_OUT - PANEL_T) / 2
    for v in FOLDS_V:
        inner.add("alu_machined", knuckles(1.25, [(-9, -5.2), (5.2, 9)], 0.55, 18), T=F1 @ frame((0, v, 0), (0, 1, 0)))
        inner.add("alu_machined", plate(rrect(7.4, 18, 0.8, (-3.9, 0)), [], gap - 0.42, gap, 0.12), T=F1 @ move(0, v, 0))
        inner.add("alu_machined", coil(0.95, 5, 4.4, 0.24), T=F1 @ frame((0, v, 0), (0, 1, 0)))
        outer.add("alu_machined", knuckles(1.25, [(-5, -2.6), (2.6, 5)], 0.55, 0), T=T @ frame((0, v, 0), (0, 1, 0)))
        outer.add("alu_machined", plate(rrect(7.4, 10, 0.8, (-3.9, 0)), [], -gap, -gap + 0.42, 0.12), T=T @ move(0, v, 0))
        for s in (-1, 1):
            inner.add("alu_machined", put(csk((-5.0, v + s * 6.4, gap + PANEL_T + 0.1), (0, 0, 1), 1.05, sink=-0.02, n=12), F1))
            outer.add("alu_machined", put(csk((-5.0, v + s * 3.0, -gap - PANEL_T - 0.1), (0, 0, -1), 1.05, sink=-0.02, n=12), T))
    # hold-down: a post on the rail with two burn resistors, and the cord that keeps the wing shut
    u = 48.05 - HINGE_Z
    w.add("alu_machined", plate(rrect(3.5, 22, 0.8), z0=0, z1=1.0, ch=0.2), rbox((0, 0, 3.6), (2.9, 9, 5.6), 0.4), T=T @ move(u, 0, 0))
    for s in (-1, 1):
        w.add("alu_machined", put(csk((u, s * 8.2, 1.0), (0, 0, 1), 1.1, n=12), T))
        w.add("alu_machined", rbox((u, s * 2.5, 6.7), (2.4, 3.6, 0.8), 0.15), T=T)
    h = Node(f"holddown_{side}", w)
    top = INNER_OUT + PANEL_T / 2
    for s in (-1, 1):
        h.add("lacing_cord", tube(spline([on(T, u + 0.4, s * 2.5, 7.25), on(T, u - 1.6, s * 2.4, 7.0), on(T, u - 4.4, s * 2.0, top + 0.6), on(T, u - 6.4, s * 0.9, top + 0.5)], 0.8), 0.2, 5))
    h.add("lacing_cord", put(lathe([(1.5, 0), (1.5, 0.35), (0.8, 0.55), (0.8, 1.1), (0, 1.2)], 14, 0.1), T @ move(u - 6.4, 0, top)))

hand_over(finish("panels-medium", "two double wings with spring hinges, cells both halves, wiring and hold-down", "panels", tris_max=90000, merge={"solar_grid": "alu_machined", "wire_white": "kapton_gold"}, hideFar=hide, hideWhenOpen=["holddown_px", "holddown_nx"]))
