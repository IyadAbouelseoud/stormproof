/**
 * How often does a storm find strips on board? (docs/GAME.md, "Rules in orbit"; numbers in docs/handoff/engine.md)
 * The demo and challenge designs of both missions, four seeds each (the seed moves the launch slip and the resets), and three players:
 *   sensible: holds every strip, safe mode only when strips are on board;
 *   careless: holds every strip, rides every storm out;
 *   cautious: sends every strip home at once.
 * `BALANCE=1 npx vitest run test/balance.test.ts` prints the table.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MissionDesign, OperationsResult, SimResult, StripAction } from '../src/contracts';
import { simulate } from '../src/flight';
import { decodeMission } from '../src/mission-code';
import { withOperations, withStormDecision } from '../src/operations';
import { realEngineData } from './helpers/content';

declare const process: { env: Record<string, string | undefined>; stdout: { write(s: string): void } };
const data = realEngineData();
const json = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../../content/demo/${p}`, import.meta.url), 'utf8')) as T;
type Demo = { missions: { id: string; code: string }[] };
type Quest = { id: string; start: string; solution: string; rule: { maxAltitudeKm?: number } };
const codes: [string, string][] = [
  ...json<Demo>('jeddah-demo.json').missions.map((m): [string, string] => [m.id, m.code]),
  ...json<Demo>('angola-demo.json').missions.map((m): [string, string] => [m.id, m.code]),
  ...Object.values(json<{ challenges: Quest[]; jeddah: Quest[] }>('challenges.json')).filter((x) => Array.isArray(x)).flat()
    // A challenge flown under a ceiling is over in weeks by design, so it is not one of the typical flights this measures.
    .filter((c) => !c.rule.maxAltitudeKm)
    .flatMap((c): [string, string][] => [[`${c.id} start`, c.start], [`${c.id} solution`, c.solution]]),
];
const ops = (r: SimResult): OperationsResult => r.operations!;
const careless = (d: MissionDesign): SimResult => simulate(withOperations(d, 'ride-out'), data);
function sensible(d: MissionDesign): SimResult {
  let r = careless(d);
  for (const s of ops(r).storms.map((q) => q.id)) if (ops(r).storms.find((q) => q.id === s)!.stripsAtRisk.length) r = simulate(withStormDecision(r.design, s, 'safe-mode'), data);
  return r;
}
const cautious = (d: MissionDesign): SimResult => {
  const strips: Record<string, StripAction> = {};
  for (let o = 1; o <= 9; o++) for (let s = 1; s <= 2; s++) strips[`o${o}-s${s}`] = 'send';
  return simulate({ ...d, ops: { standingOrder: 'ride-out', strips } }, data);
};
const mean = (xs: number[]): number => Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10;

describe('storm calls matter', () => {
  it('a typical flight has at least two storms with strips on board', () => {
    const rows: string[] = [];
    const found: Record<string, number[]> = {};
    const saved: number[] = [];
    for (const [id, code] of codes) {
      const d = decodeMission(code);
      const fl = [d.seed, 11, 222, 3333].map((seed) => ({ ...d, seed }));
      const [a, b, c] = [fl.map(sensible), fl.map(careless), fl.map(cautious)];
      const at = (r: SimResult): number => ops(r).storms.filter((s) => s.stripsAtRisk.length > 0).length;
      const home = (rs: SimResult[]): number => mean(rs.map((r) => ops(r).totals.stripsHome));
      (found[d.scenarioId] ??= []).push(...b.map(at));
      saved.push(home(a) - home(b));
      rows.push(`${id.padEnd(26)} life ${b[0]!.lifetimeDays}  alerts ${ops(b[0]!).storms.length}  strips on board: sensible ${mean(a.map(at))} careless ${mean(b.map(at))} cautious ${mean(c.map(at))}  home: ${home(a)} / ${home(b)} / ${home(c)}  lost careless ${mean(b.map((r) => ops(r).totals.stripsLost))}  contacts min/day ${ops(b[0]!).contactCheck.propagatedMinPerDay} (gauge ${ops(b[0]!).contactCheck.gaugeMinPerDay})`);
    }
    if (process.env.BALANCE) process.stdout.write(rows.join('\n') + '\n');
    for (const [id, n] of Object.entries(found)) {
      expect(mean(n), id).toBeGreaterThanOrEqual(2);
      expect(n.filter((x) => x >= 2).length / n.length, id).toBeGreaterThan(0.75);
    }
    expect(mean(saved)).toBeGreaterThan(0); // the sensible player brings more home
  }, 60_000);
  it('a mission with a plan simulates in under 250 ms, the longest flight included', () => {
    const long: MissionDesign = { ...decodeMission(codes[1]![1]), orbit: { type: 'SSO', altitudeKm: 600 }, launchDate: '2018-02-01', rocketId: 'electron' };
    for (const d of [decodeMission(codes[0]![1]), long]) {
      const ms = [0, 1, 2].map(() => { const t = Date.now(); careless(d); return Date.now() - t; });
      if (process.env.BALANCE) process.stdout.write(`${careless(d).lifetimeDays} days: ${ms.join(', ')} ms\n`);
      expect(Math.min(...ms)).toBeLessThan(250);
    }
  });
});
