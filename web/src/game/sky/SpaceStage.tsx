// Everything round the satellite in space: stars, the Sun of the day, the Earth. Launch and orbit share it.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { look } from '../look';
import { flightClock } from '../core/clock';
import type { SkyState } from '../core/contracts';
import { Earth } from './Earth';
import { orbitView } from './orbitView';
import { Stars } from './Stars';
import { SunDisc } from './SunDisc';

export const SPACE_EXPOSURE = 1.8;
export function SpaceStage({ month, sunImage }: { month: number; sunImage: SkyState['sunImage'] }): React.JSX.Element {
  const view = useMemo(() => ({ current: orbitView.view }), []);
  const dir = useMemo(() => ({ current: orbitView.view.sun }), []);
  const dim = useRef(1);
  useEffect(() => () => { look.sunFrom = null; (look as { sunGain?: number }).sunGain = 1; look.exposure = 1; }, []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1);
    orbitView.pace = flightClock.playing ? 1.6 : 0.6;
    orbitView.step(dt);
    look.sunFrom = orbitView.view.sun.toArray() as [number, number, number];
    (look as { sunGain?: number }).sunGain = orbitView.lit;
    dim.current = orbitView.lit;
    // Exposed for the satellite; the Earth is drawn darker by the same amount, or its clouds would burn out.
    look.exposure = SPACE_EXPOSURE;
  });
  return (
    <>
      <Stars />
      <SunDisc image={sunImage} dir={dir} dim={dim} />
      <Earth view={view} month={month} />
    </>
  );
}
