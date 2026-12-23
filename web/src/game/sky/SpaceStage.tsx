// Everything round the satellite in space: stars, the Sun of the day, the Earth. Launch and orbit share it.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Quaternion } from 'three';
import { look } from '../look';
import { earthshine } from '../core/RoomLamps';
import { flightClock } from '../core/clock';
import type { SkyState } from '../core/contracts';
import { Earth, overPlace } from './Earth';
import { orbitView } from './orbitView';
import { Stars } from './Stars';
import { SunDisc } from './SunDisc';

export const SPACE_EXPOSURE = 1.8;
/** `waiting`: mounted but not yet on screen, so that its shaders and pictures are ready when the climb gets there. */
export function SpaceStage({ month, sunImage, waiting = false }: { month: number; sunImage: SkyState['sunImage']; waiting?: boolean }): React.JSX.Element {
  const view = useMemo(() => ({ current: orbitView.view }), []);
  const dir = useMemo(() => ({ current: orbitView.view.sun }), []);
  const dim = useRef(1);
  // The stars turn with the sky the Earth hangs in: the poles agree, and they wheel once an orbit.
  const turn = useRef(new Quaternion());
  useEffect(() => () => { look.sunFrom = null; (look as { sunGain?: number }).sunGain = 1; look.exposure = 1; earthshine.value = 0; }, []);
  useFrame((_, raw) => {
    if (waiting) return;
    const dt = Math.min(raw, 0.1);
    orbitView.pace = flightClock.playing ? 1.6 : 0.6;
    orbitView.step(dt);
    overPlace(orbitView.view.lat, orbitView.view.lon, orbitView.view.heading, turn.current);
    look.sunFrom = orbitView.view.sun.toArray() as [number, number, number];
    (look as { sunGain?: number }).sunGain = orbitView.lit;
    dim.current = orbitView.lit;
    // Earthshine: blue from below while the ground under us is in daylight, a trace of it at night.
    earthshine.value = 0.22 + 1.5 * Math.max(0, orbitView.view.sun.y);
    // Exposed for the satellite; the Earth is drawn darker by the same amount, or its clouds would burn out.
    look.exposure = SPACE_EXPOSURE;
  });
  return (
    <>
      <Stars turn={turn} />
      <SunDisc image={sunImage} dir={dir} dim={dim} />
      <Earth view={view} month={month} />
    </>
  );
}
