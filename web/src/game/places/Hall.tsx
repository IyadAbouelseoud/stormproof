// The integration hall in SITE coordinates: four world-placed models with baked light (hall.json), assembled here.
// Until the files are in, or if they fail, a plain room of the same size stands in.
import React, { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { useFrame } from '@react-three/fiber';
import { MathUtils, Vector3, type Group, type Mesh, type Object3D } from 'three';
import { SITE } from '../core/contracts';
import { applySharedMaterials, captureRoom, loadLightMaps, look, sharedMaterial, type LightMaps } from '../look';
import { HallLife } from './hall/Life';
import { loadJson, loadModel, nodes, shadows, useLoaded } from '../look/models';

export interface HallProps {
  /** 0 closed, 1 rolled up. */
  door?: number;
}
interface Atlas { size: number; range: { night: number; lamp: number; work: number }; meshes: string[] }
interface HallManifest { files?: Record<string, unknown>; light?: Record<string, Atlas>; door?: { track: [number, number][] }; lights?: { lamp?: Light; panels?: (Omit<Light, 'candela'> & { size: [number, number]; radiance: number })[] } }
interface Light { candela: number; colorLinear: [number, number, number] }

const FILES = ['bench', 'room', 'door', 'props'] as const;
type FileId = (typeof FILES)[number];
/** The far end of the hall: fetched once the lamp is on over the bench, so the first picture comes sooner. */
const LATE: readonly FileId[] = ['props'];
const useLate = create<{ on: boolean }>(() => ({ on: false }));
export const fillHall = (): void => { if (!useLate.getState().on) useLate.setState({ on: true }); };
/** Its shadows are already in the room's own light, so its light may rise out of the dark, as an eye gets used to it. */
const RISE = 1.6;
const rise: { t: number; range: Vector3 | null; full: Vector3 } = { t: 0, range: null, full: new Vector3() };
/** Shared by the scenes that move things on the bench. */
export const hallNodes = new Map<string, Object3D>();
let arrived: (() => void)[] = [];
export const hallReady: { bench: boolean } = { bench: false };
/** Resolves when the bench is in the scene (or has failed and the stand-in is). */
export const whenBench = (): Promise<void> => (hallReady.bench ? Promise.resolve() : new Promise((r) => { arrived.push(r); }));

interface Built { root: Group; id: FileId }
async function buildFile(id: FileId, man: HallManifest): Promise<Built> {
  const root = await loadModel(`models/hall/${id}.glb`);
  // An atlas covers whole files: bench -> bench; room and door -> room; props -> props.
  const atlasId = id === 'door' ? 'room' : id;
  const a = man.light?.[atlasId];
  let light: LightMaps | undefined;
  if (a) light = await maps(atlasId, a).catch(() => undefined);
  if (light && LATE.includes(id) && !rise.range) {
    rise.range = light.range; // the materials hold this very vector
    rise.full.copy(light.range);
    if (hallReady.bench) { light.range.set(0, 0, 0); rise.t = RISE; } // the room is already on screen
  }
  applySharedMaterials(root, { light });
  // Only what stands near the bench is worth a live shadow; the bake has the rest.
  shadows(root, id === 'bench' ? (m: Mesh) => !/vinyl_clear|light_|glass|led_/.test(matName(m)) : false);
  root.traverse((o) => { if ((o as Mesh).isMesh && /vinyl_clear/.test(matName(o as Mesh))) o.renderOrder = 5; });
  return { root, id };
}
const matName = (m: Mesh): string => (Array.isArray(m.material) ? m.material[0]?.name : m.material.name) ?? '';
const mapCache = new Map<string, Promise<LightMaps>>();
function maps(id: string, a: Atlas): Promise<LightMaps> {
  let p = mapCache.get(id);
  if (!p) {
    p = loadLightMaps(id, (g) => `${import.meta.env?.BASE_URL ?? '/'}models/hall/light/${id}_${g}.webp`, a.range, id !== 'bench');
    mapCache.set(id, p);
    p.catch(() => mapCache.delete(id));
  }
  return p;
}
export const loadHall = (): Promise<HallManifest> => loadJson<HallManifest>('models/manifests/hall.json');
/** Everything the first frame can see, so nothing pops in. */
export const preloadHall = (): Promise<void> => loadHall().then((m) => Promise.all(FILES.filter((f) => useLate.getState().on || !LATE.includes(f)).map((f) => buildFile(f, m)))).then(() => undefined);

/** Point at arc length s along the door's track, with the tangent's angle from straight up. */
function onTrack(track: [number, number][], s: number): { x: number; y: number; a: number } {
  let left = Math.max(0, s);
  for (let i = 1; i < track.length; i++) {
    const [x0, y0] = track[i - 1]!;
    const [x1, y1] = track[i]!;
    const l = Math.hypot(x1 - x0, y1 - y0);
    if (left <= l || i === track.length - 1) return { x: x0 + ((x1 - x0) * left) / l, y: y0 + ((y1 - y0) * left) / l, a: Math.atan2(-(x1 - x0), y1 - y0) };
    left -= l;
  }
  return { x: SITE.door.x, y: 0, a: 0 };
}

export function Hall({ door = 0 }: HallProps): React.JSX.Element {
  const man = useLoaded(loadHall, 'hall');
  const late = useLate((s) => s.on);
  const one = (id: FileId): Built | null => {
    const go = Boolean(man) && (late || !LATE.includes(id));
    return useLoaded(() => (go ? buildFile(id, man!) : new Promise<Built>(() => undefined)), `${id}:${go ? 1 : 0}`);
  };
  const bench = one('bench');
  const room = one('room');
  const shut = one('door');
  const props = one('props');

  useEffect(() => {
    if (!bench) return undefined;
    bench.root.updateMatrixWorld(true);
    for (const [k, v] of nodes(bench.root)) hallNodes.set(k, v);
    const at = (n: string): [number, number, number] | null => {
      const o = hallNodes.get(n);
      if (!o) return null;
      const e = o.matrixWorld.elements;
      return [e[12]!, e[13]!, e[14]!];
    };
    look.bulb = at('lamp_bulb') ?? look.bulb;
    look.aim = at('lamp_aim') ?? look.aim;
    const a = at('panel_1');
    const b = at('panel_2');
    if (a && b) look.panels = [a, b];
    const li = man?.lights;
    if (li?.lamp) look.lampLight = { cd: li.lamp.candela, color: li.lamp.colorLinear };
    const pn = li?.panels?.[0];
    if (pn) look.panelLight = { cd: pn.radiance * pn.size[0] * pn.size[1], color: pn.colorLinear };
    hallReady.bench = true;
    for (const f of arrived) f();
    arrived = [];
    return () => { hallReady.bench = false; hallNodes.clear(); };
  }, [bench, man]);
  useFrame((_, dt) => {
    if (rise.t <= 0 || !props) return;
    rise.t = Math.max(0, rise.t - Math.min(dt, 0.05));
    rise.range?.copy(rise.full).multiplyScalar(MathUtils.smoothstep(RISE - rise.t, 0, RISE));
    if (rise.t === 0) captureRoom();
  });
  // Every arrival changes what the bench reflects.
  useEffect(() => { captureRoom(); }, [bench, room, shut, props]);

  const slats = useMemo(() => {
    if (!shut) return [];
    const n = nodes(shut.root);
    return Array.from({ length: 16 }, (_, i) => n.get(`door_slat_${String(i).padStart(2, '0')}`)).filter((o): o is Object3D => Boolean(o))
      .map((o) => ({ o, y: o.position.y, x: o.position.x }));
  }, [shut]);
  useEffect(() => {
    const track = man?.door?.track;
    for (const s of slats) {
      if (!track) { s.o.position.y = s.y + door * SITE.door.height; continue; }
      const p = onTrack(track, s.y - (track[0]?.[1] ?? 0) + MathUtils.clamp(door, 0, 1) * SITE.door.height);
      s.o.position.set(p.x, p.y, s.o.position.z);
      s.o.rotation.z = p.a;
    }
  }, [slats, door, man]);

  const [w, h, d] = SITE.hall.size;
  return (
    <group name="hall">
      {[bench, room, shut, props].map((b) => b && <primitive key={b.id} object={b.root} dispose={null} />)}
      {room && <HallLife />}
      {!room && (
        <>
          <mesh rotation-x={-Math.PI / 2} material={sharedMaterial('floor_epoxy')} receiveShadow><planeGeometry args={[w, d]} /></mesh>
          <mesh position={[0, h / 2, -d / 2]} material={sharedMaterial('wall_panel')}><planeGeometry args={[w, h]} /></mesh>
          <mesh position={[-w / 2, h / 2, 0]} rotation-y={Math.PI / 2} material={sharedMaterial('wall_panel')}><planeGeometry args={[d, h]} /></mesh>
        </>
      )}
      {!shut && <mesh position={[SITE.door.x, SITE.door.height * (0.5 + door), 0]} rotation-y={-Math.PI / 2} material={sharedMaterial('door_panel')}><planeGeometry args={[SITE.door.width, SITE.door.height]} /></mesh>}
      {!bench && <mesh position={[SITE.bench.center[0], SITE.bench.center[1] - SITE.bench.size[1] / 2, SITE.bench.center[2]]} material={sharedMaterial('bench_top')} castShadow receiveShadow><boxGeometry args={[...SITE.bench.size]} /></mesh>}
    </group>
  );
}
