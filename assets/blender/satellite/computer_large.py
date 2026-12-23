"""Large computer: a card cage. Three cards slide into a ribbed aluminium box that carries their heat away; the memory card on
top is open and full of chips."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _boards as B  # noqa: E402
from _kit import *  # noqa: F401,F403,E402

c = B.start("large")
Y = frame((0, 0, B.ZC), (0, 1, 0), (0, 0, 1))
# box: floor, two finned walls, a back; open to the front where the connectors are
c.add("alu_machined", plate(notched(90, 80, 9, 9), z0=0, z1=2.2, ch=0.35, dens=20), T=Y)
for a in (-1, 1):
    c.add("anodised_black", rbox((a * 37.6, 20, B.ZC), (2.4, 36, 60), 0.4))
    for k in range(7):
        c.add("anodised_black", rbox((a * 40.4, 5 + 5 * k, B.ZC), (4.0, 1.3, 58), 0.3))
c.add("anodised_black", rbox((0, 20, -33.6), (74, 36, 2.2), 0.4))
for y in (8, 20):  # two cards seen from their front edge, with ejector levers
    c.add("pcb_green", plate(rrect(72, 58, 1, (0, 3), n=2), z0=y, z1=y + 1.6, ch=0.2, dens=0), T=Y)
    B.used.clear()
    B.edge_connectors(y + 1.6, ((-20, 11, "plastic_white"), (0, 9, "chip_black"), (20, 11, "plastic_white")), 5.0)
    c.add("chip_black", rbox((-8, y + 2.6, 12), (16, 1.6, 16), 0.2))
    B.can(16, y + 1.6, 12, 18, 15, 3)
    for a in (-1, 1):
        c.add("plastic_blue", rbox((a * 33.6, y + 2.6, 27.6), (3, 3.4, 8), 0.5))
# lid: a cold plate with the memory card on it
c.add("alu_machined", plate(rrect(82, 66, 3), [circle(2.4, 12, (a * 32, b * 26)) for a in (-1, 1) for b in (-1, 1)], 37.6, 40.4, 0.45, dens=20), T=Y)
B.used.clear()
c.add("pcb_green", plate(notched(80, 64, 9, 9), z0=43.4, z1=45, ch=0.2, dens=16), T=Y)
y = 45
for i in range(4):
    for j in range(2):
        B.memory(-22.5 + 15 * i, y, -14 + 13 * j)
B.can(0, y, 14, 26, 12, 3.0)
for k in range(3):
    B.tantalum(-32 + 5 * k, y, 14, k == 1), B.tantalum(22 + 5 * k, y, 14, False)
B.edge_connectors(y, ((-18, 13, "plastic_white"), (12, 13, "chip_black")), 5.0)
B.small(y, 30, -34, 34, -30, 22)
wires(c, [(-20, 12.3, 34), (-21, 12.6, 38), (-22, 24, 40.4), (-19, 44, 39), (-18, 47.7, 36)], 7, [0.35, 0.65], step=3, r=0.42)
s = B.posts([(2.2, 37.6), (40.4, 43.4)], 45.1)
hand_over(finish("computer-large", "card cage: two cards in a finned box, a memory card with eight chips on a cold plate", "computer", tris_max=20000, screws=s, why="eight memory chips on a cold plate and a box that sheds their heat"))
