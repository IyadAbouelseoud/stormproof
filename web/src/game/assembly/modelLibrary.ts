// GLB loading for the hangar (lazy 3D chunk). Each family GLB and frame GLB loads once (meshopt, with
// the decoder bundled by three: no CDN, A8). A file that fails is marked failed: its parts show the
// 2A stand-in meshes and the §12.10 error.model line. Never throws into React.
import { useEffect, useState } from 'react';
import type { AnimationClip, Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { FormFactor } from '@stormproof/engine';
import { CATALOG, FORM_FACTORS, partVisual } from './catalog';
import { createFallbackMesh } from '../three/fallbackMeshes';

export type LoadStatus = 'loading' | 'loaded' | 'failed';

const url = (rel: string) => `${import.meta.env.BASE_URL}${rel}`;
const cache = new Map<string, Promise<GLTF>>();
const done = new Map<string, GLTF | null>();

function load(rel: string): Promise<GLTF> {
  let p = cache.get(rel);
  if (!p) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    p = loader.loadAsync(url(rel));
    p.then(
      (g) => done.set(rel, g),
      () => done.set(rel, null),
    );
    cache.set(rel, p);
  }
  return p;
}

/** Every GLB the hangar needs: 3 frames + 7 part families (about 1.2 MB in all). */
export const HANGAR_GLBS: string[] = [...FORM_FACTORS.map((ff) => CATALOG.frames[ff].glb), ...new Set(CATALOG.parts.map((p) => p.glb))];

/** Load status per GLB, updating as files arrive. */
export function useHangarModels(): Record<string, LoadStatus> {
  const [status, setStatus] = useState<Record<string, LoadStatus>>(() =>
    Object.fromEntries(HANGAR_GLBS.map((g) => [g, done.has(g) ? (done.get(g) ? 'loaded' : 'failed') : 'loading'])),
  );
  useEffect(() => {
    let live = true;
    for (const g of HANGAR_GLBS) {
      load(g).then(
        () => live && setStatus((s) => (s[g] === 'loaded' ? s : { ...s, [g]: 'loaded' })),
        () => live && setStatus((s) => (s[g] === 'failed' ? s : { ...s, [g]: 'failed' })),
      );
    }
    return () => {
      live = false;
    };
  }, []);
  return status;
}

export interface PartInstance {
  object: Object3D;
  clips: AnimationClip[];
  /** Node name rendered (the part ID for a GLB variant, a fallback-* id for a stand-in). */
  rendered: string;
  fallback: boolean;
}

/** A fresh clone of a catalogue part (GLB variant, or its stand-in when the GLB failed). */
export function makePart(partId: string): PartInstance | null {
  const v = partVisual(partId);
  if (!v) return null;
  const g = done.get(v.glb);
  const src = g?.scene.getObjectByName(v.node);
  if (g && src) {
    const object = src.clone(true);
    object.position.set(0, 0, 0);
    object.quaternion.identity();
    return { object, clips: g.animations, rendered: v.node, fallback: false };
  }
  if (done.has(v.glb)) {
    const object = createFallbackMesh(v.fallbackMeshId, v.boundsM.stowed);
    return { object, clips: [], rendered: v.fallbackMeshId, fallback: true };
  }
  return null; // still loading
}

/** A clone of a frame GLB (null while loading or when failed: the caller draws a stand-in box). */
export function makeFrame(ff: FormFactor): PartInstance | null {
  const f = CATALOG.frames[ff];
  const g = done.get(f.glb);
  const src = g?.scene.getObjectByName(f.node) ?? g?.scene;
  if (!g || !src) return null;
  const object = src.clone(true);
  object.position.set(0, 0, 0);
  return { object, clips: [], rendered: f.node, fallback: false };
}

export const glbStatus = (rel: string): LoadStatus => (done.has(rel) ? (done.get(rel) ? 'loaded' : 'failed') : 'loading');
