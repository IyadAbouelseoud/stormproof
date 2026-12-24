"""Does every part go into the 6U and sit there without cutting through anything? Reads the exported files, writes nothing.
    BLENDER_BIN=D:/blender.exe sh qa/play/turn.sh blender D:/blender.exe -b --factory-startup -P assets/blender/satellite/_check.py
1. each part slides from its start (insert * travelM) to half a millimetre above its seat, with its covers off, through the empty frame;
2. each pair of parts of different slots, both seated; 3. wings and radar through their whole swing, against the frame."""
import json
import math
import os

import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
PUB = os.environ.get("SAT_PUB", os.path.join(ROOT, "web/public/models"))
doc = json.load(open(os.path.join(PUB, "manifests/sat.json"), encoding="utf8"))
bpy.ops.wm.read_factory_settings(use_empty=True)
C = Quaternion((1, 0, 0), math.pi / 2)
V = lambda p: Vector((p[0], -p[2], p[1]))  # game axes to Blender's
turn = lambda x, y, z, w: C @ Quaternion((w, x, y, z)) @ C.inverted()


def load(file):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(PUB, file.removeprefix("models/")))
    bpy.context.view_layer.update()
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        o["n"] = o.name.split(".")[0]
    return next(o for o in new if o.parent is None), new


def under(o, names):
    while o:
        if any(o["n"].startswith(n) for n in names):
            return True
        o = o.parent
    return False


def tree(objs, M=Matrix()):
    P, F, who = [], [], []
    for o in objs:
        if o.type == "MESH":
            n, W = len(P), M @ o.matrix_world
            P += [W @ v.co for v in o.data.vertices]
            F += [tuple(n + i for i in q.vertices) for q in o.data.polygons]
            who += [f"{o['n']}/{o.data.materials[q.material_index].name.split('.')[0]}" for q in o.data.polygons]
    return (BVHTree.FromPolygons(P, F), P, F, who) if F else None


def cut(a, b):
    """Faces that cross, and the box they lie in (mm, game axes)."""
    hit = a[0].overlap(b[0]) if a and b else []
    if not hit:
        return None
    Q = [a[1][i] for f, _ in hit for i in a[2][f]]
    lo, hi = [min(q[k] for q in Q) * 1000 for k in range(3)], [max(q[k] for q in Q) * 1000 for k in range(3)]
    of, by = sorted({a[3][f] for f, _ in hit}), sorted({b[3][g] for _, g in hit})
    return f"{', '.join(of)} in {', '.join(by)}: {len(hit)} faces  x {lo[0]:.0f}..{hi[0]:.0f}  y {lo[2]:.0f}..{hi[2]:.0f}  z {-hi[1]:.0f}..{-lo[1]:.0f}"


frame = doc["frames"]["6U"]
_, F = load(frame["file"])
mounts = {m["slot"]: m for m in frame["mounts"] if m["id"].endswith("_1")}
seated, bad, wings = {}, 0, {}
for pid, p in doc["parts"].items():
    root, objs = load(p["file"])
    if p["slot"] == "panels":
        wings[pid] = objs
        continue
    m = mounts[p["slot"]]
    seat = Matrix.Translation(V(m["position"])) @ turn(*m["quaternion"]).to_matrix().to_4x4()
    solid = [o for o in objs if not under(o, ["screw_", p["slot"] + "_screw", "antenna", "tapes_"])]
    room = tree([o for o in F if not under(o, m["covers"] + p["hides"])])
    seated[pid] = tree(solid, seat)
    if p["slot"] == "camera" and pid == "camera-radar":
        wings[pid] = (objs, seat)
    worst = {}
    for k in range(25):
        far = 0.0005 + (p["travelM"] - 0.0005) * k / 24
        c = cut(tree(solid, Matrix.Translation(V(m["insert"]) * far) @ seat), room)
        if c:
            worst[round(far * 1000)] = c
    bad += bool(worst)
    print(f"CHECK slide {pid}:", "free" if not worst else "cuts")
    last = None
    for k, c in worst.items():
        if (c.split(":")[0]) != last:
            last = c.split(":")[0]
            print(f"CHECK    {k} mm out: {c}")
ids = list(seated)
for i, a in enumerate(ids):
    for b in ids[i + 1:]:
        if doc["parts"][a]["slot"] != doc["parts"][b]["slot"]:
            c = cut(seated[a], seated[b])
            if c:
                bad += 1
                print(f"CHECK pair {a} x {b}: {c}")
for pid, w in wings.items():
    objs, seat = w if isinstance(w, tuple) else (w, None)
    room = tree([o for o in F if not under(o, doc["parts"][pid]["hides"])])
    rest = {o: o.rotation_quaternion.copy() for o in objs if o.rotation_mode == "QUATERNION"}
    if not seat:
        for s, n in (("px", 1), ("nx", 2)):
            for o in objs:
                if o["n"] == f"wing_{s}":
                    o.location = V(next(m for m in frame["mounts"] if m["id"] == f"socket_panels_{n}")["position"])
    first = None
    for k in range(1, 21):
        for h in doc["hinges"]:
            for o in objs:
                if o["n"] == h["node"]:
                    t = min(1, max(0, (k / 20 - h["from"]) / (h["to"] - h["from"])))
                    a = math.radians(h["stowed"] + (h["deployed"] - h["stowed"]) * t) / 2
                    o.rotation_mode = "QUATERNION"
                    o.rotation_quaternion = rest[o] @ turn(*(x * math.sin(a) for x in h["axis"]), math.cos(a))
        bpy.context.view_layer.update()
        c = cut(tree([o for o in objs if not under(o, ["holddown"]) and any(under(o, [h]) for h in doc["parts"][pid]["hinges"])], seat or Matrix()), room)
        if c and not first:
            first = f"at {k * 5}% open: {c}"
    bad += bool(first)
    print(f"CHECK swing {pid}:", first or "free")
print("CHECK done,", bad, "faults")
