# Gemini prompts

Everything worth making with Gemini for the new game: 113 pictures and clips, 45 voice lines in two languages, 6 pieces of music. **Nothing here holds up the build.** Make as many as you enjoy making, in the order below.

| File | What | Where it ends up |
|---|---|---|
| [1-environments](1-environments.md) | Hall, control room, pad, space | **References only.** Modelled in Blender, never shown in the game |
| [2-hardware](2-hardware.md) | Satellite, parts, rockets, props | **References only.** Modelled in Blender |
| [3-surfaces](3-surfaces.md) | Materials, wear, decals | In the game, on the 3D models |
| [4-cards-and-patches](4-cards-and-patches.md) | Patches, posters, cards, cover art | In the game, as flat objects |
| [5-storyboards-and-motion](5-storyboards-and-motion.md) | Shot plans and short clips | References only |
| [6-voice-and-music](6-voice-and-music.md) | Crew on the radio, six cues | In the game |

## If you only make seven
1. `ref-hall-01-hero`
2. `ref-hall-06-bench`
3. `sheet-sat-3u`
4. `tex-kapton-creased`
5. `ref-hall-04-door-open`
6. `ref-pad-01-hero`
7. `ref-control-01-hero`

The first four help Stage. The other three set the tone for wave 2. After those: the rest of the hall and hardware sheets, then the pad, then everything else.

## How
1. Open the Gemini app and choose image generation, the best model offered.
2. If the entry says **Attach**, attach that picture first. This is what keeps the hall the same hall.
3. Paste the block. Each one is complete by itself.
4. Set the shape named in the heading. Take the largest size.
5. Make two to four, keep one. If a person, a word or a logo slips in, run it again rather than painting it out.
6. Save it under the name in the heading, in `assets/incoming/gemini/`. `.png`, `.jpg` and `.webp` are all fine. Voice and music go in `assets/incoming/audio/`.
7. Commit them on `v2`, or tell any session "new pictures are in".

## What you made already
All 33 pictures stay in `assets/incoming/gemini/`. `bg-hangar-wall`, `bg-launch-coast-dawn` and `ui-title-backdrop` are now references too: attach the first to `ref-hall-01-hero` and the second to `ref-pad-01-hero` if you like where they were going.

## What Gemini is not asked for
The Earth, the Sun, the stars and the target areas, which come from NASA. Interface icons and any lettering, which are drawn in code so they stay sharp and can be Arabic.

## For the agent that picks these up
Look at every file before using it. Reject people, words, logos and flags. Add each one to the manifest in its folder with source `ai-generated`, this pack's file name, and where it is used. A reference picture must never appear in the shipped game.
