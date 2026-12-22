# 6. Story

Make the player care before the build and understand after the fall.

Make visuals look better.

## Why
The other lanes make the spectacle. You make it one evening with one crew: how the player is greeted, what they are asked to do, who is on the loop, and what they carry into the next flight. Without this it is a set of good scenes.

## Read
`AGENTS.md`, all of `docs/GAME.md`, `docs/ART.md`, `docs/COPY.md`, `docs/ARCHITECTURE.md`, `docs/handoff/stage.md`. You own the Story row. Work on `v2-story`, cut from `v2` after Stage is merged.

## Make
**Title and briefing.** The title is the live hall with one lamp on. Start, Continue, Black box, Settings. The briefing board carries the missions and challenges; the player reads a goal, a place and a danger in one breath, and the longer notes only if they want them. Angola and Jeddah each get their own welcome, props and danger, as `docs/GAME.md`, "Two missions", and `docs/ART.md` describe. Keep Jeddah's stated limits and its tone. Its current text says to stay alive "until the event, {lifetime_days} days later", which is only true for one launch date; fix that line. First-time choices are few, quick and changeable later.

**The control room.** Model it in Blender as `docs/ART.md` describes, with the table, the desks, the wall screen for the Sun and the wall of past flights. Give Orbit named places to mount the Earth table.

**The debrief.** One sentence first: promised, allowed, taken. Then the causes with their days, the pictures brought home, the storm calls and their cost, the disposal rule, score, stars and patch. One suggested change and one button that flies it. A Jeddah debrief opens with the flood instead: were we there, could we see, and NASA's picture of that day. A player whose satellite died should want to go again straight away.

**The black box.** Past flights as cards on the wall, their ghosts, and what this crew now knows: which years of the Sun, which storms, what each taught. Saved on the device, exported and restored by mission code, and still fine when storage is blocked.

**The crew.** `docs/GAME.md`, "Four ways to play", is the design; Stage has built the kit. You make it a good evening for four people: choosing seats and badges quickly, two or three players sharing four stations, names optional, handovers that take one tap and say something worth hearing, a debrief that tells who called what and makes them laugh. When a person holds a station, that voice on the loop steps back. Solo shows no trace of any of it.

**Cadet and Engineer.** You own the words for both depths across the whole game, with every lane's text. Read all of Cadet as someone who has never heard of a CubeSat, and all of Engineer as someone who builds them. Any Cadet term opens to its Engineer name and value. Replace "solar storm", which is wrong for these records.

**The loop, in words and sound.** Short calls from the stations with subtitles, written so they react to this flight. Music as `docs/ART.md` describes. Voice and music files may arrive in `assets/incoming/`; the game must be complete without them, and you can make sound yourself.

**Teaching.** No tutorial screen. The first build and flight teach by asking for one thing at a time, and stay quiet the second time.

**Words.** `docs/COPY.md` is the starting point. Read every line as something a tired, competent flight controller would say. Write the Arabic as Arabic, not as a translation. Use proper Arabic plurals. Keep the file current with lines from all lanes at the end of your work.

## How to work
Write the evening first: a page of what is said and shown from title to second flight, for a loss and for a win, for Angola and for Jeddah. Read it aloud. Then build. The control room, the debrief and the words can go side by side. Useful skills: `gamedev:game-ui-ux`, `gamedev:audio-design`, `gamedev:dialogue-systems`, `gamedev:save-systems`, `not-ai:not-ai`, `guidance:wcag`. Blender is scripts only (`docs/ARCHITECTURE.md`, "Working in Blender").

Judge the scenes as `docs/ART.md` describes, with the `look-reviewer` agent.

## Done when
- From a cold start, a new player is holding a part within ninety seconds and knows why.
- Neither mission's evening could be mistaken for the other's.
- After a lost flight, they can say what to change, and the button does it.
- The black box makes the third flight feel different from the first.
- Arabic place names are spelled one way everywhere: كونيني and فوندا. The scenario texts in `content/` still have كونه and فندا; change them. (كونه is also an ordinary word, "his being", so it misreads.)
- Every line exists in English and Arabic, fits at 390 px, and Arabic you are unsure of is listed in your note.
- Four people can play a whole mission on one laptop, and on one phone, without asking whose turn it is. So can two.
- Switching between Cadet and Engineer in the middle of any scene loses nothing and leaves no term untranslated.
- Budgets hold, and `docs/handoff/story.md` is written.

Check and finish as `docs/CHECKS.md` says, without stopping to ask.
