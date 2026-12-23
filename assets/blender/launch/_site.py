"""What the launch scripts share: the hall's numpy kit, steelwork helpers, light by ray casting into vertex colours, and export.

Vertex colour, read by web/src/game/places/pad/outdoor.ts (all square-root coded, 0..1):
  still things on the pad   r = sky seen, g = floodlights, b = work lights of the tower
  rockets                   r = sky seen, g = where frost sits, b = soot
Game axes everywhere: metres, y up, +x east, +z south.
"""
from __future__ import annotations

import importlib.util
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

import common  # noqa: E402

_spec = importlib.util.spec_from_file_location("hall_kit", os.path.join(os.path.dirname(HERE), "hall", "_kit.py"))
K = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(K)
V, T, R, frame, unit, rect, h_section, c_section, l_section, ngon, round_rect, fillet, catenary, spline = (getattr(K, n) for n in "V T R frame unit rect h_section c_section l_section ngon round_rect fillet catenary spline".split())

ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
PAD = np.array([500.0, 3.2, 0.0])
APRON = 0.3
FLOOD_MAX, WORK_MAX = 6.0, 6.0      # irradiance that reads as 1.0 in the vertex colour


class Geo(K.Geo):
    """The hall's builder plus steelwork. `frost` and `soot` are callables on positions, for rockets."""

    def bar(self, a, b, w, h=None, mat=None, up=(0, 1, 0), caps=False):
        """Plain rectangular member: eight triangles, sharp edges. For everything seen from more than a few metres."""
        self.beam(a, b, K.rect(w, h or w), up=up, mat=mat, caps=(caps, caps))

    def rod(self, a, b, r, seg=6, mat=None, caps=False):
        self.cyl(a, b, r, seg, mat=mat, caps=(caps, caps))

    def rail(self, path, h=1.1, post=1.6, mat="pad_galv", r=0.024, toe=True, closed=False):
        """Guard rail along a polyline on the floor: top rail, knee rail, toe board, posts."""
        p = [np.asarray(q, float) for q in path] + ([np.asarray(path[0], float)] if closed else [])
        for a, b in zip(p, p[1:]):
            L = np.linalg.norm(b - a)
            for y in (h, h * 0.52):
                self.bar(a + (0, y, 0), b + (0, y, 0), r * 2, mat=mat)
            if toe:
                self.bar(a + (0, 0.07, 0), b + (0, 0.07, 0), 0.012, 0.14, mat=mat)
            n = max(1, int(round(L / post)))
            for i in range(n + 1):
                q = a + (b - a) * i / n
                self.bar(q, q + (0, h, 0), r * 2, mat=mat)

    def lattice(self, x, z, y0, y1, w0, w1, bay, leg, brace, mat=None, turn=0.0):
        """Four-legged tapering mast: legs, horizontals and crossed diagonals; bays get shorter as it narrows."""
        mat = mat or self.mat
        ys, y = [y0], y0
        while y < y1 - bay * 0.6:
            k = (y - y0) / (y1 - y0)
            y += bay * (1 - 0.45 * k)
            ys.append(min(y, y1))
        ys[-1] = y1
        ca, sa = math.cos(turn), math.sin(turn)

        def at(y, c):
            w = (w0 + (w1 - w0) * (y - y0) / (y1 - y0)) / 2
            u, v = [(-w, -w), (w, -w), (w, w), (-w, w)][c % 4]
            return np.array([x + u * ca - v * sa, y, z + u * sa + v * ca])

        for c in range(4):
            self.rod(at(y0, c), at(y1, c), leg / 2, 6, mat)
        for a, b in zip(ys, ys[1:]):
            for c in range(4):
                self.bar(at(b, c), at(b, c + 1), brace, mat=mat)
                self.bar(at(a, c), at(b, c + 1), brace * 0.8, mat=mat)
                self.bar(at(b, c), at(a, c + 1), brace * 0.8, mat=mat)
        return ys


# ---- light into vertex colours --------------------------------------------------------------------
def soup(geos, skip=("flood_lens", "beacon_red")):
    """Everything that can stand in the way of light, as one tree."""
    P, F, n = [], [], 0
    for g in geos:
        for (_node, mat), (p, _n, f, *_r) in g.merged().items():
            if mat in skip:
                continue
            P.append(p)
            F.append(f + n)
            n += len(p)
    return BVHTree.FromPolygons(np.concatenate(P).tolist(), np.concatenate(F).tolist(), all_triangles=True)


def _dirs(n, rng):
    """Cosine-weighted directions about +z, stratified."""
    i = np.arange(n)
    r = np.sqrt((i + 0.5) / n)
    a = i * 2.399963 + rng.random() * 6.283
    return np.stack([np.cos(a) * r, np.sin(a) * r, np.sqrt(1 - r * r)], 1)


def shade(P, N, tree, lamps=(), sky=20, reach=70.0, ground=None, seed=1):
    """(n, 3) array: sky seen, floodlight, work light, each before coding. Corners that share a place and a normal are lit once."""
    rng = np.random.default_rng(seed)
    key = np.concatenate([np.round(P, 2), np.round(N, 1)], 1)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    back = back.ravel()
    p, n = P[first], N[first]
    out = np.zeros((len(p), 3))
    sets = [_dirs(sky, rng) for _ in range(16)] if sky else []
    if sky:
        t = np.where(np.abs(n[:, 1:2]) < 0.9, [[0.0, 1.0, 0.0]], [[1.0, 0.0, 0.0]])
        x = np.cross(t, n)
        x /= np.linalg.norm(x, axis=1, keepdims=True)
        y = np.cross(n, x)
    L = [(np.array(l["at"], float), K.unit(l["dir"]), l["cd"], math.cos(math.radians(l.get("cone", 60))), math.cos(math.radians(l.get("core", 25))), 1 if l["kind"] == "flood" else 2) for l in lamps]
    cast = tree.ray_cast
    for i in range(len(p)):
        o = p[i] + n[i] * 0.03
        ov = Vector(o)
        if sky:
            d = sets[i & 15]
            w = d[:, :1] * x[i] + d[:, 1:2] * y[i] + d[:, 2:] * n[i]
            seen = 0.0
            for q in w:
                hit = cast(ov, Vector(q), reach)[3]
                if hit is None:
                    seen += 1.0 if q[1] > 0 else 0.34      # below the horizon there is sand, darker than the sky
                elif q[1] < 0:
                    seen += 0.10
                else:
                    seen += 0.10 * min(1.0, hit / 12)
            out[i, 0] = seen / sky
        for at, dr, cd, c0, c1, ch in L:
            v = at - o
            r2 = float(v @ v)
            r = math.sqrt(r2)
            v = v / r
            nl = float(v @ n[i])
            if nl <= 0 or r > 230:
                continue
            c = -float(v @ dr)
            if c <= c0:
                continue
            k = min(1.0, (c - c0) / (c1 - c0))
            e = cd * k * k * (3 - 2 * k) * nl / r2
            if e < 0.004:
                continue
            free = 0
            for _ in range(3 if r < 90 else 2):
                j = v * (r - 0.6) + rng.normal(0, 0.32 if ch == 1 else 0.12, 3)
                m = math.sqrt(float(j @ j))
                free += cast(ov, Vector(j / m), m)[3] is None
            out[i, ch] += e * free / (3 if r < 90 else 2)
    return out[back]


def coded(rgb):
    s = np.stack([np.clip(rgb[:, 0], 0, 1), np.clip(rgb[:, 1] / FLOOD_MAX, 0, 1), np.clip(rgb[:, 2] / WORK_MAX, 0, 1)], 1)
    return np.sqrt(s)


# ---- out to glTF ----------------------------------------------------------------------------------
def bl(p):
    return (p[0], -p[2], p[1])


def objects(g, color):
    """One mesh per node and material. color(P, N, material, node) -> (n, 3) in 0..1."""
    made, objs = {}, []
    for name in g.nodes:
        o = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(o)
        made[name] = o
    for name, (piv, parent) in g.nodes.items():
        base = g.nodes[parent][0] if parent else np.zeros(3)
        made[name].parent = made.get(parent)
        made[name].location = bl(piv - base)
    for (node, mat), (P, N, F, U0, *_r) in sorted(g.merged().items(), key=lambda kv: (kv[0][0] or "", kv[0][1])):
        C = color(P, N, mat, node)
        Q = P - (g.nodes[node][0] if node else 0)
        a, b, c = Q[F[:, 0]], Q[F[:, 1]], Q[F[:, 2]]
        F = F[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10]
        me = bpy.data.meshes.new(f"{node or g.file}__{mat}")
        me.vertices.add(len(Q))
        me.vertices.foreach_set("co", np.stack([Q[:, 0], -Q[:, 2], Q[:, 1]], 1).astype(np.float32).ravel())
        me.loops.add(F.size)
        me.loops.foreach_set("vertex_index", F.ravel().astype(np.int32))
        me.polygons.add(len(F))
        me.polygons.foreach_set("loop_start", np.arange(0, F.size, 3, dtype=np.int32))
        me.polygons.foreach_set("use_smooth", np.ones(len(F), bool))
        me.update(calc_edges=True)
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", U0[F.ravel()].astype(np.float32).ravel())
        ca = me.color_attributes.new("light", "FLOAT_COLOR", "POINT")
        ca.data.foreach_set("color", np.concatenate([C, np.ones((len(C), 1))], 1).astype(np.float32).ravel())
        me.color_attributes.active_color = ca
        me.color_attributes.render_color_index = 0
        me.normals_split_custom_set_from_vertices(np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1).astype(np.float32))
        me.materials.append(bpy.data.materials.get(mat) or bpy.data.materials.new(mat))
        o = bpy.data.objects.new(me.name, me)
        o.parent = made.get(node)
        bpy.context.scene.collection.objects.link(o)
        objs.append(o)
    return objs


def export(g, color, script):
    """Writes models/launch/<file>.glb and returns its manifest entry."""
    bad = K.faults(g)
    if bad:
        print(f"LAUNCH {g.file}: FACES THE WRONG WAY {bad}")
    common.reset_scene()
    objs = objects(g, color)
    tris = {o.name: len(o.data.polygons) for o in objs}
    size = common.bounds_m(objs)
    rel = f"launch/{g.file}.glb"
    path = os.path.join(common.out_dir(), rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_apply=False, export_animations=False,
                              export_cameras=False, export_lights=False, export_vertex_color="ACTIVE", export_image_format="NONE")
    print(f"LAUNCH {g.file}: {sum(tris.values())} tris in {len(objs)} meshes, bounds {size['min']} {size['max']}")
    print("LAUNCH   " + ", ".join(f"{k.split('__')[-1]}@{k.split('__')[0]} {v}" for k, v in sorted(tris.items(), key=lambda kv: -kv[1])[:9]))
    return {"id": f"launch-{g.file}", "file": rel, "compress": "meshopt", "clips": [], "nodes": sorted(g.nodes), "boundsM": size, "script": f"launch/{script}",
            "provenance": "blender-script"}


def hand_over(entries):
    target = os.environ.get("STORMPROOF_MANIFEST_OUT")
    if target:
        json.dump({"entries": entries, "blenderVersion": bpy.app.version_string}, open(target, "w"))
