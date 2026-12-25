// Outside: the pad for the rocket being flown, the land, the plants, the sea and the dawn; and the hall as seen from
// the pad. Models from assets/blender/launch/, lit by places/pad/outdoor.ts. The rocket is placed by the scene
// (scenes/launch), at PAD_TOP. What a scene may move is in `usePad`.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { LinearMipmapLinearFilter, MathUtils, NoColorSpace, RepeatWrapping, TextureLoader, type Object3D } from 'three';
import { useMission } from '../../store';
import { camera, damp } from '../core/camera';
import { director } from '../core/director';
import { useQualitySettings } from '../core/settings';
import { preloadMaterials } from '../look';
import { gather, loadModel, nodes, useLoaded } from '../look/models';
import { Dawn, useDawn } from '../sky/Dawn';
import { Flora, loadPlants } from './pad/Flora';
import { Glare, Wires, aimOf, floodsOf, type Lamp } from './pad/Lamps';
import { Sea } from './pad/Sea';
import built from './pad/built.json';
import hall from './pad/hall.json';
import roadside from './pad/roadside.json';
import { dress, setSky } from './pad/outdoor';
import { usePad } from './pad/site';
import { CloudBake } from './pad/clouds';
import { DawnProbe, FLOOD_GAIN, OUT } from './pad/sky';

export { DELUGE, PAD_TOP, TRENCH, usePad, type PadPoint } from './pad/site';

type PadKind = 'light' | 'heavy';
/** A small pad for the small rocket: tower, masts and lamps in its own size. */
export const padFor = (rocketId: string): PadKind => (rocketId === 'electron' ? 'light' : 'heavy');
const BASE = import.meta.env?.BASE_URL ?? '/';
const MATERIALS = ['land', 'asphalt', 'pad_apron', 'pad_concrete', 'pad_steel', 'pad_navy', 'pad_galv', 'pad_white', 'pad_yellow', 'pad_pipe', 'deck_grate', 'steel_dark', 'steel_paint_grey', 'mli_silver', 'hull_white', 'hull_carbon', 'engine_metal'];

function masks(): void {
  if (OUT.uBreak.value || typeof document === 'undefined') return;
  const t = new TextureLoader().load(`${BASE}textures/breakup/color.webp`);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = NoColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  OUT.uBreak.value = t;
}
/** Everything the first picture of the pad needs. Safe to call early and often. */
export function preloadPad(rocketId: string): Promise<unknown> {
  masks();
  return Promise.all([preloadMaterials(MATERIALS), loadPlants(), ...[`pad-${padFor(rocketId)}`, 'flora', 'hall-outside', 'roadside', `rocket-${padFor(rocketId)}`].map((f) => loadModel(`models/launch/${f}.glb`))]);
}
if (typeof window !== 'undefined') void preloadPad(useMission.getState().design.rocketId).catch(() => undefined);

const outdoors = (root: Object3D, fine: boolean, yard: boolean): void => dress(root, (m) => (m === 'pad_apron' ? 'apron' : 'still'), { fine, yard });

function Pad({ kind, fine }: { kind: PadKind; fine: boolean }): React.JSX.Element | null {
  const file = useLoaded(() => loadModel(`models/launch/pad-${kind}.glb`), kind);
  const made = useMemo(() => {
    if (!file) return null;
    const root = file.clone(true);
    outdoors(root, fine, false);
    const by = nodes(root);
    const back = by.get('strongback');
    const arms = [...by.values()].filter((o) => /^arm_\d$/.test(o.name));
    const extra = gather(root, (o) => o === back || arms.includes(o));
    return { root, back, arms: arms.map((o) => ({ o, y: o.rotation.y })), extra };
  }, [file, fine]);
  useEffect(() => () => made?.extra.forEach((g) => g.dispose()), [made]);
  const now = useRef({ arms: usePad.getState().arms, back: usePad.getState().strongback });
  useFrame((_, raw) => {
    if (!made) return;
    const dt = Math.min(raw, 0.1);
    const goal = usePad.getState();
    const n = now.current;
    n.arms = damp(n.arms, goal.arms, 1.6, dt);
    n.back = damp(n.back, goal.strongback, 2.2, dt);
    made.arms.forEach(({ o, y }) => { o.rotation.y = y - n.arms * 1.5; });
    if (made.back) made.back.rotation.z = -n.back * 0.14;
  });
  return made ? <primitive object={made.root} dispose={null} /> : null;
}

function Ground({ low }: { low: boolean }): React.JSX.Element | null {
  const file = useLoaded(() => loadModel(`models/launch/${low ? 'land-low' : 'land'}.glb`), low ? 'low' : 'full');
  const root = useMemo(() => { if (!file) return null; const r = file.clone(true); dress(r, () => 'land'); return r; }, [file]);
  return root ? <primitive object={root} dispose={null} /> : null;
}
/** The hall from outside, and what stands along the road. */
function Still({ name, fine }: { name: 'hall-outside' | 'roadside'; fine: boolean }): React.JSX.Element | null {
  const file = useLoaded(() => loadModel(`models/launch/${name}.glb`), name);
  const root = useMemo(() => { if (!file) return null; const r = file.clone(true); outdoors(r, fine, true); return r; }, [file, fine]);
  return root ? <primitive object={root} dispose={null} /> : null;
}

/** 0 in mid-winter, 1 in mid-summer, from a time of year 0..1. */
export const greenOf = (season: number): number => 0.5 - 0.5 * Math.cos((season - 0.06) * Math.PI * 2);
const monthOf = (date: string): number => (Number(date.slice(5, 7)) - 1 + Number(date.slice(8, 10)) / 31) / 12;

/** Air, season, lamps and reflections: the numbers every outdoor shader reads. */
function Weather({ lamps }: { lamps: readonly Lamp[] }): null {
  const gl = useThree((s) => s.gl);
  const probe = useRef<DawnProbe | null>(null);
  const clouds = useRef<CloudBake | null>(null);
  const quality = useQualitySettings((s) => s.quality);
  useEffect(() => { const c = new CloudBake(quality); clouds.current = c; return () => { clouds.current = null; c.dispose(); }; }, [gl, quality]);
  // For looking and measuring (qa/play/pad.mjs), never in the shipped game.
  useEffect(() => { if (import.meta.env.DEV || import.meta.env.VITE_QA) Object.assign(window, { __pad: { camera, director, usePad, useDawn, gl, OUT } }); }, [gl]);
  const planned = useMission((s) => s.design.launchDate);
  const first = useRef(true);
  useEffect(() => {
    const f = floodsOf(lamps);
    OUT.uFl.value.forEach((v, i) => { const l = f[i]; if (l) { v.set(...l.at, l.cd * FLOOD_GAIN); const d = aimOf(l); OUT.uFd.value[i]!.set(d.x, d.y, d.z, Math.cos((l.cone * Math.PI) / 180)); } else v.set(0, -1e4, 0, 0); });
  }, [lamps]);
  useEffect(() => () => { setSky(null); probe.current?.dispose(); probe.current = null; first.current = true; }, [gl]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1);
    clouds.current?.step(gl, dt);
    probe.current ??= new DawnProbe(gl);
    if (probe.current.update()) setSky(probe.current.texture);
    const p = usePad.getState();
    const green = greenOf(p.season ?? monthOf(planned));
    const a = OUT.uAir.value;
    const to = (from: number, goal: number, s: number): number => (first.current ? goal : damp(from, goal, s, dt));
    a.z = to(a.z, green, 0.7);
    // summer air is thick, winter air is clear with mist in the hollows
    a.x = to(a.x, MathUtils.lerp(1 / 7600, 1 / 3800, green), 0.9);
    a.y = to(a.y, MathUtils.lerp(0.0024, 0.0014, green), 0.9);
    a.w = to(a.w, p.floods, 0.25);
    first.current = false;
  });
  return null;
}

export function PadExterior(): React.JSX.Element {
  const kind = padFor(useMission((s) => s.design.rocketId));
  const quality = useQualitySettings((s) => s.quality);
  const fine = quality === 'high';
  masks();
  const lamps = useMemo(() => [...(built[kind].lamps as unknown as Lamp[]), ...(hall.lamps as unknown as Lamp[]), ...(roadside.lamps as unknown as Lamp[])], [kind]);
  return (
    <group name="pad_exterior">
      <Weather lamps={lamps} />
      <Dawn />
      <Sea />
      <Ground low={!fine} />
      <Flora quality={quality} />
      <Pad key={kind} kind={kind} fine={fine} />
      <Still name="hall-outside" fine={fine} />
      <Still name="roadside" fine={fine} />
      <Wires paths={built[kind].wires} />
      <Wires paths={roadside.wires} strength={0.3} />
      <Glare lamps={lamps} />
    </group>
  );
}
