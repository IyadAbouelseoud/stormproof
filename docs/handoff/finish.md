Status: done
# Finish, wave 3

Unverified by a person: nobody but scripts and Claude has played this build, and no native speaker has read or heard the Arabic.

## What is new
- **Picture.** Each frame gathers itself over time: clean edges, soft shadows, a lens that blurs what is not looked at, light in the dust, blur on what moves. A fourth quality, Ultra. When frames come late the picture shrinks by itself and grows back.
- **Launch.** A dawn with real cloud shapes, two new rockets, smoke lit by the fire, cloud on the way up, the fairing, the letting go. Small rocket 77,000 triangles, large one 144,000.
- **Orbit.** Night with the date's own Moon, cities, lightning, sunrise after most passes, the whole Earth from outside. Through the camera the ground round NASA's picture takes its colours.
- **Control room.** A globe of glass on a glass table, real switches, what earlier flights left behind.
- **Life.** A moth, thunder far away, a coffee that steams, a satellite that answers to touch.
- **Sound.** Music that follows the flight and does not loop. Every radio call is spoken in English and Arabic by voices made on this computer.
- **More game.** Jeddah can be won: 6U, radar, medium panels, small battery, fast radio, basic computer, standard pointing, small tank, on Electron at 51.6° and 510 km, early 2021. Eight challenges, free flight, a flight to beat, a lean orbit, photo mode, a printed card.

- **The new card.** After a flight, its place on the wall is empty under a white cord until you arrive; then the card is brought in and pinned.

## Blind test against wave 2
Fresh `look-reviewer` agents saw pairs with the sides shuffled, not told which was new. "The new one every time" was **not** reached.
1. 23 of 27 for the new one, 1 even, 3 for the old.
2. 16 of 19, 1 even, 2 for the old. What lost was worked on after each round.
3. 14 of 16. The old one won twice, slightly, in the launch: the big rocket at 43 s and liftoff at 31 s.
4. After a shorter shutter and a closer lens, six launch pairs only: 5 of 6, both of those won. The old one wins slightly at 40 s with the big rocket: its plain sky lets the rocket read better.

## Weak
- Clouds during the climb are soft and smeared close to the camera, and the rocket is small or pale inside them. Every reviewer said so.
- Moment 14, Jeddah under solid cloud, is true to NASA's picture and so almost a blank white square.
- The title on High drops frames for its first five seconds. The briefing on High takes 16.6 ms, not 11. The whole Earth from outside takes 16.6 ms.
- The wall of past flights: a few small words fall to 4.1 to 4.5 against 4.5 on the lightest specks of cork; the typical value passes.
- A cold start on a 10 Mbit/s line: the name shows at once, the title scene after about 10 s.
- On a phone the planning label "1,095 days needed" lies over the globe.
- Not made in the control room: rain on the window, swaying cords, turning tape reels.

## Never checked by a person
How any of it feels to play; every sound, voice and level; all Arabic; a real phone; Safari and Firefox; a screen reader. The moments were judged from still pictures, not from a recording.

## Arabic to check
- Read: "مائل", "رحلة حرة هنا", "تخطَّ", "ويبطؤ المشهد عند شروق الشمس", "تتوقّف مرارًا", "افتحها متى شئت.", "افتح التحديات، وعددها {n}", "حل وسط", "ارفع يديك", "المرحّل الرئيسي", "تنقصه مكونات", "مفاتيح الحرف الواحد", the photo mode's hint and its "الحركة / الدوران / الإزاحة".
- Hear: «توقف», «على المسار.», «نحن أدنى… بـ200 كم», «اشتعال المحركات.», «انطلق الصاروخ.», «ننتقل إلى الوضع الآمن…».
- More in `orbit.md`, `stage.md` and `story.md`.

## Decided for Iyad
- Jeddah became winnable by counting what the engine had left out: an orbit's tilt and radar's looks at night. That is rules version 2; every old design and code still gives its old result, byte for byte.
- Only the 6U frame is offered on the bench: the engine showed that smaller frames can finish neither mission. Old designs in a small frame still open and fly.
- drei is gone, and with it 35 packages. The old screens, their words, scripts and `DEMO.md` are gone from `v2`; the live site still runs the old version.
- The globe's colours are drawn, not photographed. So are lightning's moments, cirrus, the folds of the aurora and the fire at the end; the menu says so to Engineers.
- Text can go to 200 %, one-letter keys can be switched off, the camera can be moved without dragging.

## Tools
- `pinned.mjs` films the card going up. `orbit.mjs <design> play:3 --see=1` takes a picture of every strip, print and storm of a flight. A time limit shorter than the film shows up as "Page crashed": it is the limit, not the game.
- `qa/play/beside.mjs` films every view of a build and puts two builds side by side. `weather.mjs` tries a slow line, blocked storage, a lost picture, the back button, reloads and old codes. `access.mjs` measures contrast against the real pixels. `bigtext.mjs` shows every scene at 200 %. `ways.sh` plays whole missions all the ways.
- All of them go through `sh qa/play/turn.sh gpu|measure`. Put `timeout` inside the turn, or the wait eats it.
- `qa/play/serve.sh` needs Unix line endings. A rule for that in `.gitattributes` was refused by the permission check, so it is not there: if `sh` complains about `\r`, that is why.
