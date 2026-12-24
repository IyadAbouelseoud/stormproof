"""The control room: control/room.glb. Run through `node assets/blender/build.mjs control-room`.

Geometry comes from _room_control.py and _parts.py through the hall's kit; _bake.py bakes the light maps onto the same UV1.
UV0 is in metres (sheet and monitor_pic: a page region), UV1 the light-map atlas; numbers go to web/public/models/manifests/control.json."""
from __future__ import annotations

import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bpy  # noqa: E402

import _scene  # noqa: E402
import common  # noqa: E402
from _kit import faults, to_objects  # noqa: E402


def bare(name):
    """The GLB carries the material's name only; the game puts the material on."""
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


g, atlas = _scene.build()
common.reset_scene()
objs = to_objects(g, bare)
tris = sum(len(o.data.polygons) for o in objs)
print(f"CONTROL {tris} tris, {len(objs)} meshes, atlas {atlas}")
if faults(g):
    print(f"CONTROL   FACES THE WRONG WAY: {faults(g)}")
common.export_glb("control/room.glb")
_scene.manifest({"triangles": tris, "meshes": len(objs), "nodes": sorted(g.nodes)}, atlas)
target = os.environ.get("STORMPROOF_MANIFEST_OUT")
if target:
    json.dump({"entries": [{"id": "control-room", "file": "control/room.glb", "compress": "meshopt", "clips": [], "nodes": sorted(g.nodes),
                            "boundsM": common.bounds_m(objs), "script": "control-room/room.py"}], "blenderVersion": bpy.app.version_string}, open(target, "w"))
