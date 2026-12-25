// Planning: the glass table is the control. Pull the orbit up and down through the air, slide the launch along the Sun's
// eleven years, pick up a rocket. The panel beside it holds the same three things for keys and exact values.
// Everything here comes from the 2019 forecast (core/mission promiseOf); the real Sun is not known yet.
import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Euler, TorusGeometry, Vector3 } from 'three';
import { create } from 'zustand';
import { leaned, partsFor, rocketById, rockets, type MissionDesign } from '../../../engineAdapter';
import { rocketName } from '../../../content';
import { useMission } from '../../../store';
import { audio } from '../../audio';
import type { ControlId, ISODate, SceneModule } from '../../core/contracts';
import { crew, stationOf, useStation } from '../../core/crew';
import { dressingOf } from '../../core/dressing';
import { useGame, finishPlan, promiseOf, type Promise2019 } from '../../core/mission';
import { planDensityAt, planSunMonths } from '../../core/sky';
import { useDevice } from '../../core/input';
import { useText } from '../../core/text';
import { Button, Choice, Dock, Gauge, GoalGauges, HudLayer, Panel, Readout, Segmented, Slider, Tag, Warning, WhoseCall, useRunning } from '../../hud';
import { ROOM } from '../../places/ControlRoom';
import { SunWall, useWallDate, wallPicture } from '../../places/SunWall';
import { GLOBE_AT, OrbitRing, Reach, TableGlobe, airFeel, inclination, ringR, type RingHold } from '../../places/TableGlobe';
import { RocketModels } from './RocketModels';
import { SEAT, SunTrack } from './SunTrack';
import './planning.css';

const clampKm = (km: number, id: string): number => {
  const r = rocketById(id)!;
  return Math.max(r.minAltKm, Math.min(r.maxAltKm, Math.round(km / 10) * 10));
};
const setKm = (km: number): void => {
  const m = useMission.getState();
  const next = clampKm(km, m.design.rocketId);
  if (next !== m.design.orbit.altitudeKm) { audio.play('ui.tick', { gain: 0.5 }); m.setAltitude(next); }
};
function setRocket(id: string): void {
  const m = useMission.getState();
  m.setRocket(id);
  const r = rocketById(id)!;
  if (!r.orbits.includes(m.design.orbit.type)) m.setOrbitType(r.orbits[0]!);
  m.setAltitude(clampKm(useMission.getState().design.orbit.altitudeKm, id));
}
type Tilt = MissionDesign['orbit']['type'];
/** Over the poles or leaning. Only the light rocket flies the leaning path: choosing it takes that rocket too. */
function setTilt(type: Tilt): void {
  const m = useMission.getState();
  if (type === m.design.orbit.type) return;
  audio.play('plan.click', { gain: 0.6 });
  if (type === 'SSO') { m.setOrbitType(type); return; }
  const d = leaned(m.design);
  if (!d) return;
  m.setRocket(d.rocketId);
  m.setOrbitType(type);
  m.setAltitude(d.orbit.altitudeKm);
}
/** The path not taken, faint on the table: a tap on it leans the orbit over, or stands it up again. */
function OtherPath({ type, km, onPick }: { type: Tilt; km: number; onPick: () => void }): React.JSX.Element {
  const [over, setOver] = useState(false);
  const fat = useMemo(() => new TorusGeometry(1, 0.06, 6, 64), []);
  const lean = useMemo(() => new Euler(Math.PI / 2 - (inclination(type) * Math.PI) / 180, 0.5, 0), [type]);
  useEffect(() => () => { fat.dispose(); document.body.style.cursor = ''; }, [fat]);
  return (
    <>
      <OrbitRing km={km} type={type} color={over ? '#E8C07A' : '#5F6C8C'} dim={!over} />
      <mesh
        name="other_path" geometry={fat} rotation={lean} scale={ringR(km)} onClick={(e) => { e.stopPropagation(); onPick(); }}
        onPointerOver={(e) => { e.stopPropagation(); setOver(true); document.body.style.cursor = 'pointer'; }} onPointerOut={() => { setOver(false); document.body.style.cursor = ''; }}
      ><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} /></mesh>
    </>
  );
}
/** Month `i` of the forecast, on the same day of the month as now. */
function setMonth(i: number): void {
  const months = planSunMonths() ?? [];
  const m = useMission.getState();
  const to = months[Math.max(0, Math.min(months.length - 1, i))]?.month;
  if (!to || to === m.design.launchDate.slice(0, 7)) return;
  const day = Math.min(28, Number(m.design.launchDate.slice(8, 10)) || 15);
  audio.play('plan.click', { gain: 0.6 });
  m.setLaunchDate(`${to}-${String(day).padStart(2, '0')}`);
}
const dayAfter = (d: ISODate, n: number): ISODate => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** What the plan has to reach (a free flight: nothing): the flood's own day in Jeddah, the days the mission asks for in Angola. */
export function goalOf(p: Pick<Promise2019, 'requirements' | 'timeline'>, launch: ISODate, event: ISODate | undefined): { date: ISODate; met: boolean; days: number } | null {
  const end = p.timeline.at(-1)!.date;
  if (event) return { date: event, met: launch < event && end > event, days: 0 };
  const life = p.requirements.find((r) => r.id === 'lifetime');
  return life ? { date: dayAfter(launch, life.target), met: life.met, days: life.target } : null;
}

// What the hand is doing, between the table and the label beside the ring.
const ring: RingHold = { km: 500, held: false, at: new Vector3() };
const useHand = create<{ ring: boolean; rocket: string | null }>(() => ({ ring: false, rocket: null }));
const label: { el: HTMLDivElement | null } = { el: null };

/** The air against the ring, in three strengths; heard only while the ring is held. */
function AirSound(): null {
  const held = useHand((s) => s.ring);
  const level = useMission((s) => { const a = airFeel(s.design.orbit.type, s.design.orbit.altitudeKm, s.design.launchDate); return a > 0.62 ? 3 : a > 0.4 ? 2 : 1; });
  useEffect(() => (held ? audio.loop(`plan.air-${level}`, { fade: 0.25 }) : undefined), [held, level]);
  return null;
}

function World(): React.JSX.Element {
  const tx = useText();
  const { t, num, date: day } = tx;
  const design = useMission((s) => s.design);
  const slow = useDeferredValue(design);
  const p = useMemo(() => promiseOf(slow), [slow]);
  const months = useMemo(() => planSunMonths() ?? [], []);
  const over = useHand((s) => s.rocket);
  const mine = useStation('orbit.altitude').mine;
  const d = dressingOf(design.scenarioId);
  const type = design.orbit.type;
  const rocket = rocketById(design.rocketId)!;
  const ask = useCallback((control: ControlId): boolean => { if (!mine) void crew.handTo(stationOf(control), { key: 'handover.control', params: {}, en: '' }); return mine; }, [mine]);
  const goal = d.free ? null : goalOf(p, slow.launchDate, d.eventDate);
  const past = useGame((s) => s.past);
  // Where earlier flights went to look, one pin each, but not under the mark of this one.
  const pins = useMemo(() => [...new Map(past.map((f) => dressingOf(f.design.scenarioId).target).filter((q) => q.lat !== d.target.lat || q.lon !== d.target.lon).map((q) => [`${q.lat},${q.lon}`, q])).values()], [past, d.target]);
  const near = useMemo(() => new Vector3(), []);
  useEffect(() => () => useHand.setState({ ring: false, rocket: null }), []);
  useFrame(({ camera, size }) => {
    if (!label.el) return;
    near.copy(ring.at).sub(GLOBE_AT).multiplyScalar(1.03).add(GLOBE_AT).project(camera);
    label.el.style.transform = `translate(${((near.x + 1) / 2) * size.width}px, ${((1 - near.y) / 2) * size.height}px)`;
  });
  return (
    <>
      <TableGlobe target={d.target} date={design.launchDate} type={type} seat={SEAT} hold={ring} pins={pins}>
        {rockets().map((r) => r.orbits.map((o) => {
          const own = r.id === design.rocketId;
          // The other path of the same rocket shows only when it is being weighed up.
          if (o !== type && !(over === r.id)) return null;
          return <Reach key={r.id + o} from={r.minAltKm} to={r.maxAltKm} type={o} own={own && o === type} strong={over === r.id} />;
        }))}
        <OtherPath type={type === 'SSO' ? 'ISS51.6' : 'SSO'} km={design.orbit.altitudeKm} onPick={() => { if (ask('orbit.type')) setTilt(type === 'SSO' ? 'ISS51.6' : 'SSO'); }} />
        <OrbitRing
          km={design.orbit.altitudeKm} type={type} sat date={design.launchDate} hold={ring}
          pull={{ onDrag: setKm, canDrag: () => ask('orbit.altitude'), limits: [rocket.minAltKm, rocket.maxAltKm], onHold: (on) => { audio.play(on ? 'plan.take' : 'plan.leave'); useHand.setState({ ring: on }); }, onStop: () => audio.play('plan.stop') }}
        />
      </TableGlobe>
      <SunTrack
        months={months} date={design.launchDate} name={tx.month(design.launchDate.slice(0, 7))} end={p.timeline.at(-1)!.date}
        goal={goal && { date: goal.date, met: goal.met, text: d.eventDate ? t('plan.flag_flood', { date: day(d.eventDate) }) : t('plan.flag_days', { days: num(goal.days) }) }}
        onPick={setMonth} canPick={() => ask('orbit.date')} onHold={(on) => audio.play(on ? 'plan.take' : 'plan.leave')}
      />
      <RocketModels
        ids={rockets().map((r) => r.id)} picked={design.rocketId} over={over} onOver={(id) => useHand.setState({ rocket: id })}
        words={(id) => { const r = rocketById(id)!; return [rocketName(id, tx.lang, r.name), t('plan.reach', { lo: num(r.minAltKm), hi: num(r.maxAltKm) })]; }}
        onPick={(id) => { if (ask('orbit.rocket') && id !== useMission.getState().design.rocketId) { audio.play('plan.rocket'); setRocket(id); } }}
      />
      <SunWall date={design.launchDate} />
      <AirSound />
    </>
  );
}

function Hud(): React.JSX.Element {
  const tx = useText();
  const { t, num, cadet } = tx;
  const design = useMission((s) => s.design);
  const slow = useDeferredValue(design);
  const p = useMemo(() => promiseOf(slow), [slow]);
  const days = useRunning(p.lifetimeDays, 220);
  const held = useHand((s) => s.ring);
  const mine = useStation('orbit.altitude').mine;
  const tag = useRef<HTMLDivElement>(null);
  useEffect(() => { label.el = tag.current; return () => { label.el = null; }; }, []);
  const rocket = rocketById(design.rocketId)!;
  const months = planSunMonths() ?? [];
  const at = Math.max(0, months.findIndex((x) => x.month === design.launchDate.slice(0, 7)));
  const km = design.orbit.altitudeKm;
  const rho = planDensityAt(design.orbit.type, km, design.launchDate);
  const base = planDensityAt(design.orbit.type, 500, design.launchDate);
  const air = rho !== null && base !== null ? t(rho > base * 1.05 ? 'air.thicker' : rho < base * 0.95 ? 'air.thinner' : 'air.same', { x: num(rho > base ? rho / base : base / rho, 1) }) : '';
  const wall = useWallDate(design.launchDate);
  const pic = wallPicture(wall.date);
  const fails = p.fit.filter((f) => !f.pass);
  const { eventDate: event, free } = dressingOf(design.scenarioId);
  const goal = free ? null : goalOf(p, slow.launchDate, event);
  // What would help, tried in the engine: the same satellite as high as this rocket goes.
  const rare = p.requirements.some((r) => r.id === 'revisit' && !r.met);
  const higher = useMemo(() => {
    const q = rare ? promiseOf({ ...slow, orbit: { ...slow.orbit, altitudeKm: rocketById(slow.rocketId)!.maxAltKm } }) : null;
    return q !== null && q.requirements.every((r) => r.met || (r.id !== 'revisit' && p.requirements.some((o) => o.id === r.id && !o.met)));
  }, [rare, slow, p]);
  // Or the leaning path, which crosses the place more often. For the flood it helps even a plan that already meets its goals.
  const lean = useMemo(() => {
    const d = (rare || event) && slow.orbit.type === 'SSO' ? leaned(slow) : null;
    if (!d) return null;
    const q = promiseOf(d);
    const [now, then] = [p, q].map((x) => x.requirements.find((r) => r.id === 'revisit')?.value ?? 0) as [number, number];
    const sound = q.fit.every((f) => f.pass || p.fit.some((g) => g.check === f.check && !g.pass)) && q.requirements.every((r) => r.met || p.requirements.some((o) => o.id === r.id && !o.met));
    return sound && then < now * 0.95 ? { now, then, cures: q.requirements.some((r) => r.id === 'revisit' && r.met) } : null;
  }, [rare, event, slow, p]);
  // Or one other camera or pointing that breaks nothing else. For the radar there is none: better pointing costs more than the budget.
  const cure = useMemo(() => rare && !higher && (['pointing', 'camera'] as const).some((slot) => partsFor(slot, slow.scenarioId).some((x) => {
    if (x.id === slow.parts[slot] || (slot === 'camera' && (x.id === 'camera-radar') !== (slow.parts.camera === 'camera-radar'))) return false;
    const q = promiseOf({ ...slow, parts: { ...slow.parts, [slot]: x.id } });
    return q.fit.every((f) => f.pass || p.fit.some((g) => g.check === f.check && !g.pass)) && q.requirements.every((n) => n.met || (n.id !== 'revisit' && p.requirements.some((o) => o.id === n.id && !o.met)));
  })), [rare, higher, slow, p]);
  const missed = p.requirements.filter((r) => !r.met && !(r.id === 'lifetime' && !event));
  // The table does the work; the scales behind this fold are for keys and exact values, and open by themselves for a keyboard.
  const keys = useDevice((s) => s.device === 'keyboard');
  const [open, setOpen] = useState(keys);
  useEffect(() => { if (keys) setOpen(true); }, [keys]);
  const count = p.lowerBound ? t('plan.at_least', { days: num(days) }) : num(days);
  return (
    <HudLayer className="plan">
      <div className="plan-label" ref={tag} data-held={held} aria-hidden="true">
        <span><b className="sp-num"><bdi>{num(km)} {t('unit.km')}</bdi></b><small>{held && air ? air : t('plan.pull')}</small></span>
      </div>
      <Dock label={t('act.planning')}>
        <Panel label={t('plan.promise')} aside={<Tag kind="forecast" />} tone="lapis" testId="promise">
          {!mine && <WhoseCall control="orbit.altitude" />}
          <p className="sp-promise"><strong className="sp-num">{count}</strong> <span>{t('plan.days')}</span></p>
          {goal && <p className="sp-small plan-goal" data-met={goal.met}>{t(event ? (goal.met ? (p.lowerBound ? 'plan.there_on' : 'plan.there') : 'plan.not_there') : goal.met ? 'plan.enough' : 'plan.short', { target: num(goal.days), date: event ? tx.date(event) : '', end: tx.date(p.timeline.at(-1)!.date) })}</p>}
          {cadet && missed.length > 0 && <GoalGauges goals={missed} />}
          {free && <p className="sp-small plan-goal" data-met>{t('plan.free')}</p>}
          {rare && !lean?.cures && <p className="sp-small plan-tip">{t(higher ? 'plan.tip_up' : cure ? 'plan.tip_camera' : 'plan.tip_trade')}</p>}
          {lean && (lean.cures || !rare) && <p className="sp-small plan-tip" data-testid="tip-tilt">{t('plan.tip_tilt', { now: num(lean.now, 1), then: num(lean.then, 1) })}</p>}
          <Segmented label={t('orbit.type')} value={design.orbit.type} onChange={(v) => { if (mine) setTilt(v); else void crew.handTo(stationOf('orbit.type'), { key: 'handover.control', params: {}, en: '' }); }} testId="orbit-type" options={[{ id: 'SSO', text: t('orbit.sso') }, { id: 'ISS51.6', text: t('orbit.iss') }]} />
          <p className="sp-small plan-why">{t(design.orbit.type === 'SSO' ? 'orbit.sso_why' : 'orbit.iss_why')}</p>
          <p className="sp-small plan-rocket"><b>{rocketName(rocket.id, tx.lang, rocket.name)}</b> <span>{t('plan.reach', { lo: num(rocket.minAltKm), hi: num(rocket.maxAltKm) })}</span></p>
          {fails.map((f) => <Warning key={f.check} level="caution" title={t(`check.${f.check}`)} live={false}>{tx.msg(f.reason)}</Warning>)}
          <details className="plan-more" data-testid="plan" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
            <summary data-testid="plan-exact">{t('plan.exact')}</summary>
            <Slider label={t('orbit.altitude')} control="orbit.altitude" value={km} min={rocket.minAltKm} max={rocket.maxAltKm} step={10} ticks={(rocket.maxAltKm - rocket.minAltKm) / 50} text={`${num(km)} ${t('unit.km')}`} onChange={setKm} testId="altitude" />
            {months.length > 0 && <Slider label={t('orbit.date')} control="orbit.date" value={at} min={0} max={months.length - 1} step={1} ticks={12} text={tx.month(months[at]!.month)} onChange={setMonth} testId="date" />}
            <Choice label={t('launch.rocket')} picked={design.rocketId} onPick={setRocket} options={rockets().map((r) => ({ id: r.id, control: 'orbit.rocket', title: rocketName(r.id, tx.lang, r.name), detail: t('rocket.detail', { kg: num(r.capacityKg), lo: num(r.minAltKm), hi: num(r.maxAltKm) }), testId: `rocket-${r.id}` }))} />
            {!cadet && (
              <>
                {rho !== null && <Gauge id="air" value={`${rho.toExponential(1)} kg/m³`} plain={air} now={Math.log10(rho) + 14} max={4} tone="forecast" />}
                {!free && <GoalGauges goals={p.requirements} />}
                <Readout id="disposal" value={t('disposal.years', { x: num(p.disposal.lifetimeYears, 1) })} tone={p.disposal.fcc.pass ? 'good' : 'warn'} />
                <p className="sp-read__note">{t('plan.drawn')}{pic ? ` ${t(wall.real ? 'plan.wall_real' : 'plan.wall_2019', { date: tx.date(pic.date) })}` : ''}</p>
              </>
            )}
            <p className="sp-small plan-note">{t('plan.forecast_2019')}</p>
          </details>
        </Panel>
        <div className="sp-actions sp-actions--dock">
          <Button look="primary" icon="arrow" control="plan.done" data-autofocus onClick={() => void finishPlan()} testId="plan-done">{t('orbit.continue')}</Button>
        </div>
      </Dock>
    </HudLayer>
  );
}

const scene: SceneModule = {
  id: 'planning', space: 'site', mood: 'control', places: ['control', 'hall'], music: 'plan', next: ['launch'],
  World, Hud, preload: () => Promise.resolve(),
  arrival: { position: [8.62, 4.84, -9.92], target: [ROOM.globe[0] + 0.02, ROOM.globe[1] - 0.04, ROOM.globe[2]], fov: 37, keep: 0.93, look: { yaw: 0.45, pitch: 0.24 } },
};
export default scene;
