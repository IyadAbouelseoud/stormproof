"""Solar panels in three kinds, written once in panel axes: u across from the hinge, v up the body, w out of the body; the -x
wing is the mirror of the +x one.
  small   cells fixed on the two sides of the body: nothing moves, nothing can stick, half the light is always lost
  medium  one spring-hinged panel each side
  large   two panels each side, folded back to back: the outer hides behind the inner, cells towards the body"""
from _cells import module
from _kit import *  # noqa: F403
from _layout import *  # noqa: F403
from _wings import wing_nodes

CELL, PITCH = 70.0, 78.0


def knuckles(r, spans, pin, ln):
    """Hinge barrel along local z in pieces, with its pin."""
    out = [lathe([(pin, a), (r, a), (r, b), (pin, b)], 10, 0.2) for a, b in spans]
    if ln:
        out.append(lathe([(0, -ln / 2 - 0.7), (pin * 1.5, -ln / 2 - 0.7), (pin * 1.5, -ln / 2), (pin, -ln / 2), (pin, ln / 2), (pin * 1.5, ln / 2), (pin * 1.5, ln / 2 + 0.7), (0, ln / 2 + 0.7)], 8, 0.1))
    return join(*out)


def panel(node, T, u0, u1, wc, side, seed, L, n, back=True):
    """Substrate, n cell modules on the `side` face (+1 = +w), wiring on the other."""
    cu, W = (u0 + u1) / 2, u1 - u0
    ym = L / 2 - 8 if n > 1 else L / 2 - 4
    marks = [(a * (W / 2 - 2.2), b * ym) for a in (-1, 1) for b in ((-1, 0, 1) if n > 1 else (-1, 1))]
    node.add("pcb_black", plate(rrect(W, L, 2.0, n=3), [circle(0.8, 8, m) for m in marks], wc - PANEL_T / 2, wc + PANEL_T / 2, 0.2, dens=26), T=T @ move(cu, 0, 0))
    F = T @ move(cu, 0, wc + side * PANEL_T / 2) @ (np.eye(4) if side > 0 else rot("y", 180))
    for i in range(n):
        for m, g in module(CELL, CELL, 7.6, seed=seed + i, cell=6.5, lean=True).items():
            node.add("pcb_black" if m == "chip_black" else m, g, T=F @ move(0, (i - (n - 1) / 2) * PITCH, 0))
    if not back:
        return
    # back: bus bars, cell feedthroughs, diodes, a stitched lead
    K = T @ move(cu, 0, wc - side * PANEL_T / 2) @ (rot("y", 180) if side > 0 else np.eye(4))
    for x in (-24, -20.5, 22):
        node.add("alu_machined", slab((x, 0, 0.05), (1.7, L - (26 if n > 1 else 14), 0.12)), T=K)
    for i in range(n):
        y = (i - (n - 1) / 2) * PITCH
        node.add("alu_machined", slab((-3, y + 30, 0.05), (52, 1.1, 0.12)), slab((-1, y - 30, 0.05), (46, 1.1, 0.12)), T=K)
        node.add("kapton_gold", foil(30, 17, seed + 20 + i, 0.16, 4.5, hold=1.0), T=K @ move(1, y + 16, 0))
        node.add("kapton_gold", foil(9, 40, seed + 30 + i, 0.10, 5, hold=1.0), T=K @ move(-29.5, y, 0))
        for x in (-10, 0, 10):
            node.add("alu_machined", lathe([(1.5, 0), (1.5, 0.12), (0.7, 0.45), (0, 0.5)], 8, 0), T=K @ move(x, y - 30, 0.05))
        for x in (12, -12):
            node.add("pcb_black", rbox((x, y + 30, 0.35), (4.6, 2.6, 0.7), 0.12), T=K)
            node.add("alu_machined", *[slab((x + s * 2.7, y + 30, 0.12), (0.9, 1.4, 0.24)) for s in (-1, 1)], T=K)
    e = L / 2 - 18
    g, C, R = bundle([on(K, -26 + 1.6 * math.sin(v / 23), v, 0.42) for v in np.linspace(-e, e, 21 if n > 1 else 6)], 2, 0.24, pitch=18, step=9, seg=4)
    node.add("kapton_gold", g)
    for v in np.arange(-e + 10, e - 5, 30):  # cord stitched through the board
        x = -26 + 1.6 * math.sin(v / 23)
        node.add("kapton_gold", tube([on(K, x - 1.4, v, 0), on(K, x - 0.7, v, 0.72), on(K, x + 0.7, v + 0.3, 0.72), on(K, x + 1.4, v + 0.3, 0)], 0.16, 3))


def build(kind, ff="3U"):
    L = PANEL_L[ff]
    n = 4 if ff == "3U" else 1
    hv, fv = ((-126, 0, 126), (-138, -46, 46, 138)) if n > 1 else ((-30, 30), (-30, 30))
    begin()
    root = Node(f"panels_{kind}")
    hinge = "titanium_dark"   # bright metal this small breaks into white dots at a distance
    for side, sx in (("px", -1), ("nx", 1)):
        w, inner, outer = wing_nodes(side, root, ff, kind != "small", kind == "large")
        T = np.eye(4)
        T[:3, 0], T[:3, 1], T[:3, 2] = (sx, 0, 0), (0, 0, -1), (0, 1, 0)
        cx = -HINGE_Z
        if kind == "small":
            wc = 3.2
            panel(w, T, cx - 41, cx + 41, wc, 1, 40 + 7 * sx, L, n, back=False)
            for y in (np.linspace(-L / 2 + 6, L / 2 - 6, 5 if n > 1 else 2)):  # stand-offs keep the hot panel off the body
                for a in (-1, 1):
                    u = cx + a * 38.2
                    w.add("alu_machined", plate(circle(2.4, 6), z0=0, z1=wc - PANEL_T / 2, ch=0.15), csk((u - u, 0, wc + PANEL_T / 2 + 0.1), (0, 0, 1), 1.6, sink=0), T=T @ move(u, y, 0))
            # the lead goes through the wall under a gold patch
            y = L / 2 - 3.6
            w.add("anodised_black", rbox((cx + 20, y, wc + 1.9), (13, 4.4, 2.6), 0.4), T=T)
            w.add("kapton_gold", foil(15, 5.4, 3, 0.2, 3), T=T @ move(cx - 2, y, wc + PANEL_T / 2))
            continue
        H1 = T @ move(0, 0, HINGE_OUT)
        wf, inf = Node(f"wing_{side}_fine", w), Node(f"wing_{side}_inner_fine", inner)
        panel(inner, T, INNER_Z[0] - HINGE_Z, INNER_Z[1] - HINGE_Z, INNER_OUT - HINGE_OUT, 1, 40, L, n)
        if outer:
            panel(outer, T, OUTER_Z[0] - FOLD_Z, OUTER_Z[1] - FOLD_Z, OUTER_OUT - FOLD_OUT, -1, 60, L, n)
        back = INNER_OUT - HINGE_OUT - PANEL_T / 2
        for v in hv:
            q = [(-5.0, -8), (-5.0, 8)]
            w.add(hinge, plate(rrect(7.6, 28, 1.2, (-3.8, 0), n=2), [], 0, 0.8, 0.2, bot=False), T=T @ move(0, v, 0))
            for a, b in q:
                wf.add(hinge, put(csk((a, b, 0.8), (0, 0, 1), 1.25, sink=0), T @ move(0, v, 0)))
            for s in (-1, 1):
                w.add(hinge, rbox((-0.5, v + s * 11, HINGE_OUT / 2), (2.6, 5.4, HINGE_OUT), 0.25), T=T)
            w.add(hinge, knuckles(1.9, [(-14, -8.2), (8.2, 14)], 0.8, 28), T=H1 @ frame((0, v, 0), (0, 1, 0)))
            inner.add(hinge, knuckles(1.9, [(-8, -3.4), (3.4, 8)], 0.8, 0), T=T @ frame((0, v, 0), (0, 1, 0)))
            wf.add(hinge, coil(1.45, 6, 6.2), T=H1 @ frame((0, v, 0), (0, 1, 0)))
            inner.add(hinge, plate(rrect(6.4, 17, 1.0, (3.2, 0), n=2), [], back - 0.75, back, 0.2), T=T @ move(0, v, 0))
            for s in (-1, 1):
                inner.add(hinge, rbox((0.9, v + s * 5.7, 0.7), (2.0, 4.4, 1.3), 0.2), T=T)
                inf.add(hinge, put(csk((4.4, v + s * 5.4, back + PANEL_T + 0.1), (0, 0, 1), 1.2, sink=-0.02), T))
        if outer:  # fold hinges, in the gap between the two backs
            of = Node(f"wing_{side}_outer_fine", outer)
            F1 = T @ move(FOLD_Z - HINGE_Z, 0, FOLD_OUT - HINGE_OUT)
            gap = (INNER_OUT - OUTER_OUT - PANEL_T) / 2
            for v in fv:
                inner.add(hinge, knuckles(1.25, [(-9, -5.2), (5.2, 9)], 0.55, 18), T=F1 @ frame((0, v, 0), (0, 1, 0)))
                inner.add(hinge, plate(rrect(7.4, 18, 0.8, (-3.9, 0), n=2), [], gap - 0.42, gap, 0.12), T=F1 @ move(0, v, 0))
                inf.add(hinge, coil(0.95, 5, 4.4, 0.24), T=F1 @ frame((0, v, 0), (0, 1, 0)))
                outer.add(hinge, knuckles(1.25, [(-5, -2.6), (2.6, 5)], 0.55, 0), T=T @ frame((0, v, 0), (0, 1, 0)))
                outer.add(hinge, plate(rrect(7.4, 10, 0.8, (-3.9, 0), n=2), [], -gap, -gap + 0.42, 0.12), T=T @ move(0, v, 0))
                for s in (-1, 1):
                    inf.add(hinge, put(csk((-5.0, v + s * 6.4, gap + PANEL_T + 0.1), (0, 0, 1), 1.05, sink=-0.02), F1))
                    of.add(hinge, put(csk((-5.0, v + s * 3.0, -gap - PANEL_T - 0.1), (0, 0, -1), 1.05, sink=-0.02), T))
        # hold-down: a post on the rail with two burn resistors, and the cord that keeps the wing shut
        u = 48.05 - HINGE_Z
        w.add(hinge, plate(rrect(3.5, 22, 0.8, n=2), z0=0, z1=1.0, ch=0.2, bot=False), rbox((0, 0, 3.6), (2.9, 9, 5.6), 0.4), T=T @ move(u, 0, 0))
        for s in (-1, 1):
            wf.add(hinge, put(csk((u, s * 8.2, 1.0), (0, 0, 1), 1.1, sink=0), T))
            w.add(hinge, rbox((u, s * 2.5, 6.7), (2.4, 3.6, 0.8), 0.15), T=T)
        h = Node(f"holddown_{side}", w)
        top = INNER_OUT + PANEL_T / 2
        for s in (-1, 1):
            h.add("lacing_cord", tube(spline([on(T, u + 0.4, s * 2.5, 7.25), on(T, u - 1.6, s * 2.4, 7.0), on(T, u - 4.4, s * 2.0, top + 0.6), on(T, u - 6.4, s * 0.9, top + 0.5)], 1.2), 0.2, 4))
        h.add("lacing_cord", put(lathe([(1.5, 0), (1.5, 0.35), (0.8, 0.55), (0.8, 1.1), (0, 1.2)], 10, 0.1), T @ move(u - 6.4, 0, top)))
    about = {"small": "cells fixed on both sides of the body on stand-offs", "medium": "one spring-hinged wing each side, wiring on its back, hold-down",
             "large": "two double wings folded back to back, wiring and hold-down"}[kind]
    why = {"small": "nothing unfolds, so nothing can jam; but the cells see the Sun only when the body does", "medium": "one hinge line each side swings the cells out of the body's shadow",
           "large": "a second panel hides behind the first: twice the area from the same side of the body, for a second hinge line"}[kind]
    hand_over(finish(f"panels-{kind}" + ("-1u" if ff == "1U" else ""), about, "panels", part=f"panels-{kind}", only_ff="1U" if ff == "1U" else None, tris_max={"small": 14000, "medium": 26000, "large": 46000}[kind], why=why, merge={"titanium_dark": "pcb_black"},
                     hides=[], hideWhenOpen=[] if kind == "small" else ["holddown_px", "holddown_nx"]))
