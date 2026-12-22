# 3. Hangar

Make building the satellite the most satisfying part of the game.

Make visuals look better.

## Why
The player has to feel that this machine is theirs, because everything after this is about losing or saving it. The current models and hangar scene are being replaced completely.

## Read
`AGENTS.md`, `docs/GAME.md` (Build), `docs/ART.md`, `docs/ARCHITECTURE.md`, `docs/handoff/stage.md`, `content/assembly/RULES.md`. Play Stage's corner first; that is the standard. You own the Hangar row. Work on `v2-hangar`, cut from `v2` after Stage is merged.

## Make
**The satellite.** All 21 catalogue parts and the 1U, 3U and 6U frames, new, in one family. A player should tell the budget camera from the sharp one across the bench, and an engineer should nod. Inside as well as out: harness, boards, wheels, tank. Keep `<Satellite>`'s interface; every other scene uses it. It needs a light version for when it is small on screen.

The radar camera is offered in Jeddah only. It is large and power-hungry, and wrestling it into a 6U frame should be the hardest and best build in the game.

**The hall.** The rest of the room around Stage's bench, to the same quality, with the door that opens on the pad. Build it in Blender from `docs/ART.md`, the hall picture in `assets/incoming/gemini/` if it is there, and the corner Stage finished.

**The work.** Take, carry, turn, seat, latch, remove, undo. Weight, resistance and settling in the motion and the sound. A mount that is wrong says so before the player lets go, and says why. Each part fitted shows its consequence on the satellite and in the numbers: what it fixed, what it broke. Changing the frame is a moment, not a dropdown. Then the power-on test.

The rules and logic in `AssemblyValidator.ts` and `assemblyStore.ts` are sound and tested. Use them and replace what sits on top.

**Four ways to play.** See `docs/GAME.md`. Cadet hears what a part fixed in one sentence and sees the next useful thing glow; Engineer has mass, power, energy, volume and margins at hand, live. In a crew, Science fits the camera, Orbit fits the radio, Power fits the rest and runs the power-on test, and the Lead signs off. Group the work so the device changes hands few times, and let everyone else look and point.

Before the first flight of a mission, predictions come from the 2019 forecast (`simulatePlan`), as `docs/GAME.md` describes.

## How to work
The parts, the hall and the interaction can be built side by side. Finish one part family completely and look at it in the game before making the rest. Blender is scripts only (`docs/ARCHITECTURE.md`, "Working in Blender"); one script per part family. Useful skills: `gamedev:create-game-assets`, `gamedev:threejs-gltf-loading`, `gamedev:game-feel`, `gamedev:input-systems`, `gamedev:game-ui-ux`.

Judge it as `docs/ART.md` describes, with the `look-reviewer` agent.

## Done when
- Both missions build well: an Angola imager, and a Jeddah radar satellite that passes every check.
- A first-time player builds a valid satellite with no instructions beyond what the bench shows them.
- Solo and a crew of four, Cadet and Engineer, all build the same satellite and get the same result.
- The same result is reachable by drag, by tapping and by keyboard, in both languages, on a desktop and a phone.
- What is on the bench always matches the design the engine receives. Test that.
- Fitting a part is fun the twentieth time.
- Budgets hold, and `docs/handoff/hangar.md` is written.

Check and finish as `docs/CHECKS.md` says, without stopping to ask.
