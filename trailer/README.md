# The trailer

Ninety seconds, filmed in the real game frame by frame. Nothing in `out/` or `in/` is in git: the pictures and sound are made again from here.

| File | Does |
|---|---|
| `shots.mjs` | Every shot: the state of the game, the speed of its time, the camera |
| `film.mjs` | Films them: `still` (contact sheet), `draft` (960x540), `final` (3840x2160, 60 a second, eight moments blended into each picture, 10 bit) |
| `titles.py` | Writes the words and cards as HyperFrames projects in `titles/` |
| `subs.mjs` | Subtitle plates, `subs.json` and the `.srt` |
| `voices.py` | The crew's new lines, in the game's own voices |
| `mix.py` | Music, drums, the game's effects, made impacts and voices into `out/mix.wav` |
| `lut.py`, `grade.cube` | The grade, drawn in PhotoCraft on real frames and kept as a table |
| `film-all.sh`, `titles.sh`, `export.sh` | Every take, every card, the finished files |
| `edit.py` | The cut list, wipes, hits, glow, grade, grain, words: `rough`, `stills <seconds>`, `master` |

## Make it again
Run from the root of the repository. Needs Chrome, ffmpeg, Node 22, uv, and the speech model in `assets/audio/models`.
```sh
VITE_QA=1 pnpm --filter @stormproof/web exec vite build --outDir ../trailer/out/site
uv run --no-project --python 3.12 --with kokoro-onnx==0.6.1 --with onnxruntime==1.32.0 --with scipy python trailer/voices.py assets/audio/models
uv run --no-project --python 3.12 --with numpy --with scipy python trailer/mix.py
node trailer/subs.mjs && uv run --no-project python trailer/titles.py      && sh trailer/titles.sh dead ghost day toll change loop name call
sh trailer/film-all.sh h1 h2 ...                                           # every shot in shots.mjs; about 90 minutes; films only what is missing
uv run --no-project --python 3.12 --with moderngl --with numpy python trailer/edit.py master
sh trailer/export.sh                                                       # the finished files, in deliver/
uv run --no-project --with numpy python trailer/scan.py trailer/deliver/stormproof-trailer-share-1080p60.mp4   # flashes, black and stuck pictures
node trailer/thumb.mjs <frame.png> trailer/deliver/stormproof-trailer-thumbnail.jpg web/public/fonts/big-shoulders-display-latin-800.woff2   # a clean 4K frame from 59.45 s
```
To change a cut, a hit or a word: the lists at the top of `edit.py`, `mix.py`, `titles.py` and `subs.mjs`. They share one clock, in seconds.

## Learned the hard way
- Frames leave the page as a `Blob`. Sent as plain bytes, the browser driver copies every 33 MB frame into its own log and filming is seven times slower. Sent frames must also be let go (`gc()`), or the page fails after about 85 of them.
- One 4K job at a time, film or edit: two together run a 16 GB computer out of memory, lose the take and restart Windows' desktop.
- Pictures go between programs in 1 MB pieces. Windows refuses a whole 33 MB one when memory is short, and the clip then stopped on a still picture. The editor now stops with an error instead.
- The start screen lights its own lamp for the first seconds. Shots there wait for it (`pre: 260`), or it overrides theirs.
- Film grain hides a stuck picture from a plain comparison. Look at the sheets as well as `scan.py`.

## Where things came from
- Pictures: this game. The numbers on screen (1,219 promised, 833 flown, 834) are the engine's, for the demo flights in `content/demo/angola-demo.json`.
- Music and drums (`in/main-music.mp3`, `in/drums.mp3`): made with Gemini by the owner from `prompts/gemini/trailer.md`. The two title pictures made there were looked at for the light only; neither is in the film.
- Voices: Kokoro, as in the game. Effects: the game's own (`web/public/audio`), and impacts made in `mix.py`.
- Hidden in the film: the rocket names on the planning table, which are real companies'; the forecast's pale satellite in the last orbit shots.
