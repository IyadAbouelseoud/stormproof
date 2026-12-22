"""Contact sheet: one picture with six views of a model, one shared light rig. Every lane checks models with it.

    "$BLENDER_BIN" -b --factory-startup -P assets/blender/sheet.py -- web/public/models/hall/bench.glb
    options: --out qa/play/shots/sheets/bench.png  --views front,side,three,top,close,under  --close x,y,z,dist
             --shots "x,y,z,dist,azimuth,elevation;..."  extra views: look-at point, distance, degrees (0 = from +z, 90 = from +x)
             --satellite 0..1  puts every glb after the first on its mount from manifests/sat.json, wings open by this much
             --turn  stands the model on its head (the satellite on the bench: camera end up); shots are then in bench axes
             --hide node,node  --size 640  --samples 24  --lit (use the file's own emissive materials only, for rooms)  --only node_name

A review render: material names are looked up in the shared library, so the sheet shows the shared materials.
Coordinates are the game's (metres, y up). Prints size, triangles, node count and materials that are not in the library.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Quaternion, Vector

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
    p.add_argument("--shots", default="")
    p.add_argument("--hide", default="")
    p.add_argument("--satellite", type=float)
    p.add_argument("--turn", action="store_true")
    return p.parse_args(sys.argv[sys.argv.index("--") + 1 :])


def light(name, energy, size, color, loc, target):
    ld = bpy.data.lights.new(name, "AREA")
    ld.shape, ld.size, ld.size_y, ld.energy, ld.color = "RECTANGLE", size[0], size[1], energy, color
    o = bpy.data.objects.new(name, ld)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)


def studio(world) -> None:
    """Soft boxes for metal to reflect. The camera sees the dark room, reflections and fill see the boxes."""
    h, w = 256, 512
    az, el = np.meshgrid((np.arange(w) + 0.5) / w * 2 * np.pi - np.pi, (np.arange(h) + 0.5) / h * np.pi - np.pi / 2)
    img = np.ones((h, w, 4), np.float32)
    img[..., :3] = np.where(el[..., None] > 0, np.array([0.10, 0.11, 0.13]) + 0.10 * np.sin(np.clip(el, 0, 2))[..., None], np.array([0.12, 0.115, 0.11]))

    def box(az0, el0, saz, sel, col, soft=0.10):
        """az0: degrees from +x towards +y (Blender axes); the front of a model faces -y, so -90 is behind the camera."""
        d = np.abs((-az - math.radians(az0) + np.pi) % (2 * np.pi) - np.pi)
        m = np.clip((math.radians(saz) / 2 - d) / soft, 0, 1) * np.clip((math.radians(sel) / 2 - np.abs(el - math.radians(el0))) / soft, 0, 1)
        img[..., :3] += m[..., None] * np.array(col)

    box(-125, 48, 62, 34, (5.2, 4.7, 4.1))   # key, front left, warm
    box(-20, 12, 34, 62, (1.7, 1.9, 2.3))    # fill, right, cool
    box(70, 30, 26, 70, (3.6, 3.3, 3.0))     # rim, behind
    box(155, 20, 16, 80, (2.2, 2.2, 2.3))    # strip, back left
    box(-90, 84, 360, 26, (1.6, 1.6, 1.6))   # ceiling
    box(-80, -38, 70, 16, (0.7, 0.68, 0.65))  # pale floor in front
    im = bpy.data.images.new("studio", w, h, float_buffer=True)
    im.pixels.foreach_set(img.ravel())
    im.pack()
    nt = world.node_tree
    env, path, mix = nt.nodes.new("ShaderNodeTexEnvironment"), nt.nodes.new("ShaderNodeLightPath"), nt.nodes.new("ShaderNodeMixShader")
    b1, b2, out = nt.nodes["Background"], nt.nodes.new("ShaderNodeBackground"), nt.nodes["World Output"]
    env.image = im
    nt.links.new(env.outputs[0], b2.inputs[0])
    b2.inputs[1].default_value = 1.3
    nt.links.new(path.outputs["Is Camera Ray"], mix.inputs[0])
    nt.links.new(b2.outputs[0], mix.inputs[1])
    nt.links.new(b1.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])


def assemble(roots, files, deploy: float) -> None:
    """Parts on their mounts, hinges turned, as manifests/sat.json says."""
    doc = json.load(open(os.path.join(ROOT, "web/public/models/manifests/sat.json"), encoding="utf8"))
    C = Quaternion((1, 0, 0), math.pi / 2)  # game axes to Blender axes

    def turn(x, y, z, w):
        return C @ Quaternion((w, x, y, z)) @ C.inverted()

    where = {m["part"]: m for m in doc["mounts"] if m["slot"] != "panels"}
    for f, root in zip(files, roots):
        m = where.get(os.path.splitext(os.path.basename(f))[0])
        if m:
            x, y, z = m["position"]
            root.rotation_mode = "QUATERNION"
            root.location, root.rotation_quaternion = (x, -z, y), turn(*m["quaternion"])
    for h in doc["hinges"]:
        o = bpy.data.objects.get(h["node"])
        if o:
            t = min(1, max(0, (deploy - h["from"]) / (h["to"] - h["from"])))
            ang, (x, y, z) = math.radians(h["stowed"] + (h["deployed"] - h["stowed"]) * t), h["axis"]
            k = math.sin(ang / 2)
            o.rotation_mode = "QUATERNION"
            o.rotation_quaternion = turn(x * k, y * k, z * k, math.cos(ang / 2))


def with_ao(m) -> None:
    """Baked occlusion from the vertex colours, multiplied in."""
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    at, mul = nt.nodes.new("ShaderNodeVertexColor"), nt.nodes.new("ShaderNodeMix")
    mul.data_type, mul.blend_type = "RGBA", "MULTIPLY"
    mul.inputs[0].default_value = 1
    src = b.inputs["Base Color"].links
    if src:
        nt.links.new(src[0].from_socket, mul.inputs[6])
    else:
        mul.inputs[6].default_value = b.inputs["Base Color"].default_value
    nt.links.new(at.outputs[0], mul.inputs[7])
    nt.links.new(mul.outputs[2], b.inputs["Base Color"])


def main() -> None:
    a = args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    roots = []
    for g in a.glb:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.abspath(g))
        roots.append(next(o for o in bpy.data.objects if o not in before and o.parent is None))
    if a.satellite is not None:
        assemble(roots, a.glb, a.satellite)
    if a.turn:
        top = bpy.data.objects.new("turn", None)
        sc.collection.objects.link(top)
        for r in roots:
            r.parent = top
        top.rotation_euler = (0, math.pi, 0)
    for n in filter(None, a.hide.split(",")):
        for o in [bpy.data.objects[n], *bpy.data.objects[n].children_recursive]:
            bpy.data.objects.remove(o)
    if a.only:
        root = bpy.data.objects[a.only]
        keep = {root, *root.children_recursive}
        for o in list(bpy.data.objects):
            if o not in keep:
                bpy.data.objects.remove(o)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    imported = {m for o in meshes for m in o.data.materials if m}
    unknown = []
    has_ao = all(o.data.color_attributes for o in meshes)
    for m in imported:
        base = m.name.split(".")[0]
        if base in LIBRARY:
            m.name = f"_{m.name}"
            new = base not in bpy.data.materials
            m.user_remap(mat(base))
            if new and has_ao:
                with_ao(mat(base))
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
        studio(w)
        k = s * s * 0.45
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
    names = [v for v in a.views.split(",") if v] + [v for v in a.shots.split(";") if v]
    tiles = []
    for n in names:
        if "," in n:
            sx, sy, sz, sd, az, el = map(float, n.split(","))
            az, el = math.radians(az), math.radians(el)
            d = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
        else:
            d = Vector(VIEWS[n]).normalized()
        rot = d.to_track_quat("Z", "Y")
        look, tan = c, math.tan(cam.data.angle / 2)
        if "," in n:
            look, dist = Vector((sx, -sz, sy)), sd
        elif n == "close" and a.close:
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
