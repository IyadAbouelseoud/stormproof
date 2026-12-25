# 7. Finish: take it all the way

Make visuals look better. Then make them better again.

Wave 2 made a complete game that looks good. Wave 3 makes one that people stop and stare at, play twice, and send to a friend. Iyad's words: "take it like 1,000 times better than what it is right now", "graphics, more live, more stuff", "visually the best", "the best final look for our wonderful game".

So this is not a tidy-up. You have the whole game, every file, and room to rebuild any scene that is only good. Do not settle for the smallest change that answers a point below. Ask what the best version of that moment looks like in a film or a big studio's game, and build as much of that as the machine can carry.

## Read
`AGENTS.md`, `HANDOFF.md`, `docs/GAME.md`, `docs/ART.md`, `docs/ARCHITECTURE.md`, `docs/CHECKS.md`, `docs/handoff/{hangar,launch,orbit,story}.md`. Then play one whole mission yourself and film it before you change anything. What you feel in that hour outranks the lists below.

Keep a copy of the wave 2 build and its captures as the "before". Port 3031 serves it from `qa/play/shots/site-lead`; leave that one alone and build your own with `sh qa/play/serve.sh finish 3032`. Every scene has to beat its "before" side by side, at a glance, without explanation.

## What is weak today
Seen on the finished wave 2 build. Start here.

| Where | What gives it away |
|---|---|
| Everywhere | Between actions the world holds still. The rooms wait for the player instead of living |
| Everywhere | High has no room left: the hangar costs 16.2 ms of 16.7. Nothing new fits until something is won back |
| Climb, 39 to 50 s | A rocket on an empty flat blue. No cloud layer, no depth, no sense of speed. At 49 s the trail breaks into dashes |
| Dawn at the pad | Grey, not dawn. No cloud catching first light, no glow growing on the horizon, sea hardly seen |
| Smoke | One brown-mauve. Near the flame it should burn, far from it be cold and blue |
| Pad through the window | Flat and foggy; the first sight of your rocket should be a gift |
| Hangar | Brown and dim round a beautiful satellite. The hall behind it says little |
| Planning | The globe is a bright toy with an outline glow; the words floating over the table read as a web page |
| Orbit | Clouds and burn-up are strong. Night side, sunrise and the Moon are not yet moments. Land is soft close up |
| Sound | Nobody has ever heard it. There is no voice at all: the loop is subtitles |
| Jeddah | No design can meet every goal. The player cannot win the mission closest to the owner's heart |
| 1U and 3U | Offered in the hangar, and can never fly |
| Challenges | Three, all Angola. `docs/GAME.md` promised one for Jeddah |
| Small faults | Radio line over the briefing sheet on a phone; radio and order lines crossing in orbit; "Skip to orbit" lying on the tower; about 12 s to a picture after a reload before the wings; the title stuttering while the hall loads; `glGetProgramiv` warning |

## Build
In this order, because each pays for the next. The ideas are a floor. Swap one for something better whenever you see it.

**1. Win back the frame.** Profile the hangar and title until you know where every millisecond goes (overdraw in the clean-tent curtains, shadow maps redrawn for things that did not move, the material shader, four-sample edges). Aim for 11 ms on High without a visible loss. Then spend it. Two ways to get far more beauty for nothing:
- **When the picture is still, let it get better.** Gather many slightly shifted frames into one: perfect edges, soft shadows, real depth of field. It lets go the moment anything moves.
- **A fourth quality, Ultra,** for strong computers, and resolution that adapts so that Medium and High never stutter.

**2. Light and picture.** One film from title to debrief. Consider light shafts in the hall's dust, a real depth of field on the bench, screen-space reflections on the wet pad and the glass table, motion blur in the climb, a lens that reacts to the raw Sun, richer grading per act. Rebake rooms where the light is dull. Give the hangar a warm and cold contrast and a hall worth looking into.

**3. The big moments.** `docs/ART.md` lists fourteen. Film each one, and rebuild it until it gives you the feeling its line describes. The launch gets the most: a sky with cloud decks lit from under the horizon, the rocket punching through them, vapour round the nose, an unbroken trail that twists in the wind and turns gold where the Sun first reaches it, the coast falling away below, camera and sound that shake with distance. Then the first sunrise in orbit, the night side with its cities and lightning, the Moon in its true place, the aurora seen from inside a storm.

**4. Life.** Every scene moves on its own, with nobody in it: dust in the lamp, a swaying cable, the crane creeping, a fan, tape drives, a kettle's steam, screens that show the engine's own data, rain or wind on the hall roof, gulls and sea at the pad, vapour off the tanks, frost falling, lightning in the clouds below, ships' lights. Things answer when touched. The rooms change as the night goes on, and remember earlier flights. Small surprises for someone who looks closely. No people, and nothing that pretends to be data.

**5. Sound.** Half of the realism, and unheard until now. You cannot listen, so measure: loudness, peaks, spectrum, what masks what, a spectrogram of the whole mission beside the picture. Mix it like a film: the roar arriving late and rolling, silence at engine cut-off, the hull ticking in the Sun, music that follows the story and lands on separation. Give the loop **voices**: short radio calls in English and Arabic from a speech model that runs on this computer and whose licence allows it, sounding like nobody in particular, made small and rough by the radio. If that cannot be had inside the rules, say so and leave the subtitles.

**6. More game.** Only what serves the five feelings in `docs/GAME.md`.
- **Jeddah can be won.** Find an additive way (a new part, orbit or operation, real or labelled game-balanced) that makes full success hard and possible, and is a real trade against something. Prove it by flying every design through the engine. Old missions stay byte-identical.
- **1U and 3U earn their place,** with parts or missions that suit them, or leave the hangar.
- **More reasons to come back:** at least two Jeddah challenges and more for Angola, each with one clear idea; a free flight into any month of the record; your best flights racing you as ghosts.
- **A camera of your own.** Pause anywhere, move, choose lens and light, save a picture. And a printed card of each flight worth sending to a friend, made on the device.
- A first five minutes that teach without a lesson, and a second flight that starts faster.

**7. One hand.** Walk the scenes in order and bring light, scale, type, sound and pace up to the best one. Build the long moves nobody could own: hall door to pad, separation to orbit, last signal to control room. The interface gets the same love as the world: how a panel arrives, how a number changes, how a key feels.

## Then finish it
- **Play** whole missions by the ordinary controls. Both missions, won and lost, every challenge, all eight ways to play. Be in turn a first-time Cadet, an Engineer who checks numbers, a crew of four, an Arabic player on a phone, someone with only a keyboard, someone with reduced motion. Fix what you find. The same design and decisions end the same in all four ways.
- **Hold up.** Budgets in `docs/ART.md` on High and Medium, measured on a quiet machine. Cold load on a slow line, reload anywhere, back button, lost graphics context, blocked storage, old `SP1-` codes. WCAG 2.2 AA. No outside requests, no console errors.
- **Tell the truth.** Every number traced to the engine or a source, every asset in a manifest, every new line in both languages in `docs/COPY.md`. README rewritten with credits, licence note, known limits and the one line on AI use; new captures; `DEMO.md` rewritten or retired.
- **Clear out.** `#classic`, old screens, models and scripts go once the new game covers them. First check each is in git and nothing still needs it. The live site runs the old version until release.

## How to work
**You lead and judge; subagents build.** Iyad's standing order: subagents are Opus 5.6 at **low** effort (`model: opus`, `effort: low`), and you stay high and review. Give each one a scene or a craft, the feeling to reach, the files it owns and what done looks like. No two edit the same file. You own shared files, joins and the final eye. Three or four at once is what this computer carries, with one Blender at a time.

**Look, really look.** Your sight is your best tool. For every scene: film it in motion, put it beside its "before", the pictures in `assets/incoming/gemini/`, and real photographs of the same thing. Name the worst fault, fix it, look again. Moving faults never show in one still, so use strips of frames. Zoom in on edges, hands-close surfaces and faces of the satellite. Then a fresh `look-reviewer`, who has not seen the code, says what gives it away. Go on past "good": a scene is done when the reviewer's list is taste and you would put its picture on the box.

**Use what is installed.** Open the skill before the work: `gamedev:threejs-materials-lighting`, `gamedev:shader-programming`, `gamedev:game-visuals`, `gamedev:game-feel`, `gamedev:camera-systems`, `gamedev:audio-design`, `gamedev:performance-optimization`, `gamedev:game-loop`, `gamedev:game-ui-ux`, `gamedev:web-game-playtest`, `impeccable:impeccable` and `frontend-design:frontend-design` for the interface, `guidance:wcag`, `code-review`, `security-review`, `superpowers:systematic-debugging`, `superpowers:verification-before-completion`. SoundCraft, MaterialCraft and PhotoCraft run on this computer: use them where a script falls short. Blender stays headless Python scripts. New packages are welcome under the rule in `AGENTS.md`. Nothing of the project goes to an outside service, and nothing that costs money.

**Keep going.** Say your plan in two sentences and start; a short update when a major part lands; no questions. Warnings in notes are things to check, not rules; the lines in `AGENTS.md` are rules. `v2` stays playable after every commit: small commits by explicit path, pushed often, so that a usage limit costs nothing. If one hits, carry on when it resets. Split slow checks and run them side by side; measure frame times only when nothing else uses the graphics chip, and do not trust a number taken beside other work.

When time is short, cut the number of new things, never the finish of one. A few astonishing scenes beside a grey one is a failure, and so is a list of features that each feel half made.

## Done when
- Side by side with wave 2, every scene is better at first glance, and a fresh reviewer who is not told which is which picks the new one each time.
- Stand still for ten seconds anywhere: something is alive.
- All fourteen moments have been filmed and give the feeling they are meant to.
- Jeddah and Angola can both be fully won, and both feel equally finished.
- Nothing the player can choose is a dead end.
- You played a whole mission twice in a row and wanted to. `docs/GAME.md`, "It has failed if", describes some other game.
- Engine, web and pipeline tests pass with the known limits stated, the budgets hold, and what does not is written down as it is.

Finish as `docs/CHECKS.md` says. Leave `v2` in a state that could go live as it is, with `docs/handoff/finish.md` and `HANDOFF.md` up to date. Then tell Iyad the game is finished: how to open it, before and after pictures of every scene, what is new, what is still weak or never checked by a person, what you decided for him, Arabic to check, and that saying "release" puts it on the live site. Do not merge into `main` yourself.
