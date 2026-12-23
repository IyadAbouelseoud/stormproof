"""Review renders of the lit hall in Cycles, from the game's cameras, straight from the scripts (no GLB, no bake).

    "$BLENDER_BIN" -b --factory-startup -P assets/blender/hall/_view.py -- title,build --mood lamp --samples 48 --width 960
--baked shows the exported GLBs with the light maps on them (night 1, lamp, work by mood), as the game would before live lights.
Moods: lamp (night + lamp), work (night + lamp + work), night, clay (even light, to read shapes). Output: qa/play/shots/hall/<mood>_<view>.png"""
from __future__ import annotations

import argparse
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402

import common  # noqa: E402
from _kit import to_objects  # noqa: E402
from _scene import K3000, K4000, MOON, MOON_DIR, MOON_E, PANEL_RADIANCE, WINDOW_RADIANCE, ROOT, all_geos, lights  # noqa: E402
from materials import mat  # noqa: E402

VIEWS = {  # position, target, vertical fov, game axes
    "title": ((-10.9, 1.62, 6.6), (-0.6, 2.35, -0.9), 50),
    "ref": ((-10.9, 1.62, -6.2), (-0.6, 2.6, 0.9), 50),
    "build": ((-1.2, 1.55, 1.35), (-2.0, 1.15, 0.0), 32),
    "arrive": ((-0.9, 1.6, 2.6), (-2.0, 1.2, 0.0), 40),
    "bench": ((-1.7, 1.75, 1.15), (-2.05, 0.95, 0.02), 50),
    "left": ((-2.55, 1.35, 0.95), (-2.55, 0.97, 0.05), 42),
    "right": ((-1.25, 1.30, 0.75), (-1.35, 1.0, -0.05), 42),
    "fixture": ((-1.68, 1.12, 0.52), (-2.0, 0.985, 0.0), 26),
    "lamp": ((-2.2, 1.55, 0.95), (-2.62, 1.45, -0.05), 40),
    "trolley": ((1.0, 1.35, 2.55), (1.6, 0.92, 1.5), 40),
    "west": ((-4.6, 1.8, 1.2), (-11.8, 2.0, -0.9), 40),
    "door": ((2.5, 1.7, 0.5), (12.0, 3.2, 0.3), 60),
    "roof": ((-6.0, 1.6, 4.0), (4.0, 8.5, -3.0), 65),
    "crane": ((1.0, 4.0, 5.0), (4.6, 6.9, 1.0), 50),
    "north": ((-3.0, 1.7, 2.4), (-4.0, 1.6, -8.0), 60),
    "northeast": ((3.0, 1.7, 1.0), (7.0, 3.0, -8.0), 65),
    "south": ((0.0, 1.7, -1.0), (0.5, 2.0, 8.0), 70),
    "hook": ((3.6, 5.3, 2.6), (4.6, 5.3, 1.5), 40),
    "tentroof": ((-8.0, 4.6, 5.0), (-2.0, 2.4, 0.0), 40),
}


def bl(p):
    return Vector((p[0], -p[2], p[1]))


def proxy(w=0.1):
    """Stand-in for the satellite, never exported."""
    me = bpy.data.meshes.new("proxy")
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bm.to_mesh(me)
    o = bpy.data.objects.new("proxy", me)
    o.scale = (w, 0.1, 0.34)
    o.location = bl((-2, 1.2, 0))
    me.materials.append(mat("alu_machined"))
    bpy.context.scene.collection.objects.link(o)


def add_light(kind, name, pos, color, aim=None, **kw):
    ld = bpy.data.lights.new(name, kind)
    ld.color = color
    for k, v in kw.items():
        setattr(ld, k, v)
    o = bpy.data.objects.new(name, ld)
    o.location = bl(pos)
    if aim is not None:
        o.rotation_euler = (bl(aim) - bl(pos)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def lights_for(groups):
    """Light objects of the named groups; the same set the bake uses."""
    L, made = lights(), []
    if "lamp" in groups:
        p = L["lamp"]
        made.append(add_light("POINT", "lamp", p["position"], K3000, energy=p["candela"] * 4 * math.pi, shadow_soft_size=0.024))
    if "work" in groups:
        for p in L["panels"]:
            w, d = p["size"]
            x, y, z = p["position"]
            made.append(add_light("AREA", p["node"], (x, y - 0.004, z), K4000, aim=(x, y - 1, z), shape="RECTANGLE", size=w, size_y=d, energy=p["radiance"] * math.pi * w * d))
        for p in L["pendants"]:
            made.append(add_light("POINT", p["node"], p["position"], K4000, energy=p["candela"] * 4 * math.pi, shadow_soft_size=0.04))
    if "night" in groups:
        made.append(add_light("SUN", "moon", (0, 9, 0), MOON, aim=tuple(np.array((0, 9, 0)) + MOON_DIR), energy=MOON_E, angle=math.radians(1.6)))
    return made


def no_shadow(objs):
    for o in objs:
        if o.name.split("__")[-1] in ("light_lamp", "light_panel", "glass_frosted", "glass_clear"):
            o.visible_shadow = False


def baked(geos, weights):
    """The GLBs as shipped, every surface glowing with albedo x light map: proves UV1, names, ranges and orientation."""
    import json

    from _scene import MANIFEST

    man = json.load(open(MANIFEST, encoding="utf8"))
    objs = []
    for g in geos:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "web/public/models/hall", g.file + ".glb"))
        info = man["light"].get(g.atlas)
        for o in set(bpy.data.objects) - before:
            if o.type != "MESH":
                continue
            objs.append(o)
            base = o.data.materials[0].name.split(".")[0].lstrip("_")
            if not o.data.materials[0].name.startswith("_") and "@" not in o.data.materials[0].name:
                o.data.materials[0].name = "_" + o.data.materials[0].name      # the GLB's bare one; the library's takes the name
            name = f"{base}@{g.atlas}"
            m = bpy.data.materials.get(name)
            if not m:
                m = mat(base).copy()
                m.name = name
                nt = m.node_tree
                b = nt.nodes["Principled BSDF"]
                if info and base not in ("light_lamp", "light_panel", "glass_frosted", "glass_clear", "screen") and not base.startswith("led"):
                    uv = nt.nodes.new("ShaderNodeUVMap")
                    uv.uv_map = o.data.uv_layers[1].name
                    acc = None
                    for w, k in zip(weights, ("night", "lamp", "work")):
                        if not w or k not in info["range"]:
                            continue
                        t = nt.nodes.new("ShaderNodeTexImage")
                        t.image = bpy.data.images.load(os.path.join(ROOT, "web/public/models/hall/light", f"{g.atlas}_{k}.webp"), check_existing=True)
                        t.image.colorspace_settings.name = "Non-Color"
                        nt.links.new(uv.outputs[0], t.inputs[0])
                        x = nt.nodes.new("ShaderNodeVectorMath")
                        x.operation = "MULTIPLY"
                        nt.links.new(t.outputs[0], x.inputs[0])
                        nt.links.new(t.outputs[0], x.inputs[1])
                        y = nt.nodes.new("ShaderNodeVectorMath")
                        y.operation = "MULTIPLY_ADD"
                        nt.links.new(x.outputs[0], y.inputs[0])
                        y.inputs[1].default_value = (info["range"][k] * w,) * 3
                        if acc:
                            nt.links.new(acc.outputs[0], y.inputs[2])
                        acc = y
                    c = nt.nodes.new("ShaderNodeVectorMath")
                    c.operation = "MULTIPLY"
                    src = b.inputs["Base Color"]
                    if src.links:
                        nt.links.new(src.links[0].from_socket, c.inputs[0])
                    else:
                        c.inputs[0].default_value = src.default_value[:3]
                    nt.links.new(acc.outputs[0], c.inputs[1])
                    nt.links.new(c.outputs[0], b.inputs["Emission Color"])
                    b.inputs["Emission Strength"].default_value = 1
            o.data.materials[0] = m
    return objs


def main():
    p = argparse.ArgumentParser()
    p.add_argument("views")
    p.add_argument("--mood", default="lamp")
    p.add_argument("--samples", type=int, default=40)
    p.add_argument("--width", type=int, default=960)
    p.add_argument("--ev", type=float)
    p.add_argument("--only", help="files to include, comma separated")
    p.add_argument("--cols", type=int, default=2)
    p.add_argument("--baked", action="store_true")
    p.add_argument("--six", action="store_true", help="6U in the fixture")
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    common.reset_scene()
    sc = bpy.context.scene
    geos, _ = all_geos()
    if a.baked:
        objs = baked(geos, {"lamp": (1, 1, 0), "work": (1, 1, 1), "night": (1, 0, 0), "clay": (0, 0, 1)}[a.mood])
    else:
        objs = [o for g in geos if not a.only or g.file in a.only.split(",") for o in to_objects(g, mat)]
        proxy(0.2263 if a.six else 0.1)
    for o in objs:
        if "fixture_clamp" in o.name:
            o.hide_render = ("_6u" in o.name) != a.six
    no_shadow(objs)
    groups = {"lamp": ("night", "lamp"), "work": ("night", "lamp", "work"), "night": ("night",), "clay": ()}[a.mood]
    if not a.baked:
        lights_for(groups)

    def emit(name, col, s):
        m = bpy.data.materials.get(name)
        if m:
            b = m.node_tree.nodes["Principled BSDF"]
            b.inputs["Emission Color"].default_value = (*col, 1)
            b.inputs["Emission Strength"].default_value = s

    for m in bpy.data.materials if a.baked else ():
        k = m.name.split("@")[0]
        if "@" in m.name and k in ("glass_frosted", "light_lamp", "light_panel"):
            emit(m.name, {"glass_frosted": MOON, "light_lamp": K3000, "light_panel": K4000}[k], {"glass_frosted": WINDOW_RADIANCE, "light_lamp": 60, "light_panel": PANEL_RADIANCE if "work" in groups else 0}[k])
    emit("glass_frosted", MOON, WINDOW_RADIANCE)
    emit("light_lamp", K3000, 60 if "lamp" in groups else 0)
    emit("light_panel", K4000, PANEL_RADIANCE if "work" in groups else 0)
    for m in [m for m in bpy.data.materials if m.name.startswith("line_")]:                       # worn paint: coverage sits in the texture's alpha
        t = next((n for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image.name.startswith("color")), None)
        if t:
            m.node_tree.links.new(t.outputs["Alpha"], m.node_tree.nodes["Principled BSDF"].inputs["Alpha"])
    for m in bpy.data.materials:                    # textures by UV0, as the game does
        for n in m.node_tree.nodes if m.node_tree else ():
            if n.type == "TEX_COORD":
                m.node_tree.links.new(n.outputs["UV"], next(k for k in m.node_tree.nodes if k.type == "MAPPING").inputs[0])
            elif n.type == "TEX_IMAGE":
                n.projection = "FLAT"
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.8, 0.88, 1, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.0
    sc.world = w
    if a.mood == "clay":
        for o in objs:
            if o.name.startswith("room__wall_panel"):
                o.visible_shadow = o.visible_diffuse = False
        w.node_tree.nodes["Background"].inputs[1].default_value = 0.8
        add_light("SUN", "k", (0, 9, 0), (1, 0.95, 0.88), aim=(4, 0, -6), energy=2.2, angle=0.2)
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising = a.samples, True
    sc.cycles.max_bounces, sc.cycles.transparent_max_bounces = 6, 16
    sc.cycles.sample_clamp_indirect = 4
    sc.render.threads_mode, sc.render.threads = "FIXED", 14
    sc.render.resolution_x, sc.render.resolution_y = a.width, a.width * 9 // 16
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.exposure = a.ev if a.ev is not None else {"lamp": 1.6, "work": 0.0, "night": 4.0, "clay": 0.0}[a.mood]
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.clip_start, cam.data.sensor_fit = 0.02, "VERTICAL"
    out = os.path.join(ROOT, "qa/play/shots/hall")
    os.makedirs(out, exist_ok=True)
    tiles = []
    for v in a.views.split(","):
        pos, tgt, fov = VIEWS[v]
        cam.location = bl(pos)
        cam.rotation_euler = (bl(tgt) - bl(pos)).to_track_quat("-Z", "Y").to_euler()
        cam.data.angle = math.radians(fov)
        sc.render.filepath = f = os.path.join(out, f"{a.mood}_{v}.png")
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(f)
        tiles.append(np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], 4))
        print("VIEW", f)
    if len(tiles) > 1:
        while len(tiles) % a.cols:
            tiles.append(np.zeros_like(tiles[0]))
        sh = np.concatenate([np.concatenate(tiles[i:i + a.cols], 1) for i in range(0, len(tiles), a.cols)][::-1], 0)
        im = bpy.data.images.new("sheet", sh.shape[1], sh.shape[0])
        im.pixels.foreach_set(sh.ravel())
        im.filepath_raw, im.file_format = os.path.join(out, "sheet.png"), "PNG"
        im.save()


if __name__ == "__main__":
    main()
