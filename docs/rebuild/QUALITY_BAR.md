# Visual quality bar for the game rebuild (amendment A18)

**Status:** binding for every rebuild phase from 2A onwards. Owner decision, 18 Dec 2026.
**Benchmark image:** [`benchmark/quality-benchmark.webp`](benchmark/quality-benchmark.webp). An owner-supplied concept image (AI-generated). It is a reference for this document only: it is never shipped, never copied into `web/` and never shown to players.

## 0. How to use the benchmark

The benchmark shows the **level of finish** the owner expects: physical hardware, cinematic staging, a living orbital world and instrument-grade controls. It is **not a design to imitate**:

- Keep STORMPROOF's own identity: night palette and tokens (`design/tokens.json`: ground #0D1016, brass #C9A15A, lapis #93A6FF, sol #FF5A1F reserved for the Sun and alerts), Big Shoulders Display and IBM Plex, the existing copy (brief §12).
- Do not copy its layout, wordmark, step bar, button styling, panel shapes or composition.
- Do copy its **standard**. At any frame, a viewer should believe the hardware is real, the camera is placed on purpose and the interface reports something that is actually happening.

When a phase finishes, put its screenshots next to the benchmark and ask: *does ours look as finished as this?* If the answer is no, the phase is not done (§6).

## 1. The governing rule: every visual is functional

> Every visual element corresponds to a real implemented interaction or a simulation state. No static illustration stands in for a functional 3D system.

In practice:

1. **The main subject of every 3D scene is a live 3D object** driven by game state: the assembly in the hangar, the rocket on the pad, the satellite in orbit, Earth under it. A painted image of any of these, used where the live object belongs, fails the phase. 2D art is allowed for title backdrops, mission cards, patches, the non-WebGL fallback and texture sources. It is never allowed as a stand-in for a scene the player is meant to operate.
2. **Every number, gauge, badge and countdown** reads from `SimResult`, an `engineAdapter.ts` function, a shipped data file or a `game-balanced` source (`_SHARED.md` §3). Give it a `data-*` hook so the E2E can compare it with the engine.
3. **Every button does something visible and tested** (brief §4.11). No decorative controls. A disabled control states why.
4. **Every animation shows a state change**: a deployment, a launch beat, a day passing, an alert. No idle loops that only fill space (brief §5.5).
5. **Atmosphere is allowed when it is honest.** Haze, lens glare from the real Sun direction, stars, pad lights and the hangar's work lights are staging, not data, and need no source. Anything that looks like a physical effect on the spacecraft (storm halo, density glow, data link line) must be driven by the value it depicts, with the mapping documented.

### 1.1 Benchmark elements: what each maps to here

| Benchmark element | STORMPROOF source | Phase |
|---|---|---|
| Satellite on a workbench, parts with real materials | 2A GLBs on the 2B hangar bench | 2A, 2B |
| Side rack of subsystems, "Install" on a part card | Component rack + inspector; install calls `MissionDesign` store actions | 2B |
| "+20% Power" chip on the part card | Only the engine delta from the "if you equip it" preview (`Build.tsx`/`PartDetail` logic), never a fixed marketing number | 2B |
| "Rotate" control | Rotate CW/CCW + Flip through `parts-visual.json` orientation steps (visual only, labelled so in Engineer) | 2B |
| Launch countdown, checklist with ticks | `launchTimeline.ts` beats; the checklist ticks are the real `SimResult.fit` verdicts | 5 |
| Rocket with plume, smoke and pad lights | 5 rocket/pad GLBs, plume shader, instanced smoke; cinematic, labelled illustrative in Engineer | 5 |
| Earth with clouds, atmosphere rim, city lights | NASA Blue Marble / Black Marble textures (D4), atmosphere shader | 4, 6B |
| Satellite in orbit with deployed wings | The player's actual assembly from `assemblyStore` + 2A assets | 5, 6B |
| Orbit line and "Target area, in 02:14" | Orbit from the engine ground track; countdown from 6A `ObservationOpportunity` windows | 4, 6B, 6C |
| "Kp 7, Geomagnetic storm" badge | Only when a DONKI GST record with Kp ≥ 7 is on the current date; value from `storms.json` | 6B |
| Altitude, data buffer | Timeline altitude; data on board / capacity from the engine | 6B, 6C |
| Capture and Transmit panels | 6C commands, enabled only inside engine windows | 6C |
| Mission progress, time elapsed | Requirement progress from `score.requirements`; mission day from the session cursor | 6B |

### 1.2 Benchmark elements we must NOT reproduce

| Element | Why not |
|---|---|
| "Temp 22 °C" | Thermal is not simulated (brief §0, "does not authorize"). |
| A flaming Sun or flare reaching toward Earth or the spacecraft | Brief §4.8: storm visuals must not look like a literal fireball. The Sun may appear as a light source and glare in its real direction, no more. |
| A fixed "+20%" or any number without an engine source | Rule 2 above. |
| "Mission progress 72%" with no definition | Only if it is a defined engine quantity (for example, requirements met or data delivered vs target), labelled. |
| Real-looking launch vehicles or logos | Fictional, generic vehicles only (P05). |
| A hurricane photo as the observation preview | Observation previews come from GIBS imagery for the scenario's real date and place (credited), or show nothing. |

## 2. Finish standards for 3D assets (Blender-as-code)

These apply to every GLB built from `assets/blender/*.py` in any phase.

**2.1 Materials read as real hardware.** Use the shared PBR library in `assets/blender/family.py`, with one name per real-world material. Minimum set:

| Material | Look | Base colour (linear) / metallic / roughness, starting point |
|---|---|---|
| Machined aluminium (structure, rails) | Bright, faintly brushed, crisp highlights | 0.80 0.81 0.82 / 1.0 / 0.28 |
| Hard-anodised rail | Dark grey, satin | 0.10 0.10 0.11 / 0.6 / 0.42 |
| Black anodised (housings) | Near-black with a soft sheen | 0.03 0.03 0.035 / 0.5 / 0.38 |
| Gold MLI or Kapton foil | Crinkled gold (texture), strong specular | texture / 1.0 / 0.25–0.35 |
| Solar cells | Deep blue cells with silver busbars and grid lines; cover glass shine | texture, 0.02 0.05 0.18 tint / 0.3 / 0.15 |
| PCB | Green or black solder mask, ICs, gold pads | texture / 0.1 / 0.45 |
| Lens glass | Dark, coated, mirror-like with a coloured coating tint | 0.01 0.02 0.04 / 0 / 0.02 + coat |
| White thermal paint, copper, brass, black baffle paint | As in the existing palette | |

No flat mid-grey surfaces on any visible face. Every hero part shows at least two contrasting materials.

**2.2 Edges catch light.** Every hard-surface mesh gets a real bevel (0.3–1 mm, 2 segments) with weighted or hardened normals, so silhouettes and corners pick up highlights from the environment. A raw 90° box edge on a visible part is a defect.

**2.3 Detail at three scales.** Each part reads at three distances:
- **Silhouette** (whole satellite in frame): the subsystem and its tier are obvious.
- **Sub-assembly** (part fills a third of the frame): housings, brackets, hinges, lens rings, wheel housings and board stacks are distinct pieces.
- **Fastener** (inspector close-up): screw heads, connectors, standoffs, cable harness stubs, cell grid, vent holes.

**2.4 Budgets that leave room for detail.** Per part ≤ 8k triangles, full 6U build ≤ 40k, all satellite GLBs ≤ 2.5 MB before meshopt, textures ≤ 1024² (brief §10.3). Use the budget: a hero part at under 1k triangles is usually under-detailed.

**2.5 Review renders use the bench rig, not a flat grey background.** `qa/rebuild/phase2a/render_family.py` (and its successors) renders on a dark stage with a key light, a cool fill, a warm rim, AgX view transform and contact shadows. That matches what the hangar does in the browser. A render that only proves geometry exists is not a review render.

## 3. Finish standards per scene

All of this uses approved dependencies only. Post-processing comes from `three/examples/jsm/postprocessing` (EffectComposer, RenderPass, UnrealBloomPass, SMAAPass, OutputPass). It is part of the `three` package, so no new dependency is needed. Environment lighting is generated in code (`RoomEnvironment` or a custom light-former scene through `PMREMGenerator`). drei `<Environment preset>` stays banned (A8).

### 3.1 Hangar (2B)
- A **workbench stage**: a dark, slightly reflective bench surface (owner texture `tex-workbench-mat` if present), soft contact shadow under the craft, out-of-focus wall backdrop (owner `bg-hangar-wall`) far behind and darkened so the satellite reads first.
- **Three-point light**: a warm key from above front, a cool fill, a rim light that outlines the silhouette; PMREM environment for metal reflections; ACES or AgX tone mapping; sRGB output.
- The satellite fills at least 50% of the canvas height at the default camera. The camera eases between presets (reduced motion = cut).
- Install feedback is physical: the part travels to the socket, seats with a short ease, the socket ring confirms (shape + label, not colour alone), and the latch sound plays if sound is on.
- Bloom only on emissive cues (socket rings, status LEDs), never on the whole frame.

### 3.2 Title and mission select (3)
- A live Earth (placeholder in 3, the real globe from 4) with a satellite crossing; never a static poster as the main view. The poster art is the fallback only.

### 3.3 Orbit planning (4)
- **Earth** = NASA day texture + night lights on the dark side (blended at the terminator by the real date's Sun direction) + a Fresnel atmosphere rim shader + a specular ocean mask, if a NASA mask is available. Clouds only from a NASA layer (credited), never generated.
- **Orbit** = a smooth, anti-aliased line or tube with a direction cue; band rings that read as engineering overlays, not neon.
- Starfield: instanced, subtle, and never brighter than the HUD.

### 3.4 Launch (5)
- Rocket and pad hardware at the same finish level as §2: panel lines, interstage, engine bells, umbilical tower with lights.
- **Plume**: a shader cone with core-to-edge colour falloff and flicker driven by the timeline, plus an instanced smoke and steam system at the pad (soft particles, procedural noise texture built in code). Bloom on the plume core. No strobing (WCAG 2.3.1).
- **Cinematography**: planned shots with framing notes in `launchTimeline.ts`: pad reveal (low angle), countdown (tight), ignition (wide with smoke), tracking shot, staging (side view), fairing release, insertion over Earth, separation and deploy of the player's own satellite. Every cut or move has a reason.
- Dawn or night lighting with warm pad light; the coast backdrop (owner `bg-launch-coast-dawn`) is far background only, never the rocket itself.

### 3.5 Mission control (6B, 6C)
- Full-bleed Earth from Phase 4, the player's satellite in orbit at readable scale (a follow camera that shows it as hardware, with a deployed-wings silhouette), orbit trail, target and Funda markers.
- **HUD as instruments**: glass panels (translucent ground-raised, 1 px brass hairline, no glow-everywhere), one primary action per panel, numbers in IBM Plex Mono with units, icons from one consistent set, Cadet vs Engineer density. Everything on it maps to §1.1.
- Storm treatment: upper-atmosphere halo whose intensity follows the timeline density, a Kp-driven alert strip, magnetic-field hint lines. Data-driven, labelled illustrative in Engineer.
- Capture and Transmit: reticle on the target during a window; a link line to Funda during a contact; both from engine windows.

### 3.6 Debrief (8)
- The player's satellite on a lit plinth (or the re-entry streak), outcome reveal with a deliberate camera move; the figures and cause chain stay engine-true.

## 4. Motion and camera
- Eased camera moves (no linear snaps), 400–900 ms for UI-driven moves, longer only in the launch cinematic.
- One subject in focus per shot. The camera never fights the player's manipulation.
- Reduced motion: cuts and fades, same information (brief §5.5).

## 5. Performance is part of quality
A beautiful scene that stutters fails. Medium quality holds 60 fps on the owner's GPU at 1440×900 (record the machine). Low quality drops bloom, shadows and particle counts first, never the functional content. Report draw calls and triangles from `renderer.info` in every visual phase.

## 6. The quality gate (every visual phase: 2A, 2B, 3, 4, 5, 6B, 6C, 7, 8, 9)

Before the PR:

1. **Benchmark sheet.** `qa/rebuild/<phase>/benchmark-compare.jpg`: the phase's best 1440×900 screenshots next to the matching benchmark crop (the hangar against the left panel, launch against the centre, ops against the right).
2. **Rubric** in the PR body, each row scored 1–5 with a one-line justification and a screenshot path:

   | Row | 5 looks like |
   |---|---|
   | Material fidelity | Every visible surface reads as a real material; bevels catch light |
   | Lighting and depth | Key/fill/rim, reflections, contact shadows, subject separated from background |
   | Composition and camera | Subject fills the frame on purpose; moves are motivated and eased |
   | Living state | The scene visibly reacts to game state (install, beat, day, alert) |
   | HUD clarity | One primary action per panel, clear hierarchy, numbers with units |
   | Functional honesty | Every visual maps to §1.1; nothing from §1.2 |

   **Any row below 4 means the phase is not done.** Fix it, or list it under "Not done" in the final report and ask the owner.
3. **Static-substitute check.** A short note proving the scene's main subject is a live 3D object (component name + the state that drives it).
4. The owner signs off on the sheet in the PR. Agents never mark the owner's review as done.

## 7. Change log
- 2026-12-18: created (A18) from the owner's benchmark; Phase 2A art pass is the first application.
