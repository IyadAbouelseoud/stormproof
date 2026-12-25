// The envelope the challenges wait in: its flap, its string and button, and the corners of the slips that stand out of it.
// The front of it is the paper `bundle`, which moves and falls like every other; this follows it.
import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ExtrudeGeometry, MeshStandardMaterial, PlaneGeometry, Shape, type Group } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sharedMaterial } from '../../look';

const MANILA = new MeshStandardMaterial({ color: '#c79f63', roughness: 0.92 });
const FRONT = new MeshStandardMaterial({ color: '#b98f55', roughness: 0.92 });
const SLIP = new MeshStandardMaterial({ color: '#e6dcc6', roughness: 0.9 });
/** In widths of the envelope: x from -0.5 to 0.5, y down from the top edge. */
const flap = ((): (() => ExtrudeGeometry) => { let g: ExtrudeGeometry | null = null; return () => {
  if (g) return g;
  const s = new Shape();
  s.moveTo(-0.5, 0.004); s.lineTo(0.5, 0.004); s.lineTo(0.5, -0.02); s.quadraticCurveTo(0.2, -0.24, 0.05, -0.325); s.quadraticCurveTo(0, -0.35, -0.05, -0.325); s.quadraticCurveTo(-0.2, -0.24, -0.5, -0.02);
  g = new ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.002, bevelSegments: 1, curveSegments: 12 });
  return g;
}; })();
const slips = (() => { let g: ReturnType<typeof mergeGeometries> | null = null; return () => (g ??= mergeGeometries([[-0.2, 0.05, 0.05], [0.16, 0.07, -0.06], [-0.02, 0.035, 0.015]].map(([x, y, a], i) => new PlaneGeometry(0.56, 0.3).rotateZ(a!).translate(x!, y! - 0.13, -0.006 - i * 0.004)))); })();
export function Bundle(): React.JSX.Element {
  const ref = useRef<Group>(null);
  const front = useRef<Group>(null);
  useFrame(() => {
    const g = ref.current;
    const p = g?.parent?.getObjectByName('paper_bundle');
    if (!g || !p) return;
    g.visible = p.visible;
    if (!p.visible) return;
    const w = p.children[1]?.scale.x ?? 0.4, h = p.children[1]?.scale.y ?? 0.4;
    g.position.copy(p.position);
    g.rotation.z = p.rotation.z;
    g.scale.setScalar(w);
    front.current?.scale.set(1, h / w, 1);
  });
  return (
    <group ref={ref} visible={false}>
      <mesh geometry={slips()!} material={SLIP} />
      <group ref={front}><mesh position={[0, -0.5, 0.0095]} material={FRONT} receiveShadow><planeGeometry args={[1.0, 1.0]} /></mesh></group>
      <mesh geometry={flap()} position-z={0.014} material={MANILA} />
      <mesh position={[0, -0.275, 0.024]} rotation-x={Math.PI / 2} material={sharedMaterial('brass')}><cylinderGeometry args={[0.026, 0.026, 0.008, 28]} /></mesh>
      <mesh position={[0, -0.275, 0.029]} material={SLIP}><torusGeometry args={[0.019, 0.0028, 6, 28]} /></mesh>
    </group>
  );
}
