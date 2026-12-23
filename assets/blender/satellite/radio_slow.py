"""Slow radio: one small board and four spring tapes that open into a cross. No patch: it whispers in every direction."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _aerials import *  # noqa: F401,F403,E402

begin()
r = Node("radio_slow")
s = base(r, "pcb_green", [circle(9, 24)])
# matching network round a hole in the middle, open to see
for k in range(4):
    T = UP @ rot("z", 45 + 90 * k)
    r.add("copper_coil", coil(2.6, 4, 7.5, 0.42, seg=9), T=T @ frame((15.5, 0, 4.7), (0, 1, 0)))
    r.add("plastic_white", rbox((22, 0, 2.5), (3, 5, 1.8), 0.3), T=T)
    r.add("chip_black", rbox((22, 7, 2.4), (3.4, 3, 1.6), 0.2), T=T)
    r.add("gold_contact", slab((26, 0, 1.68), (6, 1.4, 0.12)), slab((12, 0, 1.68), (4, 1.4, 0.12)), T=T)
r.add("gold_contact", lathe([(11, 1.6), (11, 1.7), (9.2, 1.7)], 28, 0), T=UP)
r.add("plastic_white", lathe([(6.2, -3), (6.2, 3.2), (4.4, 3.8), (0, 3.8)], 24, 0.4), T=UP)
# four tapes chase each other round the edge
folded(r, 1, (35.0, -35.5), (-1, 0, 0), 60, 54)
folded(r, 4, (-35.5, -35.0), (0, 0, 1), 60, 54)
folded(r, 2, (-35.0, 35.5), (1, 0, 0), 60, 54)
folded(r, 3, (35.5, 35.0), (0, 0, -1), 60, 54)
# below: one bare board with a small can
r.add("pcb_green", plate(rrect(66, 66, 2, n=3), z0=-7.6, z1=-6.0, ch=0.2), T=UP)
for a in (-1, 1):
    for b in (-1, 1):
        r.add("brass", plate(circle(2.4, 6), z0=-6, z1=0, ch=0.2), T=UP @ move(a * 29, b * 29))
D = frame((0, -7.6, 0), (0, -1, 0), (0, 0, 1))
r.add("alu_machined", plate(rrect(26, 20, 1.4, (-10, 6), n=3), z0=0, z1=3.2, ch=0.4), T=D)
r.add("chip_black", rbox((16, 8, 0.8), (10, 10, 1.4), 0.15), rbox((14, -10, 0.7), (7, 5, 1.2), 0.15), T=D)
header(r, D, -10, -24, 9, h=4.4)
hand_over(finish("radio-slow", "one bare board, matching coils, four folded tape antennas", "radio", tris_max=13000, screws=s, why="tapes that open into a cross are heard from any side, so nothing has to be aimed; the price is a trickle of data"))
