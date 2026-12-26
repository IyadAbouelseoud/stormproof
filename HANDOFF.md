# Handoff

Updated 26 December 2026.

**Now:** all three waves of the rebuild are finished and released: Iyad said yes on 26 December 2026, and `main` was moved forward to `v2`. The last commit of the old version is `07b7de9`.

**Also live since 26 December 2026** (`b6fb759`, Iyad's yes): a fast first load and a *Lightest* picture for low-cost phones (`docs/handoff/speed.md`), asked for by Iyad for his Redmi 14C. Not yet tried on that phone.

**Next:** Iyad has a few minor changes in mind for later. Work on `v2` as before; the next merge into `main` needs his yes again.

**Read first:** `docs/handoff/finish.md` (wave 3: what is new, what was decided, what is weak), then `docs/ARCHITECTURE.md`. Older notes by part: `hangar.md`, `launch.md`, `orbit.md`, `story.md`, `stage.md`, `engine.md`, `sky.md`; where they and `finish.md` differ, `finish.md` is right.

**See it:** `pnpm --filter @stormproof/web dev`, then the address it prints.

## Checked
Web tests and `tsc` ran on the last build or one lamp setting before it. The eight ways, the challenges, the rough weather and the frame times ran on 26 December before the last small changes (climb camera and shutter, the card being pinned, the wall lamp). After the climb change two whole missions and the climb's frame times were run again; one of those missions also had the pinned card.

| Check | Result |
|---|---|
| Engine | 212 passed, 3 expected failures (the disclosed NASA DAS ones), 9 skipped. No golden test or frozen hash touched |
| Web, `tsc` | 222 passed, 1 skipped; clean |
| Pipeline (`uv run --with pillow pytest -q`) | 35 passed |
| Whole missions by script, title to debrief (`qa/play/ways.sh`) | All eight ways, 0 faults, 0 console errors, 0 outside requests: mouse, touch at 390x844, keyboard only, Arabic, crew, reload on the way, calm motion. Both missions also flown twice in one sitting |
| Challenges | All eight solutions played from the first day in orbit to the debrief |
| Rough weather (`qa/play/weather.mjs`) | Blocked storage, back and forward, reload in every scene, a lost graphics context and old `SP1-` codes all come back; a broken code gets a plain answer |
| Blind test | Fresh reviewers chose between wave 2 and now without being told which is which: see `docs/handoff/finish.md` |

**Frame times**, owner's computer, 1440x900, nothing else running, median / 95th in ms, budget 16.7:

| | Title | Briefing | Hangar | Planning | Launch | Orbit | Debrief | Black box |
|---|---|---|---|---|---|---|---|---|
| High | 8.4 / 16.7 | 16.6 / 16.8 | 8.4 / 16.7 | 8.3 / 16.7 | 8.4 / 16.7 | 8.3 / 8.5 | 8.3 / 8.4 | 8.3 / 8.4 |
| Medium | 8.4 / 16.7 | 8.5 / 16.8 | 8.4 / 16.7 | 8.3 / 16.7 | 8.3 / 16.7 | 8.3 / 8.4 | 8.3 / 8.4 | 8.3 / 8.4 |

At full size: the picture did not shrink itself to get there. The title on High drops frames (95th 25 ms) for its first five seconds, while the hall loads behind it. The climb holds 8.3 ms, worst twentieth 8.6.

**Known limits, unchanged:** three NASA DAS comparisons fail and are disclosed in the README; empirical air-density models under-respond to storms; Funda's position is approximate; Helioviewer states no terms of use or rate limit that we could find.

The log up to 21 December is in `docs/archive/rebuild-v1/HANDOFF-until-2026-12-21.md`.
