# Dependencies

The rule for adding one is in `AGENTS.md`, "Tools". Add a row here with the version, licence and reason.

Added in rebuild Phase 1 (18 Dec 2026). All versions are pinned exactly in `package.json` (no `^`, no `@latest`). Licences were read from each installed package's `package.json` and checked with `pnpm licenses list --prod`.

| Package | Version | Where | Licence | Why |
|---|---|---|---|---|
| `three` | 0.187.0 | web, runtime | MIT | WebGL renderer; `RoomEnvironment` + `PMREMGenerator` for the code-generated studio light (no HDRI fetch) |
| `@react-three/fiber` | 9.8.2 | web, runtime | MIT | React renderer for three. v9 is the line that pairs with React 19 (9.8.2 peers: `react >=19 <19.4`, `react-dom >=19 <19.4`, `three >=0.156`; installed react 19.3.1) |
| `postprocessing` | 6.39.6 | web, runtime | Zlib | One film pass for grade, bloom, grain and edge smoothing (`web/src/game/look/`). No network use |
| `n8ao` | 2.1.2 | web, runtime | CC0-1.0 | Contact shadows in corners (ambient occlusion). No network use |
| `@types/three` | 0.187.0 | web, dev | MIT | Types matching `three` 0.187 |
| `@gltf-transform/cli` | 4.5.1 | root, dev | MIT | `gltf-transform inspect` / meshopt compression of Blender GLBs (owner decision D3). Never shipped |

Peer check: `pnpm install` reports no unmet peers with React 19.3.1, react-dom 19.3.1, Vite 6.4.6 and TypeScript 5.9.3.

`@react-three/drei` was removed in wave 3: only the old 3D bay used it, and it brought video, vision and Draco packages with it.

## Not a repo dependency

| Tool | Version | Licence | Use |
|---|---|---|---|
| Blender | 5.3.0 on the owner's machine (`BLENDER_BIN`) | GPL-2.0-or-later (the tool; exported GLBs are our own output) | Runs `assets/blender/*.py` headless through `node assets/blender/build.mjs` |
| `numpy`, `scipy`, `pillow`, `openexr` | newest, through `uv run --with` | BSD-3-Clause, BSD-3-Clause, MIT-CMU, BSD-3-Clause | Build-time only: textures (`assets/textures/build.py`), sound (`assets/audio/build.py`), sky pictures (`pipeline/fetch_sky.py`). Never shipped or added to a project file |
| Kokoro-82M (through `kokoro-onnx` 0.6.1 and `onnxruntime` 1.32.0) | revision 1939ad2 | Apache-2.0 model; MIT packages | Build-time only, on this computer: the English radio calls (`assets/audio/voices.py`). `assets/audio/voices_fetch.py` gets it once and checks its checksums. Never shipped, git-ignored |
| SILMA TTS v1, with the Vocos vocoder and `torch` 2.16.0 | revisions 226dd7a, 0feb3fd | Apache-2.0; MIT; BSD-3-Clause | The same for the Arabic calls, speaking in invented voices; no recording of a person is used |
| `pocketsphinx` | 5.1.1 | BSD-2-Clause | Listens to the finished English calls to check the words. Build-time only |
| `ffmpeg` | on the owner's machine | LGPL/GPL (the tool) | Packs sound as MP3 |
| `bpy` | 5.0.1 via `uv run --no-project --python 3.11 --with bpy==5.0.1` | GPL-2.0-or-later | Fallback when `BLENDER_BIN` is unset. Never added to `pyproject.toml` |

## Offline traps: banned imports

- drei `<Environment preset>` (downloads HDRIs from a CDN)
- drei `<Text>` / troika without a local `font` file (downloads a default font)
- `DRACOLoader` / `useGLTF(url, true)` default decoder path (`gstatic.com`); `useGLTF(url, false, true)` only, i.e. no Draco, meshopt allowed
- drei `useDetectGPU` / `PerformanceMonitor` with detect-gpu benchmarks (fetches benchmark data)
- any `https://` URL in a model, texture or decoder path

## Why this stack

Brief §3.1/§3.4: the app is already React 19 + Vite + Zustand; R3F renders three inside the same React tree, so the existing engine adapter, i18n and stores are reused with no bridge. GLB (glTF 2.0) is Blender's native export and three's GLTFLoader reads it. Godot (needs a second app and a JS bridge), Unity (licence conditions) and Babylon (a second 3D abstraction) were rejected in the brief.
