Status: done

# Engine: decisions in orbit

A design that carries `ops` comes back with `result.operations`. A design without it gives the same bytes as before. Code: `engine/src/operations.ts` (rules), `engine/src/passes.ts` (propagation), types in `engine/src/contracts.ts`. The game reaches all of it through `web/src/engineAdapter.ts`.

## Play a flight
```ts
let r = simulate(withOperations({ ...design, mode: 'truth' }));   // at launch
let m = nextMoment(r, -1);
while (m) {
  // run the flight clock to m.at (fractional days since launch), stop, ask
  if (m.kind === 'strip') r = simulate(withStripDecision(r.design, m.id, 'hold'));      // or 'send'
  if (m.kind === 'storm') r = simulate(withStormDecision(r.design, m.id, 'safe-mode')); // or 'ride-out'
  m = nextMoment(r, m);            // null after 'end'
}
```
- Simulating again after a decision never changes an earlier day (tested in both missions). Keep the clock where it is.
- `flood-look` and `end` need no decision. `m.decided` marks what the player has already answered.
- A storm is a moment only when something is at stake. `opsMoments(r, { everyStorm: true })` lists them all.
- To change the standing order in flight use `withStandingOrder(design, result, fromDay, policy)`. It pins the storms already met; setting `ops.standingOrder` directly would judge them again.
- **Do not leak the answer.** Before a decision, the result already holds the outcome under the standing order (`reset`, `stripsLost`, later strips). Show it only after the player has chosen.

## Fields of `result.operations`
| Field | Meaning |
|---|---|
| `passes[]` | Every pass over the target, day and night. `usable` = daylight (or radar) and the power, energy and data checks pass. `minute` is UTC. `source: 'event'` = a flood look from `eventReplay`; no other pass exists on 24 to 26 November 2022 |
| `contacts[]` | Every radio contact over Funda: start `minute`, `durationMin` |
| `orders[]` | `kind` routine or flood; `phase` before or after (Jeddah routine orders only); `opensDay`; `closedDay` (null = still open at the end, or never opened); `strips`; `stripsHome`; `status`; `stars` 0 to 3; `why` in one line |
| `orders[].strips[]` | `status`: home, on-board (the record ended first), lost (storm, or fell with her), missed (safe mode or cloud), not-reached. `action` is what happened, `decided` whether the player chose it, `lostToStormId`, `homeDay`, `why` |
| `storms[]` | Every alert (Kp 7 or more). `stripsAtRisk`: on board as the day begins. `passAtStake`: the pass id lost in safe mode. `stops`: either of the two. `policy`, `decided`, `reset`, `stripsLost`, `dataLostMB` (everyday data, usually 0 because the fast radio empties the memory daily) |
| `commands[]` | One answer per decision: accepted, missed (never came up) or refused (unknown, or the last strip told to hold), with `reason` |
| `totals` | `stripsHome`, `stripsLost`, `stars`, `maxStars`, `ordersFilled` |
| `contactCheck` | The comms gauge's minutes a day beside the propagated ones |

Ids: `o3`, `o3-s2`, `p-<day>-<minute>`, `flood-1`, `c-<day>-<minute>`, storms keep NASA's DONKI id.

## Rules
- **Orders.** Angola: 6, spread evenly over 1,095 days. Jeddah: `o1` to `o5` from launch to the flood, `o6` the flood, `o7` to `o9` over the two years after it. An order closes when the next one opens.
- **Strips.** Up to 3 per order, on usable passes at least 21 days apart. Send = the order closes and everything on board leaves at the next contact. Hold = wait. The last one sends by itself. A missed strip is not retaken.
- **A day** runs in this order: storms, on what was on board overnight; then passes and contacts by the minute. A picture taken on a storm day is not hit by that day's storm.
- **Reset draw**: seed and storm id only, 1 in 5. Two storms on 8 September 2017 are answered and drawn separately; if either is in safe mode the camera is off that day.
- **Flood.** Looks come from `eventReplay`, up to 3 strips, often 1 or 0. Stars: 3 for a useful look on the day, 2 the next day, 1 the day after. Launched after the flood or slipped past it: status `never`, `why.key` `ops.order.flood_late`, and five routine orders over 365 days (6 orders in all). Fell before it: `ops.order.flood_fell`.
- Decisions never change lifetime, density, gauges or the score formula. A storm answer can change the data delivered, as today's team vote does.
- Crew names, Cadet and Engineer change nothing (tested).

## Codes
`SP2-` carries the plan, leaves player names out and has a checksum. `SP1-` is unchanged, names included. A broken code throws `mission code: …`; the adapter's `decodeMission` returns null.

## Worked examples (standing order ride-out, no decisions)
**Angola, `angola-fix`** (seed 20230415). Slips to 15 May 2023, flies 1,313 days, score 95. 316 passes, 160 usable, 2,984 contacts. All 6 orders filled, 18 of 18 stars. Order 2 opens on day 183; strips on days 185, 212 and 234; all three come down on day 234. On day 200 (1 December 2023, Kp 7) `o2-s1` is on board, so the clock stops at 200.000; this seed gets away with it. 21 storm alerts, 5 stop the clock.

**Jeddah radar, `lean-radar-recovery`** (seed 1). Slips to 1 November 2021, flies 1,394 days, score 80. 329 passes, all usable. The flood is day 388: `flood-1` at 19:53 UTC, radar sees through the cloud, home the same day, 3 stars. 22 strips home, 3 wiped by resets on days 160, 900 and 922, 24 of 27 stars.

**Jeddah optical, `optical-fails`**, same launch: `flood-1` at 07:53 UTC on 24 November meets storm cloud (`event.optical_cloud`); strip missed, order `empty`, 0 stars. The flight goes on for 1,006 days.

## Measured (`BALANCE=1 npx vitest run test/balance.test.ts` in `engine/`)
Storms with something at stake per flight, seeds varied: Angola 5.5 on average, 98% of flights 2 or more; Jeddah 2.6, all 2 or more. A player who holds and uses safe mode when strips are on board brings home 0 to 2.2 more strips than one who rides everything out; one who sends every strip at once gets about a third of the stars.

Speed: a 1,394-day mission with a plan takes about 15 ms, an 8,506-day one about 100 ms.

Against the table in `docs/GAME.md`: alerts (14 to 21), contacts (2.2 to 2.3 a day), contact minutes (11.3 to 12.6) and the gauge gap agree. Target passes do not: one every 1.9 to 8.1 days, longest gap 11 to 108, where the table says 1.5 to 4.3 and 9 to 71. A 5-second walk of the same orbit and the game's own revisit formula both agree with the new numbers. The likely cause is that the table took the camera's full swath to each side of the track instead of half; I could not check, because its script was not kept.

## Adapter
`skyAt`, `opsMoments`, `operationsOf`, `nextMoment`, `withOperations`, `withStormDecision`, `withStripDecision`, `withStandingOrder`, `planSunMonths`, `planDensityAt`, `fixtureFlight(scenarioId)`; `CONSTANTS` gains `resetChancePct`, `stripsPerOrder`, `stripSpacingDays`. In `skyAt`, the ghost is compared by day of flight, so a slip does not shift it; `f107` is adjusted to 1 AU like the planning strip; `kp` is null in forecast time.

## Known gaps
- The comms gauge reads 15 to 28% above the propagated contacts because it repeats one fixed day. Left alone (frozen). Engineer mode should say so with `contactCheck`.
- Safe mode costs little when no pass is due: one day of everyday imaging. The real dilemma, strips on board and a pass the same day, is rare.
- Seed 1, the Jeddah starting design's, is unlucky: 16 of the 43 recorded alerts reset it, against 8.6 expected. Over 2,000 seeds the rate is 20.1%. Give a new player's flight its own seed.
- No cloud is modelled for routine orders, only for the flood days.
- The orbit's place at launch is illustrative: the 10:30 orbit starts at its node at midnight UTC on launch day.
- The replay fixes only the day of a flood look; its minute comes from the orbit's local time.
- Uncertain Arabic: "شريط" for strip in `ops.pass.light`, "صورة" everywhere else; "سقط" for coming down; "سيول" for the flood.
