"""CubeSat frames for the rebuild hangar (Phase 2A): 1U, 3U and 6U.

Outputs web/public/models/satellite/frames/frame-{1u,3u,6u}.glb, one manifest entry each.

Nodes per file (stable names, glTF Y-up after export):
  frame_<ff>          root, origin at the geometric centre of the envelope
  structure           four corner rails, corner standoffs, end plates, U-boundary ribs, screw heads
  shell               removable outer side panels (one per U per face), hidden in the hide-shell view
  socket_<slot>_<n>   mounting points (empties). Extras: slot, accepts (comma-separated families), face.

Envelopes follow the CubeSat Design Specification (CDS rev 14): 1U 100 x 100 x 113.5 mm,
3U 100 x 100 x 340.5 mm, 6U 226.3 x 100 x 366 mm, 8.5 mm square rails. The internal layout (where
the bays sit) is a game layout for readability, not a mechanical design.

Socket frame convention (shared with every component script): the part's local +Y (glTF) is the
outward normal of the mounting face; on side faces local -Z (glTF) runs along the satellite's long
axis. Internal bays use the frame's own axes (local +Y up). Faces are named in glTF axes:
+y zenith (top), -y nadir (bottom), +x / -x sides, +z front, -z back, internal.

Run with `node assets/blender/build.mjs` (never export by hand).
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402
import family as fam  # noqa: E402

VERSION = 2  # A18 art pass: machined shell panels, MLI fields, fasteners, PBR library
RAIL = 0.0085
STANDOFF = 0.002  # corner standoff height at each rail end
SHELL_INSET = 0.0015  # shell panel outer face sits this far inside the rail outer faces
SHELL_T = 0.002
FIELD_DEPTH = 0.0009  # shell panel field recess below the rim
PLATE_T = 0.004

# Blender dims (X, Y, Z), Z = long axis. CDS envelopes.
FRAMES = {
    "1u": {"dims": (0.100, 0.100, 0.1135), "units_z": 1, "cols_x": 1},
    "3u": {"dims": (0.100, 0.100, 0.3405), "units_z": 3, "cols_x": 1},
    "6u": {"dims": (0.2263, 0.100, 0.366), "units_z": 3, "cols_x": 2},
}

# wing hinge placement on the side faces (shared with panels.py: the wing is WING_W wide)
WING_W = 0.080
WING_L = 0.095


def socket_layout(ff: str, W: float, D: float, H: float) -> list[dict]:
    """Socket positions in Blender axes. Rotations map the part's local +Z onto the face normal."""
    top, bottom = H / 2, -H / 2
    up = (0, 0, 1)
    rot_nadir = c.orient((0, 0, -1), (0, 1, 0))
    rot_zenith = (0.0, 0.0, 0.0)
    rot_px = c.orient((1, 0, 0), up)
    rot_nx = c.orient((-1, 0, 0), up)
    rot_front = c.orient((0, -1, 0), up)  # Blender -Y = glTF +z
    rot_back = c.orient((0, 1, 0), up)  # Blender +Y = glTF -z
    wing_z = top - 0.012 - WING_L / 2
    hinge_y = D / 2 - RAIL  # hinge on the rail's inner edge
    col = W / 4 if ff == "6u" else 0.0  # 6U: two columns of bays
    bays = {
        "1u": {"battery": (0, 0, -0.022), "computer": (0, 0, 0.012), "fuel_z": -0.012, "point_z": top - 0.03, "radio": (0, 0)},
        "3u": {"battery": (0, 0, -0.03), "computer": (0, 0, 0.055), "fuel_z": -0.07, "point_z": top - 0.035, "radio": (0, 0)},
        "6u": {"battery": (col, 0, -0.02), "computer": (-col, 0, -0.02), "fuel_z": -0.09, "point_z": top - 0.04, "radio": (col, 0)},
    }[ff]
    fuel_x = col if ff == "6u" else 0.0
    point_x = -col if ff == "6u" else 0.0
    return [
        {"name": "socket_camera_1", "slot": "camera", "accepts": ["camera"], "face": "-y", "loc": (0, 0, bottom), "rot": rot_nadir},
        {"name": "socket_panels_1", "slot": "panels", "accepts": ["panels"], "face": "+x", "loc": (W / 2, hinge_y, wing_z), "rot": rot_px},
        {"name": "socket_panels_2", "slot": "panels", "accepts": ["panels"], "face": "-x", "loc": (-W / 2, -hinge_y, wing_z), "rot": rot_nx},
        {"name": "socket_radio_1", "slot": "radio", "accepts": ["radio"], "face": "+y", "loc": (*bays["radio"], top), "rot": rot_zenith},
        {"name": "socket_pointing_1", "slot": "pointing", "accepts": ["pointing"], "face": "+z", "loc": (point_x, -D / 2, bays["point_z"]), "rot": rot_front},
        {"name": "socket_fuel_1", "slot": "fuel", "accepts": ["fuel"], "face": "-z", "loc": (fuel_x, D / 2, bays["fuel_z"]), "rot": rot_back},
        {"name": "socket_battery_1", "slot": "battery", "accepts": ["battery"], "face": "internal", "loc": bays["battery"], "rot": rot_zenith},
        {"name": "socket_computer_1", "slot": "computer", "accepts": ["computer"], "face": "internal", "loc": bays["computer"], "rot": rot_zenith},
    ]


def _face_panel(bm, axis: str, sign: int, outer: float, center_uv, size_uv, field_mat: int) -> None:
    """One machined shell panel on an X or Y face: a raised rim flush with `outer`, a field recessed
    by FIELD_DEPTH, and a socket-head screw in each corner of the rim (A18 detail at three scales)."""
    (cu, cz), (su, sz) = center_uv, size_uv
    rim = 0.0042

    def box(u, z, du, dz, t0, t1, mat):
        n0, n1 = sorted((sign * t0, sign * t1))
        nc, nd = (n0 + n1) / 2, n1 - n0
        if axis == "X":
            c.add_box(bm, (nc, u, z), (nd, du, dz), mat_index=mat)
        else:
            c.add_box(bm, (u, nc, z), (du, nd, dz), mat_index=mat)

    back = outer - SHELL_T
    box(cu, cz, su - 2 * rim + 0.0004, sz - 2 * rim + 0.0004, back, outer - FIELD_DEPTH, field_mat)  # field
    for k in (-1, 1):  # rim: long sides then short sides
        box(cu + k * (su / 2 - rim / 2), cz, rim, sz, back, outer, 0)
        box(cu, cz + k * (sz / 2 - rim / 2), su - 2 * rim, rim, back, outer, 0)
    for ku in (-1, 1):
        for kz in (-1, 1):
            u, z = cu + ku * (su / 2 - rim / 2), cz + kz * (sz / 2 - rim / 2)
            pos = (sign * outer, u, z) if axis == "X" else (u, sign * outer, z)
            c.add_screw(bm, pos, 0.0011, axis=axis, sign=sign, mat_index=2)


def build_frame(ff: str) -> dict:
    spec = FRAMES[ff]
    W, D, H = spec["dims"]
    nz, ncols = spec["units_z"], spec["cols_x"]
    c.reset_scene(fps=24)
    mats = {n: fam.mat(n) for n in ("aluminium", "hard_anodised", "steel", "brushed_aluminium", "mli_gold")}

    root = c.empty(f"frame_{ff}")

    def structure(bm):
        # material slots: 0 hard-anodised rails, 1 brushed end plates, 2 steel, 3 machined aluminium
        rail_h = H - 2 * STANDOFF
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = sx * (W / 2 - RAIL / 2), sy * (D / 2 - RAIL / 2)
                c.add_box(bm, (x, y, 0), (RAIL, RAIL, rail_h), mat_index=0)
                for sz in (-1, 1):  # corner standoffs (rail feet)
                    c.add_cylinder(bm, (x, y, sz * (H / 2 - STANDOFF / 2)), 0.0028, STANDOFF, segments=12, mat_index=3)
                if sx == sy:  # separation-switch plungers on two diagonal -Z rail feet (CDS deployment switches)
                    c.add_cylinder(bm, (x, y, -H / 2 - 0.0008), 0.0013, 0.0016, segments=8, mat_index=2)
        # end plates (brushed aluminium), inset between the rails, with a screw ring
        for sz in (-1, 1):
            zc = sz * (rail_h / 2 - PLATE_T / 2)
            c.add_box(bm, (0, 0, zc), (W - 0.006, D - 0.006, PLATE_T), mat_index=1)
            face = sz * rail_h / 2
            px, py = W / 2 - RAIL - 0.005, D / 2 - RAIL - 0.005
            nx = 3 if ncols == 2 else 2
            for i in range(nx):
                for sy in (-1, 1):
                    x = -px + i * (2 * px / (nx - 1))
                    c.add_screw(bm, (x, sy * py, face), 0.0013, axis="Z", sign=sz, mat_index=2)
            for sx in (-1, 1):
                c.add_screw(bm, (sx * px, 0, face), 0.0013, axis="Z", sign=sz, mat_index=2)
        # ribs on every U boundary (four bars around the perimeter) so the U count reads from afar
        u = rail_h / nz
        for k in range(1, nz):
            z = -rail_h / 2 + k * u
            for sx in (-1, 1):
                c.add_box(bm, (sx * (W / 2 - RAIL / 2), 0, z), (RAIL * 0.8, D - 2 * RAIL, 0.004), mat_index=3)
            for sy in (-1, 1):
                c.add_box(bm, (0, sy * (D / 2 - RAIL / 2), z), (W - 2 * RAIL, RAIL * 0.8, 0.004), mat_index=3)
        # 6U: the middle column rail on the two wide faces
        if ncols == 2:
            for sy in (-1, 1):
                c.add_box(bm, (0, sy * (D / 2 - RAIL / 2), 0), (0.006, RAIL * 0.8, rail_h - 0.01), mat_index=3)

    structure_obj = c.mesh_object(
        "structure", structure, [mats["hard_anodised"], mats["brushed_aluminium"], mats["steel"], mats["aluminium"]], parent=root
    )
    c.uv_box_project(structure_obj, tile=0.12)
    c.bevel(structure_obj, 0.0007)

    def shell(bm):
        # material slots: 0 brushed aluminium rim/field, 1 gold MLI field, 2 steel screws
        rail_h = H - 2 * STANDOFF - 2 * PLATE_T
        u = rail_h / nz
        gap = 0.003
        for k in range(nz):
            z = -rail_h / 2 + (k + 0.5) * u
            # +/-X faces (wing faces): one aluminium panel per U
            for sx in (-1, 1):
                _face_panel(bm, "X", sx, W / 2 - SHELL_INSET, (0, z), (D - 2 * RAIL - gap, u - gap), field_mat=0)
            # +/-Y faces: one panel per U per column, gold MLI field
            cw = (W - 2 * RAIL) / ncols
            for j in range(ncols):
                x = -W / 2 + RAIL + (j + 0.5) * cw
                for sy in (-1, 1):
                    _face_panel(bm, "Y", sy, D / 2 - SHELL_INSET, (x, z), (cw - gap, u - gap), field_mat=1)

    shell_obj = c.mesh_object("shell", shell, [mats["brushed_aluminium"], mats["mli_gold"], mats["steel"]], parent=root)
    c.uv_box_project(shell_obj, tile=0.09)
    c.bevel(shell_obj, 0.0005)

    sockets = socket_layout(ff, W, D, H)
    for s in sockets:
        c.socket(s["name"], s["slot"], s["accepts"], s["face"], s["loc"], s["rot"], root)

    rel = f"satellite/frames/frame-{ff}.glb"
    bounds = c.bounds_m([structure_obj, shell_obj])
    c.export_glb(rel, extras=True, image_format="JPEG", image_quality=82)
    return {
        "id": f"frame-{ff}",
        "file": rel,
        "kind": "frame",
        "compress": "meshopt",
        "formFactor": ff.upper(),
        "nodes": [f"frame_{ff}", "structure", "shell", *[s["name"] for s in sockets]],
        "shellNode": "shell",
        "boundsM": bounds,
        "envelopeM": [W, H, D],  # glTF x, y, z sizes
        "clips": [],
        "provenance": "blender-script",
        "script": "assets/blender/frames.py",
        "version": VERSION,
        "materials": sorted(mats),
        "textures": fam.texture_records(list(mats)),
    }


if __name__ == "__main__":
    entries = [build_frame(ff) for ff in ("1u", "3u", "6u")]
    c.write_manifest_entry({"entries": entries})
