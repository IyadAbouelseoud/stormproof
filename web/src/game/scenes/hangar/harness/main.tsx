// Private bench for the look, dev server only: /src/game/scenes/hangar/harness/index.html?mood=lamp&cam=bench&deploy=1
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import { SITE, type LightMood } from '../../../core/contracts';
import { LookRig, look } from '../../../look';
import { U } from '../../../look/state';
import { Hall } from '../../../places/Hall';
import { Satellite } from '../../../satellite/Satellite';
import { useSettings, type Quality } from '../../../state/settingsStore';

const q = new URLSearchParams(location.search);
const CAMS: Record<string, [number[], number[], number]> = {
  bench: [[-1.2, 1.55, 1.35], [...SITE.fixture.center], 32],
  close: [[-1.72, 1.42, 0.42], [-2, 1.3, 0], 34],
  wide: [[5.5, 2.4, 5.8], [-3, 1.9, -1.5], 50],
  floor: [[1.6, 1.1, 3.6], [-3, 0.6, -1], 40],
  sat: [[-1.5, 1.35, -0.75], [-2, 1.2, 0], 36],
};
const PARTS = { camera: 'camera-standard', panels: 'panels-medium', battery: 'battery-medium', radio: 'radio-standard', computer: 'computer-standard', pointing: 'pointing-standard', fuel: 'fuel-small' };
useSettings.setState({ quality: (q.get('q') as Quality) ?? 'high' });

function Cam(): null {
  const set = useThree((s) => s.set);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const [p, t, f] = CAMS[q.get('cam') ?? 'bench']!;
    const c = new PerspectiveCamera(f, size.width / size.height, 0.03, 60000);
    c.position.set(p[0]!, p[1]!, p[2]!);
    c.lookAt(t[0]!, t[1]!, t[2]!);
    set({ camera: c as never });
  }, [set, size]);
  return null;
}
function App(): React.JSX.Element {
  const [s, setS] = useState({ mood: (q.get('mood') ?? 'work') as LightMood, deploy: Number(q.get('deploy') ?? 0), power: (q.get('power') ?? 'off') as 'on' | 'off', heat: Number(q.get('heat') ?? 0), ghost: q.has('ghost'), open: q.has('open'), door: Number(q.get('door') ?? 0), ff: (q.get('ff') ?? '3U') as '1U' | '3U' | '6U' });
  Object.assign(window, { __set: (p: object) => setS((o) => ({ ...o, ...p })), __look: look, __U: U });
  return (
    <Canvas dpr={1} gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }} shadows onCreated={(st) => Object.assign(window, { __three: st })}>
      <color attach="background" args={['#05070a']} />
      <Cam />
      <LookRig mood={s.mood} />
      {s.mood !== 'space' && <Hall door={s.door} />}
      <group position={[...SITE.fixture.center]} rotation-z={Math.PI}><Satellite formFactor={s.ff} parts={PARTS} deploy={s.deploy} power={s.power} heat={s.heat} ghost={s.ghost} open={s.open} /></group>
    </Canvas>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
