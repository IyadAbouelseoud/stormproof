// The light copies of models and pictures (assets/blender/lite.mjs, assets/textures/half.py) are made by hand-run scripts: a
// model that was built again without them would leave phones with yesterday's shape, or with nothing.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const PUBLIC = join(__dirname, '..', 'public');
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
interface Glb { asset: { extras?: { from?: string } }; nodes: { name?: string }[] }
const head = (path: string): Glb => { const b = readFileSync(path); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as Glb; };

describe('light copies', () => {
  const models = files(join(PUBLIC, 'models')).filter((f) => f.endsWith('.glb') && !relative(PUBLIC, f).includes('lite') && !f.endsWith('land.glb'));
  it('there is one of every model, made from the model as it is now, with the same named nodes', () => {
    expect(models.length).toBeGreaterThan(30);
    for (const f of models) {
      const light = join(PUBLIC, 'models', 'lite', relative(join(PUBLIC, 'models'), f));
      expect(existsSync(light), light).toBe(true);
      const l = head(light);
      expect(l.asset.extras?.from, `${light}: run node assets/blender/lite.mjs`).toBe(createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 16));
      expect(new Set(l.nodes.map((n) => n.name)), light).toEqual(new Set(head(f).nodes.map((n) => n.name)));
    }
  });
  it('there is a half-size copy of every surface picture', () => {
    const pictures = ['textures', 'models'].flatMap((d) => files(join(PUBLIC, d))).filter((f) => f.endsWith('.webp') && !f.endsWith('.half.webp'));
    expect(pictures.length).toBeGreaterThan(80);
    for (const f of pictures) expect(existsSync(f.replace(/\.webp$/, '.half.webp')), f).toBe(true);
  });
});
