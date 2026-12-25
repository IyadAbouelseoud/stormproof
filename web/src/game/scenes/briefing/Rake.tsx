// What a lamp close to the board does: it stands up and to one side, so every pin and every curled edge throws a shadow down
// and across. The papers move, so the shadows are laid under them again each frame, all in one draw. Prints are glossy.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, InstancedMesh, Mesh, Object3D, PlaneGeometry, ShaderMaterial, type Group, type MeshStandardMaterial } from 'three';
import { useDispose } from '../../places/build';

const MOST = 40;
/** Sheets: far and soft at the free lower corner, tight at the pinned edge. Pins (x = 1): a short stroke. */
const material = (): ShaderMaterial => new ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: 'varying vec2 vUv; varying float vPin; void main(){ vUv = uv; vPin = instanceColor.r; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vUv; varying float vPin;
    void main(){
      vec2 p = vUv * 1.3 - 0.15; float a;
      if (vPin > 0.5) { vec2 q = vUv - vec2(0.5, 0.5); a = 0.8 * smoothstep(0.5, 0.12, length(q * vec2(2.1, 1.0))); }
      else {
        float low = clamp(1.0 - p.y, 0.0, 1.0), s = mix(0.012, 0.10, low * low);
        vec2 k = smoothstep(vec2(-s), vec2(s), p) * smoothstep(vec2(1.0 + s), vec2(1.0 - s), p);
        a = 0.62 * k.x * k.y;
      }
      gl_FragColor = vec4(0.012, 0.006, 0.002, a);
    }`,
});
export function Rake({ side }: { /** 1 = the lamp stands at the left. */ side: number }): React.JSX.Element {
  const root = useRef<Group>(null);
  const geo = useMemo(() => new PlaneGeometry(1, 1), []);
  const mat = useMemo(material, []);
  useDispose(geo);
  useDispose(mat);
  const pins = useMemo(() => { const m = new InstancedMesh(geo, mat, MOST); m.frustumCulled = false; m.raycast = () => undefined; for (let i = 0; i < MOST; i++) m.setColorAt(i, WHITE); m.renderOrder = 3; return m; }, [geo, mat]);
  const sheets = useMemo(() => { const m = new InstancedMesh(geo, mat, MOST); m.frustumCulled = false; m.raycast = () => undefined; for (let i = 0; i < MOST; i++) m.setColorAt(i, BLACK); m.renderOrder = 1; return m; }, [geo, mat]);
  useDispose(pins);
  useDispose(sheets);
  const o = useMemo(() => new Object3D(), []);
  useFrame(() => {
    const board = root.current?.parent;
    if (!board) return;
    let n = 0;
    for (const g of board.children) {
      if (!g.name.startsWith('paper_') || !g.visible || n >= MOST) continue;
      const sheet = g.children[1];
      if (!sheet?.visible) continue;
      const w = sheet.scale.x, h = sheet.scale.y, up = Math.max(0, g.position.z - 0.0075), c = Math.cos(g.rotation.z), s = Math.sin(g.rotation.z);
      const dx = side * (0.016 + up * 1.5), dy = -0.016 - up * 1.3 - h / 2;
      o.position.set(g.position.x + dx - dy * s, g.position.y + dy * c, 0.0042);
      o.rotation.z = g.rotation.z - side * 0.012;
      o.scale.set(w * 1.3 * 1.01, h * 1.3 * 1.01, 1);
      o.updateMatrix();
      sheets.setMatrixAt(n, o.matrix);
      o.position.set(g.position.x + side * 0.0125, g.position.y - 0.0245, g.position.z + 0.0042);
      o.rotation.z = side * 0.82;
      o.scale.set(0.030, 0.036, 1);
      o.updateMatrix();
      pins.setMatrixAt(n, o.matrix);
      n += 1;
      // a print on glossy paper
      g.children[2]?.traverse((x) => { const m = (x as Mesh).material as MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial && m.map && !m.transparent && m.roughness > 0.4) { m.roughness = 0.34; m.envMapIntensity = 1.3; m.color.setScalar(1.35); } });
    }
    sheets.count = pins.count = n;
    sheets.instanceMatrix.needsUpdate = pins.instanceMatrix.needsUpdate = true;
  });
  return <group ref={root} name="rake"><primitive object={sheets} /><primitive object={pins} /></group>;
}
const WHITE = new Color(1, 1, 1), BLACK = new Color(0, 0, 0);
