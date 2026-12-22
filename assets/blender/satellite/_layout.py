"""Sizes and places shared by every part of the 3U, in millimetres and the game's axes. One truth for frame, parts and manifest.

Body 100 x 340.5 x 100, origin at the centre, +y up on the bench, camera at -y, access side +z, cells on -z, wings on +x and -x.
Inside, from the camera end up: camera, tank, battery, computer, wheels, radio.
"""
from __future__ import annotations

import numpy as np

from _kit import quat_of

H = 170.25          # half length, over the rail feet
RAIL = 8.5          # rail section
R0, R1 = 50 - RAIL, 50.0  # rails fill 41.5..50 on x and z
END = 163.7         # outer face of both end plates (the feet stand 6.55 beyond)
SKIN = 48.8         # outer face of side plates and cover
PLATE = 1.2         # their thickness
ROD = 37.0          # threaded rods at (+-37, +-37)
CELLS_Y = (-112.0, 0.0, 112.0)   # body cell modules on -z
GAP_Y = (-56.0, 56.0)            # kapton strips between them; the nozzle looks out of the lower one
COVER_Y = (-160.0, 149.0)        # the cover between the rails; the fixed strip with the LEDs is above it
WHEEL_Y = 94.0                   # the wheel window in the cover

# Wings. Local axes of wing_px / wing_nx = their mounts: +y out of the body, -z up the body.
HINGE_Z, HINGE_OUT = -41.5, 2.6         # hinge line of the inner panel: z in the body, distance out of the rail face
FOLD_Z, FOLD_OUT = 47.4, 3.2            # hinge line between inner and outer
PANEL_L, PANEL_T = 316.0, 1.2           # along the body, substrate thickness
INNER_Z, INNER_OUT = (-39.0, 45.6), 4.55  # substrate, centre of thickness, when stowed
OUTER_Z, OUTER_OUT = (-32.8, 45.6), 1.85

# id, slot, face, position, outward (+y of the mount), z of the mount, where the part comes in from, part made for wave 1
_M = [
    ("socket_battery_1", "battery", "internal", (0, -32, 0), (0, 1, 0), (0, 0, 1), (0, 0, 1), "battery-medium"),
    ("socket_camera_1", "camera", "-y", (0, -END, 0), (0, -1, 0), (0, 0, 1), (0, -1, 0), "camera-standard"),
    ("socket_computer_1", "computer", "internal", (0, 28, 0), (0, 1, 0), (0, 0, 1), (0, 0, 1), "computer-standard"),
    ("socket_fuel_1", "fuel", "-z", (0, GAP_Y[0], -SKIN + PLATE), (0, 0, -1), (0, 1, 0), (0, 0, 1), "fuel-small"),
    ("socket_panels_1", "panels", "+x", (50, 0, HINGE_Z), (1, 0, 0), (0, -1, 0), (1, 0, 0), "panels-medium"),
    ("socket_panels_2", "panels", "-x", (-50, 0, HINGE_Z), (-1, 0, 0), (0, -1, 0), (-1, 0, 0), "panels-medium"),
    ("socket_pointing_1", "pointing", "+z", (0, WHEEL_Y, SKIN - PLATE), (0, 0, 1), (0, -1, 0), (0, 0, 1), "pointing-standard"),
    ("socket_radio_1", "radio", "+y", (0, END, 0), (0, 1, 0), (0, 0, 1), (0, 1, 0), "radio-standard"),
]


def mount_T(pos, y, z):
    T = np.eye(4)
    T[:3, 1], T[:3, 2], T[:3, 0], T[:3, 3] = y, z, np.cross(y, z), pos
    return T


MOUNTS = {m[0]: mount_T(m[3], m[4], m[5]) for m in _M}


def _h(node, axis, deg, a, b):
    return {"node": node, "axis": axis, "stowed": 0, "deployed": deg, "from": a, "to": b}


HINGES = [_h("wing_px_inner", [0, 0, -1], 90, 0, 0.6), _h("wing_px_outer", [0, 0, -1], 180, 0.45, 1),
          _h("wing_nx_inner", [0, 0, 1], 90, 0, 0.6), _h("wing_nx_outer", [0, 0, 1], 180, 0.45, 1),
          _h("antenna_1", [0, 0, -1], 160, 0, 0.7), _h("antenna_1_tip", [0, 0, 1], 180, 0.1, 1),
          _h("antenna_2", [0, 0, 1], 160, 0, 0.7), _h("antenna_2_tip", [0, 0, -1], 180, 0.1, 1)]


def m3(v):
    return [round(float(x) / 1000, 5) + 0.0 for x in v]


def manifest_head():
    return {
        "_note": "Written by assets/blender/satellite (node assets/blender/build.mjs satellite). Do not edit by hand.",
        "schema": 1,
        "conventions": {
            "space": "metres, +y up, origin = body centre, camera end -y, access side +z, cells on -z, wings +x and -x",
            "mount": "place a part's root at the mount (position, quaternion x y z w); the part's +y points out of the mount",
            "insert": "direction the part comes in from, in the body frame",
            "panels": "panels-medium.glb has its origin at the body centre: add it to the satellite root, not to a mount. wing_px and wing_nx inside it already sit on socket_panels_1 and _2",
            "hinge": "node.quaternion = setFromAxisAngle(axis, degrees) ; 0 = stowed = as exported; from..to = share of the 0..1 deploy time in which it moves (ease inside it)",
            "uv0": "metres, 1 unit = 1 m; divide by the material's tile",
            "ao": "COLOR_0, linear grey 0.3..1: occlusion within 14 mm. Multiply it into the base colour or use it on ambient light",
        },
        "bodyM": [0.1, 0.3405, 0.1],
        "rails": {"sectionM": RAIL / 1000, "centreM": (50 - RAIL / 2) / 1000, "outerM": 0.05, "yM": [-H / 1000, H / 1000],
                  "holdYM": [0.130, 0.170],
                  "holdNote": "either end, |y| in this range: the fixture grips the rails on their +z and -z faces only: the wings fold over the x faces"},
        "mounts": [{"id": i, "slot": s, "accepts": [s], "face": f, "position": m3(p), "quaternion": quat_of(MOUNTS[i]), "insert": list(ins), "part": part}
                   for i, s, f, p, _, _, ins, part in _M],
        "hinges": HINGES,
        "wheels": {"nodes": ["wheel_x", "wheel_y", "wheel_z"], "axis": [0, 1, 0]},
        "leds": {"led_power": "led_green", "led_radio": "led_blue"},
    }
