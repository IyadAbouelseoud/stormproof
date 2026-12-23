"""Basic pointing: three magnetic coils that push against the Earth's field, and a compass. No wheel, nothing turns."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _wheels import *  # noqa: F401,F403,E402

begin()
p = Node("pointing_basic")
Y = frame((0, 0, 0), (0, 1, 0), (0, 0, 1))
s = feet(p)
p.add("alu_machined", plate(rrect(74, 50, 3), [rrect(24, 20, 5, (a * 15.5, 0)) for a in (-1, 1)] + [circle(2.2, 10, (a * 36, b * 21)) for a in (-1, 1) for b in (-1, 1) if 0], -13.4, -11.4, 0.4, dens=16), T=Y)
for x in (-33, 33):
    for z in (-21, 21):
        p.add("alu_machined", rbox((x, -7.6, z), (5, 8, 5), 0.6))
# the flat coil: one winding seen on edge behind the window, on a black former
for k in range(5):
    P = rrect(60 - 2.0 * k, 41 - 2.0 * k, 13 - k, n=5)
    P = np.c_[P, np.zeros(len(P))]
    for z in (-10.4, -8.7, -7.0):
        p.add("copper_coil", tube(P + (0, 0, z), 0.95, 5, closed=True), T=Y)
for a in (0, 90, 180, 270):
    w = 31 if a % 180 == 0 else 21
    p.add("anodised_black", rbox((w - 5 if a % 180 == 0 else w - 5, 0, -8.6), (12, 7, 6.6), 0.6), T=Y @ rot("z", a))
# board with the magnetometer in the middle of the coil
p.add("pcb_green", plate(rrect(28, 24, 1.5, n=3), z0=-11.4, z1=-9.8, ch=0.2), T=Y)
p.add("alu_machined", rbox((0, 0, -8.2), (11, 11, 3.2), 0.5), lathe([(1.6, -6.6), (1.6, -6.3), (0, -6.3)], 14, 0.1), T=Y)
p.add("chip_black", rbox((9.6, 5, -9.2), (5, 5, 1.2), 0.15), rbox((-9.6, -5, -9.3), (4, 6, 1.0), 0.15), T=Y)
for k in range(6):
    p.add("plastic_white" if k % 2 else "chip_black", slab((-11 + 3.2 * k + (6 if k > 2 else 0), 9, -9.4), (1.1, 2, 0.8)), T=Y)
header(p, Y @ move(0, 0, -9.8), 0, -11.5, 8, h=4.2)
# two rods with their windings, held in clamps behind the plate
for (x, z, ax) in ((0, -15.5, (1, 0, 0)), (23, 6, (0, 0, 1))):
    ln = 62 if ax[0] else 34
    T = frame((x if not ax[0] else -5, -21, z), ax)
    p.add("anodised_black", lathe([(0, -ln / 2 - 3), (4.4, -ln / 2 - 3), (4.4, ln / 2 + 3), (0, ln / 2 + 3)], 20, 0.5), T=T)
    p.add("copper_coil", lathe([(5.0 + 0.28 * (k % 2), -ln / 2 + 2 + k * (ln - 4) / 44) for k in range(45)], 20, 0), T=T)
    for q in (-1, 1):
        p.add("alu_machined", rbox((0, 0, q * ln / 2), (13, 13, 4.4), 0.8), T=T)
        p.add("alu_machined", rbox(on(T, 0, 0, q * ln / 2) + (0, 5.4, 0), (4.4, 9, 9) if ax[0] else (9, 9, 4.4), 0.5))
wires(p, [(-5, -7.6, 17.5), (-6, -8, 22), (-12, -14, 24.6), (-20, -22, 22), (-26, -30, 14)], 5, [0.4, 0.7], step=2.8)
hand_over(finish("pointing-basic", "three magnetic coils and a compass: a flat winding, two rods", "pointing", tris_max=16000, screws=s,
                 why="coils push against the Earth's field: cheap and nothing wears out, but slow, so the camera only looks straight down"))
