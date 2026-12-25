/**
 * How many designs can win Jeddah outright? Every design the game offers, weighed on the real Sun without flying each one:
 * a goal depends on a few things only (height, tilt, tank, month), so each of those is flown once and the rest is counted.
 * The count is checked against simulate() on a sample. Written up in content/evidence/jeddah-win.md.
 *   SWEEP=1 pnpm --filter @stormproof/engine exec vitest run test/win-share.test.ts
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AREA_TO_MASS_M2_KG, CD, FORECAST_END, REBOOST_DROP_KM } from '../src/constants';
import type { FormFactor, MissionDesign, OrbitType, PartSlot } from '../src/contracts';
import { decodeMission } from '../src/mission-code';
import { launchSlipMonths } from '../src/events';
import { createRng } from '../src/rng';
import type { Part, Scenario } from '../src/catalog';
import { dayNum } from '../src/dates';
import { climbKmFromDeltaV, decay } from '../src/decay';
import { cameraKind, lookSwathKm } from '../src/event';
import { downlinkMBPerDay } from '../src/comms';
import { fitCheck, resolveDesign } from '../src/launch';
import { crossingGain, fundaPasses, gsdM, revisitDays } from '../src/orbit';
import { powerBudget } from '../src/power';
import { simulate } from '../src/flight';
import { realEngineData } from './helpers/content';

declare const process: { env: Record<string, string | undefined> };
const SLOTS: PartSlot[] = ['camera', 'panels', 'battery', 'radio', 'computer', 'pointing', 'fuel'];
/** Chance of each slip, from launchSlipMonths: floor(13 u^2), at most 12. */
const P_SLIP = Array.from({ length: 13 }, (_, s) => (s === 12 ? 1 : Math.sqrt((s + 1) / 13)) - Math.sqrt(s / 13));

const data = realEngineData();
const { content } = data;
const END = dayNum(FORECAST_END);
interface Life { start: number; days: number; low: boolean; altOn: number | null }
const EVENT = dayNum('2022-11-24');
const lives = new Map<string, Life>();
/** The real Sun's verdict on a height, a tilt and a tank, launched on the first of month `m` since January 2015. */
function life(ff: FormFactor, type: OrbitType, km: number, dv: number, m: number): Life {
  const k = `${ff}${type}${km}/${dv}/${m}`;
  let v = lives.get(k);
  if (!v) {
    const start = Date.UTC(2015, m, 1) / 864e5;
    const r = decay(data.tables[type === 'SSO' ? 'sso_truth' : 'iss_truth'], start, km, CD * AREA_TO_MASS_M2_KG[ff], END, dv > 0 ? { triggerKm: km - REBOOST_DROP_KM, targetKm: km, budgetKm: climbKmFromDeltaV(km, dv) } : undefined);
    v = { start, days: r.daily.length - 1, low: r.reentryDay === null, altOn: start <= EVENT ? r.daily[EVENT - start]?.altKm ?? null : null };
    lives.set(k, v);
  }
  return v;
}
interface Build { d: MissionDesign; cam: Part; dv: number; radar: boolean; usd: number; km: number; type: OrbitType; ff: FormFactor; m0: number; revisit: number; revisitAt: (km: number) => number; okRevisit: boolean; okGsd: boolean }
/** Every build, rocket and orbit the game offers that passes the checks before launch. Returns how many it tried. */
function everyBuild(sc: Scenario, ff: FormFactor, use: (b: Build) => void): number {
  const combos: string[][] = SLOTS.reduce<string[][]>((acc, s) => acc.flatMap((c) => content.parts.filter((p) => p.slot === s && (!p.scenarios || p.scenarios.includes(sc.id))).map((p) => [...c, p.id])), [[]]);
  const lat = sc.targetLatDeg!;
  let offered = 0;
  for (const rocket of content.rockets) for (const type of rocket.orbits) for (let km = rocket.minAltKm; km <= rocket.maxAltKm; km += 10) {
    const passes = fundaPasses(type, km);
    const m0 = (Number(rocket.firstFlight.slice(0, 4)) - 2015) * 12 + Number(rocket.firstFlight.slice(5, 7)) - (rocket.firstFlight.endsWith('-01') ? 1 : 0);
    offered += combos.length * (144 - m0);
    for (const c of combos) {
      const parts = Object.fromEntries(SLOTS.map((s, i) => [s, c[i]!])) as MissionDesign['parts'];
      const d: MissionDesign = { scenarioId: sc.id, parts, formFactor: ff, orbit: { type, altitudeKm: km }, rocketId: rocket.id, launchDate: '2026-01-01', mode: 'truth', seed: 1, rules: 2 };
      const res = resolveDesign(d, content);
      const power = powerBudget(res.parts, km);
      const cam = res.byslot.camera!;
      const fit = fitCheck({ design: d, res, power, dataGenMBPerDay: (cam.dataMBPerDay ?? 0) * power.payloadDuty, downlinkMBPerDay: downlinkMBPerDay(res.byslot.radio!.downlinkMbps ?? 0, passes.contactMinPerDay), passesPerDay: passes.passesPerDay });
      if (!fit.every((f) => f.pass)) continue;
      const radar = cameraKind(cam) === 'radar';
      const revisitAt = (h: number): number => revisitDays(lookSwathKm(cam, res.byslot.pointing!, h), h, lat) / crossingGain(type, h, lat) / (radar ? 2 : 1);
      const revisit = revisitAt(km);
      use({ d, cam, dv: res.byslot.fuel!.deltaVMs ?? 0, radar, usd: Math.round(res.costUsd), km, type, ff, m0, revisit, revisitAt, okRevisit: Math.round(revisit * 10) / 10 <= sc.revisitMaxDays, okGsd: Math.round(gsdM(cam.gsdAt500M!, km) * 10) / 10 <= sc.gsdMaxM });
    }
  }
  return offered;
}
const monthOf = (m: number): string => `${2015 + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`;
const legalLife = (f: Life): boolean => !f.low && f.days / 365.25 <= 5;

describe.runIf(process.env.SWEEP)('every design', () => {
  it('counts the ways to win Jeddah', () => {
    const sc = content.scenarios.find((s) => s.id === 'jeddah-flood')!;
    const FF = (process.env.FF ?? '6U') as FormFactor;
    let legal = 0, sum = 0;
    const over = [0, 0, 0, 0]; // win chance > 0, >= 25 %, >= 50 %, >= 60 %
    const blocks: Record<string, number> = {};
    const kinds: Record<string, { n: number; half: number; best: number; ex: string }> = {};
    const samples: { d: MissionDesign; p: number }[] = [];
    const offered = everyBuild(sc, FF, (b) => {
      for (let m = b.m0; m < 144; m++) {
        let p = 0; let pLegal = 0; let pLife = 0; let pLook = 0;
        for (let s = 0; s <= 12; s++) {
          const f = life(FF, b.type, b.km, b.dv, m + s);
          if (!legalLife(f)) continue;
          pLegal += P_SLIP[s]!;
          // The replay's phase is even over one revisit. Radar: any pass in the two days. Optical: the 25th is the clear day.
          const look = f.altOn === null ? 0 : Math.min(1, (b.radar ? 2 : 1) / b.revisitAt(f.altOn));
          const okLife = f.days >= sc.lifetimeMinDays;
          if (okLife) pLife += P_SLIP[s]!;
          pLook += P_SLIP[s]! * look;
          if (okLife) p += P_SLIP[s]! * look;
        }
        if (pLegal < 0.5) continue;
        legal++;
        const no = [!b.okRevisit && 'revisit', !b.okGsd && 'gsd', pLife < 0.5 && 'lifetime', pLook === 0 && 'never there on the day'].filter(Boolean) as string[];
        if (no.length) { const k = no.join(' + '); blocks[k] = (blocks[k] ?? 0) + 1; continue; }
        sum += p;
        [1e-9, 0.25, 0.5, 0.6].forEach((x, i) => { if (p >= x) over[i]!++; });
        const k = `${b.cam.id} ${b.d.parts.pointing} ${b.d.rocketId} ${b.type}`;
        const e = (kinds[k] ??= { n: 0, half: 0, best: 0, ex: '' });
        e.n++;
        if (p >= 0.5) e.half++;
        if (p > e.best) { e.best = p; e.ex = `${b.km} km, ${monthOf(m)}, ${Object.values(b.d.parts).slice(1).join(' ')}, ${b.usd} USD`; }
        if (legal % 1009 === 0) samples.push({ d: { ...b.d, launchDate: `${monthOf(m)}-01` }, p });
      }
    });
    const pc = (n: number): string => `${n} (${((n / legal) * 100).toFixed(3)} %)`;
    console.log(`${FF}: offered ${offered}, legal ${legal}\nwins sometimes ${pc(over[0]!)}, in 1 of 4 ${pc(over[1]!)}, in half ${pc(over[2]!)}, in 6 of 10 ${pc(over[3]!)}; mean chance ${((sum / legal) * 100).toFixed(3)} %`);
    console.log(Object.entries(blocks).sort((a, b) => b[1] - a[1]).map(([k, n]) => `  ${k}: ${pc(n)}`).join('\n'));
    console.log(Object.entries(kinds).sort((a, b) => b[1].best - a[1].best).map(([k, e]) => `  ${k}: ${e.n}, in half ${e.half}, best ${(e.best * 100).toFixed(0)} % (${e.ex})`).join('\n'));
    // The count against the engine: 12 designs, 60 launches each.
    let far = 0;
    for (const { d, p } of samples.filter((_, i) => i % Math.ceil(samples.length / 12) === 0)) {
      let won = 0;
      for (let seed = 1; seed <= 60; seed++) if (simulate({ ...d, seed }, data).score.requirements.every((r) => r.met)) won++;
      far = Math.max(far, Math.abs(won / 60 - p));
    }
    console.log(`largest gap to 60 real launches: ${far.toFixed(2)}`);
    expect(far).toBeLessThan(0.25);
  }, 900_000);

  it('counts the solutions of each challenge with limits', () => {
    interface Rule { kind: string; launchFrom?: string; launchTo?: string; maxAltitudeKm?: number; maxCostUsd?: number; upOn?: string; minDays?: number; goals?: boolean; look?: 'useful' | 'on-the-day' }
    const file = JSON.parse(readFileSync(new URL('../../content/demo/challenges.json', import.meta.url), 'utf8')) as Record<string, { id: string; rule: Rule; start: string }[]>;
    for (const c of [...file.angola_more!, ...file.jeddah!].filter((x) => x.rule.kind === 'limits')) {
      const start = decodeMission(c.start);
      const sc = content.scenarios.find((s) => s.id === start.scenarioId)!;
      const slip = launchSlipMonths(createRng(start.seed));
      const u = createRng((start.seed ^ 0x9e3779b9) >>> 0).next();
      const r = c.rule;
      let legal = 0; let won = 0; let example = '';
      everyBuild(sc, '6U', (b) => {
        for (let m = b.m0; m < 144; m++) {
          const f = life('6U', b.type, b.km, b.dv, m + slip);
          if (!legalLife(f)) continue;
          legal++;
          const month = `${monthOf(m)}-01`;
          if ((r.launchFrom && month < r.launchFrom) || (r.launchTo && month > r.launchTo) || (r.maxAltitudeKm && b.km > r.maxAltitudeKm) || (r.maxCostUsd && b.usd > r.maxCostUsd) || (r.minDays && f.days < r.minDays)) continue;
          if (r.upOn && f.start + f.days <= dayNum(r.upOn)) continue;
          let first: number | null = null;
          if (sc.event && f.altOn !== null) { const R = b.revisitAt(f.altOn); for (let t = u * R; t <= 2; t += R) if (b.radar || (t >= 1 && t < 2)) { first = t; break; } }
          if (r.look && (first === null || (r.look === 'on-the-day' && first >= 1))) continue;
          if (r.goals && !(b.okRevisit && b.okGsd && f.days >= sc.lifetimeMinDays && (!sc.event || first !== null) && (b.cam.dataMBPerDay! * f.days) / 1000 >= sc.dataDeliveredMinGB)) continue;
          won++;
          if (!example) example = JSON.stringify({ ...b.d.parts, km: b.km, type: b.type, rocket: b.d.rocketId, month, days: f.days, usd: b.usd });
        }
      });
      console.log(`${c.id} (slip ${slip}): ${won} of ${legal} = ${((won / legal) * 100).toFixed(3)} %  ${example}`);
      expect(won).toBeGreaterThan(0);
      expect(won / legal).toBeLessThan(0.05);
    }
  }, 900_000);
});
