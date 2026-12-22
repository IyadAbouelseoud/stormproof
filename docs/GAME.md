# STORMPROOF: the game

What the game is and why each part exists. Written 22 December 2026; it replaces the old rebuild brief as the design source. Look and sound: `docs/ART.md`. Code shape: `docs/ARCHITECTURE.md`. Physics: `docs/SCIENCE.md`. Words: `docs/COPY.md`.

## In one sentence
You build a small satellite by hand, launch it on a forecast, and then the real Sun, day by day from NASA's own record, decides how long it lives.

## What the player should feel
1. **It is mine.** I bolted it together. I know what is inside.
2. **I made a promise.** The forecast says 1,219 days, and I signed for it.
3. **It is really up there.** I watched it leave the ground and let go of it myself.
4. **The Sun is not reading my plan.** The satellite sinks below the path the forecast drew for it, and I can see why.
5. **I know what to change.** The next flight is a decision, not a retry.

If a feature serves none of these, it does not belong in the game.

## One place, one night
The whole game happens at one fictional coastal launch site, over one night, as one continuous place.

| Act | Place | Hour | Sun |
|---|---|---|---|
| Title, briefing | Integration hall, one lamp on | Deep night | Absent. Only a picture of it on a wall screen |
| Build | The bench in the same hall, work lights up | Night | Absent |
| Plan | Control room, behind the hall's window | Before dawn | The real picture for your chosen date, on the wall |
| Launch | The hall door opens onto the pad | Dawn | A glow behind the rocket, then the raw Sun when the fairing opens |
| Fly | Orbit | Day and night, 15 times a day | Everywhere. It is the antagonist |
| Debrief | Control room, screens low | Night again | On the wall, as it looked the day you lost her |

The Sun being missing for the first half is deliberate. Its colour is held back too (see `docs/ART.md`), so when the fairing opens the player meets the thing the game is about.

The satellite links every scene. It is the same object, with the parts the player fitted, from the bench to re-entry.

## The loop
First flight 12 to 18 minutes. A second flight 5 to 7, because travel and explanations shorten once seen.

**Title → Briefing → Build → Plan → Launch → Fly → Debrief → change one thing → Launch…**

### 1. Title and briefing
- The title is the live hall, not a picture. Start walks the camera to the briefing board on the wall.
- Mission cards pinned to the board: Angola drought watch, Jeddah flood watch, three challenges. Picking one lights it and gives the goals in one breath.
- Cadet or Engineer, solo or crew of four, language and sound are asked once and can be changed any time.

### 2. Build
- A real bench with real parts. Pick a part from the rack, carry it, seat it, hear it latch. Parts look, move and sound like equipment with weight.
- Every fitted part answers straight away: what it fixed, what it broke, in the engine's numbers.
- A power-on test ends the build. Wings swing out, lights come up, the wheel spins. The player sees it alive before it leaves.
- Drag, tap-tap and keyboard all work. Undo is free. The rules in `content/assembly/RULES.md` stand.

### 3. Plan
- A table-sized Earth. Drag the orbit ring up and down and see the air get thinner. Choose the rocket. Choose the launch date along eleven years of Sun.
- **Before the first flight of a mission the player sees the 2019 forecast only.** The game says "the forecast promises N days" and never hints at the truth. Dates already flown show the real Sun afterwards. This is what makes "plan with the forecast, fly with the truth" something that happens to the player.
- The forecast's faults are not hidden rules: the planning screen says it is a forecast made in 2019.

### 4. Launch
- Go or no-go. The stations report in, each naming something true about this design (mass against rocket capacity, power margin, disposal rule). In a crew, each player gives their own go.
- Commit. After this the design is locked, and the game says so.
- **The slip.** The engine may delay the launch by up to 12 months. When it does, the calendar runs forward in front of the player and the Sun on the wall changes to the new date.
- Rollout, dawn, ignition, liftoff, ascent, staging, fairing, sunlight. About 60 to 75 seconds, skippable, short version on later flights.
- The player does the last two things by hand: **release** the satellite, then **open the wings**.
- No invented telemetry. The sequence is an illustration, the numbers on screen are the design's.

### 5. Fly
This is the heart, and it is played, not watched. See "Rules in orbit".
- Time runs fast and slows by itself when something needs the player. Speed and pause are always theirs.
- A pale **ghost satellite** flies where the forecast said ours would be. The gap between the two is the story.
- Real storms arrive on their real dates. The Sun in the sky is NASA's picture of that day's Sun.
- The end is a scene, whichever end it is: the last orbits, heating, the signal stopping; or a satellite still working when the record runs out.

### 6. Debrief and the black box
- One line first: what the forecast promised, what the Sun allowed, how many days it took.
- Then the causes in order, with days attached; the pictures the player brought home; the storm calls and what each one cost.
- One suggested change, found by the engine, and one button to fly it.
- **The black box** is what carries over. It is a wall of what this crew has learned: dates of Sun they have lived through, storms met, the ghost of every past flight. Knowledge is the progression. There is no currency and nothing to unlock with grinding.

## Rules in orbit
The engine computes orbit, power and data as it does today. The player adds decisions on top.

**Measured on 22 December 2026** with the shipped engine and data, 12 demo and challenge designs, continuous propagation at 30 s steps:

| What | Result |
|---|---|
| Storm alerts (Kp 7 or more) in one flight | 14 to 21 |
| Storm records that share a day, whole record | 1 pair |
| Ground contacts over Funda | 2.2 to 2.4 a day (0 to 4 on any one day) |
| Contact time | 11 to 13 minutes a day; the current gauge's fixed-day estimate says 14.5 to 15, so it reads 15 to 28% high |
| Passes over the target | One every 1.9 to 8.1 days on average, longest gap 11 to 108 days (corrected 23 December: `engine/src/passes.ts`, checked against a 5-second walk of the orbit). About half are in daylight, judged from the Sun's position |

So the orbit gives hundreds of passes and thousands of contacts. The player must never be asked to press through them. They get the few that matter:

1. **Routine work is automatic.** Everyday imaging and downlink follow the existing engine rules.
2. **Photo orders.** For Angola the customer sends 6 orders, spread evenly over the 1,095 days the mission requires. For Jeddah there are 9: five spread from launch to the flood, the flood itself, then three over the two years after it, as the city recovers. A satellite that dies early leaves orders nobody will ever fill.
3. **An order is up to three strips**, on usable passes at least 21 days apart, because the customer wants to see change. Optical cameras need daylight; radar does not. The flood order is different: see "Two missions".
4. **After each strip, choose: send it home, or hold on for the next.** Sending closes the order with the strips you have. Holding keeps them on board, where a storm can wipe them.
5. **Storms.** Ride it out: the camera keeps working, with the engine's 1 in 5 chance of a computer reset that wipes the memory. Safe mode: the camera is off that day and the memory is safe. The panel shows exactly what is on board and whether a pass falls that day.
6. **A storm stops the clock only when something is at stake** (strips on board, or an open order's pass that day). Otherwise the standing order applies, the storm still plays out in the sky, and it goes in the log. The player can stop for any storm if they want to.
7. **The Sun can be read.** NASA's daily picture shows active regions growing. A player who looks at it before holding a third strip is playing well.
8. **Score does not change.** Strips earn stars and medals and fill the debrief. The five or six requirements and the score formula stay as they are.
9. **Never a clock without a way out.** Any timed moment has a "take your time" setting that waits for the player, with the same result available.

Decisions never change how long the satellite lives or the density of the air. Only design, date and the Sun do. The numbers of orders and strips and the 21 days are game-balanced, chosen by measuring how often a storm finds something at stake (`engine/test/balance.test.ts`): 5.5 times in an average Angola flight, 2.6 in Jeddah. The three later Jeddah orders are there because the record holds only 3 storm alerts in all of 2021 and 2022.

A filled order pays out with a real NASA picture of the target area, captioned with that picture's own date. It is never presented as the photo the player's satellite took.

## Two missions, two different games
Both missions get the full treatment: their own briefing, props, orders, voices, ending and debrief. Neither is a reskin of the other. The three challenges are Angola missions; the Engine lane adds at least one for Jeddah.

| | Watch the Cunene (Angola) | Jeddah After Rain |
|---|---|---|
| The question | Can you last? | Can you be there, and see? |
| The enemy | The Sun, slowly | One date, 24 November 2022, and the cloud over it |
| Shape | A long watch: three years of a changing river region | A countdown to a day the player already knows, then two days that matter |
| Goals | Five: revisit, detail, data, lifetime, cost | The same five, plus a useful look within 2 days of the flood |
| Budget | 1.5 million USD | 1.9 million USD |
| Camera choice | Three optical cameras | The same three, and a radar design study that sees through cloud but strains budget, volume and power |
| Launch date | Which years of Sun do I fly through? | Early enough to survive a slip and be flying on the day, late enough not to have fallen |
| Orders | Six across the seasons | Five "before" pictures of the city and its valleys, the flood, then three after it |
| Lost when | The satellite falls before the watch is done | It fell too early, launched too late, had no pass, or met cloud |
| Real pictures | Cunene and Namibe through the seasons | Jeddah each day from 23 to 27 November 2022, and NASA's rain estimates through the flood day |
| Teaches | The Sun sets the length of a mission | The Sun decides whether you are there. Cloud decides whether you see |

**The flood, in play.** Time slows as the date comes near. The rain arrives as NASA's estimate, building over the city. Then the passes the engine gives, one by one. An optical camera looks down and finds cloud, or a gap the next day. Radar gets its look whatever the sky does. After the window closes the flight carries on to its own end.

- **The engine already decides the flood passes** (`eventReplay`), and they are scored. During the flood window those are the only passes. The new day-to-day passes stop before it and start again after it, so the player never sees two schedules for the same day.
- What an optical camera would have met is shown with NASA's real picture of that day. **We have no real radar picture, so we never show one as real.** The radar look is shown as the pass and the engine's verdict.
- In both missions the pictures come down at Funda, because that is the station the engine models.
- Rain caused the flood, not the Sun. One small satellite cannot warn of a flood that lasts hours. Both are said plainly.
- **This was a real disaster in a real city, the one where this project began.** The tone is quiet and factual. No flood is modelled or shown as spectacle, nobody is in trouble on screen, and the player is never scored on harm.

## Four ways to play
Two choices, made separately: how much the game explains (Cadet or Engineer) and who is playing (solo or crew). All four combinations play both missions from start to finish. None of them changes physics, targets, prices, luck or score: the same design with the same decisions ends the same way in all four.

### Cadet and Engineer
Cadet is where everyone starts. Either can be chosen at any moment, in any scene, without losing anything or restarting. A crew shares one setting.

| | Cadet | Engineer |
|---|---|---|
| Words | "Air thickness", "smallest thing you can see", "storm strength 7 of 9" | Neutral density, GSD, Kp 7, with units |
| Build | What this part fixes and what it costs you, in a sentence. The next useful thing glows softly | Mass, power, energy, volume and margins against the 35% rule, live |
| Plan | A thick-to-thin band of air and a promise in days | Density at altitude, F10.7 and Ap, period, eclipse, disposal rules |
| Launch | Each station's answer in plain words | The same answer with its value and limit |
| Fly | Higher, lower, fine, in danger. Close to three things on screen | A telemetry panel: altitude, density ratio, contact minutes, memory, orbit count |
| Storm | "One in five chance we lose these photos" | The same odds, tagged game-balanced, with Kp and the storm's record |
| Debrief | What happened, in three sentences | The full cause chain, plan against truth day by day, the source of each number |
| Help | Offered when the player hesitates, then stays quiet | On request |

- **Cadet is not a lesser game.** Every decision, every warning and every fact that can change the outcome is in both. Cadet never hides a danger to keep things simple.
- **Engineer is not a wall of numbers.** The scene stays the same; the depth is in instruments the player opens and can leave open.
- The step from one to the other is part of the fun: any Cadet term can be opened to show the Engineer name and value behind it.
- A geomagnetic storm is called that in Engineer and "a storm in Earth's magnetic field" in Cadet. "Solar storm", which today's game uses, goes.

### Solo
One player runs every station and never sees crew interface: no handovers, no votes, no station tags. The other stations are voices on the loop, so the player is alone at the controls and not alone in the room.

### Crew of four
Four people, one device, no accounts and no network. The four stations are real places in the control room and on the bench, each with its own badge.

| Station | Decides | Has to talk to |
|---|---|---|
| **Systems Lead** | The mission; signing off the build; the final go; the standing order for storms; the tie; the one change for the next flight | Everybody. The budget is theirs to defend |
| **Science** | The camera; when to take a strip; whether to hold for another | Orbit, who has to send it. Power, who has to feed the camera |
| **Power and Spacecraft** | Frame, panels, battery, computer, pointing, fuel; the power-on test; opening the wings in orbit | Science, whose camera wants everything |
| **Orbit and Comms** | Orbit, rocket, launch date; the radio; sending to the ground; releasing the satellite | The Lead, about cost and the disposal rule |

- **Every station has something to do in every act**, in both missions. The tension is built in: Science wants to hold the strips, Orbit wants to send them home. If they cannot agree, the Lead settles it.
- **Everyone can see everything.** Anyone may look, point and argue. Only the owner's hand works the control, and a control that belongs to someone else says whose it is.
- **Pass the device only between acts or when the bench changes hands**, at most five times before launch. The handover names the player and their job, keeps the satellite in view and takes one tap.
- **In flight the device stays on the table.** No handover screens. A call comes up with the station's badge and name, and that player reaches in. On a phone the same call says who to pass it to, without covering the scene.
- **A storm with something at stake is a vote.** Four votes, open on the table. The majority decides, the Lead's vote breaks a tie, and if the Lead has not voted a tie means ride it out. This is today's rule, unchanged. It is taken per storm now, not once for the whole flight.
- **On a timed moment** the crew always gets the time it needs to talk; the clock waits for the vote.
- **Two or three can play.** One person takes more than one station, and still votes once for each.
- Names are optional and stay on the device. They do not go into a mission code people share. Today's codes do carry them; old codes still open.
- The debrief shows who called what, as a story to laugh about and not a blame list. The black box remembers the crew.

## Approaches considered
| Approach | Good | Why not, or why |
|---|---|---|
| Restyle the current seven screens with better 3D inside them | Cheapest | Still a website with a 3D box. This is what we have now |
| Move to Unity, Unreal or Godot | Stronger renderer | Loses the instant web link, the tested engine adapter, Arabic layout and offline build |
| **One continuous 3D world in the existing web stack, engine untouched** | Keeps every tested number and the web link; the world itself becomes the interface | **Chosen.** Needs strict loading and performance budgets |

## Not in the game
Phone sync, accounts, network multiplayer, chatbots, live API calls, a temperature gauge, attitude effects on power, a draining battery, fire from the Sun reaching the Earth, invented flight telemetry, currencies, grinding.

## It has failed if
- It looks good in a screenshot and the player is bored or lost by minute four.
- A number on screen is not from the engine or a cited source.
- The player cannot say, after one flight, what the Sun did to them.
- The rooms look like they come from different games.
- Jeddah feels like Angola with the names changed.
- A Cadet misses something that mattered, or an Engineer cannot find a value.
- One person in a crew of four spends the evening watching.
