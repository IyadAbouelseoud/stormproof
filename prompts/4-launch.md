# 4. Launch

Make it leave the ground.

Make visuals look better.

## Why
This is the peak of the first half. The player commits, loses control of the plan, and a few minutes later lets go of the thing they built, in the first sunlight of the game. Today this is a form with a button.

## Read
`AGENTS.md`, `docs/GAME.md` (Launch), `docs/ART.md`, `docs/ARCHITECTURE.md`, `docs/handoff/stage.md`. You own the Launch row. Work on `v2-launch`, cut from `v2` after Stage is merged.

## Make
**The pad and the rockets.** The whole site at dawn as `docs/ART.md` describes, built in Blender: pad, tower, tank, masts, trench, road, dunes, sea, and the hall from outside. Two original rockets with real structure: engines with plumbing, interstage, fairing halves that open, frost and venting. No company or agency marks.

**The sequence**, as one directed piece:
1. Go or no-go. Each station answers with something true about this design, from the engine's checks. A failed check stops the launch with its reason and the way back.
2. Commit. The player holds to launch, and it cannot be taken back.
3. The slip, when the engine draws one. The calendar runs, the seasons on site shift, the picture of the Sun changes to the new date. In Jeddah the flood date stays on screen while the gap to it shrinks, and a slip past it is said plainly.
4. Rollout and dawn, short.
5. Ignition, hold-down, release. Light, then the sound arriving across the distance, then movement. Water, steam and dust thrown by the flame. The camera and the ground feel it.
6. Climb. The plume opens out as the air thins and the sky goes from blue to black. Staging.
7. The fairing opens: first raw Sun.
8. The player releases the satellite. It drifts. The player opens the wings. Signal.

Sixty to seventy-five seconds from ignition to release on a first flight, skippable at any point, a short cut on later flights. Reduced motion gets a calm version that keeps every decision.

The flame and smoke deserve real work. Try a volumetric or layered shader plume driven by one "outside pressure" value from pad to vacuum, and smoke that catches the light of the flame. Keep it inside the frame budget; the plume must still look right on Medium.

**Four ways to play.** See `docs/GAME.md`. Go or no-go is made for a crew: each player answers for their station, the Lead gives the final go, Orbit releases the satellite and Power opens the wings. Solo hears the other stations answer and does the last steps alone. Cadet gets each answer in plain words, Engineer with its value and limit.

The ascent is an illustration. Show the design's own numbers and no invented speed, height or force.

## How to work
Block the full sequence with rough shapes and sound first and get the rhythm right, then finish the liftoff shot completely, then the rest. Useful skills: `gamedev:camera-systems`, `gamedev:shader-programming`, `gamedev:game-visuals`, `gamedev:game-feel`, `gamedev:audio-design`, `gamedev:performance-optimization`. Blender is scripts only (`docs/ARCHITECTURE.md`, "Working in Blender").

Judge it in motion as `docs/ART.md` describes, with the `look-reviewer` agent.

## Done when
- With the sound on, a person who has seen it once wants to watch the liftoff again.
- The satellite that drifts away is the one the player built.
- The slip, a failed check, skip, pause, a lost WebGL context and a page reload in the middle all end in a sensible place.
- Both missions, both rockets, all four ways to play, both languages, desktop and phone, reduced motion.
- Budgets hold during ignition, the heaviest moment, and `docs/handoff/launch.md` is written.

Check and finish as `docs/CHECKS.md` says, without stopping to ask.
