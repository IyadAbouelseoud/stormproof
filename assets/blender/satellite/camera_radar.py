"""Radar imager (design study; Jeddah). It brings its own light, so it sees at night and through cloud, and that takes a big
antenna and a lot of power. An electronics box fills the payload bay of a 6U; on it lies an array of five panels, folded like
a map, that opens to more than twice the length of the end plate.
Local axes: +y out of the end of the satellite, origin on the end plate. Panels: centre fixed; inner hinged at z = -+HZ, outer on
the inner's far edge. Stack from the body up: centre, pz_outer, pz_inner, nz_outer, nz_inner; all end in one plane."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _optics import *  # noqa: F401,F403,E402
from _screws import screws  # noqa: E402

begin()
c = Node("camera_radar")
add = c.add
PW, PD, HZ, T0 = 212.0, 90.0, 47.0, 2.6   # panel along x, across z, hinge line, thickness
P0 = 6.0                                    # height of the fixed panel's outer (radiating) face
STEP = 4.0                                  # from layer to layer
Y = {"c": P0, "pz_outer": P0 + STEP, "pz_inner": P0 + 2 * STEP, "nz_outer": P0 + 3 * STEP, "nz_inner": P0 + 4 * STEP}


def face(node, y, up, seed, x_only=False):
    """One panel lying in xz. y = height of its radiating face; up = +1 if that face looks out (+y) as stowed, -1 if it looks in."""
    U = frame((0, y, 0), (0, up, 0), (0, 0, 1))       # z out of the radiating face
    node.add("carbon_black", plate(rrect(PW, PD, 2.5, n=2), z0=-T0, z1=-0.45, ch=0.2), T=U)
    node.add("plastic_white", plate(rrect(PW - 3, PD - 3, 2, n=2), z0=-0.45, z1=0, ch=0.1, bot=False), T=U)
    nx, nz = 12, 5
    for i in range(nx):
        for j in range(nz):
            q = cut_square(12.6, 12.6, 2.2)
            v, f = fill([q])
            node.add("gold_contact", geo(np.c_[v, np.full(len(v), 0.12)], np.tile((0, 0, 1), (len(v), 1)), f), T=U @ move((i - (nx - 1) / 2) * 17.2, (j - (nz - 1) / 2) * 16.8))
    for i in range(nx // 2):
        node.add("gold_contact", slab(((i - (nx / 2 - 1) / 2) * 34.4, 0, 0.05), (0.9, 70, 0.1)), T=U)
    # back: ribs, amplifier tiles, a flat cable
    B = U @ move(0, 0, -T0) @ rot("x", 180)
    for x in (-88, -44, 0, 44, 88):
        node.add("carbon_black", rbox((x, 0, 0.25), (3.0, PD - 6, 0.9), 0.2), T=B)
    for z in (-36, 36):
        node.add("carbon_black", rbox((0, z, 0.25), (PW - 8, 3.0, 0.9), 0.2), T=B)
    for i in range(4):
        for z in (-18, 18):
            node.add("radiator_white", rbox(((i - 1.5) * 44, z, 0.35), (24, 15, 0.9), 0.25), T=B)
    node.add("kapton_gold", slab((0, 0, 0.12), (PW - 20, 7, 0.24)), T=B)


def barrel(node, y, z, xs, ln, m="titanium_dark"):
    for x in xs:
        node.add(m, lathe([(0, -ln / 2), (1.45, -ln / 2), (1.45, ln / 2), (0, ln / 2)], 10, 0.25), T=frame((x, y, z), (1, 0, 0)))


# ---- the box
S = [(a * x, 0.0, b * 40) for a in (-1, 1) for b in (-1, 1) for x in (48, 97)]
add("alu_machined", plate(rrect(201, 87, 3), [], -3.0, 0, 0.35, dens=24), T=UP_)
seats = screws(c, "camera", S, 1.6)
add("anodised_black", rbox((0, -58, 0), (190, 108, 72), 1.4))
for a in (-1, 1):  # finned heat sinks front and back, white covers between them
    for k in range(9):
        add("anodised_black", rbox((-60 + 9 * k, -60, a * 38.6), (1.8, 92, 5.4), 0.3))
    add("radiator_white", plate(rrect(76, 90, 3), z0=0, z1=1.6, ch=0.4, bot=False), T=frame((52, -60, a * 36), (0, 0, a), (0, 1, 0)))
    for x in (18, 52, 86):
        for y in (-101, -19):
            add("alu_machined", csk((x, y, a * 37.6), (0, 0, a), 1.5))
    add("copper_coil", rbox((-60 + 36, -10, a * 37.4), (76, 5, 2.4), 0.5))
D = frame((0, -112, 0), (0, -1, 0), (0, 0, 1))  # the back: high-voltage pack, connectors, heavy cable
add("alu_machined", plate(rrect(182, 64, 3), z0=0, z1=2, ch=0.4, dens=30), T=D)
for x in (-60, -36, -12):
    add("anodised_black", rbox((x, 0, 5), (18, 40, 7), 0.8), T=D)
    add("brass", lathe([(3, 8.4), (3, 9.6), (0, 9.8)], 12, 0.2), T=D @ move(x, 0))
for k in range(4):
    add("copper_coil", coil(7.5, 5, 9, 0.8, seg=10), T=D @ move(20 + 18 * k, 14, 7))
    add("gold_contact", lathe([(3.4, 2), (3.4, 4), (2.6, 4), (2.6, 7), (0, 7)], 12, 0.2), T=D @ move(20 + 18 * k, -16))
wires(c, [(-70, -119, 24), (-74, -124, 30), (-84, -122, 34), (-93, -108, 33), (-97, -92, 22)], 9, [0.3, 0.6], step=4)
# ---- the fixed panel on six feet, with the coax bundle going up to it
for x in (-86, 0, 86):
    for z in (-28, 28):
        add("titanium_dark", rbox((x, 1.6, z), (8, 3.4, 8), 0.5))
face(c, Y["c"], 1, 1)
# ---- hinged panels. An inner panel swings about x at z = -+HZ, half way up to its own layer, so that it ends level with the centre
for s, tag_ in ((1, "pz"), (-1, "nz")):
    yi, yo = Y[f"{tag_}_inner"], Y[f"{tag_}_outer"]
    # Stowed the inner lies over the centre with its radiating face down at yi - T0; turned 180 about h it is up at 2h - (yi - T0) = P0
    fi = yi - T0
    h1 = (P0 + fi) / 2
    inner = Node(f"radar_{tag_}_inner", c, move(0, h1, s * HZ))
    face_y = fi - h1
    sub = Node(f"radar_{tag_}_inner_plate", inner, move(0, 0, -s * HZ))
    face(sub, face_y, -1, 2)
    # The outer lies under the inner, radiating face up at yo; about h2 on the inner's far edge (stowed at z = -s HZ + ...)
    # Opened (inner turned 180): the outer, turned back 180 about h2, has its face level again: h2 = (yo + fi) / 2
    h2 = (yo + fi) / 2
    outer = Node(f"radar_{tag_}_outer", inner, move(0, h2 - h1, -2 * s * HZ))
    sub2 = Node(f"radar_{tag_}_outer_plate", outer, move(0, 0, s * HZ))
    face(sub2, yo - h2, 1, 3)
    for n_, w in ((c, (-80, 80)), (inner, (-68, 68))):
        barrel(n_, h1 if n_ is c else 0, s * HZ if n_ is c else 0, w, 11)
    for x in (-80, 80):  # posts that carry the hinge up to its height
        add("titanium_dark", rbox((x, (h1 + 1.0) / 2, s * (HZ + 0.2)), (9, h1 - 0.6, 2.4), 0.3))
    for x in (-68, 68):
        inner.add("titanium_dark", rbox((x, (face_y + T0 / 2) / 2, -s * 1.8), (9, abs(face_y) + 0.8, 3.4), 0.3))
    barrel(inner, h2 - h1, -2 * s * HZ, (-80, 80), 9), barrel(outer, 0, 0, (-68, 68), 9)
    outer.add("titanium_dark", rbox((-68, (yo - h2 - T0 / 2) / 2, s * 1.8), (7, 1.4, 3.4), 0.3), rbox((68, (yo - h2 - T0 / 2) / 2, s * 1.8), (7, 1.4, 3.4), 0.3))
# ---- hold-down: two straps over the folded stack
top = Y["nz_inner"] + 1.0
h = Node("holddown_radar", c)
for x in (-60, 60):
    h.add("alu_machined", rbox((x, top + 0.6, 0), (9, 1.2, PD + 6), 0.4))
    for s in (-1, 1):
        h.add("alu_machined", rbox((x, top / 2 + 0.6, s * (PD / 2 + 3.4)), (9, top - 1, 1.4), 0.3))
    h.add("brass", lathe([(3, top + 1.2), (3, top + 3), (1.6, top + 3.8), (0, top + 3.8)], 14, 0.3), T=UP_ @ move(x, 0))
# bake occlusion with the array half open would be truer; stowed is what the hands see first
hand_over(finish("camera-radar", "radar: finned electronics box, five-panel folded array of gold patches", "camera", tris_max=42000, screws=seats, merge={"gold_contact": "kapton_gold", "brass": "kapton_gold", "titanium_dark": "anodised_black", "carbon_black": "anodised_black", "plastic_white": "radiator_white"}, hides=["payload_plate"], hideWhenOpen=["holddown_radar"],
                 why="it lights the ground with its own radio waves, so night and cloud do not matter; that takes an antenna longer than the satellite is wide, and three times the power of a camera"))
