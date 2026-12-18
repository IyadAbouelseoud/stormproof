"""Flight computer family (rebuild Phase 2A): computer-basic, computer-standard, computer-large.

Internal bay part (local +Z up, origin on the bay floor). A PC/104-style board stack that grows in
boards: basic = 1, standard = 2, large = 4 (a visual tier cue; storage comes from the catalogue).
Boards use the owner's Gemini PCB texture.

Nodes per variant:
  computer-<tier>             root on the bay socket
  computer-<tier>_boards      boards, chips and edge connectors
  computer-<tier>_standoffs   corner standoffs (and the heat spreader on the large stack)
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402
import family as fam  # noqa: E402

VERSION = 1
BOARD = 0.080
BOARD_T = 0.0016
PITCH = 0.015
TIERS = {"computer-basic": 1, "computer-standard": 2, "computer-large": 4}


def build() -> dict:
    c.reset_scene(fps=fam.FPS)
    names = ["pcb", "anodised_black", "brass", "aluminium"]
    m = {n: fam.mat(n) for n in names}
    variants = {}
    for part_id, n in TIERS.items():
        root = c.empty(part_id)

        def boards(bm, n=n):
            for k in range(n):
                z = 0.004 + k * PITCH
                c.add_box(bm, (0, 0, z), (BOARD, BOARD, BOARD_T), mat_index=0)
                # processor + memory chips, offset per board so the stack does not look cloned
                off = 0.008 * (1 if k % 2 else -1)
                c.add_box(bm, (off, off, z + 0.0018), (0.018, 0.018, 0.002), mat_index=1)
                c.add_box(bm, (-off * 2, 0.02, z + 0.0014), (0.012, 0.008, 0.0012), mat_index=1)
                c.add_box(bm, (0.02, -off * 2, z + 0.0014), (0.008, 0.012, 0.0012), mat_index=1)
                c.add_box(bm, (0, BOARD / 2 - 0.006, z + 0.003), (0.05, 0.005, 0.005), mat_index=2)  # stack connector

        b = c.mesh_object(f"{part_id}_boards", boards, [m["pcb"], m["anodised_black"], m["brass"]], parent=root)
        c.uv_box_project(b, fit=0.6)

        def standoffs(bm, n=n):
            top = 0.004 + (n - 1) * PITCH
            for sx in (-1, 1):
                for sy in (-1, 1):
                    h = top + 0.006
                    c.add_cylinder(bm, (sx * (BOARD / 2 - 0.004), sy * (BOARD / 2 - 0.004), h / 2), 0.0025, h, segments=8, mat_index=0)
            if n >= 4:  # heat spreader with fins on the large stack
                z = top + 0.0045
                c.add_box(bm, (0, 0, z), (0.05, 0.05, 0.0015), mat_index=0)
                for i in range(6):
                    c.add_box(bm, (-0.0225 + i * 0.009, 0, z + 0.004), (0.0012, 0.05, 0.007), mat_index=0)

        c.mesh_object(f"{part_id}_standoffs", standoffs, [m["aluminium"]], parent=root)
        variants[part_id] = fam.variant_meta(root, flip=True)
    return fam.export_family("computer", "computer.py", VERSION, variants, names)


if __name__ == "__main__":
    c.write_manifest_entry(build())
