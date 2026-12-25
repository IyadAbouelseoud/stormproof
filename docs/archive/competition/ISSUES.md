# ISSUES

## 2026-11-14 Content schema needed by the engine (for Dua, content lane)
The engine reads `content/parts.json`, `content/rockets.json`, `content/scenarios/angola.json` with the types in `engine/src/catalog.ts` (`Part`, `Rocket`, `Scenario`).
Until those files land, engine tests use `engine/test/fixtures/content-stub.json` (all values game-balanced except Electron 200 kg from AGENTS.md s5).
Every entry needs `src` = a `content/sources.csv` id, or "game-balanced". Part ids in the stub match `mock-result.json`.
Open: the per-form-factor bus (structure + EPS + harness) mass/cost in `catalog.ts` `BUS` is game-balanced; replace with sourced values if available.

## 2026-11-14 Engine wiring for web/ (for Renad)
The real engine is ready behind the frozen SimResult shape (`engine/src/index.ts`):
```ts
import { createEngine, engineDataFrom } from '@stormproof/engine';
const engine = createEngine(engineDataFrom({ meta, bins: { sso_truth, sso_plan, iss_truth, iss_plan }, storms, content }));
const result = engine.simulate(design); // also engine.encodeMission / engine.decodeMission
```
`meta` = data/density_meta.json, `bins` = ArrayBuffers of data/density_*.bin, `storms` = data/storms.json, `content` = { parts, rockets, scenarios } (until content/ lands, engine/test/fixtures/content-stub.json).
Behaviour notes (no contract change):
- truth mode applies a seeded launch slip (0-12 months): `timeline[0].date` is the ACTUAL launch date and may be later than `design.launchDate`; the slip is the cause with id `launch-slip` (months). The mock's `timeline[0].date === design.launchDate` holds only in plan mode.
- `missionCode` is `SP1-...` and round-trips through `decodeMission`.
- Timeline rows are daily for the whole flight (up to about 9,800 rows when alive to 2041); sample for charts in the UI.

## 2026-11-14 Prompt E1/E2 contract change (APPROVED by Iyad 2026-11-14 11:32)
Additive only; Angola results byte-identical (engine/test/angola-regression.test.ts, stored hashes in fixtures/angola-hashes.json).
- `RequirementId` gains `'event-look'` (value = days to the first useful look, -1 when none; sense max; met never true at -1).
- `SimResult.eventReplay?` (`EventReplay`, `EventLook` in contracts.ts): adds `reentryDate` and `revisitDays` beyond the prompt's list (both needed by the UI). Absent for Angola.
- catalog.ts (not frozen): `Scenario.targetLatDeg/targetLonDeg/lookWindowDays/event/requirementSet/textId`, `Part.cameraType/offNadirFactor/scenarios`, `Rocket.minPriceUsd` (G3), `Content.cloudTags`.
- flight.ts reads `scenario.targetLatDeg` (fallback TARGET_LAT_DEG = Angola). Revisit requirement now multiplies the swath by the pointing part's `offNadirFactor` (default 1; the stub has none, so Angola unchanged).
- Score weight: with N requirements each is worth 80/N (Angola N=5: 16, unchanged; Jeddah N=6: 13.33).
- Cause chain: new cause id `cloud` (optical: looks blocked; radar: looks through cloud). Trimming order to keep <= 5: propulsion, storm, launch-slip.
- Radar event revisit is halved (it also images on night crossings). game-balanced, in sources.csv cam-radar-study.

## 2026-11-14 Prompt E4: IMERG layer id
`IMERG_Rain_Rate` (named in prompt E) is NOT in the GIBS WMS capabilities. pipeline/fetch_gibs.py --jeddah falls back to `IMERG_Precipitation_Rate_30min` (30-minute IMERG, about 10 km) and records the layer actually used in credits.json. Frames: 24 Nov 2022 03/05/07/09/12 UTC and 25 Nov 03 UTC (chosen around the reported 6-hour storm on the morning of 24 Nov, local time UTC+3). Black = no rain (JPEG, no transparency). MODIS Terra true colour 23-27 Nov 2022 also fetched (26 Nov shows the swath gap, matching the "no-image" tag). Nothing faked.

## 2026-11-14 Prompt E Part 2 (G1-G5) status, additive only
- G1: web reads content/text/*.json through web/src/content.ts (pure; English fallback; dev warning once). Engine catalog = content/parts.json + rockets.json + scenarios/*.json with the text ids (no mapping needed except scenario 'jeddah-flood' -> text 'jeddah'). Engine tests keep the stub for the golden/Angola regression tests and use the real catalog for Jeddah tests.
- G2.1 message params: NOT moved into the engine. Changing engine Msg keys/params would change every Angola SimResult (Msg objects are part of it) and break the byte-identical rule. Kept engine keys; Arabic comes from web/src/i18n/engine-ar.json (all engine keys incl. the new event/cloud keys have Arabic templates using only engine params; tested in web/test/content.test.ts). content/text/messages.json advice texts are available via content.ts messageTemplate() but not yet shown. Decision for Iyad: accept, or schedule a v2 Msg migration that re-baselines the Angola hashes.
- G2.2 done: DENSITY_MIN_ALT_KM 150 / DENSITY_MAX_ALT_KM 800 in constants.ts (SOURCES), exposed with HOURLY_BELOW_KM and REENTRY_ALT_KM in web CONSTANTS. The Orbit band still uses the adapter's engine search (unchanged).
- G2.3 done: SimResult.groundTrack (one day, 30 s steps, <= 720 points, deterministic). The Flight map still uses the adapter's own track (switch pending); Angola regression hash excludes this new field only.
- G2.4 NOT done: no coastline source file was supplied offline; nothing shipped, map unchanged (graticule only). Needs a Natural Earth file + licence check.
- G3 done: Rocket.minPriceUsd; spacex-rideshare 350,000 USD flat ("estimate, not a quote" on the Orbit card); Electron price labelled game-balanced on screen. Test: 6 kg and 3U/6U same launch cost.
- G5 partial: P1 Brief hero, P2 Angola card, P7 Jeddah card with SI tag + bilingual alt (content/text/art-alt.json). P3, P5, P6 placements not done.
- F8 axe: @axe-core/playwright is not installed (final-pass dependency, AGENTS.md s3); no axe run was made. Jeddah Playwright smoke (web/scripts/smoke-jeddah.mjs) passes at 390x844 and 1440x900, EN and AR: no console errors, no external requests, no overflow.

## 2026-11-14 Decisions from Iyad on the prompt E open items
1. G2.1 message keys: ACCEPTED as is. The engine keeps its own Msg keys; no migration. Angola hashes stay byte-identical (re-checked against main: the same 6 hashes pass on main and on feature/jeddah).
2. G2 changes: confirmed by Iyad in chat at 12:26; treated as approved.
3. G2.4 coastline: CUT. The map keeps its graticule and ground-station markers; no coastline file ships.
4. F8 axe: left for the final pass; @axe-core/playwright not installed.
5. Art P3/P5/P6 and Flight map wiring to SimResult.groundTrack: moved to the UI lane (prompt G, G6b); not touched on feature/jeddah.

## 2026-11-14 Final pass (prompt C)
- Saturday 20:00 playtest result: not provided (nothing was pasted into the final-pass session).
- Fuzz finding, fixed (a84278d): decodeMission leaked a raw URIError for broken percent escapes, and accepted launch dates outside 2015-2026 (or off the calendar) that made simulate() throw. Tampered codes now fail with a clean "mission code:" error; the web shows the inline "invalid code" message. No contract change.
- mock-result.json (shared contract fixture) still carries the old hint text "about 2.5 years early". It is shown only if the data files fail to load ("Sample data" fallback, English). Not edited (fixture); the live hint comes from engine/src/closest.ts and states days.
- Track 3 note for Iyad: `.claude/settings.json` allows `Bash(echo $NASA_API_KEY)`. Consider removing that permission; no key was found in the tree or in git history.

## 2026-11-15 Prompt H (final polish)
- P6 "Sun survivor" medal (truth life > plan life): reachable, so its condition is unchanged. Scan of 576 Angola designs (SSO and 51.6 deg, 300-600 km, launches Jan/Apr/Jul/Oct 2015-2026, default parts): 112 earn it; the largest gain is 51.6 deg, 500 km, Oct 2024 (+1,087 days). At the default 500 km SSO / Apr 2023 it is locked (the real Sun was stronger); the medal now shows progress text instead of a bare "Locked".
- Storm vote: the player now decides once (the first Kp >= 7 storm, full-screen card); later storms no longer pause playback and appear in the log grouped by month. Engine and policy semantics unchanged (the vote always stood for the whole flight).
- demo-walk.mjs runs in Engineer mode by default (the judges' demo). In Cadet mode the same numbers show; only two labels differ ("Lifetime" reads "Stays up for").
- No engine, golden, content-number, sources.csv-row or demo-code change. New content file: content/text/couplings.json (which parts/settings move each requirement; no numbers).

## 2026-12-22 The rebuild is replanned
The owner asked for fewer phases, fewer restrictions, parallel work and all 3D made again. The thirteen-phase plan is archived in `docs/archive/rebuild-v1/`; the new one is `prompts/README.md`. No game code, engine code or data changed.

Decisions from the old plan that still hold: no visible AI tag; everyday imaging and downlink stay automatic, with the player's operations on top (old D1, option B); score formula unchanged (D7); NASA for the Earth (D4); the classic screens go at release, after the owner has played (D5); old missions stay byte-identical.

Changed, by Claude under the owner's open brief, for the owner to correct:
- **D6, storms.** Was: stop at every qualifying storm. Now: stop only when the storm threatens something, because a flight has 14 to 21 alerts (measured).
- **The 15% contact-time stop (A4b).** Measured: today's fixed-day gauge reads 15 to 28% above propagated contacts. The gauge stays, play uses the propagated windows, and Engineer mode says they differ.
- **Truth hidden before the first flight.** Planning shows the 2019 forecast only; the real Sun appears after flying.
- **A18 scoring table** replaced by a fresh reviewer agent and two looks by the owner. The benchmark picture stays as the floor.
- **Jeddah** is planned as its own game, with orders that lead up to the flood. The scored flood passes stay those of `eventReplay`; the new passes give way to them.
- **Crew.** Handovers only between acts; in flight the device stays on the table. Ownership is per control and no longer per screen. The storm vote is per storm, with the tie rule unchanged. Two or three players may share the four stations. New mission codes leave names out.
- **Blender is scripts only**, without a window and without the Blender MCP (owner, 22 December: save usage). Write, check one contact sheet, edit, show.
- **Arabic place names:** كونيني and فوندا. The owner left the choice to the planner. The Story lane changes the old spellings in `content/`.
- **The Gemini pack is cut** from 117 pictures and clips to 4 pictures and 8 voice recordings (owner, 22 December). The sessions make the rest; the long list is in git history.
- **No stops.** Sessions never ask the owner and never wait for his look (owner, 22 December). They check themselves by `docs/CHECKS.md`, merge into `v2`, and the last lane reports the wave. He starts each wave and says when to release.
- **Integration branch** is `v2`. `rebuild/game-experience` is out of use.
- **Dependencies** no longer need a question when they meet the rule in `AGENTS.md`.
