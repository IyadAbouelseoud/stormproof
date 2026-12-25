// Mission control over the picture. Cadet: the day, the height, the photo being filled, the Sun. Engineer: the telemetry.
// Along the bottom, time. When something needs the player, one card with the choice and what hangs on it.
import React, { useEffect, useMemo, useRef } from 'react';
import { CONSTANTS, orbitPhysics } from '../../../engineAdapter';
import { useMission } from '../../../store';
import { audio } from '../../audio';
import { BASE_RATE, SPEEDS, flightClock, useClock } from '../../core/clock';
import type { StormPolicy, StripAction } from '../../core/contracts';
import { useCrew } from '../../core/crew';
import { director, useDirector } from '../../core/director';
import { dressingOf, floodPicture, orderPicture } from '../../core/dressing';
import { pictured } from '../../core/drawn'; // the clock waits for a picture: a slow phone may still be building it
import { useKeys } from '../../core/input';
import { lastDay, setStandingOrder, useGame } from '../../core/mission';
import { useReducedMotion } from '../../core/settings';
import { skyAt } from '../../core/sky';
import { useText } from '../../core/text';
import { WhoseCall, Button, Choice, Dock, Foot, HudLayer, Icon, Panel, Prompt, Readout, Segmented, Switch, Tag, VotePanel, Warning, type Tone } from '../../hud';
import { TURN_SECONDS } from '../../sky/orbitView';
import { answerStorm, answerStrip, askCrew, carryOn, daysToEvent, eventDay, faster, fell, finish, fly, homeSoFar, operations, orderNow, passOf, setEveryStorm, starsSoFar, stormCost, stripNow, stripOf, useOps, FALL_SECONDS } from './ops';
import { Finder, GapLabel, Photo, RainHours, SunButton, ViewKeys, site } from './parts';
import { useViews, viewFor } from './views';
import './orbit.css';

function Telemetry(): React.JSX.Element {
  const tx = useText();
  const { t, num, cadet } = tx;
  const day = useClock((s) => Math.floor(s.day));
  const flight = useMission((s) => s.flight)!;
  // In the last minutes the height is read off between two days: the fire comes with the thick air, not before it.
  const { mode } = useOps();
  const at = useClock((c) => (mode === 'ending' ? Math.round(c.day * 50) / 50 : Math.floor(c.day)));
  const s = useMemo(() => skyAt(flight, at), [flight, at]);
  const o = operations();
  const gone = mode === 'over' && fell();
  const gap = s.ghostAltitudeKm === null ? null : s.ghostAltitudeKm - s.altitudeKm;
  const burning = useOps((x) => x.mode === 'ending' && x.fall > 0.3 * FALL_SECONDS) && fell();
  const state = gone ? 'gone' : burning ? 'burning' : s.altitudeKm < 250 ? 'danger' : gap !== null && gap > 8 ? 'lower' : gap !== null && gap < -8 ? 'higher' : 'fine';
  const tone: Tone = state === 'danger' || state === 'burning' || state === 'gone' ? 'bad' : state === 'lower' ? 'warn' : 'plain';
  const order = o && orderNow(o, day);
  const d = flight.truth.timeline[Math.min(day, flight.truth.timeline.length - 1)]!;
  const left = daysToEvent(day);
  return (
    <div className="sp-tele">
      <div className="sp-reads" data-testid="telemetry">
        <p className="sp-reads__day"><b className="sp-num">{t('ops.day', { day: num(day) })}</b>
          {cadet && left !== null
            ? <small data-testid="countdown"><b className="sp-num">{t('flood.countdown', { days: num(left) })}</b> {t('flood.countdown_to', { date: tx.date(dressingOf(flight.design.scenarioId).eventDate!) })}</small>
            : <small>{tx.date(s.date)}</small>}
        </p>
        <Readout id="height" value={gone ? t('height.gone') : `${num(s.altitudeKm, cadet ? 0 : 1)} ${t('unit.km')}`} plain={t(`height.${state}`, { x: num(s.altitudeKm) })} tone={tone} testId="height" />
        {order && (
          <div className="sp-reads__order" data-testid="order">
            <Photo order={order} day={day} size="s" />
            <p><b>{t(order.kind === 'flood' ? 'order.flood' : 'order.n', { n: num(order.n), of: num(o!.orders.length) })}</b>
              {cadet && <small data-testid="pictures">{t('ops.home', { n: num(homeSoFar(o!, day)) })}</small>}</p>
          </div>
        )}
      </div>
      {!cadet && (
        <Panel kind="glass" className="sp-tele__more">
          {left !== null && <p className="sp-tele__count" data-testid="countdown"><b className="sp-num">{t('flood.countdown', { days: num(left) })}</b> <span>{t('flood.countdown_to', { date: tx.date(dressingOf(flight.design.scenarioId).eventDate!) })}</span></p>}
          {gap !== null && <Readout id="gap" value={`${gap > 0 ? '−' : '+'}${num(Math.abs(gap), 1)} ${t('unit.km')}`} tone="forecast" />}
          {o && <Readout id="pictures" value={t('ops.home_of', { n: num(homeSoFar(o, day)), stars: num(starsSoFar(o, day)), max: num(o.totals.maxStars) })} testId="pictures" />}
          <Readout id="density" value={`×${num(s.densityRatio, 2)}`} />
          <Readout id="f107" value={s.f107 === null ? t('ops.no_reading') : num(s.f107)} tag={s.forecast ? 'forecast' : undefined} />
          <Readout id="kp" value={s.kp === null ? t('ops.no_reading') : num(s.kp, 1)} tone={(s.kp ?? 0) >= 7 ? 'sun' : 'plain'} />
          <details className="sp-more"><summary>{t('ops.more')}</summary>
            <Readout id="memory" value={`${num(d.dataStoredMB)} MB`} />
            {o && <Readout id="contact" value={`${num(o.contactCheck.propagatedMinPerDay, 1)} ${t('unit.min/day')}`} />}
            <Readout id="orbits" value={num((day * 1440) / orbitPhysics(flight.design).periodMin)} />
          </details>
        </Panel>
      )}
    </div>
  );
}

/** Right side: the Sun of the day, the three views, and the orders for storms. */
function Side(): React.JSX.Element {
  const day = useClock((s) => Math.floor(s.day));
  const flight = useMission((s) => s.flight)!;
  const { mode, beat } = useOps();
  const views = useViews();
  const s = useMemo(() => skyAt(flight, day), [flight, day]);
  const gap = s.ghostAltitudeKm === null ? 0 : s.ghostAltitudeKm - s.altitudeKm;
  return (
    <>
      <div className="sp-side">
        <SunButton date={s.date} forecast={s.forecast} />
        {mode !== 'over' && mode !== 'ending' && <ViewKeys />}
        {mode === 'flying' && <FlightOptions />}
      </div>
      {mode === 'flying' && viewFor(mode, beat, views) !== 'down' && <GapLabel km={gap} near={viewFor(mode, beat, views) === 'near'} />}
    </>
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
  useKeys({ ' ': press, '+': () => faster(1), '=': () => faster(1), '-': () => faster(-1) }, { active: can });
  return (
    <div className="sp-time" data-testid="time">
      <button type="button" className="sp-round sp-time__play" disabled={!can} aria-label={t(playing ? 'ops.pause' : 'ops.play')} onClick={press} data-testid="play"><Icon name={playing ? 'pause' : 'play'} size={24} /></button>
      <div className="sp-time__track" role="img" aria-label={t('ops.track', { day: num(day), plan: num(plan) })}>
        <span className="sp-time__done" style={{ inlineSize: `${(day / span) * 100}%` }} />
        {o?.orders.map((x) => <span key={x.id} className="sp-time__order" data-kind={x.kind} data-done={x.opensDay <= day} style={{ insetInlineStart: `${(x.opensDay / span) * 100}%` }} />)}
        <span className="sp-time__promise" style={{ insetInlineStart: `${(plan / span) * 100}%` }} />
        <span className="sp-time__label">{t(flight.plan.planVsTruth.planIsLowerBound ? 'ops.promised_least' : 'ops.promised', { days: num(plan) })}</span>
      </div>
      <Segmented hideLabel label={t('ops.speed')} value={String(speed)} onChange={(v) => flightClock.setSpeed(Number(v))} testId="speed" options={SPEEDS.map((x) => ({ id: String(x), text: tx.cadet ? `×${num(x, 2)}` : t('ops.rate', { x: num(x * BASE_RATE, 1) }) }))} />
    </div>
  );
}

// ---- cards ------------------------------------------------------------------------------------
function StripCard(): React.JSX.Element | null {
  const tx = useText();
  const { t, num } = tx;
  const { stop } = useOps();
  const flight = useMission((s) => s.flight)!;
  const found = stripOf(stop?.id);
  if (!found || !stop) return null;
  const o = operations()!;
  const { order, strip } = found;
  const next = order.strips[strip.n];
  const wait = next?.day !== null && next?.day !== undefined && next.day > stop.day ? next.day - stop.day : null;
  const board = order.strips.filter((s) => stripNow(s, stop.day, o, null) === 'on-board').length;
  const left = order.strips.length - board;
  const pic = orderPicture(flight.design.scenarioId, order.opensDate);
  return (
    <Panel label={t(order.kind === 'flood' ? 'order.flood' : 'order.n', { n: num(order.n), of: num(o.orders.length) })} title={t('strip.taken', { n: num(strip.n), of: num(order.strips.length) })} testId="strip-card">
      <Photo order={order} day={stop.day} size="l" fresh={strip.id} last={wait === null} />
      <p>{wait === null ? t('strip.ask_last', { board: num(board) }) : t(left === 1 ? 'strip.ask_one' : 'strip.ask', { days: num(wait), left: num(left) })}</p>
      {wait === null ? <Button look="primary" icon="send" data-autofocus control="strip.send" onClick={() => answerStrip('send')} testId="strip-send">{t('strip.send')}</Button> : <Choice label={t('strip.choose')} onPick={(id) => answerStrip(id as StripAction)} options={[
        { id: 'send', control: 'strip.send', icon: 'send', title: t('strip.send'), body: t('strip.send_body', { board: num(board) }), testId: 'strip-send' },
        { id: 'hold', control: 'strip.hold', icon: 'hold', title: t('strip.hold'), body: t('strip.hold_body', { board: num(board) }), testId: 'strip-hold' },
      ]} />}
      {pic && <p className="sp-small sp-credit">{t('order.picture', { date: tx.date(pic.date) })} <bdi>{pic.credit}</bdi></p>}
    </Panel>
  );
}

function StormCard(): React.JSX.Element | null {
  const tx = useText();
  const { t, num } = tx;
  const { stop, mode, beat } = useOps();
  const team = useMission((s) => s.teamMode);
  const vote = useCrew((s) => s.vote);
  const flight = useMission((s) => s.flight)!;
  const storm = operations()!.storms.find((s) => s.id === stop?.id);
  useEffect(() => { if (team && stop?.kind === 'storm' && beat === 'ask' && !useCrew.getState().vote) askCrew(stop.id); }, [team, stop, beat]);
  if (!storm || !stop) return null;
  const label = `${tx.date(storm.date)} · ${t('storm.kp', { kp: num(storm.kp, 1) })}`;
  if (mode === 'answer') {
    const key = storm.policy === 'safe-mode' ? 'storm.was_safe' : storm.reset ? (storm.stripsLost.length ? 'storm.was_reset_lost' : 'storm.was_reset') : 'storm.was_fine';
    const safe = storm.policy === 'safe-mode';
    const t0 = flight.truth.timeline, a = t0[storm.day]!.altitudeKm, b = t0[Math.min(storm.day + 2, t0.length - 1)]!.altitudeKm;
    return (
      <>
        <Panel label={label} title={t(key, { n: num(storm.stripsLost.length) })} testId="storm-answer">
          <p>{t(safe && !storm.stripsAtRisk.length ? 'storm.was_safe.body_none' : `${key}.body`)}</p>
          <dl className="sp-bill">
            <div data-bad={safe}><dt>{t('storm.bill_days')}</dt><dd>{safe ? t('storm.bill_day_off') : t('storm.bill_none')}</dd></div>
            <div data-bad={storm.stripsLost.length > 0 || (safe && Boolean(storm.passAtStake))}><dt>{t('storm.bill_strips')}</dt><dd>{storm.stripsLost.length ? t('storm.bill_wiped', { n: num(storm.stripsLost.length) }) : safe && storm.passAtStake ? t('storm.bill_missed') : t('storm.bill_none')}</dd></div>
            {!tx.cadet && <div><dt>{t('storm.bill_height')}</dt><dd>{t('storm.sinks', { x: num(Math.max(0, a - b), 2) })}</dd></div>}
          </dl>
        </Panel>
        <div className="sp-actions sp-actions--dock"><Button look="primary" data-autofocus onClick={carryOn} testId="carry-on">{t('ops.carry_on')}</Button></div>
      </>
    );
  }
  const found = storm.stripsAtRisk.length ? stripOf(storm.stripsAtRisk[0]) : null;
  const at = t(storm.stripsAtRisk.length ? (storm.passAtStake ? 'storm.stake_both' : 'storm.stake_board') : storm.passAtStake ? 'storm.stake_pass' : 'storm.stake_none', { n: num(storm.stripsAtRisk.length) });
  return (
    <Panel label={label} title={t('storm.title')} tone="sun" testId="storm-card">
      {found && <Photo order={found.order} day={storm.day} />}
      <Warning level="danger" title={at} live={false} />
      {team && vote ? <VotePanel /> : !team && (
        <Choice label={t('storm.choose')} onPick={(id) => void answerStorm(id as StormPolicy)} options={[
          { id: 'ride-out', control: 'storm.vote', icon: 'storm', title: t('storm.ride_out'), body: t(storm.passAtStake ? 'storm.ride_out_pass' : 'storm.ride_out_desc', { pct: num(CONSTANTS.resetChancePct) }), testId: 'storm-ride' },
          { id: 'safe-mode', control: 'storm.vote', icon: 'shield', title: t('storm.safe_mode'), body: t(storm.passAtStake ? 'storm.safe_mode_pass' : 'storm.safe_mode_desc'), testId: 'storm-safe' },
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
  if (!stop) return null;
  const eventOnly = stop.kind === 'event';
  const pass = eventOnly ? null : passOf(stop);
  const look = pass && replay?.looks.filter((l) => l.date === pass.date)[operations()!.passes.filter((p) => p.source === 'event' && p.date === pass.date).findIndex((p) => p.id === pass.id)];
  const date = pass?.date ?? replay?.date ?? '';
  // Radar has no real picture to show, and we say so instead of drawing one.
  const pic = eventOnly ? null : floodPicture(flight.design.scenarioId, date);
  const radar = look?.camera === 'radar';
  return (
    <>
      <Panel label={tx.date(date)} title={eventOnly ? t('flood.day') : t(look?.usable ? 'flood.seen' : 'flood.not_seen')} testId="flood-card">
        {eventOnly && <RainHours />}
        {pic && <figure className="sp-photo"><img src={site(pic.src)} alt={t('flood.photo_alt', { date: tx.date(pic.date) })} /><figcaption>{t(radar ? 'flood.photo_radar' : 'flood.photo_caption', { date: tx.date(pic.date) })} <bdi>{pic.credit}</bdi></figcaption></figure>}
        <p>{eventOnly ? t(replay?.looks.length ? 'flood.day_body' : 'flood.day_none') : look && (look.usable ? radar : pic) ? t(look.usable ? 'flood.why_radar' : 'flood.why_cloud') : look ? tx.msg(look.why) : pass ? tx.msg(pass.why) : ''}</p>
        {radar && <p className="sp-read__note">{t('flood.radar_note')}</p>}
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
      <Panel kind="glass" className="sp-spoken" title={t(day > 0 ? 'ops.back_title' : 'ops.ready_title')} testId="ready-card">
        <p>{t(day > 0 ? 'ops.back_body' : `mission.${id}.orders`, { day: num(day), n: num(o?.orders.length ?? 0), e: num(e ?? 0) })}</p>
        {day === 0 && <p className="sp-small sp-lapis">{t('ops.ghost_is')}</p>}
      </Panel>
      <div className="sp-actions sp-actions--dock"><Button look="primary" icon="play" data-autofocus onClick={() => void pictured(4000).then(fly)} testId="start-clock">{t(day > 0 ? 'ops.play' : 'ops.start')}</Button></div>
    </>
  );
}
function EndCard(): React.JSX.Element {
  const tx = useText();
  const { t, num } = tx;
  const f = useMission((s) => s.flight)!;
  const out = f.truth.outcome;
  const gone = out.kind === 'reentered';
  return (
    <>
      <Panel kind="glass" className="sp-spoken" label={tx.date(f.truth.timeline[lastDay()]!.date)} title={t(gone ? 'end.fell' : 'end.record')} testId="end-card">
        <p>{gone ? t('end.fell_body', { days: num(f.truth.lifetimeDays) }) : out.kind === 'alive' ? t('end.alive_body', { days: num(lastDay()), date: tx.date(out.predictedReentry) }) : t('end.long_body', { days: num(lastDay()), years: num(out.minYears, 1) })}</p>
        {!gone && <Tag kind="forecast" />}
      </Panel>
      <div className="sp-actions sp-actions--dock"><Button look="primary" icon="arrow" data-autofocus onClick={() => void director.go('debrief')} testId="to-debrief">{t('end.debrief')}</Button></div>
    </>
  );
}

// ---- the last words ---------------------------------------------------------------------------
/** Typed as it comes in, and cut in the middle of a word. Then nothing. */
function LastWords(): React.JSX.Element {
  const tx = useText();
  const { t, lang } = tx;
  const at = useOps((s) => s.fall) / FALL_SECONDS;
  const lines: [number, string][] = [
    [0.14, t('end.call_1')],
    [0.36, t('end.call_2')],
    [0.58, t('end.call_3')],
  ];
  const now = lines.filter(([from]) => at >= from).pop();
  const lost = at > 0.8;
  if (!now) return <p className="sp-lastwords" />;
  const [from, words] = now;
  const n = Math.floor((at - from) * FALL_SECONDS * (lang === 'ar' ? 13 : 16));
  return <p className="sp-lastwords" data-lost={lost || undefined}><Icon name={lost ? 'mute' : 'sound'} size={18} /><span aria-hidden="true">{lost ? t('end.no_signal') : words.slice(0, n)}</span><span className="sp-hidden" aria-live="polite">{lost ? t('end.no_signal') : words}</span></p>;
}

function PassingNote(): React.JSX.Element | null {
  const tx = useText();
  const { t, num } = tx;
  const p = useOps((s) => s.passing);
  const day = useClock((s) => Math.floor(s.day));
  const flight = useMission((s) => s.flight)!;
  if (!p) return null;
  if (p.kind === 'storm' && p.storm) {
    return <div className="sp-pass sp-pass--storm" role="status"><Icon name="storm" size={22} /><p><b>{t('storm.passing', { kp: num(p.storm.kp, 1) })}</b> {t(p.storm.policy === 'safe-mode' ? 'storm.passing_safe' : p.storm.reset ? 'storm.passing_reset' : 'storm.passing_ride')}</p></div>;
  }
  const o = operations();
  const order = o?.orders.find((x) => x.id === p.order?.id);
  if (!order || !o) return null;
  const pic = orderPicture(flight.design.scenarioId, order.opensDate);
  const cost = stormCost(o, order, day);
  return (
    <figure className="sp-pass sp-taken" role="status" data-testid="print">
      <Photo order={order} day={day} size="m" />
      <figcaption>
        <b>{t(order.stripsHome === order.strips.length ? 'order.full' : order.stripsHome ? 'order.part' : 'order.none', { n: num(order.stripsHome), of: num(order.strips.length) })}</b>
        {cost.dates.length > 0 && <span className="sp-print__cost"><Icon name="storm" size={16} /> {t('order.storm_cost', { date: tx.date(cost.dates[0]!), n: num(cost.lost + cost.missed) })}</span>}
        {pic && order.stripsHome > 0 && <span>{t('order.picture', { date: tx.date(pic.date) })} <bdi>{pic.credit}</bdi></span>}
      </figcaption>
    </figure>
  );
}

function FlightOptions(): React.JSX.Element {
  const { t, cadet } = useText();
  const order = useGame((s) => s.standingOrder);
  const every = useOps((s) => s.everyStorm);
  return (
    <details className="sp-orders sp-more">
      <summary>{t('storm.standing')}: {t(order === 'ride-out' ? 'storm.ride_out' : 'storm.safe_mode')}</summary>
      <Panel kind="glass">
        <WhoseCall control="storm.standing" />
        <Segmented label={t('storm.standing')} value={order} onChange={setStandingOrder} testId="standing" options={[{ id: 'ride-out', text: t('storm.ride_out') }, { id: 'safe-mode', text: t('storm.safe_mode') }]} />
        <p className="sp-small">{t('storm.standing_why')}</p>
        <Switch label={t('ops.every_storm')} on={every} onChange={setEveryStorm} testId="every-storm" />
        <p className="sp-small">{t('ops.view_note', { s: TURN_SECONDS })}</p>
        {!cadet && <p className="sp-small">{t('sky.drawn')} {t('ops.sky_more')}</p>}
      </Panel>
    </details>
  );
}

/** A card takes the keyboard when it asks for something. Afterwards the keyboard is back on the control it left, or on play. */
function useCardFocus(card: string | null): void {
  const control = useRef<HTMLElement | null>(null);
  useEffect(() => {
    // Remembered as it happens: the bar is hidden while she looks through the camera, and a hidden control loses its focus.
    const on = (e: FocusEvent): void => { const el = e.target as HTMLElement; if (el.closest('.sp-time, .sp-side, .sp-tele')) control.current = el; };
    document.addEventListener('focusin', on);
    return () => document.removeEventListener('focusin', on);
  }, []);
  useEffect(() => {
    if (card) { document.querySelector<HTMLElement>('.sp-dock [data-autofocus], .sp-dock .sp-opt, .sp-dock .sp-vote button')?.focus({ preventScroll: true }); return; }
    let tries = 60;
    const again = (): void => {
      const now = document.activeElement;
      if (now && now !== document.body && !now.closest('.sp-dock, .sp-finder')) return;
      const el = control.current?.isConnected && control.current.getClientRects().length ? control.current : document.querySelector<HTMLElement>('.sp-time__play:not(:disabled)');
      el?.focus({ preventScroll: true });
      // The bar may still be on its way in, and what cannot be seen takes no focus.
      if ((!el || document.activeElement !== el) && tries-- > 0) back = requestAnimationFrame(again);
    };
    let back = requestAnimationFrame(again);
    return () => cancelAnimationFrame(back);
  }, [card]);
}

export function Hud(): React.JSX.Element | null {
  const { t } = useText();
  const flight = useMission((s) => s.flight);
  const { mode, stop, beat } = useOps();
  const calm = useReducedMotion();
  const lost = useOps((s) => s.mode === 'ending' && s.fall > 0.8 * FALL_SECONDS) && Boolean(flight) && fell();
  const travelling = useDirector((s) => s.travelling);
  const asks = beat === 'ask' || beat === 'told' || beat === 'rain';
  const kind = mode === 'ready' ? 'ready' : mode === 'over' ? 'over' : (mode === 'stopped' || mode === 'answer') && stop && asks ? stop.kind : null;
  useCardFocus(kind && !travelling ? `${kind}:${stop?.id ?? ''}:${beat ?? ''}` : null);
  if (!flight || !operations()) return null;
  const card = kind === 'ready' ? <ReadyCard /> : kind === 'over' ? <EndCard /> : kind === 'storm' ? <StormCard /> : kind === 'strip' ? <StripCard /> : kind ? <FloodCard /> : null;
  const finder = beat === 'coming' || beat === 'framing' || beat === 'shutter';
  return (
    <HudLayer className={`sp-orbit${card ? ' has-card' : ''}${finder && beat !== 'coming' ? ' is-framing' : ''}${mode === 'ending' && fell() ? ' is-ending' : ''}${mode === 'over' ? ' is-over' : ''}${lost ? ' is-lost' : ''}`}>
      <Telemetry />
      <Side />
      <PassingNote />
      <Finder />
      {card && !travelling && <Dock label={t('act.orbit')}>{card}</Dock>}
      {mode === 'ending' ? (
        <Foot>{fell() ? <LastWords /> : <Prompt k="end.still_up" />}<Button look="quiet" onClick={finish} testId="skip-fall">{t(calm ? 'ops.carry_on' : 'common.skip')}</Button></Foot>
      ) : mode !== 'over' && <TimeBar />}
    </HudLayer>
  );
}
