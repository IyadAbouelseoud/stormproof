// The flight again on the table, then this flight's sheets on the wall.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ShaderMaterial, SphereGeometry } from 'three';
import { useMission } from '../../../store';
import { audio } from '../../audio';
import { useDirector } from '../../core/director';
import { drawn } from '../../core/drawn';
import { dressingOf, orderPicture } from '../../core/dressing';
import { challengeResult, lastDay, useGame } from '../../core/mission';
import { reducedMotion, useGameSettings } from '../../core/settings';
import { useText } from '../../core/text';
import { Paper, PaperSync, poseOn, scaleOf, useBoardView, usePapers, useRoom, type Rect } from '../../hud/paper';
import { ROOM } from '../../places/ControlRoom';
import { SunWall } from '../../places/SunWall';
import { OrbitRing, TableGlobe } from '../../places/TableGlobe';
import { HANG, K, L, OnWall, W, WALL } from '../archive/wall';
import { COLUMNS, eventDay, finishRun, useDebrief, type Column } from './state';

/** Seconds: the promise is read, the flight runs, the silence after it, the promise runs out alone. */
const READ = 1.5;
const RUN = 4.8;
const HUSH = 0.9;
const ALONE = 1.5;
const easeOut = (x: number): number => 1 - (1 - x) ** 1.6;

/** Drives the replay. Every number on screen follows the day it sets. */
function Replay(): null {
  const flight = useMission((s) => s.flight);
  const last = useRef(0);
  const from = useRef(drawn.count);
  useFrame((_, raw) => {
    const s = useDebrief.getState();
    if (!flight || s.step !== 'run' || useDirector.getState().travelling || drawn.count - from.current < 5) return;
    if (reducedMotion()) { finishRun(); return; }
    const t = s.t + Math.min(raw, 0.08);
    const end = lastDay();
    const planEnd = flight.plan.timeline.length - 1;
    const x = Math.min(1, Math.max(0, (t - READ) / RUN));
    const day = Math.round(easeOut(x) * end);
    const y = Math.min(1, Math.max(0, (t - READ - RUN - HUSH) / ALONE));
    const beat = t < 0.35 ? 0 : x < 1 ? 1 : y < 1 ? 2 : 3;
    if (beat !== s.beat) {
      if (beat === 1) audio.play('debrief.promise');
      if (beat === 2) audio.play(flight.truth.outcome.kind === 'reentered' ? 'debrief.stop' : 'debrief.hold');
      if (beat === 3) audio.play('debrief.took');
    }
    // A soft tick for every hundred days, as fast as they pass.
    if (Math.floor(day / 100) !== last.current) { last.current = Math.floor(day / 100); if (x < 1) audio.play('debrief.tick'); }
    useDebrief.setState({ t, day, planDay: Math.max(Math.min(day, planEnd), Math.round(day + easeOut(y) * Math.max(0, planEnd - day))), beat });
    if (y >= 1) finishRun();
  });
  return null;
}

/** The room's own air between the eye and the globe: the map is measured light and too strong for a lamp-lit table. */
const HAZE = new ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: 'varying vec3 vN, vW; void main(){ vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `varying vec3 vN, vW;
    void main(){
      vec3 n = normalize(vN), e = normalize(cameraPosition - vW);
      float rim = 1.0 - max(dot(n, e), 0.0);
      float dusk = smoothstep(0.55, -0.75, dot(n, normalize(vec3(0.35, 0.8, 0.45)))); // the lamps are above; its foot is in shade
      vec3 c = mix(vec3(0.060, 0.078, 0.100), vec3(0.008, 0.010, 0.016), dusk);
      gl_FragColor = vec4(c, 0.27 + 0.45 * dusk + 0.12 * rim * rim);
    }`,
});
const HAZE_BALL = new SphereGeometry(ROOM.globeR * 1.0015, 96, 64);
const Haze = (): React.JSX.Element => <mesh geometry={HAZE_BALL} material={HAZE} renderOrder={2} raycast={() => null} />;

function Table(): React.JSX.Element | null {
  const flight = useMission((s) => s.flight);
  const step = useDebrief((s) => s.step);
  const day = useDebrief((s) => (s.step === 'flood' ? eventDay() ?? 0 : s.day));
  const planDay = useDebrief((s) => (s.step === 'flood' ? eventDay() ?? 0 : s.planDay));
  const beat = useDebrief((s) => s.beat);
  if (!flight) return null;
  const { truth, plan, design } = flight;
  const end = lastDay();
  const type = design.orbit.type;
  const at = <T,>(tl: readonly T[], d: number): T => tl[Math.min(d, tl.length - 1)]!;
  const real = at(truth.timeline, day);
  const down = truth.outcome.kind === 'reentered' && day >= end;
  const there = step !== 'flood' || Boolean(truth.eventReplay?.alive);
  // The Sun on the screen keeps step in four pictures, not in hundreds.
  const sun = at(truth.timeline, Math.round((Math.min(3, Math.floor((day / Math.max(1, end)) * 3.999)) / 3) * end)).date;
  return (
    <>
      <TableGlobe target={dressingOf(design.scenarioId).target} date={truth.eventReplay ? truth.eventReplay.date : truth.timeline[0]!.date /* one month's map for the whole replay */} type={type} air={false}>
        <Haze />
        {(beat > 0 || step !== 'run') && planDay < plan.timeline.length - 1 && <OrbitRing km={at(plan.timeline, planDay).altitudeKm} type={type} color="#93A6FF" dim={!down} />}
        {there && !down && <OrbitRing km={real.altitudeKm} type={type} color={real.altitudeKm < 230 ? '#FF7A3C' : '#FFE9C9'} sat />}
      </TableGlobe>
      <SunWall date={sun} />
    </>
  );
}

// ---- the wall -----------------------------------------------------------------------------------
export const PRINT_L = 200;
const PRINT_W = 0.298;
const GAP = 0.035;
/** The photo orders that get a print on the wall: the flood, then the ones that came home, at most six, in their order. */
export function printsOf(): { id: string; src: string | null; date: string | null; credit: string | null; order: number }[] {
  const f = useMission.getState().flight;
  const orders = f?.truth.operations?.orders ?? [];
  const pick = [...orders].sort((a, b) => Number(b.kind === 'flood') - Number(a.kind === 'flood') || b.stars - a.stars || a.n - b.n).slice(0, 6).sort((a, b) => a.n - b.n);
  return pick.map((o) => {
    const p = o.stripsHome ? orderPicture(f!.design.scenarioId, o.strips.find((s) => s.homeDay !== null)?.date ?? o.opensDate) : null;
    return { id: `order-${o.id}`, src: p?.src ?? null, date: p?.date ?? null, credit: p?.credit ?? null, order: orders.indexOf(o) };
  });
}
export const isNarrow = (): boolean => scaleOf({ x: 0, y: 0, w: 2.86, h: 1.42 }) * K < 0.8;
export const columnX = (c: Column): number => (COLUMNS.indexOf(c) - 1.5) * 0.7;

function Sheets(): React.JSX.Element {
  const { dir } = useText();
  const s = dir === 'rtl' ? -1 : 1;
  const px = usePapers((q) => q.px);
  const col = useDebrief((q) => q.col);
  const flight = useMission((q) => q.flight)!;
  const crewOn = useMission((q) => q.teamMode);
  const advice = useDebrief((q) => q.advice);
  const room = useRoom();
  const prints = useMemo(printsOf, [flight]);
  const won = challengeResult(flight.truth);
  const challengeId = useGame((q) => q.challengeId);
  const all = flight.truth.score.requirements.every((r) => r.met);
  const patch = won ? (challengeId === 'jeddah-in-time' ? 'jeddah-flood' : challengeId) : all ? flight.design.scenarioId : null;
  const under = (id: string, guess: number): number => HANG - (px[id] ?? guess) * K - GAP;
  const narrow = isNarrow();
  const x = columnX(col) * s;
  // On a small window the camera reads one column; its height follows the words on it.
  const tall = col === 'flight' ? HANG - under('flight', 400) + (px.fix ?? 130) * K : col === 'photos' ? 1.2 : (px[col] ?? 420) * K + (col === 'storms' && crewOn ? (px.crew ?? 260) * K + GAP : 0);
  useBoardView((): ReturnType<typeof poseOn> => {
    if (!narrow) return poseOn(WALL, { x: 0.02 * s, y: -0.02, w: 2.98, h: 1.46 }, 0.05 * s);
    let r: Rect = { x, y: HANG - tall / 2 + 0.015, w: 0.7, h: tall + 0.09 };
    if (scaleOf(r) * K < 0.8) r = { x, y: HANG - 0.36, w: 0.7, h: 0.74 };
    return poseOn(WALL, r, 0.05 * s);
  }, [narrow, col, s, room, narrow && Math.round(tall * 20)], 1.0);
  const at = (c: Column, y: number, dx = 0): [number, number] => [(columnX(c) + dx) * s, y];
  const top = HANG - (px.photos ?? 96) * K - 0.02;
  const row = (px[prints[0]?.id ?? ''] ?? 250) * (PRINT_W / PRINT_L) + 0.022;
  return (
    <>
      <Paper id="flight" w={W} layout={L} at={at('flight', HANG)} turn={0.006 * s} guess={420} after={0.7} patch={patch ? { src: `img/patches/${patch}.webp`, x: L - 52, y: 56, size: 84 } : undefined} />
      {advice && <Paper id="fix" w={W} layout={L} at={at('flight', under('flight', 420))} turn={-0.012 * s} tint="blue" lift={0.004} over={0.004} guess={130} after={1.0} />}
      <Paper id="why" w={W} layout={L} at={at('why', HANG - 0.01)} turn={-0.008 * s} guess={420} after={1.35} />
      <Paper id="photos" w={W} layout={L} at={at('photos', HANG)} turn={0.004 * s} guess={96} after={1.65} />
      {prints.map((p, i) => <Paper key={p.id} id={p.id} w={PRINT_W} layout={PRINT_L} photo={p.src} trim={narrow ? undefined : 1.32} at={at('photos', top - Math.floor(i / 2) * row, (i % 2 ? 1 : -1) * 0.158)} turn={[0.014, -0.018, -0.01, 0.012, 0.016, -0.008][i]! * s} over={i % 2 ? 0.003 : 0} guess={250} after={1.8 + i * 0.13} />)}
      <Paper id="storms" w={W} layout={L} at={at('storms', HANG - 0.005)} turn={0.009 * s} guess={300} after={2.65} />
      {crewOn && <Paper id="crew" w={W} layout={L} at={at('storms', under('storms', 300))} turn={-0.007 * s} over={0.003} guess={260} after={3.0} />}
    </>
  );
}

export function World(): React.JSX.Element | null {
  const flight = useMission((s) => s.flight);
  const step = useDebrief((s) => s.step);
  const slow = useGameSettings((s) => s.takeYourTime);
  // Once the sentence has been read we turn round to the wall, unless the player has asked for time or for stillness.
  useEffect(() => {
    if (step !== 'said' || slow || reducedMotion()) return undefined;
    const id = setTimeout(() => { if (useDebrief.getState().step === 'said') useDebrief.setState({ step: 'wall' }); }, 5200);
    return () => clearTimeout(id);
  }, [step, slow]);
  if (!flight) return null;
  return (
    <>
      <Replay />
      <PaperSync />
      <Table />
      <OnWall lit={step === 'wall'}>{step === 'wall' && <Sheets />}</OnWall>
    </>
  );
}
