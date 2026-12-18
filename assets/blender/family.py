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
# PBR library (A18, docs/rebuild/QUALITY_BAR.md §2.1): one entry per real-world material,
# (linear base colour, metallic, roughness). Frames and every family share these names.
PALETTE = {
    "aluminium": ((0.80, 0.81, 0.82), 1.0, 0.28),  # machined aluminium: structure, rings, brackets
    "hard_anodised": ((0.10, 0.10, 0.11), 0.6, 0.42),  # CubeSat rails
    "anodised_black": ((0.03, 0.03, 0.035), 0.5, 0.38),  # housings
    "satin_panel": ((0.30, 0.32, 0.35), 0.55, 0.45),  # legacy name, kept for small accents
    "steel": ((0.62, 0.62, 0.64), 1.0, 0.22),  # fasteners
    "brass": ((0.79, 0.63, 0.35), 1.0, 0.30),
    "copper": ((0.72, 0.42, 0.25), 1.0, 0.30),
    "gold_plate": ((1.0, 0.77, 0.34), 1.0, 0.22),  # connector pins, pads
    "kapton": ((0.62, 0.30, 0.04), 0.0, 0.32),  # amber polyimide tape and film
    "connector_black": ((0.02, 0.02, 0.022), 0.0, 0.55),
    "lens_glass": ((0.006, 0.012, 0.03), 0.0, 0.02),
    "white_paint": ((0.82, 0.82, 0.79), 0.0, 0.55),
    "cell_sleeve": ((0.12, 0.19, 0.30), 0.0, 0.32),  # battery cell shrink sleeve
    "wing_substrate": ((0.86, 0.86, 0.83), 0.0, 0.5),  # white wing back sheet
    "baffle_black": ((0.012, 0.013, 0.015), 0.0, 0.8),
    "led_status": ((0.05, 0.35, 0.12), 0.0, 0.4),  # status LED (2B lights it from install state)
}
DOUBLE_SIDED = {"baffle_black"}  # open tubes (baffles) are seen from inside
EMISSION = {"led_status": ((0.2, 1.0, 0.45), 2.0)}
COAT = {"lens_glass": (1.0, 0.0), "solar_cells": (0.6, 0.05)}  # clearcoat weight, coat roughness

# Owner Gemini textures (assets/incoming/gemini, provenance ai-generated), resized in Blender.
# name: (stem, px, metallic, roughness, viewport colour)
TEXTURES = {
    "solar_cells": ("tex-solar-cells-space", 512, 0.25, 0.16, (0.04, 0.06, 0.16)),  # 4 x 4 cells per image
    "pcb": ("tex-pcb-board", 512, 0.0, 0.72, (0.08, 0.16, 0.12)),  # semi-matte solder mask
    "mli_gold": ("tex-mli-blanket", 512, 0.7, 0.3, (0.80, 0.62, 0.30)),  # some diffuse so the gold reads on a dark stage
    "brushed_aluminium": ("tex-machined-aluminium", 512, 1.0, 0.3, (0.75, 0.75, 0.76)),
}


def mat(name: str) -> bpy.types.Material:
    if name in TEXTURES:
        stem, size, metal, rough, viewport = TEXTURES[name]
        m = c.image_material(name, c.incoming_texture(stem), size, metallic=metal, roughness=rough, viewport=viewport)
        if name in GRADES:
            GRADES[name](m.node_tree.nodes["Image Texture"].image)
    else:
        color, metal, rough = PALETTE[name]
        m = c.material(name, color, metallic=metal, roughness=rough)
        if name in DOUBLE_SIDED:
            m.use_backface_culling = False
        if name in EMISSION:
            col, strength = EMISSION[name]
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            bsdf.inputs["Emission Color"].default_value = (*col, 1.0)
            bsdf.inputs["Emission Strength"].default_value = strength
    if name in COAT:
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        weight, rough = COAT[name]
        bsdf.inputs["Coat Weight"].default_value = weight  # exported as KHR_materials_clearcoat
        bsdf.inputs["Coat Roughness"].default_value = rough
    return m


def _grade_solder_mask(img) -> None:
    """Deterministic grade of the owner's PCB texture. The source is very dark (about 1% linear
    albedo), so under the hangar's studio environment specular reflection outweighs the diffuse
    colour and the boards read beige. Solder mask is a mid green: lift and saturate the board
    while keeping chips dark and pads bright."""
    import numpy as np

    px = np.empty(len(img.pixels), dtype=np.float32)
    img.pixels.foreach_get(px)
    rgba = px.reshape(-1, 4)
    rgb = rgba[:, :3]
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    mask = np.clip(1.0 - np.abs(lum - 0.16) / 0.16, 0.0, 1.0)[:, None]  # board-coloured texels
    lifted = np.clip(rgb * 1.9 * np.array([0.85, 1.15, 0.95], dtype=np.float32), 0.0, 1.0)
    rgba[:, :3] = rgb * (1 - mask) + lifted * mask
    img.pixels.foreach_set(np.round(rgba.reshape(-1), 5))
    img.update()


# In-script colour grades per texture, applied after the resize (deterministic, recorded in the manifest).
GRADES: dict = {"pcb": _grade_solder_mask}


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
                **({"processing": "colour-graded in assets/blender/family.py"} if name in GRADES else {}),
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
