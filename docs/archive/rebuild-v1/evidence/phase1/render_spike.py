"""Phase 1 review render (headless fallback). The committed blender-spike.png was rendered through the
Blender MCP in the owner's live Blender 5.3 (EEVEE, same camera and light as below) on 2026-12-18.

Review render of the spike satellite (stand-in for a Blender MCP viewport screenshot when the
MCP is not connected). Builds the model with the committed script, poses it deployed, renders EEVEE.

  STORMPROOF_MODELS_OUT=<scratch dir> "$BLENDER_BIN" --background --factory-startup --python qa/rebuild/phase1/render_spike.py

Writes qa/rebuild/phase1/blender-spike.png. The GLB it exports goes to STORMPROOF_MODELS_OUT (use a scratch
folder: production GLBs come only from assets/blender/build.mjs).
"""

import math
import os
import sys

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.normpath(os.path.join(here, "..", "..", "..", "assets", "blender")))
if not os.environ.get("STORMPROOF_MODELS_OUT"):
    sys.exit("set STORMPROOF_MODELS_OUT to a scratch folder")

import bpy  # noqa: E402
import spike_satellite  # noqa: E402

spike_satellite.build()
scene = bpy.context.scene
scene.frame_set(1 + spike_satellite.DEPLOY_FRAMES)  # deployed pose

cam_data = bpy.data.cameras.new("review_cam")
cam_data.lens = 70
cam = bpy.data.objects.new("review_cam", cam_data)
scene.collection.objects.link(cam)
cam.location = (0.95, -0.85, 0.55)
cam.rotation_euler = (math.radians(68), 0.0, math.radians(48))
scene.camera = cam

key = bpy.data.lights.new("key", "SUN")
key.energy = 3.5
key_obj = bpy.data.objects.new("key", key)
key_obj.rotation_euler = (math.radians(50), math.radians(10), math.radians(30))
scene.collection.objects.link(key_obj)

world = bpy.data.worlds.new("review_world")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.02, 0.025, 0.035, 1.0)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
scene.world = world

scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1280
scene.render.resolution_y = 960
scene.render.filepath = os.path.join(here, "blender-spike.png")
scene.render.image_settings.file_format = "PNG"
bpy.ops.render.render(write_still=True)
print("wrote", scene.render.filepath)
