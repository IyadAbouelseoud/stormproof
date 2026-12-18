"""Temporary 3U CubeSat for the rebuild Phase 1 3D spike (replaced by the Phase 2A asset set).

Nodes (stable names, glTF Y-up after export):
  satellite_3u   root, origin at the chassis centre
  chassis        body panels + four corner rails, 100 x 100 x 340.5 mm (CubeSat 3U envelope)
  wing_left      solar wing on the -X face, origin on its hinge line
  wing_right     solar wing on the +X face, origin on its hinge line
  camera_body    nadir camera barrel on the -Z end (glTF -Y)
  camera_lens    child of camera_body
  antenna        tape antenna on the +Z end (glTF +Y), origin at its base
Clip:
  deploy         both wings swing 90 degrees about their hinges, 2 s at 24 fps

Run with `node assets/blender/build.mjs` (never export by hand).
"""

from __future__ import annotations

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402

MODEL_ID = "spike-satellite-3u"
MODEL_FILE = "spike/satellite-3u.glb"
MODEL_VERSION = 1

# CubeSat 3U envelope (CubeSat Design Specification): 100 x 100 x 340.5 mm, 8.5 mm rails.
W = 0.100
H = 0.3405
RAIL = 0.0085
BODY = W - 2 * 0.003  # panels sit 3 mm inside the rail faces
HALF = W / 2

WING_W = 0.090  # across the face (Blender Y)
WING_H = 0.320  # along the long axis (Blender Z)
WING_T = 0.0024
WING_GAP = 0.0015  # stowed clearance off the rail face
DEPLOY_FRAMES = 48  # 2 s at 24 fps


def build() -> dict:
    scene = c.reset_scene(fps=24)

    m_rail = c.material("aluminium_rail", (0.78, 0.79, 0.80), metallic=1.0, roughness=0.32)
    m_panel = c.material("anodised_panel", (0.10, 0.11, 0.13), metallic=0.4, roughness=0.55)
    m_cell = c.material("solar_cell", (0.04, 0.07, 0.22), metallic=0.6, roughness=0.18)
    m_substrate = c.material("wing_substrate", (0.62, 0.55, 0.30), metallic=0.2, roughness=0.6)
    m_glass = c.material("lens_glass", (0.02, 0.02, 0.025), metallic=0.0, roughness=0.05)
    m_gold = c.material("gold_foil", (0.85, 0.62, 0.22), metallic=1.0, roughness=0.35)

    root = c.empty("satellite_3u")

    # ---- chassis: inset body + four full-length corner rails (two materials) -------------------
    def chassis(bm):
        c.add_box(bm, (0, 0, 0), (BODY, BODY, H - 0.012), mat_index=1)
        for sx in (-1, 1):
            for sy in (-1, 1):
                c.add_box(bm, (sx * (HALF - RAIL / 2), sy * (HALF - RAIL / 2), 0), (RAIL, RAIL, H), mat_index=0)
        # end plates
        for sz in (-1, 1):
            c.add_box(bm, (0, 0, sz * (H / 2 - 0.004)), (W - 0.004, W - 0.004, 0.008), mat_index=0)

    chassis_obj = c.mesh_object("chassis", chassis, [m_rail, m_panel], parent=root)
    c.bevel(chassis_obj, 0.0008)

    # ---- solar wings: origin on the hinge line (vertical edge at +Y of each X face) ----------
    def wing(bm):
        # panel spans -Y from the hinge; substrate box + a 2 x 6 grid of raised cells on both faces
        c.add_box(bm, (0, -WING_W / 2, 0), (WING_T, WING_W, WING_H), mat_index=1)
        cols, rows = 2, 6
        cw = (WING_W - 0.010) / cols
        ch = (WING_H - 0.014) / rows
        for side in (-1, 1):
            for i in range(cols):
                for j in range(rows):
                    y = -0.005 - cw * (i + 0.5)
                    z = -WING_H / 2 + 0.007 + ch * (j + 0.5)
                    c.add_box(bm, (side * (WING_T / 2 + 0.0004), y, z), (0.0008, cw - 0.002, ch - 0.002), mat_index=0)

    hinge_x = HALF + WING_GAP + WING_T / 2
    hinge_y = HALF - 0.002
    wings = {}
    for name, sx, deploy_rz in (("wing_left", -1, -math.pi / 2), ("wing_right", 1, math.pi / 2)):
        obj = c.mesh_object(name, wing, [m_cell, m_substrate], location=(sx * hinge_x, hinge_y, 0.0), parent=root)
        # stowed at frame 1, deployed at the end; swing out about the vertical hinge
        c.keyframe_rotation(obj, [(1, (0.0, 0.0, 0.0)), (1 + DEPLOY_FRAMES, (0.0, 0.0, deploy_rz))])
        c.push_to_nla(obj, "deploy")
        obj.rotation_euler = (0.0, 0.0, 0.0)
        wings[name] = (obj, deploy_rz)

    # ---- camera: nadir end (-Z) -----------------------------------------------------------------
    cam_z = -H / 2 - 0.010

    def camera_body(bm):
        c.add_cylinder(bm, (0, 0, 0), 0.034, 0.020, segments=32, mat_index=0)
        c.add_cylinder(bm, (0, 0, -0.012), 0.026, 0.006, segments=32, mat_index=0)

    cam = c.mesh_object("camera_body", camera_body, [m_panel], location=(0.0, 0.0, cam_z), parent=root, smooth=True)

    def lens(bm):
        c.add_cylinder(bm, (0, 0, 0), 0.019, 0.006, segments=32, mat_index=0)

    c.mesh_object("camera_lens", lens, [m_glass], location=(0.0, 0.0, -0.0175), parent=cam, smooth=True)

    # ---- antenna: zenith end (+Z), origin at its base ----------------------------------------
    def antenna(bm):
        c.add_box(bm, (0, 0, 0.004), (0.022, 0.022, 0.008), mat_index=0)
        c.add_cylinder(bm, (0, 0, 0.008 + 0.085), 0.0016, 0.170, segments=8, mat_index=0)

    c.mesh_object("antenna", antenna, [m_gold], location=(0.025, -0.025, H / 2), parent=root)

    scene.frame_end = 1 + DEPLOY_FRAMES
    scene.frame_set(1)

    meshes = [o for o in scene.objects if o.type == "MESH"]
    stowed_bounds = c.bounds_m(meshes)
    scene.frame_set(1 + DEPLOY_FRAMES)
    deployed_bounds = c.bounds_m(meshes)
    scene.frame_set(1)

    pivots = {
        name: {"originM": c.to_gltf_axes(obj.matrix_world.translation), "hingeAxis": [0, 1, 0], "deployRad": round(rz, 6)}
        for name, (obj, rz) in wings.items()
    }
    pivots["antenna"] = {"originM": c.to_gltf_axes(scene.objects["antenna"].matrix_world.translation)}

    c.export_glb(MODEL_FILE)
    return {
        "id": MODEL_ID,
        "file": MODEL_FILE,
        "nodes": ["satellite_3u", "chassis", "wing_left", "wing_right", "camera_body", "camera_lens", "antenna"],
        "boundsM": {"stowed": stowed_bounds, "deployed": deployed_bounds},
        "pivots": pivots,
        "clips": [{"name": "deploy", "durationS": round(DEPLOY_FRAMES / scene.render.fps, 4)}],
        "provenance": "blender-script",
        "script": "assets/blender/spike_satellite.py",
        "version": MODEL_VERSION,
        "materials": sorted(m.name for m in (m_rail, m_panel, m_cell, m_substrate, m_glass, m_gold)),
    }


if __name__ == "__main__":
    c.write_manifest_entry(build())
