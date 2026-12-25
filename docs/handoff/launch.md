Status: done
# Launch, the look of the ascent (after wave 2)

**Nobody has heard it.** Sound was only moved to the new times.

## What is new
- `places/pad/clouds.ts` marches the dawn's clouds once into a panorama, a tile a frame; dome, sea and reflections look it up (`panoAt` in `sky.ts`).
- The climb: long lens (38), under the deck from an aircraft (`UNDER_DECK` 40.6), out of the deck (45), speed of sound (47.6), down on the coast (50.6), the whole trail (54.6), space (60.4). Release is at 95. Real heights of the clouds: `RAGS`, `DECK` in `ascent.ts`.
- `volume.ts` kind `high` marches trail, rags and deck. Its coarse grid moves every frame (`uShift`) and relies on the temporal gathering. A ray that grazes the dust must take long steps, or it ends before the cloud: that was the gap under the smoke.
- `LowEarth` in `Air.tsx` lays dawn, cloud and a drawn coast on the dark Earth from the cut to the sunrise. It is art, not a map.
- From the second flight on drift, wings and calendar take a third less; one press goes past each (`hurry`, `hurryCalendar`).
- The hall is hidden from 54.6 on: it cost half the picture there.

## Frame times
1440 x 900, High, big rocket, screen's pace, moments jumped to (`time=1 screen=1`): median 8.3 to 8.4 ms and 95th at most 16.7 ms at 5, 10, 26, 36, 45.5, 49, 52, 57 and 63 s. Light rocket, Medium and Low were looked at, not measured.

## Weak
- `glGetProgramiv: Program object expected` still appears in some runs; cause unknown.
- The long lens at 38 to 40.6 s is the plainest picture of the climb.

The section below is from wave 2; its times of beats and frames are old.

# Launch, wave 2

Everything is built. **Nobody has heard it**: a person has to watch it once with the sound on. On a quiet computer the whole launch keeps its frame budget on High; the freeze at the cut to space is gone (below).

## What is there
- **The control room.** Go or no-go, solo or by a crew; the standing order for storms; hold to launch; the calendar slips to a real date under that day's Sun.
- **The ascent.** The door, frost, ignition, liftoff, the climb, separation, fairing, sunrise behind the satellite, engine off. Two rockets. The satellite on top is the one the player built.
- **The release.** She fills about a third of the frame on a long lens, one hard Sun from the side, the Earth's edge behind. The deck has seams, cable runs and bolts; one gold foil neighbour and one plain one remain, the others have left their rings.
- **By hand.** Let it go, open the wings, take control.

## How it is built
- `ascent.ts` holds the time and the beats; `shots.ts` gives the camera for any time; `World.tsx` carries both to flame, smoke, light and sound. Everything is a function of `ascent.t`.
- Smoke is a marched volume (`volume.ts`), the flame a marched tube (`Plume.tsx`). `places/pad/outdoor.ts` patches the ground and hull materials; `O_SPACE` is their look in space.
- `warmStage()` in `look/LookRig.tsx` keeps making the hidden space stage ready until the cut: shaders built for the light up there, pictures sent to the graphics chip, a few milliseconds a frame while the player holds the key. It takes whatever arrives late. Before, it ran once, when the rocket and the satellite had not loaded yet, so they were built at the cut (78 shaders, 2 s).
- `RIDE` in `shots.ts` is the pose of the stage and satellite after engine off; `REST_EYE` in `World.tsx` holds the exposure down until the release.
- A flattened normal must be normalised again in `outdoor.ts`, or its short length is read as roughness: that was the asphalt speckle on the drum. Hull and bare metal skip their weave in space (`O_PLAIN`).
- After a reload or a lost graphics context the count waits for the picture, 15 s at most.
- A pose with a small `look` (under 0.1) turns the camera's head. It used to swing round the target, and at the window that lifted the eye into the blinds whenever the mouse moved.
- `node qa/play/launch.mjs at=26,29,33 time=1` measures; `screen=1` does it at the screen's own pace.

## Frame times
Owner's computer, 1440 x 900, High, big rocket, at the screen's pace, nothing else running. Budget: 95th percentile 16.7 ms. The launch started as a player starts it (stations, order, held key, calendar) and played straight through: `sh qa/play/turn.sh measure node qa/play/stalls.mjs port=3031 rocket=big real=1 to=62`. It also names the functions behind every long frame.

| Seconds | Median | 95th | Worst frame |
|---|---|---|---|
| 0 to 5, door | 16.6 | 16.9 | 75 |
| 5 to 10, road | 16.6 | 24.9 | 37 |
| 10 to 55, ignition, liftoff, climb | 8.3 to 8.5 | 8.4 to 17.5 | 42 |
| 55 to 60, cut to space | 8.3 | 16.7 | 242 |
| 60 to 92 (jumped in by script) | 8.3 to 8.4 | 8.4 to 16.7 | 75 |

The Launch agent's own numbers, taken while other work ran on the computer, were two to three times higher, with a 3 s frame at the cut. Light rocket, Jeddah: the same, 242 ms at the cut. Medium was measured only in the control room (8.3 / 16.7).

## Weak
- The cut to space still stands for about 0.3 s: the first reflections of the Earth. It passes for a cut. The road shot (5 to 10 s) misses the budget by one step of the screen now and then.
- After a reload with the wings still folded, the picture took 12 s to come, and the button was there after 8.
- Smoke far from the fire is brown to mauve rather than cold grey-blue.
- At High the browser logs `glGetProgramiv: Program object expected` in some runs. No visible effect found, cause unknown.

## Checked
- Captures in `qa/play/shots/launch/` (not in git): `release-big`, `release-light`, `release-phone`, `release-film`, `k-start`. The light and phone sheets predate the cheaper hull shader; the big rocket was seen after it.
- The black frame at 20.0 s was the capture tool jumping in: `k-start` shows a picture at 20.0. Its first frame, 0.2 s, is black and the next, 1.7 s, is not.
- The graphics context taken away in the middle of the climb: the game offers to bring the picture back, does, and flies on.
- All eight ways to play, title to debrief, by script, 0 faults (`HANDOFF.md`). 51 launch, rocket, stage and model tests pass.

## Not verified
- Sound, by anyone. A real phone. Touch on a real screen.
- Uncertain Arabic: no line was singled out, and no native reader has checked the launch text.
