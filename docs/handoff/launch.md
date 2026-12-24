Status: done
# Launch, wave 2

Everything is built. **Nobody has heard it**: a person has to watch it once with the sound on. High is also over its frame budget in a full play-through, with one 3 second freeze (below).

## What is there
- **The control room.** Go or no-go, solo or by a crew; the standing order for storms; hold to launch; the calendar slips to a real date under that day's Sun.
- **The ascent.** The door, frost, ignition, liftoff, the climb, separation, fairing, sunrise behind the satellite, engine off. Two rockets. The satellite on top is the one the player built.
- **The release.** She fills about a third of the frame on a long lens, one hard Sun from the side, the Earth's edge behind. The deck has seams, cable runs and bolts; one gold foil neighbour and one plain one remain, the others have left their rings.
- **By hand.** Let it go, open the wings, take control.

## How it is built
- `ascent.ts` holds the time and the beats; `shots.ts` gives the camera for any time; `World.tsx` carries both to flame, smoke, light and sound. Everything is a function of `ascent.t`.
- Smoke is a marched volume (`volume.ts`), the flame a marched tube (`Plume.tsx`). `places/pad/outdoor.ts` patches the ground and hull materials; `O_SPACE` is their look in space.
- `warmStage()` in `look/LookRig.tsx` builds the space shaders while the player is still on the ground, meant to keep the cut to space from freezing. The last run still had one 3 second frame near it.
- `RIDE` in `shots.ts` is the pose of the stage and satellite after engine off; `REST_EYE` in `World.tsx` holds the exposure down until the release.
- A flattened normal must be normalised again in `outdoor.ts`, or its short length is read as roughness: that was the asphalt speckle on the drum. Hull and bare metal skip their weave in space (`O_PLAIN`).
- After a reload or a lost graphics context the count waits for the picture, 15 s at most.
- A pose with a small `look` (under 0.1) turns the camera's head. It used to swing round the target, and at the window that lifted the eye into the blinds whenever the mouse moved.
- `node qa/play/launch.mjs at=26,29,33 time=1` measures; `screen=1` does it at the screen's own pace.

## Frame times
Owner's computer, 1440 x 900, High, big rocket, at the screen's pace. Budget: 95th percentile 16.7 ms. Other agents were working on the computer, so part of this may be theirs; how much is not known.

**One launch played straight through, once** (commit 0dc74d9). This is the nearest to what a player gets, and **High misses the budget in every stretch**:

| Seconds | Median | 95th | Worst frame |
|---|---|---|---|
| 1 to 11, door and road | 24.9 | 58.3 | 350 |
| 11 to 20 | 16.4 | 25.0 | 84 |
| 20 to 24 | 16.6 | 16.8 | 42 |
| 24 to 27, ignition | 8.4 | 16.8 | 33 |
| 27 to 34, liftoff | 8.4 | 16.8 | 117 |
| 34 to 49 | 8.4 | 33.4 | 492 |
| 49 to 56 | 25.1 | 41.8 | 192 |
| 56 to 64, cut to space | 8.4 | 25.0 | **3000** |
| 64 to 76 | 16.7 | 33.6 | 67 |
| 76 to 85.5 | 16.6 | 33.4 | 258 |
| 85.5 to 92, before the release | 16.6 | 25.4 | 50 |

Medium was not reached: the run was stopped to free the card.

**Jumping to one moment and holding it** gives kinder and noisier numbers (median / 95th):
- 24.5 s: 16.6 / 24.8, then in a second run 16.6 / 16.9 and 16.7 / 133.3. 26 s: 8.4 / 16.7, then 16.8 / 100.0. 29 s: 8.4 / 16.7 twice. 33 s: 8.3 / 8.5.
- Light rocket: 24.5, 26 and 29 s 16.7 at the 95th, 33 s 16.6.
- 88 s: 16.7 / 25.1 before the hull shader was made cheaper and the contact pass left out, 8.4 / 16.7 after.
- Medium, before that change: 88 s 16.6 / 25.0.

## Weak
- High, as above. Look first at the 3 second frame between 56 and 64 s, then at 1 to 11 s and 49 to 56 s. Causes not found.
- After a reload with the wings still folded, the picture took 12 s to come, and the button was there after 8.
- Smoke far from the fire is brown to mauve rather than cold grey-blue.
- At High the browser logs `glGetProgramiv: Program object expected` in some runs. No visible effect found, cause unknown.

## Checked
- Captures in `qa/play/shots/launch/` (not in git): `release-big`, `release-light`, `release-phone`, `release-film`, `k-start`. The light and phone sheets predate the cheaper hull shader; the big rocket was seen after it.
- The black frame at 20.0 s was the capture tool jumping in: `k-start` shows a picture at 20.0. Its first frame, 0.2 s, is black and the next, 1.7 s, is not.
- One whole game, Angola, Cadet, solo, English, mouse: reached the end, 0 faults. 51 launch, rocket, stage and model tests pass.

## Not verified
- Sound, by anyone. A real phone. Touch on a real screen.
- Uncertain Arabic: no line was singled out, and no native reader has checked the launch text.
