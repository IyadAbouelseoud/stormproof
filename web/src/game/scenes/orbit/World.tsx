// Orbit in 3D: the satellite over the true-scale Earth under the Sun of the day, and the pale one that flies
// where the forecast said ours would be. The gap between them is drawn smaller than life.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, MathUtils, type Group } from 'three';
import { useMission } from '../../../store';
import { camera, damp } from '../../core/camera';
import { useClock } from '../../core/clock';
import { skyAt } from '../../core/sky';
import { Satellite } from '../../satellite/Satellite';
import { orbitView } from '../../sky/orbitView';
import { SpaceStage } from '../../sky/SpaceStage';
import { stepFall, useOps } from './ops';

/** Metres on screen for a gap in kilometres: near ones can be told apart, far ones stay in view. */
export const gapDrawn = (km: number): number => Math.sign(km) * (0.12 + 1.9 * (1 - Math.exp(-Math.abs(km) / 70)));

export function World(): React.JSX.Element | null {
  const flight = useMission((s) => s.flight);
  const day = useClock((s) => Math.floor(s.day));
  const ghost = useRef<Group>(null);
  const ship = useRef<Group>(null);
  const heat = useRef(0);
  const [glow, setGlow] = React.useState(0);
  const sky = useMemo(() => (flight ? skyAt(flight, day) : null), [flight, day]);
  // A faint measure from ours to the forecast's.
  const line = useMemo(() => {
    const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(48 * 3), 3));
    return new LineSegments(g, new LineBasicMaterial({ color: '#93A6FF', transparent: true, opacity: 0.55, depthWrite: false }));
  }, []);
  const started = useRef(false);
  if (flight && !started.current) { started.current = true; if (Math.abs(orbitView.view.altitudeKm - flight.design.orbit.altitudeKm) > 1) orbitView.start(flight.design.orbit.type, flight.design.orbit.altitudeKm); }
  useFrame(({ clock }, raw) => {
    if (!flight) return;
    const dt = Math.min(raw, 0.1);
    const now = skyAt(flight, useClock.getState().day);
    orbitView.view.altitudeKm = now.altitudeKm;
    const stop = useOps.getState();
    const storm = stop.stop?.kind === 'storm' && stop.mode !== 'flying' ? flight.truth.operations?.storms.find((s) => s.id === stop.stop!.id)?.kp : stop.passing?.storm?.kp;
    orbitView.view.kp = damp(orbitView.view.kp, storm ?? Math.min(now.kp ?? 0, 5), 1.6, dt);

    const k = stepFall(dt);
    heat.current = MathUtils.smoothstep(k, 0.25, 0.8);
    if (Math.abs(glow - heat.current) > 0.03) setGlow(heat.current);
    if (k > 0.3 && k < 1) camera.shake(dt * 1.4 * k);
    const t = clock.elapsedTime;
    if (ship.current) {
      ship.current.rotation.set(Math.sin(t * 0.21) * 0.012 + Math.max(0, k - 0.55) * 2.4, Math.sin(t * 0.13) * 0.02, Math.sin(t * 0.17) * 0.01 + Math.max(0, k - 0.6) * 1.7);
      // She drops away and goes out; nothing explodes.
      const gone = MathUtils.smoothstep(k, 0.8, 1);
      ship.current.position.set(0, -gone * 9, -gone * 34);
      ship.current.visible = k < 0.985;
    }
    const g = ghost.current;
    if (g) {
      const gap = now.ghostAltitudeKm === null ? null : now.ghostAltitudeKm - now.altitudeKm;
      g.visible = gap !== null && Math.abs(gap) > 0.3;
      if (gap !== null) {
        const y = gapDrawn(gap);
        g.position.set(damp(g.position.x, -0.25 - Math.abs(y) * 0.2, 2, dt), damp(g.position.y, y, 2, dt), damp(g.position.z, 0.35 + Math.abs(y) * 0.55, 2, dt));
      }
      line.visible = g.visible && Math.abs(g.position.y) > 0.3;
      const p = line.geometry.getAttribute('position');
      for (let i = 0; i < 48; i++) { const f = 0.12 + (i / 48) * 0.76; p.setXYZ(i, g.position.x * f, g.position.y * f, g.position.z * f); }
      p.needsUpdate = true;
    }
  });
  if (!flight || !sky) return null;
  const d = flight.design;
  return (
    <>
      <SpaceStage month={Number(sky.date.slice(5, 7))} sunImage={sky.sunImage} />
      <group ref={ship}><Satellite formFactor={d.formFactor} parts={d.parts} deploy={1} power={glow > 0.7 ? 'safe' : 'on'} heat={glow} /></group>
      <group ref={ghost} position={[-0.3, 0.12, 0.4]} visible={false}><Satellite formFactor={d.formFactor} parts={d.parts} deploy={1} power="off" ghost /></group>
      <primitive object={line} frustumCulled={false} />
    </>
  );
}
