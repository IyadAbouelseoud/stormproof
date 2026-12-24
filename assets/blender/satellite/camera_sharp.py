"""Sharp camera: a small reflecting telescope. 72 mm of aperture, a hood, a secondary mirror on four vanes,
a mirror at the far end, and a motor that moves the focus. Local axes: +y out of the end of the satellite, origin on the flange."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _optics import *  # noqa: F401,F403,E402

begin()
c = Node("camera_sharp")
add = c.add
SEG, HOOD, MIRROR = 52, 34.0, -92.0
# Everything behind the flange stays inside a 40 mm radius, so that it passes through the hole in the payload plate.
screws = flange(c, 36.5, SEG)
# --- hood and tube in one: outside, lip, then down the bore past the baffle rings to the mirror
inner = []
for y in np.arange(HOOD - 7, MIRROR + 10, -11.0):
    inner += [(36.4, y + 1.0), (34.7, y), (36.4, y - 1.0)]
add("carbon_black", lathe([(39.8, 4.6), (39.8, HOOD - 2.0), (38.8, HOOD), (37.2, HOOD), (36.4, HOOD - 1.4), *inner, (36.4, MIRROR - 3)], SEG, 0.35), T=UP_)
add("alu_machined", lathe([(43.2, 2.2), (43.2, 4.4), (39.7, 5.0)], SEG, 0.3), T=UP_)
for a in range(12):
    t = math.radians(15 + 30 * a)
    add("alu_machined", csk((41.6 * math.cos(t), 4.72, 41.6 * math.sin(t)), (0, 1, 0), 0.7, sink=0, n=8))
add("alu_machined", lathe([(39.75, 17.0), (40.5, 17.0), (40.5, 20.0), (39.75, 20.0)], SEG, 0.25), T=UP_)  # stiffening ring
# --- spider and secondary mirror cell
Y2 = 14.0
for a in range(4):
    T = rot("y", 45 + 90 * a)
    add("anodised_black", rbox((23.4, Y2 + 1.5, 0), (26.2, 9.0, 0.9), 0.15), T=T)
    add("titanium_dark", rbox((35.2, Y2 + 1.5, 0), (2.4, 6.5, 4.6), 0.4), T=T)
add("anodised_black", lathe([(0, Y2 + 9), (6.0, Y2 + 9), (10.6, Y2 + 6.4), (11.0, Y2 + 5), (11.0, Y2 - 7), (9.8, Y2 - 9), (0, Y2 - 9)][::-1], 32, 0.4), T=UP_)
for a in range(3):  # tilt screws on its back
    t = math.radians(90 + 120 * a)
    add("alu_machined", cap_screw((4.6 * math.cos(t), Y2 + 9.0, 4.6 * math.sin(t)), (0, 1, 0), 1.2, 1.2, washer=False))
add("alu_machined", lathe([(1.5, 0), (1.5, 1.0), (0, 1.0)], 12, 0.2), T=ay(Y2 + 9))
add("mirror_glass", lathe([(0, -1.2), (9.6, 0)], 28, 0), T=ay(Y2 - 9.1))
# --- primary mirror: a dished ring with a light shield standing in its middle hole
R = np.linspace(8.4, 35.8, 9)
add("mirror_glass", lathe([(r, MIRROR + 7.0 * (r / 35.8) ** 2) for r in R][::-1], SEG, 0), T=UP_)
add("anodised_black", lathe([(8.6, MIRROR - 1), (8.6, MIRROR + 2), (6.6, MIRROR + 46), (6.0, MIRROR + 46), (7.7, MIRROR + 2)], 28, 0.15), T=UP_)
add("glass_lens", lathe(dome(7.6, 1.6), 24, 0), T=ay(MIRROR + 3))
# --- outside of the tube below the flange: gold blanket between two rings, titanium flexures
add("carbon_black", lathe([(36.8, MIRROR - 3), (37.4, MIRROR - 2), (37.4, 0.1)], SEG, 0.3), T=UP_)
per, wrap = tube_wrap(37.5)
add("kapton_gold", put(foil(per, 46, 71, 1.0, 2.4, hold=1.6, surface=wrap, period=True, cap=lambda p: 1.4, anchors=[(x, s * 23) for x in np.linspace(-per / 2, per / 2, 7) for s in (-1, 1)]), move(0, -31, 0)))
for y in (-6.4, -56.0):
    add("alu_machined", lathe([(37.4, y - 1.8), (38.3, y - 1.8), (38.3, y + 1.8), (37.4, y + 1.8)], SEG, 0.3), T=UP_)
for a in range(3):
    T = rot("y", 30 + 120 * a)
    add("titanium_dark", plate(rrect(11, 20, 2, n=3), [rrect(6.4, 1.0, 0.4, (1.6, y), 2) for y in (-5, 0, 5)] + [rrect(6.4, 1.0, 0.4, (-1.6, y), 2) for y in (-2.5, 2.5)], 0, 1.2, 0.2), T=T @ frame((0, -70, 37.4), (0, 0, 1)))
    for y in (-78.2, -61.8):
        add("alu_machined", cap_screw(on(T, 0, y, 38.4), T[:3, 2], 1.4, 0.9, washer=False))
# --- behind the mirror: carbon bulkhead, then the sensor box on titanium posts, and beside it the focus motor that moves it
add("carbon_black", plate(circle(37.2, SEG), [], MIRROR - 7, MIRROR - 3, 0.6), T=UP_)
BX, BW, BD = -8.0, 46.0, 50.0
add("anodised_black", plate(rrect(BW, BD, 4, (BX, 0)), [], -138, -106, 0.7), T=UP_)
for a in (-1, 1):
    for b in (-1, 1):
        add("titanium_dark", lathe([(2.4, -106.2), (2.4, MIRROR - 6.8)], 12, 0), T=frame((BX + a * 17, 0, b * 19), (0, 1, 0)))
    for k in range(7):
        add("anodised_black", rbox((BX, -111 - k * 3.6, a * (BD / 2 + 1.1)), (38, 1.0, 2.4), 0.25))
T = frame((24.5, 0, 0), (0, 1, 0))
add("anodised_black", plate(rrect(13, 13, 2, n=3), z0=-136, z1=-114, ch=0.6), T=T)
add("alu_machined", plate(rrect(13.6, 13.6, 2, n=3), z0=-114, z1=-111.6, ch=0.35), T=T)
add("brass", lathe([(1.3 + 0.25 * (k % 2), -112 + 0.9 * k) for k in range(16)], 12, 0), T=T)
add("alu_machined", rbox((21, -103.5, 0), (15, 3.6, 12), 0.6))
wires(c, [(24.5, -136, 3), (24.5, -141, 6), (16, -143, 12), (6, -141, 13)], 4, [0.5], r=0.4)
for k in range(5):  # copper braid: five leaves from the box to the bulkhead
    add("copper_coil", tube(spline([(BX - 10 + 5 * k, -122, -BD / 2 - 2.4), (BX - 10 + 5 * k, -114, -BD / 2 - 5.5), (BX - 10 + 5 * k, -104, -BD / 2 - 6), (BX - 10 + 5 * k, -98, -BD / 2 - 3)], 4), 1.5, 6))
add("alu_machined", rbox((BX, -124, -BD / 2 - 2.6), (28, 8, 2.4), 0.5), rbox((BX, -97, -BD / 2 - 2.6), (28, 5, 4), 0.5))
DN = frame((0, -138, 0), (0, -1, 0), (0, 0, 1)) @ move(-BX, 0)
lid = [(a * 19.5, b * 21.5) for a in (-1, 1) for b in (-1, 1)] + [(0, 21.5), (0, -21.5)]
add("radiator_white", plate(rrect(44, 48, 3), screw_holes(lid, 1.5), 0, 1.8, 0.4, dens=16), T=DN)
for u, v in lid:
    add("alu_machined", csk(on(DN, u, v, 1.8), (0, -1, 0), 1.5))
tag(c, DN @ move(0, 0, 1.8), 6, -12, 24, 9)
add("anodised_black", plate(rrect(28, 9, 1.4, (0, 10), n=3), z0=1.6, z1=6.0, ch=0.4, bot=False), T=DN)
for a in (-1, 1):
    add("alu_machined", hexnut(on(DN, a * 12, 10, 6.0), (0, -1, 0), 1.4, 1.6))
hand_over(finish("camera-sharp", "72 mm reflecting telescope: hood, spider, two mirrors, motor focus, finned sensor box", "camera", tris_max=36000, screws=screws,
                 why="72 mm of mirror gathers what 5 m detail needs; the long tube, the hood and the focus motor are what it costs in room and power"))
