// Pictures and numbers of the satellite in the real game. node qa/play/sat.mjs [port] [sets] [--size=WxH] [--q=high] [--tag=x]
// sets (comma): title, parts, six, missing, open, wings, close, radar, small, frames, far. Needs a serve.sh build (lane sat, port 3025).
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const [port = '3025', sets = 'six'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const o = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const [w, h] = (o.size ?? '1440x900').split('x').map(Number);
const dir = new URL(`./shots/sat/`, import.meta.url); mkdirSync(dir, { recursive: true });
const want = new Set(sets.split(','));
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: w < 700 });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 300)); });
p.on('pageerror', (e) => console.log('pageerror', String(e.stack).slice(0, 500)));
const bare = '*{visibility:hidden!important}canvas{visibility:visible!important}';
const shot = async (n) => { if (!n.startsWith('title')) await p.addStyleTag({ content: bare }); await p.screenshot({ path: new URL(`${o.tag ? `${o.tag}-` : ''}${n}.jpg`, dir).pathname.slice(1), quality: 90, type: 'jpeg' }); };
const P6 = { camera: 'camera-standard', panels: 'panels-medium', battery: 'battery-medium', radio: 'radio-standard', computer: 'computer-standard', pointing: 'pointing-standard', fuel: 'fuel-small' };
const base = { formFactor: '6U', parts: P6, deploy: 0, power: 'on', lift: [0, -0.12, 0] };
const go = async (scene) => {
  await p.goto('about:blank'); await p.goto(`http://localhost:${port}/#scene=${scene}&quality=${o.q ?? 'high'}`);
  await p.waitForFunction(() => { let n = 0; window.__stage?.get()?.scene.traverse((x) => { if (x.name === 'satellite_body' || x.name === 'satellite_far') n++; }); return n > 0; }, null, { timeout: 90000, polling: 300 });
  await p.waitForTimeout(3500);
};
const set = async (q, ms = 900) => { await p.evaluate((x) => window.__sat(x), q); await p.waitForTimeout(ms); };
/** The satellite on screen: the one with a full model, else a light one. Orbit has a second, the ghost. */
const FIND = `(() => { const { scene } = window.__stage.get(); const all = []; scene.traverse((x) => { if (x.name === 'satellite' && x.children.length) all.push(x); });
  return all.find((x) => x.getObjectByName('satellite_body')) ?? all.find((x) => x.children.some((c) => c.name !== 'satellite_far')) ?? all.at(-1); })()`;
/** Camera at `from`, looking at `at`, both in the satellite's own axes, metres. Holds against the scene's own camera; shadows are drawn anew. */
const eye = async (from, at = [0, 0, 0], fov = 40) => {
  await p.evaluate(([f, a, v, find]) => {
    const s = eval(find); s.updateWorldMatrix(true, false); const V = s.position.constructor;
    const g = (q) => new V(...q).applyMatrix4(s.matrixWorld).toArray();
    const { camera: rig, get } = window.__stage; delete rig.hold; delete rig.to;
    void rig.to({ position: g(f), target: g(a), fov: v, keep: 0.01 }, { seconds: 0 }); rig.hold = () => {}; rig.to = () => Promise.resolve();
    if (!rig.bare) { rig.bare = rig.step.bind(rig); rig.step = (dt, time, cam, aspect) => rig.bare(dt, time, cam, aspect, { left: 0, right: 0, top: 0, bottom: 0 }); }
    Object.defineProperty(window.__stage.look, 'still', { get: () => false, set: () => {}, configurable: true }); get().scene.traverse((x) => { if (x.isLight && x.shadow) { x.shadow.autoUpdate = true; x.shadow.needsUpdate = true; } }); get().gl.shadowMap.needsUpdate = true;
  }, [from, at, fov, FIND]);
  await p.waitForTimeout(700);
};
const count = (label) => p.evaluate(([l, find]) => {
  let c = 0, t = 0; const by = {};
  const walk = (x) => { if (!x.visible) return; if (x.isMesh) { c++; t += (x.geometry.index?.count ?? 0) / 3; by[x.material.name] = (by[x.material.name] ?? 0) + 1; } x.children.forEach(walk); };
  walk(eval(find)); return `${l}: ${c} draws, ${Math.round(t)} triangles  ${Object.entries(by).sort((a, b) => b[1] - a[1]).map((e) => e.join(' ')).join(', ')}`;
}, [label, FIND]).then(console.log);

if (want.has('title')) { await go('title'); await p.waitForTimeout(3000); await shot(`title-${w}`); await count('title 3U'); }
if ([...want].some((x) => !['title', 'far', 'swap', 'radar', 'wings', 'frames'].includes(x))) await go('hangar');
if (want.has('real')) { await shot(`real-${w}`); }
if (want.has('parts')) {
  // Every catalogue part at one scale, one row per slot.
  const rows = [['camera-budget', 'camera-standard', 'camera-sharp', 'camera-radar'], ['panels-small', 'panels-medium', 'panels-large'], ['battery-small', 'battery-medium', 'battery-large', 'radio-slow', 'radio-standard', 'radio-fast'],
    ['computer-basic', 'computer-standard', 'computer-large', 'pointing-basic', 'pointing-standard', 'pointing-precise'], ['fuel-small', 'fuel-large']];
  const loose = []; const cell = 0.15;
  // One flat sheet, seen from the far side of the lamp: heights 0 to 4, panels lie across.
  const Y = [-0.32, 0.31, -0.1, 0.05, 0.19]; // the bench has the satellite upside down: up is -y; clear of the lamp on the left
  rows.forEach((r, j) => r.forEach((id, i) => { const panel = r === rows[1];
    loose.push({ id, at: [-0.27 + (i - (r.length - 1) / 2) * (panel ? 0.33 : j === 0 ? 0.24 : 0.16), Y[j], 0], turn: panel ? [Math.PI / 2, Math.PI / 2, 0] : [-0.5, 0.55, Math.PI] }); }));
  await set({ ...base, lift: [0, -0.3, 0], alone: true, loose }, 4500);
  await eye([-0.27, 0, 1.25], [-0.27, 0, 0]); await shot('parts'); await set({ ...base, lift: [0, -0.3, 0], alone: true, loose: loose.map((x) => ({ ...x, turn: x.id.startsWith('panels') ? [-Math.PI / 2, Math.PI / 2, 0] : [0.6, Math.PI + 0.55, Math.PI] })) }, 1500); await shot('parts-behind');
}
const SIX = { front: [0, 0, 0.62], back: [0, 0, -0.62], right: [0.62, 0, 0], left: [-0.62, 0, 0], camera: [0.1, -0.55, 0.12], radio: [0.1, 0.55, 0.12] };
const six = async (name, q) => {
  await set({ ...base, ...q });
  for (const [k, f] of Object.entries(SIX)) {
    if (k === 'camera' || k === 'radio') await set({ ...base, ...q, turn: [Math.PI / 2, 0, 0] }); // on its back, so that both ends can be seen level
    await eye(f); await shot(`${name}-${k}`);
  }
  await count(name);
};
if (want.has('six')) await six('six', {});
if (want.has('missing')) { await set({ ...base, parts: { ...P6, camera: undefined } }); await eye([-0.3, -0.42, 0.4], [0, -0.06, 0]); await shot('missing-camera'); await set({ ...base, parts: { ...P6, radio: undefined, panels: undefined }, turn: [Math.PI, 0, 0] }); await eye([0.4, 0.4, 0.38], [0, 0.04, 0]); await shot('missing-radio-panels'); }
if (want.has('open')) { await set({ ...base, open: true }, 2500); await eye([0.14, -0.05, 0.6]); await shot('open'); await count('open'); await eye([0.13, 0.02, 0.27], [0.03, 0.05, 0.03]); await shot('open-close'); await set({ ...base, open: true, parts: { ...P6, battery: undefined, computer: undefined } }, 2500); await eye([0.1, -0.02, 0.45], [0, 0.05, 0]); await shot('open-empty'); }
if (want.has('close')) {
  await set(base); await eye([0.09, -0.36, 0.13], [0, -0.17, 0]); await shot('close-camera');
  await eye([-0.14, 0.02, 0.21], [-0.05, 0.05, 0.05]); await shot('close-cover'); await eye([0.1, -0.12, 0.2], [0.03, -0.08, 0.05]); await shot('close-payload');
  await eye([0.12, 0.03, -0.22], [0.02, 0.04, -0.05]); await shot('close-back'); await eye([0.25, -0.02, -0.16], [0.11, 0.0, -0.04]); await shot('close-hinge');
  await set({ ...base, parts: { ...P6, camera: 'camera-sharp' } }); await eye([0.09, -0.4, 0.13], [0, -0.17, 0]); await shot('close-sharp');
  await set({ ...base, parts: { ...P6, camera: 'camera-budget', radio: 'radio-fast' }, turn: [Math.PI, 0, 0] }); await eye([0.02, 0.36, 0.14], [-0.05, 0.16, 0]); await shot('close-radio');
}
if (['far', 'swap', 'radar', 'wings', 'frames'].some((x) => want.has(x))) { await go('orbit'); base.lift = undefined; }
if (want.has('wings')) for (const k of ['small', 'medium', 'large']) { await set({ ...base, parts: { ...P6, panels: `panels-${k}` }, deploy: 1 }, 1500); await eye([0.45, -0.35, -0.9], [0, 0, 0]); await shot(`wings-${k}-cells`); await eye([-0.5, -0.4, 0.85], [0, 0, 0]); await shot(`wings-${k}-backs`); await count(`wings ${k}`); }
if (want.has('radar')) { const q = { ...base, parts: { ...P6, camera: 'camera-radar', panels: 'panels-large', battery: 'battery-large' } }; await set(q); await eye([0.42, -0.42, 0.55]); await shot('radar-folded'); await count('radar folded'); await set({ ...q, deploy: 1 }, 1500); await eye([0.7, -0.75, 0.75], [0, -0.08, 0]); await shot('radar-open'); await count('radar open'); await set({ ...q, deploy: 0.45 }, 800); await shot('radar-half'); }
if (want.has('frames')) for (const f of ['3U', '1U']) { await set({ ...base, formFactor: f, ...(f === '1U' ? { parts: { ...P6, camera: 'camera-budget', battery: 'battery-small', computer: 'computer-basic', pointing: 'pointing-basic', radio: 'radio-slow', panels: 'panels-medium' } } : {}) }, 2500); await eye([0.3, -0.25, 0.55]); await shot(`frame-${f}-front`); await eye([-0.35, -0.2, -0.5]); await shot(`frame-${f}-back`); await count(f); }
if (want.has('swap')) for (const c of ['camera-sharp', 'camera-radar']) { // the same eye point with the near model, then with the light one
  await set({ ...base, deploy: 1, parts: { ...P6, camera: c, panels: 'panels-large' } }, 1500);
  const at = (d) => eye([d * 0.45, -d * 0.45, -d * 0.77], [0, 0, 0], 14);
  await at(9); await at(11.3); await shot(`swap-${c.slice(7)}-near`); await count('near'); await at(13); await at(11.3); await shot(`swap-${c.slice(7)}-far`); await count('far');
}
if (want.has('far')) {
  for (const [k, d] of [['near', 3.6], ['far', 4.6], ['small', 14]]) for (const c of ['camera-sharp', 'camera-radar']) { await set({ ...base, lift: undefined, deploy: 1, parts: { ...P6, camera: c, panels: 'panels-large' } }, 1500); await eye([d * 0.45, -d * 0.45, -d * 0.77]); await shot(`far-${c.slice(7)}-${k}`); await count(`${c} ${k}`); }
}
await b.close();
