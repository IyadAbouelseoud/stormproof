// The black box: the wall of the control room. Every flight a sheet with two lines, the promise in blue and what
// happened in black; beside them one sheet with what this crew has learned. Any flight can be flown again or shared.
import { patchOf as missionPatch } from '../../../challenges';
import React, { useEffect, useMemo, useState } from 'react';
import { CatmullRomCurve3, MeshStandardMaterial, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { create } from 'zustand';
import { audio } from '../../audio';
import type { SceneModule } from '../../core/contracts';
import { director, useDirector } from '../../core/director';
import { flyAgain, livedMonths, openCode, pastResult, promiseOf, shareCode, unseen, useGame, type PastFlight } from '../../core/mission';
import { reducedMotion } from '../../core/settings';
import { printCard } from '../../hud/photo';
import { useText } from '../../core/text';
import { Button, HeightChart, HudLayer, SunStrip } from '../../hud';
import { BoardFoot, Paper, PaperSync, Sheet, poseOn, scaleOf, useBoardView, usePapers, useRoom, type Rect } from '../../hud/paper';
import { sharedMaterial } from '../../look';
import { loadControlRoom, ROOM } from '../../places/ControlRoom';
import { flownDays, lessons, stormDays } from './knows';
import { HANG, K, L, OnWall, W, WALL } from './wall';
import './archive.css';

const STEP = 0.74;
/** Two rows in five columns fill the wall beside the first sheet. */
const MOST = 10;
/** `page`: on a small window 0 is what the crew knows, then one flight each; on a wide one a stretch of the wall. */
const useWall = create<{ page: number; on: string | null }>(() => ({ page: 0, on: null }));
/** The first four hang in the order they were flown, each in the place kept for it; a fuller wall starts with the newest. */
const KEPT = 4;
const hung = (past: PastFlight[]): PastFlight[] => (past.length <= KEPT ? past : [...past].reverse().slice(0, MOST));
const waiting = (past: PastFlight[]): number[] => (isNarrow() ? [] : Array.from({ length: Math.max(0, KEPT - past.length) }, (_, i) => past.length + i));
const FREE_H = 230;
const patchOf = (p: PastFlight): string | null => (pastResult(p).score.requirements.every((r) => r.met) ? missionPatch(p.design.scenarioId) : null);
const x0 = (i: number): number => (i - 2.5) * STEP;
const isNarrow = (): boolean => scaleOf({ x: 0, y: 0, w: 2.9, h: 1.42 }) * K < 0.8;

const cord = (pts: Vector3[], r = 0.0021): TubeGeometry => new TubeGeometry(new CatmullRomCurve3(pts), Math.max(8, pts.length * 5), r, 6);
/** A place kept for a flight that has not been flown: white cord round four pins. */
function FreePlace({ at }: { at: [number, number] }): React.JSX.Element {
  const g = useMemo(() => {
    const w = W / 2 - 0.02;
    const h = FREE_H * K;
    const c: [number, number][] = [[-w, -0.014], [w, -0.02], [w - 0.006, -h], [-w + 0.004, -h + 0.008]];
    const sides = c.map(([x, y], i) => { const [u, v] = c[(i + 1) % 4]!; return cord([new Vector3(x, y, 0.007), new Vector3((x + u) / 2, (y + v) / 2 - (i % 2 ? 0 : 0.004), 0.004), new Vector3(u, v, 0.007)]); });
    const heads = c.map(([x, y]) => new SphereGeometry(0.0062, 14, 10).translate(x, y, 0.009));
    return { sides: mergeGeometries(sides)!, heads: mergeGeometries(heads)! };
  }, []);
  useEffect(() => () => { g.sides.dispose(); g.heads.dispose(); }, [g]);
  return <group position={[at[0], at[1], 0.003]}><mesh geometry={g.sides} material={CORD} /><mesh geometry={g.heads} material={sharedMaterial('brass')} /></group>;
}
function Thread({ pins }: { pins: [number, number][] }): React.JSX.Element {
  const g = useMemo(() => mergeGeometries(pins.slice(1).map((b, i) => { const a = pins[i]!; return cord([0, 0.25, 0.5, 0.75, 1].map((t) => new Vector3(a[0] + (b[0] - a[0]) * t, a[1] - 0.014 + (b[1] - a[1]) * t - 0.05 * 4 * t * (1 - t) * Math.min(1, Math.abs(b[0] - a[0]) * 2), 0.0045)), 0.0019); }))!, [pins]);
  useEffect(() => () => g.dispose(), [g]);
  return <mesh geometry={g} material={THREAD} />;
}
const CORD = new MeshStandardMaterial({ color: '#efe6d2', roughness: 0.85 });
const THREAD = new MeshStandardMaterial({ color: '#2f3f8f', roughness: 0.9 });

/** The card of the flight just flown is pinned up while the player watches: its place is empty until the camera has come to rest. */
function useNewCard(): string | null {
  const [card, setCard] = useState(() => (reducedMotion() ? null : unseen.card));
  const travelling = useDirector((s) => s.travelling);
  useEffect(() => {
    if (travelling) return undefined;
    if (!card) { unseen.card = null; return undefined; }
    const a = setTimeout(() => { unseen.card = null; setCard(null); }, 900);
    // The pin goes in as the paper meets the cork.
    const b = setTimeout(() => audio.play('board.pin'), 1650);
    return () => { clearTimeout(a); if (unseen.card) clearTimeout(b); };
  }, [travelling, card]);
  return card;
}

function World(): React.JSX.Element {
  const coming = useNewCard();
  const [newest] = useState(coming);
  const { dir } = useText();
  const s = dir === 'rtl' ? -1 : 1;
  const past = useGame((q) => q.past);
  const cards = useMemo(() => hung(past), [past]);
  const px = usePapers((q) => q.px);
  const { page, on } = useWall();
  const room = useRoom();
  const narrow = isNarrow();
  const low = HANG - (px.knows ?? 420) * K - 0.035;
  const place = (i: number): [number, number] => [x0(1 + Math.floor(i / 2)) * s, i % 2 ? HANG - 0.7 : HANG];
  const tall = narrow ? (page ? (px[`card-${cards[page - 1]?.id}`] ?? 330) * K : HANG - low + (px.code ?? 110) * K) : 0;
  const free = waiting(past);
  const cols = 1 + Math.ceil((cards.length + free.length) / 2);
  // One thread from flight to flight, and on to the place of the next.
  const pins = useMemo(() => Array.from({ length: past.length <= KEPT ? Math.min(KEPT, cards.length + 1) : cards.length }, (_, i) => place(i)), [cards, past, s, narrow]); // eslint-disable-line react-hooks/exhaustive-deps
  useBoardView(() => {
    if (narrow) {
      const [x, y] = page ? place(page - 1) : [x0(0) * s, HANG];
      let r: Rect = { x, y: y - tall / 2 + 0.01, w: 0.7, h: tall + 0.09 };
      if (scaleOf(r) * K < 0.8) r = { x, y: y - 0.36, w: 0.7, h: 0.74 };
      return poseOn(WALL, r, 0.05 * s);
    }
    const shown = Math.min(4, cols);
    const first = page ? Math.max(0, cols - 4) : 0;
    return poseOn(WALL, { x: ((x0(first) + x0(first + shown - 1)) / 2) * s, y: -0.02, w: shown * STEP + 0.12, h: 1.42 }, 0.06 * s);
  }, [narrow, page, s, room, cols, Math.round(tall * 20)], 0.9);
  return (
    <OnWall lit x={narrow ? 0 : -0.6 * s}>
      <PaperSync />
      <Paper id="knows" w={W} layout={L} at={[x0(0) * s, HANG]} turn={-0.006 * s} guess={420} />
      <Paper id="code" w={W} layout={L} at={[x0(0) * s, low]} turn={0.01 * s} tint="blue" guess={110} />
      {cards.map((p, i) => {
        const patch = patchOf(p);
        const id = `card-${p.id}`;
        return <Paper key={p.id} id={id} w={W} layout={L} at={place(i)} turn={Math.sin(i * 7.3 + 1) * 0.02 * s} lift={on === p.id ? 0.05 : 0} over={on === p.id ? 0.012 : 0} away={coming === p.id} brought={newest === p.id} guess={300} patch={patch ? { src: `img/patches/${patch}.webp`, x: L - 48, y: 52, size: 72 } : undefined} onClick={() => useWall.setState({ on: p.id })} />;
      })}
      {past.length <= KEPT && cards.map((p, i) => coming === p.id && <FreePlace key={`kept-${p.id}`} at={place(i)} />)}
      {free.map((i) => <React.Fragment key={i}><Paper id={`free-${i}`} bare w={W} layout={L} at={place(i)} guess={FREE_H} /><FreePlace at={place(i)} /></React.Fragment>)}
      {!narrow && pins.length > 1 && <Thread pins={pins} />}
    </OnWall>
  );
}

function Card({ p, n }: { p: PastFlight; n: number }): React.JSX.Element {
  const tx = useText();
  const { t, num } = tx;
  const r = pastResult(p);
  const plan = useMemo(() => promiseOf(p.design), [p]);
  const names = p.crew && [...new Set(Object.values(p.crew).map((x) => x?.trim()).filter(Boolean))].join(tx.lang === 'ar' ? '، ' : ', ');
  const days = flownDays(r);
  const stars = r.operations?.totals;
  return (
    <Sheet id={`card-${p.id}`} layout={L} className="sp-pastcard" onPick={() => useWall.setState({ on: p.id })} pickLabel={`${t('box.flight', { n: num(n) })}, ${t(`mission.${p.design.scenarioId}.short`)}, ${t('box.days', { n: num(days) })}`} pickId={`flight-${n}`}>
      <p className="sp-engraved">{t('box.flight', { n: num(n) })} · {t(`mission.${p.design.scenarioId}.short`)}</p>
      <h2>{t('box.days', { n: num(days) })}{r.timeline[days]?.forecast && <small> {t('box.still')}</small>}</h2>
      <HeightChart truth={r} plan={plan} day={days} />
      <p className="sp-small">{num(p.design.orbit.altitudeKm)} {t('unit.km')} · {tx.month(r.timeline[0]!.date.slice(0, 7))}{stars ? ` · ${t('box.stars', { n: num(stars.stars), max: num(stars.maxStars) })}` : ''}</p>
      {names && <p className="sp-small">{t('box.crew', { names })}</p>}
    </Sheet>
  );
}
function Knows(): React.JSX.Element {
  const tx = useText();
  const { t, num, month } = tx;
  const past = useGame((s) => s.past);
  const months = useMemo(() => livedMonths(past).size, [past]);
  const storms = useMemo(() => stormDays(past), [past]);
  const learned = useMemo(() => lessons(past), [past]);
  const last = past.at(-1);
  if (!last) return <Sheet id="knows" layout={L} testId="archive"><h2>{t('box.empty')}</h2><p>{t('box.empty_body')}</p></Sheet>;
  return (
    <Sheet id="knows" layout={L} testId="archive">
      <h2>{t('box.title')}</h2>
      <p>{t('knows.lived', { n: num(months) })}{storms > 0 && ` ${t('knows.storms', { n: num(storms) })}`}</p>
      <SunStrip date={last.design.launchDate} />
      <ul className="sp-learned">
        {learned.map((l) => <li key={l.key}>{t(l.key, Object.fromEntries(Object.entries(l.params).map(([k, v]) => [k, k === 'month' ? month(String(v)) : num(Number(v))])))}</li>)}
      </ul>
    </Sheet>
  );
}
function CodeSlip(): React.JSX.Element {
  const { t } = useText();
  const [code, setCode] = useState('');
  const [bad, setBad] = useState(false);
  const open = (e: React.FormEvent): void => {
    e.preventDefault();
    if (openCode(code.trim())) { useGame.setState({ accepted: true, built: true }); void director.go('planning'); } else { audio.play('ui.warn'); setBad(true); }
  };
  return (
    <Sheet id="code" layout={L} className="sp-codeslip">
      <form onSubmit={open}>
        <label htmlFor="code">{t('box.code')}</label>
        <input id="code" dir="ltr" value={code} autoComplete="off" spellCheck={false} onChange={(e) => { setCode(e.target.value); setBad(false); }} placeholder="SP2-…" data-testid="code" />
        <Button type="submit" cue="" disabled={!code.trim()} testId="code-open">{t('box.open')}</Button>
        {bad && <p role="alert">{t('error.invalid_code')}</p>}
      </form>
    </Sheet>
  );
}

function Hud(): React.JSX.Element {
  const tx = useText();
  const { t, num, dir } = tx;
  const past = useGame((s) => s.past);
  const cards = useMemo(() => hung(past), [past]);
  const { page, on } = useWall();
  const [copied, setCopied] = useState<string | null>(null);
  useRoom();
  const narrow = isNarrow();
  const pages = narrow ? 1 + cards.length : cards.length > 6 ? 2 : 1;
  useEffect(() => { useWall.setState({ page: 0, on: null }); return () => useWall.setState({ page: 0, on: null }); }, []);
  useEffect(() => { if (narrow) useWall.setState({ on: page ? cards[page - 1]?.id ?? null : null }); }, [narrow, page, cards]);
  const sel = cards.find((p) => p.id === on);
  // Without a clipboard the code is shown, to be copied by hand.
  const copy = (p: PastFlight): void => { const c = shareCode(p.design); const show = (): void => { window.prompt(t('debrief.copy_code'), c); }; if (navigator.clipboard) void navigator.clipboard.writeText(c).then(() => setCopied(p.id), show); else show(); };
  const turn = (d: number): void => { audio.play('ui.page'); useWall.setState({ page: (page + d + pages) % pages }); };
  const arrow = (d: number): React.JSX.Element => <button type="button" className="sp-round" aria-label={t(d < 0 ? 'wall.back' : 'wall.next')} onClick={() => turn(d)} data-testid={d < 0 ? 'col-back' : 'col-next'}><span aria-hidden="true" dir="ltr">{(d < 0) === (dir === 'ltr') ? '‹' : '›'}</span></button>;
  return (
    <HudLayer className="sp-archive">
      <Knows /><CodeSlip />
      {cards.map((p) => <Card key={p.id} p={p} n={past.indexOf(p) + 1} />)}
      {waiting(past).map((i) => <Sheet key={i} id={`free-${i}`} layout={L} className="sp-freeplace"><p>{t('box.flight', { n: num(i + 1) })}</p><small>{t('box.waiting')}</small></Sheet>)}
      <BoardFoot label={t('act.archive')}>
        {pages > 1 && <div className="sp-pager">{arrow(-1)}<span className="sp-num" aria-live="polite">{num(page + 1)}/{num(pages)}</span>{arrow(1)}</div>}
        {sel && <Button look="primary" onClick={() => void flyAgain(sel.design, 'planning', sel.challengeId)} testId="fly-past">{t('box.fly', { n: num(past.indexOf(sel) + 1) })}</Button>}
        {sel && <Button onClick={() => copy(sel)} testId="copy-code">{t(copied === sel.id ? 'debrief.code_copied' : 'debrief.copy_code')}</Button>}
        {sel && <Button look="quiet" onClick={() => void printCard(past.indexOf(sel) + 1, tx)} testId="print-card">{t('card.make')}</Button>}
        <Button look={sel ? 'key' : 'primary'} data-autofocus onClick={() => { useGame.setState({ picked: false }); void director.go('briefing'); }} testId="new-mission">{t('debrief.new_mission')}</Button>
      </BoardFoot>
    </HudLayer>
  );
}
const scene: SceneModule = {
  id: 'archive', space: 'site', mood: 'control', places: ['control'], music: 'hall', next: ['briefing', 'planning'],
  World, Hud, preload: () => loadControlRoom().then(() => undefined),
  arrival: { position: [6.0, 4.42, -11.9], target: [ROOM.wall.center[0] - 0.4, ROOM.wall.center[1], ROOM.wall.center[2]], fov: 40, keep: 1.4, look: { yaw: 0.3, pitch: 0.12 } },
};
export default scene;
