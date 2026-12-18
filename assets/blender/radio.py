"""Radio family (rebuild Phase 2A): radio-slow, radio-standard, radio-fast.

Mounted on the zenith socket (local +Z up). A module box plus one hinged antenna that lies flat
over the module when stowed and stands up when deployed (-90 deg about local Y).
slow = single whip, standard = dual whip (V), fast = patch-array panel.

Nodes per variant:
  radio-<tier>            root on the socket
  radio-<tier>_module     transceiver box, connectors (and fins on the fast radio)
  radio-<tier>_antenna    antenna, origin on its hinge line at the module's -x top edge
Clip deploy_radio-<tier>: 1.5 s.
"""

from __future__ import annotations

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402
import family as fam  # noqa: E402

VERSION = 2  # A18 art pass: black anodised module, aluminium lid, gold SMA connectors, fasteners
DEPLOY_FRAMES = 36
KNUCKLE_R = 0.0018
TIERS = {
    "radio-slow": {"module": (0.040, 0.035, 0.010), "antenna": "whip"},
    "radio-standard": {"module": (0.050, 0.040, 0.012), "antenna": "dual"},
    "radio-fast": {"module": (0.060, 0.050, 0.014), "antenna": "patch"},
}
WHIP_L = 0.085
WHIP_R = 0.0016


def build() -> dict:
    c.reset_scene(fps=fam.FPS)
    names = ["anodised_black", "brass", "aluminium", "white_paint", "copper", "gold_plate", "steel"]
    m = {n: fam.mat(n) for n in names}
    variants = {}
    for part_id, p in TIERS.items():
        root = c.empty(part_id)
        mw, md, mh = p["module"]
        kind = p["antenna"]

        def module(bm, mw=mw, md=md, mh=mh, kind=kind):
            c.add_box(bm, (0, 0, mh / 2 - 0.0006), (mw, md, mh - 0.0012), mat_index=0)
            c.add_box(bm, (0, 0, mh - 0.0006), (mw - 0.003, md - 0.003, 0.0012), mat_index=2)  # machined lid
            for sx in (-1, 1):
                for sy in (-1, 1):
                    c.add_screw(bm, (sx * (mw / 2 - 0.004), sy * (md / 2 - 0.004), mh), 0.0010, mat_index=4)
            for i in range(2 if kind != "whip" else 1):  # gold SMA connectors on the +x side
                c.add_cylinder(bm, (mw / 2 + 0.0015, -0.008 + i * 0.016, mh / 2), 0.0034, 0.003, segments=6, axis="X", mat_index=3)
                c.add_cylinder(bm, (mw / 2 + 0.0045, -0.008 + i * 0.016, mh / 2), 0.0026, 0.004, segments=16, axis="X", mat_index=3)
            if kind == "patch":  # heat-sink fins on the high-rate radio
                for i in range(5):
                    c.add_box(bm, (-mw / 2 + 0.012 + i * 0.009, 0, -0.0), (0.0012, md - 0.006, 0.0005), mat_index=2)
                for sy in (-1, 1):
                    c.add_box(bm, (0, sy * (md / 2 + 0.0015), mh / 2), (mw - 0.01, 0.003, mh - 0.004), mat_index=2)

        mod = c.mesh_object(f"{part_id}_module", module, [m["anodised_black"], m["brass"], m["aluminium"], m["gold_plate"], m["steel"]], parent=root)
        c.bevel(mod, 0.0006)

        hinge_w = 0.03 if kind == "patch" else 0.012

        def antenna(bm, kind=kind, hinge_w=hinge_w, mw=mw):
            # hinge knuckle along local Y at the origin
            c.add_cylinder(bm, (0, 0, 0), KNUCKLE_R, hinge_w, segments=10, axis="Y", mat_index=2)
            if kind == "whip":
                c.add_cylinder(bm, (WHIP_L / 2 + 0.002, 0, 0), WHIP_R, WHIP_L, segments=8, axis="X", mat_index=0)
                c.add_cylinder(bm, (WHIP_L + 0.002, 0, 0), WHIP_R * 2, 0.004, segments=8, axis="X", mat_index=0)  # tip
            elif kind == "dual":
                for sgn in (-1, 1):
                    ang = sgn * math.radians(16)
                    cx, cy = math.cos(ang) * (WHIP_L / 2 + 0.002), math.sin(ang) * (WHIP_L / 2 + 0.002)
                    verts_before = set(bm.verts)
                    c.add_cylinder(bm, (0, 0, 0), WHIP_R, WHIP_L, segments=8, axis="X", mat_index=0)
                    new = [v for v in bm.verts if v not in verts_before]
                    import bmesh
                    from mathutils import Matrix, Vector

                    bmesh.ops.rotate(bm, verts=new, cent=Vector((0, 0, 0)), matrix=Matrix.Rotation(ang, 3, "Z"))
                    bmesh.ops.translate(bm, verts=new, vec=Vector((cx, cy, 0)))
            else:  # 2 x 2 patch array on a hinged panel
                pw, pd = mw - 0.004, 0.044
                c.add_box(bm, (pw / 2 + 0.002, 0, 0), (pw, pd, 0.003), mat_index=1)
                for i in range(2):
                    for j in range(2):
                        for sz in (-1, 1):
                            c.add_box(bm, (0.002 + pw * (i + 0.5) / 2, -pd / 4 + j * pd / 2, sz * 0.0018), (pw / 2 - 0.008, pd / 2 - 0.008, 0.0007), mat_index=3)

        hz = mh + KNUCKLE_R + 0.0005
        ant = c.mesh_object(
            f"{part_id}_antenna",
            antenna,
            [m["brass"], m["white_paint"], m["aluminium"], m["copper"]],
            location=(-mw / 2 + 0.003, 0, hz),
            parent=root,
            smooth="auto",
        )
        c.keyframe_rotation(ant, [(1, (0, 0, 0)), (1 + DEPLOY_FRAMES, (0, -math.pi / 2, 0))])
        c.push_to_nla(ant, f"deploy_{part_id}")
        ant.rotation_euler = (0, 0, 0)
        hinges = [fam.hinge(ant, root, (0, 1, 0), (0, -hinge_w / 2, 0), (0, hinge_w / 2, 0), -math.pi / 2)]
        variants[part_id] = fam.variant_meta(root, deploy_frames=DEPLOY_FRAMES, hinges=hinges, flip=False)
    return fam.export_family("radio", "radio.py", VERSION, variants, names)


if __name__ == "__main__":
    c.write_manifest_entry(build())
