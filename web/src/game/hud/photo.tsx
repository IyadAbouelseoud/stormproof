// Photo mode on screen: the picture itself is the thing you hold; everything else is one small tray.
import React, { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useMission } from '../../store';
import { audio } from '../audio';
import { flightClock } from '../core/clock';
import { useDirector } from '../core/director';
import { useDevice, useKeys, useModalFocus } from '../core/input';
import { pastResult, useGame } from '../core/mission';
import { FILMS, LENS, SHAPES, START, cropOf, photoCamera, takePicture, usePhoto, type Film, type Shape } from '../core/photo';
import { reducedMotion } from '../core/settings';
import { useText } from '../core/text';
import { drawCard } from './card';
import { Icon } from './icons';
import { Button, Segmented, Slider, Switch } from './kit';
import './photo.css';

const hold = (on: boolean): void => (audio as unknown as { hold?: (on: boolean) => void }).hold?.(on);
export const mayPhoto = (): boolean => { const d = useDirector.getState(); return Boolean(d.scene) && !d.leaving && d.veil < 0.05; };
export const openPhoto = (): void => { if (mayPhoto()) usePhoto.setState({ on: true }); };
const closePhoto = (): void => usePhoto.setState({ on: false });

// ---- a finished print: from the camera, or a card of a flight -------------------------------------
interface Print { url: string; name: string; file: File; alt: string; card: boolean }
export const usePrint = create<{ print: Print | null }>(() => ({ print: null }));
const closePrint = (): void => { const p = usePrint.getState().print; if (p) URL.revokeObjectURL(p.url); usePrint.setState({ print: null }); };
async function toPrint(c: HTMLCanvasElement, name: string, alt: string, card: boolean): Promise<void> {
  const type = card ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((r) => { c.toBlob(r, type, 0.94); });
  if (!blob) return;
  closePrint();
  const file = new File([blob], `${name}.${card ? 'png' : 'jpg'}`, { type });
  audio.play('photo.print' as Parameters<typeof audio.play>[0]);
  usePrint.setState({ print: { url: URL.createObjectURL(blob), name: file.name, file, alt, card } });
}
/** The card of flight number `n` (1 is the first), ready to keep or to send. */
export async function printCard(n: number, tx: ReturnType<typeof useText>): Promise<void> {
  const p = useGame.getState().past[n - 1];
  if (!p) return;
  const r = pastResult(p);
  await toPrint(await drawCard(p, n, r, tx), `stormproof-flight-${n}`, tx.t('card.alt', { n: tx.num(n), mission: tx.t(`mission.${p.design.scenarioId}.title`) }), true);
}
export function PrintSheet(): React.JSX.Element | null {
  const { t } = useText();
  const p = usePrint((s) => s.print);
  const ref = useRef<HTMLDivElement>(null);
  useModalFocus(ref, Boolean(p));
  useKeys({ Escape: closePrint }, { modal: true, active: Boolean(p) });
  if (!p) return null;
  const share = typeof navigator.canShare === 'function' && navigator.canShare({ files: [p.file] });
  return (
    <div className="sp-scrim sp-photoprint" data-testid="print">
      <div className="sp-photoprint__in" ref={ref} role="dialog" aria-modal="true" aria-label={t(p.card ? 'card.title' : 'photo.print')} tabIndex={-1}>
        <img src={p.url} alt={p.alt} className={p.card ? 'is-card' : undefined} />
        <div className="sp-actions">
          <a className="sp-key sp-key--primary" href={p.url} download={p.name} data-autofocus data-testid="print-save"><span className="sp-key__text">{t('photo.save')}</span></a>
          {share && <Button onClick={() => { void navigator.share({ files: [p.file] }).catch(() => undefined); }} testId="print-share">{t('photo.share')}</Button>}
          <Button look="quiet" onClick={closePrint} testId="print-close">{t('common.close')}</Button>
        </div>
      </div>
    </div>
  );
}

// ---- the camera -----------------------------------------------------------------------------------
/** A line under the picture: where and when, from the flight itself. */
function useCaption(): string {
  const { t, date } = useText();
  const scene = useDirector((s) => s.scene);
  const picked = useGame((s) => s.picked);
  const id = useMission((s) => s.design.scenarioId);
  const flight = useMission((s) => s.flight);
  if (!picked || !scene || scene === 'title') return '';
  const day = scene === 'orbit' && flight ? flight.truth.timeline[Math.floor(flightClock.day)]?.date : undefined;
  return [t(`mission.${id}.title`), t(`act.${scene}`), day && date(day)].filter(Boolean).join('  ·  ');
}
function sign(c: HTMLCanvasElement, line: string, rtl: boolean): void {
  const g = c.getContext('2d')!;
  const s = Math.max(12, Math.min(c.width, c.height) * 0.021);
  const m = s * 1.7;
  const fade = g.createLinearGradient(0, c.height - s * 6, 0, c.height);
  fade.addColorStop(0, 'rgb(5 7 10 / 0)'); fade.addColorStop(1, 'rgb(5 7 10 / .6)');
  g.fillStyle = fade; g.fillRect(0, c.height - s * 6, c.width, s * 6);
  g.fillStyle = '#ece5d8'; g.textBaseline = 'alphabetic';
  g.font = `800 ${s * 1.45}px 'Big Shoulders Display', sans-serif`;
  g.textAlign = rtl ? 'right' : 'left';
  g.fillText('STORMPROOF', rtl ? c.width - m : m, c.height - m);
  g.direction = rtl ? 'rtl' : 'ltr';
  g.font = `400 ${s}px 'IBM Plex Sans', 'IBM Plex Sans Arabic', sans-serif`;
  g.textAlign = rtl ? 'left' : 'right';
  g.fillText(line, rtl ? m : c.width - m, c.height - m, c.width * 0.62);
}

type Tab = 'lens' | 'light' | 'frame' | 'move';
const TABS: readonly Tab[] = ['lens', 'light', 'frame', 'move'];
const STOPS = (v: number): string => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;

function Camera(): React.JSX.Element {
  const { t, num, dir } = useText();
  const p = usePhoto();
  const set = usePhoto.setState;
  const touch = useDevice((s) => s.device === 'touch');
  const line = useCaption();
  const root = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>('lens');
  const [busy, setBusy] = useState(false);
  const [held, setHeld] = useState(false);
  const [win, setWin] = useState({ w: window.innerWidth, h: window.innerHeight });
  useModalFocus(root);
  useEffect(() => {
    const release = flightClock.holdFor('photo');
    hold(true);
    document.documentElement.dataset.photo = '';
    const size = (): void => setWin({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', size);
    return () => { release(); hold(false); delete document.documentElement.dataset.photo; window.removeEventListener('resize', size); };
  }, []);

  const shoot = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    audio.play('photo.shutter' as Parameters<typeof audio.play>[0]);
    const c = await takePicture();
    if (!c) return;
    if (p.caption) sign(c, line, dir === 'rtl');
    await toPrint(c, `stormproof-${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}`, line || 'STORMPROOF', false);
    setBusy(false);
  };
  const step = 0.045;
  useKeys({
    Escape: closePhoto, p: closePhoto, P: closePhoto,
    w: () => photoCamera.turn(0, step), s: () => photoCamera.turn(0, -step), a: () => photoCamera.turn(step, 0), d: () => photoCamera.turn(-step, 0),
    W: () => photoCamera.move(0, step), S: () => photoCamera.move(0, -step), A: () => photoCamera.move(step, 0), D: () => photoCamera.move(-step, 0),
    '+': () => photoCamera.zoom(0.92), '=': () => photoCamera.zoom(0.92), '-': () => photoCamera.zoom(1.09), Enter: () => { void shoot(); },
  }, { modal: true });

  // One finger or the left button goes round, two fingers or the right button slide and pinch, the wheel comes closer.
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const down = (e: React.PointerEvent<HTMLDivElement>): void => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); setHeld(true); };
  const move = (e: React.PointerEvent): void => {
    const f = fingers.current;
    const was = f.get(e.pointerId);
    if (!was || busy) return;
    const dx = (e.clientX - was.x) / win.h, dy = (e.clientY - was.y) / win.h;
    if (f.size > 1) {
      const other = [...f].find(([id]) => id !== e.pointerId)![1];
      photoCamera.zoom(Math.hypot(was.x - other.x, was.y - other.y) / Math.max(20, Math.hypot(e.clientX - other.x, e.clientY - other.y)));
      photoCamera.move(dx / 2, dy / 2);
    } else if (e.buttons & 2 || e.shiftKey) photoCamera.move(dx, dy);
    else photoCamera.turn(dx, dy);
    f.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const up = (e: React.PointerEvent): void => { fingers.current.delete(e.pointerId); setHeld(fingers.current.size > 0); };
  const crop = cropOf(p.shape, win.w, win.h);
  return (
    <div className="sp-snap" ref={root} role="dialog" aria-modal="true" aria-label={t('photo.title')} tabIndex={-1} data-testid="photo" data-busy={busy || undefined}>
      <div className="sp-snap__view" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} onWheel={(e) => photoCamera.zoom(Math.exp(e.deltaY * 0.0011))}>
        <div className="sp-snap__frame" data-held={held || undefined} style={{ left: crop.x, top: crop.y, width: crop.w, height: crop.h }}>
          {p.caption && <p className="sp-snap__line" dir={dir}><b>STORMPROOF</b><span>{line}</span></p>}
        </div>
      </div>
      <p className="sp-snap__hint">{t(touch ? 'photo.hint_touch' : 'photo.hint')}</p>
      <div className="sp-snap__tray">
        <div className="sp-snap__tabs" role="tablist" aria-label={t('photo.title')}>
          {TABS.map((k) => (
            <button key={k} type="button" role="tab" id={`photo-${k}`} aria-selected={tab === k} aria-controls="photo-tab" tabIndex={tab === k ? 0 : -1} data-testid={`photo-${k}`}
              onClick={() => { audio.play('ui.tick'); setTab(k); }}
              onKeyDown={(e) => {
                const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
                if (!d) return;
                const next = TABS[(TABS.indexOf(k) + d * (dir === 'rtl' ? -1 : 1) + TABS.length) % TABS.length]!;
                setTab(next);
                document.getElementById(`photo-${next}`)?.focus();
              }}>{t(`photo.${k}`)}</button>
          ))}
        </div>
        <div className="sp-snap__set" id="photo-tab" role="tabpanel" aria-labelledby={`photo-${tab}`}>
          {tab === 'lens' && <>
            <Slider label={t('photo.length')} value={Math.round(Math.log(p.lens / LENS.min) / Math.log(LENS.max / LENS.min) * 100)} min={0} max={100} step={1} text={t('photo.mm', { n: num(p.lens) })} onChange={(v) => set({ lens: Math.round(LENS.min * (LENS.max / LENS.min) ** (v / 100)) })} testId="photo-length" />
            <Slider label={t('photo.blur')} value={Math.round(p.blur * 100)} min={0} max={300} step={5} text={`${num(p.blur * 100)}%`} onChange={(v) => set({ blur: v / 100 })} />
            <Slider label={t('photo.focus')} value={Math.round(Math.log2(p.focus) * 50)} min={-75} max={75} step={1} text={`${num(p.focus * 100)}%`} onChange={(v) => set({ focus: 2 ** (v / 50) })} />
          </>}
          {tab === 'light' && <>
            <Slider label={t('photo.exposure')} value={Math.round(p.light * 10)} min={-20} max={20} step={1} text={STOPS(p.light)} onChange={(v) => set({ light: v / 10 })} testId="photo-exposure" />
            <Segmented label={t('photo.film')} value={p.film} onChange={(film: Film) => set({ film })} options={FILMS.map((id) => ({ id, text: t(`photo.film.${id}`) }))} testId="film" />
          </>}
          {tab === 'frame' && <>
            <Segmented label={t('photo.shape')} value={p.shape} onChange={(shape: Shape) => set({ shape })} options={(Object.keys(SHAPES) as Shape[]).map((id) => ({ id, text: t(`photo.shape.${id}`) }))} testId="shape" />
            <Slider label={t('photo.tilt')} value={p.tilt} min={-45} max={45} step={1} text={`${num(p.tilt)}°`} onChange={(tilt) => set({ tilt })} />
            <Switch label={t('photo.caption')} on={p.caption} onChange={(caption) => set({ caption })} testId="photo-caption" />
          </>}
          {tab === 'move' && <div className="sp-snap__move" dir="ltr">
            {([['turn', (x: number, y: number) => photoCamera.turn(x, y)], ['slide', (x: number, y: number) => photoCamera.move(x, y)]] as const).map(([what, go]) => (
              <fieldset key={what}>
                <legend className="sp-engraved" dir={dir}>{t(`photo.${what}`)}</legend>
                {([['up', 0, 1], ['left', 1, 0], ['right', -1, 0], ['down', 0, -1]] as const).map(([way, x, y]) => (
                  <button key={way} type="button" className="sp-round" data-way={way} aria-label={`${t(`photo.${what}`)}: ${t(`photo.${way}`)}`} data-testid={`photo-${what}-${way}`} onClick={() => go(x * 2 * step, y * 2 * step)}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 15l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
                ))}
              </fieldset>
            ))}
            <Button look="quiet" onClick={() => photoCamera.zoom(0.85)} testId="photo-near">{t('photo.near')}</Button>
            <Button look="quiet" onClick={() => photoCamera.zoom(1.18)} testId="photo-far">{t('photo.far')}</Button>
          </div>}
        </div>
        <div className="sp-snap__keys">
          <button type="button" className="sp-snap__shutter" onClick={() => { void shoot(); }} disabled={busy} data-autofocus aria-label={t('photo.take')} data-testid="photo-take"><i /></button>
          <Button look="quiet" onClick={() => set(START)} testId="photo-reset">{t('photo.reset')}</Button>
          <Button look="quiet" onClick={closePhoto} testId="photo-close">{t('photo.back')}</Button>
        </div>
      </div>
      <p className="sp-snap__wait" role="status">{busy ? t('photo.wait') : ''}</p>
    </div>
  );
}
export function PhotoMode(): React.JSX.Element | null {
  const on = usePhoto((s) => s.on);
  const calm = reducedMotion();
  useEffect(() => { document.documentElement.dataset.calm = String(calm); }, [calm]);
  return on ? <Camera /> : null;
}
export function PhotoKey(): React.JSX.Element {
  const { t } = useText();
  const ready = useDirector((s) => Boolean(s.scene) && !s.leaving);
  return <button type="button" className="sp-round sp-top__photo" aria-label={t('photo.open')} onClick={openPhoto} disabled={!ready} data-testid="photo-open"><Icon name="picture" /></button>;
}
