Status: done
# Orbit, wave 3: night, sunrise, storm

Unverified: nobody new to the game has flown it yet.

- **Hours of the orbit** (`track.ts` `next()`, `HOURS`): the cut back to her after a strip goes through eight set hours, chosen so that there is always ground to see: three by day, two gold, two at night over cities, one noon looking down. Which hour is the picture's choice; day, height and Kp are the engine's. In free flight the day passes at half speed, the night faster, and the Sun's rise and set slowly (`orbitView.ease`).
- **From outside** (`outsidePose`): the whole Earth with its night side, the camera on the Sun's side of her. She and the forecast are drawn far too large, the gap is stretched. The way out and back is one path (`outAt`).
- **Through the camera** (`GroundPatch.tsx`): NASA's dated picture is shown as it is; round it the month's map takes on its mean colour and light, and both melt over a wide uneven band. The fine lumps outside the picture are drawn. Views straight down are written level and laid over with `camera.frame` (`PASS`, `AHEAD`): the rig may not look closer than 5 degrees to the upright, and with a mouse on the page that had put the lens 40 km beside the target.
- **Night light**: starlight on ground and cloud (`uStar`) is stronger when the Moon is down, so no night is empty. City light is points in three lamp colours placed by NASA's night map: the map says how much, the points are drawn.
- **Camera** (`views.ts` `REEL`): one closed path by the Sun's angle: ahead over the cities, along the limb at sunrise, down past her at noon, back at sunset. Reduced motion keeps the old still pose.
- **Moon** (`moon.ts`, `MoonDisc.tsx`): direction from the Sun and phase by the Astronomical Almanac's short formula, tested on known dates. Its face is a procedural illustration, 3.4 times wider than life like the Sun; its light on the clouds is stronger than life.
- **Lightning** (`storms.ts`): 170 places of thick tropical cloud on NASA's map; the moments are drawn. At most two flashes begin in a second; none with flashes off or reduced motion.
- **Drawn, not measured**: cirrus, airglow brightness, aurora folds, the warm rim light on her at sunrise. Engineers read the short version in the menu (`ops.sky_more`).
- **The forecast's satellite** (`ghost.ts`): edges in thin light, faces almost nothing.
- `sky.mjs` has new views (`glow rising risen gold tropics nile asia kp9in kp9back ...`).

# Planning and orbit, wave 2

Unverified: nobody new to the game has flown it yet.

## What is there
- **Planning.** The glass table: pull the ring through the air, slide the launch month along the Sun's years, pick a rocket. The promise panel says only what the table does not, and a missed goal comes with what would help (tried in the engine at the rocket's highest orbit). On a phone the chosen rocket's name is in the panel.
- **The flight.** Three views, strips, send or hold, storms, the flood, the end. One strip of readings along the top (day, height, photo order); an Engineer has a small telemetry panel under it.
- **The sky.** One shader draws Earth, air, cloud and sea: `sky/earthShader.ts`, with the air in `air.ts` and the aurora in `Aurora.tsx`.

## How it is built
- `scenes/orbit/ops.ts` runs the flight, `World.tsx` shows it, `Hud.tsx` writes it. Everything is read from `skyAt()` and the engine's flight.
- Cloud and sea were mauve because a low Sun's red light met blue haze. The camera is now balanced for daylight when the Sun is high (`noon` in the shader); near dawn and dusk the red stays.
- The square grid over land came from the repeating noise block lying along the Earth's axes, worst near the equator at 0 and 90 degrees east. `TURN` tilts it.
- `node qa/play/orbit.mjs <design> play:1` plays a flight to its end and prints its length and the longest quiet; `keys:8` does it with the keyboard only. New designs: `short`, `fell-early`, `too-late`.

- A storm stop shows the pass that meets that day's oval: southbound over Canada (`track.storm(kp)`). Her place along the orbit is the picture's own choice, as everywhere in orbit; the day, height and Kp are the engine's.
- The end (`World.tsx`, 21 s): fire from about 145 km, the camera comes in, the wings bend and tear one after the other, the Sun sets, the pieces burn out in the dark, then silence. The fire is an illustration, not a computed temperature.
- Cloud (`cloudAt`): the map's own fronts, cells and greys are kept; noise is only added below the size of the map's dots, most on edges. `gRift` tears closed decks open (about a quarter), `gCoast` takes away the map's false line along shores. So the picture shows less cloud than the map in those places: art, not a measurement.
- The Sun by day stands on the side of her the camera sees (`track.ts`: `SIDE`, `FACE`, `BACK`) and changes side at the cut from the ground back to her. Launch, storm and end keep `BETA`.
- The finder slows and holds 3 km past the target at most (`HOLD_S`), so it stays on the sharp picture however long one waits. The card after a pass always opens beside her. With no pass left in an order the strip card has one button, Send: holding there would only leave the order open.
- The planning globe changes its month picture only when the month rests for 0.4 s or is let go.

## Played in the browser
| Flight | How | Time | Longest quiet |
|---|---|---|---|
| angola-fail | x1 | 4.6 min | 11 s |
| short (114 days) | x1 | 1.1 min | 5 s |
| angola-fix | x8, crew, 390 px | 3.4 min | 6 s |
| optical-fails | x8, keyboard only | 4.1 min | 13 s |
| radar-over-budget | x8, keyboard only, Arabic, Engineer | 4.0 min | 4 s |
| lean-radar-recovery | x8, crew | 4.4 min | 13 s |
| launched early 2022, x3 (still up on the day) | Arabic, reduced motion | 1.4 min | 3 s |
| too-late | x8, 390 px, Arabic, Engineer | 2.9 min | 5 s |

These plays are from before the last two rounds of work on the picture; the storm stop, a pass, a reload and the end were looked at again after them.

Cards were answered after about 2.5 s or less. At x1 in the simulated test, with 4 s a card (`ALL_FLIGHTS=1`): angola-fail 5.2 min, angola-fix 7.0, the Jeddah demos 7.8 to 8.0, too-late 6.4. Something is said or shown at least every 57 days (7 s). The longest stretch without a decision is 72 s in the Jeddah demos and 127 s in too-late.
All 81 vote combinations are tested. Reload: the page closed mid-flight and opened again by Continue comes back on the same day with the same strips, twice in a row, once just before a pass.

## Frame times
Owner's machine (120 Hz screen, so times come in steps of 8.3 ms), `sky.mjs --pace` through `turn.sh measure`.

| View | Quality, size | Median | p95 | Worst |
|---|---|---|---|---|
| Kp 9 storm | High, 1440x900 | 8.3 ms | 16.7 | 17 to 42 |
| Kp 7 storm | High, 1440x900 | 8.3 ms | 16.7 | 33 |
| Sahara, Jeddah, Angola, straight down | High, 1440x900 | 8.3 to 8.4 ms | 16.7 | 17 to 25 |
| All of these | Low, 1440x900 | 8.3 ms | 8.4 | 10 |
| Kp 9 storm (before the last round) | Medium, 390x844 | 8.3 ms | 8.5 | 9 |

(Wave 2 figures. Wave 3 on a quiet machine: 8.3 ms, 95th 8.5; see `HANDOFF.md`.) High sits exactly on the 16.7 ms budget, with no room to spare: about one frame in twenty takes two steps of the screen. It was 25 ms in a storm. What helped: the aurora is drawn at half size (`Aurora.tsx`), and deep in the night the Earth shader takes fewer steps through cloud and air.

Measured again on the joined build with nothing else running, High, 1440x900: 8.4 / 16.7. The new clouds keep the budget.

## Weak or not checked
- `fell-early` (down before the flood) was replaced after the browser run by a design that really falls early; it is played only in the simulated test.
- Land is as sharp as NASA's map (5 to 10 km a dot); over the Sahara it stays soft, and the real cloud map is clear there. No cloud was invented.
- Chrome sometimes logs `glGetProgramiv: Program object expected` in orbit. Nothing visible follows; the cause was not found.

## Arabic to check
`height.burning` "على ارتفاع {x} كم، وهو يحترق"; `end.call_1` "أنا منخفض جدًا الآن. ما زلت أرسل."; `finder.frame` "تتحرك الأرض بسرعتها الحقيقية، ثم يثبت القمر على الهدف.".
`plan.tip_up` "ارفع الحلقة. من مكان أعلى ترى الكاميرا شريطًا أعرض."; `plan.tip_camera` "توجيهًا أفضل"; `plan.there` "ما زال في المدار يوم {date}" for a future date.
