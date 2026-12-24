"""Cold-gas thrusters. +y = out of the back plate, z = up the body. One tank for the small one, two for the large."""
from _kit import *  # noqa: F403
from _screws import screws


def vessel(f, C0, R, half, cap, straps):
    """A cylinder along x with domed ends, a girth weld and strap bands."""
    T = frame(C0, (1, 0, 0), (0, 0, 1))
    d = [(R * math.cos(t), half + cap * math.sin(t)) for t in np.linspace(0, math.pi / 2, 9)]
    f.add("alu_brushed", lathe([(r, -z) for r, z in d[::-1]] + [(R, -0.9), (R + 0.35, -0.5), (R + 0.35, 0.5), (R, 0.9)] + d, 40, 0.2), T=T)
    for x in straps:
        f.add("alu_machined", lathe([(R + 0.1, x - 3), (R + 0.9, x - 3), (R + 0.9, x + 3), (R + 0.1, x + 3)], 36, 0.25), T=T)
    w = straps[1] - straps[0] - 9
    f.add("kapton_gold", foil(w, math.pi * R * 1.25, 81 + int(C0[2]), 0.7, 2.2, surface=lambda p: (np.stack([p[..., 0], C0[1] - (R + 0.2) * np.cos(p[..., 1] / R), C0[2] + (R + 0.2) * np.sin(p[..., 1] / R)], -1),
                                                                                                   np.stack([np.zeros_like(p[..., 0]), -np.cos(p[..., 1] / R), np.sin(p[..., 1] / R)], -1))))
    for s in (-1, 1):
        e = half + cap
        f.add("alu_machined", lathe([(4.4, e - 1.1), (4.4, e + 1.1), (2.4, e + 1.1), (2.4, e + 2.5)], 16, 0.3), plate(circle(3.6, 6), z0=e + 1.1, z1=e + 3.5, ch=0.35), T=frame(C0, (s, 0, 0)))


def build(large):
    begin()
    f = Node("fuel_large" if large else "fuel_small")
    Y = frame((0, 0, 0), (0, 1, 0), (0, 0, 1))
    w, h = (80, 56) if large else (54, 23)
    q = [(a * (w / 2 - 5), b * (h / 2 - 4.5)) for a in (-1, 1) for b in (-1, 1)]
    f.add("alu_machined", plate(rrect(w, h, 3), [circle(6.4, 24)] + ([rrect(18, 14, 3, (a * 22, b * 17)) for a in (-1, 1) for b in (-1, 1)] if large else []), -2.4, 0, 0.35, dens=16), T=Y)
    # valve block, nozzle, two valves with their leads
    f.add("alu_machined", rbox((0, -10, 0), (22, 15.4, 17), 0.8))
    f.add("alu_machined", lathe([(6.2, -3), (6.2, 1.0), (5.0, 1.0), (4.2, 1.6), (5.9, 5.6), (5.5, 5.8), (3.2, 1.4), (1.1, -0.8), (1.0, -3)], 32, 0.15), T=Y)
    for s in (-1, 1):
        T = frame((s * 11, -10.5, 0), (s, 0, 0))
        f.add("anodised_black", lathe([(6, 0), (6, 1), (5.2, 1.4), (5.2, 9.6), (4.2, 10.6), (0, 10.6)], 24, 0.35), T=T)
        f.add("alu_machined", plate(circle(3.4, 6), z0=10.4, z1=12.4, ch=0.3), T=T)
        f.add("wire_white", tube(spline([(s * 21.4, -10, 2), (s * 23.5, -10, 6), (s * 18, -9, 9.8), (s * 6, -8, 11.4)], 2.4), 0.5, 5))
    f.add("anodised_black", rbox((0, -8, 9.4), (13, 6, 3.0), 0.4), lathe([(3.2, 0), (3.2, 7), (2.2, 8), (0, 8)], 18, 0.3) if False else rbox((0, -8, -9.4), (9, 6, 2.6), 0.4))
    pipe = lambda P: f.add("alu_machined", tube(spline(P, 2.4), 1.15, 8))
    if large:
        R, C = 17.0, [(0, -51, s * 18.0) for s in (-1, 1)]
        for c0 in C:
            vessel(f, c0, R, 23, 12.5, (-17, 17))
        for x in (-17, 17):  # two bulkheads the tanks sit in, tied to the plate
            f.add("alu_machined", rbox((x, -27.5, 0), (6, 11, 54), 0.8), rbox((x, -13.4, 21), (6, 23, 5), 0.6), rbox((x, -13.4, -21), (6, 23, 5), 0.6), rbox((x, -69, 0), (6, 3, 44), 0.6), rbox((x, -51, 0), (6, 37, 1.0), 0.2))
        for s in (-1, 1):  # a line from each tank, a cross-over with a T, one gauge
            pipe([(38.6, -51, s * 18), (40.6, -50, s * 18), (41, -46, s * 17), (41, -40, s * 9), (41, -36, 0)])
        f.add("brass", rbox((40.2, -36, 0), (4.0, 6, 5), 0.6))
        pipe([(41, -33, 0), (40.4, -26, 0), (35, -19, 1.5), (26, -15, 4.5), (17, -13, 5), (10, -13, 5)])
        T = frame((-30, -26, 0), (0, 0, 1))
        f.add("brass", lathe([(0, -3), (6.4, -3), (6.4, 2.6), (5.4, 3.2), (5.4, 2.2), (0, 2.2)], 24, 0.3), T=T)
        f.add("plastic_white", lathe([(5.3, 2.3), (0, 2.3)], 18, 0), T=T)
        f.add("anodised_black", slab((1.2, 1.2, 2.5), (3.4, 0.5, 0.2)), T=T @ rot("z", 40))
        pipe([(-38.6, -51, 18), (-40.4, -49, 17), (-40, -40, 9), (-37, -30, 3), (-34, -27, 0)])
    else:
        R, C0 = 15.0, (0, -43, 0)
        vessel(f, C0, R, 20, 11.5, (-13, 13))
        for x in (-13, 13):
            for s in (-1, 1):
                f.add("alu_machined", rbox((x, -43 + 17.4, s * 6), (6, 5.6, 2.4), 0.4), rbox((x, -14.5, s * 8.2), (6, 24, 2.6), 0.4))
            f.add("alu_machined", cap_screw((x, -25.6, 7.2), (0, 0, 1), 1.4, 1.4))
        pipe([(34.6, -43, 0), (36.4, -42.4, 0), (37, -39, 0), (36.4, -28, 1), (33, -20, 2.5), (26, -15, 4.5), (17, -13, 5), (10, -13, 5)])
    f.add("alu_machined", plate(circle(2.4, 6), z0=0, z1=3.4, ch=0.3), T=frame((11, -13, 5), (1, 0, 0)))
    s = screws(f, "fuel", [(x, -2.4, z) for x, z in q], 1.6, (0, -1, 0))
    n = "large" if large else "small"
    hand_over(finish(f"fuel-{n}", "two cold-gas tanks in bulkheads, cross-over line, gauge, valve block and nozzle" if large else "cold-gas tank, valve block, lines and nozzle", "fuel", tris_max=17000 if large else 12000, screws=s,
                     why="two tanks on one nozzle: twice the push, for twice the mass" if large else "one tank: enough to climb back once or to step out of the way"))
