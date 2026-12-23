"""Standard computer: two stacked boards, power below and processor above."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _boards as B  # noqa: E402
from _kit import *  # noqa: F401,F403,E402

c = B.start("standard")
B.board(8)
y = 9.6
B.edge_connectors(y, ((-23, 9, "plastic_white"), (-8, 7, "plastic_white"), (6, 7, "chip_black"), (22, 10, "plastic_white")))
B.quad(-14, y, 6, 15)
c.add("alu_machined", plate(rrect(18, 13, 1, n=3), z0=0, z1=2.6, ch=0.4, bot=False), T=frame((14, y, 8), (0, 1, 0)))
B.used.append((14, 8, 19, 14))
B.small(y, 36, -40, 40, -22, 24)
B.used.clear()
B.stacking(9.8, 21.8)
B.board(22)
y = 23.6
B.quad(-18, y, 2, 17, 1.6, 15)
B.memory(8, y, -8), B.memory(8, y, 6)
B.can(29, y, 0, 21, 24)
c.add("alu_machined", rbox((-1, y + 0.9, 18), (7.2, 1.8, 3.2), 0.6))
B.used.append((-1, 18, 8, 4))
for k in range(4):
    B.tantalum(-34 + 5 * k, y, 20, k == 3)
B.edge_connectors(y, ((12, 7, "chip_black"), (26, 7, "chip_black")))
B.small(y, 56, -42, 42, -24, 28)
s = B.posts([(0, 8), (9.6, 22)], 23.7)
hand_over(finish("computer-standard", "two boards on stand-offs: power below, processor and memory above", "computer", tris_max=20000, screws=s, why="a second board for memory: four times the room of the basic one"))
