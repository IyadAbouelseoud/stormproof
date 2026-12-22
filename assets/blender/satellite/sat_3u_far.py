"""The whole satellite for orbit: one light body plus the four wing nodes. Same names and hinges as panels-medium."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _kit import *  # noqa: F401,F403,E402
from _layout import *  # noqa: F401,F403,E402
from _wings import wing_nodes  # noqa: E402


def cells(node, T, n, pitch, w, h, z):
    """Dark cells with cut corners on a gold edge, one silver line across each."""
    for i in range(n):
        M = T @ move(0, (i - (n - 1) / 2) * pitch, z)
        for m, o, zz in (("kapton_gold", cut_square(w + 6, h + 6, 9), 0.2), ("solar_cell", cut_square(w, h, 8), 0.6)):
            v, f = fill([o])
            node.add(m, geo(np.c_[v, np.full(len(v), zz)], np.tile((0, 0, 1), (len(v), 1)), f), T=M)
        node.add("alu_brushed", geo([(-w / 2, -0.8, 0.7), (w / 2, -0.8, 0.7), (w / 2, 0.8, 0.7), (-w / 2, 0.8, 0.7)], [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)]), T=M)


begin()
b = Node("sat_3u_far")
for sx in (-1, 1):
    for sz in (-1, 1):
        b.add("anodised_black", rbox((sx * 45.75, 0, sz * 45.75), (RAIL, 2 * H, RAIL), 0.8))
    b.add("alu_brushed", slab((sx * 48.2, 0, 0), (PLATE, 320, 82.6)))
    for y in (-105, 0, 105):  # the truss windows read as dark triangles
        for a in range(4):
            r = math.radians(90 * a)
            c, s = math.cos(r), math.sin(r)
            P = np.array([(26, -6 if a % 2 == 0 else 6), (26, 6 if a % 2 == 0 else -6), (7, 0)])
            tri = np.array([(31, -30), (31, 30), (6, 0)]) if a % 2 == 0 else np.array([(37, -24), (37, 24), (7, 0)])
            V = [(c * u - s * v, s * u + c * v + y, 0.06) for u, v in tri]
            b.add("anodised_black", geo(V, [(0, 0, 1)] * 3, [(0, 1, 2)]), T=frame((sx * SKIN, 0, 0), (sx, 0, 0)))
for sz in (-1, 1):
    b.add("alu_brushed", slab((0, 0, sz * 48.2), (82.6, 320, PLATE)))
for sy in (-1, 1):
    b.add("alu_brushed", slab((0, sy * (END - 1.5), 0), (97, 3, 82)))
back, front = frame((0, 0, -SKIN), (0, 0, -1)), frame((0, 0, SKIN), (0, 0, 1))
cells(b, back, 3, 112, 74, 74, 0.6)
cells(b, front @ move(0, -112), 1, 1, 74, 74, 0.6)
for g in GAP_Y:
    b.add("kapton_gold", foil(65, 22, 5, 0.9, 5.5), T=back @ move(0, g, 0.1))
b.add("kapton_gold", foil(45, 60, 31, 1.2, 6), T=front @ move(-13.5, -36))
b.add("anodised_black", rbox((0, 44, SKIN + 0.4), (64, 20, 1), 0.2))
b.add("alu_brushed", lathe([(25.4, 0), (25.4, 1.1), (20, 1.1), (20, -3)], 24, 0), T=front @ move(0, WHEEL_Y))
b.add("anodised_black", lathe([(0, 0.1), (20, 0.1)][::-1], 24, 0), T=front @ move(0, WHEEL_Y))
cam = frame((0, -END, 0), (0, -1, 0), (0, 0, 1))
b.add("alu_brushed", rbox((0, 0, 1.5), (83, 83, 3), 0.5), T=cam)
b.add("kapton_gold", foil(68, 68, 41, 1.0, 5.0, outline=[cut_square(68, 68, 12), circle(29, 24)]), T=cam @ move(0, 0, 3))
b.add("anodised_black", lathe([(33, 2.6), (30.4, 4.6), (30.8, 12.6), (28, 13), (24.6, 8), (18.5, -3)], 32, 0.2), T=cam)
b.add("glass_lens", lathe([(23.8, 4), (18, 6), (9, 7.2), (0, 7.6)], 32, 0), T=cam)
top = frame((0, END, 0), (0, 1, 0), (0, 0, 1))
b.add("pcb_black", rbox((0, 0, 0.8), (82, 82, 1.6), 0.2), T=top)
b.add("alu_brushed", rbox((0, 0, 3.4), (27, 27, 3.6), 0.3), T=top)
for s in (-1, 1):  # the tape antennas stay open on this one: only seen in orbit
    d = unit((s * math.cos(math.radians(20)), 0, 0)) * math.cos(math.radians(20)) + np.array((0, math.sin(math.radians(20)), 0))
    b.add("tape_antenna", rbox((0, 0, 68), (5.6, 0.5, 136), 0.1), T=frame((s * 35.5, END + 4.2, -s * 35), d, up=(0, 1, 0)))
for side, sx in (("px", -1), ("nx", 1)):
    w, inner, outer = wing_nodes(side, b)
    T = np.eye(4)
    T[:3, 0], T[:3, 1], T[:3, 2] = (sx, 0, 0), (0, 0, -1), (0, 1, 0)
    for v in (-126, 0, 126):
        w.add("alu_brushed", slab((0, v, HINGE_OUT / 2), (6, 28, HINGE_OUT + 3)), T=T)
    for n, (z0, z1), o, hz, ho, sg in ((inner, INNER_Z, INNER_OUT, HINGE_Z, HINGE_OUT, 1), (outer, OUTER_Z, OUTER_OUT, FOLD_Z, FOLD_OUT, -1)):
        u, wc = (z0 + z1) / 2 - hz, o - ho
        n.add("pcb_black", rbox((u, 0, wc), (z1 - z0, PANEL_L, PANEL_T), 0.3), T=T)
        F = T @ move(u, 0, wc + sg * PANEL_T / 2) @ (np.eye(4) if sg > 0 else rot("y", 180))
        cells(n, F, 4, 78, 70, 70, 0.1)
        K = T @ move(u, 0, wc - sg * PANEL_T / 2) @ (rot("y", 180) if sg > 0 else np.eye(4))
        for x in (-22, 22):
            n.add("alu_brushed", slab((x, 0, 0.05), (2.4, 290, 0.3)), T=K)
        for i in range(4):
            n.add("kapton_gold", slab((1, (i - 1.5) * 78 + 16, 0.05), (30, 17, 0.3)), T=K)
hand_over(finish("sat-3u-far", "whole 3U for orbit, wings on the same hinges", tris_max=6000))
