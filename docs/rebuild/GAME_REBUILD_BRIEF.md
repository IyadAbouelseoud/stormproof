# STORMPROOF — Game Rebuild: Product, UX, Copy & Claude Execution Brief

**Document type:** single source of execution truth for the rebuild  
**Prepared:** 18 December 2026  
**Repository:** `IyadAbouelseoud/stormproof`  
**Audited branch / tree commit:** `main` / `5b24d0eb0726a271abc138528cf66b4fd86f6eba`  
**Live URL:** https://iyadabouelseoud.github.io/stormproof/  
**Primary instruction:** rebuild the player experience into a real-feeling browser game while preserving the validated scientific simulation unless an engine change is explicitly designed, tested and approved.

---

## 0. Claude: read this before touching code

You are the implementation agent for the STORMPROOF game rebuild. The owner has explicitly approved a deep redesign of the player experience. This is not a request to restyle the existing educational flow. Build a proper game experience with:

- A game-first welcome screen and mission selection.
- A tactile, interactive 3D satellite assembly hangar. Players must see parts as objects, pick them up, rotate, flip, inspect, attach, remove and test deployment. The satellite must visibly change as parts are installed.
- A launch sequence with a rocket, countdown, ignition, ascent, stage separation, orbit insertion, spacecraft release and deployment.
- A persistent orbital mission-control experience after liftoff. The game continues in orbit. The player tracks the satellite, captures observations during target passes, transmits data during ground-station contacts, monitors real solar/geomagnetic conditions, responds to events and experiences the consequences.
- Two independent presentation modes: **Cadet** and **Engineer**.
- Two independent play modes: **Solo** and **four-player crew**.
- All four combinations must work: Cadet Solo, Cadet Crew, Engineer Solo and Engineer Crew.
- English and Arabic, with correct RTL behaviour.
- A full, natural, non-generic copy set. Use the copy in Section 12 as the source of truth.
- A tested, incremental implementation. Do not replace working science with invented numbers or decorative controls that do not do anything.

### Non-negotiable source and repository rules

1. Read `AGENTS.md`, `HANDOFF.md`, `ISSUES.md`, `README.md`, `DEMO.md`, `engine/src/contracts.ts`, `engine/src/flight.ts`, `engine/src/decay.ts`, `engine/src/events.ts`, `engine/src/power.ts`, `engine/src/comms.ts`, `engine/src/score.ts`, and `web/src/engineAdapter.ts` before implementation.
2. Work on a new feature branch, never directly on `main`. Suggested branch: `rebuild/game-experience`.
3. At the start, capture `git status`, current HEAD, installed Node/pnpm versions and the baseline test results. Do not assume the handoff test counts still match without running them.
4. Run the existing baseline before changing anything:
   - `pnpm install`
   - `pnpm test`
   - `cd pipeline && uv run pytest -q`
   - `pnpm --filter @stormproof/web build`
5. The handoff baseline reported engine: **164 passed + 3 expected failures + 7 skipped**; web: **19/19**; pipeline: **26/26**. Confirm current output and record any difference. The three known NASA DAS comparison failures are disclosed technical limitations, not permission to loosen tests.
6. Keep `engine/src/` science calculations unchanged during the first 3D and UX milestones. Preserve `engine/test/fixtures/angola-hashes.json`, FACSAT-2 and NASA DAS comparison tests, mission codes and locked demo outcomes. Any deliberate engine change requires a specific `ISSUES.md` decision, additive contract design, new tests, a documented re-baseline and an explanation of changed outputs.
7. `web/src/engineAdapter.ts` remains the only data gateway between React UI and the engine. Do not make a second UI-side physics implementation.
8. Runtime must remain offline-first: no analytics, remote fonts, cloud renderers, third-party runtime APIs, login, account system or required network service. Static assets are bundled and shipped with GitHub Pages.
9. Preserve NASA/source credits and the NRLMSIS non-commercial license notice. Do not add NASA insignia or imply NASA endorsement. Keep the model/illustration distinction clear.
10. Preserve reduced-motion, keyboard, accessible names, focus management, contrast and the existing English/Arabic key-symmetry gate. A drag-only interaction is not acceptable; provide tap/click and keyboard alternatives.
11. Update `HANDOFF.md` after each meaningful checkpoint with Done / In progress / Next / Blocked and disclosed limits.
12. The current `AGENTS.md` has a historical cut-list entry saying “3D globe (2D map instead)”. The owner has now explicitly approved a 3D Earth/orbit game rebuild. Update that cut-list entry in `AGENTS.md` as part of Phase 1 so the agent does not mistake the old competition decision for a current prohibition. Keep the other cuts (phone sync, accounts, AI chatbot, live API calls) unless separately approved.
13. Run the project's real tests and a headed-browser playthrough. A successful TypeScript build is not evidence that the game feels or works correctly.

### What this document authorizes

The owner has asked for a browser-game redesign and free tooling. The recommended implementation is Three.js through React Three Fiber, with Blender-authored GLB assets. Add only the dependencies needed for the selected approach, pin compatible versions, inspect their licenses and update `AGENTS.md`'s approved-dependency list. Do not introduce a second game engine as part of this rebuild.

### What this document does not authorize

- Changing scientific constants to make a demo easier to win.
- Treating an illustrative solar event as a real physical force that the engine never calculated.
- Pretending that attitude, thermal, radiation, battery charge, precise contact windows or manual orbital manoeuvres are already simulated.
- Deleting old physics tests, golden fixtures, source notes or disclosures to make the build green.
- Adding paid APIs, paid asset stores, freemium services, subscription tools or server dependencies.
- Building online multiplayer, identity, cloud saves or a backend. Four-player means local shared-device/hot-seat play unless the owner separately approves networking.

---

## 1. Product direction

### 1.1 The game in one sentence

**Build a CubeSat with your own hands, send it into orbit, then keep it alive while the Sun writes the conditions of the mission.**

### 1.2 The experience the player should have

The player should feel that they have entered a mission environment, not a website containing a lesson about satellites. The spacecraft is the centre of the experience. The interface is a set of tools around it.

A player should be able to say:

- “I picked that camera up and fitted it to the satellite.”
- “I rotated the spacecraft to inspect the other side.”
- “I opened the solar wings and checked that they clear the antenna.”
- “I watched our rocket leave the pad and saw our satellite separate.”
- “I am in orbit. I can see where we are, what the Sun is doing and what the spacecraft is reporting.”
- “A real geomagnetic-storm record triggered an alert. We had to choose what to do.”
- “The result changed because of the decision we made, and I can see why.”

If the player mostly reads cards and presses Next, the rebuild has failed.

### 1.3 Core game loop

`Enter mission control → choose a mission → inspect the brief → assemble the satellite → test the build → set orbit and launch window → launch → operate in orbit → respond to events → review the outcome → change the design → fly again`.

This is a continuous game flow. It should not be represented as seven equal web pages in a progress wizard. Use scene transitions, contextual controls and a compact mission HUD. Keep a clear pause/menu path so the player can always find settings, controls and the current objective.

### 1.4 The four pillars

| Pillar | Player promise | Design test |
|---|---|---|
| Tactile spacecraft building | The player manipulates a satellite, not a list of parts. | Can a first-time player install a camera, rotate the craft and deploy a panel without reading a long explanation? |
| A launch worth watching | The player sees the work leave the ground. | Does launch have a clear countdown, motion, staging, separation and orbit-insertion payoff? |
| A living orbital mission | The game continues after liftoff. | Can the player follow the satellite, read mission telemetry and respond to a real event? |
| Science that earns trust | The game is exciting without inventing physical outcomes. | Can every numeric or consequential display be traced to an engine value, a cited source or an explicit game-balanced rule? |

---

## 2. Repository audit: what exists today

This section is based on the connected GitHub repository at commit `5b24d0eb0726a271abc138528cf66b4fd86f6eba` plus the supplied `STORMPROOF Handoff 2026-12-18.md`.

### 2.1 Current stack

- Monorepo: pnpm workspace with `engine/` and `web/`; Python data pipeline in `pipeline/` using `uv`.
- Engine: strict TypeScript, pure deterministic simulation, Vitest tests.
- Web: Vite, React 19, TypeScript, Zustand and plain CSS generated from design tokens.
- Internationalisation: English and Arabic dictionaries, Cadet overrides, RTL-aware CSS.
- Deployment: GitHub Actions builds and publishes `web/dist` to GitHub Pages.
- Runtime data: static NASA-derived data files, no live API requests.
- Existing audio: small Web Audio API synth effects in `web/src/sound.ts`; sound defaults off.

### 2.2 Current flow and components

| Area | Current implementation | Rebuild decision |
|---|---|---|
| App shell | Header, pitch statement, status strip, theme/sound/mode/language toggles, CML progress rail, footer | Replace with a game shell: title/menu entry, compact HUD, pause/settings, mission state. Keep language and mode controls easy to reach. |
| Mission Brief | Scenario banner, objectives, story disclosure, Solo/Team setup and challenge cards | Keep the mission information; rebuild its presentation as a briefing scene with a mission card, mission target and clear objective list. Move player-mode selection into the start flow. |
| Build | Seven part slots, 1U/3U/6U, part cards, exploded-view hotspots, live gauges, previews and inspect lab | Replace the main interaction with a true 3D hangar. Keep the engine-backed part catalogue and impact previews as supporting information. |
| Orbit | SVG orbit illustration, altitude slider, orbit type, risk numbers and fit verdicts | Build a 3D Earth/orbit planning scene. Continue to use engine-derived altitude bands, lifetime and fit results. |
| Launch | Launch date timeline, rocket cards, fit checklist, countdown and a simple rocket SVG | Expand into a staged launch cinematic. The current countdown is a useful start, but it is not a launch sequence. |
| Flight | 2D altitude chart, ground map, day playback, HUD, mission log and storm dialog | Rebuild as an orbital command scene with a 3D Earth and satellite, telemetry and interactive event response. Keep charts/logs as optional telemetry panels. |
| Report | Verdict, score, cause chain, medals, satellite imagery and mission code | Rebuild as a mission debrief with an outcome reveal, event replay, causes, mission patch and a direct route back to the hangar. |
| Re-fly | Side-by-side comparison and one-change flow | Keep the comparison but present it as a new mission attempt from the hangar. |

### 2.3 Useful existing work to preserve

- `engine/src/contracts.ts` defines `MissionDesign`, `SimResult`, `TimelineDay`, `EventReplay`, `groundTrack`, fit checks and score output.
- `engine/src/flight.ts` combines parts, orbit, density tables, launch slip, storm records, daily timeline, downlink, data storage and outcome.
- `web/src/store.ts` owns the current design, result, flight, baseline, team mode, names and votes.
- `web/src/engineAdapter.ts` loads the static engine data and exposes the calculations used by the UI.
- `web/src/ui/Cadet.tsx` and `web/src/i18n/index.ts` already distinguish Cadet wording from Engineer wording without changing the underlying engine result.
- `web/src/ui/Starfield.tsx` has a space backdrop, pointer parallax and a warp transition. It is a backdrop, not an orbital game scene.
- `web/src/screens/Launch.tsx` has a countdown state and a simple launch cue. Reuse the launch state idea, not the existing screen composition.
- `web/src/screens/Flight.tsx` already supports timeline playback, pause, speed selection, a storm interruption, mission log and data displays. Reuse the deterministic data and state ideas.
- `content/parts.json` and `content/text/parts.json` define 21 catalogue choices across camera, panels, battery, radio, computer, pointing and fuel. Map every existing part ID to an intentional 3D appearance.
- `content/rockets.json` currently has Electron and SpaceX rideshare choices. Preserve the data and do not add vehicle stats without sources or a `game-balanced` tag.
- `content/demo/angola-demo.json`, `content/demo/jeddah-demo.json`, `content/demo/challenges.json` and the demo tests preserve known mission outcomes. Do not silently rewrite them.

### 2.4 Important gaps confirmed in the current source

1. **No 3D model assets are committed.** The repository tree contains no `.glb`, `.gltf`, `.fbx`, `.obj` or `.blend` files. The current satellite visuals are 2D illustrations, SVGs and interface artwork.
2. **The current Build screen is not a 3D assembly tool.** It previews a part choice and updates engine gauges, but a player cannot freely pick up and mount a physical 3D object.
3. **The orbit illustration is SVG, not a 3D globe.** `web/src/ui/OrbitScene.tsx` draws a stylised circle and ellipse.
4. **The current launch is a short countdown transition.** It does not show the rocket's full ascent, stage separation, fairing separation or satellite deployment.
5. **The current storm response is mission-wide.** `MissionDesign.stormPolicy` applies one policy across all qualifying alerts. The team votes at a storm alert, but the engine does not yet preserve a distinct decision per storm event.
6. **The daily flight timeline is not continuous orbital physics.** The engine samples a daily timeline, with more frequent integration below 250 km for decay. A smooth 3D animation must interpolate between samples for display and must not imply that the UI has created additional scientific time resolution.
7. **The displayed battery value is not a running charge simulation.** In `engine/src/flight.ts`, `batteryPct` is populated from the orbit-level minimum state-of-charge estimate returned by `powerBudget`. Do not animate it as a cumulative battery draining from 100% to 0% until a real battery-state model is implemented and validated.
8. **The current engine does not model attitude or component orientation.** The build can change part IDs and their catalogue properties, but flipping a camera or rotating a panel does not currently alter optical pointing, power generation, drag area or mission outcome.
9. **Reboosts are calculated inside the decay model, but individual burn events are not exposed as a timeline event list.** Do not create a precise burn animation from a number the UI cannot locate in time. Add event output first if the game needs to show each burn.
10. **Storm physics are intentionally incomplete.** The handoff discloses that only the February 2022 storm has a density correction (factor 1.875 on 3–5 February). Do not show every DONKI event as if the current engine has computed its atmospheric drag effect.
11. **The live site could not be visually fetched in this audit environment.** The browser source returned an access error for the GitHub Pages SPA, and the container had no DNS/network route. This is an access limitation, not evidence that the deployed site is broken. Before coding, use Playwright MCP in a real local or headed browser to capture the current live site at desktop and mobile sizes. The repo audit and handoff are the reliable source for the current code state.

### 2.5 Current physics and evidence boundaries

Preserve these facts and labels from the handoff and repository:

- Decay is based on `da/dt = -(Cd*A/m) * rho * sqrt(mu*a)` with `Cd = 2.2`, RK2 integration and 120 km re-entry threshold.
- Density tables use NRLMSIS 2.1, pre-computed for the supported altitude and orbit grids.
- NASA OMNIWeb daily F10.7 and Ap values drive the density model; the post-OMNI forecast is derived from the October 2026 MSFC prediction release as documented in the handoff.
- DONKI geomagnetic storm (GST) records create storm flags. The current alert threshold is `STORM_ALERT_KP` and the handoff describes qualifying alerts as Kp >= 7.
- The current `safe-mode` response turns the payload off on the alert day. The current `ride-out` response keeps the payload on and has a **20% game-balanced chance** of a flight-computer reset that wipes the stored buffer.
- Data generation, downlink capacity, storage overflow and daily data loss are calculated by the existing engine.
- Solar activity (F10.7), geomagnetic indices (Ap/Kp) and neutral atmospheric density are related but distinct measurements. The game must not label every storm as a solar flare or portray a CME impact unless a suitable source and model are added.
- FACSAT-2 comparison, NASA DAS known failures, data cut-off, approximate ground-station location, Jeddah event limitations, the radar camera design-study warning and NRLMSIS licence note remain disclosed.

---

## 3. Recommended technical direction

### 3.1 Keep the current web architecture

**Recommended:** React 19 + Vite + TypeScript + Zustand + Three.js, rendered through React Three Fiber.

Why this is the best fit:

- The project is already React 19. React Three Fiber's current documentation states that v9 pairs with React 19; v8 pairs with React 18. Use the v9 line, not an arbitrary older version.
- R3F is a React renderer for Three.js. It lets the 3D scene be built from reusable components that can interact with the existing React application and Zustand state.
- Three.js has a GLTF loader for glTF 2.0, which is the appropriate interchange format for models exported from Blender.
- This avoids creating a second application and a JavaScript bridge between a new game runtime and the existing simulation engine.
- The current application can keep GitHub Pages deployment and offline static asset delivery.

**Initial packages to add, pinned and tested:**

```bash
pnpm add --save-exact three @react-three/fiber@9 @react-three/drei
pnpm add --save-dev --save-exact @types/three
```

Before merging, verify the selected package versions' peer dependencies and license files, update `pnpm-lock.yaml`, add them to the approved dependency list in `AGENTS.md`, and document the exact installed versions. Do not use `@latest` in `package.json`.

`@react-three/drei` is a helper library, not a required game engine. Use only the helpers the project actually needs (for example GLTF loading, orbit controls and transform controls). If a helper is easy to write cleanly with Three.js itself, do not add a package just for convenience.

### 3.2 Blender asset pipeline

Blender remains the main authoring tool. Use Blender for the satellite chassis, modular subsystem models, rocket, launch environment and any carefully selected background assets. Export production models as `.glb` (binary glTF 2.0).

The agent must create and maintain:

```text
web/public/models/
  satellite/
    frames/                 # 1U, 3U, 6U chassis
    components/             # camera, panels, battery, radio, computer, pointing, fuel
    assembly/               # full assembled preview / optional exploded groups
  launch/
    rocket-electron.glb
    rocket-rideshare.glb
    launchpad.glb
  environment/
    earth.glb                # or procedural globe with locally bundled texture
    ground-station.glb
  manifests/
    models.json              # IDs, files, nodes, bounds, pivots, version
```

Asset authoring rules:

- Use metres consistently in the 3D scene. Document the conversion from Blender units to game units.
- Apply object transforms before export where appropriate. Set origins/pivots deliberately; a panel must rotate around its hinge, not around its geometric centre.
- Use stable object/node names. Do not rely on Blender's auto-generated names such as `Cube.017`.
- Use separate named nodes for solar-panel wings, camera housing, lens, antenna, chassis, fuel tank and deployable elements.
- Give each animated part a defined pivot and named animation clip or a documented transform range.
- Keep material count low. Reuse materials and meshes for repeated details. Use baked detail where it does not remove a meaningful interaction.
- Avoid huge textures and highly subdivided meshes for objects that occupy a small portion of the screen.
- Test the GLB export by re-importing it in a clean Blender file and loading it in the actual Vite app.
- Commit only the exported assets required by the game, not temporary render caches or giant source files. Keep the Blender source files in a documented source-assets folder if the repo size budget allows; otherwise store source files in the owner's local asset project and document how to regenerate the GLBs.
- Do not use NASA insignia, agency patches or logos. Do not put a real organisation's logo on a fictional rocket.

### 3.3 Do not add a physics engine yet

The first assembly experience needs object picking, socket snapping, supported rotations, overlap tests and deploy-clearance checks. Those can be implemented with deterministic scene transforms and bounding volumes. A general rigid-body engine is unnecessary for the first milestone.

Rapier is a genuinely free/open-source Apache 2.0 physics engine with JavaScript bindings, rigid-body collisions and joints. Keep it as a **later optional dependency** only if the design genuinely needs floating rigid parts, forces, joints or debris simulation. It should not be installed merely to make the assembly screen look more complicated.

### 3.4 Why not move to Godot or Unity now?

- **Godot:** genuinely free and open source under the MIT licence. It can export to the web, but its web export needs WebAssembly and WebGL 2.0. Current stable docs describe the single-threaded export as the preferred default since Godot 4.3; threaded exports still require cross-origin-isolation headers. Godot 4 web currently uses the Compatibility renderer (WebGL 2.0), with Forward+/Mobile renderers and WebGPU not available on web. Godot 4 C# projects cannot currently export to web. A separate Godot game would duplicate the current UI and create a bridge to the TypeScript science engine. It is a credible alternative for a future standalone game, but it is not the shortest, safest path for this existing React/GitHub Pages product.
- **Unity:** Unity Personal is currently free only for users meeting its financial eligibility threshold (the current official page states less than USD 200,000 in revenue and funds raised over the preceding 12 months). It is not an unconditional, licence-free tool in the sense requested here. Unity also means moving or bridging the current web client and simulation. Do not use it for this rebuild.
- **Babylon.js:** a capable browser 3D engine and can be integrated into React, but it would be a second 3D abstraction alongside the React UI. Use it only if a short proof-of-concept demonstrates a concrete requirement that Three.js/R3F cannot meet. Do not add both Babylon and Three.js.

### 3.5 Rendering baseline

- Target WebGL 2 as the baseline; do not require WebGPU.
- Detect missing WebGL support and show a graceful fallback, not a blank screen.
- Handle `webglcontextlost` and restoration. A lost context must pause rendering and show a recoverable message.
- Use one active WebGL canvas for the game scene, not a new canvas for every widget.
- Do not update the whole React tree on every frame. Use refs / frame-loop values for transforms and only update visible React state at meaningful intervals.
- Clamp device pixel ratio (provisional defaults: up to 1.5 on mobile and up to 2 on desktop; tune after real-device tests).
- Keep the number of active dynamic lights and real-time shadows low. Use baked lighting and authored materials for static objects.
- Use instanced meshes for repeated stars and other repeated decorative geometry.
- Use demand rendering for static menus and pause scenes; continuous rendering only while the camera or objects actually move.
- Dispose of geometries, materials and textures when dynamically replaced or unloaded. Three.js does not automatically release all GPU resources merely because JavaScript references disappear.
- Provide low/medium/high quality settings, but do not hide quality state from the player. Auto-detect may suggest a starting point; let the player change it.

---

## 4. Game structure and screen-by-screen UX specification

### 4.1 Front door: welcome / title scene

**Purpose:** tell the player they entered a game and offer a clear first action.

Visual:
- Full-screen view of Earth at night; a satellite crosses the foreground.
- The camera drifts subtly. The logo and menu are readable and not buried under busy art.
- No website-style marketing header, no long explanatory paragraph, no footer links to token swatches.
- The game can use the existing STORMPROOF wordmark and typefaces, but the first viewport belongs to the game world.

Actions:
- `Start mission`
- `Continue` (only when a local save exists)
- `Mission archive`
- `Settings`

First-run setup:
1. Language: English / العربية.
2. Presentation: Cadet / Engineer.
3. Players: Solo / Crew of four.
4. Show a short control tutorial that can be replayed from Settings.

Do not force these choices through a long onboarding form. Let the player change the presentation mode and audio settings later without resetting the design.

### 4.2 Two independent mode axes

These are **not four separate games**. They are two independent choices that combine into four supported experiences.

| Combination | Presentation | Play structure |
|---|---|---|
| Cadet Solo | Plain language, clear visual cues, short hints | One player controls the whole mission |
| Cadet Crew | Plain language and role prompts | Four local players share roles and make crew decisions |
| Engineer Solo | Technical terms, full measurements and expanded instrumentation | One player controls the whole mission |
| Engineer Crew | Full technical telemetry and role-specific detail | Four local players share specialist stations and vote on mission decisions |

**Cadet mode:**
- Use plain terms by default: “air density” before “neutral mass density”; “image detail” before “ground sample distance”; “Sun activity” with the F10.7 value available on request.
- Highlight the next useful action, but do not lock the player into a scripted path.
- Use short just-in-time explanations attached to actual equipment and actual mission events.
- Keep the same values, physics, thresholds, available parts, scoring and mission outcomes as Engineer mode.

**Engineer mode:**
- Show F10.7, Ap, Kp, density, GSD, swath, delta-v, period, eclipse, mass, power, energy margin, downlink and data storage values where relevant.
- Add instrument panels and expanded diagnostics. Do not force the player to read all of them to progress.
- Keep the same simulation, requirements and score as Cadet mode.

### 4.3 Solo and four-player crew

**Solo:**
- No handover interstitials.
- All controls are available to the player.
- Storm alerts show the decision directly.

**Crew of four:**
- Local shared-device / hot-seat play. Do not introduce network multiplayer, accounts or matchmaking.
- Four role identities:
  1. **Systems Lead / Mission Commander:** sees mission status, coordinates the team, approves launch and resolves ties using the existing tie rule.
  2. **Science Officer:** owns payload/camera choices and observation priorities.
  3. **Power & Spacecraft Engineer:** owns frame, panels, battery, computer, pointing system and fuel fit.
  4. **Orbit & Communications Officer:** owns orbit, rocket, launch window, radio and ground-contact information.
- The role that owns a control gets a clear “your station” indicator. Other players can inspect the same state and discuss it.
- Handover screens must show the next role and the action they are responsible for. Never hide the existing satellite design during a handover.
- During a storm, each of the four roles casts a vote. Display the tally and the tie rule: the Systems Lead's vote breaks a tie; if that role has not voted, retain the documented default of ride-out. Do not silently change the current rule.
- No player should have to type a name to continue. Names are optional.

### 4.4 Mission selection and briefing

Available starting content in the audited repo:

- **Watch the Cunene / Angola drought watch**.
- **Jeddah After Rain / Jeddah flood watch**.
- Three existing Angola challenges:
  - Past 2027 on 1.2 million.
  - Launch into the 2024 solar maximum.
  - Launch into the February 2022 storm.

Show a mission card with its location, assignment, primary goals, deadline/event date if applicable, and the kind of decision the player will face. Do not overload the card with a full lesson.

Mission briefing content must be grounded in the current `content/text/scenarios.json` and scenario JSON. Keep all documented limitations for Jeddah visible in the briefing's “Mission notes” drawer. In particular:

- Rain caused the Jeddah flood. The Sun affects satellite lifetime; it did not cause the flood.
- One small satellite cannot provide an hours-ahead warning for a short flood event; revisit is measured in days.
- The 6U radar camera is a design study, not a flown 6U radar instrument.
- The reported rainfall figures and event facts are secondary-source data where the repo says so.

### 4.5 Satellite hangar: the main rebuild priority

This is the most important new screen. It must look and behave like a 3D assembly game.

**Layout:**
- Large central 3D workbench with the satellite occupying most of the view.
- Left or lower component rack with the parts available for the selected slot.
- Compact objective / fit status strip, never a wall of six gauges above the craft.
- Contextual component inspection panel that appears only when a part is selected.
- Frame selector for 1U, 3U and 6U.
- Camera presets: Front, Top, Side, Free Orbit. “Reset view” must be easy to find.

**Player actions:**
- Rotate the whole satellite by dragging the empty background; pinch to zoom on touch; pan with a documented modifier or two-finger gesture.
- Select a part from the rack. It appears as a ghosted preview that follows the pointer.
- Drag it to a compatible highlighted mounting socket. It snaps into place when valid.
- Tap/click a part, then tap/click a socket as a no-drag alternative.
- Rotate the selected component in supported increments; provide buttons for rotate clockwise, rotate counter-clockwise and flip. Keyboard controls must exist too.
- Detach an installed component and return it to the rack.
- Open an exploded view, hide the outer shell and inspect component placement.
- Run a deployment test: solar wings unfold; antenna deploys; movable parts reveal their pivot motion.
- Undo, redo and reset assembly. Reset must ask for confirmation if it would discard a built design.
- Selecting a different catalogue item changes the actual 3D model/appearance on the satellite, not just the label.

**Socket and fit rules:**
- Only valid socket types accept a part. Do not allow the user to drop a radio into a camera socket.
- The assembly scene must have visible attachment points and a clear valid/invalid preview.
- Detect visual mesh overlap and deployment clearance where the geometry metadata supports it. A blocked deployment must say what is colliding.
- Existing engine checks for mass, volume, power, eclipse energy, cost, data rate, communications, rocket fit, launch window and disposal remain authoritative for those metrics.
- New geometric fit rules must be documented as new game rules. If they do not represent validated spacecraft engineering, mark them `game-balanced` and do not present them as flight-certified engineering rules.
- Do not infer real component dimensions from the `units` field. It is a CubeSat volume budget, not a complete mechanical CAD model.

**All 21 catalogue IDs need a visual mapping:**

- `camera-budget`, `camera-standard`, `camera-sharp`, `camera-radar`
- `panels-small`, `panels-medium`, `panels-large`
- `battery-small`, `battery-medium`, `battery-large`
- `radio-slow`, `radio-standard`, `radio-fast`
- `computer-basic`, `computer-standard`, `computer-large`
- `pointing-basic`, `pointing-standard`, `pointing-precise`
- `fuel-small`, `fuel-large`

The visual difference between tiers must be obvious at a glance. Reuse base geometry where sensible, but make the size/detail/deployable shape visibly consistent with the catalogue selection. Do not create 21 completely separate high-poly models if parameterised variants of seven well-made subsystem families will do the job.

**Assembly data layer:**
Create a UI/asset metadata file, separate from science values, such as `content/assembly/parts-visual.json`. Each entry should include:

- Existing part ID (exact key; no renamed or invented IDs).
- GLB file and named node(s).
- Visual bounds, pivot and default transform.
- Compatible socket type(s).
- Allowed orientation steps.
- Deployment clip/pivot where relevant.
- Clearance envelope where required.
- Fallback mesh ID if a GLB fails to load.

Keep the assembly arrangement state separate from `MissionDesign` until the owner approves any new physics contract. A visual transform must not quietly alter scientific values.

### 4.6 Orbit and launch planning

The player should still be able to make the important design decisions, but place them inside an orbital scene rather than a form page.

- Show Earth, the chosen orbit, the target region, ground station and live altitude preview.
- Use the existing `altitudeBands()` and `greenZone()` results; do not recalculate physics in the rendering component.
- Show SSO and ISS 51.6° orbit choices with a clear visual difference.
- Preserve the existing rocket compatibility checks and launch date limits.
- Use the current Sun Stripe data for launch-date selection. Show forecast/truth distinction clearly.
- Display the actual engine preview for lifetime, mission goals, cost and disposal. Explain why a selected altitude is unsafe or out of bounds.
- Do not create a fake launch window forecast from a static illustration.

### 4.7 Launch: make the design leave the ground

The launch sequence should be a short playable cinematic. Suggested beat order:

1. **Vehicle on pad:** camera approaches the rocket and gives the player a clear view of their mission vehicle.
2. **Final checks:** show fit verdicts resolving; stop launch if a required fit check fails. Let the player return to the hangar or orbit setup.
3. **Countdown:** T-10 to T-0 with audio tick (only if sound is enabled), readable subtitles and a skip button.
4. **Ignition:** engine plume, pad lighting and camera vibration. Do not use intense repeated flashes.
5. **Liftoff:** rocket moves out of frame with a camera track and a short transition to an external view.
6. **Ascent / staging:** animate the staged rocket separation and fairing release. Treat these as cinematic animation unless a launch vehicle trajectory/propulsion model is added. Do not claim the simulation calculated exact ascent flight dynamics.
7. **Orbit insertion:** camera reveals Earth and the satellite's selected orbit.
8. **Deployment:** satellite separates, solar wings and antenna unfold, signal acquisition appears.
9. **Mission control:** control-room UI fades in with the satellite already following its engine-derived path.

The player can skip or reduce the launch cinematic without losing state. In reduced-motion mode, use a short cut/fade and continue. Target a memorable but skippable sequence (provisional target 8–14 seconds).

### 4.8 Orbital mission control: gameplay continues here

Do not treat the Flight screen as a playback chart with a storm pop-up. It is the game's main play scene after launch.

**World view:**
- Full-screen 3D Earth with a local, bundled texture and a clear mission target marker.
- Satellite is a 3D object, not a dot. It travels along an orbit path rendered from `SimResult.groundTrack` where available.
- Show the ground station and target region with labels.
- Provide camera modes such as `Follow satellite`, `Earth view` and `Mission map`.
- Use a clear day/time scrubber and time-control controls. The current data remains daily; interpolation is for visual continuity only.
- Add a 2D fallback map/telemetry mode for devices that cannot render the 3D scene.

**Mission HUD (Cadet):**
- Mission objective progress.
- Current day/date and satellite altitude.
- Sun activity state and a “more detail” value.
- Atmospheric density indicator based on the current timeline density.
- Data stored / sent / lost using the timeline's actual data values.
- Next available mission decision / current event.

**Mission HUD (Engineer):**
- Exact F10.7, Ap/Kp, density, altitude, battery estimate, payload generation, downlink, stored data and data loss where the engine provides them.
- Expose exact measurement basis and units in tooltips or an expanded telemetry view.
- Keep forecast days visually distinct from observed OMNI days.

**Mission activity:**
- The satellite must visibly travel while the date advances.
- The surface track should move across Earth using the ground-track samples.
- The Sun/atmosphere visual should change with the values that the engine actually provides. Use the density value to drive the schematic atmospheric-density layer. Use Kp to trigger the geomagnetic-storm warning treatment.
- The storm presentation may use a changing upper-atmosphere halo, magnetic-field visualisation, warning lights and sound design. It must not look like a literal fireball hitting the satellite.
- If data is lost because the storage buffer overflows or a ride-out reset occurs, show the lost-data event in the mission log and on the data panel.
- If the current engine predicts re-entry, the satellite should visibly descend along the simulated altitude timeline and the report should reveal the result.
- If the engine returns an alive/lower-bound outcome, show the correct wording. Do not invent a precise re-entry date when the engine only supplies a lower bound.

### 4.9 Storm events and decisions

The current event loop has a real foundation: DONKI GST records, Kp threshold, a storm dialog, team vote and engine consequences. Expand this into an event-driven mission-control beat.

**Alert choreography:**
1. The time control slows and pauses at the event date.
2. A clear alarm pattern and subtitle appear; sound remains optional.
3. The 3D globe and HUD show the actual event date and Kp value from the data.
4. The game explains what the current engine can change with the response.
5. Player/crew chooses a response.
6. The engine recalculates the remaining result deterministically; past timeline days stay fixed.
7. The event choice and outcome are added to the mission log.

**Current playable choices and their truthful consequences:**

- `Ride out`: payload stays on. The current model has a 20% game-balanced chance of a flight-computer reset that wipes stored data.
- `Safe mode`: payload is turned off for the storm day. It avoids the current reset chance but no new payload data is generated that day.

Do not promise extra shielding, radiation protection, attitude control or extra satellite lifetime: none of those is implemented by the current engine.

**Required engine expansion for distinct decisions at multiple storms:**

- Add an additive, explicit event-decision structure keyed by stable DONKI event ID (and date for display), rather than relying on one global `stormPolicy` for every storm.
- Preserve `stormPolicy` as a legacy default/fallback so existing mission codes and tests remain readable.
- Preserve deterministic outcomes. A decision at one event must not accidentally shift the random outcome of a later event because the number of PRNG draws changed. Use a stable event-keyed random stream or another explicitly tested approach.
- On a new decision, recompute the engine result and resume at the same event date. Use date-based cursor restoration, not an assumed unchanged array index.
- Preserve already recorded earlier choices when the player replays later events.
- Add a test proving that the same design, seed and event decisions always produce the same result.
- Add a test proving that a decision for storm A does not silently mutate the decision for storm B.
- Add a backward-compatibility test for old mission codes and default-policy outcomes.
- Document the contract addition in `ISSUES.md`, `HANDOFF.md` and the mission-code versioning notes before implementation.

### 4.10 The orbital gameplay loop: observe, capture, downlink

Storm decisions are important, but normal days in orbit must also be playable. The core operations loop should give the player a reason to watch the satellite and act at the right moment:

`Track the spacecraft → approach the target → capture an observation → reach Funda → transmit the data → check the buffer → repeat`.

This is a required rebuild feature, not a decorative HUD animation. It needs a deterministic operations model in the engine.

**Observation windows**

- Generate target-overpass windows from the orbit/ground-track geometry, the scenario target coordinates and the selected camera's effective swath at the current altitude.
- Use a dedicated, deterministic 30-second orbit/visibility sampling calculation for target and station windows, or an independently validated equivalent. Do not infer precise interaction windows from `SimResult.groundTrack` alone: the engine generates that one-day display track from 30-second base steps but decimates it to at most 720 points (roughly 150 seconds apart for a full-day track). `fundaPasses()` uses 30-second steps for aggregate pass counts and contact minutes, but does not currently expose individual windows. Extend the shared orbital-geometry calculation so the new windows reconcile with those aggregate outputs. The current ground-track start longitude / node epoch is illustrative; these are playable nominal windows, not precise ephemeris predictions. Keep that distinction visible in the Engineer diagnostics and mission notes.
- Scenario target points are approximate, and the current circular-orbit geometry uses a simplified epoch / illustrative start longitude. Window timings are therefore deterministic game opportunities on a documented nominal orbit, not real-world pass predictions from a TLE or high-precision ephemeris. If the game needs a target area rather than a point, add an explicit area/radius to scenario content and tag an assumed radius `game-balanced`; do not invent a precise boundary and present it as official geography.
- Each window has a stable ID, date, time offset, target, usable/not-usable state and reason. For Jeddah, use the existing cloud-tag evidence on the dates where it exists. Do not generate a cloud reading for days with no supplied evidence.
- When the satellite reaches a window, pause or slow time briefly and show a target reticle / camera framing cue. The player presses `Capture` to collect the observation. The window should be forgiving enough to feel playable; the exact time tolerance is a game-design parameter and must be tagged `game-balanced`.
- If the player misses the window, the opportunity is recorded as missed. Do not pretend an image was collected. If the camera is optical and the documented cloud tag blocks the image, show why the image is unusable.

**Observation data budget**

- Use the existing camera catalogue data and current `powerBudget()` payload allowance. The sum of all possible capture data in one day must not exceed the existing daily generation ceiling (`camera.dataMBPerDay * payloadDuty`).
- Distribute that daily allowance across the computed observation windows. The player only generates data for windows they actually capture. The exact allocation across windows must be deterministic, documented and tested.
- This changes the data-generation gameplay loop but does not introduce a new battery charge model. Do not claim each capture consumes a measured watt-hour unless that is explicitly calculated and validated.
- A day with no usable observation window may generate no capture data. The mission can then fall behind the required data target.

**Ground-station contact windows**

- Extend the existing Funda visibility calculation so it returns actual contact intervals as well as the current count and total contact minutes. The current function already samples visibility against the elevation mask at 30-second increments; preserve its geometry and compare the sum of returned contact durations with `contactMinPerDay()` within the sample resolution.
- The station location is approximate, as documented in the handoff. Keep that note visible in Engineer details and mission notes.
- During a contact window, show `Transmit` and the remaining contact time. The player chooses when to transmit.
- Per-window transmission capacity is `radio.downlinkMbps * contactSeconds / 8`, capped by the amount of data on board. Summed capacity for a day must not exceed the existing daily downlink capacity from the same radio rate and contact minutes.
- If the player does not transmit, captured data remains in the on-board buffer. When storage is exceeded, calculate and show the actual data loss using the engine's existing storage/overflow rules.

**How this joins with storms**

- A `safe-mode` storm response disables payload operations for that storm day: no new capture is accepted during the affected day.
- A `ride-out` response leaves payload operations available, subject to the existing game-balanced reset chance. If a reset occurs, the existing buffer-loss result is shown and the mission log records it.
- A storm response must not fabricate a change to orbit lifetime or atmospheric density beyond what the current engine calculated.

**Solo and crew interaction**

- Solo players can capture and transmit from the same control panel.
- In Crew mode, the Science Officer owns `Capture`; the Orbit & Communications Officer owns `Transmit`; Power & Spacecraft sees the daily payload allowance and buffer state; Systems Lead sees the mission-level risk and can call for a pause/discussion. For storm responses, all four still vote as defined above.
- Cadet mode highlights the approach window and offers a clear `Capture now` / `Transmit now` prompt. Engineer mode shows the time offset, target distance, ground-track basis, camera swath/GSD and contact-rate calculations. The underlying operation results remain identical for identical commands.

**Required engine contract additions**

Add engine output structures for `ObservationOpportunity[]` and `GroundContactWindow[]`, and an `OperationsPlan` that records accepted captures, transmissions and per-event storm choices. The exact type shape can be chosen by the engineer, but it must satisfy the rules in Section 6.4. Add daily timeline totals from those actions so the current report/data UI remains useful. Preserve default/legacy simulation behaviour when no operations plan is supplied until the new game mode is ready to replace it.

The operation clock can show seconds/minutes inside a day for player timing, but the atmosphere/decay calculation remains at its documented daily/hourly integration resolution. Clearly separate the rendered operation clock from the scientific integration step.

### 4.11 More mission controls: stage honestly

The owner wants active orbital operations. Deliver the current, engine-backed interactions first. The following are valuable future actions, but each needs a real deterministic model before it can change the mission result:

| Potential action | Why it would be fun | Engine gap that must be closed first |
|---|---|---|
| Point camera / change pointing mode | The player aims the payload at a target. | Current engine has a pointing part multiplier but no time-dependent attitude or command sequence. |
| Choose when to collect an image | Player times an observation pass. | Current revisit is a mean approximation; current timeline does not contain exact target-overpass timestamps. |
| Queue or prioritise downlink | Player manages stored imagery. | Current model uses daily aggregate contact minutes, not individual station windows or packet scheduling. |
| Reorient solar panels | Player responds to power shortage. | Current power formula uses effective panel area and orbit-average eclipse, not attitude-dependent illumination. |
| Manual reboost / burn command | Player protects the orbit. | Reboost is currently automatic from a fuel budget; individual burn events and command windows are not exposed. |
| Battery charge/load shedding | Player balances payload and survival. | Current battery value is not a full state-of-charge simulation through time. |

Do not place non-functional controls in the shipped HUD. If a control is shown as available, it must produce a tested, visible change in the simulation or in an explicitly labelled game-balanced subsystem. Until the model exists, it belongs in a clearly marked future feature branch, not the active command panel.

### 4.12 Mission debrief and replay

The debrief should feel like a game result screen, not a report page.

- Reveal the result with a short sound/animation that respects mute and reduced-motion.
- Show satellite status: re-entered, still flying, or survived through the forecast limit.
- Put the mission result and requirement outcomes before the detailed physics explanation.
- Show the Plan / Truth difference with exact values from the engine.
- Show the cause chain in a chronological visual sequence. Keep “the Sun took N days” wording tied to the calculated difference.
- Show actual delivered/lost data and the selected storm decisions.
- Keep the `best next fix` engine recommendation and let the player load it into the hangar.
- Show earned stars, medals and mission patch. Rewards must be tied to real mission goals or documented game-balanced criteria. Do not add a fake XP economy.
- Allow `Fly again`, `Change design`, `Mission archive` and `Copy mission code`.
- Store the latest local missions without requiring an account. Offer export/import via mission code or local JSON if local storage is unavailable.

---

## 5. Game-feel and visual design direction

### 5.1 Replace the website feel

Remove the visual grammar of:

- Large page title + descriptive paragraph + stack of cards + Next button.
- A progress rail that makes every scene feel like an online course.
- Persistent site footer and token-gallery links in the active game flow.
- Every technical value presented at equal visual weight.

Use instead:

- Full-bleed, scene-led layout.
- A persistent but small mission HUD.
- Contextual tool trays and instrument panels.
- Large, readable 3D objects.
- Camera framing and transitions that explain where the player is.
- Strong visual feedback immediately after a part is picked up, rotated, installed, removed, deployed or tested.
- A consistent object language: the satellite, rocket, Earth, station, mission marker and storm alert must look like parts of the same game.

### 5.2 Visual style

Keep STORMPROOF's identity: deep night-space backgrounds, warm Sun orange, restrained brass, lapis action colour, and readable Big Shoulders / IBM Plex typography. Move away from “paper almanac website” as the dominant metaphor.

The new direction is **mission-simulation game with tactile industrial equipment**:

- Satellite parts should look like machined hardware with bevels, fasteners, panel cells, lens glass, connector plates and deployable hinges.
- The hangar should feel like an engineering bench, with work lights and a dark neutral environment that keeps the model readable.
- Mission control should feel like a spacecraft operations room. Use clean information hierarchy; avoid cyberpunk neon, random gradients, glowing borders everywhere and generic sci-fi decoration.
- Reserve the warm orange colour for Sun/weather effects and critical atmospheric conditions, consistent with existing tokens.
- Use animation to communicate function. Do not animate decorative loops just to keep the page moving.

**Level of finish (amendment A18, 18 Dec 2026):** the owner's benchmark image and the binding finish standards, per-scene specs and quality gate are in `docs/rebuild/QUALITY_BAR.md`. Every visual element must correspond to a real interaction or simulation state; no static illustration substitutes for a functional 3D system.

### 5.3 Interaction feedback

Every important action needs four responses:

1. **Input acknowledgement:** the part/control visibly responds at pointer-down or key-down.
2. **State change:** the object moves, rotates, attaches, deploys or the relevant value changes.
3. **Consequence:** if the design changes, engine-derived gauges/requirements visibly update.
4. **Recovery:** invalid actions explain why and show how to fix them. Undo must work.

Do not use a sound effect as the only feedback. Do not use colour alone to communicate valid/invalid placement. Do not leave an interaction ambiguous while a 3D asset is loading; show a loading state or fallback mesh.

### 5.4 Audio

- Retain sound off by default and the visible sound control.
- Provide separate toggles for effects and ambience.
- Start/resume the Web Audio context only after a real user gesture; browsers may block automatic audio playback.
- Use original synthesized cues or owner-created/licensed sound effects. Do not download copyrighted game/movie sounds.
- Provide volume control and a mute shortcut.
- Every alert must remain understandable with audio disabled.

Suggested sound palette: light latch clicks for installation, mechanical servo for rotation/deploy, quiet confirmation tone for fit checks, a restrained countdown tick, low rocket rumble, short separation clacks, soft communication chirps, and a distinct but not startling geomagnetic alert.

### 5.5 Motion

- Use deliberate camera transitions and object movement. Keep the camera stable when players inspect or manipulate a part.
- Do not add uncontrolled camera shake to normal gameplay.
- Launch vibration is short and can be disabled.
- No strobing effects, repeated high-contrast flashes or rapid zooms.
- Respect `prefers-reduced-motion` and add an in-game motion setting.
- With reduced motion on, use fades/cuts instead of camera fly-throughs and static state changes instead of long object animations.

---

## 6. Architecture and data contracts

### 6.1 Proposed React structure

Keep existing engine, data pipeline and app, but reorganise the active experience around scenes and reusable 3D systems.

Suggested target structure (adapt to the actual repo after audit; do not create duplicate abstractions):

```text
web/src/
  app/
    App.tsx
    GameShell.tsx
    GameRouter.tsx
  game/
    state/
      gameSession.ts
      assemblyStore.ts
      settingsStore.ts
    scenes/
      WelcomeScene.tsx
      BriefingScene.tsx
      HangarScene.tsx
      OrbitPlanningScene.tsx
      LaunchScene.tsx
      MissionControlScene.tsx
      DebriefScene.tsx
    three/
      GameCanvas.tsx
      CameraRig.tsx
      LightingRig.tsx
      EarthGlobe.tsx
      SatelliteModel.tsx
      RocketModel.tsx
      GroundStationModel.tsx
      OrbitPath.tsx
      StormVisual.tsx
    assembly/
      AssemblyWorkbench.tsx
      ComponentRack.tsx
      MountSocket.tsx
      PartPreview.tsx
      AssemblyValidator.ts
      transforms.ts
    operations/
      FlightSession.ts
      StormDecisionPanel.tsx
      MissionTelemetry.tsx
      MissionTimeline.tsx
    ui/
      MissionHUD.tsx
      PauseMenu.tsx
      SettingsPanel.tsx
      CrewHandover.tsx
      GameToast.tsx
  content/
    copy.en.json
    copy.ar.json
    assembly/parts-visual.json
    assembly/sockets.json
  assets/ (optional source models; production GLBs stay under public/models)
```

The exact folder structure may differ if a clean existing module already handles the responsibility. Avoid moving all files in one destructive refactor. Keep the build working between milestones.

### 6.2 State ownership

Separate the following state categories:

- **Mission design:** the existing `MissionDesign` shape and engine selections.
- **Assembly presentation:** selected mesh, current camera, temporary transform preview, installed component transforms, expanded/exploded mode and undo stack.
- **Mission session:** date cursor, playback, pause reason, pending storm, recorded decisions, current flight result and report state.
- **Player configuration:** Cadet/Engineer, Solo/Crew, names, language, quality, audio, motion and control preferences.
- **Local archive:** saved designs and completed mission summaries.

Do not place 60fps mesh transforms into the main Zustand mission store. The 3D render loop should update object refs directly; commit meaningful completed actions to state.

### 6.3 Simulation and assembly boundaries

- Selecting a catalogue item updates the existing `MissionDesign.parts[slot]` selection and calls the existing engine adapter.
- The visual model is selected by the same exact part ID. No duplicate mapping by display name.
- Assembly position/rotation stays visual until a documented, validated physical constraint is added.
- A collision/deployment validation can block a visual assembly if the owner approves that as a game rule. Its source and status must be tagged. Do not treat a visual collision as a real spacecraft failure unless the model is backed by the required geometry/evidence.
- The engine output remains the single source for lifetime, budget, mass, power, data, communication, score, fit and disposal.

### 6.4 Required additive operations model

Design an explicit operations contract before implementing per-event interaction. Do not mutate the old global `stormPolicy` semantics invisibly.

Proposed conceptual type (the final shape can be adjusted after the engine audit):

```ts
export interface StormDecision {
  eventId: string;            // stable DONKI GST id
  eventDate: ISODate;
  policy: StormPolicy;
}

export interface OperationCommand {
  opportunityId: string;      // stable ID generated by the engine
  kind: 'capture' | 'transmit';
  acceptedAtSeconds: number;  // offset within the mission day / contact window
}

export interface OperationsPlan {
  stormDecisions: StormDecision[];
  commands: OperationCommand[];
}
```

The final contract can be adjusted during implementation, but must satisfy:

- Old mission codes still decode.
- `stormPolicy` remains the fallback for old mission designs.
- A decision is associated with a stable event identity, not the event's array index.
- Per-event decisions are deterministic for a given design, seed and operations plan.
- The engine computes stable observation-opportunity IDs and ground-contact-window IDs. A command references one of those IDs; the UI does not invent its own timing window.
- Captured MB is bounded by the existing daily camera/payload generation allowance. Transmitted MB is bounded by the existing radio bitrate and computed contact duration. The daily totals must reconcile with the same engine capacities.
- The engine output exposes opportunities, contacts, accepted commands, rejected/missed opportunities and event decisions so the UI can reconstruct the mission log.
- A future mission replay/share code can contain design and operations decisions without breaking `SP1-` decoding. Prefer a new code version such as `SP2-` rather than silently changing `SP1-` semantics.

### 6.5 Mission session cursor

When the player reaches a storm event:

1. Record the current event date as the pause anchor.
2. Pause playback and display the decision panel.
3. Save the selected response against the event ID.
4. Re-run the deterministic engine result using the full operations plan.
5. Find the same date in the new result timeline and restore the cursor to that date.
6. Resume only after the player chooses to continue.

Handle the case where the new result has re-entered before a later event, where two event records share a date, where the event date is outside the flight timeline, and where the engine returns a lower-bound outcome.

---

## 7. Content and asset production brief

### 7.1 Three-dimensional models required

Minimum first playable slice:

- 1U, 3U and 6U chassis.
- One camera model with visible lens, plus variants for budget/standard/sharp/radar.
- Solar wings that can rotate and deploy, with clear small/medium/large differences.
- Battery modules with tier-specific volume/shape.
- Radio module and antenna/deployable element.
- Flight computer board/module.
- Pointing/attitude sensor module.
- Fuel tank(s).
- One launch vehicle and launch pad environment.
- Earth globe and one ground station marker/model.

Second asset pass can add higher-fidelity variant detail, but the first slice must have real part manipulation and a recognisable assembled satellite.

### 7.2 Blender export checklist

- Scene units documented and consistent.
- Origin/pivot verified for every moving part.
- Node names mapped to manifest entries.
- Scale applied and facing axes agreed.
- GLB loads in local production build.
- Textures packed into GLB or bundled locally; no remote URLs.
- Materials and draw calls reviewed.
- Deployment clips tested in browser.
- Mobile and desktop screenshots captured.
- Licence/provenance of any external mesh or texture stored next to the asset manifest.

### 7.3 AI-generated images

AI-generated images can support title art, mission illustrations or background textures, but they do not replace interactive 3D models or true telemetry. Do not ask an image model to create a fake CAD model that is then presented as a manipulable mesh. If an image is used for a texture, treat it as a texture, inspect it, keep the rights/attribution record and follow the repository's current image-tag/disclosure rules. The handoff notes a possible global-awards timing consideration on 26 January 2027 before removing old “SI-generated” labels; do not remove them as part of this rebuild without rechecking that condition and receiving an explicit owner decision.

---

## 8. Detailed execution plan for Claude

Implementation is deliberately staged. The agent should proceed in this order and should not skip ahead to effects before the core interactions work.

### Phase 0 — Baseline, branch and live browser capture

**Tasks**

1. Read all files listed in Section 0.
2. Create `rebuild/game-experience` from current `main`.
3. Run and record all baseline tests/builds.
4. Use Playwright MCP in a real headed browser to open the live site and the local project. Capture screenshots at 1440×900 and 390×844 for EN/AR, Cadet/Engineer, Solo/Crew and the current full flow.
5. Record all current interactions and current defects before replacing components.
6. Export the current `main` state to a safe checkpoint commit. Never force-push.
7. Create `docs/rebuild/REBUILD_STATUS.md` or use `HANDOFF.md` as the single checkpoint log; do not create competing status documents.

**Acceptance**

- Existing tests/build results are recorded.
- Current site screenshots and a flow recording exist in ignored QA output or a documented artifact folder.
- New branch is clean and based on the audited main commit.
- No source files changed in this phase except approved documentation/checkpoint changes.

### Phase 1 — Technical spike: real 3D in the existing React app

**Tasks**

1. Add pinned `three`, `@react-three/fiber` v9, `@react-three/drei` and `@types/three` after peer/license verification.
2. Create a `GameCanvas` component with one WebGL renderer and safe cleanup.
3. Load one temporary GLB satellite model exported from Blender.
4. Add camera orbit, zoom, pan, selection raycasting and a stable frame loop.
5. Add WebGL support detection, context-loss recovery and a 2D fallback.
6. Verify the app still builds under the GitHub Pages base path (relative asset URLs).
7. Document why this stack was chosen and add the new dependencies to `AGENTS.md`.

**Acceptance**

- A real Blender GLB loads in the React app.
- Player can rotate and zoom the model with mouse and touch.
- Model loads from the same-origin static asset folder; no network dependency.
- No React render loop updates every animation frame.
- No console errors, missing assets or GPU resource leaks during mount/unmount.
- The original engine tests and demo numbers remain unchanged.

### Phase 2 — Hangar greybox and assembly interaction

**Tasks**

1. Build the 3D workbench layout and frame selector.
2. Add visible sockets for each supported subsystem.
3. Add a 3D rack of available parts.
4. Implement selection, drag preview, snap, reject, detach, rotate, flip, camera presets and reset view.
5. Implement tap-part/tap-socket alternatives, keyboard controls and Undo/Redo.
6. Create `parts-visual.json` and map all 21 catalogue IDs to a model or a valid parameterised visual variant.
7. Add `AssemblyValidator` for socket compatibility and documented visual collision/deployment checks.
8. Keep the current engine-backed gauge/requirement feedback adjacent to the 3D scene in a compact inspector.
9. Add exploded view and inspect mode.
10. Add deploy test for panels and antenna.
11. Persist a draft assembly locally. Handle a blocked or invalid local-storage environment gracefully.

**Acceptance**

- All seven part slots can be changed through the 3D assembly view.
- Every one of the 21 existing part IDs has a correct visual mapping.
- Selecting a different tier visibly changes the model.
- Valid parts snap; invalid placements show a reason and do not mutate the design.
- Rotation/flip/deploy interactions are repeatable and reversible.
- The frame size visibly changes the satellite chassis.
- The engine sees only the exact part ID/form factor selection. Visual transforms do not secretly change engine values.
- No part can be dropped outside the scene and become lost.
- The tap/click alternative and keyboard route can complete the same tasks as drag-and-drop.

### Phase 3 — Game shell, welcome, mission selection and briefings

**Tasks**

1. Replace the active website header/footer/progress-rail presentation with the game shell.
2. Add title/welcome scene and New Mission / Continue / Mission Archive / Settings.
3. Add independent Cadet/Engineer and Solo/Crew selectors.
4. Add all current scenario and challenge cards with the source copy retained and the approved new copy from Section 12.
5. Implement briefing scene with dynamic requirements and a compact mission-notes drawer.
6. Move settings away from the critical game path while leaving them accessible at all times.
7. Keep existing mission code import/export available.

**Acceptance**

- All four mode combinations can start the same mission.
- Mode switching never alters `MissionDesign`, engine values or score.
- Play-mode switching never silently destroys or resets a mission design.
- Local continue/archive work with no login and no backend.
- English and Arabic copy keys are symmetric; Arabic layout is RTL while 3D controls and coordinate displays keep a deliberate LTR treatment where needed.

### Phase 4 — Orbit planning scene

**Tasks**

1. Build a 3D Earth with a bundled texture and mission target.
2. Draw the selected orbit using engine-provided ground-track/altitude information.
3. Connect altitude and orbit controls to existing engine-adapter functions.
4. Show orbit bands, green zone, mission lifetime, launch cost and disposal verdict.
5. Add orbit and rocket selection plus the existing Sun Stripe for launch date.
6. Make invalid selections explain the reason and show a route back to the part or frame that can fix it.

**Acceptance**

- Orbit visual responds to the actual altitude/orbit selection.
- All shown numeric values match `SimResult` or adapter outputs.
- The green zone and bands match current tests at their boundaries.
- Rocket and date fit checks remain authoritative.
- No fake “launch window forecast” or invented mission probability appears.

### Phase 5 — Launch cinematic

**Tasks**

1. Model/prepare the launch vehicle, pad and satellite payload fairing.
2. Connect the final checklist to the engine fit results.
3. Implement countdown, ignition, liftoff, ascent, stage separation, fairing release, orbit insertion, spacecraft separation and deployment as an authored cinematic.
4. Transition the camera from launch vehicle to satellite and Earth.
5. Add skip, replay and reduced-motion variants.
6. Keep all animations cancellable and clean up timers/listeners on unmount.

**Acceptance**

- A failing fit check blocks launch and shows the exact reason.
- A passing mission completes the launch sequence and ends in Mission Control.
- Satellite model after separation matches the player's assembly selection.
- Skipping never causes duplicate launch, duplicate simulation or a stuck state.
- Reduced motion completes without rapid camera movement or heavy shake.

### Phase 6 — Orbital Mission Control and event-driven mission play

**Tasks**

1. Build the mission-control 3D Earth, orbit track, satellite follow camera, target, ground station and mission HUD.
2. Map playback cursor to the existing `TimelineDay` and engine ground-track values. Interpolate positions between samples only for rendering.
3. Keep the detailed charts and mission log as optional side panels/drawers, not the central gameplay screen.
4. Add an at-a-glance Cadet HUD and expanded Engineer instrumentation.
5. Implement visual states for observed Sun data, forecast data, DONKI storm records, altitude, density and data-storage outcomes.
6. Refactor storm response from a mission-wide global policy to deterministic per-event decisions, following Section 6.4 and documenting the additive contract.
7. Add pause/resume, time controls, scrubber, camera modes, timeline markers and date-based cursor restoration.
8. Add a true mission log with event, player/crew decision and computed consequence.
9. Add graceful outcomes when the satellite re-enters before a future event, stays alive through the forecast or data is incomplete.
10. Keep the “power” telemetry honest: no cumulative battery bar or energy action until the engine supports it.
11. Add the observation and ground-contact windows described in Section 4.10. Use the existing orbit pass geometry, swath and radio values as the starting point; do not make up hidden rates.
12. Implement `Capture` and `Transmit` commands through the new `OperationsPlan`. Keep capture data under the existing per-day payload allowance and transmission under the computed contact/radio capacity.
13. Record missed windows, accepted images, contact windows, transmission and data overflow in the mission log.

**Acceptance**

- Satellite location and altitude follow the actual engine timeline/track.
- Mission time, Sun data, storm dates and reported values match shipped files and `SimResult`.
- A qualifying DONKI storm pauses at the right date and shows the actual Kp value.
- Each event can receive a distinct response and the decision is saved by stable event ID.
- Observation windows match the engine's target/swath geometry and use only the scenario's documented cloud evidence.
- Capture commands are available only during valid windows; missed windows do not generate image data.
- The sum of possible daily captured data never exceeds the existing camera/payload allowance.
- Transmit commands are available only during computed Funda contact windows; throughput does not exceed radio bitrate × contact duration.
- Daily contact durations reconcile with the previous pass-minutes calculation within the documented 30-second sampling resolution.
- Data storage/overflow uses the existing storage rules and mission outcome reflects the operations plan.
- Replaying the same design/seed/operations plan produces identical output.
- Earlier event choices do not alter unrelated later event randomisation through an accidental PRNG shift.
- Crew voting and solo decisions work.
- A user can complete, pause, resume and replay a mission without losing cursor position or decisions.
- No visual storm effect implies a physical outcome not in the engine.

### Phase 6B — Verify the active operations loop as a playable slice

**Tasks**

1. Build one playable observation opportunity using a real scenario target and the currently selected camera.
2. Show the satellite approaching the opportunity, provide a brief capture window, accept a player command and record the actual generated data.
3. Build one Funda contact window and allow the player to transmit captured data during it.
4. Add a second opportunity/contact so the player can see data accumulate and then be cleared from the buffer.
5. Add a missed-observation path and a buffer-overflow path.
6. Add the Jeddah event case using the existing cloud-tag file.
7. Run the same test using Cadet/Engineer and Solo/Crew.

**Acceptance**

- The player must actively capture at least one useful observation and actively transmit it in the mission flow.
- If the player misses the window or does not transmit, the data result changes and the report explains why.
- The same operations command log and seed always produce the same result.
- The mission remains playable with sound off and reduced motion enabled.

### Phase 7 — Crew mode and role stations

**Tasks**

1. Replace screen-level single ownership with subsystem/action ownership where useful.
2. Implement Systems Lead, Science, Power & Spacecraft, Orbit & Comms role cards.
3. Implement a clear hot-seat handover with next-role identity and current mission context.
4. Map part slots and launch/orbit controls to role responsibilities.
5. Implement storm votes, live tally, tie-break and recorded crew decision.
6. Keep a no-name path and support optional names.
7. Make the crew UI fit laptop/tablet; avoid relying on four separate devices.

**Acceptance**

- Four players can complete assembly, orbit setup, launch and storm response on one device.
- Every specialist has meaningful responsibilities; one role does not control the entire game.
- Handover does not reset a scene or lose a draft.
- Vote tally is correct for every possible combination, including ties and missing votes.
- Solo mode contains no dead handover UI.

### Phase 8 — Debrief, archive and replay

**Tasks**

1. Create game result reveal with correct engine outcome wording.
2. Show requirements, Sun impact, cause chain, data and storm-decision log.
3. Wire medals and mission patches to real engine outputs / existing challenge rules.
4. Add mission archive in local storage and export/import fallback.
5. Add `Fly again`, `Change design`, `Best next fix` and copy mission code.
6. Preserve original demo mission codes and their locked values.

**Acceptance**

- Report values equal engine values.
- Old mission codes still decode and the current demos still match.
- Local storage unavailable or full does not crash mission completion.
- The best-next-fix button returns to the hangar with the correct candidate.

### Phase 9 — Copy, accessibility, localisation and game polish

**Tasks**

1. Implement Section 12 as the single copy source and remove old placeholder/tutorial language from the active game.
2. Keep the four mode combinations and both languages key-symmetric.
3. Have a native Arabic speaker review the full game copy, technical labels, dates, units and numerals.
4. Add accessible names and equivalent text controls for every 3D-only action.
5. Add keyboard navigation, focus restoration, mouse/touch alternatives, subtitles, reduced-motion and colour-independent status.
6. Tune audio cues, tactile animation, launch transition and storm alert.
7. Run a full content validation script for missing keys, unused keys and untranslated text.

**Acceptance**

- No player-facing placeholder copy remains.
- No AI-style padding, empty superlatives or repetitive sentence templates remain in UI text.
- A keyboard-only player can assemble and launch.
- A tap-only player can assemble without dragging.
- A screen reader can discover part name, selected state, fit status and action buttons even though the rendered model is 3D.
- Reduced-motion, mute and low-quality settings work across all scenes.

### Phase 10 — QA, performance, offline and release

**Tasks**

1. Run all original engine, web, content and pipeline tests.
2. Add scene/component unit tests, assembly validation tests, storm-decision determinism tests and mission-flow E2E tests.
3. Run Playwright in headed mode to inspect every scene, not just the DOM.
4. Run axe checks for all mode/language/device combinations.
5. Test desktop 1440×900, laptop 1280×800, mobile 390×844 and a small landscape device.
6. Test Chrome, Firefox and WebKit where WebGL support permits; if a browser has a known issue, show the fallback rather than a blank screen.
7. Test WebGL context loss and restore using the `WEBGL_lose_context` extension where supported.
8. Test with network disconnected after initial page load. Confirm there are zero required third-party requests.
9. Check model sizes, texture memory, JS chunk sizes, asset path base URLs and browser console errors.
10. Test a low/medium integrated GPU and one actual phone before declaring the rebuild ready.
11. Run the current demo walkthrough and all share-code paths. Preserve numeric outputs unless an explicit physics update has been approved.
12. Update README, AGENTS, HANDOFF, source credits, dependency licenses, asset provenance and build instructions.
13. Deploy from a release branch/PR, verify GitHub Actions and Pages, then tag the release only after owner review.

**Acceptance**

- All existing tests pass, with the three known NASA DAS failures still explicitly documented unless independently fixed and re-baselined.
- New tests pass.
- No serious/critical axe findings across the full matrix.
- No missing GLB, font, data or image requests.
- No required runtime request to an external service.
- 3D scenes remain usable on mobile; a low-quality or 2D fallback exists.
- All four play/presentation combinations work in EN and AR.
- No unhandled promise, React key, WebGL, `NaN`, undefined timeline or out-of-range array errors.
- Owner has a headed-browser walkthrough and release screenshots.

---

## 9. File-level implementation map

This is a proposed map, not a command to rename everything at once.

| Existing file / folder | Action |
|---|---|
| `web/src/App.tsx` | Replace site-style header/rail/footer as the main game shell. Keep entry wiring and route state where useful. |
| `web/src/navigation.ts` | Replace linear wizard assumptions with game-scene routing and action ownership. Keep valid screen IDs during migration until tests are updated. |
| `web/src/store.ts` | Split mission design from assembly transforms and flight session state. Keep engine state deterministic. |
| `web/src/engineAdapter.ts` | Retain as the only bridge to engine and static data. Add adapter methods only when they return real engine-derived values. |
| `web/src/screens/Brief.tsx` | Replace current page composition with briefing scene. Preserve scenario/objective data. |
| `web/src/screens/Build.tsx` | Retire card-first build interaction after 3D hangar is complete; keep reusable inspector/engine preview logic. |
| `web/src/screens/Orbit.tsx` | Replace SVG-first orbit layout with Earth/orbit planning scene. Preserve adapter band/green-zone calculations. |
| `web/src/screens/Launch.tsx` | Expand into launch cinematic with safe state transitions. |
| `web/src/screens/Flight.tsx` | Rebuild as Mission Control; retain charts/log/telemetry as optional panels. |
| `web/src/screens/Report.tsx` | Rebuild as debrief scene; preserve cause-chain, sources, mission code and GIBS credit. |
| `web/src/screens/Refly.tsx` | Rebuild as replay/hangar return. |
| `web/src/ui/Cadet.tsx` | Preserve the mode distinction and glossary; extend it to the new scenes. |
| `web/src/i18n/en.json`, `ar.json`, `engine-ar.json` | Use new copy source and maintain key symmetry / engine message coverage. |
| `web/src/sound.ts` | Extend existing Web Audio sound system; keep opt-in and user-gesture rules. |
| `web/src/ui/Starfield.tsx`, `starfield.css` | Use only where useful as ambience; do not confuse the background with the actual orbit scene. |
| `design/tokens.json`, `design/tokens.css`, `design/README.md` | Evolve the design tokens around the game HUD and scene overlays; preserve accessible contrast. |
| `content/parts.json`, `content/text/parts.json` | Preserve canonical part IDs and metrics; map each ID to a 3D asset in separate assembly metadata. |
| `content/rockets.json` | Preserve existing vehicle data and source labels. |
| `engine/src/` | No changes during 3D renderer/assembly/launch-cinematic phases. Add only approved additive operations modelling later. |
| `engine/test/` | Keep all original tests and add storm decisions/determinism/backward-compatibility coverage. |
| `web/test/`, `web/scripts/` | Add assembly, scene, interaction, mode matrix, accessibility and E2E tests. |
| `web/public/models/` | Add optimised GLB assets and model manifests. |
| `content/assembly/` | Add visual geometry/socket metadata, clearly separate from scientific values. |

---

## 10. QA matrix and verification requirements

### 10.1 Required combination matrix

Test every combination below. Do not test Cadet Solo and assume the other three combinations will work.

| Presentation | Play mode | Language | Viewports |
|---|---|---|---|
| Cadet | Solo | EN + AR | 1440×900, 390×844 |
| Cadet | Crew | EN + AR | 1440×900, 390×844 |
| Engineer | Solo | EN + AR | 1440×900, 390×844 |
| Engineer | Crew | EN + AR | 1440×900, 390×844 |

That is 16 core visual/flow combinations before browser/OS variation. Run axe over the same matrix where the test harness supports it.

### 10.2 Required functional tests

**Welcome / setup**
- First run, saved run, missing local storage, malformed local save, language switch and mode switch.
- Switching Cadet/Engineer does not change design, results or score.
- Switching Solo/Crew does not lose installed components or current mission.

**Assembly**
- All part IDs load a valid model/fallback.
- Correct socket compatibility.
- Invalid socket rejection.
- Rotation/flip/undo/redo/reset.
- Drag, tap-to-select + tap-to-place, keyboard place.
- Touch and pinch behaviour does not trap page scrolling.
- Frame swap and volume/mass fit results update.
- Component deployment clearance checks.
- Missing model and slow model load fallback.

**Orbit / Launch**
- Orbit mode and altitude updates.
- Band edges and green-zone boundaries.
- Rocket mass/orbit constraints.
- Launch date outside permitted range.
- Launch vehicle first-flight date check.
- Launch blocked by failed fit.
- Countdown skip / repeated click / scene unmount / reduced motion.

**Flight / operations**
- Flight timeline empty, single-day, normal and long lower-bound cases.
- Re-entry date and forecast-limited outcome.
- Storm at first day, storm at last day, multiple storms, repeated dates, no storm.
- Different decision per storm.
- Team vote all combinations and tie/no-vote fallback.
- Pause, resume, scrub, speed change while playing, event pause and date restoration after resimulation.
- Local reload while paused at a storm.
- Data storage full and buffer wipe.
- WebGL context lost/restored.

**Debrief / archive**
- Every engine outcome type.
- Mission code round-trip.
- Existing demo mission outcomes unchanged.
- Save/export/import with and without local storage.
- Best next fix and replay baseline.

### 10.3 Performance targets (provisional, verify on hardware)

These are engineering targets to validate, not claims about current performance:

- Desktop target: stable 60 FPS in the assembly scene on a typical integrated GPU at medium settings.
- Mobile target: stable 30 FPS or better at low/medium settings on the agreed reference phone. The player must be able to switch to simplified 2D telemetry if the device cannot sustain the 3D scene.
- Initial title/brief load should not preload every model variant. Load the first scene's assets and lazy-load other model families.
- Keep the first playable 3D scene's compressed model/texture transfer modest; initial target: <= 4 MB new 3D assets before optional scenes load. Target the complete model set at <= 12 MB compressed, then revise based on measured visual quality and memory. These targets may be tightened after measuring the actual GLBs.
- Clamp renderer DPR and keep high-resolution textures out of mobile by default.
- Capture frame time, draw calls, triangle counts, texture dimensions and memory where available. Do not optimise by visual guess alone.
- No canvas render loop while paused on a static scene unless a deliberate ambient animation is enabled.

### 10.4 Accessibility requirements

- All actions reachable by keyboard; clear focus and visible focus rings.
- Drag-and-drop must have a single-pointer no-drag alternative and keyboard alternative.
- Interactive controls should meet WCAG 2.2 target-size requirements (24×24 CSS pixels minimum with exceptions handled correctly); the project can keep its existing more generous target sizes for primary controls.
- No information communicated by colour alone.
- Respect reduced motion and provide an in-game motion option.
- Captions/subtitles for radio calls, launch cues and event sounds.
- User can mute immediately; no required autoplay sound.
- 3D canvas has an accessible name and an equivalent structured parts list/controls panel.
- Model selection announces component name, slot, selected/equipped status and any fit error.
- Ensure text contrast above the project's existing target in both themes/modes.

---

## 11. Risk register and blind spots

| Risk | Why it matters | Required mitigation / stop condition |
|---|---|---|
| 3D becomes a decorative viewer | Player can look at a satellite but cannot build it. | Do not call Phase 2 complete until pick, move, snap, rotate, flip, remove, inspect, deploy and undo all work. |
| Fake physics in visual controls | A panel rotation appears to change power although the engine has no attitude model. | Keep assembly transforms visual; gate consequential actions behind a tested additive engine model. |
| 3D model mapping is incomplete | One camera tier or frame can show the wrong model. | Validate all 21 exact part IDs from a generated manifest and automated tests. |
| Scene and engine state drift apart | UI may show a 6U model while engine still simulates 3U. | One source of truth for selected frame/parts; tests compare rendered manifest IDs to `MissionDesign`. |
| Storm choice is global | Choosing safe mode for one storm affects every storm. | Add per-event decisions using stable event IDs, deterministic tests and old-code fallback. |
| Randomness changes across storm branches | One response shifts the PRNG stream and silently changes another storm outcome. | Use event-keyed deterministic randomness or prove a fixed draw schedule with tests. |
| Daily timeline looks like continuous physics | Smooth motion may be mistaken for high-frequency simulation. | Label/interpolate for display only; expose daily data resolution in Engineer telemetry. |
| Battery HUD overpromises | Existing value is not a stateful battery discharge model. | Label as estimate or do not make it a live power resource. Implement a stateful battery model only with tests and validation. |
| Storm visuals imply radiation/impact | Current data does not model a CME striking the satellite. | Use data-driven density/Kp warnings; label schematic visuals and avoid literal impact/fire effects. |
| Reboost cinematic has no timing data | Engine calculates total climb but does not expose every burn time. | Add event metadata first; otherwise show aggregate reboost in the debrief only. |
| High 3D asset weight | Slow loading and mobile memory problems on GitHub Pages. | Lazy-load, compress, reuse meshes/materials, measure textures and keep fallback UI. |
| WebGL context loss | Browser/GPU can lose the context and leave a blank scene. | Listen for context loss/restore and fall back to map/telemetry. Test the loss path. |
| Mobile interaction is awkward | 3D drag/rotate is hard on a small screen and may conflict with scroll. | Tap-to-place, explicit rotate buttons, clear gestures, lower DPR, 2D fallback. |
| Four-player mode is a thin label | One player does everything and others watch. | Give each role actual decisions, ownership and a vote; test with four people on one device. |
| Crew mode leaks previous actions | Handover displays sensitive prior choices or hides needed context. | Keep one shared mission state; show what is needed for shared decision-making; no account/privacy fiction. |
| Arabic layout breaks in 3D HUD | Mixed RTL/LTR units, numbers and coordinates can collide. | Use logical CSS, deliberate LTR telemetry islands, native-speaker review and screenshots. |
| Local archive loses progress | `localStorage` may be blocked or full. | Catch errors, allow export/import and never make a save mandatory to complete a mission. |
| Audio fails in browser | Autoplay policy blocks audio or user is in a quiet setting. | Start audio only after gesture; all events readable without sound. |
| AI asset style looks generic | The game can look like a template or generated landing page. | Use Blender models, consistent materials, real interaction and a restrained art direction. Keep AI imagery secondary. |
| Copyright/licence issues | Assets/fonts/engines can bring redistribution restrictions. | Record exact licence per dependency and asset. Keep NRLMSIS restriction in documentation. |
| Live website cannot be visually inspected by the agent | Agent might rebuild from memory or old screenshot. | Phase 0 must use Playwright headed browser; if live still inaccessible, use the current built local main branch and state the limitation. |
| Scope grows without a playable slice | Project gets stuck producing models and cinematic art. | Ship in phases: one mission, one frame, one camera, panel deployment, basic launch, one storm decision, then scale variants. |

---

## 12. Complete player-facing copy source

This section is the source copy for the rebuild. It is written for an actual game interface: short lines, specific actions, natural speech and little filler. Do not add generic marketing slogans, inflated claims, fake urgency, repeated three-part sentence patterns or “AI assistant” phrasing. Use dynamic values from the engine, not made-up sample values.

**Voice rules**

- Mission Control speaks clearly and calmly. It can be tense when an event happens, but it does not shout at the player every few seconds.
- Use short instructions during action. Put detailed explanations in optional inspection/telemetry panels.
- Cadet mode uses everyday wording. Engineer mode uses the precise technical term beside the value.
- English and Arabic convey the same information, not a literal word-for-word translation.
- Arabic copy uses clear Modern Standard Arabic for mission and technical text. Have a native Arabic reviewer check place names, technical terminology and voice before release.
- Do not add exclamation marks to every success state. Do not call every warning “critical”.

### 12.1 Welcome and setup

| Key | English | العربية |
|---|---|---|
| `welcome.title` | STORMPROOF | ستورمبروف |
| `welcome.subtitle` | The satellite is yours. Keep it flying. | القمر بين يديك. أبقه في المدار. |
| `welcome.start` | Start mission | ابدأ المهمة |
| `welcome.continue` | Continue | متابعة |
| `welcome.archive` | Mission archive | سجل المهمات |
| `welcome.settings` | Settings | الإعدادات |
| `setup.presentation` | How do you want to play? | كيف تريد أن تلعب؟ |
| `setup.cadet` | Cadet | المتدرّب |
| `setup.cadet_desc` | Keep the controls clear. Learn as you go. | واجهة واضحة، وتعلّم أثناء اللعب. |
| `setup.engineer` | Engineer | المهندس |
| `setup.engineer_desc` | Show the measurements and the working details. | اعرض القياسات والتفاصيل التقنية. |
| `setup.players` | Who is on the mission? | من سيشارك في المهمة؟ |
| `setup.solo` | Solo | لاعب واحد |
| `setup.solo_desc` | One pilot runs every station. | لاعب واحد يدير جميع المحطات. |
| `setup.crew` | Crew of four | فريق من أربعة |
| `setup.crew_desc` | Four roles. One shared spacecraft. | أربعة أدوار، ومركبة واحدة. |
| `setup.confirm` | Enter mission control | ادخل إلى مركز المهمة |
| `setup.change_later` | You can change these in Settings. | يمكنك تغيير هذه الخيارات من الإعدادات. |

### 12.2 Main menu and common controls

| Key | English | العربية |
|---|---|---|
| `menu.new` | New mission | مهمة جديدة |
| `menu.resume` | Resume mission | استأنف المهمة |
| `menu.hangar` | Open hangar | افتح الحظيرة |
| `menu.archive` | Mission archive | سجل المهمات |
| `menu.settings` | Settings | الإعدادات |
| `menu.back` | Back | رجوع |
| `menu.confirm` | Confirm | تأكيد |
| `menu.cancel` | Cancel | إلغاء |
| `menu.pause` | Pause | إيقاف مؤقت |
| `menu.resume_game` | Resume | متابعة اللعب |
| `menu.restart` | Restart mission | أعد المهمة |
| `menu.quit` | Leave mission | مغادرة المهمة |
| `menu.quit_confirm` | Your current flight will stay in the archive only if it has been saved. Leave anyway? | لن تُحفظ الرحلة الحالية في السجل إلا إذا حفظتها. هل تريد المغادرة؟ |
| `common.loading` | Loading mission data… | جارٍ تحميل بيانات المهمة… |
| `common.loading_model` | Preparing spacecraft… | جارٍ تجهيز المركبة… |
| `common.retry` | Try again | حاول مجددًا |
| `common.skip` | Skip | تخطَّ |
| `common.close` | Close | إغلاق |
| `common.done` | Done | تم |
| `common.undo` | Undo | تراجع |
| `common.redo` | Redo | إعادة |
| `common.reset` | Reset | إعادة ضبط |
| `common.inspect` | Inspect | فحص |
| `common.details` | Details | التفاصيل |
| `common.on` | On | تشغيل |
| `common.off` | Off | إيقاف |

### 12.3 Mission selection and briefing

| Key | English | العربية |
|---|---|---|
| `mission.select_title` | Choose your mission | اختر مهمتك |
| `mission.select_hint` | Pick a job. Then build a satellite that can do it. | اختر المهمة، ثم صمّم قمرًا قادرًا على تنفيذها. |
| `mission.angola.title` | Watch the Cunene | راقب منطقة كونه |
| `mission.angola.card` | Keep a drought-watch satellite alive and get its images back to Funda. | أبقِ قمر مراقبة الجفاف في المدار، وأرسل صوره إلى محطة فندا. |
| `mission.angola.brief` | Cunene needs regular images. Your satellite has to pass over the region, capture useful detail and send the data back to Funda. The real Sun may shorten the mission. | تحتاج منطقة كونه إلى صور متكررة. يجب أن يمر قمرك فوقها، ويلتقط تفاصيل مفيدة، ثم يرسل البيانات إلى محطة فندا. وقد تقلّ مدة المهمة بسبب نشاط الشمس الفعلي. |
| `mission.jeddah.title` | Jeddah After Rain | جدة بعد المطر |
| `mission.jeddah.card` | Replay the 24 November 2022 flood. See whether your satellite can get a useful look through the cloud. | أعد محاكاة فيضان 24 نوفمبر 2022. اختبر قدرة قمرك على التقاط صورة مفيدة رغم السحب. |
| `mission.jeddah.brief` | Heavy rain flooded Jeddah on 24 November 2022. Your satellite can only observe the city when it passes overhead. Cloud can block an optical camera. The rain caused the flood; the Sun affects how long your satellite stays in orbit. | تسببت الأمطار الغزيرة بفيضان جدة في 24 نوفمبر 2022. لا يستطيع قمرك مراقبة المدينة إلا عند مروره فوقها، وقد تحجب السحب الكاميرا الضوئية. تسببت الأمطار بالفيضان، أما الشمس فتؤثر في مدة بقاء القمر في المدار. |
| `mission.challenge.2027.title` | Past 2027 on 1.2 million | تجاوز عام 2027 بميزانية 1.2 مليون |
| `mission.challenge.2027.body` | Keep the satellite flying into 2028. The whole mission must cost no more than 1.2 million dollars. | أبقِ القمر في المدار حتى عام 2028، على ألا تتجاوز تكلفة المهمة كاملةً 1.2 مليون دولار. |
| `mission.challenge.solar.title` | Launch into the 2024 solar maximum | أطلق خلال ذروة النشاط الشمسي في 2024 |
| `mission.challenge.solar.body` | Launch in 2024, when solar activity was near its peak, and meet every mission goal. | أطلق في عام 2024، حين كان النشاط الشمسي قريبًا من ذروته، وحاول تحقيق جميع أهداف المهمة. |
| `mission.challenge.storm.title` | Launch into the February 2022 storm | أطلق قبل عاصفة فبراير 2022 |
| `mission.challenge.storm.body` | Launch on 1 February 2022, shortly before the recorded storm, and meet every mission goal. | أطلق في 1 فبراير 2022، قبل العاصفة المسجلة بفترة قصيرة، وحاول تحقيق جميع أهداف المهمة. |
| `brief.objectives` | Mission objectives | أهداف المهمة |
| `brief.threat` | What could go wrong | ما الذي قد يعرقل المهمة؟ |
| `brief.notes` | Mission notes | ملاحظات المهمة |
| `brief.accept` | Accept mission | اقبل المهمة |
| `brief.change_mission` | Choose another mission | اختر مهمة أخرى |
| `brief.target` | Target area | المنطقة المستهدفة |
| `brief.deadline` | Event date | تاريخ الحدث |
| `brief.requirement.revisit` | Pass over the target often enough. | مر فوق المنطقة المستهدفة بالمعدل المطلوب. |
| `brief.requirement.gsd` | Capture the level of detail this mission needs. | التقط الصور بالدقة التي تحتاجها المهمة. |
| `brief.requirement.data` | Send enough data to the ground station. | أرسل كمية البيانات المطلوبة إلى المحطة الأرضية. |
| `brief.requirement.lifetime` | Keep the satellite alive for the required time. | أبقِ القمر في المدار طوال المدة المطلوبة. |
| `brief.requirement.cost` | Stay within the mission budget. | التزم بميزانية المهمة. |
| `brief.requirement.event` | Get a useful observation within the event window. | التقط صورة مفيدة ضمن نافذة الحدث. |
| `brief.limit.jeddah1` | One small satellite revisits a location every few days. It cannot give an hours-ahead flood warning. | يمر القمر الصغير فوق الموقع مرة كل بضعة أيام، لذلك لا يستطيع تقديم إنذار قبل الفيضان بساعات. |
| `brief.limit.jeddah2` | The Sun affects satellite lifetime. It did not cause the rain. | تؤثر الشمس في مدة بقاء القمر في المدار، لكنها لم تتسبب في هطول الأمطار. |
| `brief.limit.jeddah3` | The 6U radar camera is a design study, not a flown instrument. | الكاميرا الرادارية المخصصة لقمر 6U دراسة تصميمية، وليست جهازًا سبق إطلاقه على قمر بهذا الحجم. |
| `brief.limit.data` | Some event figures and estimates come from secondary sources. See Sources for the details. | تستند بعض أرقام الحدث والتقديرات إلى مصادر ثانوية. راجع قسم المصادر للتفاصيل. |

### 12.4 Hangar and assembly

| Key | English | العربية |
|---|---|---|
| `hangar.title` | Satellite hangar | حظيرة الأقمار |
| `hangar.subtitle` | Build the spacecraft that will fly this mission. | جهّز القمر الذي سينفّذ هذه المهمة. |
| `hangar.frame` | Satellite frame | هيكل القمر |
| `hangar.frame.1u` | 1U frame | هيكل 1U |
| `hangar.frame.3u` | 3U frame | هيكل 3U |
| `hangar.frame.6u` | 6U frame | هيكل 6U |
| `hangar.rack` | Parts rack | رف المكونات |
| `hangar.mounts` | Mounting points | نقاط التثبيت |
| `hangar.hint.start` | Pick a part from the rack and fit it to the satellite. | اختر مكونًا من الرف وثبّته على القمر. |
| `hangar.hint.rotate` | Rotate the part before you lock it in. | أدر المكون قبل تثبيته. |
| `hangar.hint.camera` | Drag the empty space to look around the spacecraft. | اسحب المساحة الفارغة لتدُر حول القمر. |
| `hangar.hint.touch` | Tap a part, then tap a mounting point. | المس المكون، ثم المس نقطة التثبيت. |
| `hangar.rotate_cw` | Rotate clockwise | أدر مع عقارب الساعة |
| `hangar.rotate_ccw` | Rotate counter-clockwise | أدر عكس عقارب الساعة |
| `hangar.flip` | Flip part | اقلب المكون |
| `hangar.attach` | Install part | ثبّت المكون |
| `hangar.detach` | Remove part | أزل المكون |
| `hangar.deploy` | Test deployment | اختبر آلية النشر |
| `hangar.explode` | Exploded view | عرض تفكيكي |
| `hangar.hide_shell` | Hide outer shell | أخفِ الغلاف الخارجي |
| `hangar.show_shell` | Show outer shell | أظهر الغلاف الخارجي |
| `hangar.camera.front` | Front view | منظر أمامي |
| `hangar.camera.top` | Top view | منظر علوي |
| `hangar.camera.side` | Side view | منظر جانبي |
| `hangar.camera.orbit` | Free orbit | دوران حر |
| `hangar.reset_view` | Reset view | إعادة ضبط المنظور |
| `hangar.undo` | Undo last change | تراجع عن آخر تغيير |
| `hangar.redo` | Redo change | أعد التغيير |
| `hangar.reset_design` | Reset build | أعد ضبط التصميم |
| `hangar.reset_confirm` | Remove the installed parts and start again? | هل تريد إزالة المكونات المثبتة والبدء من جديد؟ |
| `hangar.socket_wrong` | This part does not fit this mount. | هذا المكون لا يناسب نقطة التثبيت هذه. |
| `hangar.socket_blocked` | This space is already occupied. | هذه المساحة مشغولة بالفعل. |
| `hangar.deploy_blocked` | Deployment is blocked by another component. | يتعذر نشر هذا الجزء بسبب وجود مكون آخر في مساره. |
| `hangar.install_ok` | Part installed. | تم تثبيت المكون. |
| `hangar.fit_title` | Build check | فحص التصميم |
| `hangar.fit_ready` | The design is ready for orbit planning. | التصميم جاهز للانتقال إلى إعداد المدار. |
| `hangar.fit_issues` | Fix the marked items before launch. | أصلح العناصر المحددة قبل الإطلاق. |
| `hangar.next_orbit` | Set the orbit | اضبط المدار |

**Part names:** preserve the canonical catalogue names from `content/text/parts.json` and its Arabic translations. Do not invent new performance attributes or rename IDs. Use the exact catalogue selection to choose the 3D asset variant.

### 12.5 Orbit and launch preparation

| Key | English | العربية |
|---|---|---|
| `orbit.title` | Orbit planning | إعداد المدار |
| `orbit.subtitle` | Change the orbit and watch the mission trade-offs. | غيّر المدار ولاحظ أثر ذلك في المهمة. |
| `orbit.altitude` | Altitude | الارتفاع |
| `orbit.type` | Orbit type | نوع المدار |
| `orbit.sso` | Sun-synchronous | متزامن مع الشمس |
| `orbit.iss` | 51.6° inclination | ميل 51.6° |
| `orbit.target` | Mission target | هدف المهمة |
| `orbit.ground_station` | Ground station | المحطة الأرضية |
| `orbit.green_zone` | All tracked goals pass between {lo} and {hi} km. | تتحقق جميع الأهداف التي يتابعها النظام بين {lo} و{hi} كم. |
| `orbit.no_green_zone` | No altitude in this range meets every tracked goal. | لا يوجد ارتفاع ضمن هذا النطاق يحقق جميع الأهداف التي يتابعها النظام. |
| `orbit.drag_warning` | Too low: atmospheric drag shortens the mission. | المدار منخفض جدًا؛ السحب الجوي يقلل مدة المهمة. |
| `orbit.disposal_warning` | Too high: the design fails the FCC five-year disposal rule. | المدار مرتفع جدًا؛ التصميم لا يحقق قاعدة التخلص الخاصة بهيئة FCC خلال خمس سنوات. |
| `orbit.fit_fail` | This rocket cannot carry the spacecraft into the selected orbit. | لا يستطيع هذا الصاروخ حمل القمر إلى المدار المحدد. |
| `orbit.date` | Launch date | تاريخ الإطلاق |
| `orbit.sun_forecast` | 2019 forecast | توقعات 2019 |
| `orbit.sun_truth` | Observed Sun | الشمس المرصودة |
| `orbit.continue` | Review launch | راجع الإطلاق |
| `launch.title` | Launch control | تحكم الإطلاق |
| `launch.rocket` | Launch vehicle | مركبة الإطلاق |
| `launch.checks` | Final checks | الفحوص النهائية |
| `launch.checks_running` | Running checks… | جارٍ إجراء الفحوص… |
| `launch.ready` | All required checks pass. | نجحت جميع الفحوص المطلوبة. |
| `launch.blocked` | Launch is on hold. Fix the failed checks first. | الإطلاق متوقف. أصلح الفحوص غير الناجحة أولًا. |
| `launch.countdown` | Countdown | العد التنازلي |
| `launch.abort` | Abort launch | أوقف الإطلاق |
| `launch.skip` | Skip sequence | تخطَّ التسلسل |
| `launch.t_minus` | T–{n} | T–{n} |
| `launch.ignition` | Ignition. | اشتعال المحركات. |
| `launch.liftoff` | Liftoff. | انطلق الصاروخ. |
| `launch.stage` | Stage separation. | انفصال المرحلة. |
| `launch.fairing` | Payload fairing clear. | انفصل غطاء الحمولة. |
| `launch.insertion` | Orbit insertion complete. | اكتمل الوصول إلى المدار. |
| `launch.separation` | Spacecraft separation confirmed. | تأكد انفصال القمر عن الصاروخ. |
| `launch.panels` | Solar wings deployed. | نُشرت الألواح الشمسية. |
| `launch.signal` | Signal acquired. Mission control has the spacecraft. | تم التقاط الإشارة. أصبح القمر على اتصال بمركز المهمة. |
| `launch.enter_ops` | Enter mission control | ادخل إلى مركز المهمة |

### 12.6 Orbital Mission Control

| Key | English | العربية |
|---|---|---|
| `ops.title` | Mission control | مركز المهمة |
| `ops.follow` | Follow satellite | تتبّع القمر |
| `ops.earth_view` | Earth view | عرض الأرض |
| `ops.map_view` | Mission map | خريطة المهمة |
| `ops.play` | Resume flight | استأنف الرحلة |
| `ops.pause` | Pause flight | أوقف الرحلة مؤقتًا |
| `ops.speed` | Time speed | سرعة الزمن |
| `ops.day` | Day {day} | اليوم {day} |
| `ops.altitude` | Altitude | الارتفاع |
| `ops.air` | Air density | كثافة الغلاف الجوي |
| `ops.sun` | Sun activity | نشاط الشمس |
| `ops.geomagnetic` | Geomagnetic activity | النشاط المغناطيسي الأرضي |
| `ops.data_stored` | Data on board | البيانات المخزنة |
| `ops.data_sent` | Data sent | البيانات المرسلة |
| `ops.data_lost` | Data lost | البيانات المفقودة |
| `ops.window_approach` | Target pass approaching | اقتراب مرور فوق الهدف |
| `ops.capture` | Capture image | التقط صورة |
| `ops.capture_missed` | Observation window missed. No image was collected. | فاتت نافذة الرصد، ولم تُلتقط صورة. |
| `ops.capture_blocked` | This camera cannot get a usable image in these conditions. | لا تستطيع هذه الكاميرا التقاط صورة صالحة في هذه الظروف. |
| `ops.contact_approach` | Ground-station contact approaching | اقتراب الاتصال بالمحطة الأرضية |
| `ops.transmit` | Transmit data | أرسل البيانات |
| `ops.transmit_done` | {amount} MB sent to Funda. | تم إرسال {amount} MB إلى فندا. |
| `ops.no_contact` | No ground-station contact is available now. | لا يوجد اتصال متاح بالمحطة الأرضية الآن. |
| `ops.buffer_full` | The data buffer is full. New data may be lost. | ذاكرة البيانات ممتلئة. قد تُفقد البيانات الجديدة. |
| `ops.battery_estimate` | Estimated battery reserve | تقدير احتياطي البطارية |
| `ops.power_margin` | Power margin | هامش الطاقة |
| `ops.forecast_tag` | Forecast data | بيانات متوقعة |
| `ops.observed_tag` | Observed data | بيانات مرصودة |
| `ops.no_data` | No reading available for this day. | لا تتوفر قراءة لهذا اليوم. |
| `ops.data_loss` | {amount} MB of data were lost today. | فُقدت اليوم {amount} MB من البيانات. |
| `ops.reentry` | The satellite has re-entered the atmosphere. | عاد القمر إلى الغلاف الجوي. |
| `ops.still_flying` | The satellite is still in orbit. | لا يزال القمر في المدار. |
| `ops.forecast_limit` | Still in orbit at the end of the forecast: at least {years} years. | ظل القمر في المدار حتى نهاية التوقعات لمدة لا تقل عن {years} سنة. |
| `ops.visual_note` | The space-weather visual is illustrative. The telemetry values come from the mission data. | المؤثرات المرئية للطقس الفضائي توضيحية، أما قياسات لوحة المعلومات فتأتي من بيانات المهمة. |

### 12.7 Storm warning and crew decisions

| Key | English | العربية |
|---|---|---|
| `storm.title` | Geomagnetic storm detected | رُصدت عاصفة مغناطيسية أرضية |
| `storm.date` | {date} · Kp {kp} | {date} · Kp {kp} |
| `storm.body` | A storm record has reached this mission date. Choose how the spacecraft should respond. | وصل سجل العاصفة إلى تاريخ هذه المهمة. اختر طريقة استجابة القمر. |
| `storm.ride_out` | Ride out | واصل التشغيل |
| `storm.ride_out_desc` | Keep the payload on. The current model includes a game-balanced chance of a computer reset and lost stored data. | أبقِ الحمولة قيد التشغيل. يتضمن النموذج الحالي احتمالًا توازنيًا داخل اللعبة لإعادة تشغيل الحاسوب وفقدان البيانات المخزنة. |
| `storm.safe_mode` | Safe mode | الوضع الآمن |
| `storm.safe_mode_desc` | Turn the payload off for this storm day. No new images are collected today. | أوقف الحمولة خلال يوم العاصفة. لن تُلتقط صور جديدة اليوم. |
| `storm.choose` | Choose response | اختر الاستجابة |
| `storm.continue` | Apply decision and continue | طبّق القرار وتابع |
| `storm.vote` | Crew vote | تصويت الطاقم |
| `storm.votes` | {count} of 4 votes cast | تم تسجيل {count} من 4 أصوات |
| `storm.tie` | Tie. The Systems Lead breaks it. | تعادل التصويت. يحسم قائد الأنظمة القرار. |
| `storm.saved` | Decision recorded for this event. | سُجّل القرار لهذا الحدث. |
| `storm.no_event` | No qualifying storm alert on this day. | لا يوجد تنبيه عاصفة مستوفٍ للشروط في هذا اليوم. |

### 12.8 Crew stations and handover

| Key | English | العربية |
|---|---|---|
| `crew.systems` | Systems Lead | قائد الأنظمة |
| `crew.science` | Science Officer | مسؤول العلوم |
| `crew.power` | Power & Spacecraft Engineer | مهندس الطاقة والمركبة |
| `crew.orbit` | Orbit & Communications Officer | مسؤول المدار والاتصالات |
| `crew.handover` | Pass control to {role}. | سلّم التحكم إلى {role}. |
| `crew.ready` | The station is yours. | المحطة الآن تحت مسؤوليتك. |
| `crew.approve` | Approve mission plan | اعتمد خطة المهمة |
| `crew.discuss` | Discuss with crew | ناقش القرار مع الطاقم |
| `crew.optional_name` | Name (optional) | الاسم (اختياري) |
| `crew.all_votes` | Waiting for the crew… | بانتظار تصويت الطاقم… |

### 12.9 Mission debrief and replay

| Key | English | العربية |
|---|---|---|
| `debrief.title` | Mission debrief | مراجعة المهمة |
| `debrief.complete` | Mission complete | اكتملت المهمة |
| `debrief.incomplete` | Mission incomplete | لم تكتمل المهمة |
| `debrief.reentered` | Re-entered on {date} | عاد إلى الغلاف الجوي في {date} |
| `debrief.alive` | Still in orbit on {date}. | لا يزال في المدار في {date}. |
| `debrief.lower_bound` | Still in orbit at the end of the forecast: at least {years} years. | ظل في المدار حتى نهاية التوقعات: {years} سنوات على الأقل. |
| `debrief.sun_took` | The real Sun took {days} days from the plan. | قلّصت ظروف الشمس الفعلية مدة الخطة بمقدار {days} يومًا. |
| `debrief.sun_gave` | The real Sun gave the mission {days} extra days. | منحت ظروف الشمس الفعلية المهمة {days} يومًا إضافيًا. |
| `debrief.causes` | Why it happened | أسباب النتيجة |
| `debrief.requirements` | Mission objectives | أهداف المهمة |
| `debrief.storm_log` | Storm decisions | قرارات العواصف |
| `debrief.best_fix` | Best next change | أفضل تعديل تالٍ |
| `debrief.apply_fix` | Load this design | حمّل هذا التصميم |
| `debrief.patch` | Mission patch | شارة المهمة |
| `debrief.score` | Score | النتيجة |
| `debrief.stars` | Stars | النجوم |
| `debrief.fly_again` | Fly again | أعد الإطلاق |
| `debrief.change_design` | Change the design | عدّل التصميم |
| `debrief.archive` | Save to mission archive | احفظ في سجل المهمات |
| `debrief.copy_code` | Copy mission code | انسخ رمز المهمة |
| `debrief.code_copied` | Mission code copied. | تم نسخ رمز المهمة. |
| `debrief.new_mission` | Choose another mission | اختر مهمة أخرى |

### 12.10 Errors, loading and fallback states

| Key | English | العربية |
|---|---|---|
| `error.webgl` | 3D view is unavailable on this device. You can continue with the mission map and telemetry. | العرض ثلاثي الأبعاد غير متاح على هذا الجهاز. يمكنك متابعة المهمة باستخدام الخريطة وبيانات القياس. |
| `error.webgl_lost` | The graphics view paused. Restore it or continue in map view. | توقّف العرض الرسومي مؤقتًا. أعد تشغيله أو تابع باستخدام الخريطة. |
| `error.model` | This part could not load. A basic model is shown instead. | تعذّر تحميل هذا المكون. يظهر نموذج بديل مبسّط. |
| `error.data` | Mission data did not load. Retry before launching. | لم تُحمّل بيانات المهمة. أعد المحاولة قبل الإطلاق. |
| `error.save` | This browser could not save the mission locally. Export a copy to keep it. | تعذّر حفظ المهمة في هذا المتصفح. صدّر نسخة للاحتفاظ بها. |
| `error.invalid_code` | This mission code is not valid. Check it and try again. | رمز المهمة غير صالح. تحقّق منه ثم حاول مجددًا. |
| `error.offline_ok` | Offline mission data is ready. | بيانات المهمة متاحة دون اتصال بالإنترنت. |
| `error.offline_missing` | This asset is not stored on this device yet. Connect once to load it. | لم يُحفظ هذا الملف على الجهاز بعد. اتصل بالإنترنت مرة واحدة لتحميله. |
| `error.try_map` | Open 2D mission map | افتح خريطة المهمة ثنائية الأبعاد |

### 12.11 Controls help

| Key | English | العربية |
|---|---|---|
| `help.mouse_orbit` | Drag empty space to rotate the view. | اسحب المساحة الفارغة لتدوير المنظور. |
| `help.mouse_zoom` | Use the wheel to zoom. | استخدم عجلة الفأرة للتكبير والتصغير. |
| `help.part_drag` | Drag a part to a highlighted mount. | اسحب المكون إلى نقطة تثبيت مضاءة. |
| `help.part_tap` | Tap a part, then tap a mount. | المس المكون، ثم المس نقطة التثبيت. |
| `help.keyboard_rotate` | Use the arrow keys to rotate the selected part. | استخدم الأسهم لتدوير المكون المحدد. |
| `help.keyboard_confirm` | Press Enter to install. | اضغط Enter للتثبيت. |
| `help.keyboard_escape` | Press Escape to cancel the current action. | اضغط Escape لإلغاء الإجراء الحالي. |
| `help.flight_space` | Space: pause or resume flight. | مفتاح المسافة: إيقاف الرحلة مؤقتًا أو استئنافها. |
| `help.flight_left_right` | Left / Right: step through the timeline. | السهمان الأيمن والأيسر: التنقل في الخط الزمني. |

---

## 13. Editorial rules: keep the game copy human and specific

The supplied Wikipedia link leads to a community-maintained advice page, not a validated AI detector and not a universal writing rulebook. It explicitly says its list is descriptive, that the indicators are not proof of AI authorship, and that some examples may not apply outside Wikipedia. Treat it as a useful warning list, not a “humanizer” recipe.

For STORMPROOF copy:

- Prefer a specific line tied to the player's current action over a broad statement about the importance of space.
- Use ordinary verbs: install, rotate, inspect, launch, pause, send, re-enter.
- Avoid inflated claims such as “revolutionary”, “seamless”, “unprecedented”, “next-generation” and “immersive experience” in player UI.
- Avoid repeatedly framing text as “not X, but Y”.
- Do not use “serves as”, “stands as” or “represents” where a direct verb works.
- Avoid repeating the same three-clause rhythm on every screen.
- Do not make every sentence a slogan. Some labels should simply be labels.
- Do not overuse em dashes, colon-led explanations or title-case headings.
- Avoid false certainty and invented quotes from mission control.
- Keep source-specific technical copy factual. Do not turn a game-balanced result into a scientific claim.
- Read all text aloud. Rewrite any line that sounds like a slide deck instead of something a player would see during play.

---

## 14. Second-pass verification protocol (mandatory before calling the plan complete)

The implementation agent must perform this pass after writing code and before marking a milestone complete. The owner also asked for a second verification pass on the plan itself; this checklist is the plan review and the final execution gate.

### 14.1 Source-of-truth audit

- [ ] Re-open `AGENTS.md`, `HANDOFF.md`, `ISSUES.md`, `README.md`, `DEMO.md` and the current source files; confirm they still match this document.
- [ ] Confirm the main branch HEAD used for the work and record it.
- [ ] Confirm all 21 current catalogue part IDs and both existing launch-vehicle IDs still exist.
- [ ] Confirm all current scenario IDs, challenge IDs and demo mission codes still exist.
- [ ] Confirm every value shown in the new game has a source: engine output, shipped data, computed display value or explicitly game-balanced rule.
- [ ] Confirm no live-network dependency was added.

### 14.2 Game-feel audit

- [ ] Can a new player enter from the title screen and reach a mission without feeling like they are navigating a web form?
- [ ] Can the player manipulate a real 3D satellite, install and remove parts, rotate/flip components and test deployment?
- [ ] Does the selected part visibly change the assembled craft?
- [ ] Does launch show a recognisable vehicle departure and satellite deployment?
- [ ] After orbit insertion, is the player in a live-feeling mission-control scene rather than another document page?
- [ ] Does a storm pause feel like a meaningful decision, with the actual date and telemetry visible?
- [ ] Does the game show the result of the selected response in both the spacecraft view and mission log?
- [ ] Can the player continue after the main event and reach a clear debrief?

### 14.3 Scientific-integrity audit

- [ ] Every numeric readout matches engine/data output or is explicitly game-balanced.
- [ ] Battery is not presented as a continuous state-of-charge system until such a model exists.
- [ ] Storm visuals do not claim a CME/flare impact that is not represented by source data and engine calculations.
- [ ] Density/altitude interpolation is visually smooth but does not claim extra simulation time resolution.
- [ ] Reboost animations are tied to engine-exposed event dates, or omitted if the engine does not expose those dates.
- [ ] No new physical outcome is attributed to attitude, panel orientation, camera pointing or manual burn without a validated engine change.
- [ ] Existing known limits remain visible in docs and, where relevant, in the game.

### 14.4 Four-mode audit

- [ ] Cadet Solo completes all mission flows.
- [ ] Cadet Crew completes all mission flows and storm votes.
- [ ] Engineer Solo completes all mission flows.
- [ ] Engineer Crew completes all mission flows and storm votes.
- [ ] Cadet/Engineer changes wording and instrument depth only; values and score stay identical.
- [ ] Solo/Crew changes interaction ownership only; physics and score stay identical.
- [ ] EN/AR work in every combination.

### 14.5 Accessibility and reliability audit

- [ ] Drag has a click/tap alternative and keyboard alternative.
- [ ] All controls can be discovered by keyboard and screen reader.
- [ ] Sound can be muted and does not autoplay before user input.
- [ ] Reduced-motion setting is respected in every scene.
- [ ] 2D fallback works after WebGL failure/context loss.
- [ ] No critical information is conveyed only by colour, animation or audio.
- [ ] Local storage disabled/full/corrupt does not crash the experience.
- [ ] Mobile scroll, pinch and scene gestures do not fight one another.

### 14.6 Code and release audit

- [ ] `pnpm test` passes.
- [ ] `cd pipeline && uv run pytest -q` passes.
- [ ] `pnpm --filter @stormproof/web build` passes.
- [ ] `node web/scripts/test-i18n.mjs` passes.
- [ ] `node web/scripts/smoke.mjs` passes for supported modes/flow.
- [ ] Playwright headed review completed at 1440×900 and 390×844.
- [ ] axe has no serious/critical findings.
- [ ] Existing engine golden tests, Angola hashes and demo outputs remain unchanged unless approved and deliberately re-baselined.
- [ ] `HANDOFF.md`, `README.md`, `AGENTS.md`, asset credits and dependency licence notes are current.
- [ ] Final branch diff contains no scratch files, secrets, generated caches or unused test assets.
- [ ] A final owner-facing report states what is complete, what is not complete, known limitations and how to run the game.

### 14.7 Independent review questions

Before release, ask a person who did not build the interface to complete these tasks without coaching:

1. Select a mission and explain the objective in their own words.
2. Install the requested camera and solar panels in the 3D hangar.
3. Rotate the satellite, inspect the other side and deploy its panels.
4. Identify one build issue and correct it.
5. Launch the mission and describe what happened during separation/deployment.
6. Find the spacecraft's location and current altitude during flight.
7. Explain what the storm warning means and choose a response.
8. Find the mission result and explain why the satellite lived or re-entered.

Record where they hesitate, misread a control or need help. Fix those issues before adding optional effects.

---

## 15. Research and technical references

References were checked on 18 December 2026. Use official documentation as the authority for library and standards behaviour; verify exact versions again when installing.

### Game design and interaction

1. Hunicke, LeBlanc and Zubek, **MDA: A Formal Approach to Game Design and Game Research** (AAAI, 2004). Useful for checking that mechanics, player dynamics and intended experience reinforce one another rather than adding isolated animation.  
   https://aaai.org/papers/ws04-04-001-mda-a-formal-approach-to-game-design-and-game-research/
2. Nielsen Norman Group, **10 Usability Heuristics for User Interface Design**. Especially system-status visibility, real-world mapping, user control, error prevention, recognition and recovery.  
   https://www.nngroup.com/articles/ten-usability-heuristics/
3. Nielsen Norman Group, **Visibility of System Status**. Useful for immediate feedback when a part is picked up, installed, rejected or when mission state changes.  
   https://www.nngroup.com/articles/visibility-system-status/
4. W3C, **WCAG 2.2 — Dragging Movements (2.5.7)**. A dragging action needs a single-pointer alternative unless dragging is essential.  
   https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements
5. W3C, **WCAG 2.2 — Target Size (Minimum) (2.5.8)**. The criterion generally requires at least 24×24 CSS-pixel pointer targets subject to its stated exceptions.  
   https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum

### 3D runtime and assets

6. React Three Fiber, **Installation**. Current docs state that Fiber v9 pairs with React 19 and support Vite projects.  
   https://r3f.docs.pmnd.rs/getting-started/installation
7. React Three Fiber, **Project repository and licence** (MIT).  
   https://github.com/pmndrs/react-three-fiber
8. Three.js, **GLTFLoader**. Loads glTF 2.0 assets and documents supported extensions.  
   https://threejs.org/docs/pages/GLTFLoader.html
9. Three.js, **Licence** (MIT).  
   https://threejs.org/license/
10. pmndrs/drei, **Repository and licence** (MIT). Optional helpers for React Three Fiber; add only the helpers required.  
    https://github.com/pmndrs/drei
11. Three.js Manual, **Cleanup**. Geometries, materials and textures require explicit disposal when resources are dynamically replaced or unloaded.  
    https://threejs.org/manual/pages/cleanup.html
12. Rapier, **About Rapier**. Free/open source Apache 2.0 physics engine; optional only if rigid-body physics is genuinely required.  
    https://www.rapier.rs/docs/

### Browser constraints and alternatives

13. Godot, **Licence**. Godot is free and open source under the MIT licence.  
    https://godotengine.org/license/
14. Godot, **Exporting for the Web**. Web exports require WebAssembly and WebGL 2.0; the current docs describe renderer and threading/cross-origin-isolation caveats.  
    https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html
15. Unity, **Unity Personal**. Current eligibility page states less than USD 200,000 in revenue and funds raised during the preceding 12 months; this is why Unity is not the unconditional zero-cost recommendation here.  
    https://unity.com/products/unity-personal
16. MDN, **WebGL context lost event**. Required recovery path for a renderer that loses its drawing buffer.  
    https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/webglcontextlost_event
17. MDN, **Web Audio autoplay guidance**. Audio should be started/resumed in response to a user gesture and should not be assumed to autoplay.  
    https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay
18. Microsoft, **Playwright MCP**. The current server supports Claude Desktop and is released under Apache-2.0. Its repository notes that the CLI + Skills approach may be more token-efficient for coding agents, while MCP is useful for persistent, iterative browser inspection.  
    https://github.com/microsoft/playwright-mcp

### AI-writing reference supplied by the owner

19. Wikipedia, **Signs of AI writing** (overview).  
    https://en.wikipedia.org/wiki/Signs_of_AI_writing
20. Wikipedia, **Wikipedia:Signs of AI writing** (the linked community-maintained advice page). It expressly describes patterns as observations rather than rules or proof of authorship; use as an editorial warning, not a detector.  
    https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing

---

## 16. Final definition of done

The rebuild is ready for owner review only when all of the following are true:

- It opens like a game, not a website.
- The player builds a visibly changing 3D satellite with their hands.
- Components can be picked up, mounted, rotated, flipped, detached, inspected and deployed.
- The launch sequence shows the rocket leaving the pad and the spacecraft entering orbit.
- Mission Control is an active orbital scene. The player can see the spacecraft move over Earth and follow the actual mission data.
- Real solar/geomagnetic records are presented accurately, and storm decisions have individual, deterministic consequences.
- The player has a reason to stay in orbit and keep watching after liftoff.
- Cadet and Engineer both work in Solo and Crew modes.
- English and Arabic both work.
- Science values remain trustworthy, known limitations remain disclosed, and all legacy golden/demo tests are intact.
- The game remains offline-capable, accessible, responsive and recoverable if 3D is unavailable.
- A second verification pass has been completed and recorded.

**Build the playable core first. Do not spend the schedule polishing a cinematic while assembly, mission decisions or the four play combinations are still fake.**
