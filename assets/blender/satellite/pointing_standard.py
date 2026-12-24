"""Pointing: three reaction wheels in one frame. Origin behind the cover, +y out through its window, z = down the body.
wheel_z faces the window; each wheel turns about its own local y."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _wheels import *  # noqa: F401,F403,E402

begin()
p = Node("pointing_standard")


# wheel_z behind the window; x and y side by side deeper in
housing(p, frame((0, -14.6, 0), (0, 1, 0), (0, 0, 1)))
wheel(p, "wheel_z", (0, -12.0, 0), (0, 1, 0))
housing(p, frame((-29, -48, 0), (1, 0, 0), (0, 0, 1)))
wheel(p, "wheel_x", (-26.4, -48, 0), (1, 0, 0))
housing(p, frame((12.5, -48, 19.5), (0, 0, -1), (0, 1, 0)), h=12)
wheel(p, "wheel_y", (12.5, -48, 16.9), (0, 0, -1))
# frame: two side cheeks, a back plate, corner posts
for s in (-1, 1):
    p.add("anodised_black", plate(rrect(66, 78, 3, (0, -43)), [rrect(24, 25, 4, (-17 * k, -48)) for k in (-1, 1)] + [rrect(40, 7, 3, (0, -76))], 0, 1.8, 0.35, dens=0),
          T=frame((0, 0, s * 20.6), (0, 0, s), (0, 1, 0)))
for x in (-31, 31):
    for z in (-20, 20):
        p.add("alu_machined", rbox((x, -43, z), (4, 78, 3.6), 0.5))
p.add("anodised_black", rbox((0, -74, 0), (56, 11, 34), 0.8))
for k in range(9):
    p.add("anodised_black", rbox((-22 + 5.5 * k, -80.4, 0), (1.6, 2.4, 32), 0.3))
p.add("anodised_black", rbox((-24, -66, -22.6), (10, 5, 3.4), 0.4))  # connector on the side the harness comes from
g, C, R = bundle([(-24, -65, -24), (-27, -58, -24.6), (-30, -40, -24.0), (-29.8, -24, -24.0), (-29.2, -17, -25.4)], 4, 0.42, step=3.4, seg=4)
p.add("alu_brushed", rbox((8, -61, -21.6), (18, 7, 1.2), 0.2))
p.add("wire_white", g, lacing(C, 0.4, R), lacing(C, 0.75, R))
s = feet(p)
hand_over(finish("pointing-standard", "three reaction wheels in a machined frame", "pointing", tris_max=20000, merge={"alu_brushed": "alu_machined"}, screws=s,
                 why="a wheel for each axis: spin one up and the satellite turns the other way, so the camera can look three times as far to the side"))
