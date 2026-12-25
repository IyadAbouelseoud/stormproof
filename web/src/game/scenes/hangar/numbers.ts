// What a build adds up to while it is still being built: the engine's own sums and checks, run on the parts that are really
// on the bench. With all seven in, these are the numbers of the design itself (web/test/hangar-numbers.test.ts).
import type { PartSlot } from '../../core/contracts';
import { climbKm, groundResolutionM, mbPerPass, orbitPhysics, partById, photoWidthKm, rockets, scenario, type MissionDesign } from '../../../engineAdapter';
import { FORM_FACTOR_MAX_KG, FORM_FACTOR_UNITS } from '../../../../../engine/src/catalog';
import { CML_MARGIN_PCT } from '../../../../../engine/src/constants';
import { lookSwathKm } from '../../../../../engine/src/event';
import { fitCheck, resolveDesign } from '../../../../../engine/src/launch';
import { powerBudget } from '../../../../../engine/src/power';
import type { FitVerdict } from '@stormproof/engine';
import type { AssemblyDoc } from '../../state/assemblyStore';
import type { Promise2019 } from '../../core/mission';
import { ORDER } from './corner';

/** The checks that a bench can answer. The orbit, the rocket and the date belong to the plan. */
export type BenchCheck = 'volume' | 'mass' | 'budget' | 'power' | 'energy';
const CHECKS: readonly BenchCheck[] = ['volume', 'mass', 'budget', 'power', 'energy'];
/** Without these it cannot leave the ground or cannot work at all: the launch poll stops on the same ones. */
const STOPS: readonly BenchCheck[] = ['volume', 'mass', 'power', 'energy'];

export interface Tally {
  kg: number; kgMax: number; units: number; unitsMax: number; usd: number; usdMax: number;
  genW: number; loadW: number; powerPct: number; needWh: number; usableWh: number; energyPct: number; eclipseMin: number; needPct: number;
  /** Only the checks that already mean something: no power check before there are panels. */
  fit: Partial<Record<BenchCheck, FitVerdict>>;
}

export function tally(doc: AssemblyDoc, design: MissionDesign): Tally {
  const parts = Object.fromEntries(ORDER.flatMap((s) => (doc.installed[s] ? [[s, doc.installed[s]!.partId]] : [])));
  const d = { ...design, formFactor: doc.formFactor, parts } as MissionDesign;
  const res = resolveDesign(d, { parts: Object.values(parts).map((id) => partById(id)!), rockets: rockets(), scenarios: [scenario(design.scenarioId)!] });
  const power = powerBudget(res.parts, design.orbit.altitudeKm);
  const said = fitCheck({ design: d, res, power, dataGenMBPerDay: 0, downlinkMBPerDay: 0, passesPerDay: 0 });
  const means: Record<BenchCheck, boolean> = {
    volume: true, mass: true, budget: true,
    power: Boolean(doc.installed.panels) && power.loadW > 0,
    energy: Boolean(doc.installed.battery) && power.loadW > 0,
  };
  return {
    kg: res.massKg, kgMax: FORM_FACTOR_MAX_KG[doc.formFactor], units: res.units, unitsMax: FORM_FACTOR_UNITS[doc.formFactor],
    usd: res.costUsd, usdMax: res.scenario.budgetUsd, genW: power.genW, loadW: power.loadW, powerPct: power.marginPct,
    needWh: power.eclipseNeedWh, usableWh: power.usableWh, energyPct: power.energyMarginPct, eclipseMin: power.eclipseMin, needPct: CML_MARGIN_PCT,
    fit: Object.fromEntries(CHECKS.filter((c) => means[c]).map((c) => [c, said.find((f) => f.check === c)!])),
  };
}

export interface Said { key: string; params: Record<string, number>; tone: 'good' | 'bad' | 'plain'; slot: PartSlot }

const figures = (t: Tally): Record<string, number> => ({
  kg: t.kg, kgMax: t.kgMax, units: t.units, unitsMax: t.unitsMax, usd: t.usd, usdMax: t.usdMax, gen: t.genW, load: t.loadW, need: t.needWh, usable: t.usableWh, min: t.eclipseMin, over: Math.max(0, t.kg - t.kgMax),
});
/** What one part changed: what it broke first, then what it put right, then what it gives. `before` = the last build with that mount filled, or empty. */
export function consequence(before: AssemblyDoc, after: AssemblyDoc, slot: PartSlot, design: MissionDesign): Said | null {
  const id = after.installed[slot]?.partId;
  const part = id && partById(id);
  if (!part) return null;
  const a = tally(before, design);
  const b = tally(after, design);
  const failed = (t: Tally, c: BenchCheck): boolean => t.fit[c] !== undefined && !t.fit[c]!.pass;
  const broke = CHECKS.find((c) => failed(b, c) && !failed(a, c));
  if (broke) return { key: `hangar.broke.${broke}`, params: figures(b), tone: 'bad', slot };
  const fixed = CHECKS.find((c) => failed(a, c) && !failed(b, c));
  if (fixed) return { key: `hangar.fixed.${fixed}`, params: figures(b), tone: 'good', slot };
  const km = design.orbit.altitudeKm;
  const camera = after.installed.camera && partById(after.installed.camera.partId);
  const gives: Record<PartSlot, () => [string, Record<string, number>]> = {
    camera: () => [part.cameraType === 'radar' ? 'radar' : 'camera', { m: groundResolutionM(part, km), wide: photoWidthKm(part, km), km }],
    panels: () => (b.loadW > 0 ? ['panels', { gen: b.genW, load: b.loadW }] : ['panels_first', { gen: b.genW }]),
    battery: () => ['battery', { usable: b.usableWh, min: b.eclipseMin }],
    computer: () => ['computer', { gb: (part.storageMB ?? 0) / 1000 }],
    radio: () => ['radio', { mb: mbPerPass(part, design), min: orbitPhysics(design).passMin }],
    pointing: () => (camera ? ['pointing', { wide: lookSwathKm(camera, part, km) }] : (part.offNadirFactor ?? 1) > 1 ? ['pointing_blind', { x: part.offNadirFactor! }] : ['pointing_straight', {}]),
    fuel: () => ['fuel', { climb: climbKm(part, km) }],
  };
  const [key, params] = gives[slot]();
  return { key: `hangar.gives.${key}`, params, tone: 'plain', slot };
}

/** Which mount to look at first for a check that fails. The radar eye is what the rest makes room for: it is never named while anything else can shrink. */
const FIRST: Record<BenchCheck, PartSlot> = { volume: 'battery', mass: 'camera', budget: 'camera', power: 'panels', energy: 'battery' };
const eye = (doc: AssemblyDoc, slot: PartSlot): boolean => partById(doc.installed[slot]!.partId)?.cameraType === 'radar';
const biggest = (doc: AssemblyDoc, of: 'units' | 'massKg' | 'costUsd', scenarioId: string, smaller: (slot: PartSlot, id: string, sc: string) => boolean): PartSlot | null =>
  [...ORDER].filter((s) => doc.installed[s] && smaller(s, doc.installed[s]!.partId, scenarioId)).sort((x, y) => Number(eye(doc, x)) - Number(eye(doc, y)) || partById(doc.installed[y]!.partId)![of] - partById(doc.installed[x]!.partId)![of])[0] ?? null;

export interface Trouble { check: BenchCheck; slot: PartSlot; stops: boolean; verdict: FitVerdict }
/** What is wrong with the build, worst first, and the mount where a change helps most. */
export function troubles(doc: AssemblyDoc, design: MissionDesign, options: (slot: PartSlot, scenarioId: string) => { id: string; units: number; massKg: number; costUsd: number }[]): Trouble[] {
  const t = tally(doc, design);
  const lighter = (of: 'units' | 'massKg' | 'costUsd') => (slot: PartSlot, id: string, sc: string): boolean => options(slot, sc).some((p) => p[of] < partById(id)![of]);
  return CHECKS.filter((c) => t.fit[c] && !t.fit[c]!.pass).map((c) => {
    const of = c === 'volume' ? 'units' : c === 'mass' ? 'massKg' : c === 'budget' ? 'costUsd' : null;
    return { check: c, stops: STOPS.includes(c), verdict: t.fit[c]!, slot: (of && biggest(doc, of, design.scenarioId, lighter(of))) || FIRST[c] };
  }).sort((x, y) => Number(y.stops) - Number(x.stops));
}
/** Goals the forecast says this design misses. It may still fly. */
export const missedGoals = (p: Promise2019): Promise2019['requirements'] => p.requirements.filter((r) => !r.met);
