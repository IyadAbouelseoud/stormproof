// The black box: the wall of what this crew has learned. A card for every past flight with its two lines, the
// promised one and the real one; the months of Sun they have lived through; storms met.
import React, { useMemo, useState } from 'react';
import { BufferGeometry, Float32BufferAttribute, Line, LineBasicMaterial } from 'three';
import { audio } from '../../audio';
import type { SceneModule } from '../../core/contracts';
import { director } from '../../core/director';
import { flyAgain, livedMonths, openCode, pastResult, promiseOf, shareCode, useGame, type PastFlight } from '../../core/mission';
import { useText } from '../../core/text';
import { Button, Dock, HudLayer, Panel, Readout, SunStrip } from '../../hud';
import { sharedMaterial } from '../../look';
import { ROOM } from '../../places/ControlRoom';
import { useDispose } from '../../places/build';
import './archive.css';

const COLS = 6;
function curve(tl: readonly { altitudeKm: number }[], span: number, w: number, h: number, color: string): Line {
  const pts: number[] = [];
  for (let i = 0; i <= 60; i++) {
    const d = Math.round((i / 60) * (Math.min(tl.length, span) - 1));
    pts.push((d / span - 0.5) * w, ((tl[d]!.altitudeKm - 100) / 600 - 0.5) * h, 0);
  }
  return new Line(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pts, 3)), new LineBasicMaterial({ color }));
}
function FlightCard({ p, i, row }: { p: PastFlight; i: number; row: number }): React.JSX.Element {
  const { plan, real } = useMemo(() => {
    const r = pastResult(p);
    const q = promiseOf(p.design);
    const n = r.timeline.findIndex((d) => d.forecast);
    const mine = n > 0 ? r.timeline.slice(0, n) : r.timeline;
    const span = Math.max(q.timeline.length, mine.length);
    return { plan: curve(q.timeline, span, 0.5, 0.3, '#5166c9'), real: curve(mine, span, 0.5, 0.3, '#2a2118') };
  }, [p]);
  useDispose(plan.geometry);
  useDispose(real.geometry);
  const x = ((i % COLS) - (row - 1) / 2) * 0.72;
  const y = 0.3 - Math.floor(i / COLS) * 0.52;
  return (
    <group position={[x, y, 0.01]} rotation-z={Math.sin(i * 7.3) * 0.025}>
      <mesh material={sharedMaterial('paper')}><boxGeometry args={[0.6, 0.44, 0.004]} /></mesh>
      <lineSegments position={[0, 0, 0.004]}><bufferGeometry><bufferAttribute attach="attributes-position" args={[new Float32Array([-0.25, -0.15, 0, 0.25, -0.15, 0, -0.25, -0.15, 0, -0.25, 0.15, 0]), 3]} /></bufferGeometry><lineBasicMaterial color="#8a8172" /></lineSegments>
      <primitive object={plan} position={[0, 0, 0.005]} />
      <primitive object={real} position={[0, 0, 0.006]} />
      <mesh position={[0, 0.2, 0.012]} material={sharedMaterial('brass')}><sphereGeometry args={[0.01, 12, 8]} /></mesh>
    </group>
  );
}
function World(): React.JSX.Element {
  const past = useGame((s) => s.past);
  return <group position={ROOM.wall.center} name="black_box">{past.slice(-COLS * 2).map((p, i, all) => <FlightCard key={p.id} p={p} i={i} row={Math.min(all.length, COLS)} />)}</group>;
}

function Hud(): React.JSX.Element {
  const tx = useText();
  const { t, num } = tx;
  const past = useGame((s) => s.past);
  const [code, setCode] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const months = useMemo(() => livedMonths(past), [past]);
  const storms = useMemo(() => new Set(past.flatMap((p) => pastResult(p).timeline.filter((d) => !d.forecast && (d.stormKp ?? 0) >= 7).map((d) => d.date))).size, [past]);
  const last = past.at(-1);
  const open = (): void => {
    if (openCode(code.trim())) { useGame.setState({ accepted: true, built: true }); void director.go('planning'); } else { audio.play('ui.warn'); setNote(t('error.invalid_code')); }
  };
  const copy = (p: PastFlight): void => { void navigator.clipboard?.writeText(shareCode(p.design)).then(() => setCopied(p.id), () => setNote(shareCode(p.design))); };
  return (
    <HudLayer>
      <Dock wide label={t('act.archive')}>
        <Panel label={t('act.archive')} title={t(past.length ? 'box.title' : 'box.empty')} testId="archive">
          <p className="sp-small">{t(past.length ? 'box.body' : 'box.empty_body')}</p>
          {last && (
            <>
              <Readout id="lived" value={t('box.months', { n: num(months.size) })} />
              <Readout id="stormsmet" value={num(storms)} />
              <SunStrip date={last.design.launchDate} />
            </>
          )}
          <ul className="sp-past">
            {[...past].reverse().map((p) => {
              const r = pastResult(p);
              const names = p.crew && Object.values(p.crew).filter(Boolean).join(tx.lang === 'ar' ? '، ' : ', ');
              return (
                <li key={p.id}>
                  <b>{t(`mission.${p.design.scenarioId}.title`)}</b>
                  <span>{tx.date(r.timeline[0]!.date)} · {t('box.days', { n: num(r.timeline.findIndex((d) => d.forecast) > 0 ? r.timeline.findIndex((d) => d.forecast) : r.lifetimeDays) })} · {t('box.stars', { n: num(r.operations?.totals.stars ?? 0), max: num(r.operations?.totals.maxStars ?? 0) })}</span>
                  {names && <span>{t('box.crew', { names })}</span>}
                  <div className="sp-actions"><Button onClick={() => void flyAgain(p.design, 'planning', p.challengeId)}>{t('box.fly')}</Button><Button look="quiet" onClick={() => copy(p)}>{t(copied === p.id ? 'debrief.code_copied' : 'debrief.copy_code')}</Button></div>
                </li>
              );
            })}
          </ul>
          <form className="sp-code" onSubmit={(e) => { e.preventDefault(); open(); }}>
            <label htmlFor="code" className="sp-engraved">{t('box.code')}</label>
            <input id="code" dir="ltr" value={code} autoComplete="off" spellCheck={false} onChange={(e) => { setCode(e.target.value); setNote(null); }} placeholder="SP2-…" data-testid="code" />
            <Button type="submit" cue="" disabled={!code.trim()}>{t('box.open')}</Button>
            {note && <p role="alert">{note}</p>}
          </form>
        </Panel>
        <div className="sp-actions sp-actions--dock"><Button look="primary" data-autofocus onClick={() => { useGame.setState({ picked: false }); void director.go('briefing'); }} testId="new-mission">{t('debrief.new_mission')}</Button></div>
      </Dock>
    </HudLayer>
  );
}
const scene: SceneModule = {
  id: 'archive', space: 'site', mood: 'control', places: ['control'], music: 'hall', next: ['briefing', 'planning'],
  World, Hud, preload: () => Promise.resolve(),
  arrival: { position: [6.4, 4.42, -11.6], target: [ROOM.wall.center[0], ROOM.wall.center[1], ROOM.wall.center[2]], fov: 40, keep: 1.4, look: { yaw: 0.3, pitch: 0.12 } },
};
export default scene;
