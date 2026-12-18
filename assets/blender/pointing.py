"""Attitude (pointing) family (rebuild Phase 2A): pointing-basic, pointing-standard, pointing-precise.

Mounted on the front-face socket (local +Z = outward). Sensor heads sit outside the face; the
reaction-wheel housings sit inside the frame (local z < 0) and show in the hide-shell view.
basic = small sun sensor + 1 wheel, standard = two-eye sensor head + 3 wheels,
precise = 3 wheels + a star tracker with a long baffle.

Nodes per variant:
  pointing-<tier>            root on the socket
  pointing-<tier>_head       external sensor head and its glass
  pointing-<tier>_wheels     reaction-wheel housings and their bracket (internal)
  pointing-precise_baffle    star-tracker sun shade (precise only, double-sided)
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402
import family as fam  # noqa: E402

VERSION = 1
WHEEL_R = 0.0165
WHEEL_H = 0.012
TIERS = {
    "pointing-basic": {"head": (0.022, 0.022, 0.007), "eyes": 1, "wheels": 1, "tracker": False},
    "pointing-standard": {"head": (0.036, 0.024, 0.011), "eyes": 2, "wheels": 3, "tracker": False},
    "pointing-precise": {"head": (0.034, 0.034, 0.020), "eyes": 1, "wheels": 3, "tracker": True},
}


def build() -> dict:
    c.reset_scene(fps=fam.FPS)
    names = ["satin_panel", "lens_glass", "aluminium", "anodised_black", "baffle_black", "brass"]
    m = {n: fam.mat(n) for n in names}
    variants = {}
    for part_id, p in TIERS.items():
        root = c.empty(part_id)
        hw, hd, hh = p["head"]

        def head(bm, hw=hw, hd=hd, hh=hh, eyes=p["eyes"], tracker=p["tracker"]):
            c.add_box(bm, (0, 0, 0.0015), (hw + 0.008, hd + 0.008, 0.003), mat_index=2)  # base plate
            c.add_box(bm, (0, 0, 0.003 + hh / 2), (hw, hd, hh), mat_index=0)
            er = 0.0045 if not tracker else 0.0095
            for i in range(eyes):
                x = 0 if eyes == 1 else (-hw / 4 + i * hw / 2)
                c.add_cylinder(bm, (x, 0, 0.003 + hh + 0.0008), er, 0.0016, segments=16, mat_index=1)

        h = c.mesh_object(f"{part_id}_head", head, [m["satin_panel"], m["lens_glass"], m["aluminium"]], parent=root)
        c.bevel(h, 0.0006)

        def wheels(bm, n=p["wheels"]):
            c.add_box(bm, (0, 0, -0.003), (0.05, 0.05, 0.003), mat_index=1)  # bracket behind the face
            z0 = -0.006 - WHEEL_R - 0.002
            if n == 1:
                c.add_cylinder(bm, (0, 0, -0.006 - WHEEL_H / 2), WHEEL_R, WHEEL_H, segments=20, mat_index=0)
            else:  # three orthogonal wheels
                c.add_cylinder(bm, (0, 0, -0.006 - WHEEL_H / 2), WHEEL_R, WHEEL_H, segments=20, axis="Z", mat_index=0)
                c.add_cylinder(bm, (-0.012, 0, z0 - WHEEL_H), WHEEL_R, WHEEL_H, segments=20, axis="X", mat_index=0)
                c.add_cylinder(bm, (0.012, 0, z0 - WHEEL_H), WHEEL_R, WHEEL_H, segments=20, axis="Y", mat_index=0)

        c.mesh_object(f"{part_id}_wheels", wheels, [m["anodised_black"], m["aluminium"]], parent=root, smooth="auto")

        if p["tracker"]:
            base = 0.003 + hh

            def baffle(bm):
                c.add_cone(bm, (0, 0, 0.024), 0.011, 0.019, 0.048, segments=24, caps=False, mat_index=0)
                for z in (0.012, 0.03, 0.046):  # vane rings
                    c.add_cone(bm, (0, 0, z), 0.011 + z * 0.17 + 0.002, 0.011 + z * 0.17 + 0.002, 0.0018, segments=24, mat_index=1)

            c.mesh_object(f"{part_id}_baffle", baffle, [m["baffle_black"], m["brass"]], location=(0, 0, base), parent=root, smooth="auto")
        variants[part_id] = fam.variant_meta(root, flip=False)
    return fam.export_family("pointing", "pointing.py", VERSION, variants, names)


if __name__ == "__main__":
    c.write_manifest_entry(build())
