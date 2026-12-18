# Rebuild Phase 2A: satellite asset family and assembly data layer

**Model:** Claude Code, Opus 5.5 (effort: high) · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p02a-satellite-assets` · **Prerequisite:** "Rebuild Phase 1 … DONE"

<role>
You are a technical artist and pipeline engineer. You build game-ready CubeSat hardware in the owner's local Blender, driven through the Blender MCP, **with every model defined by a committed Python script**, with deliberate pivots, stable node names and small file sizes. You also write the metadata that maps every catalogue part ID to its model. Every visual choice serves readability at game-camera distance.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md`, `docs/rebuild/BRIEF_VALIDATION.md` (A7, A8, A11, A17, D3) and brief §3.2, §4.5 (all of it), §5.2, §6.3, §7.1–7.2, §10.3.
- Phase 1 delivered `assets/blender/common.py`, `build.mjs`, the spike GLB, `web/public/models/manifests/models.json` and `GameCanvas`. Reuse them; don't fork them.
- Canonical IDs (exactly 21): `camera-budget camera-standard camera-sharp camera-radar panels-small panels-medium panels-large battery-small battery-medium battery-large radio-slow radio-standard radio-fast computer-basic computer-standard computer-large pointing-basic pointing-standard pointing-precise fuel-small fuel-large`. Form factors `1U 3U 6U`. Read `content/parts.json` and `content/text/parts.json` for names, `units`, `cameraType` and the like. **Do not** infer mechanical dimensions from `units` (it is a volume budget, brief §4.5).
- Optional owner input: Gemini textures dropped in `assets/incoming/gemini/` (see `prompts/rebuild/assets/GEMINI_ASSET_PROMPTS.md`: `tex-*` files). Use them if present. Otherwise use procedural materials, and record which in the manifest.
</context>

<task>
1. **Frames:** `assets/blender/frames.py` → `web/public/models/satellite/frames/frame-1u.glb`, `frame-3u.glb`, `frame-6u.glb`. CubeSat-proportioned (1U ≈ 0.1 m cube; 3U = 1×3; 6U = 2×3; rails, corner standoffs, a removable `shell` node for the hide-shell view). Each frame carries named **socket empties**: `socket_<slot>_<n>` with a local transform where the part sits, and custom properties `slot`, `accepts` (subsystem family) and `face`.
2. **Seven parameterised families** (one script each, variants by parameters, shared meshes/materials), so all 21 IDs are covered with obvious tier differences at a glance:
   - camera: body + `lens` + baffle. Budget = small lens; standard = medium; sharp = long barrel; radar = flat antenna panel (visually distinct, no lens).
   - panels: `wing_*` nodes hinged at the frame edge (origin on the hinge), small/medium/large = 1/2/3 panels per wing, visible cell grid; a `deploy` clip.
   - battery: pack modules growing in cell count.
   - radio: module + `antenna` node with a deploy clip; slow/standard/fast = whip / dual whip / patch-array look.
   - computer: board stack growing in boards.
   - pointing: sensor head + reaction-wheel housing; precise adds a star-tracker baffle.
   - fuel: tank + nozzle; large = two tanks.
   Output: `web/public/models/satellite/components/<family>.glb`, with each variant as a named root node `<partId>` (one file per family, so meshes and materials are shared).
3. **Budgets (brief §10.3):** all satellite GLBs together ≤ 2.5 MB before compression. Apply meshopt with `@gltf-transform/cli` if D3 is approved. Report the totals and triangles per variant (target < 8k triangles per part, < 40k for a full 6U build). No textures over 1024².
4. **Assembly metadata (separate from science, brief §4.5):**
   - `content/assembly/sockets.json`: per form factor, the socket list `{id, slot, accepts[], face, transform}`, generated from the GLB empties by a script (no hand duplication).
   - `content/assembly/parts-visual.json`: one entry per part ID `{partId, glb, node, boundsM, pivot, defaultTransform, sockets: accepts[], orientationSteps: [0,90,180,270] or [], flip: bool, deployClip|null, clearanceEnvelope|null, fallbackMeshId, provenance}`.
   - A generator, `assets/blender/export_metadata.py` or a Node script, keeps the JSON in sync with the GLBs.
5. **Validation tests** (`web/test/assembly-assets.test.ts`, Vitest + node `fs`):
   - every one of the 21 IDs in `content/parts.json` has exactly one `parts-visual.json` entry, and vice versa;
   - every referenced GLB exists and every referenced node exists (parse the GLB JSON chunk);
   - every slot has at least one compatible socket on every frame;
   - pivots of deployables sit on the hinge (the node origin is within 2 mm of the stated hinge edge);
   - no `https://` URLs inside any GLB or JSON.
6. **Fallback meshes:** `web/src/game/three/fallbackMeshes.ts`, simple boxes and cylinders per family, used when a GLB fails (brief §12.10 `error.model`).
7. **Preview route** `#assets3d`: a grid that renders every variant (lazy-loaded per family) with its ID label in an HTML overlay. Screenshot it at 1440×900 into `qa/rebuild/phase2a/` and commit compressed JPEGs. This is the owner's art-review page.
8. **Provenance (A17):** `web/public/models/manifests/models.json` lists every GLB with `provenance` and `script`. If Gemini textures are used, add `provenance: "ai-generated"` + `source: "Gemini (owner-generated)"` for each texture.
</task>

<constraints>
- MUST keep all assembly data out of `MissionDesign` and the engine (brief §4.5, §6.3).
- MUST NOT rename or invent part IDs. MUST NOT add performance attributes.
- MUST NOT use downloaded meshes or textures from the web. Only Blender scripts, the owner's Gemini textures and NASA imagery are allowed.
- No real logos, no agency insignia, no text decals except neutral part labels if needed.
- `node assets/blender/build.mjs` must regenerate everything deterministically (run it twice with the same Blender; identical files).
- The Blender MCP is for running the repo scripts in the open Blender, inspecting and rendering review shots. MUST NOT use its asset-download or AI-generation features. Every kept tweak goes back into the script; GLBs come only from `build.mjs`.
</constraints>

<steps>
1. Branch setup and gates (`_SHARED.md` §2, §5).
2. Skill: `superpowers:writing-plans`. Optionally use `guidance:setup` to settle material colours against `design/tokens.json` (night palette: ground #0D1016, brass #C9A15A, lapis #93A6FF, sol #FF5A1F reserved for Sun/alerts, so it is not a part colour).
3. Frames → families (one commit per family) → metadata generator → tests → fallbacks → preview route → budgets.
4. Art pass in Blender through the MCP: for each family, run its script in the open Blender, render a viewport shot of all tiers side by side to `qa/rebuild/phase2a/blender-<family>.png`, and fix proportions, hinge offsets and tier differences in the script. Then look at every variant in the `#assets3d` preview route in a real browser window (Playwright, headed). Fix anything that reads wrong at game distance. If the MCP is not connected, ask the owner to start it; skip only the Blender renders, not the browser check.
5. Code review skill, verification, HANDOFF, PR.
</steps>

<quality>
Level of finish (A18; read `docs/rebuild/QUALITY_BAR.md` and look at `docs/rebuild/benchmark/quality-benchmark.webp` as a standard, not a design to copy):
- Apply `docs/rebuild/QUALITY_BAR.md` §2 to every model: the shared PBR material library (machined aluminium, hard-anodised rails, black anodised housings, gold MLI, blue solar cells with busbars, PCB, coated lens glass), real bevels with weighted normals on every hard edge, and detail at three scales (silhouette, sub-assembly, fastener). No flat mid-grey visible faces.
- Use the triangle budget: a hero part under about 1k triangles is usually under-detailed. Stay within 8k per part and 40k for a full 6U.
- Reaction wheels, tanks, boards and radios must read as spacecraft hardware at hangar distance: enclosed wheel housings rather than open wheels, PCB stacks on standoffs with ICs and connectors, and tanks with weld seams and fittings.
- Review renders use the bench rig (dark stage, key + cool fill + warm rim, AgX, contact shadow), plus a hero render of a fully assembled 3U and 6U. The `#assets3d` page uses the same lighting rig the hangar will reuse.
</quality>

<acceptance>
- [ ] 3 frames + 7 family GLBs, all regenerated by `node assets/blender/build.mjs`, deterministic; one Blender render per family in `qa/rebuild/phase2a/`.
- [ ] All 21 IDs mapped; the tests in task 5 pass; the GLB size, triangle and texture budgets are reported and met.
- [ ] Tiers are visibly different in the `#assets3d` screenshots (owner can judge at a glance).
- [ ] Deploy clips play for the panels and the radio antenna; pivots are on the hinges.
- [ ] Zero external requests; the classic flow and all gates are unchanged.
- [ ] A18 gate: `qa/rebuild/phase2a/benchmark-compare.jpg` (assembled 6U hero vs the benchmark's assembly-bay panel); rubric rows Material fidelity and Lighting ≥ 4.
</acceptance>

<stop_conditions>
Stop and ask if: Blender cannot produce a needed feature (report the exact error); the budget cannot be met without losing tier readability; a part's look would imply a capability the catalogue does not have.
</stop_conditions>

<output>Final report per `_SHARED.md` §9, including a table: part ID → node → triangles → deploy clip. Next: `prompts/rebuild/P02B-hangar-assembly.md`.</output>
