"""Phase 2A review renders: every tier of one family side by side (EEVEE, orthographic, deployed pose).

Run inside the owner's live Blender through the Blender MCP (how the committed PNGs were made):
    import os; os.environ["STORMPROOF_MODELS_OUT"] = "<scratch>"; os.environ["SP_FAMILY"] = "camera"
    exec(open(r"<repo>/qa/rebuild/phase2a/render_family.py").read())
or headless:
    SP_FAMILY=camera STORMPROOF_MODELS_OUT=<scratch> "$BLENDER_BIN" --background --factory-startup --python qa/rebuild/phase2a/render_family.py

The family script builds the scene (its GLB goes to the scratch folder: production GLBs come only from
assets/blender/build.mjs). Writes qa/rebuild/phase2a/blender-<family>.png.
"""

import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.environ["SP_QA_DIR"]
BLENDER_DIR = os.path.normpath(os.path.join(HERE, "..", "..", "..", "assets", "blender"))
if BLENDER_DIR not in sys.path:
    sys.path.insert(0, BLENDER_DIR)
if not os.environ.get("STORMPROOF_MODELS_OUT"):
    raise SystemExit("set STORMPROOF_MODELS_OUT to a scratch folder")

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

import common as c  # noqa: E402

FAMILY = os.environ.get("SP_FAMILY", "camera")
for mod in ("common", "family", "frames", FAMILY):
    if mod in sys.modules:
        importlib.reload(sys.modules[mod])
module = importlib.import_module(FAMILY)

_reset = c.reset_scene


def _mcp_safe_reset(fps: int = 24):
    """The Blender MCP sandbox blocks read_factory_settings; read_homefile with factory startup is
    the same empty factory scene. Render-only: build.mjs still uses common.reset_scene unchanged."""
    bpy.ops.wm.read_homefile(use_empty=True, use_factory_startup=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "METERS"
    scene.render.fps = fps
    scene.frame_start = 1
    scene.frame_current = 1
    return scene


c.reset_scene = _mcp_safe_reset
c.export_glb = lambda rel, **kw: rel  # review render only: no GLB (production GLBs come from build.mjs)

if FAMILY == "frames":
    # each frame build resets the scene: save each to a scratch .blend, then link all three into one scene
    roots = []
    fr = module
    for ff in ("1u", "3u", "6u"):
        fr.build_frame(ff)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.environ["STORMPROOF_MODELS_OUT"], f"frame-{ff}.blend"), check_existing=False)
    _mcp_safe_reset()
    for ff in ("1u", "3u", "6u"):
        path = os.path.join(os.environ["STORMPROOF_MODELS_OUT"], f"frame-{ff}.blend")
        with bpy.data.libraries.load(path) as (src, dst):
            dst.objects = list(src.objects)
        for ob in dst.objects:
            if ob.type == "EMPTY" and ob.name.startswith("socket_"):
                continue
            bpy.context.scene.collection.objects.link(ob)
        roots.append(bpy.data.objects[f"frame_{ff}"])
    deploy_end = 1
else:
    module.build()
    roots = [o for o in bpy.context.scene.objects if o.parent is None and o.type == "EMPTY"]
    roots.sort(key=lambda o: o.name)
    deploy_end = bpy.context.scene.frame_end

scene = bpy.context.scene
scene.frame_set(deploy_end)

# lay the variants out left to right, ordered by catalogue tier
ORDER = ["budget", "standard", "sharp", "radar", "small", "medium", "large", "slow", "fast", "basic", "precise", "1u", "3u", "6u"]


import json  # noqa: E402

CATALOGUE = [p["id"] for p in json.load(open(os.path.join(HERE, "..", "..", "..", "content", "parts.json"), encoding="utf-8"))["parts"]]


def tier_key(o):
    if o.name in CATALOGUE:
        return CATALOGUE.index(o.name)
    tail = o.name.split("_")[-1]
    return ORDER.index(tail) if tail in ORDER else 99


roots.sort(key=tier_key)
deps = bpy.context.evaluated_depsgraph_get()
x = 0.0
lo = Vector((math.inf,) * 3)
hi = Vector((-math.inf,) * 3)
for r in roots:
    meshes = [o for o in c.descendants(r) if o.type == "MESH"]
    bx = [((o.evaluated_get(deps).matrix_world @ Vector(cn)).x) for o in meshes for cn in o.evaluated_get(deps).bound_box]
    w = max(bx) - min(bx)
    r.location.x = x - min(bx) + r.location.x
    x += w + 0.04
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()
for r in roots:
    for o in c.descendants(r):
        if o.type != "MESH":
            continue
        ev = o.evaluated_get(deps)
        for cn in ev.bound_box:
            p = ev.matrix_world @ Vector(cn)
            lo = Vector(map(min, lo, p))
            hi = Vector(map(max, hi, p))
center = (lo + hi) / 2
extent = max((hi - lo).x, (hi - lo).z * 2.0, 0.2)

cam_data = bpy.data.cameras.new("review_cam")
cam_data.type = "ORTHO"
cam_data.ortho_scale = extent * 1.18
cam = bpy.data.objects.new("review_cam", cam_data)
scene.collection.objects.link(cam)
direction = Vector((0.35, -1.0, 0.55)).normalized()
cam.location = center + direction * 2.0
cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam

for name, energy, rot in (("key", 3.2, (50, 10, 30)), ("fill", 0.9, (65, 0, -140)), ("rim", 1.6, (-35, 0, 200))):
    ld = bpy.data.lights.new(name, "SUN")
    ld.energy = energy
    lo_ = bpy.data.objects.new(name, ld)
    lo_.rotation_euler = tuple(math.radians(a) for a in rot)
    scene.collection.objects.link(lo_)

world = bpy.data.worlds.new("review_world")
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.051, 0.063, 0.086, 1.0)  # night ground #0D1016 family
bg.inputs["Strength"].default_value = 1.6  # brighter so metals read
scene.world = world

scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1600
scene.render.resolution_y = 900
scene.render.film_transparent = False
scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"
scene.render.filepath = os.path.join(HERE, f"blender-{FAMILY}.png")
scene.render.image_settings.file_format = "PNG"
bpy.ops.render.render(write_still=True)
print("wrote", scene.render.filepath)
