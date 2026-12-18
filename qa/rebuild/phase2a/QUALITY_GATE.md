# Phase 2A quality gate (A18, docs/rebuild/QUALITY_BAR.md §6)

Sheet: `benchmark-compare.jpg`. On the left is the owner's benchmark; its assembly-bay panel is the comparison point for this phase. On the right are our 6U, shell on (top) and open (bottom), rendered on the bench rig from the committed scripts. Hero shots: `hero-6u.jpg`, `hero-6u-open.jpg`, `hero-3u.jpg`. Per family: `blender-<family>.png`. In-browser: `assets3d-*.jpg`.

Scope reminder: Phase 2A ships the **assets** (models, materials, sockets, deploy clips) and the `#assets3d` review route. The hangar stage, contact shadows, install animation and the close-up camera are Phase 2B. Rows that depend on the scene are scored against what 2A can show and marked as such.

| Row | Score | Evidence | What would raise it |
|---|---|---|---|
| Material fidelity | **4** | Space-grade blue cells with silver interconnects and clear-coated glass; gold MLI with stitching on ±Y; brushed and machined aluminium; hard-anodised rails; steel screws; gold SMA and pins; kapton bands; green solder mask; emissive status LED. | Normal maps (cell busbars, MLI crinkle); per-part roughness variation. |
| Lighting and depth | **4** (bench) / 3 (`#assets3d`) | Bench rig: key, fill, rim and softboxes, AgX. In-browser: new three-point `StudioLights` and RoomEnvironment at 0.5. The review grid is still a flat catalogue. | Phase 2B hangar: contact shadow, `bg-hangar-wall`, bloom only on emissive cues. |
| Composition and camera | 3 (2B scope) | Hero 3/4 view reads well. The `#assets3d` route is a grid by design. | 2B: satellite at ≥ 50 % of the canvas, workbench, close-up inspector. |
| Living state | n/a (2B) | Deploy clips work for panels, radio and the star-tracker baffle (e2e: deploy, stow, reduced motion). | 2B: the install animation and the live state of each part. |
| HUD clarity | n/a (2B) | The labels on the 3D canvas are 11 px, and no labels are clipped at 1440. | 2B and later. |
| Functional honesty | **5** | Every 3D part maps 1:1 to one of the 21 catalogue ids, and every slot sits on every frame (tests). There are no static stand-ins: a failed GLB falls back to a basic mesh, labelled, with no illustration. | None. |

Phase 2A acceptance: Material fidelity ≥ 4 and Lighting ≥ 4. Both are met on the bench rig. **Owner sign-off: Iyad, 2026-12-18 ("Signed off, merge").**

Not reproduced from the benchmark, as QUALITY_BAR §1 requires: Temp 22 °C, the flaming Sun, the fixed "+20 % Power", the undefined 72 % progress, rocket logos and the hurricane photo.
