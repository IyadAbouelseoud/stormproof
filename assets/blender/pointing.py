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

VERSION = 2  # A18 art pass: enclosed wheel cans, bezelled sensor head, black vane baffle
WHEEL_R = 0.0165
WHEEL_H = 0.012
TIERS = {
    "pointing-basic": {"head": (0.022, 0.022, 0.007), "eyes": 1, "wheels": 1, "tracker": False},
    "pointing-standard": {"head": (0.036, 0.024, 0.011), "eyes": 2, "wheels": 3, "tracker": False},
    "pointing-precise": {"head": (0.034, 0.034, 0.020), "eyes": 1, "wheels": 3, "tracker": True},
}


def _wheel_can(bm, center, axis: str) -> None:
    """A reaction-wheel unit: machined aluminium can, black anodised cap and a ring of cap screws."""
    x, y, z = center
    c.add_cylinder(bm, center, WHEEL_R, WHEEL_H, segments=28, axis=axis, mat_index=1)  # can
    off = {"X": (1, 0, 0), "Y": (0, 1, 0), "Z": (0, 0, 1)}[axis]
    cap = tuple(a + b * (WHEEL_H / 2 + 0.0006) for a, b in zip(center, off))
    c.add_cylinder(bm, cap, WHEEL_R * 0.78, 0.0012, segments=28, axis=axis, mat_index=0)
    flange = tuple(a - b * (WHEEL_H / 2 - 0.0008) for a, b in zip(center, off))
    c.add_cylinder(bm, flange, WHEEL_R + 0.0016, 0.0016, segments=28, axis=axis, mat_index=1)
    import math

    for k in range(6):
        a = k * math.pi / 3
        r = WHEEL_R * 0.88
        if axis == "Z":
            pos = (x + r * math.cos(a), y + r * math.sin(a), cap[2] - 0.0006)
        elif axis == "X":
            pos = (cap[0] - 0.0006, y + r * math.cos(a), z + r * math.sin(a))
        else:
            pos = (x + r * math.cos(a), cap[1] - 0.0006, z + r * math.sin(a))
        c.add_screw(bm, pos, 0.0009, axis=axis, sign=1, mat_index=2)


def build() -> dict:
    c.reset_scene(fps=fam.FPS)
    names = ["anodised_black", "aluminium", "steel", "lens_glass", "baffle_black", "connector_black", "gold_plate"]
    m = {n: fam.mat(n) for n in names}
    variants = {}
    for part_id, p in TIERS.items():
        root = c.empty(part_id)
        hw, hd, hh = p["head"]

        def head(bm, hw=hw, hd=hd, hh=hh, eyes=p["eyes"], tracker=p["tracker"]):
            # 0 black housing, 1 aluminium base plate and bezels, 2 lens glass, 3 steel screws
            c.add_box(bm, (0, 0, 0.0015), (hw + 0.010, hd + 0.010, 0.003), mat_index=1)  # base plate
            for sx in (-1, 1):
                for sy in (-1, 1):
                    c.add_screw(bm, (sx * (hw / 2 + 0.0028), sy * (hd / 2 + 0.0028), 0.003), 0.0009, mat_index=3)
            c.add_box(bm, (0, 0, 0.003 + hh / 2), (hw, hd, hh), mat_index=0)
            er = 0.0045 if not tracker else 0.0095
            for i in range(eyes):
                x = 0 if eyes == 1 else (-hw / 4 + i * hw / 2)
                c.add_cylinder(bm, (x, 0, 0.003 + hh + 0.0007), er + 0.0014, 0.0014, segments=24, mat_index=1)  # bezel
                c.add_cylinder(bm, (x, 0, 0.003 + hh + 0.0012), er, 0.0010, segments=24, mat_index=2)  # glass

        h = c.mesh_object(f"{part_id}_head", head, [m["anodised_black"], m["aluminium"], m["lens_glass"], m["steel"]], parent=root)
        c.bevel(h, 0.0005)

        def wheels(bm, n=p["wheels"]):
            # 0 black caps, 1 aluminium cans and bracket, 2 steel screws, 3 connector body, 4 gold pins
            c.add_box(bm, (0, 0, -0.003), (0.05, 0.05, 0.003), mat_index=1)  # bracket behind the face
            z0 = -0.006 - WHEEL_R - 0.002
            if n == 1:
                _wheel_can(bm, (0, 0, -0.006 - WHEEL_H / 2), "Z")
            else:  # three orthogonal wheels
                _wheel_can(bm, (0, 0, -0.006 - WHEEL_H / 2), "Z")
                _wheel_can(bm, (-0.012, 0, z0 - WHEEL_H), "X")
                _wheel_can(bm, (0.012, 0, z0 - WHEEL_H), "Y")
            c.add_box(bm, (0.019, 0.019, -0.0075), (0.010, 0.006, 0.006), mat_index=3)  # harness connector
            c.add_box(bm, (0.019, 0.0159, -0.0075), (0.008, 0.0004, 0.004), mat_index=4)

        wh = c.mesh_object(
            f"{part_id}_wheels", wheels, [m["anodised_black"], m["aluminium"], m["steel"], m["connector_black"], m["gold_plate"]], parent=root
        )
        c.bevel(wh, 0.0004)
        if p["tracker"]:
            base = 0.003 + hh

            def baffle(bm):
                # 0 black baffle (open, double-sided), 1 aluminium vane rims, 2 lens glass at the throat
                c.add_cone(bm, (0, 0, 0.024), 0.011, 0.019, 0.048, segments=32, caps=False, mat_index=0)
                for z in (0.012, 0.03, 0.047):  # vane rims
                    r = 0.011 + z * 0.17 + 0.0012
                    c.add_cone(bm, (0, 0, z), r, r, 0.0014, segments=32, mat_index=1)
                c.add_cylinder(bm, (0, 0, 0.0008), 0.0105, 0.0012, segments=32, mat_index=2)

            c.mesh_object(f"{part_id}_baffle", baffle, [m["baffle_black"], m["aluminium"], m["lens_glass"]], location=(0, 0, base), parent=root, smooth="auto")
        variants[part_id] = fam.variant_meta(root, flip=False)
    return fam.export_family("pointing", "pointing.py", VERSION, variants, names)


if __name__ == "__main__":
    c.write_manifest_entry(build())
