"""Budget camera: a small fixed-focus lens on a bare board. Cheap for reasons you can see: 25 mm of glass, no focus ring, no
blanket, the sensor board open at the back. Local axes: +y out of the end of the satellite, origin on the flange."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _optics import *  # noqa: F401,F403,E402

begin()
c = Node("camera_budget")
add = c.add
S = 40
screws = flange(c, 15.4, 36, [round_poly([(a * 14, b * 30), (a * 30, b * 30), (a * 30, b * 14)][:: a * b], 3) for a in (-1, 1) for b in (-1, 1)])  # pocketed to save weight
# --- barrel: threaded front, one lock ring, a small lens well down the bore
add("alu_machined", lathe([(21.0, 2.2), (21.0, 3.6), (16.6, 3.6)], S, 0.3), T=UP_)
for a in range(4):
    t = math.radians(45 + 90 * a)
    add("alu_machined", csk((18.9 * math.cos(t), 3.65, 18.9 * math.sin(t)), (0, 1, 0), 1.05, sink=0))
out = [(16.6, 2.2), (16.6, 8.0), (15.6, 8.6), (13.6, 8.6), (13.4, 7.9)]
r, y = 13.4, 7.7
bore = []
for k in range(4):
    bore += [(r, y), (r - 0.5, y - 0.3), (r, y - 0.6)]
    y -= 0.7
add("anodised_black", lathe(out, S, 0.35), lathe([(7.6, -9), (7.6, 1.2), (10.2, 1.6), (10.2, 3.2), (13.0, 4.4), *bore[::-1], (13.4, 7.9)][::-1], S, 0.12), T=UP_)
add("alu_machined", lathe([(10.4, 3.1), (9.4, 3.1), (9.0, 2.5)], S, 0.15), T=UP_)
add("glass_lens", lathe(dome(9.6, 2.6), S, 0), T=ay(1.0))
# --- behind the flange: plain barrel, set screw with a dab of sealant
add("anodised_black", lathe([(12.0, -24), (15.2, -24), (15.2, -14.4), (14.4, -13.8), (14.4, -11.2), (15.2, -10.6), (15.2, 0.1)], S, 0.3), T=UP_)
for a in range(3):
    t = math.radians(20 + 120 * a)
    d = np.array([math.cos(t), 0, math.sin(t)])
    add("alu_machined", cap_screw(d * 14.4 + (0, -12.5, 0), d, 1.0, 1.4, washer=False))
    add("plastic_blue", rbox(d * 15.9 + (0, -12.5, 0), (0.8, 1.2, 1.0), 0.3))
# --- the board itself, open: carrier, sensor board, processor board
add("alu_machined", plate(rrect(46, 46, 3), [circle(12.4, 28)] + screw_holes([(a * 19, b * 19) for a in (-1, 1) for b in (-1, 1)], 1.3), -26.4, -24, 0.4, dens=11), T=UP_)
for y0, y1, w in ((-30.6, -29.0, 44), (-39.0, -37.4, 44)):
    add("pcb_green", plate(rrect(w, w, 2), [circle(1.4, 10, (a * 19, b * 19)) for a in (-1, 1) for b in (-1, 1)], y0, y1, 0.2, dens=9), T=UP_)
for a in (-1, 1):
    for b in (-1, 1):
        T = frame((a * 19, 0, b * 19), (0, 1, 0))
        add("brass", plate(circle(2.3, 6), z0=-29, z1=-26.4, ch=0.2), plate(circle(2.3, 6), z0=-37.4, z1=-30.6, ch=0.2), T=T)
        add("alu_machined", cap_screw((a * 19, -39.0, b * 19), (0, -1, 0), 1.5, 1.4, washer=False))
DN = frame((0, -39.0, 0), (0, -1, 0), (0, 0, 1))
add("chip_black", rbox((-6, 4, 0.8), (14, 14, 1.3), 0.15), rbox((9, 8, 0.6), (7, 9, 1.0), 0.12), rbox((9, -4, 0.6), (6, 5, 1.0), 0.12), T=DN)
for k in range(12):
    t = (k - 5.5) * 1.0
    for sx, sy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        add("alu_machined", slab((-6 + sx * 7.8 + (t if sy else 0), 4 + sy * 7.8 + (t if sx else 0), 0.2), (1.5 if sx else 0.45, 1.5 if sy else 0.45, 0.35)), T=DN)
for k in range(9):
    add("chip_black" if k % 3 else "plastic_white", rbox((-17 + (k % 5) * 3.4, -10 - (k // 5) * 3.0, 0.4), (2.0, 1.1, 0.8), 0.1), T=DN)
header(c, DN, 8, -16.5, 8, h=4.2)
wires(c, [on(DN, 8, -22, 2.0), on(DN, 8, -26, 3.0), on(DN, 4, -29, 0), on(DN, -4, -30, -5)], 5, [0.6], r=0.42, step=2.2)
hand_over(finish("camera-budget", "small fixed-focus lens on an open board stack", "camera", tris_max=16000, screws=screws,
                 why="25 mm of glass and a fixed focus: light, short, and blind to anything under 30 m"))
