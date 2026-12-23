// The wings stand at 90 and 180 degrees in orbit, however slow the machine. node qa/play/wings.mjs [port] [tries] (needs a serve.sh build)
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const [port = '3011', tries = '3'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0;
await Promise.all([1, 4, 8].map(async (slow) => {
  for (let i = 0; i < Number(tries); i++) {
    const p = await b.newPage({ viewport: { width: 900, height: 700 } });
    await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow });
    await p.goto(`http://localhost:${port}/#scene=orbit&quality=low`);
    await p.waitForFunction(() => { let n = 0; window.__stage?.get()?.scene.traverse((o) => { if (/^wing_[np]x_(inner|outer)$/.test(o.name)) n++; }); return n >= 12; }, null, { timeout: 90000, polling: 300 }); await p.waitForTimeout(2500);
    const turns = await p.evaluate(() => { const t = []; window.__stage.get().scene.traverse((o) => { if (/^wing_[np]x_(inner|outer)$/.test(o.name)) t.push(`${o.name.slice(8)} ${Math.round(2 * Math.acos(Math.min(1, Math.abs(o.quaternion.w))) * 57.2958)}`); }); return t; });
    const wrong = turns.filter((x) => x !== 'inner 90' && x !== 'outer 180'); if (wrong.length || !turns.length) bad++;
    console.log(`processor ${slow}x slower: ${turns.length} hinges, ${wrong.length} wrong${wrong.length ? `: ${[...new Set(wrong)].join(', ')}` : ''}`);
    await p.close();
  }
}));
await b.close(); process.exitCode = bad ? 1 : 0;
