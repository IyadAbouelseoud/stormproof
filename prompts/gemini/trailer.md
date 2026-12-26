# Gemini prompts for the trailer

For the plan in `docs/trailer/PLAN.md`. Put the files in `assets/incoming/trailer/` with the names given here. WAV if Gemini offers it, otherwise MP3.

Pick the option that makes full-length tracks, not 30-second clips. The theme G, C, D, high G is the game's own theme (`web/src/game/audio/score.ts`).

## 1. Main music (needed). Three takes: `music-a.wav`, `music-b.wav`, `music-c.wav`
```
Instrumental cinematic trailer score for a space game. No vocals, no choir, no spoken words. Exactly 120 BPM, 4/4, steady tempo from start to end. Starts in C minor, ends in C major. Length 1 minute 24 seconds.

Main theme: four rising notes, G, C, D, high G. Tease only the first three notes early. The fourth note arrives for the first time at 00:36.

Sound: solo cello, felt piano, deep analogue synth bass, low brass, wide strings, huge taiko and metal percussion that sounds like machinery locking into place. Modern, dark, emotional, human. Big dynamic range: the quiet parts are really quiet.

[00:00] Starts at full force with no intro. Distorted low brass, a grinding bass drone and a fast pulse. Danger, something is breaking apart.
[00:06] Sudden stop. Near silence, only a faint high tone.
[00:08] Felt piano plays three notes, G, C, D. A dry ticking pulse begins. Metal clicks on the beat join one by one. Curious and patient, building up.
[00:18] Strings enter underneath, warm and hopeful. The pulse grows.
[00:24] Four heavy single drum hits, one per second, with rising tension between them.
[00:30] One beat of complete silence, then a massive hit. Full percussion, brass and racing strings. Power and speed, a rocket launch.
[00:36] Everything drops away. Weightless. Solo cello plays the whole theme, G, C, D, high G, over soft strings. Awe and tenderness.
[00:44] Dark pulse returns. Dissonant strings, faster drums, brass swells. It gets more intense every two seconds until it is overwhelming.
[00:54] Abrupt cut to silence. One low piano note.
[00:56] The rhythm restarts, faster and more determined. The theme is driven by strings and percussion, a new layer every two seconds, climbing to the biggest moment of the track.
[01:06] Sudden stop. One held high violin note, calm and glowing.
[01:12] One final massive hit in C major with the full theme on brass, strings and cello. Triumphant but emotional.
[01:19] Fades quickly to a single felt piano note, G, left unresolved.
```

## 2. Drums and tension only (needed). One take: `drums.wav`
```
Instrumental percussion only, for a cinematic space trailer. No melody, no chords, no vocals. Exactly 120 BPM, 4/4, 60 seconds. Huge taiko, deep sub hits, metal impacts like heavy machinery locking, ticking clockwork, a low drone on C.
[00:00] Quiet ticking and a low drone.
[00:10] Metal hits on every beat.
[00:20] Taiko joins, driving.
[00:35] Double speed, a new layer every two seconds.
[00:50] The loudest moment, a rising roar.
[00:56] One enormous hit, then the long tail rings out into silence.
```

## 3. Title picture (optional). Two versions, 16:9, largest size: `ref-title-1.png`, `ref-title-2.png`
A reference for light and mood only. The real title is built in Blender.
```
Cinematic 16:9 frame, photorealistic. View from low orbit at the exact moment of sunrise. The curved edge of the Earth crosses the lower third, dark night side with faint gold city lights and scattered cloud, a thin blue line of atmosphere. A small white-hot Sun breaks over the edge in the centre. Floating above the Earth, a wide empty space where large metal letters will stand, with the sunlight raking through that space as visible beams. Black sky, few stars. Colours: deep night blue-black, warm bone white, brass gold, and one accent of burning orange only around the Sun. Shot on a 35 mm lens, fine film grain, high contrast, restrained and quiet. No text, no letters, no logos, no flags, no people, no spacecraft.
```
