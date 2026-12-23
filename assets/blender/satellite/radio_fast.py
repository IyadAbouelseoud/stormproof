"""Fast radio: sixteen gold patches fed together make a narrow beam. A finned amplifier hangs below, a horn stands beside."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _aerials import *  # noqa: F401,F403,E402

begin()
r = Node("radio_fast")
s = base(r, "alu_machined")
shield(r, 30, 9)
coax(r, -1, -18), coax(r, 1, -18)
# the array: white board, sixteen cut patches, corporate feed between them
A = UP @ move(-7, 0)
r.add("plastic_white", plate(rrect(60, 60, 2, n=3), z0=3.4, z1=5.4, ch=0.35, dens=16), T=A)
r.add("anodised_black", plate(rrect(56, 56, 2, n=2), z0=1.6, z1=3.4, ch=0.1, bot=False), T=A)
for i in range(4):
    for j in range(4):
        x, y = (i - 1.5) * 14.2, (j - 1.5) * 14.2
        r.add("gold_contact", plate(cut_square(9.4, 9.4, 1.7), z0=5.4, z1=5.6, ch=0.05, bot=False), slab((x * 0 + (1 if i < 2 else -1) * 5.9, 0, 5.46), (2.6, 0.7, 0.12)), T=A @ move(x, y))
    r.add("gold_contact", slab(((i - 1.5) * 14.2 + (7.1 if i in (0, 2) else -7.1), 0, 5.46), (0.8, 43, 0.12)) if i in (0, 2) else slab((0, (i - 2) * 14.2, 5.46), (28.4, 0.8, 0.12)), T=A)
for a in (-1, 1):
    for b in (-1, 1):
        r.add("alu_machined", csk(on(A, a * 27.6, b * 27.6, 5.4), (0, 1, 0), 0.95, sink=0, n=8))
# the horn for commands: a flared square mouth
H = UP @ move(31, 0)
for k in range(4):
    T = H @ rot("z", 90 * k)
    V = [(-3.0, 3.0, 2), (3.0, 3.0, 2), (6.6, 6.6, 19), (-6.6, 6.6, 19)]
    n = unit((0, 17, -3.6))
    I = [(x * 0.88, y * 0.88, z) for x, y, z in V]
    r.add("gold_contact", geo(V, [n] * 4, [(0, 2, 1), (0, 3, 2)]), geo(I, [-n] * 4, [(0, 1, 2), (0, 2, 3)]), geo([V[3], V[2], I[2], I[3]], [(0, 0, 1)] * 4, [(0, 2, 1), (0, 3, 2)]), T=T)
r.add("alu_machined", plate(rrect(15, 15, 2, n=3), z0=1.6, z1=3.6, ch=0.4, bot=False), plate(rrect(8.4, 8.4, 0.6, n=2), z0=3.6, z1=9, ch=0.3, bot=False), T=H)
for a in (-1, 1):
    for b in (-1, 1):
        r.add("alu_machined", cap_screw(on(H, a * 5.8, b * 5.8, 3.6), (0, 1, 0), 0.9, 0.9, washer=False, n=8))
r.add("anodised_black", rbox(on(UP, 31, 26, 3.6), (13, 4.4, 13), 0.6), rbox(on(UP, 31, -26, 3.6), (13, 4.4, 13), 0.6))
for t in (-1, 1):  # copper lines from the amplifier to the horn
    r.add("copper_coil", tube(spline([on(UP, 31, t * 19, 3.4), on(UP, 31, t * 14, 5.4), on(UP, 31, t * 8, 5.0), on(UP, 31, t * 4, 4.6)], 2.4), 0.95, 7))
hand_over(finish("radio-fast", "sixteen gold patches as one antenna, a horn for commands, finned amplifier", "radio", tris_max=13000, screws=s, why="sixteen patches fed together make a narrow beam: twelve times the data, and more power and heat to pay for it"))
