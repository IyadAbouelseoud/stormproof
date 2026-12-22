"""Pointing: three reaction wheels in one frame. Origin behind the cover, +y out through its window, z = down the body.
wheel_z faces the window; each wheel turns about its own local y."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _kit import *  # noqa: F401,F403,E402

begin()
p = Node("pointing_standard")


def housing(T, R=18.6, h=12.0):
    """Open cup with three windows and a rim; the wheel turns inside. T puts local z on the wheel axis, floor at z=0."""
    p.add("alu_machined", lathe([(0, -1.2), (R + 1.4, -1.2), (R + 1.4, 1.4), (R + 0.3, 1.4), (R + 0.3, 0.6), (5, 0.6), (5, 2.2), (0, 2.2)], 44, 0.3), T=T)
    p.add("alu_machined", lathe([(R + 0.3, h - 2.2), (R + 1.6, h - 2.2), (R + 1.6, h), (R + 0.3, h), (R + 0.3, h - 2.2)], 44, 0.3), T=T)
    for k in range(6):
        a = math.radians(30 + 60 * k)
        q = rbox((R + 0.95, 0, h / 2 - 0.4), (1.3, 5.2, h - 2.6), 0.25)
        p.add("alu_machined", q, T=T @ rot("z", math.degrees(a)))
        p.add("alu_machined", csk((math.cos(a) * (R + 0.95), math.sin(a) * (R + 0.95), h), (0, 0, 1), 0.62, sink=-0.02, n=10), T=T)


def wheel(name, pos, axis, R=17.4):
    """Heavy brass rim, dished web with holes, black motor hub. The node's y is the spin axis."""
    y = unit(axis)
    up = np.array((0.0, 0, 1)) if abs(y[2]) < 0.9 else np.array((1.0, 0, 0))
    M = np.eye(4)
    M[:3, 1], M[:3, 2], M[:3, 0], M[:3, 3] = y, up, np.cross(y, up), pos
    n = Node(name, p, M)
    L = frame((0, 0, 0), (0, 1, 0), (0, 0, 1))
    n.add("brass", lathe([(R - 4.2, 1.6), (R - 4.2, 0.4), (R - 0.4, 0), (R, 0.6), (R, 7.2), (R - 0.5, 7.8), (R - 3.6, 7.8), (R - 4.2, 7.0), (R - 4.2, 4.6)], 60, 0.25), T=L)
    n.add("alu_machined", plate(circle(R - 3.9, 60), [circle(2.7, 20, (8.9 * math.cos(a), 8.9 * math.sin(a))) for a in np.arange(6) * math.pi / 3], 2.6, 4.8, 0.35), T=L)
    n.add("anodised_black" if name == "wheel_z" else "alu_machined", lathe([(5.6, 2.2), (5.6, 6.2), (4.6, 7.0), (2.4, 7.0), (2.4, 6.4), (0, 6.4)], 40, 0.3), T=L)
    for k in range(3):
        a = k * 2 * math.pi / 3
        n.add("alu_machined", csk((3.7 * math.cos(a), 3.7 * math.sin(a), 7.0), (0, 0, 1), 0.7, sink=0, n=10), T=L)
    n.add("anodised_black" if name == "wheel_z" else "alu_machined", rbox((R - 2.1, 0, 7.82), (2.2, 1.1, 0.1), 0.02), T=L)  # the mark that lets the eye see it turn
    return n


# wheel_z behind the window; x and y side by side deeper in
housing(frame((0, -14.6, 0), (0, 1, 0), (0, 0, 1)))
wheel("wheel_z", (0, -12.0, 0), (0, 1, 0))
housing(frame((-29, -48, 0), (1, 0, 0), (0, 0, 1)))
wheel("wheel_x", (-26.4, -48, 0), (1, 0, 0))
housing(frame((12.5, -48, 19.5), (0, 0, -1), (0, 1, 0)), h=12)
wheel("wheel_y", (12.5, -48, 16.9), (0, 0, -1))
# frame: two side cheeks, a back plate, corner posts
for s in (-1, 1):
    p.add("alu_machined", plate(rrect(66, 78, 3, (0, -43)), [rrect(24, 25, 4, (-17 * k, -48)) for k in (-1, 1)] + [rrect(40, 7, 3, (0, -76))], 0, 1.8, 0.35, dens=9),
          T=frame((0, 0, s * 20.6), (0, 0, s), (0, 1, 0)))
for x in (-31, 31):
    for z in (-20, 20):
        p.add("alu_machined", rbox((x, -43, z), (4, 78, 3.6), 0.5))
        p.add("alu_machined", cap_screw((x, -4, z), (0, 1, 0), 1.3, 1.2, washer=False))
p.add("anodised_black", rbox((0, -74, 0), (56, 11, 34), 0.8))
for k in range(9):
    p.add("anodised_black", rbox((-22 + 5.5 * k, -80.4, 0), (1.6, 2.4, 32), 0.3))
p.add("anodised_black", rbox((-24, -66, -22.6), (10, 5, 3.4), 0.4))  # connector on the side the harness comes from
g, C, R = bundle([(-24, -65, -24), (-27, -58, -24.6), (-30, -40, -24.0), (-29.8, -24, -24.0), (-29.2, -17, -25.4)], 4, 0.42, step=2.6, seg=5)
p.add("alu_brushed", rbox((8, -61, -21.6), (18, 7, 1.2), 0.2))
p.add("wire_white", g, lacing(C, 0.4, R), lacing(C, 0.75, R))
hand_over(finish("pointing-standard", "three reaction wheels in a machined frame", "pointing", tris_max=45000, merge={"alu_brushed": "alu_machined"}))
