"""Contact sheet: one picture with six views of a model, one shared light rig. Every lane checks models with it.

    "$BLENDER_BIN" -b --factory-startup -P assets/blender/sheet.py -- web/public/models/hall/bench.glb
    options: --out qa/play/shots/sheets/bench.png  --views front,side,three,top,close,under  --close x,y,z,dist
             --size 640  --samples 24  --lit (use the file's own emissive materials only, for rooms)  --only node_name

A review render: material names are looked up in the shared library, so the sheet shows the shared materials.
Coordinates are the game's (metres, y up). Prints size, triangles, node count and materials that are not in the library.
"""
from __future__ import annotations

import argparse
import math
import os
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from materials import LIBRARY, ROOT, mat  # noqa: E402

VIEWS = {  # direction from the subject to the camera, Blender axes (z up; the game's +z is -y here)
    "front": (0, -1, 0.12), "side": (1, -0.02, 0.12), "back": (0, 1, 0.12), "three": (0.8, -1, 0.55),
    "three2": (-0.9, -0.8, 0.35), "top": (0.01, -0.12, 1), "under": (0.5, -0.8, -0.7), "close": (0.5, -1, 0.4),
}


def args():
    p = argparse.ArgumentParser()
    p.add_argument("glb", nargs="+")
    p.add_argument("--out")
    p.add_argument("--views", default="front,side,three,top,close,under")
    p.add_argument("--close")
    p.add_argument("--size", type=int, default=640)
    p.add_argument("--samples", type=int, default=24)
    p.add_argument("--lit", action="store_true")
    p.add_argument("--only")
    return p.parse_args(sys.argv[sys.argv.index("--") + 1 :])


def light(name, energy, size, color, loc, target):
    ld = bpy.data.lights.new(name, "AREA")
    ld.shape, ld.size, ld.size_y, ld.energy, ld.color = "RECTANGLE", size[0], size[1], energy, color
    o = bpy.data.objects.new(name, ld)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)


def main() -> None:
    a = args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    for g in a.glb:
        bpy.ops.import_scene.gltf(filepath=os.path.abspath(g))
    if a.only:
        root = bpy.data.objects[a.only]
        keep = {root, *root.children_recursive}
        for o in list(bpy.data.objects):
            if o not in keep:
                bpy.data.objects.remove(o)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    imported = {m for o in meshes for m in o.data.materials if m}
    unknown = []
    for m in imported:
        base = m.name.split(".")[0]
        if base in LIBRARY:
            m.name = f"_{m.name}"
            m.user_remap(mat(base))
        else:
            unknown.append(base)
    bpy.context.view_layer.update()
    pts = np.array([o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box])
    lo, hi = Vector(pts.min(0)), Vector(pts.max(0))
    c, size = (lo + hi) / 2, hi - lo
    tris = sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
    print(f"SHEET size x={size.x:.3f} y={size.z:.3f} z={size.y:.3f} m  tris={tris}  meshes={len(meshes)}  nodes={len(bpy.data.objects)}")
    print(f"SHEET centre x={c.x:.3f} y={c.z:.3f} z={-c.y:.3f}  unknown materials: {sorted(set(unknown)) or 'none'}")

    s = max(size.length / 1.6, 0.03)
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.055, 0.065, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.15 if a.lit else 1.0
    sc.world = w
    if not a.lit:
        k = s * s
        light("key", 90 * k, (s * 2, s * 1.4), (1, 0.93, 0.84), c + Vector((-s * 1.7, -s * 1.9, s * 2.4)), c)
        light("fill", 25 * k, (s * 3, s * 3), (0.8, 0.88, 1), c + Vector((s * 2.7, -s * 1.3, s * 0.6)), c)
        light("rim", 70 * k, (s * 0.7, s * 2.6), (1, 0.92, 0.82), c + Vector((s * 0.8, s * 2.4, s * 1.6)), c)
        light("under", 12 * k, (s * 2, s * 2), (1, 1, 1), c + Vector((0, -s, -s * 2.2)), c)

    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens, cam.data.clip_start = 50, 0.002
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = "BLENDER_EEVEE"
    sc.eevee.taa_render_samples = a.samples
    sc.eevee.use_raytracing = True
    sc.render.resolution_x, sc.render.resolution_y = a.size, int(a.size * 0.75)
    sc.view_settings.view_transform = "AgX"
    corners = [Vector((x, y, z)) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
    names = a.views.split(",")
    tiles = []
    for n in names:
        d = Vector(VIEWS[n]).normalized()
        rot = d.to_track_quat("Z", "Y")
        look, tan = c, math.tan(cam.data.angle / 2)
        if n == "close" and a.close:
            x, y, z, dist = map(float, a.close.split(","))
            look = Vector((x, -z, y))
        else:  # fit the eight corners to the frame
            q = rot.inverted()
            dist = max(max(abs(v.x) / tan, abs(v.y) / (tan * 0.75)) + v.z for v in (q @ (p - c) for p in corners)) * 1.06
            dist *= 0.45 if n == "close" else 1
        cam.location, cam.rotation_euler = look + d * dist, rot.to_euler()
        cam.data.clip_end = dist * 20
        f = os.path.join(tempfile.gettempdir(), f"sheet_{os.getpid()}_{n}.png")
        sc.render.filepath = f
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(f)
        tiles.append(np.array(im.pixels[:], dtype=np.float32).reshape(im.size[1], im.size[0], 4))
        os.remove(f)
    cols = min(3, len(tiles))
    while len(tiles) % cols:
        tiles.append(np.zeros_like(tiles[0]))
    rows = [np.concatenate(tiles[i : i + cols], 1) for i in range(0, len(tiles), cols)]
    sheet = np.concatenate(rows[::-1], 0)
    out = os.path.abspath(a.out or os.path.join(ROOT, "qa/play/shots/sheets", os.path.splitext(os.path.basename(a.glb[0]))[0] + ".png"))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    img = bpy.data.images.new("sheet", sheet.shape[1], sheet.shape[0])
    img.pixels.foreach_set(sheet.ravel())
    img.filepath_raw, img.file_format = out, "PNG"
    img.save()
    print(f"SHEET {out}  views: {', '.join(names)}")


main()
