// Typed access to the Phase 2A assembly data (content/assembly/*.json). Presentation data only:
// never part of MissionDesign or the engine (brief §4.5, §6.3). No three.js imports: the main chunk
// (Launch gating, the accessible mirror) may read it.
import type { FormFactor, PartSlot } from '@stormproof/engine';
import partsVisual from '../../../../content/assembly/parts-visual.json';
import sockets from '../../../../content/assembly/sockets.json';

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];
export interface Box {
  min: number[];
  max: number[];
  size?: number[];
}

export interface Hinge {
  node: string;
  axis: number[];
  axisLocal: number[];
  deployRad: number;
  originM: number[];
}

export interface PartVisual {
  partId: string;
  slot: string;
  glb: string;
  node: string;
  nodes: string[];
  boundsM: { stowed: Box; deployed?: Box };
  pivot: { node: string; originM: number[]; kind: string; hinges: Hinge[] };
  defaultTransform: { position: number[]; quaternion: number[]; scale: number };
  sockets: string[];
  mount: 'one-socket' | 'each-socket' | string;
  orientationSteps: number[];
  flip: boolean;
  deployClip: string | null;
  deployDurationS: number | null;
  clearanceEnvelope: (Box & { kind: string }) | null;
  fallbackMeshId: string;
  triangles?: number;
}

export interface SocketSpec {
  id: string;
  slot: string;
  accepts: string[];
  face: string;
  transform: { position: number[]; quaternion: number[] };
}

export interface FrameSpec {
  glb: string;
  node: string;
  shellNode: string;
  envelopeM: number[];
  boundsM: Box;
  triangles: number;
  sockets: SocketSpec[];
}

export interface Catalog {
  parts: PartVisual[];
  frames: Record<FormFactor, FrameSpec>;
}

export const CATALOG: Catalog = {
  parts: partsVisual.parts as unknown as PartVisual[],
  frames: sockets.formFactors as unknown as Record<FormFactor, FrameSpec>,
};

/** Slot order used everywhere in the hangar (matches the engine's PART_SLOTS). */
export const SLOTS: readonly PartSlot[] = ['camera', 'panels', 'battery', 'radio', 'computer', 'pointing', 'fuel'];
export const FORM_FACTORS: readonly FormFactor[] = ['1U', '3U', '6U'];

export const partVisual = (id: string, cat: Catalog = CATALOG): PartVisual | undefined => cat.parts.find((p) => p.partId === id);

export const isPartId = (id: unknown, cat: Catalog = CATALOG): id is string => typeof id === 'string' && cat.parts.some((p) => p.partId === id);

/** Orientation steps in degrees; a part without steps has the single step 0. */
export const stepsOf = (v: PartVisual | undefined): number[] => (v && v.orientationSteps.length ? v.orientationSteps : [0]);

export const socketsFor = (ff: FormFactor, slot: string, cat: Catalog = CATALOG): SocketSpec[] => cat.frames[ff].sockets.filter((s) => s.slot === slot);

export const socketById = (ff: FormFactor, id: string, cat: Catalog = CATALOG): SocketSpec | undefined => cat.frames[ff].sockets.find((s) => s.id === id);

/** Internal bays sit inside the shell: the hangar hides the shell to show them. */
export const isInternalSlot = (slot: string, ff: FormFactor = '3U', cat: Catalog = CATALOG): boolean =>
  socketsFor(ff, slot, cat).every((s) => s.face === 'internal');
