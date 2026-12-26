Status: done and live (`main` at `b6fb759`, 26 December 2026)

# Faster start, smoother on weak phones

Asked for by Iyad on 26 December 2026: the first load was slow, and his Redmi 14C (Mali-G52, 720 x 1640) was a bit laggy; his laptop was fine and must stay as it is.

**Everything here was measured on the laptop at a phone's size with a slowed processor. No real Redmi has run it.**

## What changed
- **Words first.** The title's words and button no longer wait for the room, or for the graphics chip to wake (`GameApp.tsx`, `SceneModule.early`). A thin moving line at the top says files are coming, there and on the way to any scene that is not in yet.
- **Fewer bytes.** Phones below High load light copies of the models (`assets/blender/lite.mjs`) and half-size pictures (`assets/textures/half.py`). Both must be run again after a model or picture is rebuilt; `web/test/look-lite.test.ts` fails if the models were not. Contact shadows' code is fetched only where they are drawn, and the page asks for all the title's scripts at once (`vite.config.ts`).
- **Lightest**, a fifth quality below Low: `LEVEL.lite` in `LookRig.tsx`, `LK_LITE` in the shaders. Chosen by the graphics chip's name (`suggestLevel`), or in Settings.
- **The game helps itself.** `core/steady.ts` notices a slow device within seconds, even at four pictures a second. First a smaller picture, then one level down with the next scene. Remembered on phones, not on computers. A level the player chose is never changed.
- **Fewer stalls, on every device.** New things on stage no longer freeze the picture while their shaders are built: it goes on without them until they are ready. Reflections are taken one side per frame, once things have settled.
- **Less work per frame, on every device.** Seven materials were set up again several times a frame, because baked colour came with three numbers in some files and four in others (`look/models.ts`, `threeColours`). See-through double-sided materials are drawn once.
- Phones with a 120 Hz screen draw 60 pictures a second.

## Numbers
First visit, empty cache, released version against this one:

| | Button | Lit room | Downloaded by then |
|---|---|---|---|
| Phone, 10 Mbit/s, processor slowed 4 times | 7.8 -> 2.3 s | 13.0 -> 5.8 s | 10.1 -> 3.8 MB |
| Laptop, 30 Mbit/s | 5.0 -> 2.2 s | 8.1 -> 6.4 s | 10.1 -> 10.1 MB |

Those were measured on local servers. The live site itself, same slowed phone and line, over the internet: button 3.0 to 3.5 s, lit room 7.6 to 7.8 s (2.7 MB); laptop 2.9 s and 7.6 s. The old site was not measured that way. One visit in the first minutes after publishing took 25 s to show its words, with a mission playing beside it; it did not happen again in seven more visits. One whole mission was played on the live site at 360 x 720: 0 faults.

The phone went from Medium, which it used to get, to Lightest, which its chip gets now. A phone on Medium: button 2.2 s, room 8.3 s, 4.5 MB.

At 360 x 720, Medium before against Lightest now: graphics time 3.2 to 5.5 ms -> 0.9 to 1.7 ms a frame; script about 3.7 -> 2.2 ms; triangles in the hangar 443,000 -> 100,000.

A walk from title to planning with the processor slowed 5 times (`walk.mjs`), run back to back: time lost in stalls 19.2 -> 8.7 s, of a walk of 51 -> 40 s. The rest is mostly shaders being built and the control room arriving.

Laptop at High: the pictures match side by side; the middle frame is the same everywhere measured, the title's 95th percentile 25.0 -> 16.8 ms.

## Watch out
- `data-arrived` on the title means the words are there, not the room. For the lit room wait for `data-lamp="on"`, as `qa/play/first.mjs` does.
- Models that are on stage keep their weight when the level changes in the middle of a visit; a reload brings the light ones.
- Arabic to check: "الأخف" (Lightest).
