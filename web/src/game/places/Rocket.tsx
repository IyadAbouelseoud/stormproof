// The two rockets, by id from content/rockets.json: a slim light launcher about 18 m tall and a rideshare
// rocket about 70 m tall. Original and unbranded, modelled in assets/blender/launch/rockets.py.
// Origin = centre of the first stage's base, y up. Stages, engines and fairing halves are separate nodes, driven
// every frame through `drive` without re-rendering.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Euler, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Group, type IUniform, type Material, type Mesh, type Object3D } from 'three';
import { preloadMaterials } from '../look/materials';
import { gather, loadModel, nodes, useLoaded } from '../look/models';
import { dress } from './pad/outdoor';
import { PAD_TOP } from './pad/site';
import { OUT } from './pad/sky';
import { rocketSpec, type RocketDrive } from './rocket/spec';

export { ROCKETS, flameRadius, rocketSpec, stillRocket, type RocketDrive, type RocketSpec } from './rocket/spec';

const file = (id: string): string => `models/launch/rocket-${id === 'electron' ? 'light' : 'heavy'}.glb`;
const skinOf = (id: string): string => (id === 'electron' ? 'skin_light' : 'skin_heavy');
const at = new Vector3();
const swing = new Quaternion();
const lean = new Euler();
const one = new Vector3(1, 1, 1);
const m4 = new Matrix4();

/** Ice and nozzle heat, for the rocket at the pad and the one in space. The materials outlive the component, so these do too. */
const ICE: [IUniform<number>, IUniform<number>] = [{ value: 1 }, { value: 0.15 }];
const HEAT: [IUniform<number>, IUniform<number>] = [{ value: 0 }, { value: 0 }];
/** Closed in at the pad, from door to climb: the upper engine, the deck and what lines the fairing are not drawn there. */
const INSIDE = /^(vac|cargo|dispenser_door)__|^half_[lr]__(foam_quilt|alu_extrusion|steel_screw)/;

/** Candela of the engines on the pad, for the glow in the haze, on the sea and in the sky. */
const candela = (r: number): number => 9000 + 21000 * Math.min(1, r / 1.83);

/**
 * `first` and `second` are mounted at the engines of each stage: the launch scene hangs its plumes there.
 * A rocket that stands at the pad is lit by the dawn and the floodlights; anywhere else (`space`, or found out from
 * where it is mounted) by the scene's own Sun and sky.
 */
export function Rocket({ rocketId, drive, first: firstFlame, second: secondFlame, space }: { rocketId: string; drive?: React.RefObject<RocketDrive>; first?: React.ReactNode; second?: React.ReactNode; space?: boolean }): React.JSX.Element {
  const s = rocketSpec(rocketId);
  const home = useRef<Group>(null);
  const firstExit = useRef<Group>(null);
  const [away, setAway] = useState<boolean | null>(space ?? null);
  useLayoutEffect(() => {
    if (space !== undefined) { setAway(space); return; }
    home.current?.getWorldPosition(at);
    setAway(at.distanceTo(new Vector3(...PAD_TOP)) > 200);
  }, [space]);
  // never seen without her skin: the model waits for its picture
  const model = useLoaded(() => Promise.all([loadModel(file(rocketId)), preloadMaterials([skinOf(rocketId), 'engine_metal', 'engine_dark', 'niobium', 'hull_carbon']).catch(() => undefined)]).then(([m]) => m), file(rocketId));
  const frost = ICE[away ? 1 : 0], heat = HEAT[away ? 1 : 0];
  const made = useMemo(() => {
    if (!model || away === null) return null;
    const root = model.clone(true);
    dress(root, () => 'hull', { space: away, frost, heat });
    const by = nodes(root);
    const engine = by.get('engine')!;
    const moving = ['first', 'second', 'engine', 'dispenser_door', 'half_l', 'half_r'].map((n) => by.get(n)).filter((o): o is Object3D => Boolean(o));
    const extra: BufferGeometry[] = gather(root, (o) => moving.includes(o));
    // one engine is modelled; the cluster is drawn from it
    const parts: InstancedMesh[] = [];
    engine.updateMatrixWorld(true);
    const inv = engine.matrixWorld.clone().invert();
    engine.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      const geo = m.geometry.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld));
      extra.push(geo);
      const i = new InstancedMesh(geo, m.material as Material, s.nozzles.first.length);
      i.frustumCulled = false;
      i.name = `engines_${(m.material as Material).name}`;
      parts.push(i);
    });
    engine.removeFromParent();
    by.get('first')!.add(...parts);
    root.traverse((o) => { if ((o as Mesh).isMesh) { o.castShadow = away; o.receiveShadow = away; if (!away && INSIDE.test(o.name)) o.visible = false; } });
    return { root, extra, parts, first: by.get('first')!, left: by.get('half_l')!, right: by.get('half_r')!, swung: NaN };
  }, [model, away, frost, heat, s]);
  useEffect(() => () => { made?.extra.forEach((g) => g.dispose()); made?.parts.forEach((p) => p.dispose()); }, [made]);

  useFrame((_, dt) => {
    const d = drive?.current;
    const f = d?.fairing ?? 0;
    const stage = d?.stage ?? 0;
    frost.value = d?.frost ?? (away ? 0.15 : 1);
    // the long nozzle takes a few seconds to come up to a glow, and longer to lose it
    const hot = stage > 0.5 ? d?.burn ?? 0 : 0;
    heat.value += (hot - heat.value) * (1 - Math.exp(-Math.min(dt, 0.1) / (hot > heat.value ? 1.6 : 4)));
    if (firstExit.current) { firstExit.current.position.y = -stage; firstExit.current.rotation.x = Math.min(0.5, stage * 0.0016); firstExit.current.visible = stage < 900; }
    if (away === false) {
      // what the flame lights far away: haze, sea and sky
      const fire = OUT.uFire.value;
      home.current?.getWorldPosition(at);
      fire.set(at.x, at.y - s.r * 8, at.z, (d?.burn ?? 0) * candela(s.r));
    }
    if (!made) return;
    made.first.position.y = -stage;
    made.first.rotation.x = Math.min(0.5, stage * 0.0016);
    made.first.visible = stage < 900;
    for (const [g, k] of [[made.left, 1], [made.right, -1]] as const) {
      g.position.set(k * f * f * 26, s.fairing - f * f * 34, 0);
      g.rotation.z = -k * f * 1.5;
      g.visible = f < 1;
    }
    const turn = d?.gimbal ?? 0;
    if (turn === made.swung) return;
    made.swung = turn;
    s.nozzles.first.forEach(([x, z, r], i) => {
      // the bell turns about its throat, some three radii above the exit; the middle engine less
      const pivot = r * 3.2;
      lean.set(turn * 0.07, i * 0.9, turn * 0.05 * (i ? 1 : 0.5));
      swing.setFromEuler(lean);
      at.set(0, -pivot, 0).applyQuaternion(swing).add(new Vector3(x, s.exit.first + pivot, z));
      m4.compose(at, swing, one);
      for (const p of made.parts) p.setMatrixAt(i, m4);
    });
    for (const p of made.parts) p.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={home} name="rocket">
      {made && <primitive object={made.root} dispose={null} />}
      <group ref={firstExit}><group position={[0, s.exit.first, 0]}>{firstFlame}</group></group>
      <group position={[0, s.exit.second, 0]}>{secondFlame}</group>
    </group>
  );
}
