// Films the real game frame by frame: time is ours, the camera is ours, every pixel is the game's.
//   node trailer/film.mjs still  <shot...> [--at=0,.5,1]      one contact sheet, small
//   node trailer/film.mjs draft  <shot...>                    960x540, one sample a frame
//   node trailer/film.mjs final  <shot...> [--subs=8]         3840x2160, blended samples, near-lossless 10 bit 4:4:4
// Shots are in shots.mjs. Needs the QA build in trailer/out/site (VITE_QA=1 vite build).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { SETS, SHOTS, LIB } from './shots.mjs';
const here = path.dirname(new URL(import.meta.url).pathname.slice(1));
const { chromium } = createRequire(path.join(here, '../web/package.json'))('@playwright/test');
const [mode, ...rest] = process.argv.slice(2);
const flag = (n, d) => rest.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const asked = rest.filter((a) => !a.startsWith('--'));
const shots = SHOTS.filter((s) => asked.includes(s.id) || asked.includes(s.set) || asked.includes('all'));
if (!shots.length) { console.log('shots:', SHOTS.map((s) => s.id).join(' ')); process.exit(1); }
const FPS = 60, final = mode === 'final';
const out = path.join(here, 'out', mode); fs.mkdirSync(out, { recursive: true });

// ---- the site, and the frames that come back from it ----
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', wasm: 'application/wasm', woff2: 'font/woff2', jpg: 'image/jpeg', png: 'image/png' };
let sink = null;
const server = createServer((q, r) => {
  if (q.method === 'POST') { const parts = []; q.on('data', (d) => parts.push(d)); q.on('end', () => { const b = Buffer.concat(parts); if (sink.write(b)) r.end(); else sink.once('drain', () => r.end()); }); return; }
  const f = path.join(here, 'out/site', decodeURIComponent(q.url.split(/[?#]/)[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, b) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader('content-type', TYPES[f.split('.').pop()] ?? 'application/octet-stream'); r.end(b); } });
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://localhost:${server.address().port}`;

// ---- in the page ----
const inPage = () => {
  const rNow = performance.now.bind(performance), rRaf = window.requestAnimationFrame.bind(window), rDate = Date.now.bind(Date);
  const rSet = window.setTimeout.bind(window), rClear = window.clearTimeout.bind(window);
  let on = false, t = 0, d0 = 0, q = [], id = 1e6, timers = [];
  performance.now = () => (on ? t : rNow()); Date.now = () => (on ? d0 + t : rDate());
  window.requestAnimationFrame = (f) => { if (!on) return rRaf((x) => (on ? q.push([++id, f]) : f(x))); q.push([++id, f]); return id; };
  const cr = window.cancelAnimationFrame.bind(window); window.cancelAnimationFrame = (i) => { q = q.filter((x) => x[0] !== i); cr(i); };
  window.setTimeout = (f, ms = 0, ...a) => { if (!on || ms < 20) return rSet(f, ms, ...a); timers.push([++id, t + ms, () => f(...a)]); return id; };
  window.clearTimeout = (i) => { timers = timers.filter((x) => x[0] !== i); rClear(i); };
  const anim = new Map();
  const film = window.__film = {
    pose: null, jitter: [0, 0], clear: true, shown: () => new Promise((ok) => rRaf(() => rRaf(ok))), real: (ms) => new Promise((ok) => rSet(ok, ms)),
    arm() { if (on) return; t = rNow(); d0 = rDate() - t; on = true; },
    free() { on = false; const r = q; q = []; for (const [, f] of r) rRaf(f); for (const a of anim.keys()) a.play?.(); anim.clear(); const w = timers; timers = []; for (const [, at, f] of w) rSet(f, Math.max(0, at - t)); },
    step(ms) {
      t += ms;
      const due = timers.filter((x) => x[1] <= t); timers = timers.filter((x) => x[1] > t); for (const x of due) x[2]();
      const r = q; q = []; for (const [, f] of r) f(t);
      for (const a of document.getAnimations()) { let s = anim.get(a); if (s === undefined) { s = t - (Number(a.currentTime) || 0); anim.set(a, s); a.pause(); } try { a.currentTime = t - s; if (a.effect && t - s >= a.effect.getComputedTiming().endTime) a.finish(); } catch { /* endless */ } }
    },
    /** A frame is skipped by the game while new shaders are built: wait for them in real time, film time stands. */
    async draw(ms) {
      if (window.__shot?.clean) window.__noNames();
      const gl = window.__stage.get().gl, n = gl.info.render.frame; film.step(ms);
      for (let i = 0; i < 1500 && gl.info.render.frame === n; i++) { await film.real(6); film.step(0); }
      if (gl.info.render.frame === n) console.error('nothing drawn');
    },
    /** Takes the camera at the very end of the game's own rig: position, target, fov, roll. */
    hook() {
      const c = window.__stage.camera; if (c.__mine) return; c.__mine = c.step.bind(c);
      c.step = (dt, time, cam, aspect, inset) => {
        c.__mine(dt, time, cam, aspect, inset);
        if (!cam.__jit) { cam.__jit = cam.updateProjectionMatrix.bind(cam); cam.updateProjectionMatrix = () => { if (film.pose && film.clear) cam.view = null; cam.__jit(); const [x, y] = film.jitter; cam.projectionMatrix.elements[8] += x; cam.projectionMatrix.elements[9] += y; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }; }
        const p = film.pose; if (!p) return;
        cam.position.set(...p.p); cam.up.set(...(p.up ?? [0, 1, 0])); cam.lookAt(...p.l); if (p.roll) cam.rotateZ(p.roll * Math.PI / 180);
        cam.fov = p.fov; const d = Math.hypot(...p.p.map((x, i) => x - p.l[i])); cam.near = p.near ?? Math.min(2, Math.max(0.015, d * 0.02)); cam.far = 60000;
        c.distance = p.focus ?? d;
      };
    },
    gl: null,
    begin(w, h) {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const g = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); g.getExtension('EXT_color_buffer_float'); g.getExtension('EXT_float_blend');
      const prog = (fs) => { const p = g.createProgram(); for (const [k, s] of [[g.VERTEX_SHADER, '#version 300 es\nout vec2 v;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;v=p;gl_Position=vec4(p*2.-1.,0,1);}'], [g.FRAGMENT_SHADER, `#version 300 es\nprecision highp float;in vec2 v;uniform sampler2D s;uniform float k;out vec4 o;${fs}`]]) { const x = g.createShader(k); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw g.getShaderInfoLog(x); g.attachShader(p, x); } g.linkProgram(p); return p; };
      const add = prog('void main(){vec3 c=texture(s,v).rgb;c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));o=vec4(c*k,1);}');
      const end = prog('float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}void main(){vec3 c=texelFetch(s,ivec2(gl_FragCoord.xy),0).rgb;c=mix(c*12.92,1.055*pow(max(c,1e-6),vec3(1./2.4))-.055,step(.0031308,c));vec2 p=gl_FragCoord.xy+k*61.7;o=vec4(c+(h(p)-h(p+97.3))/1023.,1);}');
      const tex = (f) => { const x = g.createTexture(); g.bindTexture(g.TEXTURE_2D, x); if (f) g.texStorage2D(g.TEXTURE_2D, 1, f, w, h); for (const n of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, n, g.LINEAR); return x; };
      const src = tex(), sum = tex(g.RGBA16F), ten = tex(g.RGB10_A2); const fb = (x) => { const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, x, 0); return f; };
      const fSum = fb(sum), fTen = fb(ten); g.bindVertexArray(g.createVertexArray()); g.viewport(0, 0, w, h); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
      const buf = new Uint32Array(w * h), kA = g.getUniformLocation(add, 'k'), kE = g.getUniformLocation(end, 'k');
      film.gl = {
        zero() { g.bindFramebuffer(g.FRAMEBUFFER, fSum); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); },
        add(weight) { g.bindTexture(g.TEXTURE_2D, src); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, window.__stage.get().gl.domElement); g.bindFramebuffer(g.FRAMEBUFFER, fSum); g.useProgram(add); g.uniform1f(kA, weight); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.drawArrays(g.TRIANGLES, 0, 3); g.disable(g.BLEND); },
        read(n) { g.bindFramebuffer(g.FRAMEBUFFER, fTen); g.useProgram(end); g.uniform1f(kE, n % 97); g.bindTexture(g.TEXTURE_2D, sum); g.drawArrays(g.TRIANGLES, 0, 3); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_INT_2_10_10_10_REV, buf); return buf; },
        size: [w, h],
      };
    },
    /** One film frame: `subs` moments inside an open shutter, each nudged by part of a pixel. Speeds are game seconds to a film second. */
    async frame(i, subs, fps, send, w) {
      const S = window.__shot, G = film.gl;
      if (subs > 1 || send) G?.zero();
      const open = S.shutter ?? 0.5;
      for (let s = 0; s < subs; s++) {
        const tf = (i + (subs > 1 ? (s / subs) * open : 0)) / fps; const sp = typeof S.speed === 'function' ? S.speed(tf) : S.speed ?? 1;
        const dt = Math.max(0, tf - film.last); film.last = tf;
        S.each?.(tf, dt * sp, tf / S.dur); film.pose = S.pose ? S.pose(tf, tf / S.dur) : null;
        // The camera is moved after the scene, so a pose that follows something reads it one step late; small steps make that nothing.
        const T = film.time ??= { draw: 0, add: 0, read: 0, post: 0 }; let a = rNow(); await film.draw(dt * sp * 1000); let b = rNow(); T.draw += b - a;
        if (send) { G.add(1 / subs); T.add += rNow() - b; }
      }
      if (send) { let a = rNow(); const px = G.read(i); let b = rNow(); film.time.read += b - a; await film.sent; if (i % 8 === 7) globalThis.gc?.(); /* a sent frame is let go only when the page tidies up */ film.sent = fetch('/frame', { method: 'POST', body: new Blob([px]) }).then((r) => r.arrayBuffer()); film.time.post += rNow() - b; }
    },
  };
};

const open = () => chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--force-color-profile=srgb', '--disable-background-timer-throttling', '--js-flags=--expose-gc'] });
const errors = new Set(), sheet = [];
const px = final ? 3840 : mode === 'draft' ? 960 : Number(flag('px', '960'));
for (const set of [...new Set(shots.map((s) => s.set))]) {
  for (const shot of shots.filter((s) => s.set === set)) {
    const t0 = Date.now(), done = path.join(out, `${shot.id}.mov`); if (final && process.argv.includes('--missing') && fs.existsSync(done)) continue; try {
    const browser = await open();
    const page = await browser.newPage({ viewport: shot.hud ? { width: 1280, height: 720 } : { width: 1920, height: 1080 }, deviceScaleFactor: final && shot.hud ? 3 : 1 });
    page.on('console', (m) => m.type() === 'error' && errors.add(`${shot.id}: ${m.text().slice(0, 300)}`)); page.on('pageerror', (e) => errors.add(`${shot.id}! ${String(e.stack).slice(0, 400)}`));
    await page.addInitScript(inPage);
    const S = SETS[set];
    await page.goto(`${base}/#${S.hash}&quality=${final ? 'ultra' : flag('quality', 'high')}`);
    await page.waitForFunction(() => document.documentElement.dataset.arrived && window.__stage, null, { timeout: 60000 });
    if (!shot.hud) await page.evaluate(() => { document.documentElement.dataset.photo = ''; });
    await page.addScriptTag({ content: LIB });
    await S.ready?.(page); await shot.ready?.(page);
    await page.evaluate((d) => { const g = window.__stage.get; g().setDpr(d); g().setDpr = () => {}; }, px / (shot.hud ? 1280 : 1920));
    await page.waitForTimeout(shot.settle ?? S.settle ?? 1500);
    const src = (f) => (typeof f === "function" || f?.__raw ? `(${f.toString()})` : JSON.stringify(f));
    await page.evaluate(`window.__shot={dur:${shot.dur},shutter:${shot.shutter ?? 0.5},speed:${src(shot.speed ?? 1)},each:${shot.each ? src(shot.each) : 'null'},pose:${shot.pose ? src(shot.pose) : 'null'},begin:${shot.begin ? src(shot.begin) : 'null'}}`);
    // The game's moment is found, then time stops; a run-up lets damped things settle in the shot's own time.
    const size = await page.evaluate(async ({ pre }) => {
      const F = window.__film; F.hook(); F.arm(); F.last = 0; const S = window.__shot;
      await S.begin?.(); F.pose = S.pose ? S.pose(0, 0) : null;
      for (let i = 0; i < pre; i++) { S.each?.(0, 0, 0); await F.draw(1000 / 60); if (i % 10 === 9) await F.real(1); }
      const c = window.__stage.get().gl.domElement; return [c.width, c.height];
    }, { pre: shot.pre ?? 30 });
    const n = Math.min(Number(flag('frames', 1e9)), Math.round(shot.dur * FPS));
    if (mode === 'still') {
      const at = flag('at') ? flag('at').split(',').map(Number) : shot.stills ?? [0.02, 0.35, 0.68, 0.98];
      let i = 0;
      for (const a of at) { const to = Math.round(a * n); for (; i <= to; i++) if (i === to || i % 2 === 0) await page.evaluate((k) => window.__film.frame(k, 1, 60, false, 960), i);
        let pic; if (shot.hud) { await page.evaluate(() => window.__film.shown()); pic = (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64'); } else pic = await page.evaluate(async () => { await window.__film.draw(0.01); return window.__stage.get().gl.domElement.toDataURL('image/jpeg', 0.9).split(',')[1]; });
        if (flag('keep')) fs.writeFileSync(path.join(out, `${shot.id}-${Math.round(a * 100)}.jpg`), Buffer.from(pic, 'base64'));
        sheet.push([`${shot.id}  ${(a * shot.dur).toFixed(2)} s`, pic]); }
    } else {
      const [w, h] = size; if (final && w !== 3840) throw new Error(`not 4K: ${w}x${h}`); const subs = final ? Number(flag('subs', shot.subs ?? 8)) : 1;
      const file = path.join(out, `${final ? 'part-' : ''}${shot.id}.${final ? 'mov' : 'mp4'}`);
      const test = flag('frames'); if (test && flag('hide') && !shot.hud) await page.evaluate(() => { document.documentElement.style.visibility = 'hidden'; window.__stage.get().gl.domElement.style.visibility = 'hidden'; });
      const f0 = Date.now(); if (test) console.log(`ready after ${((f0 - t0) / 1000).toFixed(0)} s`);
      const input = shot.hud ? ['-f', 'image2pipe', '-c:v', final ? 'png' : 'mjpeg', '-framerate', '60', '-i', '-'] : ['-f', 'rawvideo', '-pix_fmt', 'x2bgr10le', '-s', `${w}x${h}`, '-framerate', '60', '-i', '-'];
      const to709 = 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+lanczos';
      const code = final ? ['-vf', `${to709},format=yuv444p10le`, '-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '6', '-g', '8', '-bf', '0', '-threads', '8', '-x264-params', 'sliced-threads=1:rc-lookahead=0:ref=1'] : ['-vf', `scale=960:540:out_color_matrix=bt709:out_range=tv,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-g', '10'];
      const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...input, ...code, '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', file], { stdio: ['pipe', 'inherit', 'inherit'] });
      sink = ff.stdin; sink.setMaxListeners(0);
      if (!shot.hud) await page.evaluate(([w, h]) => window.__film.begin(w, h), [w, h]);
      for (let i = 0; i < n; i++) {
        await page.evaluate(([i, subs, send, w]) => window.__film.frame(i, subs, 60, send, w), [i, shot.hud ? 1 : subs, !shot.hud, w]);
        if (shot.hud) { await page.evaluate(() => window.__film.shown()); const b = await page.screenshot(final ? { type: 'png', scale: 'device' } : { type: 'jpeg', quality: 90 }); if (!sink.write(b)) await new Promise((ok) => sink.once('drain', ok)); }
      }
      const f1 = Date.now(); if (test) console.log(`frames took ${((f1 - f0) / n).toFixed(0)} ms each`);
      const T = shot.hud ? null : await page.evaluate(async () => { await window.__film.sent; return window.__film.time; });
      await new Promise((ok) => { ff.on('close', ok); sink.end(); });
      const bytes = fs.statSync(file).size; if (final) { if (test) fs.rmSync(file); else fs.renameSync(file, done); }
      console.log(`${shot.id}: ${n} frames ${w}x${h}, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${((Date.now() - t0) / n).toFixed(0)} ms a frame, ${(bytes / 1e6).toFixed(0)} MB${T ? `  | ms a frame: ${Object.entries(T).map(([k, v]) => `${k} ${(v / n).toFixed(0)}`).join(', ')}` : ''}`);
    }
    await browser.close();
    if (mode === 'still') console.log(shot.id, ((Date.now() - t0) / 1000).toFixed(0), 's');
    } catch (e) { errors.add(`${shot.id} FAILED ${String(e).slice(0, 300)}`); }
  }
}
if (sheet.length) {
  const browser = await open();
  const p = await browser.newPage({ viewport: { width: 1920, height: 600 } }); const cols = Number(flag('cols', '4'));
  await p.setContent(`<body style="margin:0;background:#333;color:#fff;font:13px sans-serif;display:grid;gap:4px;grid-template-columns:repeat(${cols},1fr)">${sheet.map(([n, x]) => `<div>${n}<img style="width:100%;display:block" src="data:image/jpeg;base64,${x}"></div>`).join('')}`);
  await p.screenshot({ path: path.join(out, `${flag('out', 'sheet')}.jpg`), type: 'jpeg', quality: 86, fullPage: true });
  await browser.close();
}
console.log([...errors].join('\n') || 'no errors'); setTimeout(() => process.exit(0), 500);
server.close();
