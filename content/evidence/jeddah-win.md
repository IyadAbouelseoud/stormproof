# Winning Jeddah (December 2026)

Measured by `SWEEP=1 npx vitest run test/win-share.test.ts` in `engine/`: every 6U design, orbit, rocket and launch month.
Legal = every check before launch passes and it comes down within five years in at least half of its launches: 1,459,734 of 19,265,040.

| | Before | With the v2 rules |
|---|---|---|
| Designs that win at least one launch luck | 3.61 % | 3.76 % |
| Win at least half of their launches | none (best 29 %) | 729 = 0.050 % |
| Radar designs that can win | none: revisit always missed | 2,261 = 0.155 % |
| Best design | 29 %, optical, by luck of the cloud | 63 %, radar on 51.6 deg |
| The first design on the table | about 28 %, by luck | never |

**What blocked it.** The revisit goal (5 days). It used one swath formula for every orbit, so the 51.6 deg path gained nothing,
and it halved nothing for radar although the event looks already did. Precise pointing would fix the revisit, but with the radar it is over the budget and the volume.

**What changed.** `rules: 2` on a design: the revisit counts how often the tilt really crosses the latitude (`crossingGain`: 1.26 at Jeddah,
1.23 in Angola, within 3 % of propagated passes) and radar's night looks. A design without the field gives the old bytes.

**The recipe.** 6U, radar camera, medium panels, small battery, fast radio, basic computer, standard pointing, small tank; Electron, 51.6 deg,
about 510 km, launched in the first half of 2021; 1,827,000 of 1,900,000 USD. It wins 63 % of launches. The other 37 % are the slip and the hour of the pass.
The same satellite over the poles wins at most 50 %.

**Small frames.** The smallest set of seven parts needs 3.35 U with the slow radio and 3.1 U even with no tank. No 1U or 3U can pass the volume check, so the bench no longer offers them.

**Challenges, share of legal designs that solve each:** under-the-storm 0.080 %, long-watch 0.374 %, one-shot 0.287 %, through-the-cloud 0.041 %.
