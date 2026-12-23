"""Basic computer: one bare board, a small processor, room left over."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _boards as B  # noqa: E402
from _kit import *  # noqa: F401,F403,E402

c = B.start("basic")
B.board(4)
y = 5.6
B.edge_connectors(y, ((-20, 9, "plastic_white"), (4, 7, "plastic_white")))
B.quad(-6, y, 4, 12, legs=10)
B.memory(14, y, 6)
B.can(29, y, -8, 15, 13, 2.4)
for k in range(3):
    B.tantalum(-34 + 5 * k, y, 16, k == 0)
for r in (0, 1):  # empty holes for a second board nobody paid for
    for k in range(20):
        c.add("gold_contact", lathe([(0.95, 0), (0.95, 0.08), (0.45, 0.08), (0.45, -0.1)], 7, 0), T=frame(((k - 9.5) * 2.4, y, -33 + 4 * r), (0, 1, 0)))
B.small(y, 44, -40, 40, -24, 24)
s = B.posts([(0, 4)], 5.7)
hand_over(finish("computer-basic", "one bare board: a small processor, one memory chip, two connectors", "computer", tris_max=11000, screws=s, why="one board, half a watt; it fills up after a few passes"))
