// The Earth on the control room table with the planned orbit round it. The ring can be dragged up and down;
// the air is drawn in shells whose strength follows the engine's density on the 2019 forecast.
// Heights are drawn larger than life so that a few hundred kilometres can be seen and held.
import React, { useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { AdditiveBlending, BackSide, Color, Plane, ShaderMaterial, TorusGeometry, Vector3, type Group, type Mesh } from 'three';
import { camera } from '../core/camera';
import type { ISODate } from '../core/contracts';
import { planDensityAt } from '../core/sky';
import { Globe } from '../sky/Earth';
import { ROOM } from './ControlRoom';
import { useDispose } from './build';

export const HEIGHT_DRAWN = 4;
const R = ROOM.globeR;
export const ringR = (km: number): number => R * (1 + (km * HEIGHT_DRAWN) / 6371);
const RAD = Math.PI / 180;
export const inclination = (type: 'SSO' | 'ISS51.6'): number => (type === 'SSO' ? 97.5 : 51.6);

const airMaterial = (): ShaderMaterial => new ShaderMaterial({
  side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
  uniforms: { uK: { value: 0 }, uC: { value: new Color('#6f93e8') } },
  vertexShader: 'varying vec3 vN, vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform float uK; uniform vec3 uC; varying vec3 vN, vV; void main(){ float k = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uC * uK * smoothstep(0.35, 1.0, k), 1.0); }',
});
const SHELLS = [200, 300, 400, 500, 600, 700];

interface Ring { km: number; type: 'SSO' | 'ISS51.6'; color?: string; dim?: boolean }
export function OrbitRing({ km, type, color = '#C9D3FF', dim, sat, onDrag, canDrag }: Ring & { sat?: boolean; onDrag?: (km: number) => void; canDrag?: () => boolean }): React.JSX.Element {
  const dot = useRef<Group>(null);
  const grab = useRef<{ r0: number; d0: number; free: () => void } | null>(null);
  const cam = useThree((s) => s.camera);
  const line = useMemo(() => new TorusGeometry(1, 0.0042, 8, 160), []);
  const fat = useMemo(() => new TorusGeometry(1, 0.085, 6, 64), []);
  useDispose(line);
  useDispose(fat);
  const r = ringR(km);
  useFrame(({ clock }) => { const a = clock.elapsedTime * 0.35; dot.current?.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); });
  // Distance of the pointer from the globe's centre, on a plane through it that faces the viewer.
  const reach = (e: ThreeEvent<PointerEvent>): number => {
    const c = new Vector3(...ROOM.globe);
    const p = new Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new Vector3()), c);
    return e.ray.intersectPlane(p, new Vector3())?.distanceTo(c) ?? 0;
  };
  const down = (e: ThreeEvent<PointerEvent>): void => {
    if (!onDrag) return;
    e.stopPropagation();
    if (canDrag && !canDrag()) return;
    const d0 = reach(e);
    if (d0 <= 0) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    grab.current = { r0: r, d0, free: camera.lockLook() };
  };
  const move = (e: ThreeEvent<PointerEvent>): void => {
    const g = grab.current;
    if (g && onDrag) onDrag((((g.r0 * reach(e)) / g.d0 / R - 1) * 6371) / HEIGHT_DRAWN);
  };
  const up = (e: ThreeEvent<PointerEvent>): void => { if (grab.current) { grab.current.free(); grab.current = null; (e.target as Element).releasePointerCapture(e.pointerId); } };
  return (
    // The plane of the orbit: its axis leans from the pole by the inclination.
    <group rotation={[Math.PI / 2 - inclination(type) * RAD, 0.5, 0]}>
      <mesh geometry={line} scale={r} renderOrder={4}><meshBasicMaterial color={color} transparent opacity={dim ? 0.45 : 1} toneMapped={false} /></mesh>
      {onDrag && (
        <mesh
          geometry={fat} scale={r} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onPointerOver={() => { document.body.style.cursor = 'ns-resize'; }} onPointerOut={() => { document.body.style.cursor = ''; }}
        ><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} /></mesh>
      )}
      {sat && <group ref={dot}><mesh><sphereGeometry args={[0.0075, 16, 12]} /><meshBasicMaterial color="#FFF3DC" toneMapped={false} /></mesh></group>}
    </group>
  );
}
function Air({ km, type, date }: { km: number; type: 'SSO' | 'ISS51.6'; date: ISODate }): React.JSX.Element {
  const m = useMemo(airMaterial, []);
  useDispose(m);
  const mesh = useRef<Mesh>(null);
  const rho = planDensityAt(type, km, date);
  // The logarithm of the density: seven powers of ten do not fit on a screen.
  const goal = rho ? Math.max(0, Math.min(1, (Math.log10(rho) + 13.2) / 3.6)) * 0.34 : 0;
  useFrame((_, dt) => { m.uniforms.uK!.value += (goal - (m.uniforms.uK!.value as number)) * Math.min(1, dt * 5); });
  return <mesh ref={mesh} material={m} scale={ringR(km)} renderOrder={3}><sphereGeometry args={[1, 64, 32]} /></mesh>;
}
export function TableGlobe({ target, date, type, air = true, children }: { target: { lat: number; lon: number }; date: ISODate; type: 'SSO' | 'ISS51.6'; air?: boolean; children?: React.ReactNode }): React.JSX.Element {
  return (
    <group position={ROOM.globe} name="table_globe">
      <Globe radius={R} lat={target.lat} lon={target.lon} month={Number(date.slice(5, 7))} />
      {air && SHELLS.map((km) => <Air key={km} km={km} type={type} date={date} />)}
      {children}
    </group>
  );
}
