// The interface kit: a panel, a reading, a gauge, a choice, a warning, a subtitle, a prompt, and the small
// controls they are made of. One set of parts at two depths: Cadet shows the plain word and can open any
// term to see the Engineer name and value; Engineer shows the instrument. See #kit for every state.
import React, { useEffect, useId, useRef, useState } from 'react';
import { create } from 'zustand';
import { audio } from '../audio';
import { useClock } from '../core/clock';
import { crew, useStation } from '../core/crew';
import type { ControlId, RoleId } from '../core/contracts';
import { useDevice } from '../core/input';
import { useGameSettings } from '../core/settings';
import { hasKey, text, useText, type Params } from '../core/text';
import { useMission } from '../../store';
import { Icon, StationGlyph } from './icons';

export type Tone = 'plain' | 'good' | 'warn' | 'bad' | 'forecast' | 'sun';
const cx = (...a: (string | false | null | undefined)[]): string => a.filter(Boolean).join(' ');

// ---- panel ------------------------------------------------------------------------------------
export interface PanelProps {
  /** Engraved label at the top of the plate. */
  label?: string;
  title?: string;
  tone?: 'brass' | 'lapis' | 'sun';
  /** Small thing at the end of the label row (a badge, a tag). */
  aside?: React.ReactNode;
  /** 'glass' for things over the picture; 'plate' is painted metal with fixings. */
  kind?: 'glass' | 'plate';
  className?: string;
  children?: React.ReactNode;
  testId?: string;
}
/** Marks a panel whose text goes on below or above its edge, so it fades out there instead of being cut, and lets the keyboard scroll it. */
function useMoreBelow(): React.RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = ref.current;
    if (!e) return undefined;
    const look = (): void => {
      const scrolls = e.scrollHeight > e.clientHeight + 4;
      e.toggleAttribute('data-more', scrolls && e.scrollTop + e.clientHeight < e.scrollHeight - 6);
      e.toggleAttribute('data-past', scrolls && e.scrollTop > 6);
      if (scrolls) e.tabIndex = 0; else e.removeAttribute('tabindex');
    };
    const sizes = new ResizeObserver(look);
    sizes.observe(e);
    const watch = (): void => { for (const c of e.children) sizes.observe(c); look(); };
    const kids = new MutationObserver(watch);
    kids.observe(e, { childList: true });
    e.addEventListener('scroll', look, { passive: true });
    watch();
    return () => { sizes.disconnect(); kids.disconnect(); e.removeEventListener('scroll', look); };
  }, []);
  return ref;
}
export function Panel({ label, title, tone = 'brass', aside, kind = 'plate', className, children, testId }: PanelProps): React.JSX.Element {
  const id = useId();
  const body = useMoreBelow();
  return (
    <section className={cx('sp-panel', `sp-panel--${kind}`, `sp-panel--${tone}`, className)} aria-labelledby={label || title ? id : undefined} data-testid={testId}>
      {(label || aside) && (
        <header className="sp-panel__head">
          {label && <p className="sp-engraved" id={title ? undefined : id}>{label}</p>}
          {aside && <div className="sp-panel__aside">{aside}</div>}
        </header>
      )}
      {title && <h2 className="sp-panel__title" id={id} tabIndex={-1}>{title}</h2>}
      <div className="sp-panel__body" ref={body}>{children}</div>
    </section>
  );
}

// ---- button -----------------------------------------------------------------------------------
export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  children: React.ReactNode;
  look?: 'primary' | 'key' | 'quiet';
  icon?: string;
  /** Crew: whose control this is. In solo nothing changes. */
  control?: ControlId;
  /** Interface sound; '' = silent. */
  cue?: string;
  testId?: string;
}
export function Button({ children, look = 'key', icon, control, cue = 'ui.confirm', testId, onClick, className, ...rest }: ButtonProps): React.JSX.Element {
  const own = useOwner(control);
  return (
    <button
      type="button"
      {...rest}
      className={cx('sp-key', `sp-key--${look}`, own && !own.mine && 'is-theirs', className)}
      data-testid={testId}
      onClick={(e) => {
        if (own && !own.mine) { own.ask(); return; }
        if (cue) audio.play(cue);
        onClick?.(e);
      }}
    >
      {own && <StationGlyph role={own.role} size={22} />}
      {icon && !own && <Icon name={icon} />}
      <span className="sp-key__text">{children}</span>
      {own && !own.mine && <span className="sp-key__whose">{own.whose}</span>}
    </button>
  );
}
/** Null in solo, or for a control without an owner. */
export function useOwner(control: ControlId | undefined): { role: RoleId; mine: boolean; whose: string; ask: () => void } | null {
  const on = useMission((s) => s.teamMode);
  const use = useStation(control ?? 'mission');
  const { t } = useText();
  if (!on || !control) return null;
  return {
    role: use.role,
    mine: use.mine,
    whose: t('crew.whose', { who: use.playerName ?? t(`role.${use.role}.short`) }),
    ask: () => { void crew.handTo(use.role, { key: 'handover.control', params: {}, en: '' }); },
  };
}

// ---- readings ---------------------------------------------------------------------------------
export interface ReadoutProps {
  /** Text id: term.<id> names it (cadet.term.<id> in Cadet), why.<id> explains it in one line. */
  id: string;
  /** The exact value with its unit, as Engineer shows it. */
  value: string;
  /** What a Cadet reads first. Omit when the exact value is already plain. */
  plain?: string;
  tone?: Tone;
  tag?: 'forecast' | 'balanced' | 'estimate' | 'record';
  size?: 'm' | 'l';
  testId?: string;
  children?: React.ReactNode;
}
export function Readout({ id, value, plain, tone = 'plain', tag, size = 'm', testId, children }: ReadoutProps): React.JSX.Element {
  const { t, exact, cadet } = useText();
  const [open, setOpen] = useState(false);
  const boxId = useId();
  const shown = cadet ? plain ?? value : value;
  const name = t(`term.${id}`);
  const deep = cadet && (plain !== undefined || exact(`term.${id}`) !== name || hasKey(`why.${id}`));
  return (
    <div className={cx('sp-read', `sp-read--${size}`, `tone-${tone}`)} data-testid={testId}>
      <div className="sp-read__row">
        {deep ? (
          <button type="button" className="sp-term" aria-expanded={open} aria-controls={boxId} onClick={() => { audio.play('ui.tick'); setOpen(!open); }}>{name}</button>
        ) : (
          <span className="sp-term sp-term--plain">{name}</span>
        )}
        <span className={cx('sp-read__value', cadet && plain !== undefined && 'is-plain')}>
          {(tone === 'warn' || tone === 'bad' || tone === 'good') && <Icon name={tone === 'good' ? 'ok' : tone === 'warn' ? 'warn' : 'fail'} size={16} />}
          <bdi><Rolling text={shown} /></bdi>
        </span>
      </div>
      {children}
      {tag && <Tag kind={tag} />}
      {open && cadet && (
        <div className="sp-read__deep" id={boxId}>
          <p><span className="sp-engraved">{t('kit.engineer_says')}</span> <b>{exact(`term.${id}`)}</b> <bdi className="sp-num">{value}</bdi></p>
          {hasKey(`why.${id}`) && <p>{t(`why.${id}`)}</p>}
        </div>
      )}
      {!cadet && hasKey(`note.${id}`) && <p className="sp-read__note">{t(`note.${id}`)}</p>}
    </div>
  );
}
/** A counter's drums: when a figure changes, only the digits that differ turn. Text in Arabic letters is left as it is. */
export function Rolling({ text }: { text: string }): React.JSX.Element {
  if (!/\d/.test(text) || /[\u0600-\u06ff]/.test(text)) return <>{text}</>;
  // Each word holds together; a long value breaks between words as text does.
  const words = text.split(' ');
  return (
    <span className="sp-roll" dir="ltr">
      <span className="sp-hidden">{text}</span>
      <span aria-hidden="true">{words.map((w, k) => (
        <React.Fragment key={words.length - k}>
          <span className="sp-roll__word">{[...w].map((c, i) => (/\d/.test(c) ? <i key={w.length - i} style={{ '--d': c } as React.CSSProperties} /> : <span key={w.length - i} data-c={c} />))}</span>
          {k < words.length - 1 && ' '}
        </React.Fragment>
      ))}</span>
    </span>
  );
}
export function Tag({ kind }: { kind: 'forecast' | 'balanced' | 'estimate' | 'record' }): React.JSX.Element {
  const { t } = useText();
  return <span className={`sp-tag sp-tag--${kind}`}>{t(`tag.${kind}`)}</span>;
}

export interface GaugeProps extends ReadoutProps {
  now: number;
  min?: number;
  max: number;
  /** The line it must stay on the right side of. */
  limit?: number;
  limitText?: string;
  /** 'min' = must reach the limit; 'max' = must stay under it. */
  sense?: 'min' | 'max';
}
export function Gauge({ now, min = 0, max, limit, limitText, sense = 'max', ...read }: GaugeProps): React.JSX.Element {
  const at = (v: number): number => Math.max(0, Math.min(100, ((v - min) / (max - min || 1)) * 100));
  const met = limit === undefined || (sense === 'max' ? now <= limit : now >= limit);
  return (
    <Readout {...read} tone={read.tone ?? (met ? 'plain' : 'warn')}>
      <div className="sp-scale" data-met={met} style={{ '--now': `${at(now)}%`, '--limit': `${at(limit ?? min)}%` } as React.CSSProperties} aria-hidden="true">
        <span className="sp-scale__fill" />
        {limit !== undefined && <span className="sp-scale__limit" />}
        <span className="sp-scale__needle" />
      </div>
      {limitText && <p className="sp-read__limit">{limitText}</p>}
    </Readout>
  );
}

// ---- choice -----------------------------------------------------------------------------------
export interface Option { id: string; title: string; body?: string; detail?: string; icon?: string; control?: ControlId; tone?: Tone; disabled?: boolean; testId?: string }
/** A decision with consequences: two or three physical keys side by side. */
export function Choice({ options, onPick, label, picked }: { options: Option[]; onPick: (id: string) => void; label: string; picked?: string }): React.JSX.Element {
  return (
    <div className="sp-choice" role="group" aria-label={label} data-count={options.length}>
      {options.map((o) => <ChoiceKey key={o.id} o={o} picked={picked === undefined ? undefined : picked === o.id} onPick={onPick} />)}
    </div>
  );
}
function ChoiceKey({ o, picked, onPick }: { o: Option; picked: boolean | undefined; onPick: (id: string) => void }): React.JSX.Element {
  const own = useOwner(o.control);
  return (
    <button
      type="button"
      className={cx('sp-opt', o.tone && `tone-${o.tone}`, picked && 'is-picked', own && !own.mine && 'is-theirs')}
      aria-pressed={picked}
      disabled={o.disabled}
      data-testid={o.testId}
      onClick={() => { if (own && !own.mine) own.ask(); else { audio.play('ui.confirm'); onPick(o.id); } }}
    >
      <span className="sp-opt__mark">{own ? <StationGlyph role={own.role} /> : o.icon ? <Icon name={o.icon} size={24} /> : null}</span>
      <span className="sp-opt__title">{o.title}</span>
      {own && <span className="sp-opt__who">{own.whose}</span>}
      {o.body && <span className="sp-opt__body">{o.body}</span>}
      {o.detail && <span className="sp-opt__detail">{o.detail}</span>}
    </button>
  );
}

// ---- warning ----------------------------------------------------------------------------------
/** 'note' informs, 'caution' needs a decision before launch, 'danger' is for the Sun, heat and loss in flight. */
export function Warning({ level, title, children, live = true }: { level: 'note' | 'caution' | 'danger'; title: string; children?: React.ReactNode; live?: boolean }): React.JSX.Element {
  return (
    <div className={cx('sp-warning', `sp-warning--${level}`)} role={live ? (level === 'note' ? 'status' : 'alert') : undefined}>
      <Icon name={level === 'note' ? 'pin' : level === 'caution' ? 'warn' : 'storm'} size={22} />
      <div><p className="sp-warning__title">{title}</p>{children && <div className="sp-warning__body">{children}</div>}</div>
    </div>
  );
}

// ---- subtitles --------------------------------------------------------------------------------
interface Line { id: number; key: string; params?: Params; from: RoleId | 'ground' }
export const useLoop = create<{ lines: Line[] }>(() => ({ lines: [] }));
let lineId = 1;
/** A call on the loop: subtitle now, and its recording when there is one (cue `voice.<key>`). */
export function say(key: string, from: RoleId | 'ground' = 'ground', params?: Params, seconds?: number): void {
  // A station somebody sits at has no radio voice: its line is a note for that person to read out, and gets the time for it.
  const held = from !== 'ground' && useMission.getState().teamMode;
  const words = text().t(key, params).split(/\s+/).length;
  const ms = (seconds ?? Math.max(2.6, 1.2 + words * (held ? 0.5 : 0.36))) * 1000;
  const id = lineId++;
  useLoop.setState((s) => ({ lines: [...s.lines.slice(-1), { id, key, params, from }] }));
  if (!held && audio.has(`voice.${key}`)) audio.play(`voice.${key}`);
  whileRunning(ms, () => useLoop.setState((s) => ({ lines: s.lines.filter((l) => l.id !== id) })));
}
/** A timer that stands still while the game is held, as the voice does: the words stay as long as they are spoken. */
function whileRunning(ms: number, done: () => void): void {
  let left = ms, since = 0, timer: ReturnType<typeof setTimeout> | undefined;
  const go = (held: boolean): void => {
    if (held) { if (timer !== undefined) { clearTimeout(timer); timer = undefined; left -= performance.now() - since; } }
    else if (timer === undefined) { since = performance.now(); timer = setTimeout(() => { off(); done(); }, Math.max(0, left)); }
  };
  const off = useClock.subscribe((c) => go(c.holds.length > 0));
  go(useClock.getState().holds.length > 0);
}
export const hush = (): void => useLoop.setState({ lines: [] });
export function Subtitles(): React.JSX.Element | null {
  const lines = useLoop((s) => s.lines);
  const on = useGameSettings((s) => s.subtitles);
  if (!on) return null;
  return (
    <div className="sp-subtitles" aria-live="polite">
      {lines.map((l) => <SubtitleLine key={l.id} from={l.from} k={l.key} params={l.params} />)}
    </div>
  );
}
export function SubtitleLine({ from, k, params }: { from: RoleId | 'ground'; k: string; params?: Params }): React.JSX.Element {
  const { t } = useText();
  const held = useMission((s) => s.teamMode) && from !== 'ground';
  const name = useMission((s) => (from === 'ground' ? undefined : s.names[from]?.trim()));
  if (held) return <p className="sp-subtitle sp-subtitle--note" data-role={from}><StationGlyph role={from} size={30} /><span><span className="sp-subtitle__who">{name || t(`role.${from}.short`)}</span><small>{t('crew.read_out')}</small><br />{t(k, params)}</span></p>;
  return <p className="sp-subtitle"><span className="sp-subtitle__who">{t(from === 'ground' ? 'role.ground' : `role.${from}.short`)}</span> <span>{t(k, params)}</span></p>;
}

// ---- prompt -----------------------------------------------------------------------------------
/** The next thing to do, in the words of the device in use: <key>.mouse, .touch, .keyboard, or plain <key>. */
export function Prompt({ k, params }: { k: string; params?: Params }): React.JSX.Element | null {
  const { t } = useText();
  const device = useDevice((s) => s.device);
  const key = hasKey(`${k}.${device}`) ? `${k}.${device}` : k;
  // Taught once, a prompt only comes back when the player hesitates.
  const lesson = /prompt|finder/.test(k);
  const [late, setLate] = useState(() => lesson && useGameSettings.getState().taught.includes(k));
  useEffect(() => {
    const known = lesson && useGameSettings.getState().taught.includes(k);
    setLate(known);
    const t0 = performance.now();
    const id = known ? setTimeout(() => setLate(false), 7000) : undefined;
    return () => {
      clearTimeout(id);
      const s = useGameSettings.getState();
      if (lesson && !known && performance.now() - t0 > 900 && !s.taught.includes(k)) s.set({ taught: [...s.taught, k] });
    };
  }, [k, lesson]);
  if (late) return null;
  return <p className="sp-prompt" role="status"><span className="sp-prompt__lamp" aria-hidden="true" />{t(key, params)}</p>;
}

// ---- small controls ---------------------------------------------------------------------------
export function Segmented<T extends string>({ label, value, options, onChange, testId, hideLabel }: { label: string; value: T; options: { id: T; text: string; testId?: string; lang?: string }[]; onChange: (v: T) => void; testId?: string; hideLabel?: boolean }): React.JSX.Element {
  const name = useId();
  return (
    <fieldset className="sp-seg" data-testid={testId}>
      <legend className={hideLabel ? 'sp-hidden' : 'sp-engraved'}>{label}</legend>
      <div className="sp-seg__row">
        {options.map((o) => (
          <label key={o.id} className={cx('sp-seg__key', o.id === value && 'is-on')} data-testid={testId && `${testId}-${o.testId ?? o.id}`}>
            <input type="radio" name={name} value={o.id} checked={o.id === value} onChange={() => { audio.play('ui.tick'); onChange(o.id); }} />
            <span lang={o.lang}>{o.text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
export function Switch({ label, note, on, onChange, testId }: { label: string; note?: string; on: boolean; onChange: (v: boolean) => void; testId?: string }): React.JSX.Element {
  return (
    <label className="sp-switch">
      <span className="sp-switch__text">{label}{note && <small>{note}</small>}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => { audio.play('ui.tick'); onChange(e.target.checked); }} data-testid={testId} />
      <span className="sp-switch__body" aria-hidden="true" />
    </label>
  );
}
export interface SliderProps { label: string; value: number; min: number; max: number; step: number; text: string; onChange: (v: number) => void; onRelease?: () => void; control?: ControlId; ticks?: number; testId?: string; hideValue?: boolean }
/** An engraved scale with a brass pointer. Arrow keys, drag, or tap on the scale. */
export function Slider({ label, value, min, max, step, text: shown, onChange, onRelease, control, ticks = 10, testId, hideValue }: SliderProps): React.JSX.Element {
  const own = useOwner(control);
  const id = useId();
  const theirs = Boolean(own && !own.mine);
  return (
    <div className={cx('sp-slider', theirs && 'is-theirs')}>
      <div className="sp-slider__top">
        <label htmlFor={id} className="sp-engraved">{label}</label>
        {own && theirs && <span className="sp-slider__who"><StationGlyph role={own.role} size={20} /> {own.whose}</span>}
        {!hideValue && <output className="sp-num" htmlFor={id}><bdi>{shown}</bdi></output>}
      </div>
      <input
        id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={shown} data-testid={testId}
        style={{ '--at': `${((value - min) / (max - min)) * 100}%`, '--ticks': ticks } as React.CSSProperties}
        onPointerDown={(e) => { if (theirs) { e.preventDefault(); own!.ask(); } }}
        onKeyDown={(e) => { if (theirs && /^(Arrow|Home|End|Page)/.test(e.key)) { e.preventDefault(); own!.ask(); } }}
        onChange={(e) => { if (!theirs) onChange(Number(e.target.value)); }}
        onPointerUp={onRelease} onKeyUp={onRelease}
      />
    </div>
  );
}

/** Numbers that run to their value, so a change is seen. Still under reduced motion. */
export function useRunning(target: number, ms = 450): number {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (document.documentElement.dataset.motion === 'reduced' || from.current === target) { from.current = target; setV(target); return undefined; }
    const a = from.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number): void => {
      const k = Math.min(1, (now - t0) / ms);
      const x = a + (target - a) * (1 - (1 - k) ** 3);
      from.current = x;
      setV(x);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}
