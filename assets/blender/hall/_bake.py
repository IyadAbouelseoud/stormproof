"""Bakes the hall's light maps in Cycles onto UV1: atlas room | bench | props, group night | lamp | work.

    "$BLENDER_BIN" -b --factory-startup -P assets/blender/hall/_bake.py -- --samples 24            # quick look
    "$BLENDER_BIN" -b --factory-startup -P assets/blender/hall/_bake.py -- --samples 384           # final
    options: --atlas room,bench --group lamp --threads 14

Diffuse light without colour, so the game multiplies its own albedo. Metals are baked as plain diffuse surfaces of the same
colour, since a metal has no diffuse light of its own. The satellite and the camera part are left out; the door is shut.
Writes web/public/models/hall/light/<atlas>_<group>.webp = sqrt(value / range) and `light` in manifests/hall.json."""
from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bpy  # noqa: E402
import numpy as np  # noqa: E402

import common  # noqa: E402
from _kit import to_objects  # noqa: E402
from _scene import ATLAS, MANIFEST, MOON, ROOT, WINDOW_RADIANCE, all_geos  # noqa: E402
from _view import lights_for  # noqa: E402
from materials import LIBRARY, srgb  # noqa: E402

GLOW = ("light_lamp", "light_panel", "glass_frosted", "glass_clear", "screen")   # not baked onto; most cast no shadow
OUT = os.path.join(ROOT, "web", "public", "models", "hall", "light")


def bake_mat(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    d = LIBRARY[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out, dif = nt.nodes.new("ShaderNodeOutputMaterial"), nt.nodes.new("ShaderNodeBsdfDiffuse")
    c = np.array(srgb(d["color"]))
    if d.get("metal", 0) > 0.5:
        c = c * 0.8
    dif.inputs[0].default_value = (*np.maximum(c, 0.01), 1)
    last = dif
    if name in ("vinyl_clear", "glass_clear"):
        tr, mx = nt.nodes.new("ShaderNodeBsdfTransparent"), nt.nodes.new("ShaderNodeMixShader")
        mx.inputs[0].default_value = d["opacity"]
        nt.links.new(tr.outputs[0], mx.inputs[1])
        nt.links.new(dif.outputs[0], mx.inputs[2])
        last = mx
    if "emissive" in d:
        em, ad = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeAddShader")
        em.name = "glow"
        em.inputs[0].default_value = (*(MOON if name == "glass_frosted" else srgb(d["emissive"])), 1)
        em.inputs[1].default_value = 0
        nt.links.new(last.outputs[0], ad.inputs[0])
        nt.links.new(em.outputs[0], ad.inputs[1])
        last = ad
    nt.links.new(last.outputs[0], out.inputs[0])
    t = nt.nodes.new("ShaderNodeTexImage")
    t.name = "target"
    nt.nodes.active = t
    return m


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


def save(a, path, quality):
    h, w = a.shape[:2]
    im = bpy.data.images.new("out", w, h, alpha=False)
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(np.dstack([a, np.ones((h, w), np.float32)]).astype(np.float32).ravel())
    im.filepath_raw, im.file_format = path, "WEBP"
    im.save(filepath=path, quality=quality)
    bpy.data.images.remove(im)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--samples", type=int, default=24)
    p.add_argument("--atlas", default="room,bench,props")
    p.add_argument("--group", default="night,lamp,work")
    p.add_argument("--threads", type=int, default=14)
    p.add_argument("--quality", type=int, default=92)
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    common.reset_scene()
    sc = bpy.context.scene
    geos, _ = all_geos()
    targets, names = {}, {}
    for atlas in ATLAS:
        objs, spare = [], []
        for g in geos:
            if g.atlas != atlas:
                continue
            for o in to_objects(g, bake_mat):
                names.setdefault(atlas, []).append(o.name)
                bpy.context.view_layer.update()
                mw = o.matrix_world.copy()
                o.parent = None
                o.matrix_world = mw
                if o.name.split("__")[-1] in GLOW:
                    o.visible_shadow = o.name.endswith("screen")
                else:
                    (spare if "_6u__" in o.name or "__line_" in o.name else objs).append(o)
        for k, part in enumerate((objs, spare)):          # spare: lit but casting nothing. The 6U jaws stand where the 3U ones do; paint must not darken the floor under it
            if not part:
                continue
            with bpy.context.temp_override(active_object=part[0], object=part[0], selected_objects=part, selected_editable_objects=part):
                bpy.ops.object.join()
            o = part[0]
            targets.setdefault(atlas, []).append(o)
            o.name = f"bake_{atlas}_{k}"
            o.data.uv_layers["Lightmap"].active = True
            o.data.uv_layers["Lightmap"].active_render = True
            if k:
                o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.max_bounces, sc.cycles.diffuse_bounces = a.samples, 8, 6
    sc.cycles.transparent_max_bounces, sc.cycles.sample_clamp_indirect = 24, 3.0
    sc.cycles.use_adaptive_sampling = False
    sc.render.threads_mode, sc.render.threads = "FIXED", a.threads
    sc.render.bake.margin = 0
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[1].default_value = 0
    sc.world = w
    raw = os.path.join(ROOT, "qa/play/shots/hall/bake")
    os.makedirs(raw, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    done = {}
    for group in a.group.split(","):
        lamps = lights_for((group,))
        for m in bpy.data.materials:
            g = m.node_tree and m.node_tree.nodes.get("glow")
            if g:
                g.inputs[1].default_value = {"glass_frosted": WINDOW_RADIANCE, "led_green": 1.2, "led_amber": 1.2, "led_blue": 1.2}.get(m.name, 0) if group == "night" else 0
        for atlas in a.atlas.split(","):
            t0, size = time.time(), ATLAS[atlas]
            im = bpy.data.images.new("bake", size, size, alpha=True, float_buffer=True)
            im.colorspace_settings.name = "Non-Color"
            im.generated_color = (0, 0, 0, 0)
            for k, o in enumerate(targets[atlas]):
                for sl in o.material_slots:
                    sl.material.node_tree.nodes["target"].image = im
                for x in bpy.context.selected_objects:
                    x.select_set(False)
                o.select_set(True)
                bpy.context.view_layer.objects.active = o
                bpy.ops.object.bake(type="DIFFUSE", pass_filter={"INDIRECT"} if group == "lamp" else {"DIRECT", "INDIRECT"}, margin=0, use_clear=k == 0, uv_layer="Lightmap")
            px = np.array(im.pixels[:], np.float32).reshape(size, size, 4)
            bpy.data.images.remove(im)
            mask = px[..., 3] > 0.5
            v = np.nan_to_num(px[..., :3])
            v = dilate(v, mask, 4)
            v = denoise(v, guide_for([g for g in geos if g.atlas == atlas], size))
            v = dilate(v, mask, 12)
            np.save(os.path.join(raw, f"{atlas}_{group}.npy"), v.astype(np.float16))
            lit = v[mask].max(1)
            rng = min(float(np.percentile(lit, 99.95)) * 1.05, float(np.percentile(lit, 99)) * 2)   # the lamp shade's inside may clip
            f = os.path.join(raw, f"{atlas}_{group}.webp")
            save(np.sqrt(np.clip(v / rng, 0, 1)), f, a.quality)
            done.setdefault(atlas, {})[group] = round(rng, 5)
            print(f"BAKE {atlas}_{group}: {time.time() - t0:.0f} s, covered {mask.mean():.2f}, median {np.median(lit):.4f}, p99 {np.percentile(lit, 99):.3f}, max {lit.max():.2f}, range {rng:.4f}, {os.path.getsize(f) / 1e3:.0f} kB", flush=True)
        for x in lamps:
            bpy.data.objects.remove(x)
    for atlas, r in done.items():                  # in place only when all are ready, so nobody loads half a set
        for g in r:
            shutil.copyfile(os.path.join(raw, f"{atlas}_{g}.webp"), os.path.join(OUT, f"{atlas}_{g}.webp"))
    man = json.load(open(MANIFEST, encoding="utf8"))
    for atlas, r in done.items():
        e = man["light"].setdefault(atlas, {})
        e["size"], e["meshes"] = ATLAS[atlas], names[atlas]
        e.setdefault("range", {}).update(r)
        e["files"] = {g: f"models/hall/light/{atlas}_{g}.webp" for g in e["range"]}
    with open(MANIFEST, "w", encoding="utf8", newline="\n") as f:
        json.dump(man, f, indent=1, ensure_ascii=False)
        f.write("\n")


main()
