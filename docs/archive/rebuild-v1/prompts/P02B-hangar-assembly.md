# Rebuild Phase 2B: hangar and 3D assembly interaction

**Model:** Claude Code, Opus 5.5 (effort: high) · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p02b-hangar-assembly` · **Prerequisite:** "Rebuild Phase 2A … DONE"

<role>
You are a senior game UX engineer building the tactile heart of the game: a 3D CubeSat assembly bench where players pick up real parts, rotate, fit, remove and deployment-test them. Your standard: a first-time player installs a camera, rotates the craft and deploys a panel without reading instructions. The keyboard and tap-only player gets the same result.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md`, `docs/rebuild/BRIEF_VALIDATION.md` (A10, A11, A16) and brief §4.5 (all), §5.1–5.3, §6.2–6.3, §8 "Phase 2", §10.2 "Assembly", §10.4, §11 (first four risks), §12.4, §12.11.
- Inputs from 2A: `content/assembly/parts-visual.json`, `content/assembly/sockets.json`, the GLBs in `web/public/models/satellite/`, `fallbackMeshes.ts`, and `GameCanvas` from Phase 1.
- Code to read: `web/src/screens/Build.tsx`, `web/src/ui/PartDetail.tsx`, `web/src/ui/PartLab.tsx`, `web/src/ui/ReqTracker.tsx`, `web/src/store.ts`, and the `engineAdapter.ts` functions `partsFor`, `partById`, `simulate`, `knockOnTrail`.
- Current Build = "equipment bay": a 2D exploded map + option cards + live gauges + goal tracker. Its engine-backed previews ("If you equip it: fixes/breaks, score Δ, gauge Δ") are valuable and move into the compact inspector.
</context>

<task>
1. **Assembly state** `web/src/game/state/assemblyStore.ts` (Zustand, separate from `useMission`):
   - installed parts per socket, orientation step and flip per installed part;
   - selection, ghost preview, camera preset, exploded/hide-shell flags;
   - an **undo/redo stack** of *completed* actions only (install, remove, rotate, flip, frame change, reset);
   - draft persistence in guarded localStorage (corrupt or blocked storage → start clean and show `error.save` once).
   Transforms during a drag stay in refs, never in the store (brief §6.2).
2. **Single source of truth (risk register §11):** catalogue selection still lives in `MissionDesign.parts[slot]` and `formFactor`. Install, swap and remove call the existing store actions so the engine re-runs. Removing a part is a visual "empty socket". The engine always needs a part per slot, so the design keeps its previous ID until another is installed. Show the slot as "not installed: launch blocked" (a game rule, documented in `content/assembly/RULES.md` and tagged `game-balanced`). Visual transforms never reach the engine.
3. **`AssemblyValidator.ts`** (pure, tested first with `superpowers:test-driven-development`):
   - socket compatibility (`accepts` ⊇ family): a wrong socket → `hangar.socket_wrong`;
   - occupied → `hangar.socket_blocked`;
   - deployment clearance: sweep the wing or antenna clearance envelope through its clip range against installed parts' bounds → `hangar.deploy_blocked` naming the colliding part;
   - every rule tagged in `RULES.md` with its status (`game-balanced` unless sourced).
4. **Hangar scene** `web/src/game/scenes/HangarScene.tsx` + `web/src/game/assembly/*`:
   - Workbench lighting (local rig, no HDRI).
   - Frame selector 1U/3U/6U. Changing the frame keeps compatible installs and returns the rest to the rack with a toast.
   - Component rack: 3D thumbnails for the selected slot's parts. A tier label is the name only, and the engine numbers sit in the inspector.
   - Pick → ghost follows the pointer → valid sockets highlight (shape + label, not colour alone) → snap on drop, or reject with the reason and the part returns to the rack. A part can never be lost off-scene.
   - Tap-part then tap-socket alternative. Keyboard: Tab through the rack and sockets; Enter picks or installs; arrows rotate; `F` flips; `Delete` removes; Escape cancels (brief §12.11).
   - Rotate CW/CCW and Flip buttons, used through the orientation steps in `parts-visual.json`.
   - Detach a part back to the rack. Exploded view and hide-shell view. A deploy test (wings and antenna, reduced-motion = final pose).
   - Camera presets Front / Top / Side / Free orbit + Reset view.
   - Undo / Redo / Reset build (confirm dialog, brief §12.4 `hangar.reset_confirm`).
   - Feedback on every action, all four parts (brief §5.3): pointer-down acknowledge, state change, engine consequence (gauges and goals update), recovery message. Sound cues hook into `web/src/sound.ts`; sound stays off by default.
5. **Compact inspector** (HTML overlay): the selected part's catalogue values from the engine, the "if you equip it" preview (reuse the logic in `Build.tsx`/`PartDetail`), the goal tracker strip (`ReqTracker`), and the fit status (`hangar.fit_title/ready/issues`). Not six big gauges above the craft (brief §4.5 layout).
6. **Accessible mirror (A11):** a structured list of sockets and installed parts with name, slot, equipped state and fit error, as buttons that drive the same actions, with `aria-live` announcements for install/remove/reject. The 3D canvas has an accessible name.
7. **Mounting:** the hangar replaces the Build screen's main view when WebGL is available. Fallback = the existing equipment bay (kept intact). The classic flow at `#classic` (if Phase 3 already exists) or the default flow (if not) must still reach Orbit.
8. **Copy:** add the brief §12.4 and §12.11 keys to en/ar (symmetric), with Cadet overrides only where the brief implies them.
9. **Tests:**
   - Vitest for the validator, the undo/redo reducer, persistence (blocked/corrupt storage), and frame-change rules.
   - Playwright E2E `qa/rebuild/e2e-hangar.mjs`, run headed (a real browser window): install a camera by drag, by tap-tap and by keyboard; reject a wrong socket; rotate, flip, undo, redo; deploy test; frame swap; reset with confirm. After each, assert through the accessible mirror that the rendered part IDs equal `MissionDesign.parts`. Run at 1440×900 and 390×844, EN and AR.
</task>

<constraints>
- MUST NOT change engine values via visual transforms. MUST NOT store 60 fps transforms in Zustand.
- MUST NOT ship a control that does nothing. Rotation and flip are visual-only and say so in the Engineer inspector ("visual placement; does not change the simulation").
- Drag MUST have tap and keyboard equivalents (WCAG 2.5.7), with targets ≥ 24×24 CSS px (primary controls keep the project's 48 px).
- Touch: one-finger drag on a part = move the part; one finger on the background = orbit; pinch = zoom; two fingers = pan. The page must not scroll while the canvas is manipulated, and must scroll normally outside it.
</constraints>

<steps>
1. Branch setup and gates. Skills: `superpowers:brainstorming` (brief, for the interaction model; write the outcome into the PR description), `superpowers:test-driven-development` for the validator and undo, `guidance:build` while building UI, `guidance:wcag` on the finished hangar.
2. Build in this order: store and validator (tests) → static scene with frame and sockets → tap-tap install → drag install → keyboard → rotate/flip/detach → undo/redo/reset → exploded/hide-shell/deploy → inspector → mirror → copy → E2E.
3. Look at screenshots (1440/390, EN/AR, Cadet/Engineer) after each visible milestone. Commit 6–10 compressed JPEGs to `qa/rebuild/phase2b/`.
4. Code review skill → verification → HANDOFF → PR.
</steps>

<quality>
Level of finish (A18; read `docs/rebuild/QUALITY_BAR.md` and look at `docs/rebuild/benchmark/quality-benchmark.webp` as a standard, not a design to copy):
- Hangar finish per `QUALITY_BAR.md` §3.1: a workbench stage (dark, slightly reflective bench using the owner's `tex-workbench-mat` if present), a contact shadow under the craft, and the owner's `bg-hangar-wall` far behind, darkened so the craft reads first. Reuse `StudioLights` (key/fill/rim + PMREM).
- Use ACES or AgX tone mapping. Bloom only on emissive cues (socket rings, LEDs) through `three/examples/jsm/postprocessing` (no new dependency); low quality drops it.
- The satellite fills ≥ 50% of the canvas height at the default view. Preset changes ease (cut in reduced motion).
- Install is physical: the part travels to the socket, seats with an ease and a latch cue, and the socket ring confirms by shape and label. Removal lifts the part out. The rack shows live 3D thumbnails of the real GLB variants, not icons or images.
- Selecting a part frames a close-up inspector camera that shows its fastener-scale detail.
</quality>

<acceptance>
- [ ] All seven slots changeable in 3D; every one of the 21 IDs installs and shows the right model.
- [ ] Valid snap, invalid reject with a reason, no mutation on reject, nothing lost off-scene.
- [ ] Rotate, flip, deploy, detach, undo, redo and reset are repeatable and reversible.
- [ ] Frame size visibly changes the chassis; the engine sees only part IDs and the form factor (asserted).
- [ ] Tap-only and keyboard-only routes complete the same E2E as drag.
- [ ] The E2E passes at 1440/390 EN/AR; zero console errors and external requests; gates unchanged or higher.
- [ ] A18 gate: `qa/rebuild/phase2b/benchmark-compare.jpg` vs the benchmark's assembly-bay panel; all six rubric rows ≥ 4.
</acceptance>

<stop_conditions>
Stop and ask if: a geometric rule would block a design the engine accepts in a way that changes outcomes (it must stay a labelled game rule); a needed socket does not exist in the 2A assets (fix in the scripts, don't hand-edit the GLBs); the E2E is flaky because of frame timing (report it with the machine details; wait on app state, not on time).
</stop_conditions>

<output>Final report per `_SHARED.md` §9. Next: `prompts/rebuild/P03-game-shell.md`.</output>
