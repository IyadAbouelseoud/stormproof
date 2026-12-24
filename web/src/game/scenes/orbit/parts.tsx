// Pieces the flight's cards share: the photo that fills strip by strip, the Sun's picture, the view keys, the finder.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMission } from '../../../store';
import { audio } from '../../audio';
import { flightClock } from '../../core/clock';
import { useCrew } from '../../core/crew';
import { orderPicture, dressingOf, floodPicture, rainOfDay } from '../../core/dressing';
import { useKeys, useModalFocus } from '../../core/input';
import { useText } from '../../core/text';
import { Button, Icon, Panel, Prompt, WhoseCall } from '../../hud';
import { beatClock, BEATS, operations, passOf, stripOf, stripShown, take, useOps, waits, type Order, type StripShown } from './ops';
import { daysBetween, sunUpTo } from './sun';
import { VIEWS, choose, useViews, viewFor, type View } from './views';
import { gapLabel, rainAt } from './World';

export const site = (src: string): string => import.meta.env.BASE_URL + src;
/** Whether she carries radar: its passes have no real picture that could be shown. */
export const isRadar = (): boolean => useMission.getState().flight!.design.parts.camera === 'camera-radar';
const MARK: Record<StripShown, string> = { due: 'clock', 'on-board': 'hold', home: 'ok', lost: 'fail', missed: 'close', never: 'close' };

/** One order as one photo in three strips. What has not been taken yet is a hole in it. */
export function Photo({ order, day, size = 'm', fresh, last = false }: { order: Order; day: number; last?: boolean; size?: 's' | 'm' | 'l'; fresh?: string }): React.JSX.Element {
  const { t } = useText();
  const o = operations()!;
  const st = useOps();
  const id = useMission((s) => s.flight!.design.scenarioId);
  const flood = order.kind === 'flood';
  // Of the flood there is only what a camera could see. Radar has no real picture, so its strip stays a frame with a tick.
  const pic = !flood ? orderPicture(id, order.opensDate) : isRadar() ? null : floodPicture(id, order.opensDate);
  const seen = order.strips.map((s) => stripShown(s, day, o, st));
  // Once anything of an order has gone down, the order is closed: what is missing stays missing.
  const closed = !flood && (last || seen.includes('home'));
  return (
    <ul className={`sp-trip sp-trip--${size}`} data-count={order.strips.length}>
      {order.strips.map((s, i) => {
        const now = seen[i] === 'due' && closed ? 'never' : seen[i]!;
        const there = now === 'on-board' || now === 'home';
        return (
          <li key={s.id} data-state={now} data-fresh={fresh === s.id || undefined}>
            {there && pic && <span className="sp-trip__pic" style={{ backgroundImage: `url("${site(pic.src)}")`, backgroundSize: `${order.strips.length * 100}% auto`, backgroundPosition: `${order.strips.length > 1 ? (i / (order.strips.length - 1)) * 100 : 50}% 50%` }} />}
            <span className="sp-trip__mark"><Icon name={MARK[now]} size={size === 'l' ? 18 : 14} /><span>{t(flood && now === 'missed' ? 'strip.cloud' : `strip.${now}`)}</span></span>
          </li>
        );
      })}
    </ul>
  );
}

// ---- the Sun ----------------------------------------------------------------------------------
/** NASA's newest picture, small. It is the thing to watch: storms are born there. */
export function SunButton({ date, forecast }: { date: string; forecast: boolean }): React.JSX.Element | null {
  const tx = useText();
  const { t, num } = tx;
  const [open, setOpen] = useState(false);
  const pic = sunUpTo(date)[0];
  if (!pic) return null;
  const age = daysBetween(pic.date, date);
  return (
    <>
      <button type="button" className="sp-sun" data-forecast={forecast || undefined} data-new={age <= 2 || undefined} onClick={() => { audio.play('ui.tick'); setOpen(true); }} data-testid="sun">
        <span className="sp-sun__disc"><img key={pic.src} src={site(pic.src)} alt="" /></span>
        <span className="sp-sun__text"><b>{t(forecast ? 'sun.predicted' : 'sun.now')}</b><small>{age === 0 ? t('sun.today') : t('sun.age', { days: num(age) })}</small></span>
      </button>
      {open && createPortal(<SunPanel date={date} forecast={forecast} onClose={() => setOpen(false)} />, document.querySelector('.sp-orbit') ?? document.body)}
    </>
  );
}
function SunPanel({ date, forecast, onClose }: { date: string; forecast: boolean; onClose: () => void }): React.JSX.Element {
  const tx = useText();
  const { t } = tx;
  const ref = useRef<HTMLDivElement>(null);
  // The day it was opened on: the clock stands while it is looked at.
  const [list] = useState(() => sunUpTo(date, 3));
  const [at, setAt] = useState(list.length - 1);
  useEffect(() => flightClock.holdFor('sun'), []);
  useModalFocus(ref);
  useKeys({ Escape: onClose, ArrowLeft: () => setAt((x) => Math.max(0, x - 1)), ArrowRight: () => setAt((x) => Math.min(list.length - 1, x + 1)) }, { modal: true });
  const pic = list[at]!;
  return (
    <div className="sp-scrim sp-sunview" data-testid="sun-view" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={t('sun.title')}>
        <figure><img src={site(pic.src)} alt={t('sun.alt', { date: tx.date(pic.date) })} /></figure>
        <Panel label={pic.wavelength} title={tx.date(pic.date)} tone="sun">
          <WhoseCall control="sun.read" />
          <p>{t('sun.how')}</p>
          {forecast && <p>{t('sun.forecast_why')}</p>}
          <ul className="sp-sunview__row">
            {list.map((p, i) => <li key={p.src}><button type="button" aria-pressed={i === at} onClick={() => { audio.play('ui.tick'); setAt(i); }}><img src={site(p.src)} alt="" /><span>{tx.date(p.date)}</span></button></li>)}
          </ul>
          <p className="sp-small"><bdi>{pic.credit}</bdi></p>
          <Button look="primary" data-autofocus onClick={onClose} testId="sun-close">{t('ops.carry_on')}</Button>
        </Panel>
      </div>
    </div>
  );
}

// ---- three views ------------------------------------------------------------------------------
const VIEW_ICON: Record<View, React.ReactNode> = {
  near: <><path d="M9.5 6h5v12h-5Z" /><path d="M2.5 8.5h5v7h-5ZM16.5 8.5h5v7h-5ZM7.5 12h2M14.5 12h2" /></>,
  outside: <><circle cx="12" cy="12" r="4.6" /><ellipse cx="12" cy="12" rx="10.4" ry="4.2" transform="rotate(-32 12 12)" /></>,
  down: <><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4" /><path d="M12 9.5v5M9.5 12h5" /></>,
};
export function ViewKeys(): React.JSX.Element {
  const { t } = useText();
  const v = useViews();
  const { mode, beat } = useOps();
  const now = viewFor(mode, beat, v);
  useKeys(Object.fromEntries(VIEWS.map((x, i) => [String(i + 1), () => choose(x)])), { active: mode === 'flying' });
  return (
    <div className="sp-viewbox">
    <div className="sp-views" role="group" aria-label={t('view.label')}>
      {VIEWS.map((x) => (
        <button key={x} type="button" aria-pressed={now === x} aria-label={t(`view.${x}`)} title={t(`view.${x}`)} disabled={mode !== 'flying'} onClick={() => { audio.play('ui.tick'); choose(x); }} data-testid={`view-${x}`}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">{VIEW_ICON[x]}</svg>
        </button>
      ))}
    </div>
    <small aria-hidden="true">{t(`view.${now}`)}</small>
    </div>
  );
}
/** Hangs on the line between the two paths; World moves it. */
export function GapLabel({ km, near }: { km: number; near: boolean }): React.JSX.Element {
  const { t, num, cadet } = useText();
  return (
    <p className="sp-gap" ref={(el) => { gapLabel.el = el; }} aria-hidden="true">
      <b>{num(Math.abs(km), cadet ? 0 : 1)} {t('unit.km')}</b> {t(`gap.${near ? 'twin' : 'label'}_${km > 0 ? 'below' : 'above'}`)}
      {near && <em>{t('gap.twin')}</em>}
      {!cadet && <small>{t('gap.not_scale')}</small>}
    </p>
  );
}

// ---- through the camera -----------------------------------------------------------------------
export function Finder(): React.JSX.Element | null {
  const tx = useText();
  const { t, num } = tx;
  const { stop, beat, framed } = useOps();
  const team = useMission((s) => s.teamMode);
  const id = useMission((s) => s.flight!.design.scenarioId);
  useCrew((s) => s.holder);
  const button = useRef<HTMLDivElement>(null);
  const live = beat === 'coming' || beat === 'framing';
  useKeys({ ' ': () => take(), Enter: () => take() }, { active: live });
  useEffect(() => { if (beat === 'framing') button.current?.querySelector('button')?.focus({ preventScroll: true }); }, [beat]);
  const found = stop?.kind === 'strip' ? stripOf(stop.id) : null;
  const pass = passOf(stop);
  if (!stop || !beat || !(live || beat === 'shutter')) return null;
  const radar = isRadar();
  const pic = found ? orderPicture(id, found.order.opensDate) : pass ? (radar ? orderPicture(id, pass.date) : floodPicture(id, pass.date)) : null;
  const what = found ? t('finder.strip', { order: num(found.order.n), n: num(found.strip.n), of: num(found.order.strips.length) }) : t('finder.flood');
  return (
    <div className="sp-finder" data-beat={beat} data-radar={radar || undefined} style={{ '--read': `${BEATS.shutter}s`, '--of': found?.order.strips.length ?? 1, '--n': (found?.strip.n ?? 1) - 1 } as React.CSSProperties} data-testid="finder">
      {beat !== 'coming' && (
        <div className="sp-finder__glass" aria-hidden="true">
          <i /><i /><i /><i />
          <span className="sp-finder__cross" />
          <span className="sp-finder__scan" />
        </div>
      )}
      <div className="sp-finder__top">
        <p><b>{what}</b> <span>{t(beat === 'coming' ? 'finder.coming' : beat === 'framing' ? (radar ? 'finder.radar' : 'finder.frame') : framed === 'itself' ? 'finder.itself' : framed === 'centre' ? 'finder.centre' : 'finder.taken')}</span></p>
        {beat !== 'coming' && pic && <p className="sp-finder__credit">{t(radar ? 'finder.picture_radar' : found ? 'finder.picture' : 'finder.picture_flood', { date: tx.date(pic.date) })} <bdi>{pic.credit}</bdi></p>}
      </div>
      <div className="sp-finder__press" ref={button}>
        {team && <WhoseCall control="strip.take" />}
        {beat !== 'shutter' && <Button look="primary" icon="picture" control="strip.take" cue="" disabled={beat === 'coming'} onClick={() => take()} testId="strip-take">{t('finder.take')}</Button>}
        {beat === 'framing' && <Prompt k={waits() ? 'finder.no_hurry' : 'finder.press'} />}
      </div>
    </div>
  );
}

/** The hours of the rain on the event's own day, as they pass under the camera. */
export function RainHours(): React.JSX.Element | null {
  const tx = useText();
  const { t } = tx;
  const id = useMission((s) => s.flight!.design.scenarioId);
  const frames = rainOfDay(id, dressingOf(id).eventDate ?? '');
  const [i, setI] = useState(0);
  useEffect(() => { const x = setInterval(() => setI(rainAt(beatClock.t, frames.length)), 120); return () => clearInterval(x); }, [frames.length]);
  const now = frames[i];
  if (!now) return null;
  const m = now.minuteUtc ?? 0;
  const clock = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return (
    <div className="sp-rain">
      <p className="sp-rain__clock"><bdi className="sp-num">{clock}</bdi> <small>UTC</small></p>
      <p>{t('flood.rain_caption', { date: tx.date(now.date) })}</p>
      <p className="sp-small"><bdi>{now.credit}</bdi></p>
      <ol aria-hidden="true">{frames.map((f, k) => <li key={f.src} data-on={k <= i} />)}</ol>
    </div>
  );
}
