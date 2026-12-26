# STORMPROOF: art and sound direction

One world. Everyone who makes a scene, a model, a panel or a sound works from this page. Benchmark for the level of finish: `docs/look/benchmark.webp`. It is a floor, not a design to copy.

## The idea
A quiet engineering place at night, waiting for a Sun that has not come up yet. Real materials, real scale, real wear. The beauty comes from light on well-made hardware, and later from the planet itself.

## Pictures are references. Blender makes the world
Every environment picture, whether from Gemini, the existing library or the benchmark, is a **reference for a place that is then modelled in Blender**. None ships as a backdrop, a skybox or a wall. Read it for layout, proportion, light, wear and props, then build it. Flat AI pictures ship only as things that are flat in the world: a poster, a patch, a card, a decal, a surface texture.

Real imagery (Earth, Sun, stars, target area) comes from NASA and is credited. AI art never stands in for it.

## Light
| Place | Key | Fill | Accent |
|---|---|---|---|
| Hall, title | One warm lamp over the bench, 3000 K | Cold night through high windows | Small equipment LEDs |
| Hall, build | Large soft panels above the bench, 4000 K | Bounce off the pale floor | Task lamp on the part in hand |
| Control room | Screens and the Earth table | Blue pre-dawn from the window | Brass desk lamps |
| Pad | The horizon, then the engine flame lights everything | Cold sky | Red obstruction lights, white floods |
| Orbit | The Sun: one hard white source, no fill but Earthshine | Earthshine from below, blue | Aurora, city lights, heating |

Every light has a visible source in the scene. Shadows always. Exposure adapts when we go from hall to dawn to raw sunlight.

## Colour
| Name | Hex | Use |
|---|---|---|
| Night | `#0D1016`, `#151A22` | Rooms, space, panel backs |
| Bone | `#ECE5D8` | Text, paint, soft light |
| Brass | `#C9A15A` | Craft, selection, things made by people |
| Lapis | `#93A6FF` | Data, radio, forecast, the ghost satellite |
| **Sol** | `#FF5A1F` | **The Sun, heat, fire and danger. Nothing else, ever** |

Before the launch, Sol appears only in the picture of the Sun. Real hardware keeps its real colours (Kapton gold, solar-cell blue-black, solder-mask green) at natural saturation.

Type: Big Shoulders Display 800, IBM Plex Sans, IBM Plex Sans Arabic, IBM Plex Mono for readings. Tokens at the top of `web/src/game/hud/hud.css`.

## Materials
One shared library, named the same in Blender and in the game, so a bolt on the satellite and a bolt on the tower are the same steel. Every material has roughness variation and the marks of use: fingerprints on black anodise, wiped arcs on steel, scuffs at foot height, dust where nobody reaches, tape and cable ties where people actually work. No perfect edges: bevels everywhere the camera comes close. If it looks like plastic, the fix is nearly always roughness variation, a larger light and something real to reflect.

## Places to build
**Integration hall.** About 24 × 16 × 10 m. Pale epoxy floor with worn lines, ribbed insulated walls, steel trusses, overhead crane, high windows. A tall roll-up door in the east wall faces the pad. The bench stands in a soft-walled clean tent, with a turntable fixture, torque tools, a parts rack with foam cut-outs, a microscope, a cable tree. A mug and a radio on a trolley outside the clean line. A briefing board and one wall screen.

**Control room.** Upstairs, looking down into the hall on one side and out to the pad on the other. A round table with a glass top that shows the Earth. Four stations: a desk each for Science, Power and Orbit, and the Lead's place standing at the table. Old and new equipment together, and each station with its own badge and its own habits. The black box wall: past flights pinned up as cards, string and prints.

**Pad.** Half a kilometre of concrete, crawlway, service tower, strongback, water tank, four lightning masts, flame trench, floodlights, scrub, dunes, sea and the horizon behind. The hall is visible from the pad and the pad from the hall.

**Each mission leaves its mark on the rooms.** The same hall and control room, dressed for the job. Angola: dry-season prints of a river seen from above, a jar of red soil, acacia pods, a rain gauge gone dusty. Jeddah: prints of a coastal city and its dry valleys, a piece of coral stone, a tide chart without words, a date ringed on a wall calendar that gets closer. The briefing board, the control-room desk and the black box wall change; the buildings do not.

**Rockets.** Two, unbranded and original: a slim light launcher about 18 m tall and a heavy rideshare rocket about 70 m tall. Proportions follow the real classes. The names shown come from `content/rockets.json`; the hulls carry no logo, flag or company mark.

**Orbit.** The Earth from NASA's Blue Marble for the month being flown, night lights, clouds, a thin correct-looking atmosphere, real star positions. Everything else is dark.

**People** are never shown. They are present through what they left behind and through voices on the loop.

## The satellite
Rebuilt from zero; the old models are not a base. It is the hero and gets the most detail: chamfered rails, countersunk screws, harness with lacing, connectors, coverglass over individual cells, Kapton with real creases, etched labels without readable brand names, a lens with depth. It must hold up at 20 cm from the camera on the bench and read as a clear silhouette at 200 m in space. Every one of the 21 catalogue parts looks different for a reason you could explain.

## Camera
- Handheld weight in the hall, locked tripod at the pad, slow and frictionless in space.
- 35 to 50 mm for hardware, longer for the rocket, wide only for the Earth.
- One continuous move between places where the route allows it. A cut must be on an action.
- Compose first: one clear subject, something close, something far.

## Moments worth the extra effort
1. The lamp comes on over the bench.
2. A part seats and latches.
3. The first power-on: wings out, wheel up to speed.
4. The hall door rolls up and the pad is there in the dawn.
5. Ignition: light first, then sound, then movement.
6. The plume widening as the air thins.
7. The fairing opens. First raw sunlight.
8. Letting go. The satellite drifts away from the camera.
9. A storm: aurora spreading towards the equator below us, static on the loop.
10. The ghost pulling ahead.
11. The last orbits.
12. The new card pinned to the wall.
13. Angola: the same bend of the river, dry then green, as the orders come in.
14. Jeddah: the city passing below under solid cloud, on the one day it mattered.

## What visuals may and may not claim
- Aurora reach follows the day's Kp. Glow, streaks and heating follow computed altitude and density. When an effect is exaggerated to be visible, Engineer mode says so.
- The Sun shown is NASA's SDO picture nearest the date, in the wavelength named. Outside the picture record, say it is a stand-in.
- A geomagnetic storm is not fire. Nothing from the Sun visibly strikes the satellite or the Earth.
- The ascent, the shaking and the break-up are illustration. No invented speeds or temperatures.
- Jeddah's flood is a real event. Show NASA's dated pictures and rain estimates, credited. Never an invented picture of the flood, and never an invented radar image.
- The site is fictional. Clouds are illustrative unless they come from a dated NASA layer.

## Interface
The world carries as much as it can: the table shows the orbit, the wall shows the Sun, the satellite shows its own state. Panels exist for exact values, warnings and choices, and they look like they belong to the same workshop: dark glass or painted metal, thin brass lines, engraved labels, mono figures. Few at a time. Warnings are always on a readable layer, never only in the scenery. Cadet and Engineer are the same panels at two depths, not two designs: Engineer opens more instruments, in the same style and the same places. Each crew station has a badge and a name; its colour is never the only sign, and never Sol. Words are HTML text, in English and Arabic, never painted into a texture.

## Sound
Sound does half of the realism. Buses: Master, Music, World, Effects, Voice, Interface, each with a slider.
- **Hall:** ventilation, a distant compressor, the bench. Parts have weight: metal, latch, torque-wrench click. Three or more variations of anything heard often.
- **Pad:** wind, sea, tank venting; the roar arrives late, because it is far away.
- **Space:** no sound outside. We hear the satellite through its own structure and through the radio: wheel hum, relay clicks, thin carrier tone. Storms are heard as noise eating the signal.
- **Voices** on the loop: short calls from the stations, with subtitles. The game is complete without them.
- **Music:** sparse and low, one theme that starts with a single instrument in the hall and is only heard whole once, at separation. Silence is allowed, and the last signal gets it.
- Mix so nothing clips and voices always win.

## Comfort
Reduced motion replaces moves with cuts and stops shake. Nothing flashes more than three times a second. Shake and flashes have their own switch. Colour is never the only signal.

## Budgets
Starting targets, set by us; measure on the owner's machine (Intel Arc, Windows 11) and change them with evidence.

| | High, desktop | Medium, phone |
|---|---|---|
| Frame time, 95th percentile | 16.7 ms at 1440 × 900 | 33 ms at 390 × 844 |
| Draw calls | 300 | 150 |
| Triangles in view | 1,000,000 | 300,000 |
| Texture memory | 512 MB | 192 MB |

**Low-cost phones** (Mali-G52, Adreno 610 and the like) start at *Lightest*, chosen by the chip's name: at most 0.32 million dots, one look at each shadow, colour pictures only, two room lamps, and the light copies of the models. Budget: 130,000 triangles and 160 draws in view, 2 ms of graphics time on the owner's laptop at phone size. If a device still cannot keep up, the game first draws smaller (`core/steady.ts`) and then goes one level down with the next scene (`settingsStore.stepDown`). It never touches a level the player chose. Phones are held to 60 pictures a second.

The title's words and button within 1 MB, before any model; the first playable title within 5 MB on a phone and 11 MB on a computer. Each further scene within 25 MB, loaded while the player is busy in the one before.

## How we judge the look
Not with a self-scored table. For each scene:
1. Capture it as played, at rest and in motion, at 1440 × 900 and 390 × 844.
2. Give the captures, the benchmark and this page to a **fresh reviewer agent** that has not seen the code. Ask for the three things that most give it away as a web demo.
3. Fix those three. Repeat until the reviewer's list is taste rather than faults, at most four rounds.
4. Do the rest of the checks in `docs/CHECKS.md`. Nobody waits for the owner; he sees captures when a wave is finished.
