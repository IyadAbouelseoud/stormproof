// Planning: the Earth on the control room table. Drag the orbit, pick the rocket and the date, and read the
// promise. Everything here comes from the 2019 forecast (core/mission promiseOf); the real Sun is not known yet.
import React, { useDeferredValue, useMemo } from 'react';
import { rocketById, rockets } from '../../../engineAdapter';
import { rocketName } from '../../../content';
import { useMission } from '../../../store';
import { audio } from '../../audio';
import type { SceneModule } from '../../core/contracts';
import { crew, stationOf, useStation } from '../../core/crew';
import { dressingOf } from '../../core/dressing';
import { finishPlan, promiseOf } from '../../core/mission';
import { planDensityAt, planSunMonths } from '../../core/sky';
import { useText } from '../../core/text';
import { Button, Choice, Dock, Gauge, GoalGauges, HudLayer, Panel, Readout, Segmented, Slider, SunStrip, Tag, Warning, WhoseCall, useRunning } from '../../hud';
import { ROOM } from '../../places/ControlRoom';
import { SunWall, useWallDate, wallPicture } from '../../places/SunWall';
import { OrbitRing, TableGlobe } from '../../places/TableGlobe';
import './planning.css';

const clampKm = (km: number, id: string): number => {
  const r = rocketById(id)!;
  return Math.max(r.minAltKm, Math.min(r.maxAltKm, Math.round(km / 10) * 10));
};
const setKm = (km: number): void => {
  const m = useMission.getState();
  const next = clampKm(km, m.design.rocketId);
  if (next !== m.design.orbit.altitudeKm) { audio.play('ui.tick'); m.setAltitude(next); }
};
function setRocket(id: string): void {
  const m = useMission.getState();
  m.setRocket(id);
  const r = rocketById(id)!;
  if (!r.orbits.includes(m.design.orbit.type)) m.setOrbitType(r.orbits[0]!);
  m.setAltitude(clampKm(useMission.getState().design.orbit.altitudeKm, id));
}

function World(): React.JSX.Element {
  const design = useMission((s) => s.design);
  const mine = useStation('orbit.altitude').mine;
  const d = dressingOf(design.scenarioId);
  const ask = (): boolean => { if (!mine) void crew.handTo(stationOf('orbit.altitude'), { key: 'handover.control', params: {}, en: '' }); return mine; };
  return (
    <>
      <TableGlobe target={d.target} date={design.launchDate} type={design.orbit.type}>
        <OrbitRing km={design.orbit.altitudeKm} type={design.orbit.type} sat onDrag={setKm} canDrag={ask} />
      </TableGlobe>
      <SunWall date={design.launchDate} />
    </>
  );
}

function Hud(): React.JSX.Element {
  const tx = useText();
  const { t, num, cadet } = tx;
  const design = useMission((s) => s.design);
  const slow = useDeferredValue(design);
  const p = useMemo(() => promiseOf(slow), [slow]);
  const days = useRunning(p.lifetimeDays);
  const m = useMission.getState();
  const rocket = rocketById(design.rocketId)!;
  const months = planSunMonths() ?? [];
  const at = Math.max(0, months.findIndex((x) => x.month === design.launchDate.slice(0, 7)));
  const rho = planDensityAt(design.orbit.type, design.orbit.altitudeKm, design.launchDate);
  const base = planDensityAt(design.orbit.type, 500, design.launchDate);
  const wall = useWallDate(design.launchDate);
  const pic = wallPicture(wall.date);
  const fails = p.fit.filter((f) => !f.pass);
  const life = p.requirements.find((r) => r.id === 'lifetime');
  const event = dressingOf(design.scenarioId).eventDate;
  const endDate = p.timeline.at(-1)!.date;
  const km = design.orbit.altitudeKm;
  const setMonth = (i: number): void => {
    const day = Math.min(28, Number(design.launchDate.slice(8, 10)) || 15);
    m.setLaunchDate(`${months[i]!.month}-${String(day).padStart(2, '0')}`);
  };
  return (
    <HudLayer>
      <Dock wide label={t('act.planning')}>
        <Panel label={t('plan.promise')} aside={<Tag kind="forecast" />} tone="lapis" className="sp-panel--fixed" testId="promise">
          <p className="sp-promise"><strong className="sp-num">{p.lowerBound ? t('plan.at_least', { days: num(days) }) : num(days)}</strong> <span>{t('plan.days')}</span></p>
          <p className="sp-small">{t(event ? (endDate > event && design.launchDate < event ? 'plan.there' : 'plan.not_there') : life?.met ? 'plan.enough' : 'plan.short', { target: num(life?.target ?? 0), date: event ? tx.date(event) : '', end: tx.date(endDate) })}</p>
        </Panel>
        <Panel label={t('act.planning')} testId="plan">
          <WhoseCall control="orbit.altitude" />
          <Slider label={t('orbit.altitude')} control="orbit.altitude" value={km} min={rocket.minAltKm} max={rocket.maxAltKm} step={10} ticks={(rocket.maxAltKm - rocket.minAltKm) / 50} text={`${num(km)} ${t('unit.km')}`} onChange={setKm} testId="altitude" />
          {rho !== null && base !== null && (
            <Gauge id="air" value={`${rho.toExponential(1)} kg/m³`} plain={t(rho > base * 1.05 ? 'air.thicker' : rho < base * 0.95 ? 'air.thinner' : 'air.same', { x: num(rho > base ? rho / base : base / rho, 1) })} now={Math.log10(rho) + 14} max={4} tone="forecast" />
          )}
          {rocket.orbits.length > 1 && <Segmented label={t('orbit.type')} value={design.orbit.type} onChange={(v) => m.setOrbitType(v)} testId="orbit-type" options={rocket.orbits.map((o) => ({ id: o, text: t(o === 'SSO' ? 'orbit.sso' : 'orbit.iss') }))} />}
          <h3 className="sp-engraved">{t('launch.rocket')}</h3>
          <Choice label={t('launch.rocket')} picked={design.rocketId} onPick={setRocket} options={rockets().map((r) => ({ id: r.id, control: 'orbit.rocket', title: rocketName(r.id, tx.lang, r.name), body: t(`rocket.${r.id}`), detail: cadet ? undefined : t('rocket.detail', { kg: num(r.capacityKg), lo: num(r.minAltKm), hi: num(r.maxAltKm) }), testId: `rocket-${r.id}` }))} />
          {months.length > 0 && (
            <div className="sp-date">
              <Slider label={t('orbit.date')} control="orbit.date" value={at} min={0} max={months.length - 1} step={1} ticks={12} text={tx.month(months[at]!.month)} onChange={setMonth} testId="date" />
              <SunStrip date={design.launchDate} end={endDate} />
              <p className="sp-small">{t('plan.forecast_2019')}</p>
            </div>
          )}
          <h3 className="sp-engraved">{t('brief.objectives')}</h3>
          <GoalGauges goals={p.requirements} />
          {!cadet && <Readout id="disposal" value={t('disposal.years', { x: num(p.disposal.lifetimeYears, 1) })} tone={p.disposal.fcc.pass ? 'good' : 'warn'} />}
          {fails.map((f) => <Warning key={f.check} level="caution" title={t(`check.${f.check}`)} live={false}>{tx.msg(f.reason)}</Warning>)}
          {pic && <p className="sp-small">{t(wall.real ? 'plan.wall_real' : 'plan.wall_2019', { date: tx.date(pic.date) })}</p>}
          {!cadet && <p className="sp-read__note">{t('plan.drawn')}</p>}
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
  arrival: { position: [8.35, 4.42, -10.1], target: [ROOM.globe[0] - 0.12, ROOM.globe[1] + 0.02, ROOM.globe[2]], fov: 36, keep: 0.6, look: { yaw: 0.55, pitch: 0.3 } },
};
export default scene;
