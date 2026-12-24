"""Shared by the model script, the bake and the review render: geometry, atlas, lights, control.json."""
from __future__ import annotations

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
HALL = os.path.join(os.path.dirname(HERE), "hall")
sys.path[:0] = [HERE, os.path.dirname(HERE)]
sys.path.append(HALL)                     # last: only _kit is taken from there

import _room_control as _room  # noqa: E402,F401
from _kit import pack  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
MANIFEST = os.path.join(ROOT, "web", "public", "models", "manifests", "control.json")
SIZE = 2048

K2900 = (1.0, 0.63, 0.33)
DAWN = (0.36, 0.56, 1.0)                  # sky an hour before the Sun
HALLW = (1.0, 0.80, 0.58)                 # what comes up from the hall
EARTHC = (0.62, 0.80, 1.0)
SUNC = (1.0, 0.56, 0.22)
SCREENC = (0.70, 0.90, 1.0)
LAMP_CD = 5.0
PICTURE_W = 9.0


def build():
    g = _room.build_room()
    return g, pack([g], SIZE)


def manifest(info, atlas):
    old = json.load(open(MANIFEST, encoding="utf8")) if os.path.exists(MANIFEST) else {}
    r = lambda v: [round(float(x), 4) for x in v]  # noqa: E731
    out = {
        "_note": "Written by assets/blender/control-room (node assets/blender/build.mjs control-room, then _bake.py). Do not edit by hand.",
        "schema": 1,
        "conventions": {"space": "metres, y up, world-placed", "uv1": "light-map atlas; pixel = sqrt(value / range), as hall.json",
                        "groups": {"night": "dawn through the pad window, dim light from the hall, LEDs", "lamp": "five desk lamps and two picture lights", "work": "the Earth, the Sun screen and the monitors"}},
        "file": info, "atlas": atlas,
        "lamps": [{"position": r(b), "beam": r(d)} for b, d in _room.LAMPS],
        "cards": [r(c) for c in _room.CARDS],
        "light": old.get("light", {}),
    }
    os.makedirs(os.path.dirname(MANIFEST), exist_ok=True)
    with open(MANIFEST, "w", encoding="utf8", newline="\n") as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
        f.write("\n")
