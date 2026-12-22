"""The integration hall: room.glb, door.glb, bench.glb, props.glb. Run through `node assets/blender/build.mjs hall`.

Geometry comes from _room.py, _bench.py and _props.py through the kit; _bake.py bakes the light maps onto the same UV1.
UV0 is in metres, UV1 is the light-map atlas; numbers for the game go to web/public/models/manifests/hall.json."""
from __future__ import annotations

import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import bpy  # noqa: E402

import common  # noqa: E402
from _kit import faults, to_objects  # noqa: E402
from _scene import all_geos, manifest  # noqa: E402


def bare(name):
    """The GLB carries the material's name only; the game puts the material on."""
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


geos, atlases = all_geos()
entries, info = [], {}
for g in geos:
    common.reset_scene()
    objs = to_objects(g, bare)
    tris = sum(len(o.data.polygons) for o in objs)
    info[g.file] = {"atlas": g.atlas, "triangles": tris, "drawCalls": len(objs), "meshes": [o.name for o in objs]}
    print(f"HALL {g.file}: {tris} tris, {len(objs)} draw calls, bounds {common.bounds_m(objs)}")
    if faults(g):
        print(f"HALL   FACES THE WRONG WAY: {faults(g)}")
    common.export_glb(f"hall/{g.file}.glb")
    entries.append({"id": f"hall-{g.file}", "file": f"hall/{g.file}.glb", "compress": "meshopt", "clips": [],
                    "nodes": sorted(g.nodes), "boundsM": common.bounds_m(objs), "script": "hall/hall.py"})
print("HALL atlases", atlases)
manifest(info, atlases)
target = os.environ.get("STORMPROOF_MANIFEST_OUT")
if target:
    json.dump({"entries": entries, "blenderVersion": bpy.app.version_string}, open(target, "w"))
