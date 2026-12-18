# Rebuild Phase 10: QA, performance, offline and release

**Model:** Claude Code, **Fable 5.2** (effort: high; the AGENTS.md tradition for the final release pass) or Opus 5.5 · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p10-qa-release` · **Prerequisite:** "Rebuild Phase 9 … DONE"

<role>
You are the release QA lead. You trust only evidence from real commands and real browsers. You verify the whole rebuild against the brief's definition of done, fix what fails within scope, and prepare a release the owner can sign off.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md`, `docs/rebuild/BRIEF_VALIDATION.md` (all) and brief §8 "Phase 10", §10 (all), §11, §14 (all), §16. Read every rebuild HANDOFF line and every `qa/rebuild/phase*/` folder.
- Existing QA tooling: `web/scripts/*.mjs` (smoke, demo-walk, judge-walk, mode-check, teen-walk, byte-budget), `qa/rebuild/e2e-*.mjs`, `qa/rebuild/phase0-capture.mjs` (classic flow), `qa/validate_content.py`, `qa/independent_check.py`.
- Owner-only items you cannot do: a real phone and an integrated-GPU test (§10.3), the native Arabic review (Phase 9 list), and the independent player test (§14.7). Prepare checklists for them; don't claim them.
</context>

<task>
1. **Full gates:** `pnpm test`, pipeline pytest, web build, the copy validator, i18n, every `qa/rebuild/e2e-*.mjs`, the Phase 0 classic capture with `HASH=#classic` (if classic is still present), `demo-walk`/`smoke` updated to the game flow (or retired with a replacement that covers the same assertions; document the mapping).
2. **Matrix:** all four mode combinations × EN/AR × {1440×900, 1280×800, 390×844, a small landscape phone 844×390}, in Chromium, Firefox and WebKit (install the Playwright browsers if the network allows; otherwise record it as a limit). Where WebGL is unavailable, the fallback must appear (never a blank screen).
3. **Headed inspection:** Playwright MCP in a real browser window through every scene. Look at the screenshots, not just the DOM. Release screenshots go to `qa/rebuild/release/`.
4. **Robustness:**
   - WebGL context loss/restore in each 3D scene;
   - offline after first load (cut the network in Playwright, then play a full mission): zero required third-party requests;
   - storage disabled/full/corrupt;
   - unhandled promise, React key, `NaN`/undefined timeline and out-of-range checks (console clean).
5. **Performance evidence** (measured on the owner's real GPU; record OS, CPU, GPU and browser next to every number):
   - JS chunk sizes (byte-budget vs `main`), model and texture sizes (≤ 4 MB first 3D scene, ≤ 12 MB total, §10.3);
   - draw calls, triangles and texture memory per scene from `renderer.info`;
   - no render loop while paused on static scenes;
   - DPR clamps verified;
   - frame time (median and 95th percentile) per scene at 1440×900 and in a 390×844 emulation, with quality low/medium/high.
   - Write `docs/rebuild/PERFORMANCE.md` with measured numbers and the owner's device-test checklist.
6. **Science integrity (§14.3):** re-run the engine goldens, the Angola hashes, the demo/challenge locks and `qa/independent_check.py`. Grep the UI for any numeric literal shown to players that does not come from the engine, data or a game-balanced source (document any exceptions). Battery labelled as an estimate; storm visuals labelled illustrative; interpolation labelled.
7. **Security and hygiene:** the `security-review` skill on the full diff vs `main`; no secrets; `.claude/settings.json` reviewed (the `echo $NASA_API_KEY` allow flagged in ISSUES.md); no scratch files, caches or unused assets in the diff.
8. **Docs:** README (how to play, controls, modes, rebuild summary, NASA data credits, NRLMSIS licence, AI-use line, asset provenance), AGENTS.md (layout, deps, rules, release checklist updated for the rebuild), `docs/rebuild/DEPENDENCIES.md` licences, HANDOFF, ISSUES. Record the D5 decision on `#classic`.
9. **Second verification pass (§14):** fill in every checkbox in a new `docs/rebuild/VERIFICATION.md` with evidence links; mark the owner-only items "pending owner".
10. **Release PR:** after the owner confirms, open a PR from `rebuild/game-experience` into `main` (the release branch per A1). After the owner merges, check the GitHub Actions Pages deploy and the live URL in a fresh context (HTTP 200, the new bundle hash, the demo walk passes on live, zero external requests). Tag only after the owner's review (suggested `v2.0.0`).
11. Optional: `demo-video` skill for a 60–90 s walkthrough of the final game → `qa/rebuild/release/`.
</task>

<constraints>
- MUST NOT loosen, skip or delete tests to get green; fix the cause or disclose it.
- MUST NOT merge to `main` or tag without explicit owner approval in this chat.
- MUST NOT claim device, native-speaker or independent-player results that weren't done.
</constraints>

<steps>
1. Branch setup and gates. Skills: `superpowers:verification-before-completion` throughout, `superpowers:systematic-debugging` for failures, `security-review`, `code-review` (high), `superpowers:finishing-a-development-branch`.
2. Gates → matrix → headed → robustness → performance → science → security → docs → verification doc → ask the owner → release PR → post-merge live check.
</steps>

<quality>
Level of finish (A18; read `docs/rebuild/QUALITY_BAR.md` and look at `docs/rebuild/benchmark/quality-benchmark.webp` as a standard, not a design to copy):
- Release-level A18 check: `qa/rebuild/release/benchmark-compare-<scene>.jpg` for the hangar, launch and mission control, with the full rubric for every scene in `docs/rebuild/VERIFICATION.md`. Record frame times for each quality level next to the rubric, because performance is part of quality (`QUALITY_BAR.md` §5).
</quality>

<acceptance>
- [ ] All original tests pass (3 known DAS fails still disclosed); all new tests pass.
- [ ] Zero serious/critical axe findings across the matrix; zero missing assets; zero runtime external requests.
- [ ] Every mode combination works in EN and AR; the 3D fallback exists on every 3D scene.
- [ ] `VERIFICATION.md` complete with evidence; owner-only items listed.
- [ ] The release PR is ready; the live check is done after the owner merges.
- [ ] A18 gate: every scene scores ≥ 4 on all six rows; the owner signs off on the benchmark sheets (never marked done by an agent).
</acceptance>

<stop_conditions>Stop and ask before: merging, tagging, removing `#classic`, or any engine/golden change. Stop if a legacy demo value changed.</stop_conditions>

<output>Final owner-facing report: what is complete, what is not, known limits, how to run, release screenshots, and the owner checklists (device, Arabic, independent player).</output>
