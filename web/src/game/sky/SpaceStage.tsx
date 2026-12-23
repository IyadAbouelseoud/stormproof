// Everything round the satellite in space: stars, the Sun of the day, the Earth. Launch and orbit share it.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Quaternion, Vector3 } from 'three';
import { look } from '../look';
import { earthshine } from '../core/RoomLamps';
import { flightClock } from '../core/clock';
import type { SkyState } from '../core/contracts';
import { Earth, overPlace } from './Earth';
import { orbitView, type SpaceFrom } from './orbitView';
import { Stars } from './Stars';
import { SunDisc } from './SunDisc';

const NORTH = new Vector3(0, 1, 0);
export const SPACE_EXPOSURE = 1.8;
/** `waiting`: mounted but not yet on screen, so that its shaders and pictures are ready when the climb gets there.
 *  `from`: the way of looking, see orbitView.ts. The scene moves the camera itself. */
export function SpaceStage({ month, sunImage, waiting = false, from = 'near' }: { month: number; sunImage: SkyState['sunImage']; waiting?: boolean; from?: SpaceFrom }): React.JSX.Element {
  const view = useMemo(() => ({ current: orbitView.view }), []);
  if (!waiting) orbitView.from = from;
  const dir = useMemo(() => ({ current: new Vector3() }), []);
  const dim = useRef(1);
  // The stars turn with the sky the Earth hangs in: the poles agree, and they wheel once an orbit.
  const turn = useRef(new Quaternion());
  useEffect(() => () => { look.sunFrom = null; (look as { sunGain?: number }).sunGain = 1; orbitView.from = 'near'; look.exposure = 1; earthshine.value = 0; }, []);
  useFrame((_, raw) => {
    if (waiting) return;
    const dt = Math.min(raw, 0.1);
    orbitView.pace = flightClock.playing ? 1.6 : 0.6;
    orbitView.step(dt);
    const out = orbitView.from === 'outside';
    if (out) turn.current.setFromAxisAngle(NORTH, -orbitView.node);
    else overPlace(orbitView.view.lat, orbitView.view.lon, orbitView.view.heading, turn.current);
    dir.current.copy(out ? orbitView.sunOut : orbitView.view.sun);
    look.sunFrom = dir.current.toArray() as [number, number, number];
    const lit = out ? 1 : orbitView.lit;
    (look as { sunGain?: number }).sunGain = lit;
    dim.current = lit;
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
