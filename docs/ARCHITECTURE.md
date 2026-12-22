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
Stage turns these into `web/src/game/core/contracts.ts`. Names may improve while Stage is running; after Stage is done they are fixed, and additions are optional fields.

```ts
type SceneId = 'title' | 'briefing' | 'hangar' | 'planning' | 'launch' | 'orbit' | 'debrief' | 'archive';

interface SceneModule {
  id: SceneId;
  World: ComponentType;               // 3D, mounted inside the one canvas
  Hud: ComponentType;                 // HTML over it
  preload(): Promise<void>;           // resolves when the first frame can draw with nothing popping in
  arrival: CameraPose;                // where the director's move ends
}

// The director owns travel between scenes. Default is one continuous move; 'cut' when motion is reduced.
director.go(to: SceneId, how?: 'move' | 'cut' | 'fade'): Promise<void>;

// Camera. Damped, frame-rate independent. Shake is an offset on top and obeys the comfort switch.
camera.to(pose: CameraPose, opts?: { seconds?: number; ease?: Ease }): Promise<void>;
camera.shake(trauma: number): void;

// The hero object, the same in every scene.
interface SatelliteProps {
  formFactor: FormFactor;
  parts: Partial<Record<PartSlot, string>>;   // catalogue ids; a missing slot is an empty mount
  deploy?: number;                            // 0 stowed, 1 wings and antennas out
  power?: 'off' | 'safe' | 'on';
  heat?: number;                              // 0..1, re-entry glow
  open?: boolean;                             // covers off
  ghost?: boolean;                            // the forecast's satellite
}

// What the sky is doing on a day of the flight. Computed from the engine result, nowhere else.
interface SkyState {
  date: ISODate; forecast: boolean;
  f107: number | null; kp: number | null;
  densityRatio: number;                       // air density now against launch day
  altitudeKm: number; ghostAltitudeKm: number | null;
  sunImage: { src: string; date: ISODate } | null;
}
skyAt(flight: Flight, day: number): SkyState;

// Time in orbit. One clock; everything reads it.
flightClock: { day: number; rate: number; playing: boolean; holdFor(reason: string): () => void };

// Everything that differs by mission is looked up here by scenarioId. Scenes never test for a mission by name.
interface MissionDressing {
  scenarioId: string;
  props: string[];                            // set dressing ids for the board, the desk and the wall
  targetImages: { src: string; date: ISODate; kind: 'optical' | 'rain'; credit: string }[];
  voice: string[];                            // extra radio lines
}

// Cadet or Engineer. Switching re-renders text and instruments and nothing else.
usePresentation(): 'cadet' | 'engineer';
// Text: a `cadet.<key>` entry replaces `<key>` in Cadet. Every key works in both; numbers come from the same params.

// Who may use a control. In solo every call answers "yes" and no crew interface is mounted.
type ControlId = string;                      // e.g. 'part.camera', 'orbit.altitude', 'strip.hold', 'launch.go'
stationOf(control: ControlId): RoleId;        // one table for the whole game, from docs/GAME.md
useStation(control: ControlId): { mine: boolean; role: RoleId; playerName?: string };
crew.handTo(role: RoleId, reason: Msg): Promise<void>;        // between acts; the scene stays mounted
crew.vote(eventId: string): Promise<{ policy: StormPolicy; votes: Votes }>;   // uses the existing majority()

// Sound. A cue is a name; the file, variations and bus live in the cue table.
audio.play(cue: CueId, opts?: { at?: Vector3; gain?: number }): void;
audio.music(state: 'hall' | 'plan' | 'launch' | 'orbit' | 'storm' | 'end' | 'none'): void;
```

**Crew play belongs to every lane.** Stage builds the kit once: station table, badge, handover, vote panel, the "whose call" prompt. Story writes and tunes it. Each lane declares the station for each of its own controls and makes its scene work in all four ways to play.

Set pieces with one owner that other lanes also place in their scenes: `<Satellite>`, `<Hall door={0..1}>`, `<PadExterior>`, `<Rocket>`, `<ControlRoom>`, `<Earth>`, `<SunDisc>`, `<Stars>`. Stage provides a working blockout of each at true size, so no lane waits for another.

Stage and Engine run at the same time, so Stage uses a fixture for `skyAt()` and the operations data, shaped as above. When both are merged, the Engine lane's `engineAdapter.ts` is the real one.

Every scene opens on its own at `#scene=<id>` with a fixture mission (`&mission=angola` or `&mission=jeddah-flood`, `&mode=cadet` or `engineer`, `&crew=1`), so a lane can work, test and take captures without the rest of the game.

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
4. **Show.** When it holds up, look at it in the game. Then it goes to the `look-reviewer`, and to the owner where the prompt asks for him.

- Drafts are quick: low samples, small size, no bake, only the part you are changing. Bake and render at full quality once the shape is settled.
- Print totals and faults, not scene dumps. Send long Blender logs to a file and read the end of it.
- Stage writes the contact sheet command (`assets/blender/sheet.py`, one shared light rig) and every lane uses it. The rig in `qa/rebuild/phase2a/` is a starting point.

## Offline
The shipped game makes no network request. Libraries that fetch by default need their local option: drei `Environment` presets and `Text` without a font, Draco decoder paths, detect-gpu, and star or cloud data in `@takram/*`. The play-through scripts count external requests and must find none.

## Old code
| Keep and use | Rebuild, then delete |
|---|---|
| `engine/`, `engineAdapter.ts`, `store.ts`, `i18n/` | `web/src/game/{spike,assets}/`, `scenes/HangarScene.tsx`, the three `*Gate.tsx` files |
| `game/three/{GameCanvas,dispose,webgl}` (Stage moves them to `core/`) | `game/assembly/{HangarWorld,HangarHud}.tsx`, `hangar.css`, `StudioLights.tsx` |
| `game/assembly/AssemblyValidator.ts`, `game/state/assemblyStore.ts` and their tests | All `.glb` files in `web/public/models/` and the old part scripts in `assets/blender/` |
| | `web/src/screens/`, most of `web/src/ui/` and old art: reachable at `#classic` until release, removed in Finish |

A browser without WebGL 2 gets a plain message and the `#classic` version for as long as that exists. After release it gets the message and the published results in text.

`web/scripts/byte-budget.mjs` still holds the old plan's limits. Stage resets them to the budgets in `docs/ART.md`.

## Local ports
`.claude/launch.json` has one dev server per lane so parallel worktrees do not collide: Stage and Finish 3000, Hangar 3011, Launch 3012, Orbit 3013, Story 3014.
