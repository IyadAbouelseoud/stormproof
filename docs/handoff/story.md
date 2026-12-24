Status: done

# Story: title, briefing, debrief, black box, crew, control room

**One idea.** The evening begins at a board and ends at a wall. Everything the player is told is a sheet of paper pinned to one of them. The forecast wrote the first sheet in blue; the Sun writes the last one in black.

## What is there
- **Title.** Start asks two things on one sheet, one tap each: how many are playing (1 to 4) and how much to explain. A scripted player stands at the bench 28 seconds after a cold start, on a busy machine.
- **Briefing.** Two missions and four challenges on the hall's board. Taking one up brings its own pictures and things. Each NASA photograph carries its date and one handwritten word: dry, after the rains, green again, the day of the flood. From the second flight the sheet remembers the best one.
- **Debrief.** The flight runs again on the table, one sentence in three beats, then the sheets go up on the wall. Jeddah first answers "were we there, could we see", with NASA's picture of that day (all cloud) beside the same ground one day later, the city ringed on both. One change, found by flying the alternatives under the same Sun, and one button that flies it.
- **Black box.** What the crew knows, then the flights in the order flown on one blue thread. Places for flights still to come are kept with white cord, up to four; from the fifth flight the newest hangs first. Any flight can be flown again or shared by code.
- **Crew.** Two, three or four people on one device; five handovers before launch for four people.

## How it is built
- `hud/paper.tsx`: a sheet is a mesh, its words are HTML projected onto it. `bare` leaves out the sheet, for words straight on the cork.
- `places/TableGlobe.tsx`, `lamp`: the debrief's globe is the same map as a painted ball under a lamp: light side, dark side, thin blue rim, a glint on the sea only. Planning keeps `Globe` and its air, which shows the 2019 forecast.
- `scenes/briefing/Hand.tsx`: the words on the photographs are pen strokes drawn from points, Latin letters only. Arabic stays in the interface face: no handwriting font is in the repo, and joined Arabic letters deserve a real hand.
- `scenes/planning/SunTrack.tsx`, `useFaces`: words on the table are canvas pictures, so they wait for both fonts. On a phone they are twice as large, and only the chosen rocket is named.
- `places/ControlRoom.tsx`, `WEAR`: scuffs, chips, cork grain, plaster joints and stains, drawn in the shader over the baked light. No new bake. It touches only materials that carry this room's light map.
- Words: `web/src/i18n/game/source/{story,debrief,stage}.txt`, then `node qa/play/text.mjs`. `docs/COPY.md` holds the one-word-for-one-thing table.
- Checks: `qa/play/story.mjs` makes one sheet of many scenes; `qa/play/story-ways.mjs` plays a whole mission with `players=2` and `flip=1` (changes Cadet and Engineer in every scene).

## Checked by playing
Whole missions, title to debrief and then the suggested change, by script, with no page errors and no outside requests. The first three on f04df0e, the two-player ones on 741f9c2: both are before the hangar's seven-part build. After it the coordinator's scripted full missions passed with 0 faults: the suggested change flown to a second debrief, and two runs with reloads.
- Angola, Cadet, alone, English 1440; the same in Arabic by touch at 390.
- Jeddah, Engineer, four people, Arabic, touch at 390: five handovers before launch. The button changed 500 km to 490 km and planning opened with it.
- Two people: Angola in English at 390, and Jeddah in Arabic at 1440, changing Cadet and Engineer at nearly every step: two handovers, nothing lost, no raw text keys.
- The only fault reported: planning's "Set by numbers" is 32 px high on a phone.
- Black box with one, two and three flights: only looked at, with made-up flights put into the wall.

Frame times: the coordinator measured the debrief at 8.4 ms (median, High) before the globe was lit by the lamp. On a busy computer afterwards the old and new builds, run in turns, both gave 16.6 to 16.7 ms (95th 25 to 33), so the new globe costs nothing that shows; the 95th wants one more reading when the computer is quiet.

## Weak or unverified
- No people have played it: "without asking whose turn it is" and "can say what to change" were checked by script and by eye only. Nobody has listened to the sound. No real phone, Safari or Firefox.
- On a phone the first radio line covers the last line of the briefing sheet for a few seconds.
- `engine-ar.json` still says ناسا in the disposal lines that planning and launch show; everywhere else it is NASA.

## Arabic to check
القرار عند {who} (who decides), بعد يوم واحد (one day later), خضرة من جديد (green again), لم تنطلق بعد (not flown yet), واصل beside آمن on the vote keys, انطلاق أم توقف (go or no-go).
