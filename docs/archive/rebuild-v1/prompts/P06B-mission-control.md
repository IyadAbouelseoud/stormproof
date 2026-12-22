# Rebuild Phase 6B: orbital Mission Control scene and per-event storm flow

**Model:** Claude Code, Opus 5.5 (effort: high) · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p06b-mission-control` · **Prerequisite:** "Rebuild Phase 5 … DONE" **and** "Rebuild Phase 6A … DONE"

<role>
You are a game engineer building the main play scene after liftoff: a live-feeling orbital operations room around a 3D Earth and the player's satellite, driven entirely by the engine's timeline. It is calm, legible and honest about data resolution.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md`, `docs/rebuild/BRIEF_VALIDATION.md` (A2, A11, A13, A14, D6, D7) and brief §2.4 (items 5–10), §4.8, §4.9, §5.2–5.5, §6.5, §8 "Phase 6" (tasks 1–10, 13), §10.2 "Flight / operations", §11, §12.6, §12.7, §14.3.
- 6A delivered: `simulateOps`, `OperationsPlan`, `StormDecision`, `restoreCursor`, `SimResult.operations`, and the approved contract in `ISSUES.md` (read it; it overrides any guess here).
- Code to read: `web/src/screens/Flight.tsx` (playback, speeds, storm card, slip card, mission log), `web/src/ui/MissionLog.tsx`, `web/src/ui/AltitudeChart.tsx`, `web/src/ui/GroundMap.tsx`, `web/src/store.ts` (`flight`, votes, `stormVoted`, `majority`), and the Phase 4 `EarthGlobe`/`OrbitPath`.
- Baseline defects to fix here (Phase 0): "Skip to end" jumps past the storm decision; the HUD labels the cursor date "Launch date"; the slip card lingers after the flight ends; storm copy says "Solar storm" (A13).
</context>

<task>
1. **Mission session store** `web/src/game/state/missionSession.ts`: date cursor (an ISO date, not an index), playback state, speed, pause reason, pending event, the operations plan (storm decisions so far), the current result, and `restoreCursor` usage after every re-simulation (brief §6.5 steps 1–6). Persist the session for reload-while-paused (guarded).
2. **`MissionControlScene.tsx`:**
   - 3D Earth (Phase 4), the satellite model (the player's assembly), the orbit path from `SimResult.groundTrack` at the current day's altitude, target and Funda markers;
   - camera modes `ops.follow` / `ops.earth_view` / `ops.map_view`;
   - satellite motion is interpolated **for display only** (Engineer details say "daily data; motion interpolated for display");
   - re-entry: visible descent along the timeline altitude;
   - lower-bound outcome: no invented re-entry date.
3. **Time controls:** play/pause (Space), speeds, a scrubber with markers (storms, forecast boundary, re-entry, later the 6C windows), Left/Right steps. "Skip to next event" replaces "Skip to end"; skipping **never** passes an undecided storm (fixes the baseline defect).
4. **HUD:**
   - Cadet (§4.8): objective progress, day/date (correct label `ops.day`), altitude, Sun activity + detail, air density indicator, data on board/sent/lost, next decision.
   - Engineer: exact F10.7, Ap/Kp, density, altitude, battery **estimate** (`ops.battery_estimate`, labelled minimum-per-orbit estimate), generation, downlink, storage, loss, with units and the measurement basis in tooltips.
   - Forecast days styled and labelled (`ops.forecast_tag` vs `ops.observed_tag`); `ops.no_data` where a reading is missing.
   - Charts (altitude, data) and the mission log move into optional drawers (`dataviz` skill).
5. **Storm flow** (brief §4.9 choreography, D6):
   - slow and pause at each qualifying alert date;
   - an alarm pattern + subtitle (sound optional);
   - the globe and HUD show the real date and Kp;
   - copy explains what the response can change (§12.7);
   - Solo: choose directly. Crew: the four-role vote with live tally, the tie rule (Systems Lead breaks ties; if the Systems Lead has not voted, ride-out) and `storm.tie` (keep the existing `majority()` semantics; tests cover all 81 vote combinations);
   - an optional "Use this response for the remaining storms" (A14) that writes per-event decisions as each later storm arrives, and can be overridden at any alert;
   - re-simulate with `simulateOps`; restore the cursor by date; past days stay fixed; continue only on the player's action;
   - log the decision and the computed consequence (payload-off day, reset + MB lost, or no reset) in the mission log.
6. **Storm visual (honest):** the upper-atmosphere halo intensity is driven by the timeline density (normalised and documented), a Kp-driven warning treatment, and a magnetic-field-line hint. **No** fireballs, impacts, CME clouds or flare beams. `ops.visual_note` is shown in Engineer details and the mission notes.
7. **Outcomes:** re-entered before a later storm (pending events are dropped and logged as "not reached"); alive at the forecast end (`ops.forecast_limit`); a short or empty timeline handled (no NaN/undefined; tests).
8. **2D fallback:** without WebGL, or after context loss, the map + telemetry mode (the classic Flight components re-hosted) with the same session store.
9. **Tests:**
   - Vitest: the session reducer (pause at storm, decide, re-simulate, restore by date, reload while paused), vote tally (all combinations), skip-to-next-event never passing an undecided storm, empty/single-day/long-lower-bound timelines.
   - Playwright `qa/rebuild/e2e-ops.mjs`: a multi-storm design with **different** decisions per storm (assert the mission log and `SimResult.operations` decisions by event ID); pause/resume/scrub/speed change while playing; reload while paused at a storm; WebGL context loss → 2D → restore. Run all four mode combinations, EN/AR, 1440/390. Screenshots to `qa/rebuild/phase6b/`.
</task>

<constraints>
- MUST NOT show a cumulative battery bar or any energy action (brief §4.11).
- MUST NOT imply extra time resolution or physical storm impacts.
- MUST use date-based cursor restoration, never an assumed array index.
- Render loop: transforms via refs; React state updates only on day change or at ≤ 10 Hz for HUD numbers.
</constraints>

<steps>
1. Branch setup and gates. Skills: `superpowers:writing-plans`, `superpowers:test-driven-development` for the session reducer, `dataviz` for drawers, `guidance:build`, `guidance:wcag` (alert dialog focus, live regions).
2. Session store (tests) → scene → time controls → HUD (Cadet/Engineer) → storm flow → visuals → outcomes → fallback → E2E.
3. Code review, verification, HANDOFF, PR.
</steps>

<quality>
Level of finish (A18; read `docs/rebuild/QUALITY_BAR.md` and look at `docs/rebuild/benchmark/quality-benchmark.webp` as a standard, not a design to copy):
- Mission control finish per `QUALITY_BAR.md` §3.5: full-bleed Phase 4 Earth, the player's own satellite readable as hardware in `ops.follow` (deployed wings visible, lit by the real Sun direction), an orbit trail, target and Funda markers.
- HUD as instruments: glass panels, IBM Plex Mono numbers with units, one icon set, Cadet vs Engineer density. Every element maps to the table in `QUALITY_BAR.md` §1.1 with a `data-*` hook. No temperature, no flaming Sun, no undefined progress percentage (§1.2).
- The storm treatment is data-driven: the halo intensity follows the timeline density, the alert strip follows the DONKI Kp, and field hint lines. The Sun appears only as a light and glare in its real direction.
</quality>

<acceptance>
- [ ] Satellite location and altitude follow the engine timeline and track; HUD values match the shipped data and `SimResult` (E2E reads `data-*`).
- [ ] Each qualifying storm pauses on the right date with the real Kp; distinct decisions are saved per event ID; results are reproducible.
- [ ] Crew voting and solo decisions work; all tie/no-vote cases are tested.
- [ ] Pause/resume/replay keep the cursor and decisions; reload-while-paused restores.
- [ ] No visual implies a physical effect the engine did not compute; the battery is labelled an estimate.
- [ ] 2D fallback and context-loss recovery work; gates green; zero external requests.
- [ ] A18 gate: `qa/rebuild/phase6b/benchmark-compare.jpg` vs the benchmark's mission-control panel; all six rubric rows ≥ 4.
</acceptance>

<stop_conditions>Stop and ask if: the 6A contract lacks a value the HUD must show (request an engine addition, don't compute it in the UI); the per-storm pause count for a typical mission exceeds 15 (propose pacing to the owner).</stop_conditions>

<output>Final report per `_SHARED.md` §9. Next: `prompts/rebuild/P06C-operations-slice.md`.</output>
