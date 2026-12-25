// The flight again on the table, then this flight's sheets on the wall.
import { patchOf } from '../../../challenges';
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useMission } from '../../../store';
import { audio } from '../../audio';
import { useDirector } from '../../core/director';
import { RoomLamp } from '../../core/RoomLamps';
import { drawn } from '../../core/drawn';
import { dressingOf, orderPicture } from '../../core/dressing';
import { challengeResult, lastDay, useGame } from '../../core/mission';
import { reducedMotion, useGameSettings } from '../../core/settings';
import { useText } from '../../core/text';
import { Paper, PaperSync, poseOn, scaleOf, useBoardView, usePapers, useRoom, type Rect } from '../../hud/paper';
import { ROOM } from '../../places/ControlRoom';
import { SunWall } from '../../places/SunWall';
import { OrbitRing, TableGlobe } from '../../places/TableGlobe';
import { Walk } from '../../places/room/Walk';
import { lamps } from '../../places/room/seen';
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

/** How the room took it: a lamp that burns on, or one that has been turned down. Read every frame. */
const mood = { down: 0, good: true, burn: { current: 1 } };
function RoomMood(): null {
  const flight = useMission((s) => s.flight);
  const step = useDebrief((s) => s.step);
  const won = flight ? challengeResult(flight.truth) : null;
  mood.good = won ?? flight?.truth.score.requirements.every((r) => r.met) ?? true;
  useEffect(() => () => { lamps.level = 1; mood.burn.current = 1; mood.down = 0; }, []);
  useFrame(() => {
    const told = step === 'said' || step === 'wall';
    mood.burn.current = (told && mood.good ? 1.12 : 1) * (1 - (mood.good ? 0.25 : 0.72) * mood.down);
    lamps.level = step === 'wall' ? 1.45 : told ? (mood.good ? 1.15 : 0.45) : 0.72;
  });
  return null;
}
function Table(): React.JSX.Element | null {
  const flight = useMission((s) => s.flight);
  const step = useDebrief((s) => s.step);
  const day = useDebrief((s) => (s.step === 'flood' ? eventDay() ?? 0 : s.day));
  const planDay = useDebrief((s) => (s.step === 'flood' ? eventDay() ?? 0 : s.planDay));
  const beat = useDebrief((s) => s.beat);
  const heights = useMemo(() => flight?.truth.timeline.slice(0, lastDay() + 1).map((d) => d.altitudeKm) ?? [], [flight]);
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
      <TableGlobe target={dressingOf(design.scenarioId).target} date={truth.eventReplay ? truth.eventReplay.date : truth.timeline[0]!.date /* one month's map for the whole replay */} type={type} air={false} burn={mood.burn}>
        {(beat > 0 || step !== 'run') && planDay < plan.timeline.length - 1 && <OrbitRing km={at(plan.timeline, planDay).altitudeKm} type={type} color="#93A6FF" dim={!down} />}
        {step !== 'flood' && heights.length > 1 && <Walk heights={heights} day={day} end={end} type={type} fell={truth.outcome.kind === 'reentered'} onDown={(k) => { mood.down = k; }} />}
        {there && !down && <OrbitRing km={real.altitudeKm} type={type} color={real.altitudeKm < 230 ? '#FF7A3C' : '#FFE9C9'} sat />}
      </TableGlobe>
      {/* A little of the globe's own light on the brass and the glass under it. */}
      <RoomLamp position={[ROOM.globe[0] + 0.3, ROOM.globe[1] - 0.24, ROOM.globe[2] + 0.12]} color="#8FB4EE" intensity={0.35} distance={1.1} />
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
  const patch = won ? patchOf(challengeId!) : all ? patchOf(flight.design.scenarioId) : null;
  const under = (id: string, guess: number): number => HANG - (px[id] ?? guess) * K - GAP;
  const narrow = isNarrow();
  const x = columnX(col) * s;
  // On a small window the camera reads one column; its height follows the words on it.
  const holdsFix: Column = narrow ? 'why' : 'flight'; // on a phone the keys need the foot of the first page
  const tall = col === holdsFix ? HANG - under(col, 400) + (px.fix ?? 130) * K : col === 'photos' ? 1.2 : (px[col] ?? 420) * K + (col === 'storms' && crewOn ? (px.crew ?? 260) * K + GAP : 0);
  useBoardView((): ReturnType<typeof poseOn> => {
    if (!narrow) return poseOn(WALL, { x: 0.02 * s, y: -0.02, w: 2.98, h: 1.46 }, 0.05 * s);
    let r: Rect = { x, y: HANG - tall / 2 + 0.015, w: 0.7, h: tall + 0.09 };
    if (scaleOf(r) * K < 0.8) r = { x, y: HANG - 0.36, w: 0.7, h: 0.74 };
    return poseOn(WALL, r, 0.05 * s);
  }, [narrow, col, s, room, narrow && Math.round(tall * 20)], 1.0);
  const at = (c: Column, y: number, dx = 0): [number, number] => [(columnX(c) + dx) * s, y];
  const top = HANG - (px.photos ?? 110) * K - 0.034; // clear of the sheet above: its last line says whose pictures these are
  const row = (px[prints[0]?.id ?? ''] ?? 250) * (PRINT_W / PRINT_L) + 0.022;
  return (
    <>
      <Paper id="flight" w={W} layout={L} at={at('flight', HANG)} turn={0.006 * s} guess={420} after={0.7} patch={patch ? { src: `img/patches/${patch}.webp`, x: L - 8, y: 10, size: 80 } : undefined} />
      {advice && <Paper id="fix" w={W} layout={L} at={at(holdsFix, under(holdsFix, 420))} turn={-0.012 * s} tint="blue" lift={0.004} over={0.004} guess={130} after={1.0} />}
      <Paper id="why" w={W} layout={L} at={at('why', HANG - 0.01)} turn={-0.008 * s} guess={420} after={1.35} />
      <Paper id="photos" w={W} layout={L} at={at('photos', HANG)} turn={0.004 * s} guess={96} after={1.65} />
      {px.photos && prints.map((p, i) => <Paper key={p.id} id={p.id} w={PRINT_W} layout={PRINT_L} photo={p.src} trim={narrow ? undefined : 1.32} at={at('photos', top - Math.floor(i / 2) * row, (i % 2 ? 1 : -1) * 0.158)} turn={[0.014, -0.018, -0.01, 0.012, 0.016, -0.008][i]! * s} over={i % 2 ? 0.003 : 0} guess={250} after={1.8 + i * 0.13} />)}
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
      <RoomMood />
      <PaperSync />
      <Table />
      <OnWall lit={step === 'wall'}>{step === 'wall' && <Sheets />}</OnWall>
    </>
  );
}
