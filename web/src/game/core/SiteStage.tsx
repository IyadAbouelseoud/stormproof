// The site: hall, control room and pad, mounted once and kept across travel so that a camera move through
// a window is one move through one world. Scenes say which rooms they can see (SceneModule.places).
import React, { Suspense, lazy, useMemo } from 'react';
import { create } from 'zustand';
import { useFrame } from '@react-three/fiber';
import type { SitePlace } from './contracts';
import { damp } from './camera';
import { useDirector } from './director';
import { Contained } from './Contained';

const Hall = lazy(() => import('../places/Hall').then((m) => ({ default: m.Hall })));
const ControlRoom = lazy(() => import('../places/ControlRoom').then((m) => ({ default: m.ControlRoom })));
const PadExterior = lazy(() => import('../places/PadExterior').then((m) => ({ default: m.PadExterior })));

/** Moving parts of the site any scene may drive. */
export const useSite = create<{ door: number; doorGoal: number }>(() => ({ door: 0, doorGoal: 0 }));
export const openDoor = (goal: number): void => useSite.setState({ doorGoal: goal });

export function SiteStage(): React.JSX.Element {
  const { scene, leaving, mods, space } = useDirector();
  const door = useSite((s) => s.door);
  const need = useMemo(() => {
    const out = new Set<SitePlace>();
    for (const id of [scene, leaving]) {
      const m = id && mods[id];
      if (m && m.space === 'site') for (const p of m.places ?? ['hall']) out.add(p);
    }
    return out;
  }, [scene, leaving, mods]);
  useFrame((_, dt) => {
    const s = useSite.getState();
    if (Math.abs(s.door - s.doorGoal) > 0.002) useSite.setState({ door: damp(s.door, s.doorGoal, 0.9, Math.min(dt, 0.1)) });
  });
  return (
    <group visible={space === 'site'} name="site">
      {need.has('hall') && <Contained name="hall"><Suspense fallback={null}><Hall door={door} /></Suspense></Contained>}
      {need.has('control') && <Contained name="control room"><Suspense fallback={null}><ControlRoom /></Suspense></Contained>}
      {need.has('pad') && <Contained name="pad"><Suspense fallback={null}><PadExterior /></Suspense></Contained>}
    </group>
  );
}
