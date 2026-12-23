"""Standard radio: a shielded transmitter under the plate, one patch antenna for data, two folded tapes for commands."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _aerials import *  # noqa: F401,F403,E402

begin()
r = Node("radio_standard")
s = base(r)
shield(r, 24)
coax(r, -1), coax(r, 1)
patch(r, 0, 0)
for t in (-1, 1):
    r.add("alu_machined", rbox((t * 25, 2.9, t * 6), (11, 2.6, 14), 0.4))
    r.add("gold_contact", rbox((t * 32, 1.68, t * 24), (1.2, 0.12, 15), 0.03), rbox((t * 28, 1.68, t * 16.5), (9, 0.12, 1.2), 0.03))
    for k in range(5):
        r.add("anodised_black", slab((t * (-17 - 3.2 * k), 2.0, t * 18), (1.8, 0.8, 1.0)))
folded(r, 1, (35.5, -35.0), (-1, 0, 0))
folded(r, 2, (-35.5, 35.0), (1, 0, 0))
hand_over(finish("radio-standard", "shielded can on a board, one patch antenna, two folded tape antennas", "radio", tris_max=12000, screws=s, why="the patch looks one way and is two hundred times quicker there; the tapes stay for commands"))
