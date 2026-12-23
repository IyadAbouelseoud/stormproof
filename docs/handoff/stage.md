Status: done
# Stage, wave 1

The new game opens at the title and plays to the debrief, for Angola and Jeddah, Cadet and Engineer, solo and crew, in English and Arabic. The bench corner is at final quality. The pad, the rocket and the control room are lit blockouts at true size, waiting for wave 2.

Start any wave 2 lane from `docs/ARCHITECTURE.md` and `web/src/game/core/contracts.ts`. Every interface part is at `#kit`, any scene alone at `#scene=<id>`, the old game at `#classic`.

## What the corner taught us
- **Light carries it.** The hall is baked in three groups (night, lamp, work) that the game mixes; one live lamp and one live edge light do the rest. The bake takes about 27 minutes. After any change to the hall's geometry run the build and `_bake.py` again and commit both, or the light lands in the wrong place.
- **Cells are dark glass, not blue paint.** Their lines are drawn in the shader and fade before they shimmer.
- **Fine metal sparkles.** Roughness widens with distance and the film pass removes lone bright pixels.
- A part goes in with a motion that lands on the sound (`part.latch` hits about 90 ms in), screws one by one, then a light. Nothing says "complete" before it is.

The `look-reviewer` saw three rounds beside `docs/look/benchmark.webp`, from stills: lamp on yes, part goes in "yes, just", wings open yes.

## Checked on the joined build
23 December 2026, on the owner's machine (Intel Arc), nothing else running.

| Check | Result |
|---|---|
| Engine | 211 passed, 3 expected failures (the disclosed NASA DAS ones), 7 skipped |
| Web, `tsc` | 128 passed, clean |
| Pipeline with Pillow | 35 passed |
| Frame time, 1440 x 900, high | title and hangar 16.7 ms; planning, launch, orbit, debrief 8.3 ms |
| Eight play-throughs, title to debrief (`qa/play/stage.mjs`, low quality) | 8 of 8: 0 console errors, 0 outside requests, 0 faults, 2.5 to 4 minutes each |
| Wings at three processor speeds (`qa/play/wings.mjs`) | right in 6 of 6 |
| Bytes per scene | title **over**: 16.8 MB of 10; every other scene within |

The eight runs are both missions, Cadet and Engineer, solo and crew, English and Arabic, 1440 x 900 and 390 x 844, mouse, touch and keyboard, one with reduced motion and two with a reload in flight.

The lead also played Angola by hand in a visible browser: turned the table, dragged the part in, launched, watched the climb, closed the page on day 34, came back to day 34, flew to the debrief. That found one fault no script had: **the wings opened twice as far on a slow page** (the closed pose was read again after they had moved). Fixed, and `wings.mjs` guards it.

Once, in the first set of runs, the script could not reach the x8 speed with the arrow keys (Jeddah, Engineer). It did not come back in four more keyboard runs. The likely cause is the first photo card opening on day 1 and taking the focus; not proven.

## Weak, or not verified
- **The title downloads 16.8 MB against 10**, so `byte-budget.mjs` exits 1. All later scenes add about 7 MB together. Cheapest savings: load `props.glb` and its light maps after the first picture (about 2.7 MB) and the two `truth` density tables after the title (2.3 MB).
- First start with an empty shader cache takes 7 to 10 seconds to a lit title, with one block of 1 to 2 seconds.
- Texture memory at high quality is about 558 MB against 512 (estimate). Phones are within budget at 174 of 192. Medium draws about 200 calls and 550 to 640 thousand triangles against 150 and 300 thousand.
- Hinge edges on the wings still break into a few white pixels at a distance.
- Nobody has listened to the sound. No real phone, Safari or Firefox was tried.
- Only the 3U and one real part per slot are modelled. The 6U is made from the 3U frame, other tiers are the same part scaled.
- On a phone the storm order at launch commit is partly below the fold.

## Decided for Iyad
- The design on the bench is a 6U because the standard parts need 4.25U; the title shows a finished 3U.
- Each launch by a player draws its own luck; challenges, codes and demos keep theirs.
- The orbit picture turns once in 150 seconds, since a real day would be a blur. The gap to the forecast's satellite is not to scale, and Engineer says so.
- A storm's outcome shows only after the player has answered.
- The old 3D test pages are gone; `#classic` stays until release.

## Arabic to check
الراحة (Comfort), انطلاق أم توقف (Go or no-go), أشرطة (strips), الصندوق الأسود (black box), موزونة للعبة (game-balanced), ركّب جزء التوجيه الأفضل (better pointing part), واصل / آمن (vote buttons), نفتح الحظيرة (opening the hangar), نضبط الإضاءة (setting the light), المرحّل الرئيسي (main relay), عجلات التوجيه (wheels), يحرر القفل الأجنحة (the latch frees the wings), استيقظ القمر (it is awake), and dual forms such as يومين used in every position.

## For the next person
- Use `<RoomLamp>`, never `<pointLight>`. In `LookRig` the edge light must stay last.
- Player text for `stage`, `story`, `launch` and `orbit` is in `web/src/i18n/game/source/*.txt`; run `node qa/play/text.mjs` after editing.
- `fixture_clamp_l/_r` fit the 3U, `_l_6u/_r_6u` the 6U. Show one pair.
- Set `BLENDER_BIN=D:/blender.exe` before `assets/blender/build.mjs`, or it uses Blender 5.0.1.
- The sky tests in `pipeline/` need Pillow: `uv run --with pillow --with openexr pytest -q` runs all 35. The plain command skips them.
- Hangar (3): the hall door is built to roll (`<Hall door>`); the crane is fixed and the bench has no moving drawers. Launch (4): the wall over the control room window is still olive before dawn.
