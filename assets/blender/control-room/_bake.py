"""Bakes the control room's light maps in Cycles onto UV1: night | lamp | work, the way the hall's are (assets/blender/hall/_bake.py).

    sh qa/play/turn.sh blender "$BLENDER_BIN" -b --factory-startup -P assets/blender/control-room/_bake.py -- --samples 24     # quick look
    ... -- --samples 320                                                                                                        # final
Direct and indirect light together: nothing here is lit live. Wear that no tiling texture can carry (feet, chairs, hands, dust)
is multiplied in by position. Writes web/public/models/control/light/<group>.webp = sqrt(value / range) and `light` in control.json."""
from __future__ import annotations

import argparse
import json
import os
import shutil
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
from _scene import MANIFEST, ROOT  # noqa: E402
from materials import LIBRARY, srgb  # noqa: E402

OUT = os.path.join(ROOT, "web", "public", "models", "control", "light")
RAW = os.path.join(ROOT, "qa/play/shots/control/bake")
SIZE = {"night": 1024, "lamp": 2048, "work": 1024}
room = _scene._room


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


def noise(x, y, f, seed):
    """Smooth value noise, 0..1."""
    r = np.random.default_rng(seed).random((64, 64))
    x, y = x * f + 100.3, y * f + 100.7
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    a, b = x - i, y - j
    a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
    g = lambda p, q: r[p % 64, q % 64]  # noqa: E731
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b


def wear(p):
    """How much light a surface keeps, from where it is in the room."""
    x, y, z = p[..., 0], p[..., 2], -p[..., 1]                # Blender to game axes
    k = np.ones(x.shape, np.float32)
    y0 = room.Y0
    fbm = lambda a, b, f, s: 0.5 * noise(a, b, f, s) + 0.3 * noise(a, b, f * 2.7, s + 1) + 0.2 * noise(a, b, f * 7.1, s + 2)  # noqa: E731
    near = lambda d, w: np.exp(-(d / w) ** 2)  # noqa: E731
    # floor: the way everybody walks, the ring round the table, castor wear at the desks, one old coffee stain
    fl = y < y0 + 0.004
    tx, _, tz = room.TABLE
    ring = near(np.hypot(x - tx, z - tz) - 1.45, 0.34)

    def seg(a, b, w):
        ax, az, bx, bz = *a, *b
        t = np.clip(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1)
        return near(np.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)), w)

    path = np.maximum.reduce([ring, seg((10.08, -15), (8.9, -13.2), 0.38), seg((8.9, -13.2), (7.7, -12.4), 0.36), seg((5.0, -11.4), (3.5, -9.9), 0.33), seg((5.4, -12.5), (3.4, -13.6), 0.33), seg((8.0, -11.3), (9.6, -11.5), 0.33)])
    castor = np.maximum.reduce([near(np.hypot(x - 3.25, z + 9.5), 0.42), near(np.hypot(x - 3.24, z + 13.72), 0.42), near(np.hypot(x - 9.72, z + 11.62), 0.42)])
    n = fbm(x, z, 1.3, 3)
    f = (1.05 - 0.24 * path * (0.55 + 0.9 * n) - 0.16 * castor * (0.6 + n)) * (0.92 + 0.16 * n)
    for cx, cz, r, d in ((8.62, -9.5, 0.085, 0.24), (8.75, -9.38, 0.03, 0.2), (4.6, -13.1, 0.06, 0.16)):
        q = np.hypot(x - cx, z - cz) + 0.02 * (fbm(x, z, 16, 9) - 0.5)
        f *= 1 - d * (0.45 / (1 + np.exp((q - r) / 0.006)) + 0.55 * near(q - r, 0.008))
    edge = np.minimum(np.minimum(x - room.X0, room.X1 - x), np.minimum(z - room.Z0, room.Z1 - z))
    f *= 1 - 0.18 * np.exp(-np.maximum(edge - 0.02, 0) / 0.10)
    k = np.where(fl, f, k)
    # walls: grey above the skirting, chair-back rubs, hands by the door and the switches, a breath of soot over the vents
    d = {"w": x - room.X0, "e": room.X1 - x, "n": z - room.Z0, "s": room.Z1 - z}
    wall = (np.minimum.reduce(list(d.values())) < 0.004) & ~fl
    s = np.where((d["w"] < 0.004) | (d["e"] < 0.004), z, x)
    h = y - y0
    n = fbm(s, h, 1.7, 21)
    f = (0.93 + 0.14 * n) * (1 - 0.20 * np.exp(-np.maximum(h - 0.10, 0) / 0.16) * (0.5 + n))
    rub = near(h - 0.83 - 0.05 * noise(s, h * 0, 0.9, 5), 0.045) * np.clip(3.2 * fbm(s, h * 6, 2.4, 33) - 1.45, 0, 1)
    f *= 1 - 0.26 * rub
    f *= 1 - 0.13 * near(h - 0.42, 0.10) * np.clip(4 * fbm(s, h * 9, 3.1, 41) - 2.1, 0, 1)
    dx0 = room.DOOR[0]
    f = np.where(d["n"] < 0.004, f * (1 - 0.20 * near(np.hypot(x - dx0 + 0.20, h - 1.22), 0.13) * (0.5 + n)), f)
    f *= 1 - 0.12 * np.exp(-(room.H - h) / 0.05)
    k = np.where(wall, f, k)
    # ceiling: tiles gone uneven, a ring where the roof once leaked, soot round the vents
    ce = y > room.Y1 - 0.001
    ti, tj = np.floor((x - room.X0) / room.GRID), np.floor((z - room.Z0) / room.GRID)
    f = 0.93 + 0.09 * np.random.default_rng(4).random((40, 40))[ti.astype(int) % 40, tj.astype(int) % 40]
    q = np.hypot(x - 3.35, z + 13.75) + 0.16 * (fbm(x, z, 3.0, 50) - 0.5)
    f *= 1 - 0.17 * near(q - 0.30, 0.018) - 0.07 / (1 + np.exp((q - 0.30) / 0.02))
    for i, j in room.VENTS:
        e = np.maximum(np.abs(x - room.X0 - room.GRID * (i + 0.5)), np.abs(z - room.Z0 - room.GRID * (j + 0.5)))
        f *= 1 - 0.22 * np.exp(-np.maximum(e - 0.30, 0) / 0.09) * (0.5 + fbm(x, z, 5, 60))
    k = np.where(ce, f, k)
    return np.clip(k, 0.45, 1.1).astype(np.float32)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--samples", type=int, default=24)
    p.add_argument("--group", default="night,lamp,work")
    p.add_argument("--threads", type=int, default=14)
    p.add_argument("--quality", type=int, default=92)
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
    sc.cycles.transparent_max_bounces, sc.cycles.sample_clamp_indirect = 8, 3.0
    sc.cycles.use_adaptive_sampling = False
    sc.render.threads_mode, sc.render.threads = "FIXED", a.threads
    sc.render.bake.margin = 0
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[1].default_value = 0
    sc.world = w
    os.makedirs(RAW, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)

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
    keep = np.where(mask, wear(pos), 1)[..., None]
    done = {}
    for group in a.group.split(","):
        t0 = time.time()
        lamps = lights_for((group,))
        for name, (col, e) in glow((group,)).items():
            n = bpy.data.materials[name].node_tree.nodes["glow"]
            n.inputs[0].default_value, n.inputs[1].default_value = (*col, 1), e
        v, mask = bake("DIFFUSE", a.samples, pass_filter={"DIRECT", "INDIRECT"})
        for x in lamps:
            bpy.data.objects.remove(x)
        v = denoise(dilate(v, mask, 4), guide_for([geo], size)) * keep
        v = dilate(v, mask, 12)
        lit = v[mask].max(1)
        rng = min(float(np.percentile(lit, 99.95)) * 1.05, float(np.percentile(lit, 99)) * 2)
        s = size // SIZE[group]
        if s > 1:
            v = v.reshape(size // s, s, size // s, s, 3).mean((1, 3))
        f = os.path.join(RAW, f"{group}.webp")
        save(np.sqrt(np.clip(v / rng, 0, 1)), f, a.quality)
        done[group] = round(rng, 5)
        print(f"BAKE {group}: {time.time() - t0:.0f} s, covered {mask.mean():.2f}, median {np.median(lit):.4f}, p99 {np.percentile(lit, 99):.3f}, max {lit.max():.2f}, range {rng:.4f}, {os.path.getsize(f) / 1e3:.0f} kB", flush=True)
    for g in done:
        shutil.copyfile(os.path.join(RAW, f"{g}.webp"), os.path.join(OUT, f"{g}.webp"))
    man = json.load(open(MANIFEST, encoding="utf8"))
    e = man["light"]
    e["samples"], e["size"] = a.samples, SIZE
    e.setdefault("range", {}).update(done)
    e["files"] = {g: f"models/control/light/{g}.webp" for g in e["range"]}
    with open(MANIFEST, "w", encoding="utf8", newline="\n") as f:
        json.dump(man, f, indent=1, ensure_ascii=False)
        f.write("\n")


main()
