// Rebuild Phase 1: 3D foundation helpers, tested with plain three objects (no WebGL needed).
import { describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  DataTexture,
  Group,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  SphereGeometry,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import { disposeObject3D } from '../src/game/three/dispose';
import { detectWebGL2 } from '../src/game/three/webgl';
import { createSettingsStore, qualityProfile, suggestQuality, type DeviceHints } from '../src/game/state/settingsStore';

const watch = (x: BufferGeometry | Material | Texture): (() => number) => {
  let n = 0;
  x.addEventListener('dispose', () => (n += 1));
  return () => n;
};

describe('disposeObject3D', () => {
  it('disposes each geometry, material and texture exactly once, shared ones included', () => {
    const map = new DataTexture(new Uint8Array(4), 1, 1);
    const normal = new DataTexture(new Uint8Array(4), 1, 1);
    const shared = new MeshStandardMaterial({ map, normalMap: normal });
    const boxG = new BoxGeometry();
    const sphereG = new SphereGeometry();
    const uniTex = new DataTexture(new Uint8Array(4), 1, 1);
    const shader = new ShaderMaterial({ uniforms: { tex: { value: uniTex }, arr: { value: [map] } } });
    const root = new Group();
    const a = new Mesh(boxG, shared);
    const b = new Mesh(boxG, shared); // shares geometry and material with a
    const child = new Group();
    child.add(new Mesh(sphereG, [shared, shader]));
    root.add(a, b, child);

    const counts = [boxG, sphereG, shared, shader, map, normal, uniTex].map(watch);
    const result = disposeObject3D(root);

    expect(result).toEqual({ geometries: 2, materials: 2, textures: 3 });
    expect(counts.map((c) => c())).toEqual([1, 1, 1, 1, 1, 1, 1]);
    // the graph is left intact so callers can still detach it
    expect(root.children).toHaveLength(3);
  });

  it('is safe on objects without geometry or material', () => {
    expect(disposeObject3D(new Group())).toEqual({ geometries: 0, materials: 0, textures: 0 });
  });
});

describe('detectWebGL2', () => {
  it('is true when a webgl2 context is created, and releases the probe context', () => {
    let released = 0;
    const ok = detectWebGL2(() => ({
      getContext: (id: string) =>
        id === 'webgl2' ? { getExtension: () => ({ loseContext: () => (released += 1) }) } : null,
    }));
    expect(ok).toBe(true);
    expect(released).toBe(1);
  });
  it('is false when getContext returns null or throws', () => {
    expect(detectWebGL2(() => ({ getContext: () => null }))).toBe(false);
    expect(
      detectWebGL2(() => ({
        getContext: () => {
          throw new Error('blocked');
        },
      })),
    ).toBe(false);
  });
});

describe('settings store and quality profile', () => {
  const desktop: DeviceHints = { coarse: false, minSide: 900, dpr: 2 };
  const phone: DeviceHints = { coarse: true, minSide: 390, dpr: 3 };

  it('clamps DPR to 2 on desktop and 1.5 on coarse/small screens; low renders at 1', () => {
    expect(qualityProfile('high', desktop)).toEqual({ antialias: true, dpr: [1, 2] });
    expect(qualityProfile('high', phone)).toEqual({ antialias: true, dpr: [1, 1.5] });
    expect(qualityProfile('medium', desktop)).toEqual({ antialias: true, dpr: [1, 1.5] });
    expect(qualityProfile('low', phone)).toEqual({ antialias: false, dpr: [1, 1] });
    expect(qualityProfile('high', { ...desktop, dpr: 1 }).dpr).toEqual([1, 1]);
  });

  it('suggests medium on phones and high on desktop', () => {
    expect(suggestQuality(phone)).toBe('medium');
    expect(suggestQuality(desktop)).toBe('high');
  });

  it('survives blocked storage and keeps the choice in memory', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
    };
    const s = createSettingsStore(throwing, phone);
    expect(s.getState().quality).toBe('medium');
    s.getState().setQuality('low');
    expect(s.getState().quality).toBe('low');
  });

  it('reads and writes a saved quality, ignoring junk values', () => {
    const mem = new Map<string, string>();
    const fake = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    createSettingsStore(fake, desktop).getState().setQuality('low');
    expect(createSettingsStore(fake, desktop).getState().quality).toBe('low');
    mem.set('sp-quality', 'ultra');
    expect(createSettingsStore(fake, desktop).getState().quality).toBe('high');
  });
});
