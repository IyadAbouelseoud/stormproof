// Engine-backed "if you equip it" preview and catalogue stat rows, shared by the 2D equipment bay
// (screens/Build.tsx) and the 3D hangar inspector. Every number comes from the engine (simulate) or the
// catalogue part; nothing is invented here.
import type { Part, PartSlot } from '@stormproof/engine';
import { knockOnTrail, mbPerPass, panelGenW, simulate, type MissionDesign, type SimResult } from '../engineAdapter';

export interface EquipPreview {
  gauges: { gauge: string; delta: number; unit: string; state: string }[];
  goals: { id: string; fixes: boolean }[];
  /** Score change if this part replaced the one in the slot. */
  score: number;
}

/** What equipping `partId` in `slot` would change, from one engine run. */
export function equipPreview(design: MissionDesign, result: SimResult, slot: PartSlot, partId: string): EquipPreview {
  const r = simulate({ ...design, mode: 'truth', parts: { ...design.parts, [slot]: partId } });
  const gauges = knockOnTrail(result, r).map((s) => ({ ...s, state: r.gauges[s.gauge].state }));
  const goals = r.score.requirements
    .map((q) => ({ q, before: result.score.requirements.find((x) => x.id === q.id)?.met ?? q.met }))
    .filter((x) => x.before !== x.q.met)
    .map((x) => ({ id: x.q.id, fixes: x.q.met }));
  return { gauges, goals, score: r.score.total - result.score.total };
}

/** Key stats of a part: [label key, value, unit]. Cadet shows the radio as MB per pass. */
export function cardStats(p: Part, cadet: boolean, design: MissionDesign): [string, number, string][] {
  const out: [string, number, string][] = [];
  const add = (label: string, v: number | undefined, unit: string) => {
    if (typeof v === 'number') out.push([label, v, unit]);
  };
  add('part.mass', p.massKg, 'kg');
  if (p.powerW > 0) add('part.power', p.powerW, 'W');
  add('part.cost', p.costUsd, 'USD');
  add('part.gsd', p.gsdAt500M, 'm');
  add('part.swath', p.swathAt500Km, 'km');
  if (p.effectiveAreaM2 !== undefined) add('part.makes', Math.round(panelGenW(p, design.orbit.altitudeKm) * 10) / 10, 'W');
  add('part.capacity', p.capacityWh, 'Wh');
  if (p.downlinkMbps !== undefined) {
    if (cadet) add('part.per_pass', Math.round(mbPerPass(p, design) * 10) / 10, 'MB/pass');
    else add('part.downlink', p.downlinkMbps, 'Mbps');
  }
  add('part.storage', p.storageMB, 'MB');
  add('part.offnadir', p.offNadirFactor, 'x');
  add('part.dv', p.deltaVMs, 'm/s');
  return out;
}
