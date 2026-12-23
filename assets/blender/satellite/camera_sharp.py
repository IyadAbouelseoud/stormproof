"""Sharp camera: a small reflecting telescope. 80 mm of aperture, a hood as long as it is wide, a secondary mirror on four vanes,
a mirror at the far end, and a motor that moves the focus. Local axes: +y out of the end of the satellite, origin on the flange."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _optics import *  # noqa: F401,F403,E402

begin()
c = Node("camera_sharp")
add = c.add
SEG, HOOD, MIRROR = 56, 34.0, -92.0
screws = flange(c, 40.0, SEG)
# --- hood and tube in one: outside, lip, then down the bore past the baffle rings to the mirror
inner = []
for y in np.arange(HOOD - 7, MIRROR + 10, -11.0):
    inner += [(40.0, y + 1.0), (38.2, y), (40.0, y - 1.0)]
add("carbon_black", lathe([(43.6, 4.6), (43.6, HOOD - 2.0), (42.6, HOOD), (40.8, HOOD), (40.0, HOOD - 1.4), *inner, (40.0, MIRROR - 3)], SEG, 0.35), T=UP_)
add("alu_machined", lathe([(45.2, 2.2), (45.2, 4.4), (43.5, 5.0)], SEG, 0.3), T=UP_)
for a in range(12):
    t = math.radians(15 + 30 * a)
    if abs(math.cos(t) * math.sin(t)) < 0.46:  # not under the corner screws
        add("alu_machined", csk((44.4 * math.cos(t), 4.45, 44.4 * math.sin(t)), (0, 1, 0), 0.62, sink=0, n=8))
add("alu_machined", lathe([(43.55, 17.0), (44.3, 17.0), (44.3, 20.0), (43.55, 20.0)], SEG, 0.25), T=UP_)  # stiffening ring
# --- spider and secondary mirror cell
Y2 = 14.0
for a in range(4):
    T = rot("y", 45 + 90 * a)
    add("anodised_black", rbox((25.4, Y2 + 1.5, 0), (29.4, 9.0, 0.9), 0.15), T=T)
    add("titanium_dark", rbox((38.6, Y2 + 1.5, 0), (2.6, 6.5, 4.6), 0.4), T=T)
add("anodised_black", lathe([(0, Y2 + 9), (6.4, Y2 + 9), (11.2, Y2 + 6.4), (11.6, Y2 + 5), (11.6, Y2 - 7), (10.4, Y2 - 9), (0, Y2 - 9)][::-1], 36, 0.4), T=UP_)
for a in range(3):  # tilt screws on its back
    t = math.radians(90 + 120 * a)
    add("alu_machined", cap_screw((5.0 * math.cos(t), Y2 + 9.0, 5.0 * math.sin(t)), (0, 1, 0), 1.2, 1.2, washer=False))
add("alu_machined", lathe([(1.5, 0), (1.5, 1.0), (0, 1.0)], 12, 0.2), T=ay(Y2 + 9))
add("mirror_glass", lathe([(0, -1.2), (10.2, 0)], 32, 0), T=ay(Y2 - 9.1))
# --- primary mirror: a dished ring with a light shield standing in its middle hole
R = np.linspace(9.0, 39.4, 9)
add("mirror_glass", lathe([(r, MIRROR + 7.5 * (r / 39.4) ** 2) for r in R][::-1], SEG, 0), T=UP_)
add("anodised_black", lathe([(9.2, MIRROR - 1), (9.2, MIRROR + 2), (7.0, MIRROR + 46), (6.4, MIRROR + 46), (8.2, MIRROR + 2)], 32, 0.15), T=UP_)
add("glass_lens", lathe(dome(8.0, 1.6), 28, 0), T=ay(MIRROR + 3))
# --- outside of the tube below the flange: gold blanket between two rings, titanium flexures
add("carbon_black", lathe([(40.6, MIRROR - 3), (41.2, MIRROR - 2), (41.2, 0.1)], SEG, 0.3), T=UP_)
per, wrap = tube_wrap(41.3)
add("kapton_gold", put(foil(per, 46, 71, 1.0, 2.2, hold=1.6, surface=wrap, period=True, cap=lambda p: 1.5, anchors=[(x, s * 23) for x in np.linspace(-per / 2, per / 2, 7) for s in (-1, 1)]), move(0, -31, 0)))
for y in (-6.4, -56.0):
    add("alu_machined", lathe([(41.2, y - 1.8), (42.1, y - 1.8), (42.1, y + 1.8), (41.2, y + 1.8)], SEG, 0.3), T=UP_)
for a in range(3):
    T = rot("y", 30 + 120 * a)
    add("titanium_dark", plate(rrect(11, 20, 2), [rrect(6.4, 1.0, 0.4, (1.6, y), 2) for y in (-5, 0, 5)] + [rrect(6.4, 1.0, 0.4, (-1.6, y), 2) for y in (-2.5, 2.5)], 0, 1.4, 0.2), T=T @ frame((0, -70, 41.3), (0, 0, 1)))
    for y in (-78.2, -61.8):
        add("alu_machined", cap_screw(on(T, 0, y, 42.6), T[:3, 2], 1.5, 1.4, washer=False))
# --- focus: a slim motor beside the tube turns a lead screw that carries the sensor box
FX, FZ = 35.4, 35.4
T = frame((FX, 0, FZ), (0, 1, 0))
add("anodised_black", plate(rrect(12, 12, 2), z0=-82, z1=-60, ch=0.6), T=T)
add("alu_machined", plate(rrect(12.6, 12.6, 2), z0=-60, z1=-57.6, ch=0.35), lathe([(0, -57.6), (3.4, -57.6), (3.4, -55), (1.2, -55), (1.2, -50), (0, -50)], 16, 0.2), T=T)
add("brass", lathe([(1.3 + 0.25 * (k % 2), -96 + 0.9 * k) for k in range(16)], 12, 0), T=T)
add("alu_machined", rbox((FX - 2, -99.5, FZ - 2), (15, 5, 15), 0.6))
wires(c, [(FX + 4, -80, FZ - 7), (FX + 4.6, -90, FZ - 8), (FX + 3, -104, FZ - 8), (30.5, -112, 24)], 4, [0.5], r=0.4)
# --- sensor box at the back: finned, white lid, copper strap that takes its heat to the frame
B = 62.0
add("carbon_black", plate(circle(41.0, SEG), [], MIRROR - 7, MIRROR - 3, 0.6), T=UP_)
add("anodised_black", plate(rrect(B, B, 4), [], -138, -104, 0.7), T=UP_)
for a in (-1, 1):
    for b in (-1, 1):
        add("titanium_dark", lathe([(2.4, -104.2), (2.4, MIRROR - 6.8)], 12, 0), T=frame((a * 22, 0, b * 22), (0, 1, 0)))
    for k in range(7):
        add("anodised_black", rbox((a * (B / 2 + 1.2), -110 - k * 3.6, 0), (2.6, 1.0, 50), 0.25))
for k in range(5):  # copper braid: five leaves, one behind the other
    add("copper_coil", tube(spline([(-10 + 5 * k, -122, -B / 2 - 0.4), (-10 + 5 * k, -121, -B / 2 - 6.5), (-10 + 5 * k, -108, -B / 2 - 8.5), (-10 + 5 * k, -94, -B / 2 - 9.5)], 4), 1.5, 6))
add("alu_machined", rbox((0, -122, -B / 2 - 0.8), (28, 8, 2.4), 0.5), rbox((0, -92, -B / 2 - 10), (28, 7, 3), 0.5))
DN = frame((0, -138, 0), (0, -1, 0), (0, 0, 1))
lid = [(a * 26.5, b * 26.5) for a in (-1, 1) for b in (-1, 1)] + [(0, 26.5), (0, -26.5)]
add("radiator_white", plate(rrect(59, 59, 3), screw_holes(lid, 1.5), 0, 1.8, 0.4, dens=12), T=DN)
for u, v in lid:
    add("alu_machined", csk(on(DN, u, v, 1.8), (0, -1, 0), 1.5))
tag(c, DN @ move(0, 0, 1.8), 10, -12)
add("anodised_black", plate(rrect(28, 9, 1.4, (-6, 13)), z0=1.6, z1=6.0, ch=0.4), T=DN)
for a in (-1, 1):
    add("alu_machined", hexnut(on(DN, -6 + a * 12, 13, 6.0), (0, -1, 0), 1.4, 1.6))
wires(c, [on(DN, -6, 13, 6), on(DN, -8, 14, 4.6), on(DN, -18, 20, 4.4), on(DN, -28, 30, 2.6)], 8, [0.5, 0.8], step=2.4, plugged=False)
hand_over(finish("camera-sharp", "80 mm reflecting telescope: hood, spider, two mirrors, motor focus, finned sensor box", "camera", tris_max=36000, screws=screws,
                 why="80 mm of mirror gathers what 5 m detail needs; the long tube, the hood and the focus motor are what it costs in room and power"))
