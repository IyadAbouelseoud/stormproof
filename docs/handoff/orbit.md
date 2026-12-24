Status: working
# Planning and orbit, wave 2

Missing for `done`: a flight with a new player, and one weak spot in frame time at High (below).

## What is there
- **Planning.** The glass table: pull the ring through the air, slide the launch month along the Sun's years, pick a rocket. The promise panel says only what the table does not, and a missed goal comes with what would help (tried in the engine at the rocket's highest orbit). On a phone the chosen rocket's name is in the panel.
- **The flight.** Three views, strips, send or hold, storms, the flood, the end. One strip of readings along the top (day, height, photo order); an Engineer has a small telemetry panel under it.
- **The sky.** One shader draws Earth, air, cloud and sea: `sky/earthShader.ts`, with the air in `air.ts` and the aurora in `Aurora.tsx`.

## How it is built
- `scenes/orbit/ops.ts` runs the flight, `World.tsx` shows it, `Hud.tsx` writes it. Everything is read from `skyAt()` and the engine's flight.
- Cloud and sea were mauve because a low Sun's red light met blue haze. The camera is now balanced for daylight when the Sun is high (`noon` in the shader); near dawn and dusk the red stays.
- The square grid over land came from the repeating noise block lying along the Earth's axes, worst near the equator at 0 and 90 degrees east. `TURN` tilts it.
- `node qa/play/orbit.mjs <design> play:1` plays a flight to its end and prints its length and the longest quiet; `keys:8` does it with the keyboard only. New designs: `short`, `fell-early`, `too-late`.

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

Cards were answered after about 2.5 s or less. At x1 in the simulated test, with 4 s a card (`ALL_FLIGHTS=1`): angola-fail 5.2 min, angola-fix 7.0, the Jeddah demos 7.8 to 8.0, too-late 6.4. Something is said or shown at least every 57 days (7 s). The longest stretch without a decision is 72 s in the Jeddah demos and 127 s in too-late.
All 81 vote combinations are tested. Reload: the page closed mid-flight and opened again by Continue comes back on the same day with the same strips, twice in a row, once just before a pass.

## Frame times, with a storm on screen
Owner's machine, `sky.mjs --pace`, other agents' builds may have been running.
| View | Quality, size | Median | p95 | Worst |
|---|---|---|---|---|
| Kp 7 storm | High, 1440x900 | 16.7 ms | 25.2 | 50 |
| Kp 9 storm | High, 1440x900 | 16.7 ms | 25.1 | 46 |
| Day | High, 1440x900 | 8.4 ms | 16.9 | 25 |
| Red Sea | High, 1440x900 | 8.6 ms | 16.9 | 19 |
| Kp 9 storm | Medium, 390x844 | 8.3 ms | 8.5 | 9 |
| Kp 9 storm | Medium, 1440x900 (before the last sky changes) | 8.3 ms | 8.5 | 10 |

With a storm on screen at High, the slowest one in twenty frames takes about 25 ms. The budget is 16.7 ms (p95): **missed at High in a storm**, just over by day, met at Medium. The clouds and the aurora sheets are the two costs to look at next.

## Weak or not checked
- `fell-early` (down before the flood) was replaced after the browser run by a design that really falls early; it is played only in the simulated test.
- Land is as sharp as NASA's map (5 to 10 km a dot); over the Sahara it stays soft, and the real cloud map is clear there. No cloud was invented.
- Chrome sometimes logs `glGetProgramiv: Program object expected` in orbit. Nothing visible follows; the cause was not found.
- No new player was asked whether they understood why the satellite fell.
- Not in these files: a direct link to planning says "Opening the hangar" (`hangar.wait.files`, hangar.txt); "ناسا" is still in `content/text/messages.json` (disposal rule).

## Arabic to check
`plan.tip_up` "ارفع الحلقة. من مكان أعلى ترى الكاميرا شريطًا أعرض."; `plan.tip_camera` "توجيهًا أفضل"; `plan.there` "ما زال في المدار يوم {date}" for a future date.
