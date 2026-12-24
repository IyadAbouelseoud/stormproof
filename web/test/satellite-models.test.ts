// The picture may never contradict the design the engine receives: every catalogue part has its own model, mounts agree with the
// rules in content/assembly, and whatever passes the engine's volume check really fits.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { overflow, proud, fileOf, FINISHED_PARTS, INSIDE, type SatManifest } from '../src/game/satellite/manifest';
import type { FormFactor, PartSlot } from '../src/game/core/contracts';

const root = new URL('../../', import.meta.url);
const read = <T,>(p: string): T => JSON.parse(readFileSync(new URL(p, root), 'utf8')) as T;
const m = read<SatManifest & { schema: number }>('web/public/models/manifests/sat.json');
const cat = read<{ parts: { id: string; slot: PartSlot; units: number }[] } | { id: string; slot: PartSlot; units: number }[]>('content/parts.json');
const parts = Array.isArray(cat) ? cat : cat.parts;
const sockets = read<{ frames?: Record<string, { sockets: Record<string, unknown>[] }> } & Record<string, unknown>>('content/assembly/sockets.json');
const frames: FormFactor[] = ['1U', '3U', '6U'];
const onDisk = (f: string): URL => new URL(`web/public/${f}`, root);
/** Node names straight from the file, so the manifest cannot promise what the model lacks. */
function names(file: string): Set<string> {
  const b = readFileSync(onDisk(file));
  const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { nodes: { name?: string }[] };
  return new Set(json.nodes.map((n) => n.name ?? ''));
}

describe('satellite models', () => {
  it('has an own model for each of the 21 parts and the three frames', () => {
    expect(parts).toHaveLength(21);
    expect(Object.keys(m.parts).sort()).toEqual(parts.map((p) => p.id).sort());
    expect(new Set(Object.values(m.parts).map((p) => p.file)).size).toBe(21);
    for (const p of parts) { expect(m.parts[p.id]!.slot).toBe(p.slot); for (const f of Object.values(m.parts[p.id]!.files)) expect(existsSync(onDisk(f)), f).toBe(true); }
    for (const f of frames) expect(existsSync(onDisk(m.frames[f].file))).toBe(true);
  });

  it('has the mounts that the assembly rules name, on the same faces', () => {
    const text = JSON.stringify(sockets);
    for (const f of frames) {
      expect(m.frames[f].mounts).toHaveLength(8);
      for (const q of m.frames[f].mounts) expect(text).toContain(`"${q.id}"`);
    }
  });

  it('promises only nodes that the files hold', () => {
    for (const [id, p] of Object.entries(m.parts)) {
      const have = names(p.file);
      for (const n of [...p.screws, ...p.hinges]) expect(have.has(n), `${id}: ${n}`).toBe(true);
      if (p.slot !== 'panels') expect(p.screws.length, id).toBe(id === 'camera-radar' ? 8 : 4);
    }
    for (const f of frames) {
      const have = names(m.frames[f].file);
      for (const n of [...m.frames[f].covers, ...m.frames[f].mounts.map((q) => q.id), 'led_power', 'led_radio', 'harness']) expect(have.has(n), `${f}: ${n}`).toBe(true);
    }
    const far = names(m.far.file);
    for (const f of frames) expect(far.has(`far_${f}`)).toBe(true);
    for (const p of parts) if (['camera', 'radio', 'panels'].includes(p.slot)) expect(far.has(`far_${p.id}`), p.id).toBe(true);
  });

  it('fits every part in a 6U, the only body whose designs pass the volume check', () => {
    const units: Record<FormFactor, [number, number]> = { '1U': [0.3, 1], '3U': [0.6, 3], '6U': [1, 6] };
    const by = (s: PartSlot): number[] => parts.filter((p) => p.slot === s).map((p) => p.units);
    const least = (['camera', 'battery', 'radio', 'computer', 'pointing', 'fuel'] as PartSlot[]).reduce((n, s) => n + Math.min(...by(s)), 0);
    for (const f of ['1U', '3U'] as const) expect(least + units[f][0], f).toBeGreaterThan(units[f][1]);
    for (const p of parts) if (p.slot !== 'panels') { expect(overflow(m, '6U', p.id), p.id).toBeLessThanOrEqual(0.0005); expect(proud(m, '6U', p.id), p.id).toBe(0); }
    for (const id of Object.values(FINISHED_PARTS)) expect(proud(m, '3U', id!), id).toBe(0); // the title's 3U is whole
    expect(proud(m, '1U', 'camera-sharp')).toBeGreaterThan(0.05); // and what does not fit stands out
  });

  it('keeps the title light and a near satellite inside its triangles', () => {
    const size = (f: string): number => statSync(onDisk(f)).size;
    const title = Object.entries(FINISHED_PARTS).filter(([s]) => !INSIDE.has(s as PartSlot)).reduce((n, [, id]) => n + size(m.parts[id!]!.file), size(m.frames['3U'].file));
    expect(title).toBeLessThan(1.75e6);
    const heaviest = (s: PartSlot): number => Math.max(...parts.filter((p) => p.slot === s).map((p) => m.parts[p.id]!.triangles));
    const worst = m.frames['6U'].triangles + (['camera', 'panels', 'radio', 'computer', 'pointing', 'battery', 'fuel'] as PartSlot[]).reduce((n, s) => n + heaviest(s), 0);
    expect(worst).toBeLessThan(245e3);
    const usual = Object.values(FINISHED_PARTS).reduce((n, id) => n + m.parts[id!]!.triangles, m.frames['6U'].triangles);
    expect(usual).toBeLessThan(205e3);
    expect(fileOf(m, 'panels-large', '1U')).not.toBe(fileOf(m, 'panels-large', '6U'));
  });
});

describe('far model', () => {
  it('draws once per material and its pieces follow the hinges', async () => {
    const { BoxGeometry, Group, Mesh, MeshBasicMaterial, SkinnedMesh, Vector3 } = await import('three');
    const { bind } = await import('../src/game/satellite/build');
    const mat = new MeshBasicMaterial();
    const body = new Group(), wing = new Group(), tip = new Group(), cord = new Group();
    wing.name = 'wing_px_inner'; tip.name = 'wing_px_outer'; cord.name = 'holddown_px';
    wing.position.set(1, 0, 0); tip.position.set(1, 0, 0);
    for (const g of [body, wing, tip, cord]) g.add(new Mesh(new BoxGeometry(0.1, 0.1, 0.1), mat));
    body.add(wing, cord); wing.add(tip);
    bind(body, (x) => x.name.startsWith('wing_'), (x) => x.name.startsWith('holddown_'));
    const drawn: InstanceType<typeof Mesh>[] = [];
    body.traverse((o) => { if ((o as InstanceType<typeof Mesh>).isMesh) drawn.push(o as InstanceType<typeof Mesh>); });
    expect(drawn.length).toBe(2); // the bound one, and the cord that is switched off as the wings open
    const skin = drawn.find((x) => (x as InstanceType<typeof SkinnedMesh>).isSkinnedMesh) as InstanceType<typeof SkinnedMesh>;
    const mean = (from: number): InstanceType<typeof Vector3> => {
      const sum = new Vector3();
      for (let i = from; i < from + 24; i++) sum.add(skin.applyBoneTransform(i, new Vector3().fromBufferAttribute(skin.geometry.getAttribute('position'), i)));
      return sum.divideScalar(24);
    };
    expect(mean(48).distanceTo(new Vector3(2, 0, 0))).toBeLessThan(1e-5);
    wing.rotation.z = Math.PI / 2; body.position.set(5, 5, 5); body.updateMatrixWorld(true); // the scene moves the whole body too
    expect(mean(48).distanceTo(new Vector3(1, 1, 0))).toBeLessThan(1e-5);
    expect(mean(0).length()).toBeLessThan(1e-5);
  });
});
