"""Bakes the control room's lights in Cycles onto UV1, each light by itself, and leaves them as numbers in qa/play/shots/control/bake.
_mix.py then weighs them, adds the wear and writes the three maps the game loads: tuning the light needs no second bake.

    sh qa/play/turn.sh blender "$BLENDER_BIN" -b --factory-startup -P assets/blender/control-room/_bake.py -- --samples 24     # quick look
    ... -- --samples 160                                                                                                       # final
    uv run --no-project --with numpy,pillow assets/blender/control-room/_mix.py
Direct and indirect light together, without the surface's own colour: nothing here is lit live."""
from __future__ import annotations

import argparse
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bpy  # noqa: E402
import numpy as np  # noqa: E402

import _scene  # noqa: E402
import common  # noqa: E402
from _kit import to_objects  # noqa: E402
from _light import HIDE, glow, lights_for  # noqa: E402
from _scene import ROOT  # noqa: E402
from materials import LIBRARY, srgb  # noqa: E402

RAW = os.path.join(ROOT, "qa/play/shots/control/bake")


def dilate(img, mask, n):
    img, mask = img.copy(), mask.copy()
    for _ in range(n):
        acc, cnt = np.zeros_like(img), np.zeros(mask.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            m = np.roll(mask, (dy, dx), (0, 1))
            acc += np.roll(img, (dy, dx), (0, 1)) * m[..., None]
            cnt += m
        new = ~mask & (cnt > 0)
        img[new] = acc[new] / cnt[new][:, None]
        mask |= new
    return img


def denoise(img, guide):
    """Open Image Denoise through the compositor. The guide gives every chart its own colour, so light stays in its chart."""
    h, w = img.shape[:2]
    sc = bpy.data.scenes.new("denoise")
    ng = bpy.data.node_groups.new("denoise", "CompositorNodeTree")
    ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    sc.compositing_node_group = ng
    ims = []
    for name, a in (("dn_in", img), ("dn_guide", guide)):
        im = bpy.data.images.new(name, w, h, alpha=False, float_buffer=True)
        im.colorspace_settings.name = "Non-Color"
        im.pixels.foreach_set(np.dstack([a, np.ones((h, w), np.float32)]).astype(np.float32).ravel())
        im.pack()
        n = ng.nodes.new("CompositorNodeImage")
        n.image = im
        ims.append((im, n))
    d, o = ng.nodes.new("CompositorNodeDenoise"), ng.nodes.new("NodeGroupOutput")
    ng.links.new(ims[0][1].outputs[0], d.inputs["Image"])
    ng.links.new(ims[1][1].outputs[0], d.inputs["Albedo"])
    ng.links.new(d.outputs[0], o.inputs[0])
    r = sc.render
    r.engine, r.resolution_x, r.resolution_y, r.resolution_percentage = "BLENDER_WORKBENCH", w, h, 100
    r.image_settings.file_format, r.image_settings.color_depth = "OPEN_EXR", "32"
    r.filepath = os.path.join(bpy.app.tempdir, "dn.exr")
    sc.view_settings.view_transform = "Raw"
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    bpy.ops.render.render(write_still=True, scene=sc.name)
    res = bpy.data.images.load(r.filepath)
    res.colorspace_settings.name = "Non-Color"
    out = np.array(res.pixels[:], np.float32).reshape(h, w, -1)[..., :3]
    bpy.data.images.remove(res)
    bpy.data.scenes.remove(sc)
    for im, _n in ims:
        bpy.data.images.remove(im)
    return np.maximum(out, 0)


def guide_for(geos, size):
    g = np.full((size, size, 3), 0.5, np.float32)
    rng = np.random.default_rng(1)
    for geo in geos:
        p = geo.place
        for x, y, w, h in zip(p["x"], p["y"], p["w"], p["h"]):
            x, y, w, h = int(x), int(y), int(w) + 2 * p["pad"], int(h) + 2 * p["pad"]
            g[y:y + h, x:x + w] = 0.15 + 0.8 * rng.random(3)
    return g


def despeckle(v):
    """A lone texel far brighter than those round it is a stray path, not light: the denoiser would smear it into a fleck."""
    lum = v.max(2)
    ring = np.stack([np.roll(lum, (a, b), (0, 1)) for a, b in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1))])
    top = np.maximum(np.sort(ring, 0)[5] * 1.35, 1e-4)
    return v * np.minimum(1, top / np.maximum(lum, 1e-9))[..., None]


def bake_mat(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    d = LIBRARY.get(name, {"color": "#050505"})
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out, dif = nt.nodes.new("ShaderNodeOutputMaterial"), nt.nodes.new("ShaderNodeBsdfDiffuse")
    c = np.array(srgb(d["color"])) * (0.8 if d.get("metal", 0) > 0.5 else 1)
    dif.inputs[0].default_value = (*np.maximum(c, 0.01), 1)
    last = dif
    if name in HIDE:
        em, ad = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeAddShader")
        em.name = "glow"
        em.inputs[1].default_value = 0
        nt.links.new(dif.outputs[0], ad.inputs[0])
        nt.links.new(em.outputs[0], ad.inputs[1])
        last = ad
    nt.links.new(last.outputs[0], out.inputs[0])
    t = nt.nodes.new("ShaderNodeTexImage")
    t.name = "target"
    nt.nodes.active = t
    return m


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--samples", type=int, default=24)
    p.add_argument("--light", default="sky,hall,desk,picture,earth,sun")
    p.add_argument("--threads", type=int, default=14)
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    common.reset_scene()
    sc = bpy.context.scene
    geo, _ = _scene.build()
    size = _scene.SIZE
    parts, names = ([], []), []
    for o in to_objects(geo, bake_mat):
        names.append(o.name)
        o.parent = None                                       # every node here sits at the origin
        if o.name.split("__")[-1] in HIDE:
            o.visible_shadow = False
        else:
            parts[o.name.startswith("dress_")].append(o)
    targets = []
    for k, part in enumerate(parts):                          # the missions' things: lit, but casting nothing, as only one set shows
        with bpy.context.temp_override(active_object=part[0], object=part[0], selected_objects=part, selected_editable_objects=part):
            bpy.ops.object.join()
        o = part[0]
        o.data.uv_layers["Lightmap"].active = o.data.uv_layers["Lightmap"].active_render = True
        if k:
            o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
        targets.append(o)
    sc.render.engine = "CYCLES"
    sc.cycles.max_bounces, sc.cycles.diffuse_bounces = 8, 6
    sc.cycles.transparent_max_bounces, sc.cycles.sample_clamp_indirect = 8, 1.0
    sc.cycles.use_adaptive_sampling = False
    sc.render.threads_mode, sc.render.threads = "FIXED", a.threads
    sc.render.bake.margin = 0
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[1].default_value = 0
    sc.world = w
    os.makedirs(RAW, exist_ok=True)

    def bake(kind, samples, **kw):
        sc.cycles.samples = samples
        im = bpy.data.images.new("bake", size, size, alpha=True, float_buffer=True)
        im.colorspace_settings.name = "Non-Color"
        im.generated_color = (0, 0, 0, 0)
        for k, o in enumerate(targets):
            for sl in o.material_slots:
                sl.material.node_tree.nodes["target"].image = im
            for x in bpy.context.selected_objects:
                x.select_set(False)
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.bake(type=kind, margin=0, use_clear=k == 0, uv_layer="Lightmap", **kw)
        px = np.array(im.pixels[:], np.float32).reshape(size, size, 4)
        bpy.data.images.remove(im)
        return np.nan_to_num(px[..., :3]), px[..., 3] > 0.5

    pos, mask = bake("POSITION", 1)
    np.save(os.path.join(RAW, "pos.npy"), pos.astype(np.float32))
    np.save(os.path.join(RAW, "mask.npy"), mask)
    guide = guide_for([geo], size)
    for one in a.light.split(","):
        t0 = time.time()
        lamps = lights_for((one,))
        for name, (col, e) in glow((one,)).items():
            n = bpy.data.materials[name].node_tree.nodes["glow"]
            n.inputs[0].default_value, n.inputs[1].default_value = (*col, 1), e
        v, mask = bake("DIFFUSE", a.samples, pass_filter={"DIRECT", "INDIRECT"})
        for x in lamps:
            bpy.data.objects.remove(x)
        v = denoise(despeckle(despeckle(dilate(v, mask, 4))), guide)
        np.save(os.path.join(RAW, f"{one}.npy"), v.astype(np.float16))
        lit = v[mask].max(1)
        print(f"BAKE {one}: {time.time() - t0:.0f} s, covered {mask.mean():.2f}, median {np.median(lit):.4f}, p99 {np.percentile(lit, 99):.3f}, max {lit.max():.2f}", flush=True)


main()
