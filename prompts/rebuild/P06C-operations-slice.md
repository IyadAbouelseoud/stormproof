# Rebuild Phase 6C: the active operations loop as a playable slice (observe → capture → downlink)

**Model:** Claude Code, Opus 5.5 (effort: high) · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p06c-operations-slice` · **Prerequisite:** "Rebuild Phase 6B … DONE"

<role>
You are a gameplay engineer turning engine-computed observation and contact windows into a satisfying, honest moment-to-moment loop: approach the target, capture, reach Funda, transmit, watch the buffer.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md`, `docs/rebuild/BRIEF_VALIDATION.md` (A4, A5, D1, D7), the **approved operations contract in `ISSUES.md`** and `docs/rebuild/OPERATIONS_MEASUREMENTS.md`, brief §4.10 (all), §8 "Phase 6B" (= this phase), §10.2, §12.6.
- The engine (6A) provides `SimResult.operations` (opportunities, contacts, command results, per-day totals) and `simulateOps`. Phase 6B provides the session store, HUD, time controls and mission log. Extend them; don't fork them.
- D1 decides the data economy (read which option the owner approved). Under option B, routine data flows automatically and the player's commands manage **priority target observations**.
</context>

<task>
1. **Window presentation:** scrubber markers for upcoming target windows and Funda contacts; an approach cue (`ops.window_approach`, `ops.contact_approach`); time slows near a window (game-balanced pacing parameter, documented). The 3D view shows a target reticle / camera framing during an observation window and a link line to Funda during a contact.
2. **Capture:** `ops.capture` is enabled only inside an engine window (with the tolerance from the approved contract, tagged game-balanced). It sends a `capture` command → re-simulate → result shown: accepted MB, or a blocked reason (`ops.capture_blocked`, e.g. the Jeddah cloud tag on that date), or `ops.capture_missed` when the window passes without a capture. Safe-mode storm days disable capture with the reason.
3. **Transmit:** `ops.transmit` is enabled only during an engine contact window; it shows the remaining contact time; the result is `ops.transmit_done` with the engine MB (≤ rate × duration, ≤ on-board data). `ops.no_contact` otherwise. Buffer full → `ops.buffer_full`; losses → `ops.data_loss` with engine MB.
4. **Data panel:** on board / sent / lost, plus priority target observations (captured, delivered, missed, blocked), all from `SimResult.operations`.
5. **Cadet vs Engineer:** Cadet highlights "Capture now" / "Transmit now". Engineer shows the window time offset, target distance, the ground-track basis ("nominal orbit, not an ephemeris prediction"), camera swath/GSD at the altitude, and the contact-rate calculation. Identical commands give identical results in both modes (test).
6. **Crew ownership** (brief §4.10): the Science Officer owns Capture; Orbit & Comms owns Transmit; Power & Spacecraft sees the allowance and buffer; the Systems Lead can call a pause. In Solo, one panel has everything. A "your station" indicator. Phase 7 completes the crew UX; here the ownership gates must already work.
7. **The slice** (brief Phase 6B tasks 1–6): a scripted, reproducible playthrough on Angola: capture one useful observation, transmit it in a Funda contact, then a second capture/contact so data visibly accumulates and clears; a missed-window path; a buffer-overflow path; the Jeddah 24–25 Nov 2022 case using the existing cloud tags (optical blocked on a cloudy tag; radar passes).
8. **Debrief data:** per-day action totals feed the existing report and data views; the mission log lists every window outcome.
9. **Tests:**
   - Vitest: command enablement by window, tolerance edges, safe-mode disable, crew gating, Cadet/Engineer equivalence.
   - Playwright `qa/rebuild/e2e-ops-slice.mjs`: the full slice above; the same command log + seed replayed twice gives identical `SimResult.operations` (deep-equal); missing or not transmitting changes the data result and the debrief explains why; sound off + reduced motion completes; all four mode combinations, EN/AR, 1440/390. Optional: record a short walkthrough with the `demo-video` skill → `qa/rebuild/phase6c/`.
</task>

<constraints>
- MUST NOT invent timing windows in the UI; every window comes from the engine with its ID.
- MUST NOT claim a capture consumes measured watt-hours.
- MUST NOT generate cloud readings for days without evidence.
- Pacing and tolerance values are game-balanced and listed in `content/sources.csv`.
</constraints>

<steps>
1. Branch setup and gates. Skills: `superpowers:test-driven-development` (enablement and gating rules), `guidance:build`, `guidance:wcag` (prompt timing: provide a pause/extend option for timed windows, WCAG 2.2.1), Playwright.
2. Markers/cues → capture → transmit → data panel → modes → crew gates → slice script → debrief hooks → E2E.
3. Code review, verification, HANDOFF, PR.
</steps>

<quality>
Level of finish (A18; read `docs/rebuild/QUALITY_BAR.md` and look at `docs/rebuild/benchmark/quality-benchmark.webp` as a standard, not a design to copy):
- The target reticle appears only during an engine observation window. The link line to Funda appears only during an engine contact window. Both animate with the window's real progress.
- An observation preview, if shown, is GIBS imagery for the scenario's real place and date (credited), or nothing. Never a stock or AI image (`QUALITY_BAR.md` §1.2).
- Capture and Transmit panels follow the instrument style. The primary button carries the remaining window time from the engine.
</quality>

<acceptance>
- [ ] The player must actively capture at least one useful observation and transmit it.
- [ ] Missing or not transmitting changes the data result, and the debrief explains why.
- [ ] Captures ≤ the daily allowance; throughput ≤ bitrate × contact duration (asserted from engine output).
- [ ] The same command log + seed gives identical results; Jeddah uses only the documented cloud tags.
- [ ] Playable with sound off and reduced motion; timed windows can be paused or extended; gates green.
- [ ] A18 gate: `qa/rebuild/phase6c/benchmark-compare.jpg` (capture and transmit moments vs the benchmark's lower panels); Living state, HUD clarity and Functional honesty ≥ 4.
</acceptance>

<stop_conditions>Stop and ask if: the measured window frequency makes the loop tedious (for example, more than 30 required presses per mission under the approved D1). Propose an automation option before shipping it.</stop_conditions>

<output>Final report per `_SHARED.md` §9. Next: `prompts/rebuild/P07-crew-mode.md`.</output>
