// Launch in 3D: the control room and its window, the pad at dawn, the climb, then space. The camera follows
// a list of shots; the player does the last two things by hand.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, MathUtils, Quaternion, Vector3 } from 'three';
import { useMission } from '../../../store';
import { audio } from '../../audio';
import { camera } from '../../core/camera';
import { flightClock } from '../../core/clock';
import type { CameraPose } from '../../core/contracts';
import { director, useDirector } from '../../core/director';
import { setPhase, useGame } from '../../core/mission';
import { reducedMotion } from '../../core/settings';
import { skyAt } from '../../core/sky';
import { say } from '../../hud';
import { PAD_TOP } from '../../places/PadExterior';
import { Rocket, rocketSpec, stillRocket, type RocketSpec } from '../../places/Rocket';
import { SunWall } from '../../places/SunWall';
import { Satellite } from '../../satellite/Satellite';
import { useDawn } from '../../sky/Dawn';
import { orbitView } from '../../sky/orbitView';
import { look } from '../../look';
import { SpaceStage } from '../../sky/SpaceStage';
import { ORBIT_POSE } from '../orbit/pose';
import { Plume } from './Plume';
import { BEATS, SHORT, ascent, beatAt, climb, countAt, useBeat } from './ascent';
import { useCalendar } from './calendar';

const [PX, PY, PZ] = PAD_TOP;
/** The rocket leans over as it goes round the Earth. */
const LEAN = -1.05;
const tilt = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), LEAN);
/** A point on the rocket's axis, metres from the satellite, in the scene. */
const along = (m: number): [number, number, number] => new Vector3(0, m, 0).applyQuaternion(tilt).toArray() as [number, number, number];
const add = (a: readonly number[], b: readonly number[]): [number, number, number] => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];

export const windowPose = (s: RocketSpec): CameraPose => ({ position: [7.9, 4.42, -12.1], target: [40, 4.6 + s.height * 0.034, -10.9], fov: s.height > 40 ? 17 : 11, look: { yaw: 0.02, pitch: 0.02 } });
const padPose = (s: RocketSpec): CameraPose => ({ position: [PX - 1.5 * s.height - 16, 2.4, PZ + 1.25 * s.height + 14], target: [PX + 2, PY + s.height * 0.52, PZ], fov: 40, look: { yaw: 0.05, pitch: 0.03 } });

export function World(): React.JSX.Element {
  const design = useMission((s) => s.design);
  const flight = useMission((s) => s.flight);
  const phase = useGame((s) => s.phase);
  const space = useDirector((s) => s.space);
  const spec = rocketSpec(design.rocketId);
  const drive = useRef(stillRocket());
  const rocket = useRef<Group>(null);
  const upper = useRef<Group>(null);
  const sat = useRef<Group>(null);
  const deploy = useRef(0);
  const shown = useCalendar((s) => s.date) ?? design.launchDate;
  const flying = phase === 'ascent' || phase === 'release' || phase === 'wings';
  const sky = useMemo(() => (flight ? skyAt(flight, 0) : null), [flight]);
  const done = useRef(new Set<string>());

  // Join the sequence where the saved phase says.
  useEffect(() => {
    if (phase === 'ascent' && ascent.t === 0) {
      ascent.short = useGame.getState().past.length > 0;
      if (ascent.short || reducedMotion()) ascent.t = SHORT.from;
      Object.assign(ascent, { released: 0, wings: 0 });
      done.current.clear();
      orbitView.start(design.orbit.type, design.orbit.altitudeKm);
      orbitView.u = orbitView.noon - 1.25;
      useDawn.setState({ goal: 0.62 });
      director.stage({ mood: 'dawn' });
      void camera.to(padPose(spec), { seconds: ascent.short ? 2.5 : 6.5, via: [[60, 9, -12], [PX - 190, 14, 60]] });
      audio.music('launch');
    }
    if ((phase === 'release' || phase === 'wings') && ascent.t < BEATS.release) {
      ascent.t = BEATS.release;
      ascent.released = phase === 'wings' ? 1 : 0;
      orbitView.start(design.orbit.type, design.orbit.altitudeKm);
    }
    if (phase === 'release' && beatAt(ascent) === 'release') useBeat.setState({ beat: 'release' });
  }, [phase, design, spec]);
  useEffect(() => () => { Object.assign(ascent, { t: 0, released: 0, wings: 0 }); useBeat.setState({ beat: 'dawn', count: 10 }); }, []);
  // Before dawn the eye is used to the dark room; outside it settles again.
  useEffect(() => { look.exposure = flying ? 1 : 1.45; return () => { look.exposure = 1; }; }, [flying]);
  // Leaving the ground for good: once, whichever way we got here.
  const once = (id: string, f: () => void): void => { if (!done.current.has(id)) { done.current.add(id); f(); } };

  useFrame((_, raw) => {
    if (!flying || flightClock.held) return;
    const dt = Math.min(raw, 0.1);
    const a = ascent;
    if (a.t < BEATS.release) a.t = Math.min(BEATS.release, a.t + dt * (a.short ? SHORT.rate : 1));
    if (a.released > 0 && a.released < 1) a.released = Math.min(1, a.released + dt / 5);
    if (a.wings > 0 && a.wings < 1) a.wings = Math.min(1, a.wings + dt / 6.5);
    const { t } = a;
    const beat = beatAt(a);
    const b = useBeat.getState();
    if (b.beat !== beat || (beat === 'count' && b.count !== countAt(t))) useBeat.setState({ beat, count: countAt(t) });
    const d = drive.current;

    if (t < BEATS.space) {
      const y = climb(t);
      d.burn = MathUtils.smoothstep(t, BEATS.ignition, BEATS.ignition + 1.6);
      d.thin = MathUtils.smoothstep(t, BEATS.liftoff + 6, BEATS.space);
      if (rocket.current) { rocket.current.position.set(PX, PY + y, PZ); rocket.current.rotation.z = -MathUtils.smoothstep(t, BEATS.liftoff + 5, BEATS.space + 8) * 0.35; }
      if (t > BEATS.range) once('range', () => say('radio.range', 'ground'));
      if (t > BEATS.count) once('count', () => { say('radio.count', 'systems-lead'); useDawn.setState({ goal: 1 }); });
      if (t > BEATS.ignition) { once('ignition', () => say('launch.ignition', 'ground')); camera.shake(dt * 1.5); }
      if (t > BEATS.liftoff) {
        once('liftoff', () => say('launch.liftoff', 'orbit-comms'));
        const p = padPose(spec);
        camera.hold({ ...p, target: [p.target[0], p.target[1] + y * 0.985, p.target[2]], fov: MathUtils.lerp(40, 20, MathUtils.smoothstep(t, BEATS.liftoff + 3, BEATS.space)) });
        if (t > BEATS.space - 5) useDawn.setState({ goal: 0 });
      }
      return;
    }
    once('space', () => {
      director.stage({ space: 'space', mood: 'space' });
      const at = along(spec.split - spec.fairing - 0.8);
      if (t < BEATS.fairing) void camera.to({ position: add(at, [spec.height * 0.62, spec.height * 0.1, -spec.height * 0.72]), target: at, fov: 40, look: { yaw: 0.4, pitch: 0.2 } }, { seconds: 0 });
    });
    d.thin = 1;
    d.burn = t < BEATS.staging ? 1 : t < BEATS.staging + 1.6 ? 0 : t < BEATS.cutoff ? 0.8 : 0;
    d.stage = t < BEATS.staging ? 0 : 1 + (t - BEATS.staging) * 3 + (t - BEATS.staging) ** 2 * 1.7;
    d.fairing = MathUtils.clamp((t - BEATS.fairing) / 5, 0, 1);
    if (t > BEATS.staging && t < BEATS.fairing) {
      once('staging', () => camera.shake(0.35));
      // The call comes when the gap can be seen.
      if (t > BEATS.staging + 1.3) once('staged', () => say('launch.stage', 'power-spacecraft'));
    }
    if (t > BEATS.fairing - 3.2) once('nose', () => { void camera.to({ position: add(along(spec.rf), [spec.rf * 4.2, spec.rf * 1.8, -spec.rf * 5]), target: along(spec.rf * 0.6), fov: 42, look: { yaw: 0.5, pitch: 0.3 } }, { seconds: t < BEATS.fairing ? 2.6 : 0 }); });
    if (t > BEATS.fairing) once('fairing', () => { say('launch.fairing', 'science'); camera.shake(0.25); });
    if (t > BEATS.cutoff) once('cutoff', () => { say('radio.cutoff', 'ground'); void camera.to({ position: [1.3, 0.5, -1.5], target: [0, 0, 0], fov: 38, keep: 0.5, look: { yaw: 0.9, pitch: 0.4 } }, { seconds: t < BEATS.release ? 3.4 : 0 }); });
    if (t >= BEATS.release && phase === 'ascent') once('release', () => setPhase('release'));

    // The satellite lets go, drifts clear, and stands up over the Earth.
    const r = MathUtils.smootherstep(a.released, 0, 1);
    if (sat.current) sat.current.quaternion.copy(tilt).slerp(new Quaternion(), r);
    if (upper.current) {
      const back = along(-(spec.fairing + 0.8) - 14 * a.released * a.released - (phase === 'wings' ? 200 * a.wings : 0));
      upper.current.position.set(back[0], back[1] - 4 * a.released ** 2, back[2] + 6 * a.released ** 2);
      upper.current.visible = a.wings < 0.7;
    }
    if (a.released > 0) once('let-go', () => { audio.play('wing.release'); say('launch.separation', 'orbit-comms'); void camera.to(ORBIT_POSE, { seconds: 4.8 }); });
    if (a.wings > 0) once('wings', () => { audio.play('wing.release'); audio.play('wing.swing'); });
    deploy.current = MathUtils.clamp(a.wings / 0.85, 0, 1);
    if (a.wings >= 0.85) once('lock', () => { audio.play('wing.lock'); say('launch.panels', 'power-spacecraft'); });
    if (a.wings >= 1) once('signal', () => { audio.play('radio.open'); say('launch.signal', 'ground'); });
  });

  return (
    <>
      <group visible={space === 'site'}>
        <SunWall date={shown} />
        <group ref={rocket} position={PAD_TOP}><Rocket rocketId={design.rocketId} drive={drive} first={<Plume stage="first" spec={spec} drive={drive} />} second={<Plume stage="second" spec={spec} drive={drive} />} /></group>
      </group>
      {sky && (
        <group visible={space === 'space'}>
          <SpaceStage month={Number(sky.date.slice(5, 7))} sunImage={sky.sunImage} waiting={space !== 'space'} />
          <group ref={upper} position={along(-(spec.fairing + 0.8))} quaternion={tilt}><Rocket rocketId={design.rocketId} drive={drive} first={<Plume stage="first" spec={spec} drive={drive} />} second={<Plume stage="second" spec={spec} drive={drive} />} /></group>
          <group ref={sat} quaternion={tilt}><Satellite formFactor={design.formFactor} parts={design.parts} drive={deploy} power={phase === 'wings' ? 'on' : 'safe'} /></group>
        </group>
      )}
    </>
  );
}
