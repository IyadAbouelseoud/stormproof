"""Phase 2A hero review render (A18): a fully assembled satellite on the bench rig.

Builds the frame and every family through the repo scripts (GLB export disabled: production GLBs
come only from assets/blender/build.mjs), saves each to a scratch .blend, then appends the chosen
variants onto the frame's socket empties and renders with qa/rebuild/phase2a/bench_rig.py.

Run inside the owner's Blender through the Blender MCP:
    import os
    os.environ.update(STORMPROOF_MODELS_OUT="<scratch>", SP_QA_DIR=r"<repo>/qa/rebuild/phase2a",
                      SP_FRAME="6u", SP_SHELL="1", SP_OUT="hero-6u.png")
    exec(open(r"<repo>/qa/rebuild/phase2a/render_hero.py").read())
"""

import importlib
import math
import os
import sys

HERE = os.environ["SP_QA_DIR"]
BLENDER_DIR = os.path.normpath(os.path.join(HERE, "..", "..", "..", "assets", "blender"))
for p in (BLENDER_DIR, HERE):
    if p not in sys.path:
        sys.path.insert(0, p)
SCRATCH = os.environ["STORMPROOF_MODELS_OUT"]

import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

for mod in ("common", "family", "frames", "bench_rig", "camera", "panels", "battery", "radio", "computer", "pointing", "fuel"):
    if mod in sys.modules:
        importlib.reload(sys.modules[mod])
import common as c  # noqa: E402
import bench_rig  # noqa: E402


def _reset(fps: int = 24):
    bpy.ops.wm.read_homefile(use_empty=True, use_factory_startup=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.render.fps = fps
    scene.frame_start = 1
    scene.frame_current = 1
    return scene


c.reset_scene = _reset
c.export_glb = lambda rel, **kw: rel

FRAME = os.environ.get("SP_FRAME", "6u")
SHELL = os.environ.get("SP_SHELL", "1") == "1"
DEPLOYED = os.environ.get("SP_DEPLOYED", "1") == "1"
CHOICE = dict(
    kv.split("=")
    for kv in os.environ.get(
        "SP_PARTS",
        "camera=camera-sharp,panels=panels-large,battery=battery-large,radio=radio-fast,computer=computer-standard,pointing=pointing-precise,fuel=fuel-large",
    ).split(",")
)

frames = importlib.import_module("frames")
def _pack():
    """Pack images from their in-memory buffers (resized/graded in the scripts) before saving."""
    for img in bpy.data.images:
        if img.source == "FILE" and not img.packed_file:
            img.pack()


frames.build_frame(FRAME)
_pack()
frame_blend = os.path.join(SCRATCH, f"hero-frame-{FRAME}.blend")
bpy.ops.wm.save_as_mainfile(filepath=frame_blend, check_existing=False)
fam_blends = {}
for fam in sorted(set(CHOICE)):
    importlib.import_module(fam).build()
    _pack()
    fam_blends[fam] = os.path.join(SCRATCH, f"hero-{fam}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=fam_blends[fam], check_existing=False)

_reset()
scene = bpy.context.scene
with bpy.data.libraries.load(frame_blend) as (src, dst):
    dst.objects = list(src.objects)
for ob in dst.objects:
    scene.collection.objects.link(ob)
root = bpy.data.objects[f"frame_{FRAME}"]
if not SHELL and "shell" in bpy.data.objects:
    bpy.data.objects["shell"].hide_render = True
sockets = {o.name: o for o in dst.objects if o.name.startswith("socket_")}

end_frame = 1
for sock_name, sock in sorted(sockets.items()):
    slot = sock["slot"]
    part = CHOICE.get(slot)
    if not part:
        continue
    with bpy.data.libraries.load(fam_blends[slot]) as (src, dst2):
        dst2.objects = [n for n in src.objects if n == part or n.startswith(part + "_")]
    vroot = None
    for ob in dst2.objects:
        scene.collection.objects.link(ob)
        if ob.parent is None:
            vroot = ob
    vroot.parent = sock
    vroot.matrix_parent_inverse = Matrix.Identity(4)
    vroot.location = (0, 0, 0)
    vroot.rotation_euler = (0, 0, 0)
    for ob in dst2.objects:
        ad = ob.animation_data
        if ad and ad.nla_tracks:
            for tr in ad.nla_tracks:
                for st in tr.strips:
                    end_frame = max(end_frame, int(st.frame_end))

scene.frame_set(end_frame if DEPLOYED else 1)
bpy.context.view_layer.update()
lo, hi = bench_rig.scene_bounds([o for o in scene.objects if o.type == "MESH"])
center = (lo + hi) / 2
extent = max((hi - lo).x, (hi - lo).y, (hi - lo).z)
bench_rig.setup(center, extent, direction=tuple(float(v) for v in os.environ.get("SP_DIR", "0.62,-1.0,0.38").split(",")),
                out_path=os.path.join(HERE, os.environ.get("SP_OUT", f"hero-{FRAME}.png")), floor_z=lo.z)
bpy.ops.render.render(write_still=True)
result = {"wrote": scene.render.filepath, "frame": end_frame, "extent": extent}
