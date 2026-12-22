// The engine with its real data, for tests that need true numbers. Same loader as the other web tests.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';

export async function realEngine(): Promise<typeof import('../../src/engineAdapter')> {
  vi.stubGlobal('fetch', async (url: string) => {
    const buf = readFileSync(resolve(__dirname, '../../public/data', String(url).split('/').pop()!));
    return { ok: true, status: 200, json: async () => JSON.parse(buf.toString('utf8')), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
  });
  const a = await import('../../src/engineAdapter');
  await a.loadEngine();
  if (!a.isLive()) throw new Error('engine data did not load');
  return a;
}
