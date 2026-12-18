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

VERSION = 2  # A18 art pass: gold stack connectors, status LED, steel standoff nuts
BOARD = 0.080
BOARD_T = 0.0016
PITCH = 0.015
TIERS = {"computer-basic": 1, "computer-standard": 2, "computer-large": 4}


def build() -> dict:
    c.reset_scene(fps=fam.FPS)
    names = ["pcb", "anodised_black", "gold_plate", "aluminium", "led_status", "steel", "connector_black"]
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
                c.add_box(bm, (0, BOARD / 2 - 0.006, z + 0.003), (0.05, 0.005, 0.005), mat_index=6)  # stack connector
                c.add_box(bm, (0, BOARD / 2 - 0.006, z + 0.0056), (0.046, 0.0032, 0.0004), mat_index=2)  # gold pins
                c.add_box(bm, (-BOARD / 2 + 0.008, -BOARD / 2 + 0.006, z + 0.0013), (0.002, 0.0012, 0.001), mat_index=4)  # status LED
                c.add_box(bm, (BOARD / 2 - 0.012, 0.004, z + 0.0016), (0.010, 0.014, 0.0016), mat_index=1)  # memory

        b = c.mesh_object(
            f"{part_id}_boards", boards, [m["pcb"], m["anodised_black"], m["gold_plate"], m["aluminium"], m["led_status"], m["steel"], m["connector_black"]], parent=root
        )
        c.uv_box_project(b, fit=0.6)

        def standoffs(bm, n=n):
            top = 0.004 + (n - 1) * PITCH
            for sx in (-1, 1):
                for sy in (-1, 1):
                    h = top + 0.006
                    c.add_cylinder(bm, (sx * (BOARD / 2 - 0.004), sy * (BOARD / 2 - 0.004), h / 2), 0.0025, h, segments=6, mat_index=0)
                    c.add_cylinder(bm, (sx * (BOARD / 2 - 0.004), sy * (BOARD / 2 - 0.004), h + 0.0008), 0.0028, 0.0016, segments=6, mat_index=1)  # nut
            if n >= 4:  # heat spreader with fins on the large stack
                z = top + 0.0045
                c.add_box(bm, (0, 0, z), (0.05, 0.05, 0.0015), mat_index=0)
                for i in range(6):
                    c.add_box(bm, (-0.0225 + i * 0.009, 0, z + 0.004), (0.0012, 0.05, 0.007), mat_index=0)

        so = c.mesh_object(f"{part_id}_standoffs", standoffs, [m["aluminium"], m["steel"]], parent=root)
        c.bevel(so, 0.0003)
        variants[part_id] = fam.variant_meta(root, flip=True)
    return fam.export_family("computer", "computer.py", VERSION, variants, names)


if __name__ == "__main__":
    c.write_manifest_entry(build())
