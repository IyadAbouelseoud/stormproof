"""Camera family (rebuild Phase 2A): camera-budget, camera-standard, camera-sharp, camera-radar.

Mounted on the nadir socket (local +Z = outward, toward Earth). The body sits inside the frame
(local z < 0); optics stick out.

Nodes per optical variant:
  camera-<tier>          root on the socket
  camera-<tier>_body     internal housing, mounting flange and lens barrel
  camera-<tier>_baffle   open sun-shade tube around the lens (double-sided)
  camera-<tier>_lens     front glass
Tiers read by optics size: budget = small lens, standard = medium lens and baffle,
sharp = long barrel with a ribbed baffle.

camera-radar (a design-study part in the catalogue) has no lens: a flat antenna panel with a slot
grid on the nadir face. Nodes: camera-radar, camera-radar_body, camera-radar_antenna.
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402
import family as fam  # noqa: E402

VERSION = 2  # A18 art pass: machined barrel with focus rings, coated glass, steel fasteners
FLANGE_T = 0.003

OPTICAL = {
    # body (w, depth), barrel radius/length, lens radius, baffle radius/length, baffle ribs
    "camera-budget": {"body": (0.055, 0.03), "barrel": (0.014, 0.010), "lens": 0.010, "baffle": (0.016, 0.006), "ribs": 0},
    "camera-standard": {"body": (0.07, 0.045), "barrel": (0.021, 0.020), "lens": 0.016, "baffle": (0.025, 0.016), "ribs": 0},
    "camera-sharp": {"body": (0.08, 0.06), "barrel": (0.027, 0.040), "lens": 0.021, "baffle": (0.032, 0.038), "ribs": 3},
}


def build() -> dict:
    c.reset_scene(fps=fam.FPS)
    names = ["anodised_black", "aluminium", "lens_glass", "baffle_black", "white_paint", "copper", "steel", "connector_black", "gold_plate"]
    m = {n: fam.mat(n) for n in names}
    variants = {}

    for part_id, p in OPTICAL.items():
        root = c.empty(part_id)
        bw, bd = p["body"]
        br, bl = p["barrel"]

        def body(bm, bw=bw, bd=bd, br=br, bl=bl):
            c.add_box(bm, (0, 0, -bd / 2), (bw, bw, bd), mat_index=0)  # housing, inside the frame
            c.add_box(bm, (0, 0, FLANGE_T / 2), (bw + 0.008, bw + 0.008, FLANGE_T), mat_index=1)  # flange
            c.add_cylinder(bm, (0, 0, FLANGE_T + bl / 2), br, bl, segments=32, mat_index=1)  # barrel
            for k in range(2 if bl > 0.015 else 1):  # focus / clamp rings on the barrel
                c.add_cylinder(bm, (0, 0, FLANGE_T + bl * (0.3 + 0.4 * k)), br + 0.0012, 0.0022, segments=32, mat_index=0)
            for sx in (-1, 1):
                for sy in (-1, 1):  # flange screws
                    c.add_screw(bm, (sx * (bw / 2), sy * (bw / 2), FLANGE_T), 0.0015, mat_index=2)
            c.add_box(bm, (bw / 2 + 0.003, 0, -bd * 0.6), (0.006, 0.014, 0.008), mat_index=3)  # harness connector
            c.add_box(bm, (bw / 2 + 0.0061, 0, -bd * 0.6), (0.0004, 0.010, 0.004), mat_index=4)

        body_obj = c.mesh_object(f"{part_id}_body", body, [m["anodised_black"], m["aluminium"], m["steel"], m["connector_black"], m["gold_plate"]], parent=root)
        c.bevel(body_obj, 0.0006)
        front = FLANGE_T + bl
        rr, rl = p["baffle"]

        def baffle(bm, rr=rr, rl=rl, ribs=p["ribs"]):
            c.add_cone(bm, (0, 0, rl / 2), rr, rr * 1.06, rl, segments=24, caps=False, mat_index=0)
            for k in range(ribs):
                z = rl * (k + 0.5) / ribs
                c.add_cone(bm, (0, 0, z), rr + 0.0025, rr + 0.0025, 0.002, segments=24, mat_index=1)

        c.mesh_object(f"{part_id}_baffle", baffle, [m["baffle_black"], m["aluminium"]], location=(0, 0, front), parent=root, smooth="auto")

        def lens(bm, lr=p["lens"]):
            c.add_cylinder(bm, (0, 0, 0), lr, 0.003, segments=24, mat_index=0)

        c.mesh_object(f"{part_id}_lens", lens, [m["lens_glass"]], location=(0, 0, front + 0.0005), parent=root, smooth="auto")
        variants[part_id] = fam.variant_meta(root, flip=False)

    # ---- radar: flat panel antenna, no lens
    part_id = "camera-radar"
    root = c.empty(part_id)

    def radar_body(bm):
        c.add_box(bm, (0, 0, -0.035), (0.08, 0.08, 0.07), mat_index=0)
        c.add_box(bm, (0, 0, FLANGE_T / 2), (0.088, 0.088, FLANGE_T), mat_index=1)
        for sx in (-1, 1):
            for sy in (-1, 1):
                c.add_screw(bm, (sx * 0.0405, sy * 0.0405, FLANGE_T), 0.0015, mat_index=2)

    rb = c.mesh_object(f"{part_id}_body", radar_body, [m["anodised_black"], m["aluminium"], m["steel"]], parent=root)
    c.bevel(rb, 0.0006)

    def antenna(bm):
        side = 0.094
        c.add_box(bm, (0, 0, 0.003), (side, side, 0.006), mat_index=0)
        n = 4
        pitch = (side - 0.012) / n
        for i in range(n):
            for j in range(n):  # radiating slot rows (raised copper strips)
                x = -side / 2 + 0.006 + pitch * (i + 0.5)
                y = -side / 2 + 0.006 + pitch * (j + 0.5)
                c.add_box(bm, (x, y, 0.0064), (pitch * 0.72, pitch * 0.22, 0.0008), mat_index=1)

    c.mesh_object(f"{part_id}_antenna", antenna, [m["white_paint"], m["copper"]], location=(0, 0, FLANGE_T), parent=root)
    variants[part_id] = fam.variant_meta(root, flip=False)

    return fam.export_family("camera", "camera.py", VERSION, variants, names)


if __name__ == "__main__":
    c.write_manifest_entry(build())
