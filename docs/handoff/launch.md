Status: working
# Launch, wave 2

Missing for `done`: a person has to watch it with the sound on (nobody has heard it), and two weak spots in time below: the first seconds after a reload, and High at ignition.

## What is there
- **The control room.** Go or no-go, solo or by a crew; the standing order for storms; hold to launch; the calendar slips to a real date under that day's Sun.
- **The ascent.** The door, frost, ignition, liftoff, the climb, separation, fairing, sunrise behind the satellite, engine off. Two rockets. The satellite on top is the one the player built.
- **By hand.** Let it go, open the wings, take control.

## How it is built
- `ascent.ts` holds the time and the beats; `shots.ts` gives the camera for any time; `World.tsx` carries both to flame, smoke, light and sound. Everything is a function of `ascent.t`.
- Smoke is a marched volume (`volume.ts`), the flame a marched tube (`Plume.tsx`). `places/pad/outdoor.ts` patches the ground and hull materials; `O_SPACE` is their look in space.
- `warmStage()` in `look/LookRig.tsx` builds the space shaders while the player is still on the ground, so the cut to space does not freeze.
- After a reload or a lost graphics context the count waits for the picture, 15 s at most.
- A pose with a small `look` (under 0.1) turns the camera's head. It used to swing round the target, and at the window that lifted the eye into the blinds whenever the mouse moved.
- `node qa/play/launch.mjs at=26,29,33 time=1` measures; `screen=1` does it at the screen's own pace.

## Frame times at ignition
Owner's computer, 1440 x 900, other work running beside it. Slowest of 26, 29 and 33 s. Budget: 95th percentile 16.7 ms.

| | At the screen's pace: median / 95th | Unlimited: median / 95th |
|---|---|---|
| High, big rocket | 8.4 / 16.8 ms | 5.9 / 90.4 ms |
| High, light rocket | 8.4 / 16.7 ms | 4.8 / 108.3 ms |
| Medium, big rocket | 8.3 / 8.7 ms | 5.4 / 18.9 ms |
| Medium, 390 x 844 window | 8.3 / 8.5 ms | 2.8 / 4.9 ms |

High is at the limit, not under it. The unlimited spikes are not explained; at the screen's pace they did not show. The phone row is a small window on this computer: no real phone was measured.

## Weak
- After a reload with the wings still folded, the picture took 12 s to come, and the button was there after 8.
- Smoke far from the fire is brown to mauve rather than cold grey-blue.
- At High the browser logs `glGetProgramiv: Program object expected` in some runs. No visible effect found, cause unknown.

## Not verified
- Sound, by anyone. A real phone. Touch on a real screen.
- Uncertain Arabic: no line was singled out, and no native reader has checked the launch text.
