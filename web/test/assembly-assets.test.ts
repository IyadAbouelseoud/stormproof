// The bench's data (content/assembly/) stays in step with the parts catalogue and out of the engine.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import catalogue from '../../content/parts.json';
import partsVisual from '../../content/assembly/parts-visual.json';
import sockets from '../../content/assembly/sockets.json';

const parts = partsVisual.parts;
const slots = [...new Set(catalogue.parts.map((p) => p.slot))];

describe('bench data', () => {
  it('maps each of the 21 catalogue ids to exactly one entry, and nothing else', () => {
    expect(parts.map((p) => p.partId).sort()).toEqual(catalogue.parts.map((p) => p.id).sort());
    expect(parts).toHaveLength(21);
    for (const p of parts) expect(p.slot, p.partId).toBe(catalogue.parts.find((c) => c.id === p.partId)!.slot);
  });

  it('every slot has at least one compatible socket on every frame', () => {
    expect(Object.keys(sockets.formFactors).sort()).toEqual(['1U', '3U', '6U']);
    for (const [ff, f] of Object.entries(sockets.formFactors)) {
      for (const slot of slots) expect(f.sockets.some((s) => s.accepts.includes(slot)), `${ff} has a ${slot} socket`).toBe(true);
    }
    for (const p of parts) for (const acc of p.sockets) expect(slots).toContain(acc);
  });

  it('holds no performance values and stays out of the engine', () => {
    const perf = /"(massKg|powerW|costUsd|units|capacityWh|downlinkMbps|storageMB|deltaVMs|effectiveAreaM2|gsdAt500M|swathAt500Km|dataMBPerDay|offNadirFactor)"/;
    expect(perf.test(JSON.stringify(partsVisual))).toBe(false);
    expect(perf.test(JSON.stringify(sockets))).toBe(false);
    const engineSrc = path.join(__dirname, '../../engine/src');
    for (const f of fs.readdirSync(engineSrc)) expect(fs.readFileSync(path.join(engineSrc, f), 'utf8'), f).not.toMatch(/parts-visual|sockets\.json|content\/assembly/);
  });
});

it('no model of the game asks for anything from the network', () => {
  const root = path.join(__dirname, '../public/models');
  for (const f of fs.readdirSync(root, { recursive: true }) as string[]) {
    if (/\.(glb|json)$/.test(f)) expect(/https?:\/\//i.test(fs.readFileSync(path.join(root, f)).toString('latin1')), f).toBe(false);
  }
});
