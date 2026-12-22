# 5. Orbit

Make the flight something the player lives through.

Make visuals look better.

## Why
The whole idea of the game happens here: the plan drawn in a pale line, the real Sun pulling the satellite below it, and a crew making calls while it does. Today it is a chart with a play button.

## Read
`AGENTS.md`, `docs/GAME.md` (Plan, Fly, Rules in orbit), `docs/ART.md`, `docs/ARCHITECTURE.md`, `docs/SCIENCE.md`, `docs/handoff/{stage,engine}.md`. You own the Orbit row. Work on `v2-orbit`, cut from `v2` after Stage and Engine are merged.

## Make
**The sky.** The Earth from orbit: the month's Blue Marble, night lights on the dark side only, sea glint, clouds with shadow, an atmosphere that glows at the limb and reddens at the terminator, real stars when the eye could see them. The Sun carries NASA's picture for the date. Aurora in the right place for the day's Kp. This is the most beautiful thing in the game and it should stop people.

**Planning.** The glass table in the control room (the room itself comes from the Story lane; use Stage's blockout until it does). Take the orbit ring and pull it. Feel the air thicken as it drops. Slide the launch date through the Sun's years. Pick the rocket and see at once what it can and cannot reach. The promise, in days, from the 2019 forecast.

**The flight.**
- Three ways of looking: close by the satellite, the orbit from outside with the ghost and the gap, and straight down at the target.
- Time that runs fast, slows by itself for what matters, and is always the player's to stop.
- A strip: the target comes up, the satellite swings, the player takes it. Framing is feel and never changes the result.
- Send it or hold it. Make the player want that third strip.
- A storm: the Sun's picture the days before, the alert, the aurora reaching down, the radio breaking up, what is on board, the call, and later what the call cost. A storm with nothing at stake still passes through the sky without stopping play.
- The slow loss. By the second year the player should notice the ghost has pulled ahead before any number tells them.
- After 29 October 2026 the Sun is NASA's forecast, and the picture and the interface change to say so.

**Two missions.** `docs/GAME.md`, "Two missions", says how they differ. Angola is the long watch: the same river through dry and green seasons. Jeddah is the countdown: "before" pictures of the city, the date coming closer, NASA's rain estimates building, then the few passes the engine gives, under cloud or through it. Give that day the best direction in the flight, and keep it quiet. The passes in the flood window come from `eventReplay` and nowhere else.

**Four ways to play.** See `docs/GAME.md`. Cadet sees about three things at a time and still gets every warning; Engineer can open the telemetry and leave it open. In a crew the device stays on the table: Orbit plans with the Lead, Science takes and holds the strips, Orbit sends them, and a storm with something at stake is a vote by all four, for that storm. Make Science and Orbit disagree. No handover screens in flight, and the clock waits while people talk.

**The end.** The last weeks, the drag you can hear, the glow, wings going, the signal stopping mid-word. Or, when the design was right, a satellite still at work when the record runs out. Both deserve a held shot and silence.

Everything that moves is driven by `skyAt()` and the engine result. Where an effect is exaggerated to be seen, Engineer mode says so.

## How to work
Finish one continuous stretch first: a strip, a hold, a storm and its cost. Play it until it is good, then widen. The Earth, the planning table and the flight can be built side by side. The npm package `@takram/three-atmosphere` may save time on the atmosphere; its notes describe views from space only partly and it fetches data from the network unless given local files, so give it a short trial against your own shader and keep the better one. Useful skills: `gamedev:shader-programming`, `gamedev:game-visuals`, `gamedev:game-ui-ux`, `gamedev:camera-systems`, `gamedev:game-feel`. Blender is scripts only (`docs/ARCHITECTURE.md`, "Working in Blender").

Judge it as `docs/ART.md` describes, with the `look-reviewer` agent.

## Done when
- A flight takes five to eight minutes and has no dead minute. Play all of these through: for Angola, the 480 km demo, a design that survives and a very short flight; for Jeddah, all three demos (optical that meets cloud, radar over budget, lean radar), and one that is not flying on the day.
- A new player can say what the Sun did and why their satellite came down when it did.
- After Jeddah they can say whether they were there, whether they could see, and why.
- All four ways to play finish both missions. In a crew, nobody goes two minutes without a decision, a vote or a reason to argue. Test the vote for every combination, ties and missing votes included.
- Every number and state matches the engine for the same day. Test that.
- The "take your time" setting, pause, keyboard, touch and reload mid-flight all work, in both languages.
- Budgets hold with a storm on screen, and `docs/handoff/orbit.md` is written.

Check and finish as `docs/CHECKS.md` says, without stopping to ask.
