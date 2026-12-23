"""Blender side of the shared material library (assets/materials/library.json).

A mesh carries only the material NAME into the game; these node set-ups are for bakes and review renders.
    from materials import mat
    obj.data.materials.append(mat("alu_brushed"))
"""
from __future__ import annotations

import json
import os

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
LIBRARY: dict = {k: v for f in sorted(os.listdir(os.path.join(ROOT, "assets", "materials"))) if f.endswith(".json") for k, v in json.load(open(os.path.join(ROOT, "assets", "materials", f), encoding="utf8"))["materials"].items()}
TEXTURES = os.path.join(ROOT, "web", "public", "textures")


def srgb(hex_: str) -> tuple[float, float, float]:
    c = [int(hex_[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def mat(name: str, textured: bool = True) -> bpy.types.Material:
    """The library material `name`, made once. Tiling textures are box-projected in object space at true scale."""
    found = bpy.data.materials.get(name)
    if found:
        return found
    if name not in LIBRARY:
        raise KeyError(f"material '{name}' is not in assets/materials/library.json")
    d = LIBRARY[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    col = srgb(d["color"])
    b.inputs["Base Color"].default_value = (*col, 1)
    b.inputs["Metallic"].default_value = d.get("metal", 0)
    b.inputs["Roughness"].default_value = d.get("rough", 0.5)
    b.inputs["Coat Weight"].default_value = d.get("clearcoat", 0)
    b.inputs["Coat Roughness"].default_value = d.get("clearcoatRough", 0.03)
    if "opacity" in d:
        b.inputs["Alpha"].default_value = d["opacity"]
    if "emissive" in d:
        b.inputs["Emission Color"].default_value = (*srgb(d["emissive"]), 1)
        b.inputs["Emission Strength"].default_value = d.get("emissiveIntensity", 1)
    m.diffuse_color = (*col, 1)
    m.use_backface_culling = not d.get("doubleSided", False)
    folder = os.path.join(TEXTURES, d["set"]) if "set" in d else ""
    if textured and folder and os.path.isdir(folder):
        _textures(nt, b, folder, d, col)
    return m


def _textures(nt, b, folder: str, d: dict, col) -> None:
    """color.webp multiplies the base colour (mid-grey 0.5 = unchanged), rough.webp multiplies roughness the same way."""
    N = nt.nodes.new
    tc, mp = N("ShaderNodeTexCoord"), N("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1 / d["tile"],) * 3
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    def tex(file: str, space: str):
        path = os.path.join(folder, file)
        if not os.path.exists(path):
            return None
        t = N("ShaderNodeTexImage")
        t.image = bpy.data.images.load(path, check_existing=True)
        t.image.colorspace_settings.name = space
        t.projection, t.projection_blend = "BOX", 0.15
        nt.links.new(mp.outputs[0], t.inputs[0])
        return t

    c = tex("color.webp", "Non-Color")
    if c:
        x = N("ShaderNodeVectorMath")
        x.operation = "MULTIPLY"
        x.inputs[1].default_value = tuple(v * 2 for v in col)
        nt.links.new(c.outputs[0], x.inputs[0])
        nt.links.new(x.outputs[0], b.inputs["Base Color"])
    r = tex("rough.webp", "Non-Color")
    if r:
        x = N("ShaderNodeMath")
        x.operation, x.use_clamp = "MULTIPLY", True
        x.inputs[1].default_value = d.get("rough", 0.5) * 2
        nt.links.new(r.outputs[0], x.inputs[0])
        nt.links.new(x.outputs[0], b.inputs["Roughness"])
    n = tex("normal.webp", "Non-Color")
    if n:
        x = N("ShaderNodeNormalMap")
        x.inputs["Strength"].default_value = 0.6
        nt.links.new(n.outputs[0], x.inputs["Color"])
        nt.links.new(x.outputs[0], b.inputs["Normal"])
