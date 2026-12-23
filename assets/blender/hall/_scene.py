"""One place for what the model script, the bake and the review render share: geometry, atlases, lights, hall.json."""
from __future__ import annotations

import json
import os

import numpy as np

import _bench
import _room
from _kit import pack, unit
from _props import build_props

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
MANIFEST = os.path.join(ROOT, "web", "public", "models", "manifests", "hall.json")
ATLAS = {"room": 2048, "bench": 2048, "props": 1024}

K3000 = (1.0, 0.66, 0.36)          # linear, seen by a camera balanced a little warm of daylight
K4000 = (1.0, 0.87, 0.71)
MOON = (0.42, 0.62, 1.0)
LAMP_CD = 2.2                      # white-wall value = cd / d^2 / pi
PENDANT_CD = 30.0
PANEL_RADIANCE = 20.0
WINDOW_RADIANCE = 1.0
MOON_E = 0.7                      # irradiance on a face turned to the moon, inside the glass
MOON_DIR = unit((0.80, -0.36, -0.62))


def all_geos():
    geos = [_room.build_room(), _room.build_door(), _bench.build_bench(), build_props()]
    info = {a: pack([g for g in geos if g.atlas == a], s) for a, s in ATLAS.items()}
    return geos, info


def lights():
    L = _bench.LAMP
    beam = unit(np.array(L["aim"]) - np.array(L["p3"]))

    def r(v):
        return [round(float(x), 4) for x in v]

    return {
        "unit": "light-map value = radiance of a white wall = irradiance / PI. Point and spot: candela, irradiance = cd / d^2. Panel: radiance.",
        "lamp": {"position": r(np.array(L["p3"]) + beam * 0.10), "aim": list(L["aim"]), "candela": LAMP_CD, "colorLinear": K3000, "radius": 0.0275,
                 "coneHalfAngleDeg": 59, "note": "the shade's rim is 0.05 m below the bulb with radius 0.087"},
        "panels": [{"node": f"panel_{i + 1}", "position": list(p), "size": list(_bench.PANEL), "facing": [0, -1, 0], "radiance": PANEL_RADIANCE, "colorLinear": K4000} for i, p in enumerate(_bench.PANELS)],
        "pendants": [{"node": f"pendant_{i + 1}", "position": [x, round(_room.PENDANT_Y + 0.075, 3), z], "candela": PENDANT_CD, "colorLinear": K4000, "coneHalfAngleDeg": 71} for i, (x, z) in enumerate(_room.LIT)],
        "night": {"windowRadiance": WINDOW_RADIANCE, "colorLinear": MOON, "moonDirection": r(MOON_DIR), "moonIrradiance": MOON_E},
    }


def manifest(files, atlases):
    old = json.load(open(MANIFEST, encoding="utf8")) if os.path.exists(MANIFEST) else {}
    out = {
        "_note": "Written by assets/blender/hall (node assets/blender/build.mjs hall, then _bake.py). Do not edit by hand.",
        "schema": 1,
        "conventions": {
            "space": "metres, y up, world-placed: put every file at the origin",
            "uv0": "metres, 1 unit = 1 m; divide by the material's tile. wall_screen has 0..1 (u right, v down, as glTF)",
            "uv1": "light-map atlas (TEXCOORD_1). Pixel = sqrt(value / range); the three groups add up in linear light. No mipmaps, flipY false",
            "value": "radiance of a white wall under that light (irradiance / PI); in three.js lightMapIntensity = PI on the decoded value",
            "groups": {"night": "windows, moon and small LEDs, direct + indirect", "lamp": "bench lamp, INDIRECT ONLY", "work": "tent panels and three pendants, direct + indirect"},
        },
        "files": files,
        "atlases": atlases,
        "door": {
            "track": [[round(float(a), 4), round(float(b), 4)] for a, b in _room.TRACK],
            "slats": _room.SLATS, "slatHeight": _room.SLAT_H,
            "note": "slat i has its origin on the inner face at its top edge; closed it sits at arc length slatHeight*(i+1) along the track ([x, y]). Open by adding up to 6.05 m, and turn each slat about z to the track's tangent.",
        },
        "fixture": {"turntableTopY": _bench.TURN_Y, "clampSlide": {"fixture_clamp_l": [0, 0, -1], "fixture_clamp_r": [0, 0, 1]}, "clampTravel": 0.02,
                    "wide": "fixture_clamp_l_6u and fixture_clamp_r_6u replace the 3U pair when a 6U (0.2263 wide) stands here; show one pair only"},
        "button": {"node": "button_power", "travel": [0, -0.004, 0]},
        "lights": lights(),
        "light": old.get("light", {}),
    }
    os.makedirs(os.path.dirname(MANIFEST), exist_ok=True)
    with open(MANIFEST, "w", encoding="utf8", newline="\n") as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
        f.write("\n")
