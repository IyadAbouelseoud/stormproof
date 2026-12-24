"""Review renders of the lit room in Cycles from the game's cameras, no GLB and no bake.

    sh qa/play/turn.sh blender "$BLENDER_BIN" -b --factory-startup -P assets/blender/control-room/_view.py -- planning,archive --samples 24 --width 640
Output: qa/play/shots/control/view.png"""
from __future__ import annotations

import argparse
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bpy  # noqa: E402
import numpy as np  # noqa: E402

import _scene  # noqa: E402
import common  # noqa: E402
from _kit import to_objects  # noqa: E402
from _light import HIDE, area, bl, glow, lights_for  # noqa: E402
from materials import mat  # noqa: E402

VIEWS = {
    "planning": ((8.35, 4.42, -10.1), (6.5, 3.98, -11.5), 36),
    "debrief": ((8.0, 4.22, -11.75), (6.5, 3.98, -11.5), 40),
    "archive": ((6.4, 4.42, -11.6), (6.4, 4.3, -14.9), 40),
    "launch": ((7.9, 4.42, -12.1), (40, 4.9, -10.9), 17),
    "door": ((10.1, 4.35, -14.6), (5.0, 3.7, -10.6), 62),
    "west": ((8.2, 4.45, -9.2), (2.2, 3.7, -12.6), 58),
    "east": ((4.0, 4.45, -13.6), (11.0, 3.8, -10.8), 58),
    "table": ((7.7, 4.9, -10.3), (6.5, 3.5, -11.4), 42),
    "science": ((4.3, 4.25, -10.0), (2.4, 3.65, -9.6), 50),
    "power": ((3.5, 4.35, -12.7), (3.1, 3.65, -14.7), 50),
    "orbit": ((8.7, 4.3, -11.2), (10.7, 3.65, -11.7), 50),
    "lead": ((7.2, 4.5, -11.7), (8.2, 3.75, -13.1), 45),
    "shelf": ((6.6, 4.1, -13.2), (6.2, 3.55, -14.9), 48),
}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("views")
    p.add_argument("--groups", default="night,lamp,work")
    p.add_argument("--mission", default="angola")
    p.add_argument("--samples", type=int, default=24)
    p.add_argument("--width", type=int, default=640)
    p.add_argument("--ev", type=float, default=1.4)
    p.add_argument("--cols", type=int, default=2)
    p.add_argument("--clay", action="store_true")
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    common.reset_scene()
    sc = bpy.context.scene
    g, _ = _scene.build()

    def get(name):
        return mat(name if name != "monitor_pic" else "screen")

    objs = to_objects(g, get)
    groups = a.groups.split(",")
    G = glow(groups)
    for o in objs:
        name = o.name.split("__")[-1].split(".")[0]
        if name in HIDE:
            o.visible_shadow = False
        if o.name.startswith("dress_") and a.mission not in o.name:
            o.hide_render = True
        if name in G and name != "monitor_pic":
            b = o.data.materials[0].node_tree.nodes["Principled BSDF"]
            b.inputs["Emission Color"].default_value = (*G[name][0], 1)
            b.inputs["Emission Strength"].default_value = 40 if name == "bulb_desk" and "lamp" in groups else G[name][1]
        if name == "monitor_pic":
            m = bpy.data.materials.new("mon")
            m.use_nodes = True
            nt = m.node_tree
            b = nt.nodes["Principled BSDF"]
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = bpy.data.images.load(os.path.join(_scene.ROOT, "web/public/textures/monitors/color.webp"))
            nt.links.new(t.outputs[0], b.inputs["Emission Color"])
            b.inputs["Emission Strength"].default_value = 1.2
            b.inputs["Base Color"].default_value = (0, 0, 0, 1)
            o.data.materials[0] = m
    for m in bpy.data.materials:                         # textures by UV0, as the game does; the printed page counts v from its top
        for n in m.node_tree.nodes if m.node_tree and m.name != "mon" else ():
            if n.type == "TEX_COORD":
                k = next(x for x in m.node_tree.nodes if x.type == "MAPPING")
                m.node_tree.links.new(n.outputs["UV"], k.inputs[0])
                if m.name.startswith("sheet"):
                    k.inputs["Scale"].default_value = (1, -1, 1)
                    k.inputs["Location"].default_value = (0, 1, 0)
            elif n.type == "TEX_IMAGE":
                n.projection = "FLAT"
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.08, 0.14, 0.3, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.0
    sc.world = w
    if a.clay:
        for m in bpy.data.materials:
            pass
        for x in (4, 6.5, 9):
            for z in (-13.3, -9.8):
                area("c", (x, 5.6, z), (x, 0, z), (1, 1, 1), 1.0, 2, 2)
    else:
        for o in lights_for(groups):
            o.visible_camera = o.name.startswith(("sky", "sun"))
    if "work" in groups:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=0.34, location=bl(_scene._room.GLOBE))
        o = bpy.context.object
        m = bpy.data.materials.new("earth")
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (0.02, 0.05, 0.12, 1)
        b.inputs["Emission Color"].default_value = (0.10, 0.22, 0.5, 1)
        b.inputs["Emission Strength"].default_value = 0.6
        o.data.materials.append(m)
        o.visible_shadow = o.visible_diffuse = False
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising = a.samples, True
    sc.cycles.max_bounces, sc.cycles.transparent_max_bounces = 5, 12
    sc.cycles.sample_clamp_indirect = 3
    sc.render.threads_mode, sc.render.threads = "FIXED", 14
    sc.render.resolution_x, sc.render.resolution_y = a.width, a.width * 10 // 16
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.exposure = a.ev
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.clip_start, cam.data.sensor_fit = 0.02, "VERTICAL"
    out = os.path.join(_scene.ROOT, "qa/play/shots/control")
    os.makedirs(out, exist_ok=True)
    tiles = []
    for v in a.views.split(","):
        pos, tgt, fov = VIEWS[v]
        cam.location = bl(pos)
        cam.rotation_euler = (bl(tgt) - bl(pos)).to_track_quat("-Z", "Y").to_euler()
        cam.data.angle = math.radians(fov)
        sc.render.filepath = f = os.path.join(out, f"v_{v}.png")
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(f)
        tiles.append(np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], 4))
        print("VIEW", v, flush=True)
    while len(tiles) % a.cols:
        tiles.append(np.zeros_like(tiles[0]))
    sh = np.concatenate([np.concatenate(tiles[i:i + a.cols], 1) for i in range(0, len(tiles), a.cols)][::-1], 0)
    im = bpy.data.images.new("sheet", sh.shape[1], sh.shape[0])
    im.pixels.foreach_set(sh.ravel())
    im.filepath_raw, im.file_format = os.path.join(out, "view.png"), "PNG"
    im.save()


main()
