"""Sizes and places shared by every part and all three frames, in millimetres and the game's axes. One truth for frames,
parts and manifest.

Body origin at the centre, +y up on the drawing, camera end at -y (it stands on its head on the bench), access side +z,
cells on -z, wings on +x and -x.
3U from the camera end up: camera, tank, battery, computer, wheels, radio.
6U: a payload bay the full width at the camera end; above it two columns with a web between them. Column +x: battery, tank.
Column -x: computer, wheels, radio.
"""
from __future__ import annotations

import json
import os

import numpy as np


def quat_of(T):
    """x, y, z, w of a rotation. No Blender here, so that `python _layout.py` can refresh the facts without building."""
    R = np.asarray(T, float)[:3, :3]
    s = [1 + R[0, 0] - R[1, 1] - R[2, 2], 1 - R[0, 0] + R[1, 1] - R[2, 2], 1 - R[0, 0] - R[1, 1] + R[2, 2], 1 + np.trace(R)]
    i = int(np.argmax(s))
    q = [[s[0], R[1, 0] + R[0, 1], R[2, 0] + R[0, 2], R[2, 1] - R[1, 2]], [R[1, 0] + R[0, 1], s[1], R[2, 1] + R[1, 2], R[0, 2] - R[2, 0]],
         [R[2, 0] + R[0, 2], R[2, 1] + R[1, 2], s[2], R[1, 0] - R[0, 1]], [R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1], s[3]]][i]
    return [round(float(v) / (2 * np.sqrt(s[i])) * (1 if q[3] >= 0 else -1), 6) + 0.0 for v in q]


RAIL = 8.5          # rail section
FOOT = 6.55         # the rail feet stand this far beyond the end plates
SKIN = 48.8         # outer face of the plates on +z and -z
PLATE = 1.2         # their thickness
HALF = {"1U": (50.0, 56.75), "3U": (50.0, 170.25), "6U": (113.15, 170.25)}  # half width, half length over the feet
END = {k: h - FOOT for k, (_, h) in HALF.items()}  # outer face of both end plates

# Wings. Local axes of wing_px / wing_nx = their mounts: +y out of the body, -z up the body.
HINGE_Z, HINGE_OUT = -41.5, 2.6         # hinge line of the inner panel: z in the body, distance out of the rail face
FOLD_Z, FOLD_OUT = 47.4, 3.2            # hinge line between inner and outer
PANEL_L = {"1U": 96.0, "3U": 316.0}     # along the body; the 6U has the 3U's side faces, so it takes the same wings
PANEL_T = 1.2                           # substrate thickness
INNER_Z, INNER_OUT = (-39.0, 45.6), 4.55  # substrate, centre of thickness, when stowed
OUTER_Z, OUTER_OUT = (-32.8, 45.6), 1.85

FAR = 500.0  # a bay that is open to the outside
UP, Z, YN = (0, 1, 0), (0, 0, 1), (0, -1, 0)


def _table(ff):
    """id, slot, face, position, outward (+y of the mount), z of the mount, where it comes in from, covers in the way, bay (min, max)."""
    e, (w, _) = END[ff], HALF[ff]
    if ff == "3U":
        a = dict(bat=(0, -32, 0), com=(0, 28, 0), fue=(0, -56), poi=(0, 94), rad=0)
        b = dict(bat=((-41, -36, -45), (41, 23, 45)), com=((-46, 26, -46), (46, 63, 46)), fue=((-41, -77.5, -FAR), (41, -36, 47)), poi=((-41, 65, -47), (41, 122, FAR)),
                 rad=((-42, 133, -42), (42, FAR, 42)), cam=((-42, -FAR, -42), (42, -73.5, 42)))
        cov = dict(bat=["cover_z"], com=["cover_z"], fue=["cover_z"])
    elif ff == "6U":
        a = dict(bat=(53, -8, 0), com=(-53, -8, 0), fue=(62, 112), poi=(-53, 92), rad=-53)
        b = dict(bat=((3, -12, -45), (103, 73, 45)), com=((-103, -9, -46), (-3, 58, 46)), fue=((17, 74, -FAR), (107, 152, 47)), poi=((-94, 60, -47), (-12, 124, FAR)),
                 rad=((-95, 130, -42), (-11, FAR, 42)), cam=((-107, -FAR, -50), (107, -14, 50)))
        cov = dict(bat=["cover_battery"], com=["cover_z"], fue=["cover_battery"])
    else:
        a = dict(bat=(0, -6, 0), com=(0, 22, 0), fue=(0, -36), poi=(0, 14), rad=0)
        b = dict(bat=((-41, -10, -45), (41, 21, 45)), com=((-46, 20, -46), (46, 37, 46)), fue=((-41, -46, -FAR), (41, -26, -46)), poi=((-41, -10, 46), (41, 38, FAR)),
                 rad=((-42, 36, -42), (42, FAR, 42)), cam=((-42, -FAR, -42), (42, -7, 42)))
        cov = dict(bat=["cover_z"], com=["cover_z"], fue=[])
    fin = (0, 0, 1) if ff != "1U" else (0, 0, -1)
    return [
        ("socket_battery_1", "battery", "internal", a["bat"], UP, Z, (0, 0, 1), cov["bat"], b["bat"]),
        ("socket_camera_1", "camera", "-y", (0, -e, 0), YN, Z, YN, [], b["cam"]),
        ("socket_computer_1", "computer", "internal", a["com"], UP, Z, (0, 0, 1), cov["com"], b["com"]),
        ("socket_fuel_1", "fuel", "-z", (*a["fue"], -SKIN + PLATE), (0, 0, -1), UP, fin, cov["fue"], b["fue"]),
        ("socket_panels_1", "panels", "+x", (w, 0, HINGE_Z), (1, 0, 0), YN, (1, 0, 0), [], None),
        ("socket_panels_2", "panels", "-x", (-w, 0, HINGE_Z), (-1, 0, 0), YN, (-1, 0, 0), [], None),
        ("socket_pointing_1", "pointing", "+z", (*a["poi"], SKIN - PLATE), Z, YN, Z, ["cover_z"], b["poi"]),
        ("socket_radio_1", "radio", "+y", (a["rad"], e, 0), UP, Z, UP, [], b["rad"]),
    ]


TABLE = {ff: _table(ff) for ff in HALF}
#  the mounting pad of each slot, x and z of the mount: what a glow or a ring should outline
PAD = {"battery": (67, 66), "camera": (83, 83), "computer": (90, 80), "fuel": (54, 23), "panels": (28, 300), "pointing": (66, 50), "radio": (82, 82)}


def mount_T(pos, y, z):
    T = np.eye(4)
    T[:3, 1], T[:3, 2], T[:3, 0], T[:3, 3] = y, z, np.cross(y, z), pos
    return T


def mounts_of(ff):
    return {m[0]: mount_T(m[3], m[4], m[5]) for m in TABLE[ff]}


def _h(node, axis, deg, a, b):
    return {"node": node, "axis": axis, "stowed": 0, "deployed": deg, "from": a, "to": b}


HINGES = [_h("wing_px_inner", [0, 0, -1], 90, 0, 0.6), _h("wing_px_outer", [0, 0, -1], 180, 0.45, 1),
          _h("wing_nx_inner", [0, 0, 1], 90, 0, 0.6), _h("wing_nx_outer", [0, 0, 1], 180, 0.45, 1),
          _h("antenna_1", [0, 0, -1], 160, 0, 0.7), _h("antenna_1_tip", [0, 0, 1], 180, 0.1, 1),
          _h("antenna_2", [0, 0, 1], 160, 0, 0.7), _h("antenna_2_tip", [0, 0, -1], 180, 0.1, 1),
          _h("antenna_3", [1, 0, 0], 160, 0, 0.7), _h("antenna_3_tip", [-1, 0, 0], 180, 0.1, 1),
          _h("antenna_4", [-1, 0, 0], 160, 0, 0.7), _h("antenna_4_tip", [1, 0, 0], 180, 0.1, 1),
          # the radar's array opens like a map: the upper pair first, then the lower
          _h("radar_nz_inner", [-1, 0, 0], 180, 0.0, 0.42), _h("radar_nz_outer", [1, 0, 0], 180, 0.2, 0.6),
          _h("radar_pz_inner", [1, 0, 0], 180, 0.42, 0.82), _h("radar_pz_outer", [-1, 0, 0], 180, 0.6, 1)]

# Where a lead plugs into each part: place and direction in the part's own axes, millimetres. The first one is the one to use.
LID = (0, -1, 0)
CONNECTORS = {
    "battery-small": [((-12, 14, -40.8), (0, 0, -1), "plug")], "battery-medium": [((-12, 50.5, 31), (0, 0, 1), "plug"), ((3, 50.5, 31), (0, 0, 1), "plug")],
    "battery-large": [((-12, 71.7, 31), (0, 0, 1), "plug"), ((3, 71.7, 31), (0, 0, 1), "plug")],
    "computer-basic": [((-20, 8.3, 35.6), (0, 0, 1), "plug"), ((4, 8.3, 35.6), (0, 0, 1), "plug")],
    "computer-standard": [((-23, 12.3, 35.6), (0, 0, 1), "plug"), ((22, 12.3, 35.6), (0, 0, 1), "plug"), ((26, 26.3, 35.6), (0, 0, 1), "plug")],
    "computer-large": [((20, 24.3, 34.6), (0, 0, 1), "plug"), ((-20, 24.3, 34.6), (0, 0, 1), "plug"), ((12, 47.7, 34.6), (0, 0, 1), "plug")],
    "camera-budget": [((8, -41, -16.5), LID, "plug")], "camera-standard": [((0, -89.6, 0), LID, "plug")], "camera-sharp": [((-8, -144, 10), LID, "plug")],
    "camera-radar": [((20, -119, -16), LID, "coax"), ((-70, -119, 24), LID, "plug")],
    "pointing-basic": [((-5, -7.6, 17.5), (0, 0, 1), "plug")], "pointing-standard": [((-24, -66, -24.3), (0, 0, -1), "plug")], "pointing-precise": [((0, -83, -23), (0, 0, -1), "plug")],
    "radio-slow": [((-10, -9.8, -24), LID, "plug")], "radio-standard": [((-14, -15, 33.2), (0, 0, 1), "coax"), ((14, -15, 33.2), (0, 0, 1), "coax")],
    "radio-fast": [((-14, -18, 33.2), (0, 0, 1), "coax"), ((14, -18, 33.2), (0, 0, 1), "coax")],
    "fuel-small": [((0, -8, 10.9), (0, 0, 1), "plug")], "fuel-large": [((0, -8, 10.9), (0, 0, 1), "plug")],
}

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
SAT_JSON = os.environ.get("SAT_JSON") or os.path.join(ROOT, "web", "public", "models", "manifests", "sat.json")


def m3(v):
    return [round(float(x) / 1000, 5) + 0.0 for x in v]


def _mounts(ff):
    T = mounts_of(ff)
    out = []
    for i, s, f, p, _, _, ins, cov, bay in TABLE[ff]:
        m = {"id": i, "slot": s, "accepts": [s], "face": f, "position": m3(p), "quaternion": quat_of(T[i]), "insert": list(ins), "covers": cov, "padM": m3(PAD[s])}
        if bay:
            m["bayM"] = {"min": m3(bay[0]), "max": m3(bay[1])}
        out.append(m)
    return out


def head():
    three = [{**m, "part": {"battery": "battery-medium", "camera": "camera-standard", "computer": "computer-standard", "fuel": "fuel-small", "panels": "panels-medium",
                            "pointing": "pointing-standard", "radio": "radio-standard"}[m["slot"]]} for m in _mounts("3U")]
    return {
        "_note": "Written by assets/blender/satellite (node assets/blender/build.mjs satellite). Do not edit by hand.",
        "schema": 2,
        "conventions": {
            "space": "metres, +y up, origin = body centre, camera end -y, access side +z, cells on -z, wings +x and -x",
            "mount": "frames.<ff>.mounts: place a part's root at the mount (position, quaternion x y z w); the part's +y points out of the mount, its origin is its mounting face",
            "insert": "direction, in the body frame, from which the part comes in: start at the mount plus insert * travel and go to the mount. travelM is per part",
            "covers": "frame nodes that must be off before the part can go in; none = the mount is open to the outside",
            "bayM": "room for a part, in the body frame; 0.5 = open to the outside. A part that does not fit its bay stands proud (proud() in satellite/manifest.ts). Every design that passes the engine's volume check fits",
            "panels": "a pair: wing_px and wing_nx in the file sit at the 3U's socket_panels_1 and _2; put each at its own mount on another frame. files has one entry for the 1U, * is for 3U and 6U",
            "screws": "parts.<id>.screws: nodes at the seat of each screw, local +y along the screw, drive clockwise about +y",
            "rack": "parts.<id>.rackM: w (x), d (z), below and above the origin, lying as on its mount",
            "connectors": "parts.<id>.connectors: where a lead plugs in, in the part's own axes (at, out, kind). The sockets are modelled; the plug that goes in is not",
            "hides": "frame nodes that go when this part is fitted, because it takes their place",
            "hinge": "node.quaternion = rest * setFromAxisAngle(axis, degrees); 0 = stowed = as exported; from..to = share of the 0..1 deploy time in which it moves",
            "fine": "nodes ending in _fine: small metal to hide beyond about a metre",
            "far": "far.glb holds one light body per frame (far_3U) and one light part per catalogue id (far_camera-sharp); wings carry the same hinge nodes",
            "uv0": "metres, 1 unit = 1 m; divide by the material's tile",
            "ao": "COLOR_0, linear grey 0.3..1: occlusion within 14 mm",
        },
        "mounts": three,
        "hinges": HINGES,
        "wheels": {"nodes": ["wheel_x", "wheel_y", "wheel_z", "wheel_s"], "axis": [0, 1, 0]},
        "leds": {"led_power": "led_green", "led_radio": "led_blue"},
    }


def record(file, about, slot, part, frame_ff, only_ff, triangles, draws, bounds, nodes, hides=(), screws=(), why="", **extra):
    doc = json.load(open(SAT_JSON, encoding="utf8")) if os.path.exists(SAT_JSON) else {}
    old = doc if doc.get("schema") == 2 else {}
    frames, parts, far = old.get("frames", {}), old.get("parts", {}), old.get("far", {})
    path = f"models/sat/{file}.glb"
    if frame_ff:
        w, h = HALF[frame_ff]
        frames[frame_ff] = {"file": path, "about": about, "bodyM": m3((2 * w, 2 * h, 100)), "triangles": triangles, "drawCalls": draws,
                            "mounts": _mounts(frame_ff), "covers": [n for n in nodes if n.startswith("cover_")]}
    elif slot:
        lo, hi = bounds["min"], bounds["max"]
        e = parts.get(part, {})
        files = {**e.get("files", {}), (only_ff or "*"): path}
        if only_ff and "file" in e:
            parts[part] = {**e, "files": dict(sorted(files.items()))}
        else:
            ins = {"camera": -lo[1], "radio": -lo[1], "pointing": -lo[1], "panels": 0.03}.get(slot, 0.1)
            parts[part] = {"file": path, "files": dict(sorted(files.items())), "slot": slot, "about": about, "why": why, "triangles": triangles, "drawCalls": draws, "bounds": bounds,
                           "travelM": round(ins + 0.012, 4), "rackM": {"w": round(hi[0] - lo[0], 4), "d": round(hi[2] - lo[2], 4), "below": round(max(0, -lo[1]), 4), "above": round(max(0, hi[1]), 4)},
                           "screws": list(screws), "hides": list(hides), "hinges": [h["node"] for h in HINGES if h["node"] in nodes], "nodes": nodes, **extra}
    else:
        far = {"file": path, "triangles": triangles, "nodes": [n for n in nodes if n.startswith("far_")]}
    write(frames, far, parts)


def write(frames, far, parts):
    for ff, f in frames.items():
        f["mounts"] = _mounts(ff)
    for pid, p in parts.items():
        lo, hi = p["bounds"]["min"], p["bounds"]["max"]
        p["connectors"] = [{"at": m3(a), "out": list(d), "kind": k} for a, d, k in CONNECTORS.get(pid, [])]
        if p["slot"] == "panels":  # one wing lying on its mount: x across, z along the body
            p["rackM"] = {"w": round(hi[2] - lo[2], 4), "d": round(hi[1] - lo[1], 4), "below": 0, "above": round(hi[0] - HALF["3U"][0] / 1000, 4)}
    out = {**head(), "frames": dict(sorted(frames.items())), "far": far, "parts": dict(sorted(parts.items()))}
    os.makedirs(os.path.dirname(SAT_JSON), exist_ok=True)
    with open(SAT_JSON, "w", encoding="utf8", newline="\n") as fh:
        fh.write(json.dumps(out, indent=1) + "\n")


if __name__ == "__main__":  # facts only: mounts, bays, connectors, rack sizes
    d = json.load(open(SAT_JSON, encoding="utf8"))
    write(d["frames"], d["far"], d["parts"])
