// Go or no-go: what each station says, from the design on the 2019 forecast. Nothing here knows the real Sun.
import { rocketById } from '../../../engineAdapter';
import type { Promise2019 } from '../../core/mission';
import type { RoleId } from '../../core/contracts';
import type { Text } from '../../core/text';
import { amount } from '../../hud';

export type Verdict = 'go' | 'risk' | 'hold';
export interface Report { role: RoleId; verdict: Verdict; text: string; value: string }
/** Without these the satellite cannot leave the ground or cannot work at all. */
const STOPS = new Set(['mass', 'volume', 'power', 'energy', 'rocket-capacity', 'rocket-orbit', 'launch-window']);

export function reports(p: Promise2019, tx: Text): Report[] {
  const { t, num } = tx;
  const bad = (ids: string[]): Promise2019['fit'][number] | undefined => p.fit.find((f) => !f.pass && ids.includes(f.check));
  const make = (role: RoleId, checks: string[], ok: boolean, params: Record<string, string>, value: string): Report => {
    const f = bad(checks);
    const verdict: Verdict = f && STOPS.has(f.check) ? 'hold' : f || !ok ? 'risk' : 'go';
    return { role, verdict, text: f ? tx.msg(f.reason) : t(`go.${role}.${verdict}`, params), value };
  };
  const g = p.gauges;
  const req = (id: string): Promise2019['requirements'][number] | undefined => p.requirements.find((r) => r.id === id);
  const gsd = req('gsd');
  const cost = req('cost');
  const cap = rocketById(p.design.rocketId)!.capacityKg;
  const pct = (x: number): string => `${num(x)}%`;
  return [
    make('science', ['data', 'comms'], gsd?.met ?? true, { x: gsd ? amount(tx, gsd.value, gsd.unit) : '', target: gsd ? amount(tx, gsd.target, gsd.unit) : '' }, gsd ? `GSD ${amount(tx, gsd.value, 'm')} ≤ ${amount(tx, gsd.target, 'm')}` : ''),
    make('power-spacecraft', ['power', 'energy', 'mass', 'volume'], g.power.marginPct >= g.power.requiredMarginPct, { margin: pct(g.power.marginPct), need: pct(g.power.requiredMarginPct) }, `${num(g.power.value, 1)} W / ${num(g.power.limit, 1)} W`),
    make('orbit-comms', ['rocket-capacity', 'rocket-orbit', 'launch-window', 'disposal'], p.disposal.fcc.pass, { mass: num(g.mass.value, 1), cap: num(cap), km: num(p.design.orbit.altitudeKm), years: num(p.disposal.lifetimeYears, 1) }, `${num(g.mass.value, 1)} kg / ${num(cap)} kg · ${num(p.disposal.lifetimeYears, 1)} ≤ 5 y`),
    make('systems-lead', ['budget'], cost?.met ?? true, { cost: cost ? tx.usd(cost.value) : '', budget: cost ? tx.usd(cost.target) : '' }, cost ? `${tx.usd(cost.value)} / ${tx.usd(cost.target)}` : ''),
  ];
}
