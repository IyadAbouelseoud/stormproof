"""Fuel: cold-gas tank, valve block, lines, and a nozzle that looks out of the back. +y = out of the back plate, z = up the body."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _kit import *  # noqa: F401,F403,E402

begin()
f = Node("fuel_small")
Y = frame((0, 0, 0), (0, 1, 0), (0, 0, 1))
# foot on the inside of the plate, valve block, nozzle
q = [(a * 22, b * 7) for a in (-1, 1) for b in (-1, 1)]
f.add("alu_machined", plate(rrect(54, 23, 3), screw_holes(q, 1.6) + [circle(6.4, 32)], -2.4, 0, 0.35, dens=8), T=Y)
for x, z in q:
    f.add("alu_machined", cap_screw((x, -2.4, z), (0, -1, 0), 1.7))
f.add("alu_machined", rbox((0, -10, 0), (22, 15.4, 17), 0.8), lathe([(6.2, -3), (6.2, 1.0), (5.0, 1.0), (4.2, 1.6), (5.9, 5.6), (5.5, 5.8), (3.2, 1.4), (1.1, -0.8), (1.0, -3)], 40, 0.15), T=None)
f.geo["alu_machined"][-1] = put(f.geo["alu_machined"][-1], Y)
for s in (-1, 1):  # solenoids with their leads
    T = frame((s * 11, -10.5, 0), (s, 0, 0))
    f.add("anodised_black", lathe([(6, 0), (6, 1), (5.2, 1.4), (5.2, 9.6), (4.2, 10.6), (0, 10.6)], 32, 0.35), T=T)
    f.add("alu_machined", plate(circle(3.4, 6), z0=10.4, z1=12.4, ch=0.3), T=T)
# tank: a cylinder along x with domed ends, girth weld, straps
R, C0 = 15.0, (0, -43, 0)
T = frame(C0, (1, 0, 0), (0, 0, 1))
d = [(R * math.cos(t), 20 + 11.5 * math.sin(t)) for t in np.linspace(0, math.pi / 2, 12)]
f.add("alu_brushed", lathe([(r, -z) for r, z in d[::-1]] + [(R, -0.9), (R + 0.35, -0.5), (R + 0.35, 0.5), (R, 0.9)] + d, 64, 0.2), T=T)
for x in (-13, 13):
    f.add("alu_machined", lathe([(R + 0.1, x - 3), (R + 0.9, x - 3), (R + 0.9, x + 3), (R + 0.1, x + 3)], 56, 0.25), T=T)
    for s in (-1, 1):
        f.add("alu_machined", rbox((x, -43 + 17.4, s * 6), (6, 5.6, 2.4), 0.4), rbox((x, -30 + 7.4, s * 8.2), (6, 18.5, 2.6), 0.4), rbox((x, -13.4 - 3, s * 8.2), (6, 14, 2.6), 0.4))
    f.add("alu_machined", cap_screw((x, -25.6, 7.2), (0, 0, 1), 1.4, 1.4))
f.add("kapton_gold", foil(17, 60, 81, 0.7, 1.6, surface=lambda p: (np.stack([p[..., 0], -43 - (R + 0.2) * np.cos(p[..., 1] / R), (R + 0.2) * np.sin(p[..., 1] / R)], -1),
                                                                  np.stack([np.zeros_like(p[..., 0]), -np.cos(p[..., 1] / R), np.sin(p[..., 1] / R)], -1))))
# end bosses, fill valve, pressure gauge, steel lines with nuts
for s in (-1, 1):
    f.add("alu_machined", lathe([(4.4, 30.4), (4.4, 32.6), (2.4, 32.6), (2.4, 34)], 24, 0.3), plate(circle(3.6, 6), z0=32.6, z1=35, ch=0.35), T=frame(C0, (s, 0, 0)))
f.add("alu_machined", tube(spline([(34.6, -43, 0), (36.4, -42.4, 0), (37, -39, 0), (36.4, -28, 1), (33, -20, 2.5), (26, -15, 4.5), (17, -13, 5), (10, -13, 5)], 1.4), 1.15, 10))
f.add("alu_machined", plate(circle(2.4, 6), z0=0, z1=3.4, ch=0.3), T=frame((11, -13, 5), (1, 0, 0)))
f.add("anodised_black", lathe([(3.2, 0), (3.2, 7), (2.2, 8), (0, 8)], 24, 0.3), T=frame((-6, -17.4, 0), (0, -1, 0)))
f.add("anodised_black", rbox((0, -8, 9.4), (13, 6, 3.0), 0.4))
f.add("wire_white", tube(spline([(21.4, -10, 2), (23.5, -10, 6), (18, -9, 9.8), (6, -8, 11.4)], 1.4), 0.5, 6), tube(spline([(-21.4, -10, 2), (-23.5, -10, 6), (-18, -9, 9.8), (-6, -8, 11.4)], 1.4), 0.5, 6))
hand_over(finish("fuel-small", "cold-gas tank, valve block, lines and nozzle", "fuel", tris_max=25000))
