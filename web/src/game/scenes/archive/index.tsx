// The black box: the wall of the control room. Every flight a sheet with two lines, the promise in blue and what
// happened in black; beside them one sheet with what this crew has learned. Any flight can be flown again or shared.
import React, { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { audio } from '../../audio';
import type { SceneModule } from '../../core/contracts';
import { director } from '../../core/director';
import { flyAgain, livedMonths, openCode, pastResult, promiseOf, shareCode, useGame, type PastFlight } from '../../core/mission';
import { useText } from '../../core/text';
import { Button, HeightChart, HudLayer, SunStrip } from '../../hud';
import { BoardFoot, Paper, PaperSync, Sheet, poseOn, scaleOf, useBoardView, usePapers, useRoom, type Rect } from '../../hud/paper';
import { loadControlRoom, ROOM } from '../../places/ControlRoom';
import { flownDays, lessons, stormDays } from './knows';
import { HANG, K, L, OnWall, W, WALL } from './wall';
import './archive.css';

const STEP = 0.74;
/** Two rows in five columns fill the wall beside the first sheet. */
const MOST = 10;
/** `page`: on a small window 0 is what the crew knows, then one flight each; on a wide one a stretch of the wall. */
const useWall = create<{ page: number; on: string | null }>(() => ({ page: 0, on: null }));
const newest = (past: PastFlight[]): PastFlight[] => [...past].reverse().slice(0, MOST);
const patchOf = (p: PastFlight): string | null => (pastResult(p).score.requirements.every((r) => r.met) ? p.design.scenarioId : null);
const x0 = (i: number): number => (i - 2.5) * STEP;
const isNarrow = (): boolean => scaleOf({ x: 0, y: 0, w: 2.9, h: 1.42 }) * K < 0.8;

function World(): React.JSX.Element {
  const { dir } = useText();
  const s = dir === 'rtl' ? -1 : 1;
  const past = useGame((q) => q.past);
  const cards = useMemo(() => newest(past), [past]);
  const px = usePapers((q) => q.px);
  const { page, on } = useWall();
  const room = useRoom();
  const narrow = isNarrow();
  const low = HANG - (px.knows ?? 420) * K - 0.035;
  const place = (i: number): [number, number] => [x0(1 + Math.floor(i / 2)) * s, i % 2 ? HANG - 0.7 : HANG];
  const tall = narrow ? (page ? (px[`card-${cards[page - 1]?.id}`] ?? 330) * K : HANG - low + (px.code ?? 110) * K) : 0;
  const cols = 1 + Math.ceil(cards.length / 2);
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
        return <Paper key={p.id} id={id} w={W} layout={L} at={place(i)} turn={Math.sin(i * 7.3 + 1) * 0.02 * s} lift={on === p.id ? 0.05 : 0} over={on === p.id ? 0.012 : 0} guess={300} patch={patch ? { src: `img/patches/${patch}.webp`, x: L - 48, y: 52, size: 72 } : undefined} onClick={() => useWall.setState({ on: p.id })} />;
      })}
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
      <h2>{t('box.days', { n: num(days) })}</h2>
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
  const { t, num, dir } = useText();
  const past = useGame((s) => s.past);
  const cards = useMemo(() => newest(past), [past]);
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
    <HudLayer>
      <Knows /><CodeSlip />
      {cards.map((p, i) => <Card key={p.id} p={p} n={past.length - i} />)}
      <BoardFoot label={t('act.archive')}>
        {pages > 1 && <div className="sp-pager">{arrow(-1)}<span className="sp-num" aria-live="polite">{num(page + 1)}/{num(pages)}</span>{arrow(1)}</div>}
        {sel && <Button look="primary" onClick={() => void flyAgain(sel.design, 'planning', sel.challengeId)} testId="fly-past">{t('box.fly', { n: num(past.length - cards.indexOf(sel)) })}</Button>}
        {sel && <Button onClick={() => copy(sel)} testId="copy-code">{t(copied === sel.id ? 'debrief.code_copied' : 'debrief.copy_code')}</Button>}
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
