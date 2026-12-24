Status: done

# For whoever builds the hangar next: what the satellite's models offer

Everything here comes from `web/public/models/manifests/sat.json` (metres). Read it through `web/src/game/satellite/manifest.ts`; do not copy numbers. If a model changes, `assets/blender/satellite/_layout.py` rewrites the facts.

## The API
- `<Satellite parts formFactor open deploy ghost power ... />`: the whole satellite. Extra props for a bench:
  - `apart={['battery']}` keeps those slots as their own objects, so `shown_<slot>` can be moved or hidden. Everything else is gathered into few draws.
  - `off={['cover_z']}` takes single covers off; `open` takes all off.
  - `tapes={false}` keeps the tape antennas rolled in, since the fixture is under them.
  - `closed` neither loads nor draws the inside. Only for a satellite nobody opens.
  - `onNodes(nodes, manifest)` gives every named node. It runs again after each rebuild, so take the nodes from it every time.
  - `drive={ref}` moves the hinges without a render.
- `<PartObject id="battery-medium" ff="6U" side="px" onReady />`: one loose part. Origin = mounting face, +y = out of the mount. A pair of panels is two objects, `side="px"` and `side="nx"`.
- `preloadSatellite(parts, { ff })` before a scene shows them. `mountOf(m, ff, slot, n)`, `proud(m, ff, id)`, `overflow(m, ff, id)`.

## Seating a part
1. Take off the frame nodes in the mount's `covers`.
2. Start at `position + insert * travelM`, with the mount's `quaternion`; move to `position`. On the 6U every part slides that whole way without cutting into the frame or its leads, and no two seated parts touch: `assets/blender/satellite/_check.py` sweeps it, so run it after moving a model. The 1U and 3U are not swept.
3. Drive the nodes in `screws`: each sits at its seat, local +y along the screw, clockwise about +y. Screws of an empty mount are not there: they come with the part.
4. `padM` is the outline for a glow, x and z of the mount.
5. If `proud()` is above 0 the part stands out by that much. This happens only on 1U and 3U, in designs the volume check refuses. No design on a 1U or 3U passes that check; 6U takes every part.
6. A part's `hides` lists frame nodes to hide while it is fitted (the radar takes the payload plate).

## Mounts
| Frame | Mount | Comes in from | Covers off first |
|---|---|---|---|
| 1U | `socket_battery_1` | +z | `cover_z` |
| 1U | `socket_camera_1` | -y | none |
| 1U | `socket_computer_1` | +z | `cover_z` |
| 1U | `socket_fuel_1` | -z | none |
| 1U | `socket_panels_1` | +x | none |
| 1U | `socket_panels_2` | -x | none |
| 1U | `socket_pointing_1` | +z | `cover_z` |
| 1U | `socket_radio_1` | +y | none |
| 3U | `socket_battery_1` | +z | `cover_z` |
| 3U | `socket_camera_1` | -y | none |
| 3U | `socket_computer_1` | +z | `cover_z` |
| 3U | `socket_fuel_1` | +z | `cover_z` |
| 3U | `socket_panels_1` | +x | none |
| 3U | `socket_panels_2` | -x | none |
| 3U | `socket_pointing_1` | +z | `cover_z` |
| 3U | `socket_radio_1` | +y | none |
| 6U | `socket_battery_1` | +z | `cover_battery` |
| 6U | `socket_camera_1` | -y | none |
| 6U | `socket_computer_1` | +z | `cover_z` |
| 6U | `socket_fuel_1` | +z | `cover_battery` |
| 6U | `socket_panels_1` | +x | none |
| 6U | `socket_panels_2` | -x | none |
| 6U | `socket_pointing_1` | +z | `cover_z` |
| 6U | `socket_radio_1` | +y | none |

Panels: `socket_panels_1` is +x, `socket_panels_2` is -x.

## Parts
Rack = width x depth in mm, lying as on its mount; below/above = how far it reaches under and over its mounting face.

| Part | Travel mm | Screws | Rack mm | Below / above mm | Connectors (first one is the one to use) | Moving nodes |
|---|---|---|---|---|---|---|
| `battery-large` | 112 | 4: `battery_screw_1`... | 77 x 73 | 4 / 74 | plug out +z; plug out +z | - |
| `battery-medium` | 112 | 4: `battery_screw_1`... | 77 x 73 | 4 / 52 | plug out +z; plug out +z | - |
| `battery-small` | 112 | 4: `battery_screw_1`... | 77 x 75 | 4 / 28 | plug out -z | - |
| `camera-budget` | 55 | 4: `screw_1`... | 84 x 84 | 43 / 9 | plug out -y | - |
| `camera-radar` | 138 | 8: `camera_screw_1`... | 212 x 98 | 126 / 27 | coax out -y; plug out -y | `radar_nz_inner`, `radar_nz_outer`, `radar_pz_inner`, `radar_pz_outer` |
| `camera-sharp` | 158 | 4: `screw_1`... | 86 x 86 | 146 / 34 | plug out -y | - |
| `camera-standard` | 102 | 4: `screw_1`... | 84 x 84 | 90 / 13 | plug out -y | - |
| `computer-basic` | 112 | 4: `computer_screw_1`... | 90 x 80 | 0 / 11 | plug out +z; plug out +z | - |
| `computer-large` | 112 | 4: `computer_screw_1`... | 90 x 86 | 0 / 50 | plug out +z; plug out +z; plug out +z | - |
| `computer-standard` | 112 | 4: `computer_screw_1`... | 90 x 80 | 0 / 29 | plug out +z; plug out +z; plug out +z | - |
| `fuel-large` | 112 | 4: `fuel_screw_1`... | 85 x 74 | 70 / 6 | plug out +z | - |
| `fuel-small` | 112 | 4: `fuel_screw_1`... | 73 x 34 | 59 / 6 | plug out +z | - |
| `panels-large` | 42 | none, hinge blocks clip on | 99 x 316 | 0 / 7 | none | `wing_px_inner`, `wing_px_outer`, `wing_nx_inner`, `wing_nx_outer` |
| `panels-medium` | 42 | none, hinge blocks clip on | 99 x 316 | 0 / 7 | none | `wing_px_inner`, `wing_nx_inner` |
| `panels-small` | 42 | none, hinge blocks clip on | 82 x 316 | 0 / 6 | none | - |
| `pointing-basic` | 43 | 4: `pointing_screw_1`... | 81 x 52 | 31 / 1 | plug out +z | - |
| `pointing-precise` | 102 | 4: `pointing_screw_1`... | 81 x 64 | 90 / 5 | plug out -z | - |
| `pointing-standard` | 94 | 4: `pointing_screw_1`... | 81 x 53 | 82 / 1 | plug out -z | - |
| `radio-fast` | 42 | 4: `radio_screw_1`... | 82 x 82 | 30 / 19 | coax out +z; coax out +z | - |
| `radio-slow` | 24 | 4: `radio_screw_1`... | 82 x 82 | 12 / 8 | plug out -y | `antenna_1`, `antenna_1_tip`, `antenna_2`, `antenna_2_tip`, `antenna_3`, `antenna_3_tip`, `antenna_4`, `antenna_4_tip` |
| `radio-standard` | 36 | 4: `radio_screw_1`... | 82 x 82 | 24 / 6 | coax out +z; coax out +z | `antenna_1`, `antenna_1_tip`, `antenna_2`, `antenna_2_tip` |

`parts.<id>.connectors` has the place (`at`) and direction (`out`) in the part's own axes. The sockets on the parts are modelled. The loose plug and its lead are not: the bench must draw them. The frames have fixed lead ends (white with a black plug) that end beside each bay, next to the web, and stay there with the bay empty.

## Wear on fit
The models are new and carry no fitting wear, and there is no switch for it. Suggestions if the bench adds it, as a decal or a colour change on the part's own nodes:

- camera: bright rubs round the four flange screws; glass and hood stay clean.
- panels: rub marks on the hinge blocks and at the hold-down.
- battery: scuffed base rails; keep the foil and the straps untouched.
- radio: bright rubs at the four corner screws.
- computer: bright rings under the standoffs only, never on the board.
- pointing: rubs on the plate edge that slides past the cover opening.
- fuel: rubs under the bracket feet; tank and foil stay clean.

## Looking at it
`sh qa/play/serve.sh sat 3025`, then `sh qa/play/turn.sh gpu node qa/play/sat.mjs 3025 parts,missing,six,close`. In QA and dev builds `window.__sat({...props, loose:[{id, at, turn, side}]})` replaces whatever satellite is on screen.

## The work at the bench
The whole build is done by hand: seven mounts, every catalogue part, three frames, undo and redo of whole steps.
- **Files** (`web/src/game/scenes/hangar/`): `corner.ts` says what may happen (pure), `store.ts` writes every change into the design and keeps the draft (`sp-v2-bench`), `numbers.ts` runs the engine's own checks on what is fitted so far, `Bench.tsx` moves everything, `Tray.tsx` cuts the foam for one slot's parts, `lead.ts` bends the lead, `Hud.tsx` holds words and keys.
- **Rule**: the design is the truth. An empty mount keeps the design's last id, blocks the power-on test and so blocks leaving.
- **Order**: Power's five parts, then the camera (Science), then the radio (Orbit), then the device lies on the table for the test and the Lead's sign-off. The satellite turns over for the radio.
- **Pace**: parts go in at 60 % of the time from the third on. The radar is 4 kg, stops half way, and has eight screws.
- **Margins** show a dash until all seven parts are in: before that the figure would only flatter.
- **Two builds that pass**, reached by acts in `web/test/hangar-corner.test.ts`: Angola with the standard camera and precise pointing; Jeddah with the radar in a 6U. The Jeddah one still misses the revisit goal (8.2 days against 5) and, on the 2019 forecast at 500 km, the disposal check. Both are matters for the orbit, and the bench says so.
- **1U and 3U** never pass the volume check with seven parts. The power-on test refuses and names the part to change.
- **Play it**: `sh qa/play/turn.sh gpu node qa/play/bench.mjs --way drag|tap|key|mix --size 390x844 --link "mission=jeddah-flood&mode=engineer&crew=1&lang=ar"`; the sheet lands in `qa/play/shots/bench/`.
- **Checked on the joined build**: whole missions by script from title to debrief, both missions, Cadet and Engineer, alone and as a crew of four, by mouse, touch at 390 x 844 and keyboard alone, in English and Arabic, with reloads and with reduced motion: 0 faults, 0 page errors. Jeddah was also built by hand.
- **Frame times**, 1440 x 900 at the screen's own pace, median / 95th: High 16.7 / 16.8 ms (it was 25.1), Medium 8.4 / 16.7 ms. High sits on the budget with nothing to spare. Contact shadows skip see-through things indoors (`look/LookRig.tsx`); that is what brought it down.
- **Not verified**: no person has built one yet, nobody has heard it, no real phone.
- **Arabic to check**: حل وسط, ارفع يديك, المرحّل الرئيسي, تنقصه مكونات.
- **Left**: `planFrameChange` never sends a part back today, so that line is written but not seen. The old bench (`game/assembly/Hangar*`) is still imported by `scenes/HangarScene.tsx` and one test. The bench uses the existing cues; the lead has no sound of its own.
