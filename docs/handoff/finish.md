Status: in work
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

## Decided for Iyad
- Jeddah became winnable by counting what the engine had left out: an orbit's tilt and radar's looks at night. That is rules version 2; every old design and code still gives its old result, byte for byte.
- Only the 6U frame is offered on the bench: the engine showed that smaller frames can finish neither mission. Old designs in a small frame still open and fly.
- drei is gone, and with it 35 packages. The old screens, their words, scripts and `DEMO.md` are gone from `v2`; the live site still runs the old version.
- The globe's colours are drawn, not photographed. So are lightning's moments, cirrus, the folds of the aurora and the fire at the end; the menu says so to Engineers.
- Text can go to 200 %, one-letter keys can be switched off, the camera can be moved without dragging.

## Tools
- `qa/play/beside.mjs` films every view of a build and puts two builds side by side. `weather.mjs` tries a slow line, blocked storage, a lost picture, the back button, reloads and old codes. `access.mjs` measures contrast against the real pixels. `bigtext.mjs` shows every scene at 200 %. `ways.sh` plays whole missions all the ways.
- All of them go through `sh qa/play/turn.sh gpu|measure`. Put `timeout` inside the turn, or the wait eats it.
- `qa/play/serve.sh` needs Unix line endings. A rule for that in `.gitattributes` was refused by the permission check, so it is not there: if `sh` complains about `\r`, that is why.
