# Game rebuild: brief validation pass (Phase 0)

**Date:** 18 December 2026 · **Brief:** `docs/rebuild/GAME_REBUILD_BRIEF.md` (sha256 `4aa4cfa5…c08c325`) · **Audited commit:** `main` = `5b24d0eb0726a271abc138528cf66b4fd86f6eba` (re-confirmed in this session).

This is the second-pass review the brief asks for (brief §14), done against the actual code, not memory. The brief stays the source of truth. This file adds **amendments (A-n)** that override the brief where they conflict, and **owner decisions (D-n)**. Every phase prompt in `prompts/rebuild/` already includes the amendments that apply to it.

Verdict: the brief is sound and unusually careful about scientific honesty. Its main gaps are in **the operations model (§4.10)**, which would break the data economy and repeat the same pass windows every day as written; **one-chat-per-phase execution**, where Phases 2 and 6 are too big for one session; and a set of **offline traps in the 3D helper libraries** that the brief does not mention.

---

## 1. Facts confirmed in the code (the brief is right)

| Brief claim | Evidence |
|---|---|
| 21 part IDs, 2 rockets | `content/parts.json` (21 exact IDs as brief §4.5), `content/rockets.json` = `electron`, `spacex-rideshare` |
| Battery is not a state-of-charge model | `engine/src/flight.ts`: `batteryPct: r1(pb.minSocPct)`, the per-orbit minimum from `powerBudget()` |
| Storm policy is global | `MissionDesign.stormPolicy`; `events.ts resolveStorms()` applies one policy to all alerts |
| groundTrack is decimated, 1 day, illustrative epoch | `orbit.ts groundTrack()`: 30 s steps, `every = ceil(2881/720)`, so a point every 120 s |
| Funda passes give aggregates only | `orbit.ts fundaPasses()` returns `{passesPerDay, contactMinPerDay}` |
| Feb 2022 is the only storm density correction | HANDOFF, AGENTS s5 |
| No 3D assets in the repo | no `.glb/.gltf/.blend` files in the tree |
| Baseline numbers | engine 164 + 3 expected fail + 7 skipped, web 19/19 (742 i18n keys), pipeline 26/26, build OK (see `PHASE0_BASELINE.md`) |

## 2. Amendments (binding for all phases)

**A1. Branches (the cloud sessions require this).** Each Claude Code cloud chat gets its own `claude/*` branch and may push only there. So: `rebuild/game-experience` is the **integration branch**, created from `main` @ `5b24d0e` plus the Phase 0 docs. Each phase runs in a fresh chat on its own branch, **based on the tip of `origin/rebuild/game-experience`**, and ends with a PR into `rebuild/game-experience`. The owner merges, and the next phase starts only after that merge. Nothing pushes to `main` until the Phase 10 release PR. Never force-push.

**A2. Engine randomness: keep the legacy draw order, and give new events their own streams.** Today `simulate()` draws `rng.next()` once for the launch slip, then once **only for each ride-out alert** (safe-mode draws nothing). So in the current code, changing storm A's response *already* shifts storm B's reset draw. The rule:
- **Legacy path** (no operations plan, all `SP1-` codes): byte-identical behaviour. `angola-hashes.json`, the demo codes and the challenge codes must not change.
- **Operations path** (new): each storm's reset draw comes from its own stream, `createRng(mix(seed, hash(eventId)))`, salted the same way `event.ts` uses `EVENT_SALT`. A decision on storm A then cannot move storm B's outcome. A test proves it.

**A3. Two storm records on one day.** `flight.ts` builds `new Map(resolveStorms(...).map(o => [o.day, o]))`. If two qualifying alerts share a day, the second silently overwrites the first, after both already drew random numbers. Phase 6A must write an engine test that counts same-day Kp ≥ 7 records in the shipped `storms.json`, loaded through the engine test helpers (agents may not `Read` `web/public/data/**`; see A12). In the operations path, decisions are keyed by event ID, with a documented same-day merge rule: payload off if any decision that day is safe-mode, and a reset if any ride-out stream draws one. Legacy behaviour stays unchanged.

**A4. Pass windows must not repeat daily.** `fundaPasses()` and `groundTrack()` always integrate `t ∈ [0, 86400]` from the same epoch. Any per-day window list built from them is identical every day, so a target is either hit every day at the same second or never. That contradicts the engine's mean revisit (14.1 days for the default Angola design). Phase 6A must **propagate continuously from launch** (orbit phase and node longitude carried across days, period from each day's altitude), using the same equations and the 30 s step. Reconciliation tests:
- (a) with the propagation phase reset to the legacy epoch, the summed contact intervals of a day equal `contactMinPerDay` within one 30 s sample;
- (b) over a 365-day span, measure the mean daily contact minutes against `contactMinPerDay` and record the gap. The legacy gauges keep using `contactMinPerDay`. If the gap is over 15%, stop and report it before building on the windows (an owner decision);
- (c) the mean interval between target windows reconciles with `revisitDays()` within a tolerance that 6A measures, documents and tags `game-balanced`.

All of these windows are a "nominal orbit", not ephemeris predictions, and the UI says so in Engineer details.

**A5. Data economy (needs decision D1).** As written, the brief's §4.10 (data only from captured target windows, downlink only when Transmit is pressed) would:
- cut delivered data by about the revisit factor (roughly 10× for Angola), making the 500 GB requirement unreachable and changing every score;
- need hundreds to thousands of button presses over a 3-year mission (about 3 Funda passes a day).

Phase 6A therefore starts with a **measurement spike**. For both scenarios and the demo designs it reports: windows per mission, contacts per mission, presses needed, and delivered GB under each model. Then it implements the option the owner chose in D1.

**A6. Split the big phases so each fits one chat.** The phase order is now **1, 2A, 2B, 3, 4, 5, 6A, 6B, 6C, 7, 8, 9, 10**:
- 2A = satellite assets and data layer
- 2B = hangar assembly interaction
- 6A = engine operations contract (pure engine, test-first)
- 6B = Mission Control scene and per-event storm flow
- 6C = the brief's "Phase 6B" playable operations slice

**6A only touches `engine/`, `docs/` and `ISSUES.md`, so it can run in parallel with 2A–5.** Start it early, because D1 and D7 come out of it.

**A7. Blender-as-code (works in the cloud, verified).** Headless Blender 5.0.1 runs in this container via `uv run --no-project --python 3.11 --with bpy` and exports valid GLBs. All production GLBs are generated by committed scripts in `assets/blender/*.py`, and `assets/blender/build.sh` regenerates them byte-for-byte. A run fails if the output differs from the committed GLBs, apart from the exporter timestamp, which is stripped. The owner's local Blender MCP is optional, for art direction. A hand-polished file must either be folded back into the script or marked `hand-authored` in `models.json`, with its `.blend` source kept under `assets/blender/source/`. EEVEE needs a GPU and is not available in the cloud, so visual checks happen in the real Three.js app through Playwright.

**A8. Offline traps in the 3D libraries (rule 6, offline-first).** Several drei/three conveniences fetch from CDNs at runtime. These are **forbidden**:
- drei `<Environment preset=…>` (downloads HDRIs)
- drei `<Text>` / troika without a local `font` file (downloads a default font)
- `useGLTF` / `DRACOLoader` default decoder path (`gstatic.com`); use **meshopt** (decoder bundled in `three/examples`, no fetch) or self-host any decoder under `web/public/`
- any `https://` URL in model, texture or decoder paths

The smoke and E2E scripts already flag external requests and must stay at zero. HTML overlays are preferred for labels (accessible and translatable).

**A9. Bundle size.** Today it is one 768.5 KB JS chunk (198.8 KB gzip), already above Vite's warning. three + R3F + drei must load through `React.lazy` / dynamic `import()` in a separate chunk, and the title screen must not load it. `web/scripts/byte-budget.mjs` points at a missing baseline (`../../../wt-base/web/dist`). Phase 1 makes it take a baseline from `git worktree` of `main` and sets per-chunk budgets.

**A10. Migration flag.** New scenes are built alongside the old flow. Phase 3 makes the game shell the default. The old 7-screen flow stays reachable at `#classic` for comparison until the owner signs it off at Phase 10 (D5). The integration branch builds and the tests pass at every phase end.

**A11. Test hooks for 3D.** Tests check the DOM, not canvas pixels. Every 3D scene keeps an accessible structured mirror (parts list, sockets, selected/equipped state, fit errors), which the brief requires for accessibility anyway, with `data-*` attributes. Tests assert *rendered model IDs == `MissionDesign`* through that mirror. A `window.__spDebug` hook is allowed only in dev/test builds, never in the production bundle.

**A12. Container realities.**
- The project's Playwright (1.65) browsers are not installed. Scripts accept `PW_CHROMIUM=/opt/pw-browsers/chromium` (see `qa/rebuild/phase0-capture.mjs`). Older scripts use `channel: 'chrome'` and are patched the same way when touched.
- "Headed" runs use `xvfb-run` (installed). WebGL runs on SwiftShader (software), so FPS numbers from the cloud are not performance evidence; real-device checks stay with the owner (Phase 10).
- `Read(./web/public/data/**)` is denied to agents (`.claude/settings.json`). Inspect data only through engine/test loaders that print aggregates.
- Playwright video needs `npx playwright install ffmpeg`, or stitch screenshots with the system `ffmpeg` (as Phase 0 did).

**A13. Science-copy defects found in the baseline** (fix in Phase 3 or 9 copy work; no engine change):
- `orbit.sso_detail` says "constant illumination". A 10:30 SSO still has eclipses, and the engine computes them (`eclipseFraction`).
- Storm copy says "Solar storm" (`log.storm`, `cadet.storm.title`, …). The record is a geomagnetic storm (DONKI GST, Kp). Use brief §12.7 wording.
- The flight HUD labels the cursor date "Launch date".

**A14. Storm pacing.** Under the per-event model, each Kp ≥ 7 alert pauses. To avoid fatigue on long missions, the decision panel gets an optional *"Use this response for the remaining storms"*. It still writes one per-event decision for each later storm, and it can be changed at any later alert (D6).

**A15. Arabic plurals and review.** Strings like `{years} سنوات` and `{days} يومًا` need plural categories. The i18n layer gains `Intl.PluralRules('ar')` support (zero/one/two/few/many/other) with symmetric keys. Flag for native review:
- place names (Cunene "كونيني" vs "كونه", Funda "فوندا" vs "فندا")
- the term "احتمالًا توازنيًا" for "game-balanced"

**A16. Crew handover.** Today the handover hides prior choices (`handover.hidden`). The brief (§4.3) says never hide the satellite design during handover, and that rule wins.

**A17. AI imagery (owner decision D0).** The visible "SI-generated" tag is dropped: no new art gets one, and the existing tags are removed in Phase 9. Kept:
- the README's one-line acknowledgement of AI use;
- a provenance record (`provenance: "ai-generated" | "nasa" | "blender-script" | "hand-authored"`) in the asset manifests;
- the rule that illustrations are never presented as real imagery or data (real imagery = GIBS/NASA, credited).

Phase 1 updates AGENTS.md rule 2 to match.

## 3. Owner decisions

| ID | Decision | Status / recommendation |
|---|---|---|
| **D0** | Drop the visible SI-generated tag | **DECIDED by owner, 18 Dec 2026**: "competition is over, rebuilding for fun". The brief's §7.3 note about a possible awards check on 26 Jan 2027 is overridden by this decision. Implemented per A17. |
| **D1** | Data economy for active operations | **Recommended: B, "Autopilot + priority ops".** Routine imaging and routine downlink continue exactly as the legacy engine computes them, so totals and score match `SP1` for a design with no commands. Captures over the scenario target turn part of *that day's existing allowance* into **priority target observations** (no new MB). Target data waits on board until the player transmits it in a computed Funda window, within `rate × duration`. Missing it costs target looks, not routine data. Overflow follows the existing storage rule, with routine data lost first (game-balanced). **A** = the brief literally (capture-only data, needs a new scoring version and rescaled requirements). Decide after the 6A measurement spike; 6A stops and asks. |
| **D2** | Create and push `rebuild/game-experience` | Needed before Phase 1 (A1). Asked at the end of Phase 0. |
| **D3** | Dev-only tools | **Recommended yes:** `bpy` 5.0.1 (Python, run through `uv --with`, never shipped) and `@gltf-transform/cli` (devDependency, meshopt compression). Runtime packages three, @react-three/fiber@9, @react-three/drei and @types/three are already authorized by the brief. |
| **D4** | Earth texture | **Recommended:** NASA Blue Marble or a GIBS layer (public domain, credited NASA) at 2048×1024 (desktop) and 1024×512 (mobile), bundled. This session's environment now allows `gibs.earthdata.nasa.gov` (also used by `pipeline/fetch_gibs.py`). The fetch goes in a pipeline script, never at runtime. |
| **D5** | When to remove the `#classic` flow | Recommended: at Phase 10 after the owner walkthrough. |
| **D6** | Storm pacing (A14) | Recommended: pause at every qualifying storm, with "use for remaining storms". |
| **D7** | Do target observations affect score? | Recommended: no change to the five or six requirements or the score formula. Target looks feed stars, medals or the patch (tagged game-balanced) and the debrief. A new scored requirement would need a score version bump. |
| **D8** | Live-site access | Done: this session moved to a personal `stormproof` environment (hosts `iyadabouelseoud.github.io`, `gibs.earthdata.nasa.gov`; setup script `pnpm install` + `uv sync`; the script is unproven until a fresh session starts on it). **Start every phase chat on the `stormproof` environment.** |

## 4. Skills and tools per phase (planned)

| Phase | Process skills | Domain skills and tools |
|---|---|---|
| all | `superpowers:verification-before-completion`, `superpowers:requesting-code-review` before the PR, `superpowers:finishing-a-development-branch` | Playwright (scripts + MCP for headed inspection), `worker` subagents for mechanical jobs |
| 1 | `superpowers:brainstorming` (short), `superpowers:writing-plans` | `run`, Playwright, bpy |
| 2A | `superpowers:writing-plans` | bpy (Blender-as-code), optional local Blender MCP, `guidance:setup` (material/colour tokens) |
| 2B | `superpowers:brainstorming`, `superpowers:test-driven-development` (validator, undo stack) | `guidance:build`, `guidance:wcag`, Playwright |
| 3 | `superpowers:brainstorming` | `guidance:build`, `guidance:review`, `not-ai` (copy) |
| 4 | `superpowers:writing-plans` | `dataviz` (bands/Sun stripe), Playwright |
| 5 | `superpowers:writing-plans` | bpy (rocket/pad), `guidance:review` (motion/reduced motion) |
| 6A | `superpowers:test-driven-development`, `superpowers:systematic-debugging` | engine Vitest only, `code-review` |
| 6B | `superpowers:writing-plans` | `dataviz` (telemetry drawers), `guidance:build` |
| 6C | `superpowers:test-driven-development` | Playwright E2E, `demo-video` (optional clip) |
| 7 | `superpowers:brainstorming` | `guidance:wcag` (hot-seat focus), Playwright |
| 8 | `superpowers:writing-plans` | `guidance:build`, `dataviz` |
| 9 | `superpowers:dispatching-parallel-agents` (copy/a11y/i18n tracks) | `not-ai`, `guidance:wcag`, `guidance:fix`, axe |
| 10 | `superpowers:verification-before-completion` | `security-review`, `code-review`, axe, Playwright matrix, `demo-video` |
