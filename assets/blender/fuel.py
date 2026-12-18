"""Propulsion family (rebuild Phase 2A): fuel-small, fuel-large.

Mounted on the back-face socket (local +Z = outward). Tanks sit inside the frame (local z < 0),
the nozzle points out through the face. small = one tank, large = two tanks and a manifold.
Tanks wear the owner's Gemini MLI (gold foil) texture.

Nodes per variant:
  fuel-<tier>          root on the socket
  fuel-<tier>_tank     tank(s), mounting flange and plumbing
  fuel-<tier>_nozzle   thruster nozzle (outside the face)
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402
import family as fam  # noqa: E402

VERSION = 2  # A18 art pass: weld bands, valve block, pressure transducer, fasteners
FLANGE_T = 0.003
TIERS = {
    "fuel-small": {"tanks": [(0.0, 0.0)], "r": 0.022, "len": 0.05, "nozzle": (0.0045, 0.008, 0.012)},
    "fuel-large": {"tanks": [(-0.021, 0.0), (0.021, 0.0)], "r": 0.019, "len": 0.07, "nozzle": (0.0055, 0.011, 0.016)},
}


def build() -> dict:
    c.reset_scene(fps=fam.FPS)
    names = ["mli_gold", "aluminium", "anodised_black", "copper", "baffle_black", "steel"]
    m = {n: fam.mat(n) for n in names}
    variants = {}
    for part_id, p in TIERS.items():
        root = c.empty(part_id)
        r, L = p["r"], p["len"]

        def tank(bm, p=p, r=r, L=L):
            span = max(abs(x) for x, _ in p["tanks"]) * 2 + 2 * r + 0.008
            c.add_box(bm, (0, 0, -FLANGE_T / 2), (span, 2 * r + 0.008, FLANGE_T), mat_index=1)  # flange
            for x, y in p["tanks"]:
                zc = -FLANGE_T - 0.004 - L / 2
                c.add_cylinder(bm, (x, y, zc), r, L - 2 * 0.006, segments=20, mat_index=0)
                for sz in (-1, 1):  # chamfered domes
                    c.add_cone(bm, (x, y, zc + sz * (L / 2 - 0.003)), r if sz > 0 else r * 0.7, r * 0.7 if sz > 0 else r, 0.006, segments=20, mat_index=0)
                c.add_cylinder(bm, (x, y, -FLANGE_T - 0.002), 0.003, 0.004, segments=8, mat_index=3)  # feed line stub
                for zb in (zc - L * 0.22, zc + L * 0.22):  # weld / strap bands
                    c.add_cylinder(bm, (x, y, zb), r + 0.0007, 0.0025, segments=20, mat_index=1)
            c.add_box(bm, (span / 2 - 0.006, r - 0.002, -FLANGE_T - 0.006), (0.008, 0.008, 0.008), mat_index=1)  # valve block
            c.add_cylinder(bm, (span / 2 - 0.006, r - 0.002, -FLANGE_T - 0.013), 0.0025, 0.007, segments=12, mat_index=4)  # transducer
            for sx in (-1, 1):
                for sy in (-1, 1):
                    c.add_screw(bm, (sx * (span / 2 - 0.0025), sy * (r + 0.0015), 0.0), 0.0010, mat_index=4)
            if len(p["tanks"]) > 1:  # manifold between the tanks
                c.add_cylinder(bm, (0, 0, -FLANGE_T - 0.003), 0.0022, abs(p["tanks"][0][0]) * 2, segments=8, axis="X", mat_index=3)

        t = c.mesh_object(f"{part_id}_tank", tank, [m["mli_gold"], m["aluminium"], m["anodised_black"], m["copper"], m["steel"]], parent=root, smooth="auto")
        c.uv_box_project(t, tile=0.07)

        throat, exit_r, nl = p["nozzle"]

        def nozzle(bm, throat=throat, exit_r=exit_r, nl=nl):
            c.add_cylinder(bm, (0, 0, 0.002), throat + 0.002, 0.004, segments=12, mat_index=1)
            c.add_cone(bm, (0, 0, 0.004 + nl / 2), throat, exit_r, nl, segments=16, caps=False, mat_index=0)

        c.mesh_object(f"{part_id}_nozzle", nozzle, [m["baffle_black"], m["aluminium"]], parent=root, smooth="auto")
        variants[part_id] = fam.variant_meta(root, flip=False)
    return fam.export_family("fuel", "fuel.py", VERSION, variants, names)


if __name__ == "__main__":
    c.write_manifest_entry(build())
