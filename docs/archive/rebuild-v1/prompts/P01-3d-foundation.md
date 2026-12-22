# Rebuild Phase 1: 3D foundation spike

**Model:** Claude Code, Opus 5.5 (effort: high) · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p01-3d-foundation` · **Prerequisite:** HANDOFF line "Rebuild Phase 0 … DONE"

<role>
You are the senior graphics engineer integrating Three.js into an existing, well-tested React 19 science game. You value correctness, offline reliability and clean GPU resource handling over visual flourish. Deliver what this phase asks and nothing beyond it.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md` first and follow it. Then read `docs/rebuild/BRIEF_VALIDATION.md` (A1, A7, A8, A9, A10, A11, A12, A17, D0, D3) and brief §0, §3, §5.5, §6.1–6.2, §8 "Phase 1", §10.3, §15 refs 6–11.
- The stack today: Vite 6, React 19, TypeScript 5.7 (web), Zustand 5, plain CSS tokens. The build is one 768.5 KB JS chunk (198.8 KB gzip). `vite.config.ts` has `base: './'` (GitHub Pages subpath).
- Code to read: `web/src/App.tsx`, `web/src/main.tsx`, `web/src/ui/Starfield.tsx`, `web/src/engineAdapter.ts` (skim), `web/vite.config.ts`, `web/scripts/byte-budget.mjs`, `web/scripts/smoke.mjs`.
- The owner authorized these runtime packages: `three`, `@react-three/fiber@9`, `@react-three/drei`, `@types/three` (dev). D3 is **approved** (18 Dec 2026): the dev tools are the owner's local Blender (driven through the Blender MCP and `BLENDER_BIN`; `bpy==5.0.1` through `uv run --with` as the fallback, never installed into the repo) and `@gltf-transform/cli` (devDependency).
</context>

<task>
Prove real 3D works inside the existing app, safely, before any game scene is built:
1. **Dependencies.** Install pinned exact versions (`--save-exact`); no `@latest` in package.json. Check that the peer dependencies match React 19 and R3F 9. Record name, version and license for each in a new `docs/rebuild/DEPENDENCIES.md`. Add them to AGENTS.md §3's approved list.
2. **AGENTS.md updates (owner-approved in the brief §0.12 and D0):**
   - Cut list: replace "3D globe (2D map instead)" with "~~3D globe~~ allowed since 2026-12-18 (game rebuild, owner approved)". Keep the other cuts.
   - Rule 2: replace the SI-tag requirement with the D0 wording: "AI images carry no visible tag (owner decision 2026-12-18). Record provenance in the asset manifests; never present AI art as real imagery or data; README keeps one line on AI use."
   - §3 file layout: add `docs/rebuild/`, `prompts/rebuild/`, `assets/blender/`, `web/public/models/`, `content/assembly/`, `web/src/game/`.
3. **`web/src/game/three/GameCanvas.tsx`.** Exactly one `<Canvas>` for the whole game (later scenes mount inside it).
   - DPR clamp: 1.5 on coarse-pointer/small screens, 2 on desktop.
   - `frameloop="demand"` by default; scenes opt into `always` only while something moves.
   - `gl` options: WebGL2 required, `powerPreference: 'high-performance'`, `antialias` by quality setting.
   - A settings slot for the low/medium/high quality level, stored in a tiny `web/src/game/state/settingsStore.ts` (Zustand, localStorage guarded with try/catch).
4. **WebGL detection and fallback.** Before mounting, feature-detect WebGL2. Unavailable: render the brief §12.10 `error.webgl` message and a button that continues in the current 2D UI. Handle `webglcontextlost` (preventDefault, pause, show `error.webgl_lost` with Restore and 2D buttons) and `webglcontextrestored` (re-mount the scene). Add the §12.10 keys to en.json and ar.json, keeping them symmetric.
5. **Lazy loading (A9).** All three/R3F/drei code is reached only through `React.lazy(() => import(...))`. Confirm in the `vite build` output that a separate chunk exists and that the main chunk did not grow by more than 15 KB gzip.
6. **Blender-as-code pipeline (A7).** Create `assets/blender/`:
   - `common.py`: units in metres, named nodes, an origin/pivot helper, material helpers, deterministic export settings (GLB, `export_yup=True`, apply modifiers, no cameras or lights).
   - `spike_satellite.py`: a recognisable temporary 3U CubeSat. A chassis with rails, two solar wings as separate nodes `wing_left` and `wing_right` with their origins on the hinge line, a camera node `camera_body` + `camera_lens`, an antenna node `antenna`, and a `deploy` animation clip that unfolds both wings.
   - `build.mjs` (Node, cross-platform; add `"models": "node assets/blender/build.mjs"` to the root package.json scripts): runs every script with `"$BLENDER_BIN" --background --factory-startup --python-exit-code 1 --python <script>`. If `BLENDER_BIN` is unset, it falls back to `uv run --no-project --python 3.11 --with bpy==5.0.1 python <script>`. It writes to `web/public/models/`, prints the Blender version it used, and exits non-zero on any script error.
   - Use the Blender MCP to run `spike_satellite.py` in the owner's open Blender and render one viewport screenshot (`qa/rebuild/phase1/blender-spike.png`) for the owner. Any change you try there goes back into the script before you commit.
   - `README.md`: units, axis convention, node naming, pivot rules, and how to regenerate.
   - Output: `web/public/models/spike/satellite-3u.glb` and `web/public/models/manifests/models.json` (`{id, file, nodes[], boundsM, pivots, clips[], provenance: "blender-script", script, blenderVersion, version}`).
   - Rebuild twice and confirm the output is identical (strip or zero the exporter's generator timestamp if needed).
7. **Viewer spike** at `#spike3d` (dev and prod, linked nowhere):
   - loads the GLB with `useGLTF` from a **relative** URL (`import.meta.env.BASE_URL + 'models/…'`), with no Draco and no CDN;
   - OrbitControls: rotate, zoom, pan; touch pinch and two-finger pan; `touch-action` set so the page does not scroll while the canvas is manipulated;
   - raycast selection: clicking a node highlights it and shows its name in an HTML overlay. A parallel **accessible list** of the same nodes (buttons) does the same selection (A11);
   - a "Test deployment" button plays the `deploy` clip (instant final pose under reduced motion);
   - visible quality selector; `renderer.info` stats (draw calls, triangles, textures) shown in a dev-only panel.
8. **Cleanup.** Unmounting the spike route disposes geometries, materials and textures (traverse and dispose; `useGLTF.clear` where cached). Add a Vitest test for the disposal helper (`web/src/game/three/dispose.ts`) using plain three objects.
9. **Byte budget (A9).** Fix `web/scripts/byte-budget.mjs` so the baseline comes from `git worktree add` of `origin/main` built into a temp dir (documented flag `--base-ref`), and report per-chunk sizes. Budget: the main chunk does not grow by more than 15 KB gzip; the 3D chunk must be under 350 KB gzip (report the measured number).
</task>

<constraints>
- MUST NOT touch `engine/src/**`, `content/**` numbers, golden tests or demo files.
- MUST NOT render the React tree every frame. Use refs and `useFrame` for transforms; commit only meaningful state.
- MUST NOT use drei `Environment` presets, drei `Text` without a local font, Draco or any CDN path (A8). Lights: one hemisphere light + one directional light, plus a small local studio rig in code.
- The existing 7-screen flow MUST stay the default and keep passing all gates.
- No new dependency beyond those listed in <context>.
</constraints>

<steps>
1. Branch setup per `_SHARED.md` §2. Run the gates once and record the numbers.
2. Skills: `superpowers:writing-plans` (short plan in the PR description, not a new file), then work task by task. Use `run` to launch the app for manual checks.
3. Do tasks 1→9 in order. After each: gates for that area, commit, `✅` line.
4. Headed check in a real browser window (Playwright script with `headless: false`, or the Playwright MCP) at 1440×900 and 390×844:
   - open `#spike3d`, rotate, zoom, select a node by click and by the accessible list, run the deployment;
   - simulate context loss via `WEBGL_lose_context` (`loseContext()` then `restoreContext()`), confirm the message and the recovery;
   - confirm zero console errors and zero external requests;
   - save screenshots to `qa/rebuild/phase1/` (commit 4–6 compressed JPEGs) and write a test script `qa/rebuild/e2e-spike3d.mjs`.
5. Mount/unmount the spike route 20 times in a loop. `renderer.info.memory` geometries and textures must return to their starting counts. Record the numbers.
6. Before the PR: `superpowers:requesting-code-review`, then `superpowers:verification-before-completion`. HANDOFF line, push, PR into `rebuild/game-experience`.
</steps>

<acceptance>
- [ ] A Blender-script GLB loads from a same-origin relative URL under the Pages base path (`vite build && vite preview`, open `#spike3d`).
- [ ] Mouse and touch rotate/zoom/pan work; the page does not scroll while the canvas is manipulated.
- [ ] Click selection and accessible-list selection highlight the same node.
- [ ] The context-loss test shows the recoverable message and restores; no-WebGL shows the 2D fallback (test with `--disable-gpu --disable-software-rasterizer` or a stubbed `getContext`).
- [ ] Mount/unmount ×20 leaves `renderer.info.memory` at its starting counts.
- [ ] The 3D code is in a lazy chunk; the main chunk grew ≤ 15 KB gzip; the 3D chunk size is reported.
- [ ] `node assets/blender/build.mjs` twice with the same Blender gives identical GLBs; `models.json` records the Blender version.
- [ ] The engine/web/pipeline gates are unchanged or higher; the classic capture is clean; i18n is symmetric.
- [ ] AGENTS.md (cut list, rule 2, deps, layout) and `docs/rebuild/DEPENDENCIES.md` are updated.
</acceptance>

<stop_conditions>
Stop and ask if: a required package version conflicts with React 19, Vite 6 or TS 5.7; a license is not MIT/Apache/BSD/ISC; the 3D chunk exceeds 350 KB gzip after reasonable tree-shaking; neither the local Blender nor the bpy fallback can export a valid GLB; any engine or golden test changes.
</stop_conditions>

<output>Final report per `_SHARED.md` §9. Next phase: `prompts/rebuild/P02A-satellite-assets.md` (and `P06A-engine-operations.md` can start in parallel).</output>
