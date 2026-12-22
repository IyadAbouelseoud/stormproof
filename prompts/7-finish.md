# 7. Finish

Join the lanes, play the game until it is good, and get it ready to ship.

Make visuals look better.

## Why
Six sessions built this. Your job is that nobody can tell.

## Read
`AGENTS.md`, `docs/GAME.md`, `docs/ART.md`, `docs/ARCHITECTURE.md`, `prompts/README.md`, every note in `docs/handoff/`. You own every file. Work on `v2`.

## Do
**Join.** The lanes are already on `v2`. Remove the blockouts, the requests lanes left for each other, and the duplicates. Build the long moves nobody could own alone: hall door to pad, separation to orbit, last signal to control room.

**Play.** Whole missions, by the ordinary controls, with the sound on. Find the weakest minute, fix it, play again. Finish both missions, won and lost, and every challenge. Give Jeddah as much time as Angola. Play every one of the eight combinations: two missions, Cadet and Engineer, solo and crew. At least one full flight each as: a first-time Cadet, an Engineer who checks numbers, a crew of four, an Arabic player on a phone, someone with only a keyboard, someone with reduced motion. Fix what you find rather than listing it.

**One hand.** Walk the scenes in order and compare light, exposure, scale, material, type, sound level and pace. Bring the outliers to the best scene, not to the average.

**Hold up.** Budgets on this machine and on a phone-sized screen. A cold load on a slow connection. Reload, back button, lost WebGL context, blocked storage, old `SP1-` codes. Accessibility against WCAG 2.2 AA. No network requests. No console errors.

**Same game, four ways.** Run the same design and decisions through all four ways to play and compare every outcome. Look for crew interface left over in solo, facts missing from Cadet, and stations with nothing to do.

**Tell the truth.** `docs/COPY.md` holds every line from every lane. Every number on screen traced to the engine or a source. Every asset with a manifest entry. The README rewritten for the new game, with its data credits, licence note, known limits and one line on AI use. New captures. `DEMO.md` rewritten or retired.

**Clear out.** `#classic`, old screens, old art, old models and old scripts go once you have played the new game through and it covers them. Git keeps them, and the live site still runs the old version until release.

## How to work
Useful skills: `gamedev:web-game-playtest`, `gamedev:performance-optimization`, `gamedev:game-feel`, `guidance:wcag`, `code-review`, `security-review`, `superpowers:verification-before-completion`. Playtests from different points of view can run side by side; so can the checks. Use the `look-reviewer` agent on a full recorded run. Read what each lane called weak in its note and start there.

## Done when
- You played a whole mission twice in a row and wanted to.
- `docs/GAME.md`, "It has failed if", describes some other game.
- Angola and Jeddah are equally finished.
- The engine, web and pipeline tests pass, with the known limits stated.

Check and finish as `docs/CHECKS.md` says, without stopping to ask. Leave `v2` in a state that could go live as it is: tests green, production build checked, README done. Then tell Iyad the game is finished, how to play it, what is still weak, and that saying "release" puts it on the live site. Do not merge into `main` yourself.
