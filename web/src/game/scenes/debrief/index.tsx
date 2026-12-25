// Debrief: a moment in the control room, then a wall. On the table the flight runs again beside its promise while one
// sentence is said in three beats. Then the sheets go up: what it was, why, the photographs, the storms, the crew.
// One change, found by flying the alternatives under the same Sun, and one button that flies it, from the first second.
import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useMission } from '../../../store';
import { audio } from '../../audio';
import type { RoleId, SceneModule } from '../../core/contracts';
import { people } from '../../core/crew';
import { useDirector, director } from '../../core/director';
import { dressingOf, floodPicture } from '../../core/dressing';
import { challengeResult, flyAgain, lastDay, slipMonths, useGame } from '../../core/mission';
import { printCard } from '../../hud/photo';
import { useText } from '../../core/text';
import { Button, Dock, HeightChart, HudLayer, Icon, StationGlyph, Tag } from '../../hud';
import { hush } from '../../hud/kit';
import { BoardFoot, Sheet, useRoom } from '../../hud/paper';
import { loadControlRoom, ROOM } from '../../places/ControlRoom';
import { L } from '../archive/wall';
import { advise } from './change';
import { awards, calls, crewWas, unanimous } from './crewtalk';
import { COLUMNS, finishRun, openDebrief, useDebrief } from './state';
import { PRINT_L, World, isNarrow, printsOf } from './World';
import './debrief.css';

function useFlight(): NonNullable<ReturnType<typeof useMission.getState>['flight']> { return useMission((s) => s.flight)!; }
export function Stars({ n, of = 3 }: { n: number; of?: number }): React.JSX.Element {
  const { t, num } = useText();
  return <span className="sp-stars" role="img" aria-label={t('order.stars', { n: num(n) })}>{Array.from({ length: of }, (_, i) => <i key={i} data-on={i < n} />)}</span>;
}

// ---- the sentence -------------------------------------------------------------------------------
interface Beat { key: string; days: number | null; tone: 'plan' | 'real' | 'sun' }
/** Promised, allowed, taken. The same three numbers the engine gives; nothing is worked out here but the sign. */
function useBeats(): Beat[] {
  const flight = useFlight();
  return useMemo(() => {
    const { planVsTruth: p, outcome } = flight.truth;
    const fell = outcome.kind === 'reentered';
    return [
      { key: p.planIsLowerBound ? 'verdict.promised_least' : 'verdict.promised', days: p.planLifetimeDays, tone: 'plan' },
      { key: fell ? 'verdict.allowed' : 'verdict.so_far', days: fell ? p.truthLifetimeDays : lastDay(), tone: 'real' },
      p.sunTookDays === 0 ? { key: 'verdict.even', days: null, tone: 'sun' }
        : { key: `verdict.${p.sunTookDays > 0 ? 'took' : 'gave'}${fell ? '' : '_forecast'}`, days: Math.abs(p.sunTookDays), tone: p.sunTookDays > 0 ? 'sun' : 'real' },
    ];
  }, [flight]);
}
function Verdict(): React.JSX.Element {
  const { t, num, date } = useText();
  const flight = useFlight();
  const beats = useBeats();
  const beat = useDebrief((s) => s.beat);
  const day = useDebrief((s) => s.day);
  const step = useDebrief((s) => s.step);
  const full = beats.map((b) => `${t(b.key)} ${b.days === null ? '' : t('box.days', { n: num(b.days) })}`).join('. ');
  return (
    <div className="sp-verdict" data-testid="debrief">
      <p className="sp-hidden" aria-live="polite">{step === 'said' ? full : ''}</p>
      <div aria-hidden="true">
        {beats.map((b, i) => {
          // Ours counts up with the flight; it is on screen from the first day.
          const on = i === 0 ? beat >= 1 : i === 1 ? beat >= 2 || day > 0 : beat >= 3;
          return (
            <p key={b.key} data-on={on} data-tone={b.tone} data-live={i === 1 && beat < 2}>
              <span>{t(i === 1 && beat < 2 ? 'verdict.day' : b.key)}</span>
              {b.days !== null && <b className="sp-num">{i === 1 && beat < 2 ? num(day) : t('box.days', { n: num(b.days) })}</b>}
            </p>
          );
        })}
      </div>
      <p className="sp-verdict__date sp-num" aria-hidden="true" data-on={day > 0}>{date(flight.truth.timeline[Math.min(day, lastDay())]!.date)}</p>
    </div>
  );
}

/** Jeddah's own question, before any number of ours: were we there, could we see. */
function Flood(): React.JSX.Element | null {
  const { t, num, date, msg } = useText();
  const flight = useFlight();
  const e = flight.truth.eventReplay;
  if (!e) return null;
  const id = flight.design.scenarioId;
  // The day itself is all cloud, and that is the point. The next morning's picture of the same ground shows what lay under it.
  const after = new Date(Date.parse(e.date) + 86_400_000).toISOString().slice(0, 10);
  const shots = [{ key: 'day', pic: floodPicture(id, e.date) }, { key: 'after', pic: floodPicture(id, after) }];
  const city = dressingOf(id).target;
  const at = flight.truth.timeline.find((d) => d.date === e.date);
  const launched = flight.truth.timeline[0]!.date;
  const good = e.looks.find((l) => l.usable);
  const order = flight.truth.operations?.orders.find((o) => o.kind === 'flood');
  return (
    <div className="sp-flood" data-testid="flood">
      {shots[0]!.pic && (
        <figure>
          <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><filter id="cloud-print" colorInterpolationFilters="sRGB"><feComponentTransfer>{(['R', 'G', 'B'] as const).map((c) => React.createElement(`feFunc${c}`, { key: c, type: 'gamma', exponent: 4.2, amplitude: 0.93 }))}</feComponentTransfer></filter></svg>
          <div className="sp-flood__pair">
            {shots.map(({ key, pic }) => pic?.bbox && (
              <div key={key} data-shot={key}>
                <span className="sp-flood__shot">
                  <img src={import.meta.env.BASE_URL + pic.src} alt={t(`flood.alt_${key}`, { date: date(pic.date) })} />
                  <i style={{ left: `${((city.lon - pic.bbox[1]) / (pic.bbox[3] - pic.bbox[1])) * 100}%`, top: `${((pic.bbox[2] - city.lat) / (pic.bbox[2] - pic.bbox[0])) * 100}%` }} />
                </span>
                <b>{t(`flood.shot_${key}`)}</b><span className="sp-num">{date(pic.date)}</span>
              </div>
            ))}
          </div>
          <figcaption><small>{t('flood.credit')} <bdi>{shots[0]!.pic.credit}</bdi></small></figcaption>
        </figure>
      )}
      <dl>
        <div data-yes={e.alive}><dt>{t('flood.there')}</dt><dd><b>{t(e.alive ? 'flood.yes' : 'flood.no')}</b> {e.alive ? t('flood.up', { km: num(at?.altitudeKm ?? 0) }) : e.reentryBeforeEvent && e.reentryDate ? t('flood.fell', { date: date(e.reentryDate) }) : t('flood.late', { date: date(launched) })}</dd></div>
        {e.alive && <div data-yes={Boolean(good)}><dt>{t('flood.see')}</dt><dd><b>{t(good ? 'flood.yes' : 'flood.no')}</b> {good ? t(`flood.${good.camera}`, { date: date(good.date) }) : e.looks.length ? t('flood.cloud') : t('flood.no_pass')}</dd></div>}
      </dl>
      {order && <p className="sp-flood__order"><Stars n={order.stars} /> {order.why ? msg(order.why) : ''}</p>}
    </div>
  );
}

// ---- the sheets ---------------------------------------------------------------------------------
function FlightSheet(): React.JSX.Element {
  const tx = useText();
  const { t, num } = tx;
  const flight = useFlight();
  const { truth: r } = flight;
  const p = r.planVsTruth;
  const end = lastDay();
  const fell = r.outcome.kind === 'reentered';
  const o = r.operations;
  const won = challengeResult(r);
  const marks = [...(o?.storms ?? []).filter((s) => s.day <= end).map((s) => ({ day: s.day, kind: 'storm' as const })), ...(o?.orders ?? []).flatMap((x) => x.strips.flatMap((s) => (s.homeDay !== null ? [{ day: s.homeDay, kind: 'picture' as const }] : [])))];
  return (
    <Sheet id="flight" layout={L} className="sp-flightcard">
      <p className="sp-engraved">{t(`mission.${flight.design.scenarioId}.short`)} · {tx.month(r.timeline[0]!.date.slice(0, 7))}</p>
      <h2>{t('debrief.line_plan', { plan: num(p.planLifetimeDays) })} <span>{t(fell ? 'debrief.line_fell' : 'debrief.line_alive', { days: num(fell ? p.truthLifetimeDays : end) })}</span></h2>
      <HeightChart truth={r} plan={flight.plan} day={end} marks={marks} />
      <div className="sp-flightcard__tally">
        <p><b className="sp-num">{num(o?.totals.stars ?? 0)}<small>/{num(o?.totals.maxStars ?? 0)}</small></b>{t('tally.stars')}</p>
        <p><b className="sp-num">{num(r.score.requirementsMet)}<small>/{num(r.score.requirements.length)}</small></b>{t('tally.jobs')}</p>
        <p><b className="sp-num">{num(r.score.total)}<small>/{num(100)}</small></b>{t('tally.score')}</p>
      </div>
      <p className="sp-small"><Tag kind="balanced" /></p>
      <p className={`sp-rule ${r.disposal.fcc.pass ? 'is-met' : 'is-missed'}`}><Icon name={r.disposal.fcc.pass ? 'ok' : 'warn'} size={18} /><span>{t(r.disposal.fcc.pass ? 'rule.kept' : 'rule.broken', { years: num(r.disposal.lifetimeYears, 1), limit: num(r.disposal.fcc.limitYears) })}</span></p>
      {won !== null && <p className={`sp-rule ${won ? 'is-met' : 'is-missed'}`}><Icon name={won ? 'ok' : 'close'} size={18} /><b>{t(won ? 'debrief.challenge_won' : 'debrief.challenge_lost')}</b></p>}
    </Sheet>
  );
}

function useChange(): { label: string | null; what: string; gain: string | null; bench: boolean } {
  const { t, num, month } = useText();
  const flight = useFlight();
  const a = useDebrief((s) => s.advice);
  if (!a) return { label: null, what: t('fix.working'), gain: null, bench: false };
  const c = a.change;
  if (a.needsRadar) return { label: null, what: t('fix.radar'), gain: null, bench: true };
  if (!c) return { label: null, what: t('fix.none'), gain: null, bench: true };
  const p = { km: num(c.design.orbit.altitudeKm), old: num(flight.design.orbit.altitudeKm), date: month(c.design.launchDate.slice(0, 7)) };
  const gain = [c.jobs > 0 ? t('fix.jobs', { n: num(c.jobs) }) : null, c.days > 20 && c.kind !== 'pointing' ? t('fix.days', { n: num(c.days) }) : null, t('fix.points', { n: num(c.gain) })].filter(Boolean).join(' · ');
  const odds = a.odds ? t('fix.odds', { won: num(a.odds.won), of: num(a.odds.of) }) : null;
  return { label: t(`fix.do.${c.kind}`, p), what: t(`fix.${c.kind}`, p), gain: odds ?? gain, bench: false };
}
function FixSheet(): React.JSX.Element {
  const { t } = useText();
  const c = useChange();
  return (
    <Sheet id="fix" layout={L} className="sp-fixslip">
      <p className="sp-engraved">{t('debrief.one_change')}</p>
      <h3>{c.what}</h3>
      {c.gain && <p>{c.gain}</p>}
    </Sheet>
  );
}

/** The days as a bill: what was promised, what changed it, what was left. It adds up because the engine's causes do. */
function WhySheet(): React.JSX.Element {
  const tx = useText();
  const { t, num, date } = tx;
  const flight = useFlight();
  const { truth: r } = flight;
  const p = r.planVsTruth;
  const by = (id: string): (typeof r.causes)[number] | undefined => r.causes.find((c) => c.id === id);
  const slip = by('launch-slip');
  const rows: { key: string; days: number; sun?: boolean; months?: number }[] = [];
  const sun = by('sun');
  if (sun) rows.push({ key: 'bill.sun', days: sun.effect.value, sun: true });
  if (slip) rows.push({ key: 'bill.slip', days: Number(slip.label.params.days ?? 0), months: slip.effect.value });
  const rest = p.truthLifetimeDays - p.planLifetimeDays - rows.reduce((n, x) => n + x.days, 0);
  if (rest !== 0 && !p.planIsLowerBound) rows.push({ key: 'bill.rest', days: rest });
  const thick = Number(by('density')?.effect.value ?? 1);
  const signed = (n: number): string => `${n < 0 ? '−' : '+'}${num(Math.abs(n))}`;
  const storm = by('storm');
  const fell = r.outcome.kind === 'reentered';
  return (
    <Sheet id="why" layout={L}>
      <h3>{t('debrief.why')}</h3>
      <table className="sp-tally"><tbody>
        <tr><th scope="row">{t('bill.promised')}</th><td>{p.planIsLowerBound ? '≥ ' : ''}{num(p.planLifetimeDays)}</td></tr>
        {rows.map((x) => <tr key={x.key} className={x.sun ? 'is-sun' : undefined}><th scope="row">{t(x.key, { months: num(x.months ?? 0) })}</th><td><bdi>{signed(x.days)}</bdi></td></tr>)}
        <tr className="is-sum"><th scope="row">{t(fell ? 'bill.sum' : 'bill.sum_forecast')}</th><td>{num(p.truthLifetimeDays)}</td></tr>
      </tbody></table>
      <p>{t(Math.abs(thick - 1) < 0.05 ? 'story.sun_near' : thick > 1 ? 'story.sun' : 'story.sun_kind', { x: num(thick, 1) })}</p>
      {!tx.cadet && storm && <p className="sp-small">{t('bill.storm', { kp: num(Number(storm.label.params.kp), 1), date: date(String(storm.label.params.date)), km: num(Math.abs(storm.effect.value), 2) })}</p>}
      <ul className="sp-checks">
        {r.score.requirements.map((g) => {
          const unit = (v: number): string => (g.unit === 'USD' ? tx.usd(v) : `${num(v, Math.abs(v) < 10 && v % 1 !== 0 ? 1 : 0)} ${t(`unit.${g.unit}`)}`);
          return <Goal key={g.id} id={g.id} met={g.met} line={t(g.value < 0 ? 'goal.never' : g.met ? 'goal.met' : 'goal.missed', { x: unit(g.value), target: t(`goal.${g.id}.target`, { x: unit(g.target) }) })} />;
        })}
      </ul>
      {!tx.cadet && <p className="sp-small">{t('debrief.sources')}</p>}
    </Sheet>
  );
}

/** One goal. A Cadet taps it for the name an engineer uses, the exact value and what it means. */
function Goal({ id, met, line }: { id: string; met: boolean; line: string }): React.JSX.Element {
  const { t, cadet, exact } = useText();
  const [open, setOpen] = useState(false);
  return (
    <li className={met ? 'is-met' : 'is-missed'}>
      <Icon name={met ? 'ok' : 'close'} size={18} />
      <span>
        {cadet ? <button type="button" className="sp-term" aria-expanded={open} onClick={() => { audio.play('ui.tick'); setOpen(!open); }}>{t(`goal.${id}`)}</button> : t(`goal.${id}`)}
        {cadet && open && <small><b>{exact(`term.goal_${id}`)}.</b> {t(`why.goal_${id}`)}</small>}
        {(!met || !cadet || open) && <small>{line}</small>}
      </span>
    </li>
  );
}

function PhotoSheets(): React.JSX.Element | null {
  const tx = useText();
  const { t, num, date } = tx;
  const flight = useFlight();
  const prints = useMemo(printsOf, [flight]);
  const o = flight.truth.operations;
  if (!o) return null;
  return (
    <>
      <Sheet id="photos" layout={L} className="sp-photos">
        <h3>{t(o.totals.stripsHome ? 'photos.home' : 'photos.none', { home: num(o.totals.stripsHome) })}{o.totals.stripsLost > 0 && ` ${t('photos.lost', { lost: num(o.totals.stripsLost) })}`}</h3>
        <p className="sp-small">{t('photos.note')}</p>
      </Sheet>
      {prints.map((p) => {
        const x = o.orders[p.order]!;
        return (
          <Sheet key={p.id} id={p.id} layout={PRINT_L} photo={p.date ? t('photos.alt', { date: date(p.date) }) : t('order.none')} className="sp-print">
            <p>{x.kind === 'flood' ? t('order.flood') : t('photos.order', { n: num(x.n) })} <Stars n={x.stars} /></p>
            <small>{p.date ? `NASA, ${date(p.date)}` : t(x.status === 'never' ? 'photos.gone' : 'photos.empty')}</small>
          </Sheet>
        );
      })}
    </>
  );
}

function StormSheet(): React.JSX.Element {
  const { t, num, date } = useText();
  const flight = useFlight();
  const end = lastDay();
  const storms = flight.truth.operations?.storms.filter((s) => s.day <= end) ?? [];
  // What cost something first, then the strongest; read in the order of the flight.
  const met = storms.filter((s) => s.stops || s.decided).sort((a, b) => b.stripsLost.length - a.stripsLost.length || b.kp - a.kp).slice(0, 5).sort((a, b) => a.day - b.day);
  const more = storms.length - met.length;
  return (
    <Sheet id="storms" layout={L}>
      <h3>{t(storms.length ? 'storms.title' : 'storms.none', { n: num(storms.length) })}</h3>
      {met.length > 0 && (
        <ul className="sp-calls">
          {met.map((s) => {
            const lost = s.stripsLost.length;
            const what = s.policy === 'safe-mode' ? (s.passAtStake ? 'call.safe_pass' : 'call.safe') : s.reset ? (lost ? 'call.reset' : 'call.reset_free') : 'call.fine';
            return <li key={s.id} data-cost={lost > 0 || undefined}><Icon name={s.policy === 'safe-mode' ? 'shield' : 'storm'} size={20} /><p><b>{date(s.date)} · {t('storm.kp', { kp: num(s.kp, 1) })}</b>{t(what, { n: num(lost) })}</p></li>;
          })}
        </ul>
      )}
      {storms.length > 0 && more > 0 && <p className="sp-small">{t(met.length ? 'storms.rest' : 'debrief.no_calls', { n: num(more) })}</p>}
    </Sheet>
  );
}

function CrewSheet(): React.JSX.Element {
  const { t, num } = useText();
  const flight = useFlight();
  const names = useMission((s) => s.names);
  const votes = useGame((s) => s.votes);
  const list = useMemo(() => calls(flight.truth, votes), [flight, votes]);
  const verdicts = useMemo(() => awards(list), [list]);
  const who = (r: RoleId): string => names[r]?.trim() || t(`role.${r}.short`);
  const o = flight.truth.operations;
  const did: Record<RoleId, string> = {
    'systems-lead': t(o?.storms.some((s) => !s.decided && s.policy === 'safe-mode') ? 'did.lead_safe' : 'did.lead_ride'),
    science: t('did.science', { n: num(o?.totals.stripsHome ?? 0) }),
    'power-spacecraft': t('did.power', { n: num(Math.min(...flight.truth.timeline.slice(0, lastDay() + 1).map((d) => d.batteryPct))) }),
    'orbit-comms': t(slipMonths(flight) > 0 ? 'did.orbit_late' : 'did.orbit', { km: num(flight.design.orbit.altitudeKm), months: num(slipMonths(flight)) }),
  };
  const together = unanimous(list);
  return (
    <Sheet id="crew" layout={L} testId="crew-sheet">
      <h3>{t('crew.called')}</h3>
      <ul className="sp-awards">
        {people(names).map((mine) => {
          const r = mine[0]!;
          const v = verdicts.find((x) => mine.includes(x.role));
          return <li key={r}><StationGlyph role={r} size={30} /><p><b>{who(r)}</b>{v ? `${t(`award.${v.award}`)} ${t('award.count', { right: num(v.right), of: num(v.of) })}` : did[r]}</p></li>;
        })}
      </ul>
      {list.length > 0 && <p className="sp-small">{t('crew.together', { right: num(crewWas(list)), of: num(list.length) })}{list.length > 1 && together === list.length ? ` ${t('crew.unanimous')}` : ''}</p>}
    </Sheet>
  );
}

// ---- keys ---------------------------------------------------------------------------------------
/** The one change first and largest. It can be pressed as soon as the sentence has been said. */
function Again({ wall }: { wall?: boolean }): React.JSX.Element {
  const tx = useText();
  const { t } = tx;
  const c = useChange();
  const advice = useDebrief((s) => s.advice);
  const flight = useFlight();
  const col = useDebrief((q) => q.col);
  const good = flight.truth.score.requirements.every((r) => r.met);
  return (
    <>
      {advice?.change && !c.bench && <Button look="primary" data-autofocus control="debrief.fix" onClick={() => void flyAgain(advice.change!.design, 'planning', undefined, Boolean(advice.odds))} testId="fly-fix">{c.label}</Button>}
      {c.bench && <Button look="primary" data-autofocus control="debrief.fix" onClick={() => void flyAgain(undefined, 'hangar')} testId="fly-fix">{t(advice?.needsRadar ? 'fix.do.radar' : 'debrief.change_build')}</Button>}
      {!advice && <Button look="primary" disabled testId="fix-wait">{t('fix.working')}</Button>}
      {wall ? (!isNarrow() || col === 'flight') && ( // on a phone the other pages keep their room for the papers
        <>
          <Button control="debrief.fix" onClick={() => void flyAgain(undefined, 'planning')} testId="fly-again">{t('debrief.change_plan')}</Button>
          {!(c.bench && !advice?.needsRadar) && <Button look="quiet" onClick={() => void flyAgain(undefined, 'hangar')} testId="to-bench">{t('debrief.change_build')}</Button>}
          <Button look="quiet" onClick={() => { if (good) useGame.setState({ picked: false }); void director.go(good ? 'briefing' : 'archive'); }} testId={good ? 'to-next' : 'to-archive'}>{t(good ? 'debrief.new_mission' : 'act.archive')}</Button>
          <Button look="quiet" onClick={() => void printCard(useGame.getState().past.length, tx)} testId="print-card">{t('card.make')}</Button>
        </>
      ) : <Button onClick={() => useDebrief.setState({ step: 'wall' })} testId="see-why">{t('debrief.see_why')}</Button>}
    </>
  );
}
function Pager(): React.JSX.Element {
  const { t, num, dir } = useText();
  const col = useDebrief((s) => s.col);
  const i = COLUMNS.indexOf(col);
  const go = (d: number): void => { audio.play('ui.page'); useDebrief.setState({ col: COLUMNS[(i + d + COLUMNS.length) % COLUMNS.length]! }); };
  const arrow = (d: number): React.JSX.Element => <button type="button" className="sp-round" aria-label={t(d < 0 ? 'wall.back' : 'wall.next')} onClick={() => go(d)} data-testid={d < 0 ? 'col-back' : 'col-next'}><span aria-hidden="true" dir="ltr">{(d < 0) === (dir === 'ltr') ? '‹' : '›'}</span></button>;
  return <div className="sp-pager">{arrow(-1)}<span className="sp-num" aria-live="polite">{t(`wall.${col}`)} <small>{num(i + 1)}/{num(COLUMNS.length)}</small></span>{arrow(1)}</div>;
}

function Hud(): React.JSX.Element | null {
  const { t } = useText();
  const flight = useMission((s) => s.flight);
  const team = useMission((s) => s.teamMode);
  const step = useDebrief((s) => s.step);
  const travelling = useDirector((s) => s.travelling);
  const advice = useDebrief((s) => s.advice);
  useRoom();
  useLayoutEffect(() => { hush(); openDebrief(); return openDebrief; }, []);
  // Flying the alternatives takes the engine a moment: one at a time, while the flight is told.
  useEffect(() => (flight && !travelling ? advise(flight.design, flight.truth, (a) => useDebrief.setState({ advice: a })) : undefined), [flight, travelling]);
  const hasAdvice = Boolean(advice);
  useEffect(() => {
    if (step === 'said' || (step === 'wall' && hasAdvice)) document.querySelector<HTMLElement>('[data-testid="fly-fix"]')?.focus({ preventScroll: true });
  }, [step, hasAdvice]);
  if (!flight) return null;
  if (step === 'wall') {
    return (
      <HudLayer className="sp-debrief">
        <FlightSheet /><FixSheet /><WhySheet /><PhotoSheets /><StormSheet />{team && <CrewSheet />}
        <BoardFoot label={t('act.debrief')}>{isNarrow() && <Pager />}<div className="sp-again" data-testid="fix"><Again wall /></div></BoardFoot>
      </HudLayer>
    );
  }
  return (
    <HudLayer className="sp-debrief">
      <Dock side="start" wide label={t('act.debrief')}>
        {step === 'flood' ? <Flood /> : <Verdict />}
        <div className="sp-again" data-testid={step === 'said' ? 'fix' : undefined}>
          {step === 'flood' && <Button look="primary" data-autofocus onClick={() => useDebrief.setState({ step: 'run' })} testId="flood-on">{t('flood.on')}</Button>}
          {step === 'run' && <Button look="quiet" data-autofocus cue="" onClick={finishRun} testId="skip-replay">{t('common.skip')}</Button>}
          {step === 'said' && <Again />}
        </div>
      </Dock>
    </HudLayer>
  );
}

const scene: SceneModule = {
  id: 'debrief', space: 'site', mood: 'control', places: ['control', 'hall'], music: 'end', next: ['planning', 'archive'],
  World, Hud, preload: () => loadControlRoom().then(() => undefined),
  arrival: { position: [8.0, 4.22, -11.75], target: [ROOM.globe[0] - 0.05, ROOM.globe[1] + 0.02, ROOM.globe[2]], fov: 40, keep: 0.55, look: { yaw: 0.6, pitch: 0.3 } },
};
export default scene;
