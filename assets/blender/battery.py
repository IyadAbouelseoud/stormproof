"""Battery family (rebuild Phase 2A): battery-small, battery-medium, battery-large.

Internal bay part (local +Z up, origin on the bay floor). Packs grow in cell count:
small = 2 cells in one row, medium = 4 cells in one row, large = 8 cells in two layers.
The cell count is a visual tier cue, not a capacity model (capacity comes from the catalogue).

Nodes per variant:
  battery-<tier>           root on the bay socket
  battery-<tier>_cells     cylindrical cells (18650-sized) and copper bus bars
  battery-<tier>_bracket   base plate, end brackets and a gold MLI top cover
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common as c  # noqa: E402
import family as fam  # noqa: E402

VERSION = 2  # A18 art pass: kapton bands, BMS board, fasteners
CELL_R = 0.0093
CELL_L = 0.065
BASE_T = 0.003
TIERS = {"battery-small": (2, 1), "battery-medium": (4, 1), "battery-large": (4, 2)}  # (per row, layers)


def build() -> dict:
    c.reset_scene(fps=fam.FPS)
    names = ["cell_sleeve", "copper", "aluminium", "mli_gold", "anodised_black", "steel", "pcb", "kapton", "connector_black"]
    m = {n: fam.mat(n) for n in names}
    variants = {}
    for part_id, (per_row, layers) in TIERS.items():
        root = c.empty(part_id)
        pitch = 2 * CELL_R + 0.0006
        width = per_row * pitch
        height = layers * pitch

        def cells(bm, per_row=per_row, layers=layers, width=width, pitch=pitch):
            for L in range(layers):
                z = BASE_T + CELL_R + L * pitch
                for i in range(per_row):
                    y = -width / 2 + pitch * (i + 0.5)
                    c.add_cylinder(bm, (0, y, z), CELL_R, CELL_L, segments=12, axis="X", mat_index=0)
            for sx in (-1, 1):  # bus bars across the cell ends
                c.add_box(bm, (sx * (CELL_L / 2 + 0.0008), 0, BASE_T + layers * pitch / 2), (0.0012, width - 0.004, layers * pitch - 0.004), mat_index=1)
            for L in range(layers):  # kapton bands around each layer
                z = BASE_T + CELL_R + L * pitch
                for sx in (-1, 1):
                    c.add_box(bm, (sx * CELL_L * 0.12, 0, z), (0.006, width + 0.0008, 2 * CELL_R + 0.0008), mat_index=2)

        c.mesh_object(f"{part_id}_cells", cells, [m["cell_sleeve"], m["copper"], m["kapton"]], parent=root, smooth="auto")

        def bracket(bm, width=width, height=height):
            c.add_box(bm, (0, 0, BASE_T / 2), (CELL_L + 0.012, width + 0.008, BASE_T), mat_index=0)
            for sx in (-1, 1):
                c.add_box(bm, (sx * (CELL_L / 2 + 0.004), 0, BASE_T + height / 2), (0.004, width + 0.008, height), mat_index=0)
            for sx in (-1, 1):  # two gold MLI straps; the cells stay visible between them
                c.add_box(bm, (sx * CELL_L * 0.3, 0, BASE_T + height + 0.001), (0.012, width + 0.006, 0.002), mat_index=1)
            c.add_box(bm, (CELL_L / 2 + 0.0075, 0, BASE_T + 0.006), (0.003, 0.014, 0.008), mat_index=2)  # connector
            c.add_box(bm, (-(CELL_L / 2 + 0.0072), 0, BASE_T + height / 2), (0.0016, width * 0.8, height * 0.7), mat_index=4)  # BMS board
            for sx in (-1, 1):
                for sy in (-1, 1):
                    c.add_screw(bm, (sx * (CELL_L / 2 + 0.004), sy * (width / 2 - 0.002), BASE_T + height), 0.0010, mat_index=3)
                    c.add_screw(bm, (sx * (CELL_L / 2 + 0.0045), sy * (width / 2 + 0.0015), BASE_T), 0.0010, mat_index=3)

        br = c.mesh_object(
            f"{part_id}_bracket", bracket, [m["aluminium"], m["mli_gold"], m["connector_black"], m["steel"], m["pcb"]], parent=root
        )
        c.uv_box_project(br, tile=0.06)
        c.bevel(br, 0.0005)
        variants[part_id] = fam.variant_meta(root, flip=True)
    return fam.export_family("battery", "battery.py", VERSION, variants, names)


if __name__ == "__main__":
    c.write_manifest_entry(build())
