# Rebuild Phase 4: orbit planning scene (3D Earth)

**Model:** Claude Code, Opus 5.5 (effort: high) · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p04-orbit-planning` · **Prerequisite:** "Rebuild Phase 3 … DONE"

<role>
You are a graphics engineer and orbital-mechanics-literate UI developer. You put the orbit decision inside a real 3D Earth scene, driven only by engine and adapter outputs, with every number traceable.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md`, `docs/rebuild/BRIEF_VALIDATION.md` (A8, A9, A11, A13, D4) and brief §2.5, §3.5, §4.6, §8 "Phase 4", §10.2 "Orbit / Launch", §12.5 (orbit part).
- Code to read: `web/src/screens/Orbit.tsx`, `web/src/ui/OrbitScene.tsx`, `web/src/ui/SunStripe.tsx`, `web/src/ui/DisposalDial.tsx`, and the `engineAdapter.ts` functions `altitudeBands`, `greenZone`, `groundTrack`, `trackFromResult`, `orbitPhysics`, `sunMonths`, `rockets`, `ALT_MIN_KM/ALT_MAX_KM`; `engine/src/orbit.ts` (read-only); `pipeline/fetch_gibs.py` (pattern for fetching NASA imagery at build time).
- Tests that guard the band edges: `web/test/*` (adapter band edges vs the engine). They must stay green.
- The ground track is circular with an illustrative start longitude (HANDOFF contract notes). Label it as such in Engineer details.
</context>

<task>
1. **Earth texture (D4):** add `pipeline/fetch_earth.py` (idempotent, uv, requests), which downloads a NASA public-domain Earth texture at build time (GIBS `BlueMarble_ShadedRelief_Bathymetry` or equivalent; record the exact layer and URL) and writes `web/public/img/earth/earth-day-2048.jpg` and `earth-day-1024.jpg` (≤ 450 KB and ≤ 150 KB), plus a night-lights texture if available (`VIIRS_Black_Marble` / `VIIRS_CityLights_2012`) for the title and ops scenes. Credit them in `web/public/img/earth/credits.json`, `content/sources.csv` and Settings → About. If the host is unreachable from the owner's network, STOP and ask the owner to drop the files into `assets/incoming/nasa/` (never generate an Earth texture with AI).
2. **`EarthGlobe.tsx`** (in `web/src/game/three/`): textured sphere (1 unit = Earth radius in this scene; document the scale), mobile texture selection by quality, an optional terminator by date (visual), lat/lon → vector helper (tested), and markers for the mission target (`scenario.targetLatDeg/targetLonDeg`) and Funda (`FUNDA_LAT/LON`, labelled "approximate"). HTML-overlay labels, LTR for coordinates.
3. **`OrbitPath.tsx`:** the orbit from `groundTrack()`/`trackFromResult()` + altitude, drawn as a tube or line at the scaled radius. SSO vs 51.6° are visibly different (inclination). Animate the satellite marker along it (interpolation is display-only). The live altitude preview updates the radius.
4. **`OrbitPlanningScene.tsx`:**
   - altitude control (slider + ± buttons + keyboard, 200–800 km in the adapter's steps) and orbit type;
   - band display from `altitudeBands()` and `greenZone()`: too-low drag band, too-high FCC band, green zone. Show them as rings in 3D *and* as an accessible ruler in HTML (shape/pattern + text, not colour alone), with `orbit.green_zone` / `orbit.no_green_zone` / `orbit.drag_warning` / `orbit.disposal_warning` copy;
   - rocket choice with the existing fit checks (`orbit.fit_fail` plus the engine's reason Msg);
   - launch date with the existing Sun Stripe (forecast vs observed styling, `orbit.sun_forecast` / `orbit.sun_truth`), keyboard behaviour preserved;
   - the engine preview panel: lifetime (real vs forecast Sun), mission goals, cost, disposal verdict, all from `SimResult`;
   - invalid selection → the reason + a button that routes to the hangar slot or frame that can fix it (use `content/text/couplings.json`);
   - Engineer details: period, inclination, eclipse minutes, passes/day, contact min/day, GSD/swath at the altitude, from `orbitPhysics()`.
5. **Performance:** demand rendering while idle; the texture loads lazily; dispose on leave; under 30 draw calls for this scene. Report `renderer.info`.
6. **2D fallback:** without WebGL, the existing Orbit screen works in the shell.
7. **Tests:**
   - Vitest: lat/lon→vector; marker positions; band rendering uses the adapter outputs (mock the adapter and assert the props).
   - Playwright `qa/rebuild/e2e-orbit.mjs`: change the altitude across both band edges and assert the copy states; switch the orbit type; pick a rocket that fails and see the reason; change the date; confirm every number shown equals the adapter/`SimResult` value (read the values through `data-*` hooks).
   - Run in the four mode combinations, EN/AR, 1440/390.
</task>

<constraints>
- MUST NOT recalculate physics in components; use only adapter/engine functions.
- MUST NOT invent a "launch window forecast" or a success probability (brief §4.6).
- Earth imagery is NASA (credited); never AI-generated.
- Zero runtime external requests (the texture is bundled).
</constraints>

<steps>
1. Branch setup and gates. Skills: `superpowers:writing-plans`; `dataviz` for the band ruler and Sun Stripe styling; `guidance:review` at the end.
2. Texture pipeline → globe → path → scene controls → engine panel → fallback → tests → screenshots (`qa/rebuild/phase4/`).
3. Code review, verification, HANDOFF, PR.
</steps>

<quality>
Level of finish (A18; read `docs/rebuild/QUALITY_BAR.md` and look at `docs/rebuild/benchmark/quality-benchmark.webp` as a standard, not a design to copy):
- Earth finish per `QUALITY_BAR.md` §3.3: NASA day texture, night lights on the dark side blended at the terminator from the selected date's Sun direction, a Fresnel atmosphere rim shader, and a specular ocean only from a NASA mask. Clouds only from a credited NASA layer, never generated.
- The orbit is a smooth, anti-aliased line or tube with a direction cue. Altitude bands read as engineering overlays (thin rings with labels), not neon. The starfield is instanced and dimmer than the HUD.
- The 30 draw-call limit stands: the atmosphere and night lights live in the globe's own shader, not in extra meshes.
</quality>

<acceptance>
- [ ] The orbit visual responds to the altitude and orbit type; SSO and 51.6° are visibly distinct.
- [ ] Every number shown matches `SimResult`/adapter outputs (E2E asserts); band edges match the existing tests.
- [ ] Rocket/date fit checks stay authoritative; invalid choices explain and route to the fix.
- [ ] The Earth texture is bundled, credited and under budget; zero external requests.
- [ ] Gates unchanged or higher; `#classic` capture clean.
- [ ] A18 gate: `qa/rebuild/phase4/benchmark-compare.jpg` vs the benchmark's orbital panel; Lighting, Composition and Living state ≥ 4.
</acceptance>

<stop_conditions>Stop and ask if: the NASA texture host fails (ask for a manual drop); an adapter function lacks a value the scene needs (propose an adapter addition that returns engine-derived values; don't compute it in the UI).</stop_conditions>

<output>Final report per `_SHARED.md` §9. Next: `prompts/rebuild/P05-launch-cinematic.md`.</output>
