# Dependencies

The rule for adding one is in `AGENTS.md`, "Tools". Add a row here with the version, licence and reason.

Added in rebuild Phase 1 (18 Dec 2026). All versions are pinned exactly in `package.json` (no `^`, no `@latest`). Licences were read from each installed package's `package.json` and checked with `pnpm licenses list --prod`.

| Package | Version | Where | Licence | Why |
|---|---|---|---|---|
| `three` | 0.187.0 | web, runtime | MIT | WebGL renderer; `RoomEnvironment` + `PMREMGenerator` for the code-generated studio light (no HDRI fetch) |
| `@react-three/fiber` | 9.8.2 | web, runtime | MIT | React renderer for three. v9 is the line that pairs with React 19 (9.8.2 peers: `react >=19 <19.4`, `react-dom >=19 <19.4`, `three >=0.156`; installed react 19.3.1) |
| `@react-three/drei` | 10.7.9 | web, runtime | MIT | Only `useGLTF` (Draco and meshopt off) and `OrbitControls` are imported. Peer `@react-three/fiber ^9.0.0`, `react ^19`, `three >=0.159` |
| `postprocessing` | 6.39.6 | web, runtime | Zlib | One film pass for grade, bloom, grain and edge smoothing (`web/src/game/look/`). No network use |
| `n8ao` | 2.1.2 | web, runtime | CC0-1.0 | Contact shadows in corners (ambient occlusion). No network use |
| `@types/three` | 0.187.0 | web, dev | MIT | Types matching `three` 0.187 |
| `@gltf-transform/cli` | 4.5.1 | root, dev | MIT | `gltf-transform inspect` / meshopt compression of Blender GLBs (owner decision D3). Never shipped |

Peer check: `pnpm install` reports no unmet peers with React 19.3.1, react-dom 19.3.1, Vite 6.4.6 and TypeScript 5.9.3.

Known residue: drei's `useGLTF` module carries its default Draco decoder URL (`gstatic.com`) as a string in the 3D chunk. It is never fetched (`useDraco=false`; the E2E counts 0 external requests). Removing it means swapping drei's `useGLTF` for three's `GLTFLoader` via R3F `useLoader`.

Transitive production licences (whole web prod tree, `pnpm licenses list --prod`): MIT 54, Apache-2.0 5 (`@dimforge/rapier3d-compat`, `@mediapipe/tasks-vision`, `draco3d`, `hls.js`, `promise-worker-transferable`), BSD-3-Clause 1 (`ieee754`), ISC 3. drei declares these as dependencies; only what the game imports is bundled (Vite tree-shakes the rest), and the lazy 3D chunk size is measured in the PR.

## Not a repo dependency

| Tool | Version | Licence | Use |
|---|---|---|---|
| Blender | 5.3.0 on the owner's machine (`BLENDER_BIN`) | GPL-2.0-or-later (the tool; exported GLBs are our own output) | Runs `assets/blender/*.py` headless through `node assets/blender/build.mjs` |
| `numpy`, `scipy`, `pillow`, `openexr` | newest, through `uv run --with` | BSD-3-Clause, BSD-3-Clause, MIT-CMU, BSD-3-Clause | Build-time only: textures (`assets/textures/build.py`), sound (`assets/audio/build.py`), sky pictures (`pipeline/fetch_sky.py`). Never shipped or added to a project file |
| `bpy` | 5.0.1 via `uv run --no-project --python 3.11 --with bpy==5.0.1` | GPL-2.0-or-later | Fallback when `BLENDER_BIN` is unset. Never added to `pyproject.toml` |

## Offline traps: banned imports

- drei `<Environment preset>` (downloads HDRIs from a CDN)
- drei `<Text>` / troika without a local `font` file (downloads a default font)
- `DRACOLoader` / `useGLTF(url, true)` default decoder path (`gstatic.com`); `useGLTF(url, false, true)` only, i.e. no Draco, meshopt allowed
- drei `useDetectGPU` / `PerformanceMonitor` with detect-gpu benchmarks (fetches benchmark data)
- any `https://` URL in a model, texture or decoder path

## Why this stack

Brief §3.1/§3.4: the app is already React 19 + Vite + Zustand; R3F renders three inside the same React tree, so the existing engine adapter, i18n and stores are reused with no bridge. GLB (glTF 2.0) is Blender's native export and three's GLTFLoader reads it. Godot (needs a second app and a JS bridge), Unity (licence conditions) and Babylon (a second 3D abstraction) were rejected in the brief.
