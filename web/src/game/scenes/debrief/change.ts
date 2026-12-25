// One change that would have helped most, found by flying the alternatives through the engine under the same Sun.
// Only designs that can really fly are offered. What the mission is about comes first: a satellite that fell early is
// told about its height or its date, one that was blind over the flood about its camera, never about a detail.
import { ALT_MAX_KM, ALT_MIN_KM, leaned, partById, partsFor, simulate, type MissionDesign, type SimResult } from '../../../engineAdapter';

export type ChangeKind = 'alt_up' | 'alt_down' | 'pointing' | 'launch' | 'camera' | 'tilt' | 'again';
export interface Change { kind: ChangeKind; design: MissionDesign; /** Points of the score, on the real Sun. */ gain: number; /** Jobs done more than before. */ jobs: number; /** Days in orbit more than before. */ days: number }
/** Nothing to fly at once, but the bench could help: an eye that sees through cloud. */
export interface Advice { change: Change | null; needsRadar: boolean; /** Nothing wrong but the hour the pass came: how many of `of` launches of this change meet every goal. */ odds?: { won: number; of: number } }

const flies = (r: SimResult): boolean => r.fit.every((f) => f.pass);
const met = (r: SimResult): number => r.score.requirements.filter((q) => q.met).length;
export const blindOverEvent = (r: SimResult): boolean => Boolean(r.eventReplay?.alive && r.eventReplay.looks.length && !r.eventReplay.looks.some((l) => l.usable));

export function candidates(design: MissionDesign, base: SimResult): { kind: ChangeKind; design: MissionDesign }[] {
  const { ops: _ops, ...plain } = design;
  const d = { ...(plain as MissionDesign), mode: 'truth' as const };
  const out: { kind: ChangeKind; design: MissionDesign }[] = [];
  const km = d.orbit.altitudeKm;
  for (const step of [10, 20, 40, 60, 80, 100, 130, 160]) if (km + step <= ALT_MAX_KM) out.push({ kind: 'alt_up', design: { ...d, orbit: { ...d.orbit, altitudeKm: km + step } } });
  for (const step of [10, 20, 40]) if (km - step >= ALT_MIN_KM) out.push({ kind: 'alt_down', design: { ...d, orbit: { ...d.orbit, altitudeKm: km - step } } });
  const lean = d.orbit.type === 'SSO' ? leaned(d) : null;
  if (lean) out.push({ kind: 'tilt', design: lean });
  const pointing = partsFor('pointing', d.scenarioId).sort((a, b) => (a.offNadirFactor ?? 1) - (b.offNadirFactor ?? 1));
  const next = pointing[pointing.findIndex((p) => p.id === d.parts.pointing) + 1];
  if (next && d.parts.pointing) out.push({ kind: 'pointing', design: { ...d, parts: { ...d.parts, pointing: next.id } } });
  const year = Number(d.launchDate.slice(0, 4));
  for (const y of [year - 1, year + 1]) if (y >= 2015 && y <= 2026) out.push({ kind: 'launch', design: { ...d, launchDate: `${y}${d.launchDate.slice(4)}` } });
  if (blindOverEvent(base)) for (const p of partsFor('camera', d.scenarioId)) if (p.id !== d.parts.camera) out.push({ kind: 'camera', design: { ...d, parts: { ...d.parts, camera: p.id } } });
  return out;
}
/** Is `a` a better flight than `b`? Jobs first, then the score; a small step before a large one. */
function better(a: Change, b: Change | null): boolean {
  if (!b) return true;
  if (a.jobs !== b.jobs) return a.jobs > b.jobs;
  return a.gain > b.gain + 1;
}
function weigh(c: { kind: ChangeKind; design: MissionDesign }, base: SimResult): Change | null {
  const r = simulate(c.design);
  if (!flies(r)) return null;
  const change = { kind: c.kind, design: c.design, gain: r.score.total - base.score.total, jobs: met(r) - met(base), days: r.lifetimeDays - base.lifetimeDays };
  return change.gain > 0 && change.jobs >= 0 ? change : null;
}
/** Every goal met but the look at the event, and no pass in time: the design was good and the hour was bad. */
export const onlyUnlucky = (r: SimResult): boolean => flies(r) && !blindOverEvent(r) && Boolean(r.eventReplay?.alive) && r.score.requirements.every((q) => q.met || q.id === 'event-look') && r.score.requirements.some((q) => !q.met);
const LAUNCHES = 24;
/** How often a design meets every goal, launched again and again with other luck. */
export function odds(design: MissionDesign): { won: number; of: number } {
  let won = 0;
  for (let seed = 1; seed <= LAUNCHES; seed++) { const r = simulate({ ...design, seed }); if (flies(r) && met(r) === r.score.requirements.length) won++; }
  return { won, of: LAUNCHES };
}
/** The answer, once every single change has been flown. When only luck was missing: fly it again, leaning over if that helps. */
function conclude(design: MissionDesign, base: SimResult, best: Change | null): Advice {
  const unlucky = onlyUnlucky(base);
  // An optical eye that came by at the wrong hour has the same cure as one that met the cloud: radar needs neither daylight nor a clear sky.
  const needsRadar = (blindOverEvent(base) || (unlucky && partById(design.parts.camera)?.cameraType !== 'radar')) && best?.kind !== 'camera';
  // A change that only wins because it is flown with the same luck is no advice: the next launch draws its own.
  if (needsRadar || !unlucky) return { change: best, needsRadar };
  const { ops: _ops, ...plain } = design;
  const same = { ...(plain as MissionDesign), mode: 'truth' as const };
  const lean = same.orbit.type === 'SSO' ? leaned(same) : null;
  const [a, b] = [odds(same), lean ? odds(lean) : null];
  const tilt = lean !== null && b !== null && b.won > a.won;
  const o = tilt ? b : a;
  return o.won * 3 < o.of ? { change: best, needsRadar } : { change: { kind: tilt ? 'tilt' : 'again', design: tilt ? lean : same, gain: 0, jobs: 0, days: 0 }, needsRadar, odds: o };
}
export function adviceNow(design: MissionDesign, base: SimResult): Advice {
  let best: Change | null = null;
  for (const c of candidates(design, base)) { const w = weigh(c, base); if (w && better(w, best)) best = w; }
  return conclude(design, base, best);
}
/** The same, away from the picture's thread. Where a worker cannot run: one flight at a time between frames. Returns a way to stop. */
export function advise(design: MissionDesign, base: SimResult, done: (a: Advice) => void): () => void {
  let stop = (): void => undefined;
  let worker: Worker | null = null;
  const here = (): void => { worker?.terminate(); worker = null; stop = adviseHere(design, base, done); };
  try {
    worker = new Worker(new URL('./adviceWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ advice?: Advice }>) => { if (!e.data.advice) { here(); return; } worker?.terminate(); worker = null; done(e.data.advice); };
    worker.onerror = here;
    worker.postMessage({ page: document.baseURI, design, base });
  } catch { here(); }
  return () => { worker?.terminate(); worker = null; stop(); };
}
function adviseHere(design: MissionDesign, base: SimResult, done: (a: Advice) => void): () => void {
  const list = candidates(design, base);
  let best: Change | null = null;
  let timer = 0;
  const next = (): void => {
    const c = list.shift();
    if (!c) { done(conclude(design, base, best)); return; }
    const w = weigh(c, base);
    if (w && better(w, best)) best = w;
    timer = window.setTimeout(next, 24);
  };
  timer = window.setTimeout(next, 60);
  return () => window.clearTimeout(timer);
}
