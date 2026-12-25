"""Contact sheet of a rocket in its real skin, under a dawn sky with floodlights or one hard Sun. A review picture, not a model.

    "$BLENDER_BIN" -b --factory-startup -P assets/blender/launch/_rocket_sheet.py -- heavy out.jpg "x,y,z,dist,azimuth,elevation[,sun][,open];..." [frost 0..1]
    azimuth: 0 = camera towards +z, 90 = +x. open = without its first stage and fairing."""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from materials import LIBRARY, TEXTURES, mat, srgb  # noqa: E402

kind, out, shots, *rest = sys.argv[sys.argv.index("--") + 1:]
frost = float(rest[0]) if rest else 1.0
W, H = 720, 720
root = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(root, f"web/public/models/launch/rocket-{kind}.glb"))


def skin(name):
    d = LIBRARY[name]
    m = bpy.data.materials.new("shown_" + name)
    m.use_nodes = True
    nt, L = m.node_tree, m.node_tree.links
    N = nt.nodes.new
    b = nt.nodes["Principled BSDF"]

    def tex(f):
        t = N("ShaderNodeTexImage")
        t.image = bpy.data.images.load(os.path.join(TEXTURES, d["set"], f + ".webp"))
        t.image.colorspace_settings.name = "Non-Color"
        t.image.alpha_mode = "CHANNEL_PACKED"
        return t

    def math_(op, a, c, clamp=False):
        x = N("ShaderNodeMath")
        x.operation, x.use_clamp = op, clamp
        for i, v in enumerate((a, c)):
            if isinstance(v, (int, float)):
                x.inputs[i].default_value = v
            else:
                L.new(v, x.inputs[i])
        return x.outputs[0]

    c, n, r = tex("color"), tex("normal"), tex("rough")
    sq = N("ShaderNodeVectorMath")
    sq.operation = "MULTIPLY"
    L.new(c.outputs[0], sq.inputs[0])
    L.new(c.outputs[0], sq.inputs[1])
    th = 1.12 + (0.20 - 1.12) * frost
    ice = math_("MULTIPLY", math_("DIVIDE", math_("SUBTRACT", c.outputs[1], th), 0.24, True), math_("ADD", 0.5, math_("MULTIPLY", 0.47, math_("DIVIDE", math_("SUBTRACT", c.outputs[1], th), 0.42, True))))
    mix = N("ShaderNodeMix")
    mix.data_type = "RGBA"
    L.new(ice, mix.inputs[0])
    L.new(sq.outputs[0], mix.inputs[6])
    mix.inputs[7].default_value = (0.77, 0.815, 0.845, 1)
    ao, mul = N("ShaderNodeVertexColor"), N("ShaderNodeVectorMath")
    mul.operation = "MULTIPLY"
    sep = N("ShaderNodeSeparateColor")
    L.new(ao.outputs[0], sep.inputs[0])
    L.new(mix.outputs[2], b.inputs["Base Color"])
    rr = math_("MULTIPLY", r.outputs[0], 2 * d["rough"])
    L.new(math_("ADD", rr, math_("MULTIPLY", ice, 0.4), True), b.inputs["Roughness"])
    nm = N("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = 0.32
    L.new(n.outputs[0], nm.inputs["Color"])
    L.new(nm.outputs[0], b.inputs["Normal"])
    b.inputs["Coat Weight"].default_value = d["clearcoat"]
    b.inputs["Coat Roughness"].default_value = d["clearcoatRough"]
    L.new(nm.outputs[0], b.inputs["Coat Normal"])
    return m


for m in list(bpy.data.materials):
    base = m.name.split(".")[0]
    if base.startswith("skin_"):
        m.user_remap(skin(base))
    elif base in LIBRARY:
        m.name = "_" + base
        m.user_remap(mat(base))
eng = bpy.data.objects["engine"]
ring, re, y = (1.22, 0.46, -1.0) if kind == "heavy" else (0.4, 0.125, -0.34)
for i in range(9):
    x, z = (0, 0) if i == 0 else (math.cos(i * math.pi / 4) * ring, math.sin(i * math.pi / 4) * ring)
    for o in [o for o in eng.children]:
        q = o.copy()
        q.parent = None
        sc.collection.objects.link(q)
        q.location = (x, -z, y)
for o in list(eng.children):
    bpy.data.objects.remove(o)

w = bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
h_, w_ = 256, 512
az, el = np.meshgrid((np.arange(w_) + 0.5) / w_ * 2 * np.pi - np.pi, (np.arange(h_) + 0.5) / h_ * np.pi - np.pi / 2)
t = np.clip(el / (np.pi / 2), 0, 1)[..., None]
sky = np.array([0.62, 0.60, 0.64]) * np.exp(-t * 7) + np.array([0.10, 0.18, 0.33]) * (1 - np.exp(-t * 7))
glow = np.exp(-((az / 0.9) ** 2) - np.abs(el) * 5)[..., None] * np.array([1.6, 1.0, 0.6])
img = np.ones((h_, w_, 4), np.float32)
img[..., :3] = np.where(el[..., None] > 0, sky + glow, np.array([0.13, 0.12, 0.10]))
im = bpy.data.images.new("sky", w_, h_, float_buffer=True)
im.pixels.foreach_set(img.ravel())
env = w.node_tree.nodes.new("ShaderNodeTexEnvironment")
env.image = im
bg = w.node_tree.nodes["Background"]
w.node_tree.links.new(env.outputs[0], bg.inputs[0])


def lamp(name, kind_, energy, loc, target, size):
    ld = bpy.data.lights.new(name, kind_)
    ld.energy = energy
    if kind_ == "SUN":
        ld.angle = 0.009
    else:
        ld.size = size
    o = bpy.data.objects.new(name, ld)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(o)
    return o


k = 1.0 if kind == "heavy" else 0.09
h = 70 if kind == "heavy" else 18
flood = [lamp("f1", "AREA", 90000 * k, (-60 * k ** 0.5, -34 * k ** 0.5, 6), (0, 0, h * 0.35), 3), lamp("f2", "AREA", 60000 * k, (20 * k ** 0.5, -60 * k ** 0.5, 6), (0, 0, h * 0.4), 3)]
sun = lamp("sun", "SUN", 4.0, (-60, -20, 40), (0, 0, 0), 0)
sc.render.engine = "CYCLES"
sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = 28, True, 4
try:
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "ONEAPI"
    p.get_devices()
    for d in p.devices:
        d.use = True
    if any(d.type == "ONEAPI" for d in p.devices):
        sc.cycles.device = "GPU"
except Exception as e:
    print("cpu", e)
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.view_settings.view_transform = "AgX"
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.lens, cam.data.clip_end, cam.data.clip_start = 50, 900, 0.01
sc.collection.objects.link(cam)
sc.camera = cam
pics = []
import tempfile  # noqa: E402

tmp = tempfile.mkdtemp()
hidden = [o for n in ("first", "half_l", "half_r") for o in bpy.data.objects[n].children_recursive]
for i, s in enumerate(shots.split(";")):
    f = s.split(",")
    x, y, z, dist, a, e = map(float, f[:6])
    a, e = math.radians(a), math.radians(e)
    at = Vector((x, -z, y))
    cam.location = at + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam.rotation_euler = (at - cam.location).to_track_quat("-Z", "Y").to_euler()
    hard = "sun" in f
    sun.hide_render = not hard
    for q in flood:
        q.hide_render = hard
    bg.inputs[1].default_value = 0.02 if hard else 0.8
    for o in hidden:
        o.hide_render = "open" in f
    sc.render.filepath = os.path.join(tmp, f"{i}.png")
    bpy.ops.render.render(write_still=True)
    q = bpy.data.images.load(sc.render.filepath)
    b = np.empty(W * H * 4, np.float32)
    q.pixels.foreach_get(b)
    pics.append(b.reshape(H, W, 4))
cols = min(4, len(pics))
while len(pics) % cols:
    pics.append(np.zeros_like(pics[0]))
sheet = np.concatenate([np.concatenate(pics[r:r + cols], 1) for r in range(0, len(pics), cols)][::-1], 0)
im = bpy.data.images.new("sheet", sheet.shape[1], sheet.shape[0])
im.pixels.foreach_set(sheet.ravel())
im.filepath_raw, im.file_format = os.path.abspath(out), "JPEG"
im.save()
print("SHEET", out)
