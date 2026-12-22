# Gemini prompts

Four pictures and eight voice recordings. That is the whole list. **Nothing here holds up the build**: if something is missing, the sessions work from `docs/ART.md` and the pictures already in `assets/incoming/gemini/`, and the game uses subtitles in place of voices.

- **Pictures:** the four below.
- **Voices:** [voices.md](voices.md), eight pastes. Needed for the second wave. These matter most.

## How
1. Open the Gemini app, choose image generation and the best model offered.
2. Paste the block, set the shape named in the heading, take the largest size.
3. Make two to four and keep the one you like best. If a person, a word or a logo slips in, run it again.
4. Save it under the name in the heading in `assets/incoming/gemini/`. `.png`, `.jpg` and `.webp` are all fine.
5. Commit on `v2`, or tell any session "new pictures are in".

## `ref-hall-01-hero` · 16:9
**Before building starts.** The hall and its light. If you like where `bg-hangar-wall` from your first set was going, attach it.

```
Photorealistic production-design reference for a 3D artist who will model this place. Real-world scale, believable construction, every light has a visible source, natural exposure, deep focus so all details can be read. Calm, quiet, used but cared for. Palette: near-black navy shadows, warm off-white paint, brass and steel; orange-red appears nowhere. A satellite integration hall at a small coastal launch site: about 24 metres long, 16 wide and 10 high, pale worn epoxy floor with faded guide lines, ribbed insulated wall panels, exposed steel trusses, a yellow-grey overhead crane, a row of high windows, one tall roll-up door in the end wall. Deep night. Only one warm lamp is on, over a workbench inside a clear soft-walled clean tent in the middle of the hall; a small satellite about the size of a shoebox stands on a metal fixture on the bench. Cold moonlight falls through the high windows. Seen from standing height at the near corner, bench in the middle distance, closed roll-up door far behind it. No people, no figures, no silhouettes. No text, letters or numbers. No logos, flags or badges. No watermark.
```

## `sheet-sat-3u` · 16:9
**Before building starts.** The satellite. Pick the one whose shapes are easiest to understand.

```
Photorealistic reference sheet for a 3D modeller. Object isolated on a plain mid-grey studio background, large soft light, sharp everywhere, real engineering detail, true proportions, small marks of handling. Several views of the same object on one sheet, evenly spaced: front, side, back and three-quarter. Small CubeSat hardware: brushed and black-anodised aluminium, countersunk steel screws, gold Kapton film with real creases, dark blue-black solar cells under glass, thin braided cables tied with lacing cord. A complete 3U CubeSat, 10 by 10 by 34 centimetres, with a camera lens on one end, two double-hinged solar wings folded against its sides, a small folded tape antenna. No people, no figures, no silhouettes. No text, letters or numbers. No logos, flags or badges. No watermark.
```

## `ref-pad-01-hero` · 16:9
**Before the second wave.** The launch. You can attach `bg-launch-coast-dawn` from your first set.

```
Photorealistic production-design reference for a 3D artist who will model this place. Real-world scale, believable construction, every light has a visible source, natural exposure, deep focus so all details can be read. Calm, quiet, used but cared for. Palette: near-black navy shadows, warm off-white paint, brass and steel; orange-red appears nowhere. A small fictional launch complex on a flat sandy coast: a square concrete pad with a flame trench, a grey steel service tower about 30 metres tall, a hinged strongback, a spherical white tank, four slender lightning masts, floodlight poles, a straight access road, dunes with scrub grass, and the sea behind. First light, ten minutes before sunrise: a pale band on the horizon, cold blue overhead, white floodlights still on, thin ground mist. A slim white unmarked rocket about 18 metres tall stands in the strongback, venting a little vapour. Seen low from the access road. No people, no figures, no silhouettes. No text, letters or numbers. No logos, flags or badges. No watermark.
```

## `ref-control-01-hero` · 16:9
**Before the second wave.** The room for planning and debrief.

```
Photorealistic production-design reference for a 3D artist who will model this place. Real-world scale, believable construction, every light has a visible source, natural exposure, deep focus so all details can be read. Calm, quiet, used but cared for. Palette: near-black navy shadows, warm off-white paint, brass and steel; orange-red appears nowhere. A small launch control room on the upper floor of a coastal launch site: about 9 by 7 metres, low ceiling with acoustic panels, one long window looking down into the satellite hall and another long window looking out to a distant launch pad, a round glass-topped table two metres wide in the centre, three operator desks mixing old switch panels with newer blank screens, a fourth standing place at the table with a small brass lectern, brass desk lamps, worn carpet tiles. Just before dawn. The glass table glows softly with a plain blue-grey globe under its surface, the desk lamps are on, the sky outside the far window is deep blue. Seen from the doorway. No people, no figures, no silhouettes. No text, letters or numbers. No logos, flags or badges. No watermark.
```

## For the agent that picks these up
- Look at every file before using it. Reject people, words, logos and flags. Add it to the manifest in its folder with source `ai-generated` and where it is used.
- These four are references to model from in Blender. None may appear in the shipped game.
- Everything else is yours to make: textures, wear, decals, posters, patches, cards, props and shot plans come from scripts, from the 33 pictures the owner made earlier, or are left out. Do not ask the owner for more pictures.
- The gold foil needs a new tile: the dark seam in the current one repeats visibly.
