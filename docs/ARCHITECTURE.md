# Architecture

How the game is put together, who owns which files, and the agreements that let several agents work at once.

## Shape
- `engine/` decides every outcome. Pure TypeScript, deterministic, no browser code.
- `web/src/engineAdapter.ts` is the only door between the engine and the game.
- `web/src/game/` is the game: one WebGL canvas for the whole session, one scene at a time, HTML panels over it.
- `assets/blender/` holds Python scripts that build every model. The scripts are the source; the `.glb` files are output. Never edit a `.glb` by hand.
- `pipeline/` turns NASA data and pictures into bundled files.
- React 19, three.js on **WebGL 2**, React Three Fiber 9, Zustand, plain CSS. WebGPU is not used: the post-processing and shader hooks we rely on do not carry over.

## Folders and owners
A lane edits its own folders and reads everything else. When a lane needs a change in someone else's folder it works around it and writes the request in its handoff note.

| Lane | Owns |
|---|---|
| **1 Stage** | `web/src/game/{core,look,hud}/`, `web/src/game/audio/` (the mixer), app start-up and routing, `vite.config`, `assets/blender/{common.py,materials.py,build.mjs}`, first versions of every shared set piece below |
| **2 Engine and sky** | `engine/`, `pipeline/`, `web/src/engineAdapter.ts`, `web/public/data/`, `web/public/img/{sun,earth,sky,target}/` |
| **3 Hangar** | `web/src/game/scenes/hangar/`, `web/src/game/{satellite,assembly}/`, the assembly store, `<Hall>`, `assets/blender/{satellite,hall}/`, `content/assembly/` |
| **4 Launch** | `web/src/game/scenes/launch/`, `<PadExterior>`, `<Rocket>`, `assets/blender/launch/` |
| **5 Orbit** | `web/src/game/scenes/{planning,orbit}/`, `web/src/game/sky/` (`<Earth>`, `<SunDisc>`, `<Stars>`) |
| **6 Story** | `web/src/game/scenes/{title,briefing,debrief,archive}/`, `<ControlRoom>`, `assets/blender/control-room/`, crew set-up and flow, settings, tutorial, music and voice files, `docs/COPY.md` |
| **7 Finish** | Everything, after the lanes are merged |

Shared by all, append only: `content/sources.csv`, `web/public/models/manifests/`, `package.json`. When a merge conflicts there, keep both sides.

One file per lane, so nobody collides:
- Text: `web/src/i18n/game/<lane>.en.json` and `<lane>.ar.json`, merged by the i18n loader.
- Sound cues: `web/src/game/audio/cues/<lane>.ts`.
- Notes: `docs/handoff/<lane>.md`.
- Tests: `web/test/<lane>-*.test.ts` and `qa/play/<lane>.mjs`.

## Agreements between lanes
The types are in `web/src/game/core/contracts.ts`, with comments, and that file wins over this text. Names other lanes import are fixed; additions are optional fields. What stands behind them, all built:

| Part | File in `web/src/game/` | How to use it |
|---|---|---|
| Start | `main.tsx`, `GameApp.tsx`, `core/route.ts` | Boot: save, title, and only when the lamp is on (or the player goes on sooner) the engine's tables and the far end of the hall. Every scene but the title waits for the numbers (`setGate` in the director). A deep link loads the numbers first. |
| Canvas | `core/Stage.tsx`, `core/GameCanvas.tsx` | One canvas for the session. A lost graphics context pauses and offers Restore. |
| Rooms | `core/SiteStage.tsx`, `places/` | Hall, control room and pad stand in one world in metres (`SITE`). A scene names the rooms it sees in `places`; its own `World` never mounts them. |
| Scenes | `core/director.ts`, `scenes/<id>/index.tsx` | Each exports a `SceneModule`. `director.go(id)` moves the camera inside the site and fades to space; reduced motion cuts. It waits until the new picture has been drawn (`core/drawn.ts`). `director.stage({ mood, space })` changes light or space inside a scene. |
| Camera | `core/camera.tsx` | `to`, `hold`, `shake`, look around within limits. `keep` is the half-width that must stay visible on a phone. |
| Light | `look/` | Six moods, one file per owner in `look/moods/`. A scene may take `look.lamp`, `look.exposure`, `look.sunFrom` and `look.sunGain`, and gives them back when it leaves. |
| Lamps | `core/RoomLamps.tsx` | Write `<RoomLamp>`, never `<pointLight>`: a different number of lights makes three.js build every material again, for seconds. |
| Clock | `core/clock.ts` | `flightClock`, in days. `holdFor(reason)` stacks; menus and handovers hold it. `runTo(day)` lands exactly on the day. |
| Mission | `core/mission.ts` | Wraps `store.ts`. `usePromise()` is all that may be shown before the first flight: the 2019 forecast. `commitLaunch()` draws the luck once and keeps it in the design. `nextMoment`, `decideStorm`, `decideStrip`, `endFlight`. The save holds the design and the decisions, never a result. |
| Sky | `core/sky.ts`, `skyData.ts` | `skyAt(flight, day)` for numbers, `skyData` for NASA pictures. Every picture is shown with its own date. |
| Mission dressing | `core/dressing.ts` | `dressingOf(id)`, `pictureFor(id, date)`, `floodPicture`, `rainOn`. Scenes never test for a mission by name. |
| Orbit view | `sky/orbitView.ts`, `sky/SpaceStage.tsx` | Launch and orbit share one Earth, Sun and stars. The view turns once in 150 s because a real day would be a blur; numbers never come from it. |
| Crew | `core/crew.ts`, `hud/crew.tsx` | One station table. Give every control its `control` id; `<Button control>` shows whose it is. `crew.handTo`, `crew.vote`. In solo none of it is mounted. |
| Text | `core/text.ts` | `useText()`: `t`, `num`, `date`, `usd`. `cadet.<key>` replaces `<key>`. `{days:day}` writes the counted word correctly in both languages. |
| Interface | `hud/` | Panel, Button, Choice, Slider, Gauge, Readout, Warning, Prompt, subtitles, `Dock`. All of it in every state at `#kit`. A Cadet term opens to its Engineer name and value. |
| Sound | `audio/` | `audio.play(cue)`, `audio.loop`, `audio.music(state)`, `say(line, from)`. Cues are in `audio/cues/*.ts`; `audio/places.ts` runs the sound of each room. |
| Settings | `core/settings.ts` | Quality, language, depth, motion, shake, flashes, text size, volumes, "take your time". |

**Any scene alone:** `#scene=<id>&mission=angola|jeddah-flood&mode=cadet|engineer&crew=1&lang=ar&quality=lite|low|medium|high|ultra&motion=reduced&day=400&flown=1&challenge=<id>`. It uses a fixture mission with fixed luck and never touches the save.

**Text:** every lane writes in `web/src/i18n/game/source/<lane>.txt` (stage, story, plan, launch, orbit, hangar, debrief), one line per key: `key | English | Arabic`. Run `node qa/play/text.mjs` to make the JSON; do not edit the JSON by hand.

**One file per lane:** materials in `assets/materials/<lane>.json`, texture makers in `assets/textures/<lane>.py`, sound makers in `assets/audio/<lane>.py` (each with its own `manifest-<lane>.json`). The shared build scripts gather them.

**Crew play belongs to every lane.** Each lane declares the station of its own controls and makes its scene work in all four ways to play.

## Looking and checking
| Command | What it does |
|---|---|
| `sh qa/play/serve.sh` | Builds a copy to test on, so that edits by others do not disturb a run. `serve.sh <lane> <port>` gives a lane its own |
| `sh qa/play/turn.sh gpu\|blender\|measure <command>` | Takes turns on one small machine: two browsers or one Blender at a time; `measure` waits until nobody else uses the graphics chip |
| `node qa/play/stage.mjs mission=jeddah-flood mode=engineer crew=1 lang=ar size=390x844 input=touch` | Plays title to debrief with ordinary controls: 0 console errors, 0 outside requests, layout faults, one contact sheet. Also `input=keyboard`, `motion=reduced`, `reload=1`, `film=1`, `strip=send`, `storm=safe` |
| `node qa/play/run.mjs "scene=orbit&day=400" shot:a key:Space shot:b --size=390x844` | A few steps in one scene, one picture |
| `node qa/play/pace.mjs [scenes] [quality]` | Frame time, and what blocks the page for longer than 50 ms |
| `node qa/play/first.mjs phone=1 mbps=10 cpu=4` | The first visit on a slow line: when the button and the lamp are there, the largest files, a filmstrip. `start.mjs` says what the page was doing meanwhile |
| `node qa/play/weak.mjs quality=lite` | Every scene at a cheap phone's size: graphics time split into fixed and per dot, script time, draws, triangles, one picture |
| `node qa/play/walk.mjs cpu=5` | A walk from title to planning on a slow phone: frames a second and seconds lost in stalls. `slow.mjs` watches the game adjust itself; `script.mjs`, `browser.mjs`, `tris.mjs` find the cost |
| `node qa/play/levels.mjs scene=orbit levels=lite,low,medium` | One scene at several quality levels, side by side |
| `node qa/play/keys.mjs` | Text keys that are used and missing |
| `node web/scripts/byte-budget.mjs [dist] --list` | Megabytes per scene against `docs/ART.md` |

`web/test/stage-*.test.ts` holds the logic: clock, director, crew, text, saves, and that nothing of the real Sun can be read before the first flight. `window.__stage` (canvas, camera, look, orbit view) exists in development and in the `serve.sh` copy only.

Set pieces that several scenes place: `<Satellite>`, `<Hall>`, `<PadExterior>`, `<Rocket>`, `<ControlRoom>`, `<Earth>`, `<SunDisc>`, `<Stars>`. The pad, the rocket and the control room are plain blockouts at true size with shared materials, ready for wave 2 to replace behind the same names.

## Models
- Metres, glTF axes, true size. Origins at hinges and mounting faces. Stable snake_case names.
- Models carry geometry, UVs, baked occlusion or light maps and **material names**, not their own copies of common textures. The game assigns the shared material by name from `game/look/materials.ts`; `assets/blender/materials.py` holds the matching Blender version for bakes and review renders.
- Rooms are lit in Blender (Cycles), baked to light maps on the second UV set, and topped up with a few live lights for shadows and anything that moves. This is where most of the realism in the rooms comes from.
- Review renders go to the lane's `qa/play/shots/` (ignored by git).
- Compress with `@gltf-transform/cli`, meshopt geometry and WebP textures. Its `optimize` command flattens, joins, prunes and merges materials by default, which destroys named nodes, hinges, empty mounts and material names: pass `--flatten false --join false --instance false --prune false --palette false`.
- Blender is `D:\blender.exe`. Pass it as `BLENDER_BIN`; never write the path into code. All lanes export through `node assets/blender/build.mjs`.

### Working in Blender
Every model, room, bake and review render is a Python script in `assets/blender/`, run with `--background`. The Blender MCP is not used: each call costs usage, and what it changes is not in a script.

1. **Write** the whole part or room in one script, with its sizes and counts as named values at the top.
2. **Check** with one run. The script prints a short report: names, true size, triangles, and anything missing or out of place. One command renders a contact sheet, a single picture with about six views (front, side, three-quarter, close-up, the game camera, inside or underneath). Look at that one picture.
3. **Edit** the script. Collect every fault you see on the sheet and fix them together, then run again.
4. **Show.** When it holds up, look at it in the game. Then it goes to the `look-reviewer`. The owner sees it when the wave is finished.

- Drafts are quick: low samples, small size, no bake, only the part you are changing. Bake and render at full quality once the shape is settled.
- Print totals and faults, not scene dumps. Send long Blender logs to a file and read the end of it.
- Stage writes the contact sheet command (`assets/blender/sheet.py`, one shared light rig) and every lane uses it.

## Offline
The shipped game makes no network request. Libraries that fetch by default need their local option: drei `Environment` presets and `Text` without a font, Draco decoder paths, detect-gpu, and star or cloud data in `@takram/*`. The play-through scripts count external requests and must find none.

## From the first version
The seven old screens (`#classic`), their styles, pictures and models were removed in wave 3; they are in git before that (`07b7de9`). What the game still uses from then: `engine/`, `engineAdapter.ts`, `store.ts`, `content.ts`, `i18n/`, `game/state/`, `game/assembly/` (which part fits where) and `content/assembly/` (its data). `node qa/reach.mjs` lists source files the game no longer reaches.

Old addresses still open: `#hangar`, `#spike3d` and `#assets3d` the hangar, `#classic`, `#gallery` and `#tokens` the title. A browser without WebGL 2 gets a plain page that says what to do.

## Local ports
`.claude/launch.json` has one dev server per lane so parallel worktrees do not collide: see the file for the numbers.
