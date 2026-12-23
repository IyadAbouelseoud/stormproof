"""Precise pointing: a star camera that looks out of the window and four smaller wheels leaning on a block behind it.
Any three of the four can do the work, and the star camera knows where it looks to a few thousandths of a degree."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _wheels import *  # noqa: F401,F403,E402

begin()
p = Node("pointing_precise")
Y = frame((0, 0, 0), (0, 1, 0), (0, 0, 1))
s = feet(p)
# star camera: a baffle in the window with knife edges down to a small lens
rings = []
for k in range(6):
    r, y = 16.4 - 1.35 * k, 3.4 - 4.6 * k
    rings += [(r, y), (r - 1.5, y - 0.5), (r, y - 1.0)]
p.add("anodised_black", lathe([(10.6, -38), (13.4, -38), (13.4, -24), (18.6, 1.0), (18.6, 4.6), (17.4, 4.6), *rings, (7.6, -24.5), (7.6, -26)], 40, 0.25), T=Y)
p.add("alu_machined", lathe([(7.7, -23.8), (6.8, -23.8), (6.5, -24.4)], 28, 0.15), lathe([(18.7, 1.6), (19.4, 1.6), (19.4, 3.2), (18.7, 3.2)], 40, 0.25), T=Y)
p.add("glass_lens", lathe([(7.4, -26.0), (5.4, -25.0), (2.8, -24.4), (0, -24.2)], 24, 0), T=Y)
p.add("alu_machined", plate(rrect(72, 48, 3), [circle(15.0, 32)], -17.0, -14.6, 0.4, dens=18), T=Y)
for a in range(4):
    t = math.radians(45 + 90 * a)
    p.add("alu_machined", cap_screw((17.4 * math.cos(t), -14.6, 17.4 * math.sin(t)), (0, 1, 0), 1.2, 1.2, washer=False))
for x in (-33, 33):
    for z in (-20.5, 20.5):
        p.add("alu_machined", rbox((x, -9.4, z), (5, 11.4, 5), 0.6), rbox((x, -47, z), (4, 60, 4), 0.5))
p.add("anodised_black", rbox((0, -36, 0), (32, 8, 32), 0.8), T=None)
p.add("radiator_white", rbox((0, -36, 16.4), (24, 5.6, 0.8), 0.2), rbox((0, -36, -16.4), (24, 5.6, 0.8), 0.2))
# central block with four sloping faces, a wheel on each
p.add("alu_machined", rbox((0, -60, 0), (16, 40, 26), 1.2), rbox((0, -83, 0), (72, 4, 46), 0.8))
for name, sx, sz in (("wheel_x", 1, 1), ("wheel_y", -1, 1), ("wheel_z", -1, -1), ("wheel_s", 1, -1)):
    ax = unit((sx * 0.72, 0.62, sz * 0.31))
    pos = np.array((sx * 17.5, -66, sz * 14.6))
    M = axis_frame(pos, ax)
    T = frame(pos, ax, M[:3, 2])
    housing(p, T, 13.4, 10.6, 5)
    wheel(p, name, pos + ax * 1.6, ax, 12.6, 36)
    p.add("alu_machined", rbox((0, 0, -5), (15, 15, 9), 0.8), T=T)
    wires(p, [on(T, 0, -11, -1.4), on(T, 0, -13, -5), np.array((sx * 9, -80, sz * 20))], 3, [], r=0.4)
for k in range(9):  # drive electronics under the floor, finned
    p.add("anodised_black", rbox((-28 + 7 * k, -87.6, 0), (1.6, 5.4, 40), 0.3))
p.add("copper_coil", rbox((34.4, -60, 0), (1.2, 44, 14), 0.3), rbox((-34.4, -60, 0), (1.2, 44, 14), 0.3))
hand_over(finish("pointing-precise", "star camera in the window, four reaction wheels in a pyramid behind it", "pointing", tris_max=26000, screws=s,
                 why="a star camera and a fourth wheel: it knows exactly where it looks, can look twice as far to the side, and still points if one wheel stops"))
