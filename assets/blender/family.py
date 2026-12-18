"""Shared helpers for the seven component-family scripts (rebuild Phase 2A). Not a model script.

A family script builds every catalogue variant of one subsystem into ONE GLB
(web/public/models/satellite/components/<family>.glb), so meshes and materials are shared:

  <partId>                 variant root (exact catalogue id), origin = mount point on the socket
  <partId>_<piece>         named sub-parts (body, lens, baffle, wing_1, antenna, ...)

Local frame of every variant (Blender authoring axes; the socket supplies the placement):
  +Z  outward normal of the mounting face (glTF +Y)
  +Y  along the satellite's long axis for side mounts (glTF -Z)
  origin on the face surface (external mounts) or on the bay floor (internal mounts)

Deployables put each moving node's origin on its hinge line and animate it in an NLA track
named deploy_<partId> (one glTF animation per variant). Frame 1 is the stowed pose.
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402

import common as c  # noqa: E402

FPS = 24

# Material palette (night palette: brass #C9A15A is allowed on hardware; sol orange is reserved for
# the Sun and alerts, lapis for UI selection, so neither is a part colour).
PALETTE = {
    "aluminium": ((0.78, 0.79, 0.80), 1.0, 0.32),
    "anodised_black": ((0.06, 0.065, 0.075), 0.4, 0.5),
    "satin_panel": ((0.30, 0.32, 0.35), 0.55, 0.45),
    "brass": ((0.79, 0.63, 0.35), 1.0, 0.35),
    "copper": ((0.72, 0.42, 0.25), 1.0, 0.35),
    "lens_glass": ((0.015, 0.025, 0.045), 0.0, 0.04),
    "white_paint": ((0.82, 0.82, 0.79), 0.0, 0.55),
    "cell_sleeve": ((0.16, 0.20, 0.26), 0.2, 0.45),
    "wing_substrate": ((0.62, 0.55, 0.30), 0.2, 0.6),
    "baffle_black": ((0.025, 0.027, 0.03), 0.2, 0.7),
}
DOUBLE_SIDED = {"baffle_black"}  # open tubes (baffles) are seen from inside

# Owner Gemini textures (assets/incoming/gemini, provenance ai-generated), resized to 512 px in Blender
TEXTURES = {
    "solar_cells": ("tex-solar-cells", 512, 0.3, 0.25, (0.04, 0.06, 0.16)),
    "pcb": ("tex-pcb-board", 512, 0.1, 0.55, (0.08, 0.16, 0.12)),
    "mli_gold": ("tex-mli-gold", 512, 0.9, 0.38, (0.80, 0.62, 0.30)),
}


def mat(name: str) -> bpy.types.Material:
    if name in TEXTURES:
        stem, size, metal, rough, viewport = TEXTURES[name]
        return c.image_material(name, c.incoming_texture(stem), size, metallic=metal, roughness=rough, viewport=viewport)
    color, metal, rough = PALETTE[name]
    m = c.material(name, color, metallic=metal, roughness=rough)
    if name in DOUBLE_SIDED:
        m.use_backface_culling = False
    return m


def texture_records(used: list[str]) -> list[dict]:
    out = []
    for name in sorted(set(used) & set(TEXTURES)):
        stem, size, *_ = TEXTURES[name]
        out.append(
            {
                "material": name,
                "file": f"assets/incoming/gemini/{stem}.jpeg",
                "sizePx": size,
                "provenance": "ai-generated",
                "source": "Gemini (owner-generated)",
            }
        )
    return out


def hinge(obj, root, axis_local, edge_a, edge_b, deploy_rad: float) -> dict:
    """Describes a hinge: node origin, axis and the hinge edge, in root space and node-local glTF axes."""
    bpy.context.view_layer.update()  # matrix_world is stale until the depsgraph updates
    return {
        "node": obj.name,
        "originM": c.local_point_in(obj, root, (0, 0, 0)),
        "axis": c.local_dir_in(obj, root, axis_local),
        "axisLocal": c.to_gltf_axes(axis_local),
        "edgeM": [c.local_point_in(obj, root, edge_a), c.local_point_in(obj, root, edge_b)],
        "edgeLocal": [c.to_gltf_axes(edge_a), c.to_gltf_axes(edge_b)],
        "deployRad": round(deploy_rad, 6),
    }


def variant_meta(root, *, deploy_frames: int = 0, hinges: list | None = None, orientation_steps=(0, 90, 180, 270), flip=False) -> dict:
    """Bounds (stowed, deployed, swept clearance) and assembly hints for one variant root."""
    scene = bpy.context.scene
    objs = c.descendants(root)
    scene.frame_set(1)
    stowed = c.bounds_in(objs, root)
    meta = {
        "node": root.name,
        "nodes": [o.name for o in objs],
        "boundsM": {"stowed": stowed},
        "orientationSteps": list(orientation_steps),
        "flip": flip,
        "deployClip": None,
        "clearanceEnvelope": None,
        "hinges": hinges or [],
    }
    if deploy_frames:
        boxes = []
        for f in range(1, deploy_frames + 2, 2):
            scene.frame_set(f)
            boxes.append(c.bounds_in(objs, root))
        scene.frame_set(deploy_frames + 1)
        meta["boundsM"]["deployed"] = c.bounds_in(objs, root)
        meta["clearanceEnvelope"] = {"kind": "swept-aabb", **c.union_bounds(boxes)}
        meta["deployClip"] = f"deploy_{root.name}"
        meta["deployDurationS"] = round(deploy_frames / FPS, 4)
        scene.frame_set(1)
    return meta


def export_family(family: str, script: str, version: int, variants: dict, materials: list[str]) -> dict:
    scene = bpy.context.scene
    ends = [v.get("deployDurationS", 0) for v in variants.values()]
    scene.frame_end = 1 + int(round(max(ends + [0]) * FPS))
    rel = f"satellite/components/{family}.glb"
    c.export_glb(rel, image_format="JPEG" if set(materials) & set(TEXTURES) else "AUTO", image_quality=82)
    nodes = []
    for v in variants.values():
        nodes.extend(v["nodes"])
    clips = [{"name": v["deployClip"], "durationS": v["deployDurationS"]} for v in variants.values() if v["deployClip"]]
    return {
        "id": f"component-{family}",
        "file": rel,
        "kind": "component-family",
        "compress": "meshopt",
        "family": family,
        "nodes": nodes,
        "clips": clips,
        "variants": variants,
        "provenance": "blender-script",
        "script": f"assets/blender/{script}",
        "version": version,
        "materials": sorted(set(materials)),
        "textures": texture_records(materials),
    }
