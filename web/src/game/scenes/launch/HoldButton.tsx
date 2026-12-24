import React, { useEffect, useRef, useState } from 'react';
import { audio } from '../../audio';
import type { ControlId } from '../../core/contracts';
import { useGameSettings, useReducedMotion } from '../../core/settings';
import { useText } from '../../core/text';
import { StationGlyph, useOwner } from '../../hud';
import { Hold, useHold } from './hold';

/** Press and keep pressing: mouse, finger, Enter or Space. With reduced motion or "take your time", one tap. */
export function HoldButton({ children, control, onDone, testId }: { children: React.ReactNode; control: ControlId; onDone: () => void; testId: string }): React.JSX.Element {
  const { t } = useText();
  const own = useOwner(control);
  const calm = useReducedMotion();
  const slow = useGameSettings((s) => s.takeYourTime);
  const tap = calm || slow;
  const hold = useRef(new Hold());
  const btn = useRef<HTMLButtonElement>(null);
  const frame = useRef(0);
  const hush = useRef<(() => void) | null>(null);
  const touched = useRef(0);
  const [hint, setHint] = useState(false);
  const theirs = own && !own.mine;
  const finish = useRef(onDone);
  finish.current = onDone;

  const quiet = (): void => { hush.current?.(); hush.current = null; };
  const show = (k: number): void => { useHold.setState({ k }); btn.current?.style.setProperty('--hold', k.toFixed(3)); };
  useEffect(() => () => { cancelAnimationFrame(frame.current); quiet(); useHold.setState({ k: 0, done: false }); }, []);

  const done = (): void => { quiet(); show(1); useHold.setState({ done: true }); audio.play('launch.commit'); finish.current(); };
  const run = (): void => {
    let last = performance.now();
    cancelAnimationFrame(frame.current);
    const step = (now: number): void => {
      const h = hold.current;
      const end = h.step(Math.min(0.1, Math.max(0, (now - last) / 1000)));
      last = now;
      if (end) { done(); return; }
      show(h.k);
      if (h.down || h.k > 0) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };
  const press = (by: string): void => {
    touched.current = performance.now();
    if (theirs) { own.ask(); return; }
    if (!hold.current.press(by)) return;
    setHint(false);
    quiet();
    hush.current = audio.loop('launch.charge', { fade: 0.12 });
    run();
  };
  const letGo = (by?: string): void => {
    if (!hold.current.down) return;
    hold.current.letGo(by);
    if (!hold.current.down) { quiet(); setHint(true); }
  };
  const HOLD_KEYS = ['Enter', ' '];
  return (
    <div className="sp-hold">
      <button
        ref={btn} type="button" data-autofocus data-testid={testId} data-hold={tap ? 'tap' : 'hold'}
        className={`sp-key sp-key--primary sp-hold__key${theirs ? ' is-theirs' : ''}`}
        aria-describedby="sp-hold-how"
        onPointerDown={(e) => { if (tap || e.button !== 0) return; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the finger is gone already */ } press(`p${e.pointerId}`); }}
        onPointerUp={(e) => { touched.current = performance.now(); letGo(`p${e.pointerId}`); }}
        onPointerCancel={(e) => letGo(`p${e.pointerId}`)}
        onLostPointerCapture={(e) => letGo(`p${e.pointerId}`)}
        onKeyDown={(e) => { if (tap || !HOLD_KEYS.includes(e.key)) return; e.preventDefault(); if (!e.repeat) press(`k${e.key}`); }}
        onKeyUp={(e) => { if (tap || !HOLD_KEYS.includes(e.key)) return; e.preventDefault(); touched.current = performance.now(); letGo(`k${e.key}`); }}
        onBlur={() => letGo()}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (theirs) { if (tap) own.ask(); return; }
          // A click that no finger or key made comes from an assistive tool, which cannot hold: it counts at once.
          if (tap || performance.now() - touched.current > 700) { if (hold.current.tap()) done(); }
        }}
      >
        <span className="sp-hold__fill" aria-hidden="true" />
        {own && <StationGlyph role={own.role} size={22} />}
        <span className="sp-key__text">{tap ? t('launch.commit_tap') : children}</span>
        {theirs && <span className="sp-key__whose">{own.whose}</span>}
      </button>
      <p id="sp-hold-how" className="sp-small sp-hold__how" role="status">{t(tap ? 'launch.tap_how' : hint ? 'launch.hold_more' : 'launch.hold_how')}</p>
    </div>
  );
}
