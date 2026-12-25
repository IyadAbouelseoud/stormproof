# Handoff

Updated 25 December 2026.

**Now:** wave 2 of the rebuild is finished and on `v2`. Every scene is at its final look: hangar, planning, launch, orbit, debrief, black box and the control room they share. Both missions (Angola, Jeddah) and all four ways to play (Cadet or Engineer, solo or crew) go from the title to the debrief, in English and Arabic, on a computer and at phone size. `main` and the live site are unchanged.

**Next, on the owner's word:** wave 3, `prompts/7-finish.md`. Nothing goes to `main` before he says "release".

**Read first:** `docs/ARCHITECTURE.md`, then the notes of wave 2: `docs/handoff/hangar.md`, `launch.md`, `orbit.md`, `story.md`. Wave 1: `stage.md`, `engine.md`, `sky.md`.

**See it:** `pnpm --filter @stormproof/web dev`, then the address it prints.

## Checked on the joined build
| Check | Result |
|---|---|
| Engine | 211 passed, 3 expected failures (the disclosed NASA DAS ones), 7 skipped. No golden test or frozen hash touched |
| Web, `tsc` | 204 passed, 1 skipped; clean |
| Pipeline (`uv run --with pillow pytest -q`) | 35 passed (26 and 1 skipped without Pillow) |
| Download budget | All scenes inside. Title 9.6 of 10 MB, counted until the lamp is on; before wave 2 the count also took in what loads after that |
| Whole missions by script, title to debrief (`qa/play/stage.mjs`) | All eight ways, 0 faults, no outside requests: mouse, touch at 390x844, keyboard only, Arabic, crew, reload on the way, reduced motion, the suggested change flown to a second debrief. After the last change to the launch, two were run again: Angola Engineer solo, Jeddah Cadet crew Arabic by touch with a reload |
| By hand in the browser | Jeddah Cadet and Angola Engineer, start to finish, on builds just before the last round |
| Lost graphics context | Comes back in launch, orbit and debrief |

**Frame times**, owner's computer, 1440x900, nothing else running, median / 95th in ms, budget 16.7:

| | Title | Briefing | Hangar | Planning | Launch | Orbit | Debrief | Black box |
|---|---|---|---|---|---|---|---|---|
| High | 16.6 / **25.0** | 8.3 / 8.5 | 16.7 / **24.9** | 8.4 / 16.8 | 16.7 / 17.5 | 8.4 / 16.7 | 8.4 / 16.8 | 8.3 / 8.5 |
| Medium | 8.3 / **25.0** | 8.3 / 8.4 | 8.4 / 16.7 | 8.3 / 16.7 | 8.3 / 16.7 | 8.3 / 8.5 | 8.3 / 16.6 | 8.3 / 8.4 |

**Failing, left as it is:** the hangar on High costs about 16.2 ms a frame, so one frame in twenty is late; the title too, on both, while the rest of the hall loads behind it. The one setting that would buy the time (edge smoothing after the picture instead of in it, 3 ms) breaks thin lines into dashes.

## Weak
- **Jeddah: no design meets every goal.** The engine's numbers do not allow it (radar passes too seldom or costs too much; a camera sees cloud on the flood day). The engine is frozen, so planning now says so plainly instead of giving advice that cannot work. A wave 3 decision.
- Seven parts never fit a 1U or 3U; only the 6U can fly.
- On a phone a radio line covers the last line of the first sheet for a few seconds. In orbit the radio line and the order line overlap for a moment.
- After a reload with the wings still folded the picture takes about 12 s.
- Smoke far from the fire is brown to mauve. Land in orbit is as sharp as NASA's map, so the Sahara stays soft.
- Chrome sometimes logs `glGetProgramiv: Program object expected`. Nothing visible follows; cause unknown.
- `HangarScene.tsx` and `game/assembly/Hangar*` are the old bench, kept only because one test still imports them.

## Not checked
- No person but the builders has played it, and **nobody has heard the sound**.
- No real phone, no Safari or Firefox; phone sizes were emulated in Chrome.
- Arabic by a native reader: the doubtful lines are listed in each note.

**Known limits, unchanged:** three NASA DAS comparisons fail and are disclosed in the README; empirical air-density models under-respond to storms; Funda's position is approximate; Helioviewer states no terms of use or rate limit that we could find.

The log up to 21 December is in `docs/archive/rebuild-v1/HANDOFF-until-2026-12-21.md`.
