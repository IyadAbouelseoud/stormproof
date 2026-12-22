"""Assembled check on the exported files: what cuts into what, stowed, and through the whole swing of the wings.
    D:/blender.exe -b --factory-startup -P assets/blender/satellite/_check.py"""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
doc = json.load(open(os.path.join(ROOT, "web/public/models/manifests/sat.json"), encoding="utf8"))
bpy.ops.wm.read_factory_settings(use_empty=True)
C = Quaternion((1, 0, 0), math.pi / 2)


def turn(x, y, z, w):
    return C @ Quaternion((w, x, y, z)) @ C.inverted()


owner = {}
where = {m["part"]: m for m in doc["mounts"] if m["slot"] != "panels"}
for pid, p in doc["parts"].items():
    if pid == "sat-3u-far":
        continue
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "web/public", p["file"]))
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        owner[o] = pid
    m = where.get(pid)
    if m:
        root = next(o for o in new if o.parent is None)
        root.rotation_mode = "QUATERNION"
        x, y, z = m["position"]
        root.location, root.rotation_quaternion = (x, -z, y), turn(*m["quaternion"])
missing = [h["node"] for h in doc["hinges"] if h["node"] not in bpy.data.objects] + [m["id"] for m in doc["mounts"] if m["id"] not in bpy.data.objects]
print("CHECK missing nodes:", missing or "none")


def tree(o, mats=None):
    me, M = o.data, o.matrix_world
    names = [m.name.split(".")[0] for m in me.materials]
    F = [tuple(p.vertices) for p in me.polygons if mats is None or names[p.material_index] in mats]
    return BVHTree.FromPolygons([M @ v.co for v in me.vertices], F) if F else None


def pose(t):
    for h in doc["hinges"]:
        o = bpy.data.objects[h["node"]]
        k = min(1, max(0, (t - h["from"]) / (h["to"] - h["from"])))
        a, (x, y, z) = math.radians(h["deployed"] * k) / 2, h["axis"]
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = turn(x * math.sin(a), y * math.sin(a), z * math.sin(a), math.cos(a))
    bpy.context.view_layer.update()


pose(0)
M = [o for o in bpy.data.objects if o.type == "MESH"]
static = [o for o in M if "wing" not in o.name and "antenna" not in o.name and "holddown" not in o.name]
T = {o: tree(o) for o in M}
for i, a in enumerate(static):
    for b in static[i + 1 :]:
        if owner[a] != owner[b] or "cover" in a.name + b.name or "harness" in a.name + b.name:
            hit = T[a].overlap(T[b])
            if hit:
                P = [a.matrix_world @ a.data.vertices[a.data.polygons[f].vertices[0]].co for f, _ in hit]
                lo, hi = [min(p[k] for p in P) * 1000 for k in range(3)], [max(p[k] for p in P) * 1000 for k in range(3)]
                print(f"CHECK stowed {a.name} x {b.name}: {len(hit)}  x {lo[0]:.0f}..{hi[0]:.0f}  y {lo[2]:.0f}..{hi[2]:.0f}  z {-hi[1]:.0f}..{-lo[1]:.0f}")
PANEL = {"pcb_black", "solar_cell", "kapton_gold", "wire_white"}
moving = [o for o in M if o.name in ("wing_px_inner_m", "wing_px_outer_m", "wing_nx_inner_m", "wing_nx_outer_m")]
ants = [o for o in M if o.name.startswith("antenna")]
for t in [k / 25 for k in range(26)]:
    pose(t)
    W = {o: tree(o, PANEL) for o in moving} | {o: tree(o) for o in ants}
    bad = {}
    for o, tr in W.items():
        for s in M:
            if s in static or s.name in ("wing_px_m", "wing_nx_m") or (s in moving and s is not o and s.name[5:7] == o.name[5:7]):
                if o in ants and owner[s] == "radio-standard":
                    continue
                n = len(tr.overlap(W[s] if s in W else T[s]))
                if n:
                    bad[f"{o.name[:-2]} x {s.name[:-2]}"] = n
    if bad:
        print(f"CHECK deploy {t:.2f}: {bad}")
print("CHECK swing done")
sys.stdout.flush()
