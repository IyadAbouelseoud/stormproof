# Phase 2B quality gate (A18, docs/rebuild/QUALITY_BAR.md §6)

Sheet: `benchmark-compare.jpg`.
- **Left:** the owner's benchmark, assembly-bay panel crop.
- **Right:** our hangar at 1440×900. Start view top left, deployed top right, a part in hand with the "if you equip it" preview bottom left, the inspector close-up with the shell hidden bottom right.

Shots in this folder:

| Shot | What it shows |
|---|---|
| `hangar-1440-en-start.jpg` | default view |
| `hangar-1440-en-deployed.jpg` | deploy test |
| `hangar-1440-en-drag.jpg` | part in hand, valid mount lit |
| `hangar-1440-en-inspector.jpg` | close-up, shell hidden, flip |
| `hangar-1440-en-exploded.jpg` | exploded view |
| `hangar-1440-en-blocked.jpg` | empty mounts → Launch blocked |
| `hangar-1440-ar-start.jpg` | Arabic, RTL |
| `hangar-390-en-start.jpg` | phone |
| `hangar-390-en-holding.jpg` | phone, part in hand |

The test also writes extra shots to `shots/`, which is git-ignored.

## Rubric

| Row | Score | Evidence | What would raise it |
|---|---|---|---|
| Material fidelity | **4** | The 2A materials sit in a real stage: gold MLI with crinkle, blue cells with interconnects, green PCBs, brushed rails, steel bench with the owner's `tex-workbench-mat`. AgX tone mapping. (`start`, `inspector`, `exploded`) | Normal maps on MLI and cells; dust or roughness variation. The Fast Radio's white top reads over-bright under bloom (`drag`, rack thumbnail). |
| Lighting and depth | **4** | `StudioLights` key/fill/rim plus PMREM, contact shadow under the craft, darkened `bg-hangar-wall` far behind with fog, vignette. Bloom only on emissive cues (valid-mount ring, LEDs) and off on low quality. The craft separates from the wall. (`start`, `deployed`) | Soft area-light reflections on the bench; a stronger rim on the shadow side. |
| Composition and camera | **4** | The camera fits the free stage area between the HUD panels (view offset), and the satellite fills about 54% of the stage height at the default ¾ view. Presets and the part close-up ease, and cut under reduced motion. The camera refits when the phone inspector opens. (`start`, `inspector`, `390-en-start`) | A slower establishing move on first open; per-frame (1U/3U) framing tweaks. |
| Living state | **4** | Install seats with a drop animation and latch sound. Refusals shake and toast with the reason. The valid mount pulses and the others dim. Deploy swings the wings and antenna, exploded view pulls parts apart, and hide-shell opens the frame. The Build check and the Radio slot badge update live from the engine. (`drag`, `deployed`, `exploded`, `blocked`) | Power-on LEDs tied to the power margin; a reaction when a goal flips. |
| HUD clarity | **4** | One primary action per panel: rack = pick, inspector = install or remove, toolbar = view tools. Numbers carry units (kg, W, USD, Wh, MB per pass). "If you equip it" shows the score change, goal breaks and gauge deltas. The fit status is one line. EN/AR mirrored. WCAG 2.2 AA check: 5 fails found and fixed, axe clean (`WCAG.md`). | Mobile: the rack's third card is half visible (it scrolls; a fade cue would help). |
| Functional honesty | **5** | Every part maps 1:1 to a catalogue ID and `MissionDesign`. The A11 mirror proves installed = design = rendered after every action (E2E, 203 checks). Rotate and flip are visual only and say so. Empty mounts block Launch (rule G1, game-balanced, `content/assembly/RULES.md`). Nothing from §1.2: no fixed "+20% Power", no fake temperature, no undefined progress bar. | None. |

Every row scores 4 or more. **Owner sign-off: pending (Iyad, in the PR).** Agents never mark this done.

## Static-substitute check

The main subject is a live 3D object, not a picture:
- `HangarWorld.tsx` renders `PartOnSocket` meshes from the GLB library for every slot in `useAssembly().doc.installed` (the assembly store), on the frame node for `doc.formFactor`.
- `useHangarFeed().rendered` records the node actually on screen, and the accessible mirror (`data-rendered`) shows it. The E2E compares it with the store and with `MissionDesign` after every action.
- Rack thumbnails are a second live render of the same GLBs (rack scene pass), not images.

## Performance

Machine: Intel Core Ultra 7 155H, Intel Arc iGPU (ANGLE D3D11), Chromium 159, headed, 1440×900.

| Quality | Draw calls | Triangles | Geometries | Textures | Orbit avg | Orbit fps | p95 |
|---|---|---|---|---|---|---|---|
| medium | 111 | 25,816 | 75 | 26 | 11.4 ms | 87 | 25 ms |
| high | 111 | 25,816 | 75 | 26 | 11.3 ms | 88 | 25 ms |

Medium holds 60 fps (gate: average ≤ 17.5 ms).

One earlier run, made while other test jobs were running on the machine, measured 18.9 ms. It is disclosed here. The four runs on an idle machine measured 11–13 ms.

The p95 of 25 ms means occasional hitches while dragging the orbit. The demand frameloop renders 0 frames when idle.

Lazy chunk: HangarScene about 158 KB JS (47.5 KB gzip) plus 20 KB CSS. The main chunk gains only the gate and the status mirror.
