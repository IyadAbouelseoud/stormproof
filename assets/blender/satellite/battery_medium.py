"""Battery: six cells in a machined cradle. Origin = foot, +y up; the terminal side faces +z."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _kit import *  # noqa: F401,F403,E402

begin()
b = Node("battery_medium")
cells = [(x, y) for x in (-20.6, 0, 20.6) for y in (14.2, 35.4)]
Z = frame((0, 0, 0), (0, 0, 1))
b.add("alu_machined", plate(rrect(67, 66, 3), screw_holes([(a * 29, c * 28) for a in (-1, 1) for c in (-1, 1)], 1.6) + [rrect(40, 40, 4)], 0, 2.4, 0.4, dens=9), T=frame((0, 0, 0), (0, 1, 0), (0, 0, 1)))
for z0, z1 in ((22, 27), (-27, -22)):
    b.add("alu_machined", plate(rrect(66, 47, 5, (0, 25.2)), [circle(9.5, 28, c) for c in cells] + [circle(2.0, 14, (x, 24.8)) for x in (-10.3, 10.3)], z0, z1, 0.45), T=Z)
for x in (-10.3, 10.3):  # tie rods
    b.add("alu_machined", lathe([(0, -29), (1.6, -29), (1.6, 29), (0, 29)], 12, 0.3), hexnut((0, 0, 27), (0, 0, 1), 2.8, 2.2), T=Z @ move(x, 24.8))
for x, y in cells:
    T = Z @ move(x, y)
    b.add("plastic_blue", lathe([(6.4, -32), (8.4, -32), (9.2, -31.2), (9.2, 30.2), (8.4, 31.6), (6.6, 31.6)], 36, 0.3), T=T)
    b.add("alu_machined", lathe([(7.2, 31.2), (6.2, 31.2), (5.2, 30.7), (3.4, 30.7), (3.2, 32.4), (0, 32.4)], 28, 0.2), lathe([(0, -31.8), (7.4, -31.8)], 24, 0.1), T=T)
# nickel straps with weld dimples, series pairs
for x in (-20.6, 0, 20.6):
    b.add("solar_grid", plate(rrect(8, 29, 3.4, (x, 24.8)), [rrect(1.2, 5, 0.5, (x, y), 3) for y in (14.2, 35.4)], 32.4, 32.7, 0.08), T=Z)
    for y in (14.2, 35.4):
        for a, c in ((-2.2, -1), (2.2, -1), (-2.2, 1), (2.2, 1)):
            b.add("solar_grid", lathe([(0.7, 32.7), (0.45, 32.5), (0, 32.45)][::-1], 8, 0), T=Z @ move(x + a, y + c * 1.6))
b.add("solar_grid", rbox((-10.3, 37.6, 32.55), (14, 4, 0.3), 0.08), rbox((10.3, 12, 32.55), (14, 4, 0.3), 0.08))
b.add("plastic_blue", rbox((0, 24.8, 33.1), (9, 2.6, 0.7), 0.15))
# kapton band round the pack between the plates, and the balance board on top
per = [(-33, 3.6), (33, 3.6), (33, 47.6), (-33, 47.6)]
for s, (d, c, w) in enumerate((((0, 1, 0), (0, 45.2, 0), 62), ((1, 0, 0), (30.2, 25, 0), 42), ((-1, 0, 0), (-30.2, 25, 0), 42))):
    b.add("kapton_gold", foil(w, 43, 70 + s, 0.9, 2.0, hold=1.0) if s == 0 else foil(43, w, 70 + s, 0.9, 2.0, hold=1.0), T=frame(c, d, (0, 0, 1) if s == 0 else (0, 1, 0)))
b.add("pcb_green", plate(rrect(40, 12, 1), z0=48.9, z1=50.1, ch=0.15), T=frame((0, 0, 24.5), (0, 1, 0), (0, 0, 1)))
b.add("plastic_white", rbox((-12, 51.0, 28), (9, 3.4, 5.4), 0.4), rbox((3, 51.0, 28), (7, 3.4, 5.4), 0.4))
for k in range(7):
    b.add("plastic_blue", rbox((12 + (k % 4) * 2.0, 50.4, 22 + (k // 4) * 2.6), (1.2, 0.7, 1.9), 0.12))
g, C, R = bundle([(-12, 51, 31), (-13, 51, 35), (-17, 48.5, 37.5), (-22, 43, 38), (-25, 39.6, 38)], 5, 0.5, step=1.8, seg=6)
b.add("wire_white", g, lacing(C, 0.4, R), lacing(C, 0.7, R))
hand_over(finish("battery-medium", "six cells in a machined cradle, nickel straps, kapton, balance board, lead", "battery", tris_max=30000))
