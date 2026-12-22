// Debrief: the control room again, screens low. One line first; then why, the pictures, the storm calls,
// and one change found by the engine with one button to fly it.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useMission } from '../../../store';
import type { SceneModule } from '../../core/contracts';
import { ROLES } from '../../core/crew';
import { director } from '../../core/director';
import { dressingOf } from '../../core/dressing';
import { challengeResult, flyAgain, lastDay, slipMonths, suggestion, useGame, type Suggestion } from '../../core/mission';
import { useText } from '../../core/text';
import { Button, Dock, GoalGauges, HeightChart, HudLayer, Icon, Panel, Readout, Segmented, StationGlyph, SunStrip, Tag, Warning } from '../../hud';
import { ROOM } from '../../places/ControlRoom';
import { SunWall } from '../../places/SunWall';
import { OrbitRing, TableGlobe } from '../../places/TableGlobe';
import './debrief.css';

function World(): React.JSX.Element | null {
  const flight = useMission((s) => s.flight);
  const [day, setDay] = useState(0);
  const t = useRef(0);
  // The flight again, in twelve seconds, on the table: ours and the one that was promised.
  useFrame((_, dt) => {
    if (!flight) return;
    t.current = (t.current + Math.min(dt, 0.1) / 12) % 1.35;
    const d = Math.floor(Math.min(1, t.current) * lastDay());
    if (Math.abs(d - day) >= Math.max(1, lastDay() / 200) || (d < day)) setDay(d);
  });
  if (!flight) return null;
  const o = flight.design.orbit;
  const plan = flight.plan.timeline[Math.min(day, flight.plan.timeline.length - 1)]!.altitudeKm;
  const real = flight.truth.timeline[Math.min(day, flight.truth.timeline.length - 1)]!.altitudeKm;
  const last = flight.truth.timeline[lastDay()]!.date;
  return (
    <>
      <TableGlobe target={dressingOf(flight.design.scenarioId).target} date={last} type={o.type} air={false}>
        <OrbitRing km={plan} type={o.type} color="#93A6FF" dim />
        <OrbitRing km={real} type={o.type} color="#FFE9C9" sat />
      </TableGlobe>
      <SunWall date={last} />
    </>
  );
}

type Tab = 'why' | 'pictures' | 'storms';
function Hud(): React.JSX.Element | null {
  const tx = useText();
  const { t, num, cadet } = tx;
  const flight = useMission((s) => s.flight);
  const team = useMission((s) => s.teamMode);
  const names = useMission((s) => s.names);
  const votes = useGame((s) => s.votes);
  const [tab, setTab] = useState<Tab>('why');
  const [fix, setFix] = useState<Suggestion | null | undefined>(undefined);
  // Flying the alternatives takes the engine a moment: after the first picture, not before it.
  useEffect(() => { const id = setTimeout(() => setFix(suggestion()), 400); return () => clearTimeout(id); }, [flight]);
  const end = useMemo(() => (flight ? lastDay() : 0), [flight]);
  if (!flight) return null;
  const r = flight.truth;
  const o = r.operations;
  const out = r.outcome;
  const pv = r.planVsTruth;
  const fell = out.kind === 'reentered';
  const flown = fell ? r.lifetimeDays : end;
  const met = r.score.requirementsMet;
  const won = challengeResult(r);
  const slip = slipMonths(flight);
  const storms = o?.storms.filter((s) => s.day <= end) ?? [];
  const calls = storms.filter((s) => s.stops || s.decided);
  const pics = dressingOf(flight.design.scenarioId).targetImages.filter((p) => p.kind === 'optical');
  const nearest = (d: string): (typeof pics)[number] | null => (pics.length ? pics.reduce((a, b) => (Math.abs(Date.parse(b.date) - Date.parse(d)) < Math.abs(Date.parse(a.date) - Date.parse(d)) ? b : a)) : null);
  const marks = [...storms.map((s) => ({ day: s.day, kind: 'storm' as const })), ...(o?.orders.flatMap((x) => x.strips.flatMap((s) => (s.homeDay !== null ? [{ day: s.homeDay, kind: 'picture' as const }] : []))) ?? [])];
  const fixText = fix && t(`fix.${fix.kind}`, { km: num(fix.design.orbit.altitudeKm), date: tx.date(fix.design.launchDate) });
  return (
    <HudLayer>
      <Dock wide label={t('act.debrief')}>
        <Panel label={t('act.debrief')} title={t(fell ? 'debrief.line_fell' : 'debrief.line_alive', { plan: `${pv.planIsLowerBound ? '≥ ' : ''}${num(pv.planLifetimeDays)}`, days: num(flown) })} testId="debrief">
          <p className="sp-lead">{t(pv.sunTookDays > 0 ? 'debrief.sun_took' : pv.sunTookDays < 0 ? 'debrief.sun_gave' : 'debrief.sun_even', { days: num(Math.abs(pv.sunTookDays)) })}{!fell && ` ${t('debrief.by_forecast')}`}</p>
          {won !== null && <Warning level="note" title={t(won ? 'debrief.challenge_won' : 'debrief.challenge_lost')} live={false} />}
          <Segmented hideLabel label={t('act.debrief')} value={tab} onChange={setTab} testId="tab" options={[{ id: 'why', text: t('debrief.why') }, { id: 'pictures', text: t('debrief.pictures') }, { id: 'storms', text: t('debrief.storms') }]} />
          {tab === 'why' && (
            <>
              <HeightChart truth={r} plan={flight.plan} day={end} marks={marks} />
              {cadet ? (
                <ol className="sp-why">
                  <li>{t(pv.sunTookDays > 0 ? 'story.sun' : 'story.sun_kind', { x: num(Number(r.causes.find((c) => c.id === 'density')?.effect.value ?? 1), 1) })}</li>
                  {slip > 0 && <li>{t('story.slip', { months: num(slip) })}</li>}
                  <li>{t('story.goals', { met: num(met), of: num(r.score.requirements.length), stars: num(o?.totals.stars ?? 0), max: num(o?.totals.maxStars ?? 0) })}</li>
                </ol>
              ) : <ol className="sp-why">{r.causes.map((c) => <li key={c.id} className={c.sun ? 'is-sun' : undefined}>{tx.msg(c.label)}</li>)}</ol>}
              <h3 className="sp-engraved">{t('brief.objectives')}</h3>
              <GoalGauges goals={r.score.requirements} flown />
              {!cadet && (
                <>
                  <Readout id="score" value={`${num(r.score.total)} / ${num(100)}`} tag="balanced" />
                  <SunStrip date={r.timeline[0]!.date} end={r.timeline[end]!.date} />
                  <p className="sp-read__note">{t('debrief.sources')}</p>
                </>
              )}
            </>
          )}
          {tab === 'pictures' && o && (
            <>
              <p>{t('debrief.stars', { stars: num(o.totals.stars), max: num(o.totals.maxStars), home: num(o.totals.stripsHome), lost: num(o.totals.stripsLost) })}</p>
              <ul className="sp-orders-list">
                {o.orders.map((x) => {
                  const p = x.stripsHome ? nearest(x.strips.find((s) => s.homeDay !== null)?.date ?? x.opensDate) : null;
                  return (
                    <li key={x.id} data-status={x.status}>
                      {p ? <img src={import.meta.env.BASE_URL + p.src} alt="" loading="lazy" /> : <span className="sp-orders-list__none"><Icon name="close" /></span>}
                      <div><b>{t(x.kind === 'flood' ? 'order.flood' : 'order.n', { n: num(x.n), of: num(o.orders.length) })}</b><span className="sp-stars" role="img" aria-label={t('order.stars', { n: num(x.stars) })}>{[1, 2, 3].map((n) => <i key={n} data-on={n <= x.stars} />)}</span>
                        <p>{x.why ? tx.msg(x.why) : ''}</p>{p && <small>{t('order.picture', { date: tx.date(p.date) })}</small>}</div>
                    </li>
                  );
                })}
              </ul>
              {pics[0] && <p className="sp-read__note">{t('debrief.pictures_note')} <bdi>{pics[0].credit}</bdi></p>}
              <Tag kind="balanced" />
            </>
          )}
          {tab === 'storms' && (
            <>
              <p>{t('debrief.storms_met', { all: num(storms.length), calls: num(calls.length) })}</p>
              <ul className="sp-calls">
                {calls.map((s) => (
                  <li key={s.id}>
                    <Icon name={s.policy === 'safe-mode' ? 'shield' : 'storm'} size={20} />
                    <div><b>{tx.date(s.date)} · {t('storm.kp', { kp: num(s.kp) })}</b>
                      <p>{t(s.policy === 'safe-mode' ? 'call.safe' : s.reset ? 'call.reset' : 'call.fine', { n: num(s.stripsLost.length) })}</p>
                      {team && votes[s.id] && <p className="sp-calls__votes">{ROLES.filter((x) => votes[s.id]![x]).map((x) => <span key={x}><StationGlyph role={x} size={18} /> {names[x]?.trim() || t(`role.${x}.short`)}: {t(votes[s.id]![x] === 'safe-mode' ? 'storm.safe' : 'storm.ride')}</span>)}</p>}
                    </div>
                  </li>
                ))}
              </ul>
              {!calls.length && <p className="sp-small">{t('debrief.no_calls')}</p>}
            </>
          )}
        </Panel>
        <Panel label={t('debrief.one_change')} tone="lapis" className="sp-panel--fixed" testId="fix">
          <p>{fix === undefined ? t('fix.working') : fixText ?? t('fix.none')}</p>
          {fix && <p className="sp-small">{t('fix.gain', { n: num(fix.gain) })}</p>}
          <div className="sp-actions">
            {fix && <Button look="primary" data-autofocus control="debrief.fix" onClick={() => void flyAgain(fix.design, 'planning')} testId="fly-fix">{t('fix.fly')}</Button>}
            <Button look={fix === null ? 'primary' : 'key'} control="debrief.fix" onClick={() => void flyAgain(undefined, 'planning')} testId="fly-again">{t('debrief.change_plan')}</Button>
            <Button look="quiet" onClick={() => void flyAgain(undefined, 'hangar')} testId="to-bench">{t('debrief.change_build')}</Button>
            <Button look="quiet" onClick={() => void director.go('archive')} testId="to-archive">{t('act.archive')}</Button>
          </div>
        </Panel>
      </Dock>
    </HudLayer>
  );
}

const scene: SceneModule = {
  id: 'debrief', space: 'site', mood: 'control', places: ['control', 'hall'], music: 'hall', next: ['planning', 'archive'],
  World, Hud, preload: () => Promise.resolve(),
  arrival: { position: [8.0, 4.22, -11.75], target: [ROOM.globe[0] - 0.05, ROOM.globe[1] + 0.02, ROOM.globe[2]], fov: 40, keep: 0.55, look: { yaw: 0.6, pitch: 0.3 } },
};
export default scene;
