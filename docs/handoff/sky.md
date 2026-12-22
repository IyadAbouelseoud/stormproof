Status: done
# Sky and sound, wave 1

Owner of `pipeline/fetch_sky.py`, `web/public/img/{sun,earth,sky,target}/`, `web/src/skyData.ts`, `web/public/audio/`, `assets/audio/build.py` and `cues/stage.ts`.

27 MB of pictures: 262 Suns in AIA 171 and 89 in HMI continuum (10.5 MB), 12 months of Earth with night, clouds and water at two sizes (10.4 MB), stars (2.3 MB), 23 target pictures and 8 more hours of rain (3.4 MB). 5 MB of sound: 78 effects and beds, 2 pieces of music. Every picture was looked at on a contact sheet: right way up, no watermark, no emblem.

## Using the pictures
Everything goes through `web/src/skyData.ts`; paths are relative to the site root.

| Need | Call |
|---|---|
| The Sun on a date | `sunNear(date)`; add `'HMI continuum'` for sunspots. Show `date`, and say so when `standIn` is true (over 31 days away, so any day after January 2027) |
| Earth for a month | `earthOn(date)`, `SKY.earthNight`, `SKY.earthClouds`, `SKY.earthWater`. Each has `small` (2048 x 1024) for phones |
| Stars | `SKY.stars`, or better `SKY.milkyWay` behind points from `parseStars(bytes of SKY.starList.src)`: points stay sharp, a map does not |
| Target for an order | `targetInSeason(scenarioId, date)`. The pictures come from different years, so print the picture's own date |
| The Cunene itself | `targetInSeason('angola', date, 'river')` |
| Flood days | `SKY.target['jeddah-flood']`: `rainFrames()` for rain, `place: 'flood'` for MODIS 23 to 27 November 2022 |

**Directions.** All maps are plate carree, sRGB, north at the top.
- Earth: 180 W at the left edge, Greenwich in the middle. On a plain three.js sphere longitude 0 is at +x and 90 E at -z.
- Stars: 0 h right ascension in the middle, growing to the **left**. For the inside of a sphere use `scale={[r, r, -r]}`: then right ascension 0 is at +x, as in `parseStars` and on the Earth, and one turn about y (sidereal time) joins the two. `Stars.tsx` has `[-r, r, r]` today, which is half a turn off.
- Sun: solar north up, east limb on the left. The 171 disc fills about 78% of the frame, the HMI disc about 94%.
- Targets: `bbox` is south, west, north, east.

**Gaps in the Sun.** Every frame passed the automatic check for black, partial and off-centre pictures. SDO has no picture for some days in mid March 2026, so the storm of 21 March 2026 uses the one from 20 March, and that month's picture is from the 13th. One HMI picture (February 2018) moved by a minute over midnight. The recorded date is always the picture's own.

**Colour.** 171 is extreme ultraviolet in its usual gold false colour; the caption should name the wavelength. The night map has NASA's dim blue land under the lights: subtract it (`max(0, r - b)` keeps the lamps) or it will glow. The Jeddah sea is near black because the product removes the air's light. Rain frames are colours on black: draw them with a coastline or additively. Black means no rain estimated.

**Clouds** come from one real day (23 September 2019), so on any other day they are illustration. Near the poles they include sea ice, and the two caps the satellite did not see are filled from the rows beside them.

## Terms, read on 22 December 2026
- **Helioviewer** (api.helioviewer.org/docs/v2, its screenshot, JPEG 2000 and data source pages, and the project's user guide): no usage terms, no rate limit and no licence are stated on any of them, and there is no robots file. The one instruction is that each screenshot is made from scratch and "resource intensive", so results should be cached. We asked one at a time with three seconds between, once, and the game never calls it.
- **SDO** (sdo.gsfc.nasa.gov/data/rules.php): not copyrighted unless noted; credit asked for: "Courtesy of NASA/SDO and the AIA, EVE, and HMI science teams."
- **Deep Star Maps 2020** (science.nasa.gov/svs/deep-star-maps-2020): NASA/GSFC SVS, with Gaia DR2 from ESA/Gaia/DPAC.
- **GIBS and Earth Observatory**: NASA imagery, credited per picture in the index and the manifests.
- No height map: NASA's old address for it is gone, and the day maps already carry shaded relief. `earthRelief` stays null. The GIBS coastline and land layers are OpenStreetMap's, so the water mask is MODIS instead.

## For others
- Frame: `sky/Stars.tsx` scale as above; `core/dressing.ts` drops `place`, so it mixes the target, river and flood frames; `hud/shell.tsx` lists only the first picture's credit per mission, which leaves out the rain (IMERG) and MODIS credits; `audio/music.ts` needs the two tracks.
- Lead: Pillow and OpenEXR are used by the script through `uv --with` and are not in `pyproject.toml`. Without Pillow, `test_sky.py` skips itself.

## Sound
`uv run --no-project --with numpy python assets/audio/build.py [cue prefix ...]` rebuilds it (about 50 s for all). Levels and lengths are in `web/public/audio/manifest.json`. Nothing is recorded or downloaded.
- Every loop decodes in Chrome to its exact length, so it closes without a gap. **Not tested in Safari**, which may add a few milliseconds of silence to an MP3.
- `lamp.on` is one piece; `lamp.switch`, `lamp.warm` and `lamp.hum` are the same lamp in parts. `wheel.spinup` lasts 6 s and ends at the pitch of `wheel.run`.
- `part.latch` hits about 90 ms in and `part.seat` about 30 ms in: start the motion with the sound and land on the hit.
- Music: `music/hall.mp3` (108 s) loops, its closing fade laid over its opening. `music/launch.mp3` (117 s) has a graceful end. Both are the owner's AI-generated deliveries, levelled to -20 LUFS from -12 and -10. `audio/music.ts` still has to name them.
- **Nobody has heard any of it.** It was checked by spectrogram, level, onset and loop point only. Listen before trusting the mix.

## Run it again
`node pipeline/storm_days.mjs`, then `cd pipeline && uv run --with pillow --with openexr python fetch_sky.py sun earth stars targets index`. It resumes from its cache; the Sun takes about an hour from nothing. Tests: `uv run --with pillow pytest -q test_sky.py` and `web/test/sky-data.test.ts`.
