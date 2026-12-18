# Hangar assembly rules (rebuild Phase 2B)

These are the 3D hangar's game rules. They are not flight-certified engineering. The engine stays authoritative for mass, volume, power, energy, cost, data, comms, rocket fit, launch window and disposal (brief §4.5, §6.3). None of the rules below changes an engine value: the engine only ever sees the catalogue part IDs and the form factor in `MissionDesign`.

Code: `web/src/game/assembly/AssemblyValidator.ts` (pure, unit-tested in `web/test/hangar-validator.test.ts`). State: `web/src/game/state/assemblyStore.ts` (`web/test/hangar-store.test.ts`). Each numeric rule has a `game-balanced` row in `content/sources.csv`.

| Id | Rule | Player message | Status |
|---|---|---|---|
| R1 | A socket accepts only the part families in its `accepts` list (`sockets.json`). | `hangar.socket_wrong` | game-balanced (visual mapping, generated from the 2A frame GLBs) |
| R2 | One part per slot. A filled socket must be emptied first; the message offers a one-click "Remove part" for the occupant (owner decision 2026-12-18). | `hangar.socket_blocked` | game-balanced |
| R3 | Deployment clearance: a wing's or antenna's swept envelope (`clearanceEnvelope`, a swept AABB of the hinge motion) must not overlap the stowed bounds of another **externally mounted** part by more than 1 mm on every axis. Internal bay parts sit inside the structure and are bounded by the engine's volume check instead. An install or rotation that would clash is refused and names the parts. | `hangar.deploy_blocked` + `hangar.deploy_clash` | game-balanced (`hangar-clearance-eps`, 1 mm) |
| R4 | Orientation steps and flip come from `parts-visual.json`. They are visual placement only and do not change the simulation (said in the Engineer inspector). | `hangar.visual_only` | game-balanced (no attitude model) |
| R5 | Changing the frame keeps compatible installs. A part whose deployment would clash is turned to the first clear step; a part with no clear step returns to the rack with a toast. | `hangar.frame_kept`, `hangar.frame_returned` | game-balanced |
| G1 | An empty socket ("not installed") blocks launch. The engine needs a part in every slot, so the design keeps the previous ID while the socket is empty; launch stays blocked until a part is installed again. | `hangar.not_installed`, `hangar.launch_blocked` | game-balanced |

## Verified properties (tests)
- **No catalogue design is made unbuildable by geometry.** All 5,832 combinations (3 frames × every tier in each of the 7 slots) have a clash-free orientation (`initialDoc`). R3 can never block a design the engine accepts in a way that changes an outcome. That is the phase's stop condition.
- **With the shipped 2A assets, R3 never fires in play.** The socket layout keeps every sweep clear in every orientation of every external part, in all three frames. R3 and the return-to-rack branch of R5 are exercised by synthetic geometry in the unit tests. They stay in force for future assets.
- **Disclosed layout limit:** in the 1U frame the large computer's board stack (6.1 cm) is taller than the 1U internal bay, so it shows through the top panel. The engine already fails every 1U design on volume: the bus takes 0.3 U of 1 U and the smallest camera needs 1 U. The build check shows that verdict. The internal bay layout is game-balanced (2A disclosed limit).
