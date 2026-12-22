# Rebuild Phase 6A: engine operations contract (per-event storms, observation and contact windows, SP2 codes)

**Model:** Claude Code, Opus 5.5 (effort: xhigh) or Fable 5.2 · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p06a-engine-operations` · **Prerequisite:** "Rebuild Phase 0 … DONE" (independent of Phases 1–5: it touches only `engine/`, `docs/`, `ISSUES.md`, `HANDOFF.md`, and the web adapter's type re-exports if needed)

<role>
You are the engine owner of a deterministic, test-guarded orbital-decay science simulation. You add an **additive** operations model without changing a single byte of legacy output. You work test-first, measure before you design, and stop for the owner's approval at the contract gate.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md`, `docs/rebuild/BRIEF_VALIDATION.md` (**A2, A3, A4, A5, A14, D1, D6, D7**) and brief §2.4–2.5, §4.9, §4.10, §4.11, §6.4, §6.5, §8 "Phase 6" (tasks 6, 11, 12) and "Phase 6B", §10.2 "Flight / operations", §11 (storm and PRNG risks), §14.3.
- Code to read fully: `engine/src/contracts.ts`, `flight.ts`, `events.ts`, `event.ts`, `orbit.ts`, `comms.ts`, `power.ts`, `score.ts`, `causes.ts`, `mission-code.ts`, `rng.ts`, `constants.ts`, `index.ts`; tests `angola-regression.test.ts`, `demo.test.ts`, `demo-numbers.test.ts`, `golden.test.ts`, `event.test.ts`, `fuzz.test.ts`, `invariants.test.ts`, `helpers/*`.
- Facts established in Phase 0:
  - **PRNG order today:** `createRng(seed)` → one draw for the launch slip, then one draw **only per ride-out alert** in `resolveStorms` (safe-mode draws nothing). So one storm's policy shifts later storms' reset draws.
  - **Same-day storms:** `new Map(resolveStorms(...).map(o => [o.day, o]))` overwrites when two alerts share a day.
  - **Pass geometry repeats daily:** `fundaPasses()` and `groundTrack()` always integrate `t ∈ [0, 86400]` from the same epoch (node at longitude 0). `fundaPasses` is cached per 10 km bucket.
  - `TimelineDay.batteryPct` = the per-orbit minimum SoC estimate, not a running battery.
  - The Angola regression hash excludes only `groundTrack`. Any new `SimResult` field must be absent on the legacy path, or be excluded the same way **with owner approval**.
- Agents may not `Read` `web/public/data/**`; load data through `engine/test/helpers/*` and print aggregates only.
</context>

<task>
**Part 1: measure (no engine source edits yet).** Write throwaway analysis as Vitest files under `engine/test/analysis/` (skipped by default via `describe.skipIf(!process.env.SP_ANALYSIS)`) and record the results in `docs/rebuild/OPERATIONS_MEASUREMENTS.md`:
1. Count the qualifying alerts (Kp ≥ `STORM_ALERT_KP`) per year, the same-day duplicates in the shipped storms, and the alerts per flight for the demo designs (`content/demo/*.json`, the challenges, the default Angola/Jeddah designs).
2. Prototype **continuously propagated** target and Funda windows (A4) with the same equations as `orbit.ts` at 30 s steps, from the launch day through the flight. Report, per scenario and demo design:
   - target windows per mission and their mean spacing vs `revisitDays()`;
   - Funda contacts per day (mean/min/max) and mean contact minutes vs the legacy `contactMinPerDay` (gap %);
   - the runtime cost per simulate (ms), for both the full-flight and the lazy per-day approaches.
3. For the data economy (A5), compute delivered GB and the presses needed under **Option A** (capture-only, the brief literally) and **Option B** (autopilot + priority ops; the owner approved B in principle on 18 Dec 2026, subject to these numbers).
4. **STOP:** post the measurements and a proposed contract (types + rules) in `ISSUES.md` under "2026-12 Operations contract (proposal)" and in your chat reply. D1 (B), D6 and D7 are approved in principle; say plainly whether the numbers support B, and ask the owner to approve the contract. Do not edit `engine/src/**` until the owner answers in this chat.

**Part 2: implement the approved contract** (test-first; adapt names to what was approved):
5. Contracts (additive): `StormDecision {eventId, eventDate, policy}`, `OperationCommand {opportunityId, kind: 'capture' | 'transmit', acceptedAtSeconds}`, `OperationsPlan {stormDecisions, commands, standingPolicy?}`, `ObservationOpportunity {id, date, startS, endS, target, usable, reason: Msg, maxCaptureMB}`, `GroundContactWindow {id, date, startS, endS, capacityMB}`, and the output `SimResult.operations?` with opportunities, contacts, accepted/rejected/missed commands, storm decisions and outcomes, and per-day action totals. `MissionDesign.operations?: OperationsPlan`. **Absent operations ⇒ the legacy path, byte-identical.**
6. **Per-event storms (A2/A3):** the operations path resolves each alert by `eventId` with an independent stream `createRng(mixSeed(seed, hashString(eventId)))` (document `mixSeed`/`hashString`; FNV-1a or similar, pure ES). Missing decision → `standingPolicy` → legacy `stormPolicy` → `'ride-out'`. Same-day merge rule as A3. The legacy path keeps the exact current draws.
7. **Windows (A4):** an `orbit.ts` addition, `propagatedWindows(type, altitudeByDay, startDay, target, swathKmByDay, station)`, returns stable IDs `obs-<yyyymmdd>-<n>` / `con-<yyyymmdd>-<n>`. Lazy per-day generation with memoisation if the measurements require it. Contact capacity = `downlinkMbps × seconds / 8`; capture allowance per the approved D1 rule (bounded by `camera.dataMBPerDay × payloadDuty` for that day). Jeddah: optical usability from the existing cloud tags only on days with tags; no invented cloud readings.
8. **Data accounting:** per the approved D1 rule, reusing `commsDay` semantics for storage and overflow. Totals must reconcile: Σ capture ≤ the daily allowance; Σ transmit ≤ Σ contact capacity; legacy totals are unchanged when there are no commands under option B.
9. **Mission codes:** `SP2-` encodes the design + operations plan (event IDs compacted to a stable short form, commands delta-encoded against the engine's deterministic window order). `SP1-` decoding is unchanged and still produces the legacy path. Keep the length under 2,000 characters for a typical mission, or use a documented local JSON export for long plans.
10. **Tests (all new, none loosened):**
    - legacy byte-identity: `angola-hashes.json`, demo codes, challenge codes, golden 1/2/3 unchanged;
    - determinism: the same design + seed + plan gives a deep-equal result (×3 runs);
    - independence: changing the storm A decision leaves storm B's outcome unchanged (for every pair in a multi-storm design);
    - decision preservation: re-deciding a later event keeps earlier decisions;
    - same-day storms (synthetic fixture);
    - reconciliation: day-0 contact sum vs `contactMinPerDay` within one 30 s sample at the legacy epoch; the 365-day gap is as measured; captures ≤ the allowance; transmissions ≤ capacity;
    - cursor restore helper: `restoreCursor(oldResult, newResult, isoDate)` handles reentry before the date, a date outside the timeline, duplicate dates, and a lower-bound outcome (brief §6.5), exported for the UI;
    - SP1 round-trip unchanged; SP2 round-trip; fuzz over SP2 decode (no raw errors).
11. **Adapter:** expose `simulateOps(design, plan)`, `restoreCursor` and the types through `web/src/engineAdapter.ts` with no UI changes (6B consumes them). Add a web test that the adapter returns the engine values unchanged.
12. **Docs:** `ISSUES.md` (approved contract, rules, game-balanced tags), the `content/sources.csv` rows for new game-balanced parameters (capture tolerance, overflow priority, same-day rule), and HANDOFF.
</task>

<constraints>
- NEVER change the legacy output. If any existing test or hash changes, revert and rethink; do not re-baseline.
- NEVER let a storm response change orbit lifetime or density (brief §4.10 "How this joins with storms").
- NEVER expose a battery-drain or attitude effect (brief §4.11).
- Pure TypeScript, strict, no new dependencies, no DOM/Node APIs in `engine/src`.
- Performance: `simulate()` with an operations plan ≤ 250 ms for a 9,800-day flight on the owner's machine (record OS and CPU; measure and report); the legacy path is not slower than today (±10%).
</constraints>

<steps>
1. Branch setup and gates. Skills: `superpowers:test-driven-development` (strict red/green for Part 2), `superpowers:systematic-debugging` if any legacy hash moves, `code-review` at the end.
2. Part 1 → STOP for owner approval → Part 2 in the order 5→12, a commit per item with the `✅` evidence line.
3. Before the PR: run the whole engine suite three times (flake check) and paste the counts. Engine counts rise; the 3 expected failures and 7 skips are unchanged.
</steps>

<quality>
Level of finish (A18; read `docs/rebuild/QUALITY_BAR.md` and look at `docs/rebuild/benchmark/quality-benchmark.webp` as a standard, not a design to copy):
- Engine-only phase, so there is no visual gate. The outputs you add (`ObservationOpportunity`, `GroundContactWindow`, operations totals) are the only sources the 6B/6C HUD may show for target countdowns, capture and transmit (`QUALITY_BAR.md` §1.1). Give each a stable ID and the fields a HUD needs (start, end, reason), so the UI never has to invent one.
</quality>

<acceptance>
- [ ] Measurements doc and owner-approved contract recorded in ISSUES.md.
- [ ] Legacy path byte-identical (hashes, demos, challenges, golden).
- [ ] Per-event decisions are deterministic and independent; same-day rule tested.
- [ ] Windows propagate across days, reconcile as specified, and have stable IDs.
- [ ] Capture and transmit bounded by the existing capacities; data totals reconcile.
- [ ] SP2 codes round-trip; SP1 untouched; the adapter exposes the new API; performance budget met.
</acceptance>

<stop_conditions>The mandatory stop after Part 1. Also stop if: the contact-minute gap is > 15% (A4b); the performance budget cannot be met; any legacy value changes; the owner picks option A (then also propose the score-version change for D7 before implementing).</stop_conditions>

<output>Final report per `_SHARED.md` §9 with the measurement table. Next: `prompts/rebuild/P06B-mission-control.md` (needs Phase 5 merged too).</output>
