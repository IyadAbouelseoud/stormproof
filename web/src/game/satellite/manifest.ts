// Facts about the satellite's models, from public/models/manifests/sat.json (written by assets/blender/satellite; metres).
//
// FRAME  frames[ff].mounts: one entry per mount. `position`/`quaternion` place a part's root; the part's own +y points out of the
//        mount and its origin is its mounting face. `insert` = the side it comes in from: start at mount + insert * parts[id].travelM.
//        `covers` = frame nodes that must be off first (cover_z, on the 6U also cover_battery); none = open to the outside.
//        `padM` = what a glow should outline, x and z of the mount. `bayM` = the room for a part, in the body frame.
// PART   parts[id]: file (files['1U'] = panels cut for the 1U), travelM, rackM (w, d, below, above: footprint lying as on its mount),
//        screws (nodes at their seats, local +y along the screw, drive clockwise about +y), hinges, hides (frame nodes whose place it takes),
//        why (the engineer's reason for this tier).
// NODES  socket_<slot>_n mounts, shown_<slot> a fitted part, cover_*, screw_1..4 of a camera, <slot>_screw_1..4 of the others,
//        wing_px|nx[_inner|_outer], antenna_1..4[_tip], radar_nz|pz_inner|outer, holddown_*, wheel_x|y|z|s, led_power, led_radio.
import type { FormFactor, PartSlot, SatelliteProps } from '../core/contracts';
import { loadJson } from '../look/models';

type V3 = [number, number, number];
export interface Mount { id: string; slot: PartSlot; face: string; position: V3; quaternion: [number, number, number, number]; insert: V3; covers: string[]; padM: V3 | number[]; bayM?: { min: V3; max: V3 } }
export interface Hinge { node: string; axis: V3; stowed: number; deployed: number; from: number; to: number }
export interface PartFacts {
  file: string; files: Record<string, string>; slot: PartSlot; about: string; why: string; triangles: number; drawCalls: number;
  bounds: { min: V3; max: V3 }; travelM: number; rackM: { w: number; d: number; below: number; above: number }; screws: string[]; hides: string[]; hinges: string[]; nodes: string[];
  /** Where a lead plugs in, in the part's own axes. The first one is the one to use; panels have none. */
  connectors?: { at: V3; out: V3; kind: 'plug' | 'coax' }[];
}
export interface SatManifest {
  frames: Record<FormFactor, { file: string; bodyM: V3; triangles: number; mounts: Mount[]; covers: string[] }>;
  parts: Record<string, PartFacts>;
  hinges: Hinge[];
  wheels: { nodes: string[] };
  far: { file: string; triangles: number; nodes: string[] };
}
export const loadSatManifest = (): Promise<SatManifest> => loadJson<SatManifest>('models/manifests/sat.json');
export const mountOf = (m: SatManifest, ff: FormFactor, slot: PartSlot, n = 1): Mount => m.frames[ff].mounts.find((q) => q.id === `socket_${slot}_${n}`)!;
export const fileOf = (m: SatManifest, id: string, ff: FormFactor): string | null => { const p = m.parts[id]; return p ? p.files[ff] ?? p.file : null; };

/** The finished 3U of the title: always the same, whatever is on the player's bench. */
export const FINISHED_PARTS: SatelliteProps['parts'] = {
  camera: 'camera-standard', panels: 'panels-medium', battery: 'battery-medium', radio: 'radio-standard', computer: 'computer-standard', pointing: 'pointing-standard', fuel: 'fuel-small',
};
/** What nobody can see while the covers are on and the wings are folded. */
export const INSIDE: ReadonlySet<PartSlot> = new Set<PartSlot>(['battery', 'computer', 'fuel']);

/**
 * How far a part stands out of its mount because the body is too small for it. Only happens in designs that the engine's
 * volume check refuses, and then the picture says so too: nothing is squeezed to fit.
 */
export function proud(m: SatManifest, ff: FormFactor, id: string): number {
  const p = m.parts[id];
  const q = p && mountOf(m, ff, p.slot);
  if (!p || !q?.bayM || q.face === 'internal') return 0;
  const a = 'xyz'.indexOf(q.face[1]!);
  const deep = q.face[0] === '+' ? q.position[a]! - q.bayM.min[a]! : q.bayM.max[a]! - q.position[a]!;
  return Math.max(0, -p.bounds.min[1] - deep);
}
/** Metres by which a part leaves its bay in the worst direction; 0 or less = it fits. */
export function overflow(m: SatManifest, ff: FormFactor, id: string): number {
  const p = m.parts[id]!;
  const q = mountOf(m, ff, p.slot);
  if (!q.bayM) return 0;
  const [x, y, z, w] = q.quaternion;
  let worst = -Infinity;
  for (let c = 0; c < 8; c++) {
    const v = [c & 1 ? p.bounds.max[0] : p.bounds.min[0], c & 2 ? p.bounds.max[1] : p.bounds.min[1], c & 4 ? p.bounds.max[2] : p.bounds.min[2]] as V3;
    const t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])] as V3;
    const r = [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]];
    for (let i = 0; i < 3; i++) { const u = r[i]! + q.position[i]!; worst = Math.max(worst, q.bayM.min[i]! - u, u - q.bayM.max[i]!); }
  }
  return worst;
}
