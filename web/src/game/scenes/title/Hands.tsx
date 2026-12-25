// The title answers when it is touched: the lamp switches, the turntable spins, the white button wakes the satellite.
// Nothing here is needed to play, so nothing tells the player about it but the pointer.
import React, { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { CylinderGeometry, Vector3, type Vector3Tuple } from 'three';
import { patchOf } from '../../../challenges';
import { audio } from '../../audio';
import { SITE } from '../../core/contracts';
import { useGame } from '../../core/mission';
import { look, sharedMaterial } from '../../look';
import { usePicture } from '../../sky/textures';
import { poke, table } from '../hangar/Bench';
import { hallNodes } from '../../places/Hall';

export const lampKey = { on: true, at: 0 };
type Thing = 'lamp' | 'button' | 'table' | null;

export function TitleHands(): null {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  useEffect(() => {
    const el = gl.domElement;
    const v = new Vector3(), e = new Vector3();
    /** Is the pointer within `r` metres of a point, as the player sees it? */
    const near = (x: number, y: number, at: Vector3Tuple, r: number, tall = 0): boolean => {
      const { camera, size } = get();
      const box = el.getBoundingClientRect();
      v.set(...at).project(camera);
      e.set(...at).applyMatrix4(camera.matrixWorldInverse);
      const px = (r / -e.z) * camera.projectionMatrix.elements[5]! * size.height * 0.5;
      const dx = x - box.left - ((v.x + 1) / 2) * size.width, dy = y - box.top - ((1 - v.y) / 2) * size.height;
      return Math.hypot(dx, Math.max(0, Math.abs(dy) - (tall / r) * px)) < Math.max(px, 16);
    };
    const find = (x: number, y: number): Thing => {
      const b = hallNodes.get('button_power');
      if (b && near(x, y, b.getWorldPosition(new Vector3()).toArray(), 0.045)) return 'button';
      if (near(x, y, look.bulb, 0.11)) return 'lamp';
      if (near(x, y, [...SITE.fixture.center], 0.15, 0.16)) return 'table';
      return null;
    };
    let drag: { id: number; x: number; t: number } | null = null;
    let from: Thing = null;
    const down = (ev: PointerEvent): void => {
      if (!ev.isPrimary || ev.button !== 0) return;
      from = find(ev.clientX, ev.clientY);
      if (from === 'table') { drag = { id: ev.pointerId, x: ev.clientX, t: performance.now() }; el.style.cursor = 'grabbing'; table.goal = null; }
      if (from === 'lamp') {
        lampKey.on = !lampKey.on; lampKey.at = performance.now();
        audio.play('lamp.switch', { at: look.bulb });
        if (lampKey.on) audio.play('lamp.warm', { at: look.bulb, gain: 0.7 });
      }
      if (from === 'button') poke.press();
    };
    const move = (ev: PointerEvent): void => {
      if (!drag) { if (ev.pointerType === 'mouse' && ev.target === el) { const f = find(ev.clientX, ev.clientY); el.style.cursor = f === 'table' ? 'grab' : f ? 'pointer' : ''; } return; }
      if (ev.pointerId !== drag.id) return;
      const now = performance.now(), dt = Math.max(4, now - drag.t) / 1000;
      const da = ((ev.clientX - drag.x) / Math.max(320, Math.min(el.clientWidth, el.clientHeight))) * 4.4;
      table.angle += da;
      table.speed = table.speed * 0.6 + Math.max(-9, Math.min(9, da / dt)) * 0.4;
      drag.x = ev.clientX; drag.t = now;
    };
    const up = (ev: PointerEvent): void => {
      if (drag?.id !== ev.pointerId) return;
      if (performance.now() - drag.t > 90) table.speed *= 0.15;
      drag = null; el.style.cursor = '';
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      el.style.cursor = ''; lampKey.on = true; lampKey.at = 0;
    };
  }, [gl, get]);
  return null;
}

/** Where the patches of earlier missions stand, leaning on the harness board one before the other: x, z, turn, lean. */
const PLACES: readonly (readonly [number, number, number, number])[] = [[-2.36, -0.222, 0.05, 0.40], [-2.455, -0.226, -0.09, 0.42], [-2.408, -0.205, 0.14, 0.45], [-2.31, -0.202, -0.12, 0.47]];
const R = 0.041;
function Patch({ id, i }: { id: string; i: number }): React.JSX.Element | null {
  const map = usePicture(`img/patches/${id}.webp`);
  const back = useMemo(() => new CylinderGeometry(R * 1.0, R * 1.02, 0.0022, 48), []);
  useEffect(() => () => back.dispose(), [back]);
  const [x, z, a, lean] = PLACES[i]!;
  if (!map) return null;
  return (
    <group position={[x, MAT_Y + R * Math.cos(lean), z - R * Math.sin(lean)]} rotation={[Math.PI / 2 - lean, a, 0]}>
      <mesh geometry={back} material={sharedMaterial('foam_black')} castShadow receiveShadow />
      <mesh position-y={0.0013} rotation-x={-Math.PI / 2} receiveShadow><circleGeometry args={[R, 56]} /><meshStandardMaterial map={map} bumpMap={map} bumpScale={0.6} roughness={0.93} transparent alphaTest={0.35} /></mesh>
    </group>
  );
}
const MAT_Y = SITE.bench.center[1] + 0.003;

/** The bench remembers: one patch for each kind of mission flown, the latest on top. */
export function Patches(): React.JSX.Element {
  const past = useGame((s) => s.past);
  const ids = useMemo(() => [...new Set([...past].reverse().map((p) => patchOf(p.challengeId ?? p.design.scenarioId)))].slice(0, PLACES.length).reverse(), [past]);
  return <>{ids.map((id, i) => <Patch key={id} id={id} i={i} />)}</>;
}
