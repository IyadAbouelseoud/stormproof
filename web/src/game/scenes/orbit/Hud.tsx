// Mission control over the picture. Cadet: the day, the height, the pictures. Engineer: the telemetry.
// Along the bottom, time. When something needs the player, one card with the choice and what hangs on it.
import React, { useEffect, useMemo } from 'react';
import { CONSTANTS, orbitPhysics } from '../../../engineAdapter';
import { useMission } from '../../../store';
import { audio } from '../../audio';
import { BASE_RATE, SPEEDS, flightClock, useClock } from '../../core/clock';
import type { StormPolicy, StripAction } from '../../core/contracts';
import { useCrew } from '../../core/crew';
import { director, useDirector } from '../../core/director';
import { dressingOf } from '../../core/dressing';
import { useKeys } from '../../core/input';
import { lastDay, setStandingOrder, useGame } from '../../core/mission';
import { useReducedMotion } from '../../core/settings';
import { skyAt } from '../../core/sky';
import { useText } from '../../core/text';
import { Badge, Button, Choice, Dock, Foot, HudLayer, Icon, Panel, Prompt, Readout, Segmented, Switch, Tag, VotePanel, Warning, type Tone } from '../../hud';
import { TURN_SECONDS } from '../../sky/orbitView';
import { answerStorm, answerStrip, askCrew, carryOn, eventDay, finish, fly, homeSoFar, operations, orderNow, setEveryStorm, starsSoFar, stripNow, useOps, type Order, type StripShown } from './ops';
import './orbit.css';

const STRIP_ICON: Record<StripShown, string> = { due: 'clock', 'on-board': 'hold', home: 'ok', lost: 'fail', missed: 'close', never: 'close' };
function Strips({ order, day, asking }: { order: Order; day: number; asking: string | null }): React.JSX.Element {
  const { t } = useText();
  const o = operations()!;
  return (
    <ul className="sp-strips">
      {order.strips.map((s) => {
        const st = stripNow(s, day, o, asking);
        return <li key={s.id} data-state={st}><Icon name={STRIP_ICON[st]} size={16} /><span>{t(`strip.${st}`)}</span></li>;
      })}
    </ul>
  );
}

function Telemetry(): React.JSX.Element {
  const tx = useText();
  const { t, num, cadet } = tx;
  const day = useClock((s) => Math.floor(s.day));
  const flight = useMission((s) => s.flight)!;
  const { mode, stop } = useOps();
  const s = useMemo(() => skyAt(flight, day), [flight, day]);
  const o = operations();
  const gap = s.ghostAltitudeKm === null ? null : s.ghostAltitudeKm - s.altitudeKm;
  const state = s.altitudeKm < 250 ? 'danger' : gap !== null && gap > 4 ? 'lower' : gap !== null && gap < -4 ? 'higher' : 'fine';
  const tone: Tone = state === 'danger' ? 'bad' : state === 'lower' ? 'warn' : 'plain';
  const asking = stop?.kind === 'storm' && mode === 'stopped' ? stop.id : null;
  const order = o && orderNow(o, day);
  const d = flight.truth.timeline[Math.min(day, flight.truth.timeline.length - 1)]!;
  return (
    <div className="sp-tele">
      <Panel kind="glass" testId="telemetry">
        <p className="sp-tele__day"><span className="sp-num">{t('ops.day', { day: num(day) })}</span> <small>{tx.date(s.date)}</small></p>
        <Readout id="height" value={`${num(s.altitudeKm, cadet ? 0 : 1)} ${t('unit.km')}`} plain={t(`height.${state}`, { x: num(s.altitudeKm) })} tone={tone} testId="height" />
        {gap !== null && Math.abs(gap) > 1 && <Readout id="gap" value={`${gap > 0 ? '−' : '+'}${num(Math.abs(gap), cadet ? 0 : 1)} ${t('unit.km')}`} plain={t(gap > 0 ? 'gap.below' : 'gap.above', { x: num(Math.abs(gap)) })} tone="forecast" />}
        {o && <Readout id="pictures" value={t('ops.home_of', { n: num(homeSoFar(o, day)), stars: num(starsSoFar(o, day)), max: num(o.totals.maxStars) })} plain={t('ops.home', { n: num(homeSoFar(o, day)) })} testId="pictures" />}
        {!cadet && (
          <>
            <Readout id="density" value={`×${num(s.densityRatio, 2)}`} />
            <Readout id="f107" value={s.f107 === null ? t('ops.no_reading') : num(s.f107)} tag={s.forecast ? 'forecast' : undefined} />
            <Readout id="kp" value={s.kp === null ? t('ops.no_reading') : num(s.kp, 1)} tone={(s.kp ?? 0) >= 7 ? 'sun' : 'plain'} />
            <Readout id="memory" value={`${num(d.dataStoredMB)} MB`} />
            {o && <Readout id="contact" value={`${num(o.contactCheck.propagatedMinPerDay, 1)} ${t('unit.min/day')}`} />}
            <Readout id="orbits" value={num((day * 1440) / orbitPhysics(flight.design).periodMin)} />
          </>
        )}
      </Panel>
      {order && (
        <Panel kind="glass" className="sp-tele__order" testId="order">
          <p className="sp-tele__line">{t(order.kind === 'flood' ? 'order.flood' : 'order.n', { n: num(order.n), of: num(o!.orders.length) })}</p>
          <Strips order={order} day={day} asking={asking} />
        </Panel>
      )}
    </div>
  );
}

function TimeBar(): React.JSX.Element {
  const tx = useText();
  const { t, num } = tx;
  const day = useClock((s) => Math.floor(s.day));
  const { speed, playing } = useClock();
  const { mode } = useOps();
  const flight = useMission((s) => s.flight)!;
  const o = operations();
  const plan = flight.plan.lifetimeDays;
  // How far the bar reaches is the promise, not the truth: the player must not read the end off it.
  const span = Math.max(plan, day + 30);
  const can = mode === 'flying' || mode === 'ready';
  const press = (): void => { if (mode === 'ready') fly(); else if (can) { audio.play('ui.tick'); flightClock.toggle(); } };
  useKeys({
    ' ': press,
    '+': () => flightClock.setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(speed as 1) + 1)]!),
    '-': () => flightClock.setSpeed(SPEEDS[Math.max(0, SPEEDS.indexOf(speed as 1) - 1)]!),
  }, { active: can });
  return (
    <div className="sp-time" data-testid="time">
      <button type="button" className="sp-round sp-time__play" disabled={!can} aria-label={t(playing ? 'ops.pause' : 'ops.play')} onClick={press} data-testid="play"><Icon name={playing ? 'pause' : 'play'} size={24} /></button>
      <div className="sp-time__track" role="img" aria-label={t('ops.track', { day: num(day), plan: num(plan) })}>
        <span className="sp-time__done" style={{ inlineSize: `${(day / span) * 100}%` }} />
        {o?.orders.map((x) => <span key={x.id} className="sp-time__order" data-done={x.opensDay <= day} style={{ insetInlineStart: `${(x.opensDay / span) * 100}%` }} />)}
        <span className="sp-time__promise" style={{ insetInlineStart: `${(plan / span) * 100}%` }} />
        <span className="sp-time__label">{t(flight.plan.planVsTruth.planIsLowerBound ? 'ops.promised_least' : 'ops.promised', { days: num(plan) })}</span>
      </div>
      <Segmented hideLabel label={t('ops.speed')} value={String(speed)} onChange={(v) => flightClock.setSpeed(Number(v))} testId="speed" options={SPEEDS.map((x) => ({ id: String(x), text: tx.cadet ? `×${num(x, 2)}` : t('ops.rate', { x: num(x * BASE_RATE) }) }))} />
    </div>
  );
}

function StripCard(): React.JSX.Element | null {
  const tx = useText();
  const { t, num } = tx;
  const { stop } = useOps();
  const o = operations()!;
  const order = o.orders.find((x) => x.strips.some((s) => s.id === stop?.id));
  const strip = order?.strips.find((s) => s.id === stop?.id);
  if (!order || !strip || !stop) return null;
  const next = order.strips[strip.n];
  const wait = next?.day !== null && next?.day !== undefined && next.day > stop.day ? next.day - stop.day : null;
  const board = order.strips.filter((s) => stripNow(s, stop.day, o, null) === 'on-board').length;
  return (
    <Panel label={t(order.kind === 'flood' ? 'order.flood' : 'order.n', { n: num(order.n), of: num(o.orders.length) })} title={t('strip.taken', { n: num(strip.n), of: num(order.strips.length) })} testId="strip-card">
      <Strips order={order} day={stop.day} asking={null} />
      <p>{wait !== null ? t('strip.ask', { days: num(wait), board: num(board) }) : t('strip.ask_last', { board: num(board) })}</p>
      <Choice label={t('strip.choose')} onPick={(id) => answerStrip(id as StripAction)} options={[
        { id: 'send', control: 'strip.send', icon: 'send', title: t('strip.send'), body: t('strip.send_body', { board: num(board) }), testId: 'strip-send' },
        { id: 'hold', control: 'strip.hold', icon: 'hold', title: t('strip.hold'), body: t('strip.hold_body', { next: num(board + 1) }), testId: 'strip-hold' },
      ]} />
    </Panel>
  );
}

function StormCard(): React.JSX.Element | null {
  const tx = useText();
  const { t, num } = tx;
  const { stop, mode } = useOps();
  const team = useMission((s) => s.teamMode);
  const vote = useCrew((s) => s.vote);
  const flight = useMission((s) => s.flight)!;
  const storm = operations()!.storms.find((s) => s.id === stop?.id);
  useEffect(() => { if (team && stop?.kind === 'storm' && mode === 'stopped' && !useCrew.getState().vote) askCrew(stop.id); }, [team, stop, mode]);
  if (!storm) return null;
  const at = t(storm.stripsAtRisk.length ? (storm.passAtStake ? 'storm.stake_both' : 'storm.stake_board') : storm.passAtStake ? 'storm.stake_pass' : 'storm.stake_none', { n: num(storm.stripsAtRisk.length) });
  const label = `${tx.date(storm.date)} · ${t('storm.kp', { kp: num(storm.kp) })}`;
  if (mode === 'answer') {
    const key = storm.policy === 'safe-mode' ? 'storm.was_safe' : storm.reset ? (storm.stripsLost.length ? 'storm.was_reset_lost' : 'storm.was_reset') : 'storm.was_fine';
    return (
      <>
        <Panel label={label} title={t(key, { n: num(storm.stripsLost.length) })} testId="storm-answer">
          <p>{t(`${key}.body`)}</p>
          {!tx.cadet && <p className="sp-read__note">{t('storm.sinks', { a: num(flight.truth.timeline[storm.day]!.altitudeKm, 2), b: num(flight.truth.timeline[Math.min(storm.day + 2, flight.truth.timeline.length - 1)]!.altitudeKm, 2) })}</p>}
        </Panel>
        <div className="sp-actions sp-actions--dock"><Button look="primary" data-autofocus onClick={carryOn} testId="carry-on">{t('ops.carry_on')}</Button></div>
      </>
    );
  }
  return (
    <Panel label={label} title={t('storm.title')} tone="sun" testId="storm-card">
      <Warning level="danger" title={at} live={false} />
      {team && vote ? <VotePanel /> : !team && (
        <Choice label={t('storm.choose')} onPick={(id) => void answerStorm(id as StormPolicy)} options={[
          { id: 'ride-out', control: 'storm.vote', icon: 'picture', title: t('storm.ride_out'), body: t('storm.ride_out_desc', { pct: num(CONSTANTS.resetChancePct) }), testId: 'storm-ride' },
          { id: 'safe-mode', control: 'storm.vote', icon: 'shield', title: t('storm.safe_mode'), body: t('storm.safe_mode_desc'), testId: 'storm-safe' },
        ]} />
      )}
      <Tag kind="balanced" />
    </Panel>
  );
}

function FloodCard(): React.JSX.Element | null {
  const tx = useText();
  const { t } = tx;
  const { stop } = useOps();
  const flight = useMission((s) => s.flight)!;
  const replay = flight.truth.eventReplay;
  const pics = dressingOf(flight.design.scenarioId).targetImages;
  if (!stop) return null;
  const eventOnly = stop.kind === 'event';
  const pass = eventOnly ? null : operations()!.passes.find((p) => p.id === stop.id);
  const look = pass && replay?.looks.filter((l) => l.date === pass.date)[operations()!.passes.filter((p) => p.source === 'event' && p.date === pass.date).findIndex((p) => p.id === pass.id)];
  const date = pass?.date ?? replay?.date ?? '';
  // Radar has no real picture to show, and we say so instead of drawing one.
  const pic = eventOnly ? pics.filter((p) => p.kind === 'rain' && p.date.slice(0, 10) === date).at(-1) : look?.camera === 'radar' ? undefined : pics.find((p) => p.kind === 'optical' && p.date === date);
  return (
    <>
      <Panel label={tx.date(date)} title={eventOnly ? t('flood.day') : t(look?.usable ? 'flood.seen' : 'flood.not_seen')} testId="flood-card">
        {pic && <figure className="sp-photo"><img src={import.meta.env.BASE_URL + pic.src} alt={t(eventOnly ? 'flood.rain_alt' : 'flood.photo_alt', { date: tx.date(pic.date) })} /><figcaption>{t(eventOnly ? 'flood.rain_caption' : 'flood.photo_caption', { date: tx.date(pic.date) })} <bdi>{pic.credit}</bdi></figcaption></figure>}
        <p>{eventOnly ? t(replay?.looks.length ? 'flood.day_body' : 'flood.day_none') : look ? tx.msg(look.why) : pass ? tx.msg(pass.why) : ''}</p>
        {look?.camera === 'radar' && <p className="sp-read__note">{t('flood.radar_note')}</p>}
      </Panel>
      <div className="sp-actions sp-actions--dock"><Button look="primary" data-autofocus control="flood.look" onClick={carryOn} testId="carry-on">{t('ops.carry_on')}</Button></div>
    </>
  );
}

function ReadyCard(): React.JSX.Element {
  const { t, num } = useText();
  const day = useClock((s) => Math.floor(s.day));
  const o = operations();
  const e = eventDay();
  const flight = useMission((s) => s.flight)!;
  const id = flight.design.scenarioId;
  return (
    <>
      <Panel label={t('act.orbit')} title={t(day > 0 ? 'ops.back_title' : 'ops.ready_title')} testId="ready-card">
        <p>{t(day > 0 ? 'ops.back_body' : `mission.${id}.orders`, { day: num(day), n: num(o?.orders.length ?? 0), e: num(e ?? 0) })}</p>
        {day === 0 && <p className="sp-small">{t('ops.ghost_is')}</p>}
      </Panel>
      <div className="sp-actions sp-actions--dock"><Button look="primary" icon="play" data-autofocus onClick={fly} testId="start-clock">{t(day > 0 ? 'ops.play' : 'ops.start')}</Button></div>
    </>
  );
}
function EndCard(): React.JSX.Element {
  const tx = useText();
  const { t, num } = tx;
  const f = useMission((s) => s.flight)!;
  const out = f.truth.outcome;
  const fell = out.kind === 'reentered';
  return (
    <>
      <Panel label={tx.date(f.truth.timeline[lastDay()]!.date)} title={t(fell ? 'end.fell' : 'end.record')} testId="end-card">
        <p>{fell ? t('end.fell_body', { days: num(f.truth.lifetimeDays) }) : out.kind === 'alive' ? t('end.alive_body', { days: num(lastDay()), date: tx.date(out.predictedReentry) }) : t('end.long_body', { days: num(lastDay()), years: num(out.minYears, 1) })}</p>
        {!fell && <Tag kind="forecast" />}
      </Panel>
      <div className="sp-actions sp-actions--dock"><Button look="primary" icon="arrow" data-autofocus onClick={() => void director.go('debrief')} testId="to-debrief">{t('end.debrief')}</Button></div>
    </>
  );
}

function PassingNote(): React.JSX.Element | null {
  const tx = useText();
  const { t, num } = tx;
  const p = useOps((s) => s.passing);
  const flight = useMission((s) => s.flight)!;
  if (!p) return null;
  if (p.kind === 'storm' && p.storm) {
    return <div className="sp-pass sp-pass--storm" role="status"><Icon name="storm" size={22} /><p><b>{t('storm.passing', { kp: num(p.storm.kp) })}</b> {t(p.storm.policy === 'safe-mode' ? 'storm.passing_safe' : p.storm.reset ? 'storm.passing_reset' : 'storm.passing_ride')}</p></div>;
  }
  if (!p.order) return null;
  const last = p.order.strips.reduce((a, s) => (s.date && s.date > a ? s.date : a), '');
  const pics = dressingOf(flight.design.scenarioId).targetImages.filter((x) => x.kind === 'optical');
  const pic = pics.length ? pics.reduce((a, b) => (Math.abs(Date.parse(b.date) - Date.parse(last)) < Math.abs(Date.parse(a.date) - Date.parse(last)) ? b : a)) : null;
  return (
    <figure className="sp-pass sp-print" role="status" data-testid="print">
      {pic && <img src={import.meta.env.BASE_URL + pic.src} alt="" />}
      <figcaption><b>{t('order.home', { n: num(p.order.stripsHome), of: num(p.order.strips.length) })}</b>{pic && <span>{t('order.picture', { date: tx.date(pic.date) })} <bdi>{pic.credit}</bdi></span>}</figcaption>
    </figure>
  );
}

function FlightOptions(): React.JSX.Element {
  const { t } = useText();
  const order = useGame((s) => s.standingOrder);
  const every = useOps((s) => s.everyStorm);
  return (
    <details className="sp-orders sp-more">
      <summary>{t('storm.standing')}: {t(order === 'ride-out' ? 'storm.ride_out' : 'storm.safe_mode')}</summary>
      <Panel kind="glass">
        <Badge role="systems-lead" size="s" />
        <Segmented label={t('storm.standing')} value={order} onChange={setStandingOrder} testId="standing" options={[{ id: 'ride-out', text: t('storm.ride_out') }, { id: 'safe-mode', text: t('storm.safe_mode') }]} />
        <Switch label={t('ops.every_storm')} on={every} onChange={setEveryStorm} testId="every-storm" />
        <p className="sp-small">{t('ops.view_note', { s: TURN_SECONDS })}</p>
      </Panel>
    </details>
  );
}

export function Hud(): React.JSX.Element | null {
  const { t } = useText();
  const flight = useMission((s) => s.flight);
  const { mode, stop } = useOps();
  const calm = useReducedMotion();
  const travelling = useDirector((s) => s.travelling);
  useEffect(() => { document.querySelector<HTMLElement>('.sp-dock [data-autofocus], .sp-dock .sp-opt')?.focus({ preventScroll: true }); }, [mode, stop]);
  if (!flight || !operations()) return null;
  const card = mode === 'ready' ? <ReadyCard /> : mode === 'over' ? <EndCard /> : mode === 'answer' ? <StormCard /> : mode === 'stopped' && stop ? (stop.kind === 'storm' ? <StormCard /> : stop.kind === 'strip' ? <StripCard /> : <FloodCard />) : null;
  return (
    <HudLayer className={`sp-orbit${card ? ' has-card' : ''}`}>
      <Telemetry />
      {mode === 'flying' && <FlightOptions />}
      <PassingNote />
      {card && !travelling && <Dock label={t('act.orbit')}>{card}</Dock>}
      {mode === 'ending' ? (
        <Foot><Prompt k="end.falling" /><Button look="quiet" onClick={finish} testId="skip-fall">{t(calm ? 'ops.carry_on' : 'common.skip')}</Button></Foot>
      ) : mode !== 'over' && <TimeBar />}
    </HudLayer>
  );
}
