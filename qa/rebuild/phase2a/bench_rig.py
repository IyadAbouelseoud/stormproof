"""Bench review rig for Phase 2A renders (A18, docs/rebuild/QUALITY_BAR.md §2.5).

A dark stage that matches the hangar's intended look: warm key softbox, cool fill, warm rim,
softbox reflections that metals can pick up, a dark satin bench with contact shadows, AgX,
a perspective camera. Review-only: nothing here ships, and the GLBs come from build.mjs.
"""

from __future__ import annotations

import math

import bpy
from mathutils import Vector


def _emit_mat(name: str, color, strength: float):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1.0)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


def _area(scene, name, energy, size, color, loc, target):
    ld = bpy.data.lights.new(name, "AREA")
    ld.shape = "RECTANGLE"
    ld.size, ld.size_y = size
    ld.energy = energy
    ld.color = color
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(ob)
    return ob


def _softbox(scene, name, size, loc, target, color, strength):
    """An emissive card (camera-invisible) that gives metals a highlight shape to reflect."""
    me = bpy.data.meshes.new(name)
    w, h = size
    me.from_pydata([(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [], [(0, 1, 2, 3)])
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    me.materials.append(_emit_mat(name, color, strength))
    ob.visible_camera = False
    ob.visible_shadow = False
    scene.collection.objects.link(ob)


def setup(center, extent: float, direction=(0.55, -1.0, 0.42), lens_mm: float = 55.0, out_path: str = "", res=(1600, 900), floor_z: float | None = None) -> None:
    scene = bpy.context.scene
    c = Vector(center)
    s = max(extent, 0.12)

    # bench: dark satin surface under the lowest point
    floor_z = c.z - s * 0.5 if floor_z is None else floor_z - 0.002
    me = bpy.data.meshes.new("bench")
    r = s * 8
    me.from_pydata([(-r, -r, 0), (r, -r, 0), (r, r, 0), (-r, r, 0)], [], [(0, 1, 2, 3)])
    bench = bpy.data.objects.new("bench", me)
    bench.location = (c.x, c.y, floor_z)
    mat = bpy.data.materials.new("bench_mat")
    mat.use_nodes = True
    b = mat.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.018, 0.02, 0.025, 1)
    b.inputs["Roughness"].default_value = 0.32
    b.inputs["Metallic"].default_value = 0.0
    me.materials.append(mat)
    scene.collection.objects.link(bench)

    # lights (energy scales with the stage size so 1U and 6U shots match)
    k = (s / 0.3) ** 2
    _area(scene, "key", 45 * k, (s * 2.2, s * 1.4), (1.0, 0.9, 0.78), c + Vector((-s * 1.6, -s * 1.8, s * 2.4)), c)
    _area(scene, "fill", 12 * k, (s * 3, s * 3), (0.72, 0.82, 1.0), c + Vector((s * 2.6, -s * 1.2, s * 0.6)), c)
    _area(scene, "rim", 60 * k, (s * 0.6, s * 2.6), (1.0, 0.78, 0.5), c + Vector((s * 0.8, s * 2.4, s * 1.4)), c)
    # softboxes the metals reflect (long strips, like hangar work lights)
    _softbox(scene, "strip_top", (s * 3.5, s * 0.35), c + Vector((0, -s * 0.4, s * 2.2)), c, (1.0, 0.95, 0.88), 1.6)
    _softbox(scene, "strip_left", (s * 0.35, s * 3), c + Vector((-s * 2.4, -s * 0.6, s * 0.4)), c, (0.8, 0.88, 1.0), 0.8)
    _softbox(scene, "strip_back", (s * 3, s * 0.3), c + Vector((0, s * 2.6, s * 0.8)), c, (1.0, 0.85, 0.65), 1.2)

    world = bpy.data.worlds.new("bench_world")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.03, 0.034, 0.045, 1.0)  # night ground #0D1016, dimmed
    bg.inputs["Strength"].default_value = 1.0
    scene.world = world

    cam_data = bpy.data.cameras.new("bench_cam")
    cam_data.lens = lens_mm
    cam_data.clip_start = 0.01
    cam = bpy.data.objects.new("bench_cam", cam_data)
    scene.collection.objects.link(cam)
    d = Vector(direction).normalized()
    fov = 2 * math.atan(18 / lens_mm)  # 36 mm sensor width
    dist = (s * 0.78) / math.tan(fov / 2) * 1.0
    cam.location = c + d * dist
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    scene.render.engine = "BLENDER_EEVEE"
    ee = scene.eevee
    for attr, val in (("use_raytracing", True), ("use_shadows", True), ("taa_render_samples", 64), ("use_gtao", True)):
        if hasattr(ee, attr):
            setattr(ee, attr, val)
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except TypeError:
        pass
    if out_path:
        scene.render.filepath = out_path
        scene.render.image_settings.file_format = "PNG"


def scene_bounds(objs):
    deps = bpy.context.evaluated_depsgraph_get()
    lo = Vector((math.inf,) * 3)
    hi = Vector((-math.inf,) * 3)
    for o in objs:
        if o.type != "MESH":
            continue
        ev = o.evaluated_get(deps)
        for cn in ev.bound_box:
            p = ev.matrix_world @ Vector(cn)
            lo = Vector(map(min, lo, p))
            hi = Vector(map(max, hi, p))
    return lo, hi
