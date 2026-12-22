# 1. Stage

Build the frame the whole game hangs on, and prove the look by finishing one corner of it.

Make visuals look better.

## Why this comes first
Four sessions will build scenes at the same time after you. They will copy your light, your materials, your camera and your interface, and they will code against your interfaces. The current 3D is a yellow box floating in a grey void: no room, no shadows, panels everywhere. Its tests all passed. Your corner is what tells everyone what "good" means now.

## Read
`AGENTS.md`, `docs/GAME.md`, `docs/ART.md`, `docs/ARCHITECTURE.md`. Look at `docs/look/benchmark.webp` and at the pictures in `assets/incoming/gemini/`; environment pictures are references to model from, never backdrops.

You own the Stage row in `docs/ARCHITECTURE.md`. Work on `v2-stage`, cut from `v2`.

## Make
**The corner.** The bench in the integration hall at night, with a new 3U satellite on its fixture. The lamp comes on, the camera settles, the player turns the satellite, lifts one part, seats it, and hears it latch. Then a power-on: wings out, lights up. Model the bench, the fixture, the nearby floor, walls, window and door, the tools and the satellite from zero in Blender. Finish this to final quality before anything else gets wide.

**The renderer.** Shared materials by name, baked light plus live shadow, reflections from the room itself, ambient occlusion, tone mapping, restrained bloom, anti-aliasing, exposure that adapts. Quality levels that hold the budgets in `docs/ART.md`. Fix and move the existing canvas, disposal and context-loss code rather than writing it again.

**The frame.** The scene director, camera, flight clock, sky state, audio mixer, saved mission, settings, text loader and interface kit described in `docs/ARCHITECTURE.md`, with the types in `web/src/game/core/contracts.ts`. The game opens into the title scene; the old seven screens stay at `#classic`.

**The blockouts.** Every shared set piece and every scene at true size, plain but lit, opening at `#scene=<id>` with a fixture mission. You can walk the whole game from title to debrief in grey boxes, for Angola and for Jeddah. Later lanes replace the boxes; they should not need to touch your folders.

**Four ways to play.** Cadet or Engineer, solo or crew, as `docs/GAME.md` sets out. Build the shared pieces here, because every lane needs them: the switch between depths, the station table, badges, handover, vote panel and the "whose call" prompt. In solo none of the crew pieces exist on screen.

The interface kit is a few parts done well: a panel, a gauge, a choice, a warning, a subtitle, a prompt. Each has a Cadet and an Engineer depth. They work in Arabic, with a keyboard and at 390 px wide.

## How to work
Useful skills: `gamedev:game-loop`, `gamedev:game-visuals`, `gamedev:threejs-scene-setup`, `gamedev:threejs-materials-lighting`, `gamedev:game-feel`, `gamedev:camera-systems`, `gamedev:audio-design`. Blender is scripts only (`docs/ARCHITECTURE.md`, "Working in Blender"). Write the shared contact sheet command first, since you and every later lane check models with it.

The corner and the frame can be built side by side. Judge the corner the way `docs/ART.md` describes, with the `look-reviewer` agent.

## Done when
- The corner, seen beside the benchmark, belongs in the same conversation, both still and moving.
- A new session could start any wave-2 lane from `docs/ARCHITECTURE.md` and `contracts.ts` from that alone. Update that document to match what you built.
- The grey walk-through works in all four ways to play, in English and Arabic, on a desktop and at 390 × 844, with mouse, touch and keyboard, with no network requests.
- Frame times on this machine are measured and written down.
- Old engine and assembly logic tests still pass.

You are the judge of the look, so be a hard one: wave 2 copies whatever you accept. Put the corner beside the benchmark and beside real photographs of clean rooms and CubeSats, and give `look-reviewer` a capture from each of three moments: the lamp coming on, the part latching, the wings opening. Leave `docs/handoff/stage.md`.

Check and finish as `docs/CHECKS.md` says, without stopping to ask.
