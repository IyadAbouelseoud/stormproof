"""Solar wing family (rebuild Phase 2A): panels-small, panels-medium, panels-large.

One wing per panels socket (frames carry two, on the +x and -x faces); the game installs the same
variant on both. small / medium / large = 1 / 2 / 3 panels per wing, z-folded when stowed.

Nodes per variant:
  panels-<tier>            root on the socket (hinge line at the face edge)
  panels-<tier>_wing_1     first panel, origin on the body hinge; swings 90 deg outward
  panels-<tier>_wing_2..n  child panels, origin on the fold hinge at the far edge of the previous panel
Clip deploy_panels-<tier>: wing_1 swings out (frames 1-30), the folds open (frames 20-60), 2.5 s.

Geometry (local, Blender axes): a panel spans x in [-W, 0] from its hinge (x = 0), y along the long
axis, z = thickness centred on the hinge line. Cells are the owner's Gemini texture on both faces.
"""

from __future__ import annotations

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402
import family as fam  # noqa: E402
from frames import WING_L, WING_W  # noqa: E402

VERSION = 2  # A18 art pass: white back sheet, coated cell glass
T = 0.0024  # panel thickness
GAP = 0.0012  # stowed gap between stacked panels / off the face
SWING_END = 30
FOLD_START, FOLD_END = 20, 60
TIERS = {"panels-small": 1, "panels-medium": 2, "panels-large": 3}


def build() -> dict:
    c.reset_scene(fps=fam.FPS)
    m_cells = fam.mat("solar_cells")
    m_sub = fam.mat("wing_substrate")
    m_al = fam.mat("aluminium")

    def panel(bm):
        # substrate, cell sheets on both faces, edge frame and hinge knuckles on the hinge edge
        c.add_box(bm, (-WING_W / 2, 0, 0), (WING_W, WING_L, T * 0.6), mat_index=1)
        for side in (-1, 1):
            c.add_box(bm, (-WING_W / 2, 0, side * T * 0.4), (WING_W - 0.004, WING_L - 0.004, T * 0.2), mat_index=0)
        for sy in (-1, 1):
            c.add_box(bm, (-WING_W / 2, sy * (WING_L / 2 - 0.001), 0), (WING_W, 0.002, T), mat_index=2)
        for y in (-WING_L / 2 + 0.012, 0.0, WING_L / 2 - 0.012):
            c.add_cylinder(bm, (0, y, 0), 0.0016, 0.012, segments=8, axis="Y", mat_index=2)

    # one shared panel mesh for every wing node of every variant
    proto = c.mesh_object("panel_proto", panel, [m_cells, m_sub, m_al])
    c.uv_box_project(proto, fit=1.0)  # the whole 4 x 4-cell texture on each panel face
    shared_mesh = proto.data
    shared_mesh.name = "solar_panel"
    import bpy

    bpy.data.objects.remove(proto)

    variants = {}
    for part_id, n in TIERS.items():
        root = c.empty(part_id)
        hinges = []
        parent = root
        for k in range(1, n + 1):
            name = f"{part_id}_wing_{k}"
            obj = bpy.data.objects.new(name, shared_mesh)
            c.link(obj, parent)
            if k == 1:
                obj.location = (0.0, 0.0, GAP + T / 2)
                c.keyframe_rotation(obj, [(1, (0, 0, 0)), (SWING_END, (0, math.pi / 2, 0)), (FOLD_END, (0, math.pi / 2, 0))])
                deploy = math.pi / 2
            else:
                # z-fold: even panels fold over the outside of the previous one, odd panels back again
                dz = (T + GAP) if k % 2 == 0 else -(T + GAP)
                stow = math.pi if k % 2 == 0 else -math.pi
                obj.location = (-WING_W, 0.0, dz)
                c.keyframe_rotation(obj, [(1, (0, stow, 0)), (FOLD_START, (0, stow, 0)), (FOLD_END, (0, 0, 0))])
                deploy = -stow
            c.push_to_nla(obj, f"deploy_{part_id}")
            obj.rotation_euler = (0, 0, 0) if k == 1 else (0, math.pi if k % 2 == 0 else -math.pi, 0)
            parent = obj
        bpy.context.scene.frame_set(1)
        for k in range(1, n + 1):
            obj = bpy.data.objects[f"{part_id}_wing_{k}"]
            hinges.append(fam.hinge(obj, root, (0, 1, 0), (0, -WING_L / 2, 0), (0, WING_L / 2, 0), math.pi / 2 if k == 1 else (-math.pi if k % 2 == 0 else math.pi)))
        variants[part_id] = fam.variant_meta(root, deploy_frames=FOLD_END - 1, hinges=hinges, orientation_steps=(), flip=False)
        variants[part_id]["mount"] = "each-socket"  # the same wing is installed on every panels socket

    return fam.export_family("panels", "panels.py", VERSION, variants, ["solar_cells", "wing_substrate", "aluminium"])


if __name__ == "__main__":
    c.write_manifest_entry(build())
