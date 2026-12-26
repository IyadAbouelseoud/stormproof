// Every shot of the trailer: which state the game is in, how fast its time runs, and where the camera goes.
// `pose`, `each` and `begin` run inside the page. A pose is { p, l, fov, roll } in the scene's own metres.
import fs from 'node:fs';
const demo = JSON.parse(fs.readFileSync(new URL('../content/demo/angola-demo.json', import.meta.url), 'utf8')).missions;
export const design = Object.fromEntries(demo.map((m) => [m.id, m.design]));
export const code = Object.fromEntries(demo.map((m) => [m.id, m.code]));

export const LIB = `
const mix=(a,b,k)=>a+(b-a)*k, clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ss=(x,a=0,b=1)=>{const k=clamp((x-a)/(b-a));return k*k*(3-2*k)}, sss=(x,a=0,b=1)=>{const k=clamp((x-a)/(b-a));return k*k*k*(k*(k*6-15)+10)};
const outE=(x,p=3)=>1-(1-clamp(x))**p, inE=(x,p=3)=>clamp(x)**p;
const mix3=(a,b,k)=>a.map((x,i)=>mix(x,b[i],k)), add3=(a,b)=>a.map((x,i)=>x+b[i]);
/* a smooth way through points, k 0..1 */
const way=(pts,k)=>{const n=pts.length-1,x=clamp(k)*n,i=Math.min(n-1,Math.floor(x)),u=x-i,P=(j)=>pts[clamp(j,0,n)],a=P(i-1),b=P(i),c=P(i+1),d=P(i+2);
 return b.map((_,j)=>.5*(2*b[j]+(c[j]-a[j])*u+(2*a[j]-5*b[j]+4*c[j]-d[j])*u*u+(3*b[j]-a[j]-3*c[j]+d[j])*u*u*u))};
/* round a point: angle and height in degrees */
const round=(c,r,az,el)=>{const a=az*Math.PI/180,e=el*Math.PI/180;return [c[0]+r*Math.sin(a)*Math.cos(e),c[1]+r*Math.sin(e),c[2]+r*Math.cos(a)*Math.cos(e)]};
/* the loop's one move: round the subject from az a to b, tilting with it */
const spin=(c,r,a,b,el,k,fov)=>({p:round(c,r*(1-.12*k),mix(a,b,k),el),l:c,fov,roll:mix(-15,15,k)});
const n1=(t,s)=>Math.sin(t*7.3+s*12.9)*.5+Math.sin(t*13.7+s*78.2)*.3+Math.sin(t*23.1+s*37.7)*.2;
/* a hand on the camera: amount in metres at the subject's distance */
const hand=(P,t,a,rate=1)=>({...P,p:P.p.map((x,i)=>x+a*n1(t*rate,i)),l:P.l.map((x,i)=>x+a*.6*n1(t*rate,i+5)),roll:(P.roll??0)+a*0});
const [PX,PY,PZ]=[500,3.2,window.__pz??7.6];const rk=()=>{const s=Math.max(0,A().t-27),y=.95*s*s+.085*s**3;return [PX+6e-5*y*y,PY+y,PZ]};
/* the pointer: goes to a button and presses it. at = when it presses, in seconds */
window.__hand=(sel,t,at,from=[-420,170],go=null)=>{const F=window.__film;let e=F.__p;if(!e){e=F.__p=document.createElement('div');e.innerHTML='<svg width="34" height="44" viewBox="0 0 17 22"><path d="M1.5 1.2v16.6l4-3.6 2.6 6 3-1.3-2.6-5.8 5.4-.3z" fill="#ECE5D8" stroke="#0D1016" stroke-width="1.4" stroke-linejoin="round"/></svg>';e.style.cssText='position:fixed;left:0;top:0;z-index:99999;pointer-events:none;filter:drop-shadow(0 2px 5px #000a);transform-origin:3px 3px';document.body.append(e)}
 const b=document.querySelector(sel);if(b){const r=b.getBoundingClientRect();if(r.width)F.__at=[r.x+r.width*.62,r.y+r.height*.55]}
 const q=F.__at??[900,600],k=ss(t,Math.max(0,at-.62),at-.1),d=t>=at-.04&&t<at+.09;e.style.transform='translate('+mix(q[0]+from[0],q[0],k)+'px,'+(mix(q[1]+from[1],q[1],k)-26*Math.sin(k*Math.PI))+'px) scale('+(d?.82:1)+')';
 if(b&&!F.__did&&t>=at-.04&&t<at)b.style.filter='brightness(1.35)';if(b&&t>=at&&!F.__did){F.__did=true;b.style.filter='';if(go)go(b);else b.click()}};
window.__noGhost=()=>{const O=window.__ops;if(O.getState().beat!=='coming')O.setState({beat:'coming'})};
window.__noNames=()=>{let n=0;const S=window.__stage.get().scene;S.traverse(o=>{if(o.isMesh&&o.renderOrder===8&&o.material?.map?.isCanvasTexture){o.layers.mask=0;n++}});for(const e of document.querySelectorAll('.plan-rocket'))e.style.visibility='hidden';return n};
const E=()=>window.__flight, O=()=>window.__ops, A=()=>window.__launch.ascent;
`;

const setDesign = (page, id) => page.evaluate((d) => window.__flight.mission.setState((s) => ({ design: { ...s.design, ...d } })), design[id]);
const fly = (id, day) => async (page) => {
  await page.evaluate(([c, d]) => { delete document.documentElement.dataset.arrived; window.__flight.fly(c, d); }, [code[id], day]);
  await page.waitForFunction(() => document.documentElement.dataset.arrived === 'orbit' && window.__ops, null, { timeout: 60000 });
};
const launchAt = (t0) => async (page) => {
  await setDesign(page, 'angola-fail');
  await page.evaluate(() => window.__launch.go()); await page.waitForFunction(() => window.__launch.ascent.t > 0.3, null, { timeout: 30000 });
  await page.evaluate((t) => { window.__launch.ascent.t = t; }, t0);
};
export const SETS = {
  fall: { hash: 'scene=briefing&mission=angola', ready: fly('angola-fail', 831), settle: 2500 },
  orbit: { hash: 'scene=briefing&mission=angola', ready: fly('angola-fail', 380), settle: 2500 },
  far: { hash: 'scene=briefing&mission=angola', ready: fly('angola-fix-refly', 834), settle: 2500 },
  storm: { hash: 'scene=briefing&mission=angola', ready: async (p) => { await fly('angola-fail', 390)(p); await p.waitForTimeout(1200); await storm()(p); }, settle: 400 },
  pin: { hash: 'scene=briefing&mission=angola', ready: async (p) => { await fly('angola-fail', 831)(p); await p.waitForTimeout(1500); await pinned(p); }, settle: 0 },
  launch: { hash: 'scene=launch&mission=angola', settle: 1200 },
  hangar: { hash: 'scene=hangar&mission=angola', settle: 2500 },
  plan: { hash: 'scene=planning&mission=angola', settle: 2500 },
  title: { hash: 'scene=title', settle: 2500 },
  wall: { hash: 'scene=archive&mission=angola&flown=1', settle: 2500 },
};
/** The end scene from a given second of it; `f` is reached after the run-up. */
const falling = (f, pre) => ({ set: 'fall', pre, begin: `()=>{window.__track.sunrise(-1.73);window.__ops.setState({mode:'ending',stop:{kind:'end',id:'end',day:832,at:832},fall:${f - pre / 60}});}` });
const raw = (s) => ({ toString: () => s, __raw: true });

const L = (t) => ({ set: 'launch', ready: launchAt(t) });
/** Bench: everything before `slot` is fitted in real time, then `slot` is held over its mount. */
const ORDER = [['panels', 'panels-large'], ['battery', 'battery-medium'], ['radio', 'radio-fast'], ['computer', 'computer-standard'], ['pointing', 'pointing-precise'], ['fuel', 'fuel-small'], ['camera', 'camera-standard']];
const bench = (upto) => async (page) => {
  const press = (id) => page.waitForFunction((x) => { const e = document.querySelector(`[data-testid="${x}"]`); if (!e || e.disabled) return false; e.click(); return true; }, id, { timeout: 12000, polling: 60 });
  const six = await page.$('[data-testid="frame-6U"]'); if (six) { await press('frame-6U'); await page.waitForTimeout(500); }
  for (const [slot, id] of ORDER) {
    await press(`slot-${slot}`); await page.waitForTimeout(350); await press(`pick-${id}`); await page.waitForTimeout(1300);
    if (slot === upto) return;
    await press('place-part'); await page.waitForFunction((x) => window.__bench.s().doc.installed[x] && !window.__bench.s().seating && !window.__bench.s().securing, slot, { timeout: 15000 }); await page.waitForTimeout(300);
  }
};
/** Presses a button of the climb when it comes, and waits until its move has begun. */
const clicked = (p, id, what, past) => p.waitForFunction(([i, w, k]) => { if (window.__launch.ascent[w] > k) return true; const e = document.querySelector(`[data-testid="${i}"]`); if (e && !window.__launch.ascent[w]) e.click(); return false; }, [id, what, past], { timeout: 25000, polling: 50 });
const raw0 = (x) => ({ toString: () => x, __raw: true });
const MS = [0.02, 0.48, 0.98];
const FALLS = [0.02, 0.2, 0.4, 0.6, 0.8, 0.98];
/** The rockets' names on the table are real companies': not in a trailer. */
const noNames = `()=>{window.__shot.clean=true}`;
const planned = (id, km) => async (page) => { await setDesign(page, id); if (km) await page.evaluate((k) => window.__flight.mission.setState((s) => ({ design: { ...s.design, orbit: { ...s.design.orbit, altitudeKm: k } } })), km); };
const G = '[6.5,3.98,-11.5]';
/** Puts her over a place at an hour: lat, lon, the Sun's angle along the way, and how strong the storm is. */
const over = (lat, lon, sun, kp, extra = '') => `()=>{const o=window.__stage.orbitView,R=Math.PI/180;Object.defineProperty(o.view,'kp',{get:()=>${kp},set:()=>{},configurable:true});o.aim=null;o.noonAim=null;const s=Math.sin(${lat}*R)/Math.sin(o.incl);o.u=Math.PI-Math.asin(s);o.node=${lon}*R-Math.atan2(Math.cos(o.incl)*Math.sin(o.u),Math.cos(o.u));window.__sun=${sun};const U=o.u;Object.defineProperty(o,'noon',{get:()=>U+window.__sun*R,set:()=>{},configurable:true});o.moonDate='2024-02-24';${extra}}`;
/** Up to the great storm of May 2024 and its question; then, if asked, the answer. */
const storm = (answer) => async (page) => {
  await page.evaluate(() => { document.querySelector('[data-testid="start-clock"]')?.click(); window.__flight.clock.setState({ speed: 4 }); });
  await page.waitForFunction(() => { const o = window.__ops.getState(); if (o.mode === 'stopped' && o.stop?.kind !== 'storm') document.querySelector('[data-testid="strip-hold"],[data-testid="carry-on"]')?.click(); return o.stop?.kind === 'storm' && o.beat === 'ask'; }, null, { timeout: 50000, polling: 120 });
  await page.waitForTimeout(900);
};
/** The flight ends and its card is pinned up: time is ours from the moment the wall comes. */
const pinned = async (page) => {
  await page.evaluate(() => { window.__track.sunrise(-1.73); window.__ops.setState({ mode: 'ending', stop: { kind: 'end', id: 'end', day: 832, at: 832 }, fall: 24.2 }); });
  await page.waitForFunction(() => window.__ops.getState().mode === 'over', null, { timeout: 20000 });
  await page.evaluate(async () => { const F = window.__film; delete document.documentElement.dataset.arrived; F.arm(); void window.__stage.director.replace('archive', 'cut'); for (let i = 0; i < 4000 && document.documentElement.dataset.arrived !== 'archive'; i++) { F.step(4); await F.real(8); } });
};
const slow = (a, b, k) => `mix3(${JSON.stringify(a)},${JSON.stringify(b)},${k})`;

export const SHOTS = [
  // ---- 0:00 the hook
  { id: 'h1', dur: 2, ...falling(11.5, 150), stills: FALLS, pose: (t, k) => { const e = sss(k); return hand({ p: way([[0.24, 0.26, 1.75], [0.46, 0.22, 1.1], [0.8, 0.1, 0.4], [0.7, -0.04, -0.38]], e), l: mix3([0, 0, 0.3], [0, 0.02, 0.05], e), fov: mix(72, 56, e), roll: mix(-26, 9, e) }, t, 0.007, 3); } },
  { id: 'h2', dur: 1.5, ...falling(13, 150), stills: FALLS, speed: 0.8, pose: (t, k) => hand({ p: way([[-0.46, -0.2, -0.5], [-0.16, -0.25, -0.56], [0.2, -0.18, -0.5]], k), l: [0, 0.04, 0.05], fov: 56, roll: mix(16, -12, k) }, t, 0.006, 3) },
  { id: 'h3', dur: 2.5, ...falling(13.9, 150), stills: FALLS, pose: (t, k) => { const e = inE(k, 1.5); return hand({ p: way([[-0.5, 0.26, 0.62], [-0.62, 0.36, 1.0], [-0.5, 0.6, 2.2]], e), l: [0, 0, mix(0, 0.5, e)], fov: mix(58, 78, e), roll: mix(-10, 24, e) }, t, 0.009, 3); } },
  // ---- 0:08 the build
  { id: 'b0', dur: 1.5, set: 'title', stills: [0.02, 0.1, 0.2, 0.4, 0.7, 0.98], pre: 260, begin: () => { window.__stage.look.lamp = 0; }, each: (t) => { const L = window.__stage.look; const s = Math.max(0, t - 0.02); L.lamp = s <= 0 ? 0 : Math.min(1, 1 - Math.exp(-s / 0.09)); L.exposure = mix(0.06, 1, ss(s, 0, 0.22)); }, pose: (t, k) => { const b = window.__stage.look.bulb; const e = outE(k, 2.4); return { p: mix3([b[0] + 0.5, b[1] - 0.34, b[2] + 0.55], [b[0] + 0.95, b[1] - 0.22, b[2] + 1.05], e), l: mix3([b[0], b[1], b[2]], [b[0] - 0.1, b[1] - 0.22, b[2]], e), fov: 48, roll: mix(-10, -2, e) }; } },
  { id: 'b1', dur: 2.5, set: 'hangar', stills: FALLS, pose: (t, k) => { const e = mix(k, sss(k), 0.8); return { p: way([[2.6, 2.5, 4.6], [0.9, 1.5, 2.9], [-0.7, 1.12, 1.25], [-1.62, 1.27, 0.46]], e), l: way([[-1.6, 1.0, 0], [-1.9, 1.15, 0], [-2, 1.2, 0], [-2, 1.24, 0]], e), fov: mix(48, 60, e), roll: mix(-20, 7, e) }; } },
  { id: 'b2', dur: 0.75, set: 'hangar', ready: bench('battery'), stills: FALLS, begin: () => document.querySelector('[data-testid="place-part"]').click(), pre: 16, speed: 1.15, pose: (t, k) => ({ p: mix3([-1.66, 1.3, 0.36], [-1.74, 1.26, 0.27], outE(k)), l: [-2, 1.2, 0.02], fov: 46, roll: mix(-16, 3, outE(k)) }) },
  { id: 'b3', dur: 0.75, set: 'hangar', ready: bench('computer'), stills: FALLS, begin: () => document.querySelector('[data-testid="place-part"]').click(), pre: 16, speed: 1.15, pose: (t, k) => ({ p: mix3([-1.8, 1.06, 0.36], [-1.8, 1.12, 0.27], outE(k)), l: [-2, 1.2, 0.02], fov: 48, roll: mix(16, -4, outE(k)) }) },
  { id: 'b4', dur: 1, set: 'hangar', ready: bench('camera'), stills: FALLS, begin: () => document.querySelector('[data-testid="place-part"]').click(), pre: 16, speed: 1.15, pose: (t, k) => ({ p: mix3([-1.62, 1.72, 0.34], [-1.76, 1.58, 0.26], outE(k)), l: [-2, 1.36, 0], fov: 46, roll: mix(-20, 6, outE(k)) }) },
  { id: 'b5', dur: 1.5, set: 'hangar', hud: true, ready: bench('battery'), stills: FALLS, pre: 30, each: (t) => { window.__hand('[data-testid="place-part"]', t, 0.55); } },
  { id: 'b6', dur: 3.5, set: 'hangar', ready: async (p) => { await bench('')(p); await p.evaluate(() => document.querySelector('[data-testid="power-on"]').click()); await p.waitForTimeout(700); }, stills: FALLS, pre: 0, speed: 1.2, pose: (t, k) => ({ p: way([[-1.72, 1.08, 0.48], [-1.46, 1.16, 0.8], [-1.15, 1.42, 1.15]], ss(k)), l: [-2, mix(1.24, 1.2, k), 0], fov: mix(54, 50, k), roll: mix(-18, 0, ss(k)) }) },
  // ---- 0:19.5 the promise
  { id: 'p1', dur: 1.5, set: 'plan', ready: planned('angola-fail'), stills: FALLS, begin: raw0(noNames), pose: (t, k) => { const e = sss(k * 0.6 + 0.4); return { p: way([[8.3, 4.5, -9.5], [7.35, 4.35, -10.6], [7.0, 4.12, -11.05]], e), l: [6.5, 3.98, -11.5], fov: mix(38, 58, e), roll: mix(22, -8, e) }; } },
  { id: 'p2', dur: 1.5, set: 'plan', ready: planned('angola-fail', 560), stills: FALLS, begin: raw0(noNames), each: (t, dt, k) => { const km = Math.round(mix(560, 480, sss(k, 0, 0.8))); const m = E().mission; if (m.getState().design.orbit.altitudeKm !== km) m.setState((s) => ({ design: { ...s.design, orbit: { ...s.design.orbit, altitudeKm: km } } })); }, pose: (t, k) => ({ p: way([[6.9, 4.3, -10.86], [7.05, 4.2, -10.95], [7.12, 4.06, -11.1]], k), l: [6.6, 4.1, -11.45], fov: 50, roll: mix(-14, 10, k) }) },
  { id: 'p3', dur: 2, set: 'plan', hud: true, ready: planned('angola-fail', 560), stills: [0.02, 0.5, 0.98], begin: raw0(noNames), each: (t, dt, k) => { const km = Math.round(mix(520, 480, sss(k, 0, 0.27))); const m = E().mission; if (m.getState().design.orbit.altitudeKm !== km) m.setState((s) => ({ design: { ...s.design, orbit: { ...s.design.orbit, altitudeKm: km } } })); } },
  // ---- 0:24 four times go, a held breath, and up
  { id: 'l1', dur: 1, ...L(17), pre: 40, stills: [0.02, 0.98], pose: (t, k) => ({ p: [PX - 250, 2.2, PZ - 36], l: [PX, PY + 31, PZ], fov: 25 - 4 * outE(k) }) },
  { id: 'l2', dur: 1, ...L(12), pre: 60, stills: [0.02, 0.98], pose: (t, k) => ({ p: [PX - 14, PY + 40 + 4 * outE(k), PZ + 16], l: [PX, PY + 52, PZ], fov: 46, roll: -20 + 6 * k }) },
  { id: 'l3', dur: 1, ...L(21.4), pre: 40, stills: [0.02, 0.98], pose: (t, k) => ({ p: [PX - 23 + 3 * outE(k), PY - 1.4, PZ + 13], l: [PX, PY + 6, PZ], fov: 52, roll: 9 }) },
  { id: 'l4', dur: 1, ...L(15), pre: 60, stills: [0.02, 0.98], pose: (t, k) => ({ p: [PX - 5.5, PY + 0.2, PZ + 6.5], l: [PX - 0.6, PY + 40, PZ + 0.4], fov: 74, roll: 20 - 30 * outE(k) }) },
  { id: 'c1', dur: 1.5, ...L(19), pre: 60, stills: FALLS, pose: (t, k) => ({ p: mix3([PX - 8.5, PY - 1.2, PZ + 7.5], [PX - 5.8, PY - 1.5, PZ + 5], outE(k, 2)), l: [PX, PY + 1.6, PZ], fov: 50, roll: mix(-14, 4, k) }) },
  { id: 'c2', dur: 1, ...L(18), pre: 60, stills: FALLS, pose: (t, k) => ({ p: [PX + mix(5.5, 4.2, k), PY + mix(76, 71, outE(k)), PZ + mix(6.5, 5, k)], l: [PX - 0.8, PY, PZ - 0.6], fov: 62, roll: mix(-30, 8, ss(k)) }) },
  { id: 'l0', dur: 1.5, ...L(17.2), pre: 60, speed: 0.6, stills: FALLS, pose: (t, k) => ({ p: [PX - mix(150, 128, k), 3.4, PZ + mix(54, 40, k)], l: [PX, PY + mix(34, 38, k), PZ], fov: 34 }) },
  { id: 'l5', dur: 2, ...L(23.3), pre: 40, stills: FALLS, speed: 1.35, pose: (t, k) => hand({ p: [PX - 27, PY - 1.2, PZ + 15], l: [PX + 1, PY + 5 + 8 * inE(k, 2), PZ], fov: 60, roll: 7 }, t, 0.16 * ss(t, 0.2, 0.7), 4) },
  { id: 'l6', dur: 2, ...L(27.9), pre: 40, stills: FALLS, speed: 1.25, pose: (t, k) => hand({ p: [PX - 38, 1.2, PZ + 16], l: [PX, mix(PY + 34, rk()[1] + 40, 0.85), PZ], fov: 64, roll: mix(-8, 12, k) }, t, 0.3, 4) },
  { id: 'l7', dur: 1.5, ...L(30.4), pre: 40, stills: FALLS, speed: 1.3, pose: (t, k) => ({ p: [PX - 13, 165, PZ + 9], l: [PX, 20, PZ], fov: 64, roll: 20 + 40 * k }) },
  { id: 'l8', dur: 2, ...L(41.6), pre: 40, stills: FALLS, speed: 1.2, pose: (t, k) => { const r = rk(); return hand({ p: [r[0] - 7, r[1] + 76, r[2] + 9], l: [r[0] + 3, r[1] - 40, r[2] - 6], fov: 76, roll: -10 + 44 * k }, t, 0.14, 4); } },
  { id: 'l9', dur: 2, ...L(44.3), pre: 40, stills: FALLS, speed: 1.15, pose: (t, k) => ({ p: [PX - 215, PY + 975, PZ - 60], l: [PX + 40, mix(PY + 950, rk()[1] + 50, 0.72), PZ], fov: mix(56, 48, k), roll: mix(-14, 4, k) }) },
  { id: 'l10', dur: 1.5, ...L(56.5), pre: 60, stills: FALLS },
  // ---- 0:43 the Sun
  { id: 's1', dur: 3.6, ...L(78.2), pre: 90, stills: FALLS },
  { id: 's2', dur: 1.5, ...L(94), ready: async (p) => { await launchAt(94.4)(p); await clicked(p, 'release', 'released', 0); }, settle: 0, pre: 70, speed: 2, stills: FALLS },
  { id: 's3', dur: 2.5, ...L(94), ready: async (p) => { await launchAt(94.4)(p); await clicked(p, 'release', 'released', 0.999); await clicked(p, 'wings', 'wings', 0); }, begin: raw0(over(-14, 10, 30, 1)), settle: 0, stills: FALLS, pre: 20, speed: 2.3, pose: (t, k) => spin([0, 0, 0], 0.8, 112, 158, 15, ss(k), 54) },
  // ---- 0:50.5 the flight and the storm
  { id: 'o1', dur: 1.5, set: 'orbit', stills: FALLS, pre: 60, begin: raw0(over(-16, 6, 40, 1)), pose: (t, k) => ({ p: way([[0.66, 0.2, -0.86], [0.78, 0.24, -0.72], [0.92, 0.28, -0.52]], ss(k)), l: [-0.12, 0.06, 0.1], fov: 52, roll: mix(8, -6, k) }) },
  { id: 'o2', dur: 2, set: 'orbit', stills: FALLS, pre: 90, begin: raw0(over(47, -92, 180, 9)), pose: (t, k) => ({ p: way([[0.75, 0.42, 1.35], [0.3, 0.3, 1.25], [-0.35, 0.34, 1.05]], k), l: [0.05, -0.08, -0.2], fov: 64, roll: mix(16, -10, k) }) },
  { id: 'o3', dur: 1.5, set: 'orbit', stills: FALLS, pre: 90, begin: raw0(over(33, -92, 180, 9)), pose: (t, k) => ({ p: [mix(-0.9, -0.62, k), 0.28, mix(-0.95, -0.75, k)], l: [0.05, -0.02, 0.15], fov: 60, roll: mix(-12, 8, k) }) },
  { id: 'o4', dur: 2, set: 'storm', hud: true, stills: FALLS, each: (t) => { window.__hand('[data-testid="storm-ride"]', t, 1.25, [-330, 120]); } },
  { id: 'o5', dur: 1.5, set: 'storm', stills: FALLS, pre: 40, begin: () => document.querySelector('[data-testid="storm-ride"]')?.click(), pose: (t, k) => hand({ p: mix3([0.5, 0.2, 0.72], [0.26, 0.16, 0.66], k), l: [0, 0, 0], fov: 60, roll: mix(-14, 14, k) }, t, 0.022, 4) },
  { id: 'f1', dur: 2, ...falling(9.8, 150), stills: FALLS, speed: 1.2, pose: (t, k) => hand({ p: way([[-0.95, -0.1, -0.5], [-0.8, -0.16, -0.2], [-0.62, -0.1, 0.35]], ss(k)), l: [0, 0, mix(0, 0.12, k)], fov: 60, roll: mix(14, -16, k) }, t, 0.01, 3) },
  // ---- 0:64 again
  { id: 'w1', dur: 2.6, set: 'pin', hud: true, stills: FALLS, pre: 20 },
  { id: 'p4', dur: 2, set: 'plan', ready: planned('angola-fail'), stills: FALLS, begin: raw0(noNames), each: (t, dt, k) => { const km = Math.round(mix(480, 497, sss(k, 0.1, 0.7))); const m = E().mission; if (m.getState().design.orbit.altitudeKm !== km) m.setState((s) => ({ design: { ...s.design, orbit: { ...s.design.orbit, altitudeKm: km } } })); }, pose: (t, k) => ({ p: way([[7.12, 4.02, -11.1], [7.08, 4.16, -10.98], [6.94, 4.3, -10.86]], k), l: [6.6, 4.1, -11.45], fov: 50, roll: mix(12, -10, k) }) },
  // ---- 0:76 further than last time
  { id: 'y1', dur: 4.5, set: 'far', stills: FALLS, pre: 90, begin: raw0(over(60, -92, 178, 6.5)), each: () => { window.__noGhost(); }, pose: (t, k) => ({ p: way([[0.62, 0.44, 1.2], [0.2, 0.3, 1.15], [-0.25, 0.2, 1.1]], ss(k)), l: [0.02, mix(-0.1, 0.03, ss(k)), -0.2], fov: mix(58, 52, k), roll: mix(9, -3, ss(k)) }) },
  // ---- 0:67.5 the loop: ten takes of a second, the camera always turning the same way. First halves are cut long, then the rest twice as fast.
  { id: 'm1', dur: 1, set: 'hangar', ready: bench('panels'), stills: MS, begin: () => document.querySelector('[data-testid="place-part"]').click(), pre: 14, speed: 1.2, pose: (t, k) => spin([-2, 1.2, 0], 0.62, 60, 95, 12, k, 50) },
  { id: 'm2', dur: 1, set: 'plan', ready: planned('angola-fail', 420), stills: MS, begin: raw0(noNames), each: (t, dt, k) => { const km = Math.round(mix(420, 610, k)); const m = E().mission; if (m.getState().design.orbit.altitudeKm !== km) m.setState((s) => ({ design: { ...s.design, orbit: { ...s.design.orbit, altitudeKm: km } } })); }, pose: (t, k) => spin([6.5, 3.98, -11.5], 0.78, 25, 68, 14, k, 54) },
  { id: 'm3', dur: 1, ...L(15), pre: 40, stills: MS, pose: (t, k) => spin([PX, PY + 32, PZ], 88, -128, -96, -12, k, 52) },
  { id: 'm4', dur: 1, ...L(24.4), pre: 40, stills: MS, speed: 1.4, pose: (t, k) => spin([PX, PY + 7, PZ], 32, -78, -44, 0, k, 62) },
  { id: 'm5', dur: 1, ...L(39.5), pre: 40, stills: MS, speed: 1.3, pose: (t, k) => { const r = rk(); return spin([r[0], r[1] + 34, r[2]], 64, -120, -70, 18, k, 60); } },
  { id: 'm6', dur: 1, ...L(79.4), pre: 60, stills: MS, speed: 1.3 },
  { id: 'm7', dur: 1, set: 'orbit', stills: MS, pre: 60, begin: raw0(over(10, 20, 30, 1)), pose: (t, k) => spin([0, 0, 0], 0.72, 120, 165, 16, k, 56) },
  { id: 'm8', dur: 1, set: 'orbit', stills: MS, pre: 90, begin: raw0(over(47, -92, 180, 9)), pose: (t, k) => spin([0, 0.02, 0], 0.8, -150, -105, 14, k, 60) },
  { id: 'm9', dur: 1, ...falling(12, 150), stills: MS, speed: 1.2, pose: (t, k) => hand(spin([0, 0, 0.04], 0.82, 60, 104, 8, k, 60), t, 0.01, 3) },
  { id: 'm10', dur: 1, set: 'title', stills: MS, pre: 260, begin: () => { window.__stage.look.lamp = 0; }, each: (t) => { const L = window.__stage.look; L.lamp = 1 - Math.exp(-Math.max(0, t - 0.05) / 0.06); L.exposure = 1; }, pose: (t, k) => spin([-2, 1.24, 0], 0.95, 18, 56, 10, k, 52) },

  // ---- 0:80 the name over a sunrise, and the lamp
  // She crosses the rising Sun: the camera stands behind her on the line of its light.
  { id: 't1', dur: 8, set: 'far', stills: FALLS, pre: 90, begin: raw0(over(20, 30, 116, 1)), each: (t, dt, k) => { window.__noGhost(); window.__sun = mix(117.2, 115.1, outE(k, 1.7)); }, pose: (t, k) => { const S = window.__stage.orbitView.view.sun, h = Math.hypot(S.x, S.z), x = S.x / h, z = S.z / h, r = mix(5.2, 7.5, k), a = mix(0.1, -0.03, ss(k)), dx = x * Math.cos(a) - z * Math.sin(a), dz = z * Math.cos(a) + x * Math.sin(a), y = 1.7; return { p: [-dx * r, y, -dz * r], l: [-dx * r + x * 10, y - 0.42, -dz * r + z * 10], fov: 46, roll: mix(-2.5, 0, ss(k)) }; } },
  { id: 'e1', dur: 3, set: 'title', stills: FALLS, pre: 260, begin: () => { window.__stage.look.lamp = 1; }, each: (t) => { const L = window.__stage.look; L.lamp = t < 1.6 ? 1 : Math.exp(-(t - 1.6) / 0.05); L.exposure = 1; }, pose: (t, k) => { const b = window.__stage.look.bulb; return { p: [b[0] + mix(1.25, 1.15, k), b[1] - 0.2, b[2] + mix(1.4, 1.28, k)], l: [b[0] - 0.05, b[1] - 0.2, b[2]], fov: 46, roll: mix(-2, 0, k) }; } },
];
for (const s of SHOTS) if (typeof s.begin === 'string') s.begin = raw(s.begin);
