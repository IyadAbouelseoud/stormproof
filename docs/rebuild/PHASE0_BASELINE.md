# Game rebuild Phase 0: baseline record

**Date:** 18 December 2026 · **Commit audited:** `main` = `origin/main` = `5b24d0eb0726a271abc138528cf66b4fd86f6eba` ("Add 7-slide pitch deck PDF …") · **Work branch:** `claude/festive-albattani-zobzm9` (merged to `main` with the Phase 0 docs; `rebuild/game-experience` starts from the same commit) · **Brief:** `docs/rebuild/GAME_REBUILD_BRIEF.md`

## 1. Environment
| Item | Value |
|---|---|
| Node | v22.23.5 |
| pnpm | 10.34.6 (`packageManager` pin) |
| uv / Python (pipeline) | uv 0.11.32; the pipeline venv resolves to Python 3.12 via `pipeline/pyproject.toml` (system Python 3.13.18) |
| Playwright | `@playwright/test` ^1.65.1 in `web/`; the matching browser build is **not** installed in the cloud container. Use `PW_CHROMIUM=/opt/pw-browsers/chromium` |
| Headless Blender | `bpy` 5.0.1 on Python 3.11.18 via `uv run --no-project --python 3.11 --with bpy` (GLB export verified) |
| Xvfb / ffmpeg | `/usr/bin/xvfb-run`, `/usr/bin/ffmpeg` present |
| Cloud environment | personal environment `stormproof` (hosts `iyadabouelseoud.github.io`, `gibs.earthdata.nasa.gov`; setup script `pnpm install --frozen-lockfile` + `uv sync`, unproven until a fresh session starts) |

## 2. Baseline gates (all run in this session; none assumed from the handoff)
| Gate | Command | Result | Matches HANDOFF? |
|---|---|---|---|
| Install | `pnpm install --frozen-lockfile` | OK | – |
| Engine | `pnpm test` (engine) | **13 files passed, 1 skipped; 164 passed, 3 expected fail, 7 skipped (174)** | yes |
| Web | `pnpm test` (web) | i18n: **742 keys symmetric**, shell checks pass; Vitest **4 files, 19/19** | yes (19/19) |
| Pipeline | `cd pipeline && uv run pytest -q` | **26 passed** | yes |
| Build | `pnpm --filter @stormproof/web build` | OK. `index.js` **768.50 kB (198.82 kB gzip)**, `index.css` 105.16 kB (17.18 kB gzip); Vite warns of a chunk over 500 kB | – |

The three expected failures are the disclosed NASA DAS golden-2 points (430/2039, 550/2033, 550/2034). They are not touched.

## 3. Browser capture (brief Phase 0, task 4)
Script: `qa/rebuild/phase0-capture.mjs` (reusable; `BASE`, `LABEL`, `ONLY`, `HASH`, `PW_CHROMIUM`). It walks Brief → (crew setup) → Build (equips one option) → Orbit → Launch → countdown → Flight (fastest speed until the storm card) → storm decision (crew: 4 votes, a 2–2 tie) → Report → Re-fly. It records console errors, failed and external requests, horizontal overflow, and the control inventory per screen.

| Target | Combinations | Screenshots | Problems | Storm card reached | Report score | Engine ready |
|---|---|---|---|---|---|---|
| Local `vite preview` of `web/dist` | 16/16 | 272 | **0** | 16/16 | 79/100 in every combination | 172–280 ms |
| **Live** https://iyadabouelseoud.github.io/stormproof/ | 16/16 | 272 | **0** | 16/16 | 79/100 in every combination | 504–1,063 ms |

- The live site serves `assets/index-1zncZt9v.js`, **the same hash** as the local build of `5b24d0e`. The deployed site is byte-identical to audited `main`.
- The matrix covers 1440×900 and 390×844 × EN/AR × Cadet/Engineer × Solo/Crew. Summaries: `qa/rebuild/phase0/local-capture.json`, `live-capture.json`. The full screenshot sets (about 150 MB each) are git-ignored under `qa/rebuild/phase0/shots/`; regenerate them with the script.
- Committed for fresh sessions: 20 curated stills in `qa/rebuild/phase0/baseline/*.jpg` and two flow recordings, `flow-1440-en-cadet-crew.mp4` and `flow-390-ar-engineer-solo.mp4` (stitched from the screenshots with ffmpeg; Playwright's own video recorder needs an ffmpeg build the container lacks).
- The first attempt at the live capture was refused by the network policy. The session then moved to the `stormproof` environment, and the live capture ran in full.

## 4. Current interactions (inventory, from the capture)
| Screen | Interactive controls (1440, EN) | Main actions |
|---|---|---|
| Shell (every screen) | theme, sound, dismiss sound toast, Cadet/Engineer, language, Back/Next, footer links (mission flow, component gallery, token swatches), CML rail steps | navigation is a linear wizard, "Screen n of 7" |
| Brief | 21–25 | Sun-stripe chart, 5 requirement cards, Start mission, sound chip, challenge "Try it", scenario picker, Solo/Team + 4 role name inputs; Cadet coach tips (Got it / Skip tips) |
| Build (equipment bay) | 40 | goal tracker chips (open coupling hints), 7 slot tabs, 2D exploded map dots, option cards (equip), Inspect → Part lab, live gauges |
| Orbit | 15 | altitude slider, SSO / 51.6° cards, FCC "?" popover, rocket fit, green-zone text |
| Launch | 15–16 | Sun Stripe date slider (keyboard), rocket cards, fit checklist, Launch → countdown overlay ("Click or press any key to skip") |
| Flight | 17–37 | Play/Pause, 1×/4×/16×, Skip to end, slip card Continue, storm card (solo: Ride it out / Safe mode; crew: 4×2 vote buttons + tally), "?" popovers, mission log, altitude chart |
| Report | 19 | Best next fix (Apply), Change one thing, Re-fly, Show all causes, medals, Apply design, Copy code, Load mission code, GIBS image, sources drawer |
| Re-fly | 11 | 3 suggested fixes, Fly again, Change one thing |
| Crew handover | 5 | "I'm ready" (the previous player's choices are hidden) |

## 5. Current defects and gaps (to fix in the named phase)
| # | Observation (evidence) | Phase |
|---|---|---|
| 1 | **"Skip to end" jumps past the storm decision**: the player never sees the alert and the default ride-out applies silently (the capture only reached the storm by playing at 16×). | 6B |
| 2 | Storm copy says **"Solar storm"** (`log.storm`, `cadet.storm.title` "Solar storm: strength 7 of 9"); the record is a DONKI geomagnetic storm (Kp). | 3/6B (A13) |
| 3 | **`orbit.sso_detail` says "constant illumination"**: wrong for a 10:30 SSO; the engine computes eclipses for it. | 3 (A13) |
| 4 | The Flight HUD labels the moving cursor date **"Launch date"**, so the date reads as the launch day while it advances through the flight (see `*-11-flight-end.jpg`). | 6B |
| 5 | The "Launch delayed 1 month(s)" slip card stays on screen behind the storm dialog and after the flight ends. | 6B |
| 6 | Crew vote: after the fourth vote the tally disappears and only "Standing vote: Ride it out" shows; a 2–2 tie gives no tie explanation. | 6B/7 |
| 7 | The crew handover hides the design ("choices stay hidden"); the brief wants it visible. | 7 (A16) |
| 8 | At 1440 the goal-tracker strip clips its last chip ("Total cost 1.3M…"). At 390 the header (pitch paragraph + 5 toggles) fills ~40% of the first viewport and the chips scroll sideways. | 3 |
| 9 | The launch "Liftoff" overlay is a small card mid-page with a 2D rocket icon; no ascent, staging or deployment. | 5 |
| 10 | The orbit view is a 2D SVG ring; the flight "scene" is a static illustration band above a 2D chart. No 3D anywhere; no `.glb` in the repo. | 1–6B |
| 11 | "Sound is off. Tap to turn on" toast persists over the header on every screen until dismissed. | 3 |
| 12 | `web/scripts/byte-budget.mjs` points at a baseline dist that does not exist (`../../../wt-base/web/dist`). | 1 (A9) |
| 13 | Ten existing walk scripts in `web/scripts/` (smoke, judge-walk, mode-check, …) use `chromium.launch({ channel: 'chrome' })`, which fails in the cloud container. | when touched (A12) |
| 14 | One 768 KB JS chunk already (Vite warning); 3D must be lazy-loaded. | 1 (A9) |
| 15 | Visible "SI-GENERATED" tags on art, including in the accessible names of the rocket cards ("SI-GENERATED Rocket Lab Electron …") and challenge cards ("SI-GENERATED Watch the Cunene …"). | 9 (D0) |

Not reproduced: the historical headless-Chrome Flight crash (HANDOFF) did not occur in 32 full walks (local and live).

## 6. Phase 0 acceptance (brief §8)
- [x] Existing tests and build results recorded (section 2).
- [x] Screenshots and flow recordings exist: ignored full sets plus a committed curated set and two mp4s (section 3).
- [x] The work branch is clean and based on the audited main commit `5b24d0e`.
- [x] No source files changed. Only docs, the QA capture script, `.gitignore` (capture folders) and `prompts/rebuild/` were added.
- [x] `HANDOFF.md` is the single checkpoint log (no competing status file).
- [x] Integration branch `rebuild/game-experience` pushed (owner approved D2 on 18 Dec 2026; Phase 0 also merged to `main` on the owner's instruction).

**From Phase 1 the phases run locally on the owner's computer (L1), not in the cloud.** Section 1 describes the Phase 0 cloud machine only; the local setup is in `prompts/rebuild/README.md`.
