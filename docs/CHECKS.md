# Working without stopping

Iyad starts each wave and hears back when it is finished. In between, nobody asks him anything. This page says how a session decides, checks itself and finishes.

## Decide and go on
- **Do not ask, and do not wait.** No questions, no plan to approve, no "shall I continue". Pick the option that best serves `docs/GAME.md` and `docs/ART.md`, note it in a line, and keep building. If two options are close, take the one that is easier to change later.
- **The skills' approval steps are already answered.** Iyad has approved the design (`docs/GAME.md`, `docs/ART.md`, `docs/ARCHITECTURE.md`) and the work in your prompt. Use a skill's method and skip its question:
  - brainstorming: the design is approved, choose your own approach;
  - worktrees: yes, work in one, and carry on past a baseline failure by finding its cause;
  - plans: go straight from plan to work;
  - finishing a branch: merge into `v2` as described below;
  - an asset that needs an approved target: you and the `look-reviewer` approve it.
- **Something is missing or broken?** Find the cause, fix it, or build round it with a fixture. After three honest attempts, take the simpler version that works, write down what you gave up, and move on.
- **Something would cross a line in `AGENTS.md`, cost money, or was refused by a permission check?** Do not do it and do not look for a way round it. Do without, write it down, and carry on with everything else.
- **One exception:** if the NASA key has leaked, say so at once.
- If Iyad writes to you while you work, fold it in and keep going.

## Check yourself
Do this on the running game, for each scene as it is finished and again before you merge. Fix what you find; do not just list it.

**1. Nothing out of bounds.** The lines in `AGENTS.md` hold. Numbers trace to the engine or a source. Frozen hashes and golden tests are untouched. No people, no logos, no network requests. You stayed in your own folders, or left a request in your note.

**2. Nothing broken.** Tests pass. No console errors. Play it by the ordinary controls: both missions, all four ways to play, both languages, mouse, touch and keyboard, 1440 × 900 and 390 × 844, reduced motion. Pause, reload in the middle, go back, do things in the wrong order and twice.

**3. Nothing weird.** Look at captures and at the thing moving. The usual suspects: parts that float, sink or cut through each other; wrong scale beside a known object; light with no source, or shadows that disagree; flicker, shimmer, stretched or visibly repeating texture; a camera inside a wall; motion that snaps, slides or never settles; sound that is late, doubled or missing; text cut off, overlapping or running the wrong way in Arabic; a state on screen that the engine does not agree with.

**4. It feels like a game.** Play it as a player, with the sound on. Then open the skills your prompt names and hold your scene against them: their **Gotchas**, and **Verify**, **Check it** or **Quality gates** where they have one. Most useful by question:

| Ask | Check against |
|---|---|
| Does every action answer at once, in motion, light and sound, and does the big moment feel bigger than the small ones? | `gamedev:game-feel` |
| Does the camera show what matters and never fight the player? | `gamedev:camera-systems` |
| Does the picture lead the eye, and does it match the words in `docs/ART.md`? | `gamedev:game-visuals`, `gamedev:threejs-materials-lighting` |
| Can you tell what happened with your eyes closed? | `gamedev:audio-design` |
| Does a new player know what to do next without reading much? | `gamedev:game-ui-ux`, `gamedev:input-systems` |
| Does it survive a real play-through by ordinary controls, late and missed inputs included? | `gamedev:web-game-playtest` |
| Does it hold its frame time in the heaviest moment? | `gamedev:performance-optimization` |
| Would you want to do it a second time? | `gamedev:game-loop`, "Find the part worth playing twice" |

**5. It holds up beside the references.** Put your capture next to `docs/look/benchmark.webp`, the pictures in `assets/incoming/gemini/` and, from wave 2, Stage's corner. For real hardware and places, look up real photographs to check shape, scale and wear; learn from them and do not copy or ship them. Then the `look-reviewer` agent, as `docs/ART.md` describes.

**Know when to stop.** You are done when what is left is taste. After four rounds on one scene, keep the best version, write down what still bothers you and go on. Do not polish one corner while another is grey.

## Finish
1. Write your note in `docs/handoff/`. First line `Status: done`. Then what is done, what is weak, what you decided for Iyad, uncertain Arabic, and what the next person needs.
2. Bring in the newest `v2` (`git fetch`, merge `origin/v2` into your branch), fix any conflict, and run the tests and a full walk-through again on the joined result.
3. Put it on `v2` yourself: `git push origin HEAD:v2`. If someone else got there first, repeat step 2. Never force, and never touch `main`.
4. Look at `docs/handoff/` on `origin/v2`. **If every lane of your wave says `Status: done`, you are the last one in:** play the whole joined game once, fix what the joining broke, update `HANDOFF.md`, push, and tell Iyad the wave is finished. If others are still working, say only that your lane is in.
5. Tell him with a notification if you have that tool, and with your last message either way:
   - `Wave 1 is finished. You can start wave 2.` in the first line, or `Stage is in. Engine is still working.`
   - how to open the game in one step, and a few captures;
   - what is new for a player, what is weak, and what you decided for him;
   - no question. He starts the next wave when he is ready.

If a usage limit or a crash cuts a session short, nothing is lost that was committed and pushed, so commit and push your branch often. Iyad sends "carry on" and you pick up from your note and the git log.
