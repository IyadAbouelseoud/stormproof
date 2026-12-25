// The words and keys at the bench. Everything the hand can do in 3D is also a key here, so the keyboard reaches all of it.
import React, { useEffect, useMemo, useRef } from 'react';
import { useMission } from '../../../store';
import { climbKm, groundResolutionM, mbPerPass, panelGenW, partById, partsFor, useEngineStatus, type Part } from '../../../engineAdapter';
import { partName } from '../../../content';
import { finishBuild, promiseOf } from '../../core/mission';
import { useText, type Text } from '../../core/text';
import { useDirector } from '../../core/director';
import type { PartSlot } from '../../core/contracts';
import { Button, Dock, Foot, HudLayer, Icon, Panel, Prompt, StationGlyph, Tag, goalLine, amount, useOwner, useRunning } from '../../hud';
import { ORDER, busy, canRedo, canUndo, controlOf, mayTurn, missing, nextStep, framesFor } from './corner';
import { missedGoals, tally, troubles, type Said } from './numbers';
import { act, hand, pressPower, useCorner } from './store';

/** One small drawing per slot, in the kit's line. */
const GLYPH: Record<PartSlot, React.ReactNode> = {
  panels: <><path d="M3 7h7v10H3ZM14 7h7v10h-7Z" /><path d="M10 12h4M3 12h7M14 12h7" /></>,
  battery: <><path d="M4 8h15v9H4ZM19 11h2v3h-2" /><path d="m12.5 9.5-3 3.2h4l-3 3" /></>,
  computer: <><path d="M7 7h10v10H7Z" /><path d="M9.5 7V4M14.5 7V4M9.5 20v-3M14.5 20v-3M7 9.5H4M7 14.5H4M20 9.5h-3M20 14.5h-3" /></>,
  pointing: <><circle cx="12" cy="12" r="7.5" /><circle cx="12" cy="12" r="2" /><path d="M12 4.500v5.500M12 14v5.500M4.5 12H10M14 12h5.5" /></>,
  fuel: <><path d="M8 5.500h8c2 2 2 11 0 13H8c-2-2-2-11 0-13Z" /><path d="M12 5.500V3M6.6 12h10.8" /></>,
  camera: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><path d="M10.2 11a2 2 0 0 1 1.5-1.3" /></>,
  radio: <><path d="M12 20v-8" /><path d="M8.5 13.500a5 5 0 1 1 7 0M5.8 16.200a8.8 8.8 0 1 1 12.4 0" /></>,
};
const Glyph = ({ slot }: { slot: PartSlot }): React.JSX.Element => <svg className="sp-icon" viewBox="0 0 24 24" width={24} height={24} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{GLYPH[slot]}</svg>;

const digits = (v: number): number => (Math.abs(v) < 10 && Math.round(v * 10) % 10 !== 0 ? 1 : 0);
/** What one part is good for, in one figure from the engine's own formulas. */
function spec(p: Part, tx: Text, design: ReturnType<typeof useMission.getState>['design']): string {
  const km = design.orbit.altitudeKm;
  const v: Record<PartSlot, () => number> = {
    camera: () => groundResolutionM(p, km), panels: () => panelGenW(p, km), battery: () => p.capacityWh ?? 0, computer: () => (p.storageMB ?? 0) / 1000, radio: () => mbPerPass(p, design), pointing: () => p.offNadirFactor ?? 1, fuel: () => climbKm(p, km),
  };
  const x = v[p.slot as PartSlot]();
  return tx.t(`hangar.spec.${p.slot}`, { x: tx.num(x, digits(x)) });
}
const words = (said: Said, tx: Text): string => tx.t(said.key, Object.fromEntries(Object.entries(said.params).map(([k, v]) => [k, k.startsWith('usd') ? tx.usd(v) : tx.num(v, digits(v))])));

// ---- the seven slots --------------------------------------------------------------------------
function SlotKey({ slot, next }: { slot: PartSlot; next: boolean }): React.JSX.Element {
  const tx = useText();
  const s = useCorner((c) => c.s);
  const id = s.doc.installed[slot]?.partId;
  const name = tx.t(`hangar.slot.${slot}`);
  const state = id ? partName(id, tx.lang, id) : tx.t('hangar.empty');
  const own = useOwner(`part.${slot}`);
  return (
    <button
      type="button" className={`sp-slot ${id ? 'is-full' : 'is-empty'} ${next ? 'is-next' : ''}`} aria-pressed={s.slot === slot} aria-label={`${name}: ${state}${own && !own.mine ? `, ${own.whose}` : ''}`} title={`${name}: ${state}`}
      disabled={busy(s) || s.hand !== null || s.power === 'starting' || s.power === 'opening'} onClick={() => act({ do: 'open', slot })} data-testid={`slot-${slot}`}
    >
      <Glyph slot={slot} />
      <i className="sp-slot__state" aria-hidden="true" />
    </button>
  );
}
function PartKey({ p, lead }: { p: Part; lead: boolean }): React.JSX.Element {
  const tx = useText();
  const s = useCorner((c) => c.s);
  const design = useMission((m) => m.design);
  const own = useOwner(`part.${p.slot}`);
  const on = s.doc.installed[p.slot as PartSlot]?.partId === p.id;
  const see = (v: boolean) => (): void => useCorner.setState({ look: v ? p.id : null });
  const name = partName(p.id, tx.lang, p.name);
  const what = `${spec(p, tx, design)} · ${tx.t('hangar.mass_value', { kg: tx.num(p.massKg, 1) })}`;
  return (
    <button
      type="button" className={`sp-part ${on ? 'is-on' : ''} ${own && !own.mine ? 'is-theirs' : ''}`} data-lead={lead || undefined} data-testid={`${on ? 'remove' : 'pick'}-${p.id}`}
      aria-label={`${tx.t(on ? 'hangar.do.remove' : 'hangar.do.pick')}: ${name}, ${tx.t(`hangar.good.${p.id}`)}, ${what}`} onPointerEnter={see(true)} onPointerLeave={see(false)} onFocus={see(true)} onBlur={see(false)}
      onClick={() => { hand(on ? { do: 'remove', slot: p.slot as PartSlot } : { do: 'pick', id: p.id, by: 'key' }); }}
    >
      <span className="sp-part__name">{name}</span>
      <span className="sp-part__good">{tx.t(`hangar.good.${p.id}`)}</span>
      <span className="sp-part__what sp-num"><bdi>{what}</bdi></span>
      <span className="sp-part__do">{own && !own.mine ? <><StationGlyph role={own.role} size={16} /> {own.whose}</> : tx.t(on ? 'hangar.do.remove' : 'hangar.do.pick')}</span>
    </button>
  );
}
function FrameKeys(): React.JSX.Element | null {
  const { t } = useText();
  const s = useCorner((c) => c.s);
  const own = useOwner('frame');
  const frames = framesFor(s.doc.formFactor);
  if (frames.length < 2) return null; // nothing to choose
  return (
    <div className="sp-frames" role="group" aria-label={t('hangar.frame')}>
      {frames.map((ff) => (
        <button key={ff} type="button" aria-pressed={s.doc.formFactor === ff} aria-label={`${t(`hangar.frame.${ff}`)}${own && !own.mine ? `, ${own.whose}` : ''}`} disabled={busy(s) || s.hand !== null || s.power === 'starting' || s.power === 'opening'} onClick={() => hand({ do: 'frame', ff })} data-testid={`frame-${ff}`}>{ff}</button>
      ))}
    </div>
  );
}

// ---- Engineer's strip -------------------------------------------------------------------------
function Cell({ id, now, limit, bad, warn, unit, frac = 1, text, words = false }: { words?: boolean; id: string; now: number; limit: string; bad: boolean; warn?: boolean; unit: string; frac?: number; text?: (v: number) => string }): React.JSX.Element {
  const { t, num } = useText();
  const v = useRunning(now, 700);
  const was = useRef(now);
  const moved = useRef(0);
  if (Math.abs(was.current - now) > 1e-9) { moved.current++; was.current = now; }
  return (
    <div className={`sp-strip__cell ${bad ? 'is-bad' : warn ? 'is-warn' : ''}`} data-testid={`strip-${id}`} data-value={now}>
      <dt>{t(`hangar.strip.${id}`)}</dt>
      <dd key={moved.current} className={moved.current ? 'has-moved' : ''}>
        {(bad || warn) && <Icon name={bad ? 'fail' : 'warn'} size={14} />}
        <b><bdi>{text ? text(v) : `${num(v, frac)}${unit ? ` ${unit}` : ''}`}</bdi></b><small><bdi dir={words ? undefined : 'ltr'}>{limit}</bdi></small>
      </dd>
    </div>
  );
}
function Strip(): React.JSX.Element {
  const { t, num, usd } = useText();
  const doc = useCorner((c) => c.s.doc);
  const design = useMission((m) => m.design);
  const x = useMemo(() => tally(doc, design), [doc, design]);
  // With two parts fitted the margin runs to thousands of percent: that is no reading, only "plenty".
  const pct = (v: number): string => (v > 999 ? `> ${num(999)}%` : `${v > 0 ? '+' : ''}${num(v)}%`);
  const none = (): string => '–';
  // Until every part draws its power a margin would only flatter.
  const loaded = !missing(doc).length;
  const power = loaded && x.fit.power; const energy = loaded && x.fit.energy;
  const need = `≥ ${num(x.needPct)}%`;
  const bad = (c: keyof typeof x.fit): boolean => x.fit[c] !== undefined && !x.fit[c]!.pass;
  return (
    <div className="sp-strip" data-testid="strip">
      <dl>
        <Cell id="mass" now={x.kg} unit={t('unit.kg')} limit={`≤ ${num(x.kgMax)}`} bad={bad('mass')} />
        <Cell id="power" now={power ? x.powerPct : 0} unit="" limit={power ? need : t('hangar.strip.later')} words={!power} bad={bad('power')} text={power ? pct : none} />
        <Cell id="energy" now={energy ? x.energyPct : 0} unit="" limit={energy ? need : t('hangar.strip.later')} words={!energy} bad={bad('energy')} text={energy ? pct : none} />
        <Cell id="volume" now={x.units} unit="U" limit={`≤ ${num(x.unitsMax)}`} bad={bad('volume')} frac={2} />
        <Cell id="cost" now={x.usd} unit="" limit={`≤ ${usd(x.usdMax)}`} bad={bad('budget')} text={(v) => usd(Math.round(v / 1000) * 1000)} />
      </dl>
      <Tag kind="balanced" />
    </div>
  );
}

// ---- what is still wrong, before the switch ---------------------------------------------------
function Checks({ after }: { after: boolean }): React.JSX.Element {
  const tx = useText();
  const doc = useCorner((c) => c.s.doc);
  const design = useMission((m) => m.design);
  const engine = useEngineStatus((e) => e.status);
  const wrong = useMemo(() => troubles(doc, design, partsFor), [doc, design]);
  const goals = useMemo(() => missedGoals(promiseOf(design)).filter((g) => g.id !== 'cost'), [design, engine]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!wrong.length && !goals.length) return <p className="sp-bench__ok"><Icon name="ok" size={18} /> {tx.t('hangar.all_good')}</p>;
  return (
    <ul className="sp-bench__checks" data-testid="bench-checks">
      {wrong.map((w) => (
        <li key={w.check} className={w.stops ? 'is-stop' : ''}>
          <Icon name={w.stops ? 'fail' : 'warn'} size={18} />
          <span>{tx.cadet ? tx.t(`hangar.trouble.${w.check}`) : tx.msg(w.verdict.reason)}{!after && <button type="button" className="sp-term" onClick={() => act({ do: 'open', slot: w.slot })}>{tx.t('hangar.change', { slot: tx.t(`hangar.slot.${w.slot}`) })}</button>}</span>
        </li>
      ))}
      {goals.slice(0, 2).map((g) => <li key={g.id}><Icon name="warn" size={18} /><span>{tx.t(`goal.${g.id}`)}: {tx.t('goal.missed', { x: amount(tx, g.value, g.unit), target: goalLine(tx, g) })}</span></li>)}
      {!wrong.some((w) => w.stops) && <li className="is-note"><span>{tx.t('hangar.may_fly')}</span></li>}
    </ul>
  );
}

/** Notes that a screen reader hears; what a part did is read from its own line. */
const SPOKEN = new Set(['opened', 'lifted', 'turned', 'returned', 'against', 'home', 'removed', 'undone', 'redone', 'framed', 'power-early', 'power-refused', 'power', 'locked', 'power-off']);

export function HangarHud(): React.JSX.Element {
  const tx = useText();
  const { t, lang, cadet } = tx;
  const s = useCorner((c) => c.s);
  const said = useCorner((c) => c.said);
  const scenarioId = useMission((m) => m.design.scenarioId);
  const here = useDirector((d) => d.scene === 'hangar' && !d.travelling);
  const step = nextStep(s);
  const gaps = missing(s.doc);
  const kind = s.note.kind;
  /** The parts of the open slot, or the test. */
  const browsing = step === 'pick' || (step === 'power' && ['opened', 'power-refused', 'returned', 'wrong', 'away'].includes(kind));
  const options = useMemo(() => partsFor(s.slot, scenarioId), [s.slot, scenarioId]);
  const heldId = s.hand?.id ?? s.seating?.id ?? null;
  const nameOf = (id: string | null): string => (id ? partName(id, lang, partById(id)?.name ?? id) : '');
  const slotName = t(`hangar.slot.${s.note.slot ?? s.slot}`);
  const note = { part: nameOf(s.note.id), slot: slotName };

  // The next empty mount comes up by itself once the last part has been looked at.
  useEffect(() => {
    if (kind !== 'home' || !gaps.length) return undefined;
    const id = setTimeout(() => { const b = useCorner.getState().s; if (b.note.kind === 'home' && !b.hand) act({ do: 'open', slot: missing(b.doc)[0]! }); }, s.made > 2 ? 650 : 1200);
    return () => clearTimeout(id);
  }, [s.note.n]); // eslint-disable-line react-hooks/exhaustive-deps

  // The key that was pressed goes away with its step: keep the keyboard on the next one.
  const box = useRef<HTMLDivElement>(null);
  const byKey = useRef(false);
  useEffect(() => { if (byKey.current && step !== 'wait') box.current?.querySelector<HTMLButtonElement>('[data-lead]')?.focus(); }, [step, s.slot, browsing]);

  const wrongAt = s.hand?.over && s.hand.over !== s.hand.slot;
  const refused = kind === 'power-early' || kind === 'power-refused';
  const returned = s.framing === null && kind === 'framed' && s.note.slot;
  const line: { text: string; tone: 'bad' | 'good' | 'plain' } | null = wrongAt ? { text: t(`hangar.why.${s.hand!.slot}`), tone: 'bad' }
    : refused ? { text: t(`hangar.note.${kind}`, note), tone: 'bad' }
      : kind === 'framed' ? { text: t(returned ? 'hangar.note.frame_returned' : 'hangar.note.framed', { slot: slotName }), tone: returned ? 'bad' : 'good' }
        : said && !s.hand ? { text: words(said, tx), tone: said.tone } : null;
  const step_ = step === 'power' && browsing ? 'swap' : step;
  const title = browsing ? t(`hangar.slot.${s.slot}`) : t(`hangar.step.${step}.title`, { part: nameOf(heldId) });
  const undo = controlOf(s, { do: 'undo' }) ?? undefined;
  return (
    <HudLayer className="sp-hangar">
      <Dock label={t('hangar.panel')}>
        <Panel label={t(`hangar.step.${step_}.label`, { n: 7 - gaps.length })} title={title} aside={<FrameKeys />} testId="bench-panel" className="sp-bench">
          <div className="sp-bench__in" ref={box} onKeyDownCapture={() => { byKey.current = true; }} onPointerDownCapture={() => { byKey.current = false; }}>
            <div className="sp-slots" role="group" aria-label={t('hangar.slots')}>{ORDER.map((x) => <SlotKey key={x} slot={x} next={cadet && gaps[0] === x} />)}</div>
            {browsing ? <p className="sp-bench__what">{t(`hangar.what.${s.slot}`)}</p> : step !== 'power' && step !== 'done' && <p className="sp-bench__what">{t(`hangar.step.${step}.body`, { part: nameOf(heldId) })}</p>}
            {browsing && <div className="sp-parts" data-count={options.length}>{options.map((p, i) => <PartKey key={p.id} p={p} lead={i === (options[0]!.id === s.doc.installed[s.slot]?.partId ? 1 : 0)} />)}</div>}
            {!browsing && step === 'power' && <><p className="sp-bench__what">{t('hangar.step.power.body')}</p><Checks after={false} /></>}
            {step === 'done' && <><p className="sp-bench__what">{t('hangar.step.done.body')}</p><Checks after /></>}
            <div className="sp-hangar__keys">
              {step === 'place' && <Button look="primary" data-lead control={`part.${s.hand!.slot}`} cue="" onClick={() => hand({ do: 'place', mount: s.hand!.slot })} testId="place-part">{t('hangar.do.place')}</Button>}
              {step === 'place' && mayTurn(s.hand!.id) && <Button cue="" onClick={() => hand({ do: 'turn' })} testId="turn-part">{t('hangar.do.turn')}</Button>}
              {step === 'power' && <Button look="primary" data-lead={!browsing || undefined} control="build.poweron" cue="" onClick={pressPower} testId="power-on">{t('hangar.do.power')}</Button>}
              {step === 'done' && <Button look="primary" data-lead control="build.signoff" icon="arrow" onClick={() => { void finishBuild(); }} testId="build-done">{t('hangar.do.done')}</Button>}
              {canUndo(s) && step !== 'wait' && <Button look="quiet" control={undo} onClick={() => hand({ do: 'undo' })} testId="bench-undo">{t(s.hand ? 'hangar.do.back' : 'hangar.do.undo')}</Button>}
              {canRedo(s) && <Button look="quiet" control={controlOf(s, { do: 'redo' }) ?? undefined} onClick={() => hand({ do: 'redo' })} testId="bench-redo">{t('hangar.do.redo')}</Button>}
            </div>
          </div>
        </Panel>
      </Dock>
      <Foot>
        {here && line ? <p className={`sp-did is-${line.tone}`} key={`${line.text}`} data-testid="bench-said"><Icon name={line.tone === 'bad' ? 'warn' : line.tone === 'good' ? 'ok' : 'pin'} size={20} /><span>{line.text}</span></p>
          : here && step !== 'wait' && step !== 'power' && step !== 'done' && <Prompt k={`hangar.prompt.${step}`} />}
        {!cadet && <Strip />}
      </Foot>
      <p className="sp-hidden" role="status" aria-live="polite"><span key={s.note.n}>{SPOKEN.has(kind) && s.note.n > 0 ? `${t(kind === 'against' ? `hangar.why.${s.hand?.slot ?? s.slot}` : kind === 'framed' && returned ? 'hangar.note.frame_returned' : `hangar.note.${kind}`, note)} ${kind === 'home' && said ? words(said, tx) : ''}` : ''}</span></p>
    </HudLayer>
  );
}
