"""First blockout: true sizes, every node name and mount. Replaced file by file with the real parts."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _kit import *  # noqa: F401,F403,E402
from _layout import *  # noqa: F401,F403,E402
from _wings import wing_nodes  # noqa: E402

out = []

begin()
root = Node("frame_3u")
for sx in (-1, 1):
    for sz in (-1, 1):
        root.add("anodised_black", rbox((sx * 45.75, 0, sz * 45.75), (RAIL, 2 * H, RAIL), 0.8))
    root.add("alu_brushed", rbox((sx * 48.2, 0, 0), (PLATE, 316, 82.6)))
root.add("alu_brushed", rbox((0, 0, -48.2), (82.6, 316, PLATE)))
for y in CELLS_Y:
    root.add("solar_cell", rbox((0, y, -49), (78, 78, 0.5), 0.1))
for y in (-END + 1, END - 1):
    root.add("alu_brushed", plate(rrect(82, 82, 2), [rrect(78, 78, 2)], -1, 1), T=frame((0, y, 0), (0, 1, 0)))
c = Node("cover_z", root, move(0, 0, 0))
c.add("alu_brushed", rbox((0, sum(COVER_Y) / 2, 48.2), (82.4, COVER_Y[1] - COVER_Y[0], PLATE)))
h = Node("harness", root)
h.add("wire_white", tube(spline([(-39.5, -60, 40), (-39.5, 0, 42), (-39.5, 120, 40)]), 2))
for n, m, x in (("led_power", "led_green", -26), ("led_radio", "led_blue", -20)):
    Node(n, root, move(x, 156, SKIN)).add(m, rbox((0, 0, 0), (2, 2, 1)))
for i, T in MOUNTS.items():
    Node(i, root, T)
out.append(finish("frame-3u", "blockout", ao=False))


def part(file, slot, boxes, nodes=()):
    begin()
    r = Node(file.replace("-", "_"))
    for m, p, s in boxes:
        r.add(m, rbox(p, s))
    for name, m, p, s in nodes:
        Node(name, r, move(*p)).add(m, rbox((0, 0, 0), s))
    out.append(finish(file, "blockout", slot, ao=False))


part("camera-standard", "camera", [("alu_machined", (0, -1, 0), (82, 2, 82)), ("anodised_black", (0, -40, 0), (70, 78, 70)), ("anodised_black", (0, 6, 0), (58, 12, 58))],
     [(f"screw_{i + 1}", "steel_screw", (x, 1, z), (4, 2, 4)) for i, (x, z) in enumerate([(-36, -36), (36, -36), (36, 36), (-36, 36)])])
part("battery-medium", "battery", [("kapton_gold", (0, 24, 0), (68, 48, 68))])
part("computer-standard", "computer", [("pcb_green", (0, 8 + 14 * i, -4), (90, 1.6, 80)) for i in range(2)])
part("fuel-small", "fuel", [("alu_machined", (0, -24, 0), (70, 32, 30)), ("alu_machined", (0, 3, 0), (10, 8, 10))])
part("pointing-standard", "pointing", [("alu_machined", (0, -60, 0), (64, 40, 44))],
     [("wheel_z", "steel_screw", (0, -8, 0), (34, 10, 34)), ("wheel_x", "steel_screw", (-16, -40, 0), (28, 10, 28)), ("wheel_y", "steel_screw", (16, -40, 0), (28, 10, 28))])
begin()
r = Node("radio_standard")
r.add("pcb_black", rbox((0, 1, 0), (82, 2, 82)))
r.add("alu_brushed", rbox((0, -14, 0), (60, 26, 60)))
for k, s in ((1, 1), (2, -1)):
    a = Node(f"antenna_{k}", r, move(s * 39, 4, s * 36))
    a.add("tape_antenna", rbox((-s * 39, 0, 0), (78, 0.2, 5), 0.05))
    b = Node(f"antenna_{k}_tip", a, move(-s * 78, 0.8, 0))
    b.add("tape_antenna", rbox((s * 38, 0, 0), (76, 0.2, 5), 0.05))
out.append(finish("radio-standard", "blockout", "radio", ao=False))

for file, far in (("panels-medium", False), ("sat-3u-far", True)):
    begin()
    r = Node("sat_3u_far" if far else "panels_medium")
    if far:
        r.add("alu_brushed", rbox((0, 0, 0), (100, 340.5, 100), 0.8))
    for side in ("px", "nx"):
        w, inner, outer = wing_nodes(side, r)
        for n, (z0, z1), o, (hz, ho) in ((inner, INNER_Z, INNER_OUT, (HINGE_Z, HINGE_OUT)), (outer, OUTER_Z, OUTER_OUT, (FOLD_Z, FOLD_OUT))):
            sx = -1 if side == "px" else 1
            n.add("solar_cell", rbox((sx * ((z0 + z1) / 2 - hz), o - ho, 0), (z1 - z0, PANEL_T, PANEL_L), 0.2))
    out.append(finish(file, "blockout", None if far else "panels", ao=False))

hand_over(*out)
