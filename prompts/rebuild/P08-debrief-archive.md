# Rebuild Phase 8: mission debrief, archive and replay

**Model:** Claude Code, Opus 5.5 (effort: high) · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p08-debrief-archive` · **Prerequisite:** "Rebuild Phase 7 … DONE"

<role>
You are a game UI engineer building a results screen that feels like the end of a mission, not a report page, while every number stays exactly the engine's.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md`, `docs/rebuild/BRIEF_VALIDATION.md` (A15, A17, D7) and brief §4.12, §8 "Phase 8", §10.2 "Debrief / archive", §12.9, §14.3.
- Code to read: `web/src/screens/Report.tsx`, `web/src/screens/Refly.tsx`, `web/src/ui/ReportMedals.tsx`, `web/src/ui/MissionEmblem.tsx`, `web/src/ui/CameraView.tsx`, the `engineAdapter.ts` functions `bestNextFix`, `reportSources`, `gibsImages`, `knockOnTrail`, `web/src/challenges.ts`, `content/demo/*.json`, `web/test/challenges.test.ts`, `engine/test/demo.test.ts`.
- Must keep: the cause chain, the "the Sun took N days" wording tied to `planVsTruth.sunTookDays`, the GIBS imagery + credit, the sources drawer (sourced/computed/game-balanced), the mission code, Best next fix, medals (P6 "Sun survivor" logic per ISSUES.md), challenges.
- Optional owner art in `assets/incoming/gemini/`: `patch-*` emblems and `debrief-*` plates (see the Gemini asset prompts file).
</context>

<task>
1. **`DebriefScene.tsx`:** an outcome reveal (short animation + optional sound; reduced motion = instant), then: status (`debrief.reentered` / `debrief.alive` / `debrief.lower_bound`, never a fake date), complete/incomplete, objectives first, then Plan vs Truth (`debrief.sun_took` / `debrief.sun_gave` by sign), then the cause chain as a chronological sequence, then data delivered/lost and priority observations (6C), then the storm decisions log (per event, the crew votes if any), then score and stars.
2. **3D touch:** the player's satellite on a small plinth (or the re-entry streak if re-entered), reusing the loaded assets. 2D fallback.
3. **Rewards:** stars/medals/patch tied only to real goals or documented game-balanced criteria (D7: target-look medals allowed, tagged). Patch per scenario/challenge (owner art if present, else the existing `MissionEmblem`). No XP economy.
4. **Actions:** `debrief.fly_again` (same design, same seed: a replay of the same outcome is allowed and explained), `debrief.change_design` (to the hangar with the design loaded), `debrief.apply_fix` (Best next fix candidate loaded into the hangar, the changed slot highlighted), `debrief.archive`, `debrief.copy_code` (SP1 for legacy, SP2 when operations exist), `debrief.new_mission`. Re-fly comparison: present it as "attempt 2 vs attempt 1" (two altitude lines + verdict rows), reusing `Refly.tsx` logic.
5. **Archive:** `web/src/game/state/archive.ts`: guarded localStorage with a versioned schema, the latest N missions (N = 20; oldest evicted), entries {date, scenario, outcome, score, code, summary}. Export/import of JSON files and mission codes when storage is blocked or full (`error.save`); completing a mission never depends on saving. Mission archive overlay from the title and pause menus.
6. **Code import:** paste SP1/SP2 → validate (`error.invalid_code`) → load into the hangar.
7. **Tests:**
   - Vitest: every outcome kind renders the right wording (reentered/alive/alive-at-forecast-end, with lower-bound years and Arabic plurals); the archive under quota-exceeded, corrupt JSON and disabled storage; best-next-fix loads the right candidate; SP1 demo codes decode and reproduce their locked values.
   - Playwright `qa/rebuild/e2e-debrief.mjs`: each demo code in `content/demo/*.json` loads → flies (skip) → the debrief shows the locked numbers (compare with the demo files); copy code round-trip; archive save/reload/export/import; storage-disabled path; all four mode combinations, EN/AR, 1440/390. Screenshots to `qa/rebuild/phase8/`.
</task>

<constraints>
- Report values MUST equal engine values (assert through `data-*`).
- MUST NOT drop the GIBS credit, the sources drawer or the cause chain.
- MUST NOT change demo or challenge codes or their locked outcomes.
</constraints>

<steps>
1. Branch setup and gates. Skills: `superpowers:writing-plans`, `guidance:build`, `dataviz` (attempt comparison), `not-ai` for any new copy.
2. Scene → reveal → sections → rewards → actions → archive → import → tests → screenshots.
3. Code review, verification, HANDOFF, PR.
</steps>

<quality>
Level of finish (A18; read `docs/rebuild/QUALITY_BAR.md` and look at `docs/rebuild/benchmark/quality-benchmark.webp` as a standard, not a design to copy):
- The debrief opens on the player's satellite on a lit plinth (or the re-entry streak), with a deliberate reveal camera move (a cut in reduced motion), per `QUALITY_BAR.md` §3.6. The figures and cause chain stay engine-true and sit in instrument-style panels.
</quality>

<acceptance>
- [ ] Debrief values equal engine values for every outcome type; the demo codes still match their locked numbers.
- [ ] Old mission codes decode; SP2 codes round-trip.
- [ ] Storage unavailable or full never crashes mission completion; export/import works.
- [ ] Best next fix returns to the hangar with the right candidate; gates green.
- [ ] A18 gate: `qa/rebuild/phase8/benchmark-compare.jpg`; all six rubric rows ≥ 4.
</acceptance>

<stop_conditions>Stop and ask if any demo-locked value differs (never edit the demo file to match).</stop_conditions>

<output>Final report per `_SHARED.md` §9. Next: `prompts/rebuild/P09-copy-a11y-polish.md`.</output>
