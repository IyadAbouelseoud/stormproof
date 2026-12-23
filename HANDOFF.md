# Handoff

Updated 23 December 2026.

**Now:** wave 1 of the rebuild is finished and on `v2`. The new game opens at the title and plays through to the debrief, for both missions (Angola and Jeddah) and all four ways to play (Cadet or Engineer, solo or crew), in English and Arabic. The bench corner is at final quality; the pad, the rocket and the control room are plain blockouts for wave 2 to replace. `main` and the live site are unchanged.

**Next, on the owner's word:** wave 2, four sessions side by side, each on a branch cut from `v2`: `prompts/3-hangar.md`, `4-launch.md`, `5-orbit.md`, `6-story.md`. How to run them: `prompts/README.md`.

**Read first:** `docs/ARCHITECTURE.md` (as built), then the notes of wave 1: `docs/handoff/stage.md`, `engine.md`, `sky.md`.

**Checked on the joined build:** see `docs/handoff/stage.md`, "Checked on the joined build".

**Failing check, left as it is:** the title downloads 16.8 MB against a budget of 10, so `web/scripts/byte-budget.mjs` exits 1.

**Known limits, unchanged:** three NASA DAS comparisons fail and are disclosed in the README; empirical air-density models under-respond to storms; Funda's position is approximate; some Arabic terms still need a native check.

**Not checked:** the sound has not been heard by anyone; no real phone, Safari or Firefox; Helioviewer states no terms of use or rate limit that we could find.

Each lane leaves its own note in `docs/handoff/`. The log up to 21 December is in `docs/archive/rebuild-v1/HANDOFF-until-2026-12-21.md`.
