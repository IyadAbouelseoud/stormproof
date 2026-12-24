"""The room's light in Blender, one set for the review render and the bake. Groups: night, lamp, work."""
from __future__ import annotations

import math

import bpy
import numpy as np
from mathutils import Vector

import _room_control as room
from _scene import DAWN, EARTHC, HALLW, K2900, LAMP_CD, PICTURE_W, SCREENC, SUNC

HIDE = ("bulb_desk", "well_light", "glass_pane", "glass_table", "monitor_pic", "led_green", "led_amber", "led_blue", "glass_lens")
SKY, UP, EARTH, SUN, WELL, MON = 0.62, 0.050, 1.15, 0.30, 0.55, 0.34      # radiances


def bl(p):
    return Vector((float(p[0]), -float(p[2]), float(p[1])))


def light(kind, name, pos, color, aim=None, **kw):
    d = bpy.data.lights.new(name, kind)
    d.color = color
    for k, v in kw.items():
        setattr(d, k, v)
    o = bpy.data.objects.new(name, d)
    o.location = bl(pos)
    if aim is not None:
        o.rotation_euler = (bl(aim) - bl(pos)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def area(name, pos, aim, color, radiance, w, h):
    return light("AREA", name, pos, color, aim, shape="RECTANGLE", size=w, size_y=h, energy=radiance * math.pi * w * h)


GROUPS = {"night": ("sky", "hall"), "lamp": ("desk", "picture"), "work": ("earth", "sun")}


def names(groups):
    return {n for g in groups for n in GROUPS.get(g, (g,))}


def lights_for(groups):
    """Light objects of the named lights or groups."""
    on, out = names(groups), []
    z0, z1, y0, y1 = room.EAST
    if "sky" in on:
        y, z = (y0 + y1) / 2, (z0 + z1) / 2
        out.append(area("sky", (room.X1 + 0.215, y, z), (0, y - 1.2, z), DAWN, SKY, z1 - z0, y1 - y0))
    if "hall" in on:
        x0, x1, a, b = room.SOUTH
        out.append(area("hall", ((x0 + x1) / 2, (a + b) / 2, room.Z1 + 0.26), ((x0 + x1) / 2, (a + b) / 2 + 1.0, -14), HALLW, UP, x1 - x0, b - a))
    if "desk" in on:
        for i, (p, _d) in enumerate(room.LAMPS):
            out.append(light("POINT", f"lamp{i}", p, K2900, energy=LAMP_CD * 4 * math.pi, shadow_soft_size=0.024))
    if "picture" in on:
        for i, (x, y, z) in enumerate(room.PICTURE_LAMPS):
            o = light("AREA", f"picture{i}", (x, y, z), K2900, (x, y - 0.9, z - 0.40), shape="RECTANGLE", size=0.72, size_y=0.022, energy=PICTURE_W)
            o.rotation_euler = (math.radians(24), 0, 0)              # -Z down, leaning to the wall
            out.append(o)
    if "earth" in on:
        r = 0.32
        gx, gy, gz = room.GLOBE
        out.append(light("POINT", "earth", (gx, gy + 0.13, gz), EARTHC, energy=EARTH * 4 * math.pi * math.pi * r * r, shadow_soft_size=r))
    if "sun" in on:
        (cx, cy, cz), s = room.SUN
        out.append(area("sun", (cx + 0.05, cy, cz), (cx + 3, cy, cz), SUNC, SUN, s, s))
    return out


def glow(groups):
    """Radiance of what shines by itself."""
    on = names(groups)
    n, e, w = "hall" in on, "earth" in on, "sun" in on
    return {"led_green": ((0.1, 1.0, 0.25), 1.5 * n), "led_amber": ((1.0, 0.45, 0.05), 1.5 * n), "led_blue": ((0.3, 0.6, 1.0), 2.0 * e),
            "well_light": (EARTHC, WELL * 6 * e), "monitor_pic": (SCREENC, MON * w), "bulb_desk": (K2900, 0)}
