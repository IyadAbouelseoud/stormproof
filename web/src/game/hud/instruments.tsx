// Readings shared by several scenes: the mission's goals, the Sun by month, and height over time.
import React, { useMemo } from 'react';
import { sunMonths, type SimResult } from '../../engineAdapter';
import { livedMonths, useGame, type Promise2019 } from '../core/mission';
import { planSunMonths } from '../core/sky';
import { useText, type Text } from '../core/text';
import type { ISODate } from '../core/contracts';
import { Icon } from './icons';
import { Gauge } from './kit';

export interface Goal { id: string; met: boolean; value: number; target: number; unit: string; sense: 'max' | 'min' }
export function amount(tx: Text, v: number, unit: string): string {
  if (unit === 'USD') return tx.usd(v);
  const frac = Math.abs(v) < 10 && v % 1 !== 0 ? 1 : 0;
  return `${tx.num(v, frac)} ${tx.t(`unit.${unit}`)}`;
}
export const goalLine = (tx: Text, g: Goal): string => tx.t(`goal.${g.id}.target`, { x: amount(tx, g.target, g.unit) });

/** What the mission asks, before anything is built. */
export function GoalList({ goals }: { goals: readonly Goal[] }): React.JSX.Element {
  const tx = useText();
  return (
    <ul className="sp-goals">
      {goals.map((g) => <li key={g.id}><span className="sp-goals__name">{tx.t(`goal.${g.id}`)}</span><span>{goalLine(tx, g)}</span></li>)}
    </ul>
  );
}
/** The same goals with where the design stands. `flown` = real results, otherwise the forecast. */
export function GoalGauges({ goals, flown }: { goals: readonly Goal[]; flown?: boolean }): React.JSX.Element {
  const tx = useText();
  if (tx.cadet) {
    return (
      <ul className="sp-checks">
        {goals.map((g) => (
          <li key={g.id} className={g.met ? 'is-met' : 'is-missed'}>
            <Icon name={g.met ? 'ok' : 'warn'} size={18} />
            <span>{tx.t(`goal.${g.id}`)}<small>{tx.t(g.met ? 'goal.met' : 'goal.missed', { x: amount(tx, g.value, g.unit), target: goalLine(tx, g) })}</small></span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="sp-stack">
      {goals.map((g) => (
        <Gauge key={g.id} id={`goal_${g.id}`} value={amount(tx, g.value, g.unit)} now={g.value} max={Math.max(g.value, g.target) * 1.15} limit={g.target} sense={g.sense} limitText={goalLine(tx, g)} tone={g.met ? 'good' : 'warn'} />
      ))}
      {!flown && <p className="sp-read__note">{tx.t('note.forecast')}</p>}
    </div>
  );
}

/**
 * The Sun by month, 2015 to 2026. Before a flight only the 2019 forecast is drawn. Months the crew has flown
 * through show what the Sun really did.
 */
export function SunStrip({ date, end, all }: { date: ISODate; end?: ISODate; all?: boolean }): React.JSX.Element | null {
  const tx = useText();
  const past = useGame((s) => s.past);
  const lived = useMemo(() => livedMonths(past), [past]);
  const plan = planSunMonths();
  const real = lived.size || all ? sunMonths() : null;
  if (!plan?.length) return null;
  const h = (f: number): number => Math.max(2, ((f - 60) / 190) * 44);
  const seen = real?.filter((m) => !m.forecast && (all || lived.has(m.month))) ?? [];
  const x = (d: string): number => { const i = plan.findIndex((m) => m.month === d.slice(0, 7)); return i < 0 ? plan.length : i + (Number(d.slice(8, 10) || 1) - 1) / 31; };
  return (
    <figure className="sp-sunstrip">
      <svg viewBox={`0 0 ${plan.length} 48`} preserveAspectRatio="none" aria-hidden="true">
        {end && <rect className="sp-sunstrip__span" x={x(date)} width={Math.max(0.5, x(end) - x(date))} y={0} height={48} />}
        {plan.map((m, i) => <rect key={m.month} className="sp-sunstrip__plan" x={i + 0.12} width={0.76} y={48 - h(m.f107)} height={h(m.f107)} />)}
        {seen.map((m) => <rect key={m.month} className="sp-sunstrip__real" x={x(m.month) + 0.12} width={0.76} y={48 - h(m.f107)} height={h(m.f107)} />)}
        <rect className="sp-sunstrip__now" x={x(date)} width={0.6} y={0} height={48} />
      </svg>
      <div className="sp-sunstrip__years sp-num" aria-hidden="true">{['2015', '2018', '2021', '2024'].map((y) => <span key={y}>{y}</span>)}</div>
      <figcaption>
        <span className="sp-key-dot sp-key-dot--plan">{tx.t('sun.forecast')}</span>
        {seen.length > 0 && <span className="sp-key-dot sp-key-dot--real">{tx.t('sun.real')}</span>}
      </figcaption>
    </figure>
  );
}

/** Height day by day: the forecast's line and what happened, up to `day`. */
export function HeightChart({ truth, plan, day, marks = [] }: { truth: SimResult; plan: Pick<Promise2019, 'timeline'>; day: number; marks?: { day: number; kind: 'storm' | 'picture' | 'lost' }[] }): React.JSX.Element {
  const tx = useText();
  const cut = Math.min(truth.timeline.length - 1, Math.round(day));
  const span = Math.max(cut, Math.min(plan.timeline.length, cut * 1.45), 60);
  const start = Math.max(truth.timeline[0]!.altitudeKm, plan.timeline[0]!.altitudeKm);
  // Room above the curves for the label and the storm marks.
  const top = start + (start - 100) * 0.34;
  const px = (d: number): number => (d / span) * 300;
  const py = (km: number): number => 100 - ((km - 100) / (top - 100)) * 96;
  const path = (r: Pick<SimResult, 'timeline'>, last: number): string => {
    const step = Math.max(1, Math.floor(last / 150));
    let s = '';
    for (let d = 0; d <= last; d += step) s += `${s ? 'L' : 'M'}${px(d).toFixed(1)} ${py(r.timeline[d]!.altitudeKm).toFixed(1)}`;
    return `${s}L${px(last).toFixed(1)} ${py(r.timeline[last]!.altitudeKm).toFixed(1)}`;
  };
  const planLast = plan.timeline.length - 1;
  const label = tx.t('chart.height', { a: tx.num(truth.timeline[cut]!.altitudeKm), b: tx.num(plan.timeline[Math.min(cut, planLast)]!.altitudeKm), day: tx.num(cut) });
  return (
    <figure className="sp-chart" role="img" aria-label={label}>
      <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
        {[200, 300, 400, 500, 600].filter((k) => k < top).map((k) => <line key={k} x1={0} x2={300} y1={py(k)} y2={py(k)} className="sp-chart__rule" />)}
        <path d={path(plan, Math.min(planLast, Math.floor(span)))} className="sp-chart__plan" />
        <path d={path(truth, cut)} className="sp-chart__real" />
        {marks.filter((m) => m.day <= cut).map((m, i) => <line key={i} x1={px(m.day)} x2={px(m.day)} y1={m.kind === 'storm' ? 0 : 92} y2={m.kind === 'storm' ? 8 : 100} className={`sp-chart__${m.kind}`} />)}
      </svg>
      <span className="sp-chart__top sp-num" style={{ '--at': py(start) / 100 } as React.CSSProperties}>{tx.num(start)} {tx.t('unit.km')}</span>
      <figcaption><span className="sp-key-dot sp-key-dot--plan">{tx.t('chart.promised')}</span><span className="sp-key-dot sp-key-dot--bone">{tx.t('chart.flown')}</span></figcaption>
    </figure>
  );
}
