// Every way through the bench: keyboard, tap and tap, a drop in the open, undo to the tray, crew, reduced motion,
// a lost graphics context. Prints ok or what went wrong. node qa/play/corner-ways.mjs [name,...]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const pick = process.argv[2]?.split(',');
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const faults = [];
async function open(link, opts = {}) {
  const c = await b.newContext({ viewport: { width: 900, height: 620 }, ...opts });
  const p = await c.newPage();
  p.on('pageerror', (e) => faults.push(String(e.stack).slice(0, 900)));
  await p.goto(`http://localhost:3000/#scene=hangar&quality=low&${link}`);
  p.s = () => p.evaluate(async () => (await import('/src/game/scenes/hangar/store.ts')).useCorner.getState().s);
  p.till = async (what, f, ms = 25000) => { const t = Date.now(); let s; while (Date.now() - t < ms) { s = await p.s().catch(() => null); if (s && f(s)) return s; await p.waitForTimeout(40); } throw new Error(`${what}: ${JSON.stringify(s)}`); };
  p.at = (k) => p.evaluate(async (kk) => {
    const { hallNodes } = await import('/src/game/places/Hall.tsx'); const { camera, size } = window.__three.get(); const v = camera.position.clone();
    if (kk === 'tray') hallNodes.get('tray_camera').getWorldPosition(v); else v.set(-2, 1.41, 0);
    v.project(camera); return [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height];
  }, k);
  await p.getByTestId('bench-panel').waitFor({ timeout: 40000 });
  await p.waitForFunction(() => window.__three);
  await p.waitForTimeout(2500);
  return p;
}
const power = async (p) => { await p.till('latched', (s) => s.fitted.includes('camera')); await p.getByTestId('power-on').click(); await p.till('on', (s) => s.power === 'on'); await p.getByTestId('build-done').waitFor(); };
const ways = {
  keyboard: async () => {
    const p = await open('');
    await p.getByTestId('pick-camera').focus(); await p.keyboard.press('Enter');
    await p.till('lifted', (s) => s.hand); await p.waitForTimeout(600);
    const f1 = await p.evaluate(() => document.activeElement?.dataset.testid);
    await p.keyboard.press('Enter'); await p.till('fitted', (s) => s.fitted.includes('camera'));
    // Screws still going in: Enter must do nothing yet, and the keyboard must land on the button once they are home.
    await p.keyboard.press('Enter'); if ((await p.s()).power !== 'off') throw new Error('power came on before the screws were home');
    await p.till('home', (s) => !s.securing); await p.waitForTimeout(300);
    const f2 = await p.evaluate(() => document.activeElement?.dataset.testid);
    const a0 = await p.evaluate(async () => (await import('/src/game/scenes/hangar/Bench.tsx')).table.angle);
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700);
    const a1 = await p.evaluate(async () => (await import('/src/game/scenes/hangar/Bench.tsx')).table.angle);
    await p.keyboard.press('Enter'); await p.till('on', (s) => s.power === 'on'); await p.waitForTimeout(400);
    const f3 = await p.evaluate(() => document.activeElement?.dataset.testid);
    if (`${f1} ${f2} ${f3}` !== 'place-camera power-on build-done') throw new Error(`focus went ${f1} ${f2} ${f3}`);
    if (Math.abs(a1 - a0) < 0.05) throw new Error(`arrow did not turn the table ${a0} ${a1}`);
    return `table turned ${(a1 - a0).toFixed(2)}`;
  },
  tap: async () => {
    const p = await open(''); await p.mouse.click(...(await p.at('tray'))); await p.till('lifted', (s) => s.hand); await p.waitForTimeout(500);
    const [x, y] = await p.at('mount'); await p.mouse.move(x, y, { steps: 6 }); await p.waitForTimeout(400); await p.mouse.click(x, y); await power(p);
  },
  touch: async () => {
    const p = await open('', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await p.touchscreen.tap(...(await p.at('tray'))); await p.till('lifted', (s) => s.hand); await p.waitForTimeout(600);
    await p.touchscreen.tap(...(await p.at('mount'))); await power(p);
  },
  drop: async () => {
    const p = await open(''); const [x, y] = await p.at('tray'); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 40, y - 60, { steps: 8 }); await p.waitForTimeout(500);
    await p.till('lifted', (s) => s.hand); await p.mouse.up(); await p.till('returned', (s) => !s.hand && s.tray.includes('camera') && s.note.kind === 'returned');
  },
  undo: async () => {
    const p = await open(''); await p.getByTestId('pick-camera').click(); await p.getByTestId('place-camera').click(); await power(p);
    await p.getByTestId('bench-undo').click(); await p.till('off', (s) => s.power === 'off'); await p.waitForTimeout(300);
    await p.getByTestId('bench-undo').click(); await p.till('tray', (s) => s.tray.includes('camera')); await p.waitForTimeout(1500); await p.getByTestId('pick-camera').click(); await p.till('again', (s) => s.hand);
    if (await p.getByTestId('bench-undo').textContent() === '') throw new Error('no undo');
  },
  crew: async () => {
    const p = await open('crew=1'); await p.getByTestId('pick-camera').click(); await p.waitForTimeout(700);
    if ((await p.s()).hand) throw new Error('the wrong station picked the camera up');
    const t = await p.evaluate(() => document.body.innerText.slice(0, 700)); return t.replace(/\s+/g, ' ').slice(0, 260);
  },
  calm: async () => {
    const p = await open('motion=reduced'); const t = Date.now(); await p.getByTestId('pick-camera').click(); await p.getByTestId('place-camera').click(); await power(p); return `${Date.now() - t} ms start to end`;
  },
  lost: async () => {
    const p = await open(''); await p.evaluate(() => { const g = window.__three.gl.getContext(); window.__x = g.getExtension('WEBGL_lose_context'); window.__x.loseContext(); });
    await p.waitForTimeout(800); await p.evaluate(() => window.__x.restoreContext()); await p.waitForTimeout(6000);
    await p.screenshot({ path: 'qa/play/shots/corner/after-loss.jpg', type: 'jpeg', timeout: 60000 });
    await p.getByTestId('pick-camera').click({ timeout: 5000 }).catch(() => undefined); await p.till('after loss', (s) => s.hand, 6000);
    await p.screenshot({ path: 'qa/play/shots/corner/after-loss.jpg', type: 'jpeg', timeout: 60000 });
  },
  jeddah: async () => { const p = await open('mission=jeddah-flood&lang=ar&mode=engineer'); await p.getByTestId('pick-camera').click(); await p.getByTestId('place-camera').click(); await power(p); },
};
for (const [n, f] of Object.entries(ways)) {
  if (pick && !pick.includes(n)) continue;
  try { console.log('ok  ', n, (await f()) ?? ''); } catch (e) { console.log('FAIL', n, String(e).slice(0, 400)); }
  for (const c of b.contexts()) await c.close();
}
console.log('page faults:', faults.length ? [...new Set(faults)] : 'none');
await b.close();
