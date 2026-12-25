// What hangs on the cork while no flight is being read there: working drawings without a word or a figure, and a card with
// its patch for each flight this crew has flown. Their numbers hang in the black box, not here.
import React, { useMemo } from 'react';
import { CanvasTexture, DoubleSide, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, type Texture } from 'three';
import { planSunMonths } from '../../../engineAdapter';
import { patchOf } from '../../../challenges';
import type { PastFlight } from '../../core/mission';
import { sharedMaterial } from '../../look';
import { usePicture } from '../../sky/textures';
import { useDispose } from '../build';
import { rocketSpec } from '../rocket/spec';

const WALL = [6.4, 4.3, -14.9] as const;
type Pen = CanvasRenderingContext2D;
function line(g: Pen, a: number, b: number, c: number, d: number): void { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
function ring(g: Pen, x: number, y: number, r: number): void { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }
function squared(g: Pen, w: number, h: number, c: string, s: number): void {
  g.strokeStyle = c;
  for (let i = 1; i * s < w; i++) { g.lineWidth = i % 5 ? 0.8 : 1.8; line(g, i * s, 0, i * s, h); }
  for (let i = 1; i * s < h; i++) { g.lineWidth = i % 5 ? 0.8 : 1.8; line(g, 0, i * s, w, i * s); }
}
/** A dimension line with its two strokes; no figure on it. */
function span(g: Pen, a: number, b: number, c: number, way: 'h' | 'v'): void {
  const w = g.lineWidth; g.lineWidth = 1.3;
  if (way === 'h') { line(g, a, b, c, b); line(g, a, b - 8, a, b + 8); line(g, c, b - 8, c, b + 8); } else { line(g, a, b, a, c); line(g, a - 8, b, a + 8, b); line(g, a - 8, c, a + 8, c); }
  g.lineWidth = w;
}
const DRAW: Record<string, { w: number; h: number; paper: string; draw: (g: Pen, w: number, h: number) => void }> = {
  // the satellite from three sides, white on blue
  craft: { w: 0.86, h: 0.58, paper: '#1d3d6e', draw: (g, w, h) => {
    squared(g, w, h, 'rgba(210,228,255,.10)', 26);
    g.strokeStyle = 'rgba(226,238,255,.86)'; g.lineWidth = 2.6;
    const u = h * 0.17, x = w * 0.12, y = h * 0.20, x2 = w * 0.45;
    g.strokeRect(x, y, u, u * 3);
    for (const k of [1, 2]) line(g, x, y + u * k, x + u, y + u * k);
    g.lineWidth = 1.4;
    for (const k of [0, 1, 2]) { g.strokeRect(x + u * 0.12, y + u * (k + 0.12), u * 0.76, u * 0.76); line(g, x + u * 0.5, y + u * (k + 0.12), x + u * 0.5, y + u * (k + 0.88)); }
    g.lineWidth = 2.6; g.strokeRect(x2, y, u, u * 3);
    for (const a of [x2 - u * 1.15, x2 + u * 1.15]) { g.lineWidth = 2.6; g.strokeRect(a, y, u, u * 3); g.lineWidth = 1.2; for (let k = 1; k < 6; k++) line(g, a, y + u * 0.5 * k, a + u, y + u * 0.5 * k); }
    g.lineWidth = 2.6;
    const [cx, cy] = [w * 0.84, y + u * 0.75];
    g.strokeRect(cx - u / 2, cy - u / 2, u, u);
    for (const r of [0.34, 0.25, 0.1]) ring(g, cx, cy, u * r);
    g.setLineDash([14, 6, 3, 6]); g.lineWidth = 1.2;
    for (const a of [x, x2]) line(g, a + u / 2, y - 26, a + u / 2, y + u * 3 + 26);
    line(g, cx - u, cy, cx + u, cy); line(g, cx, cy - u, cx, cy + u); g.setLineDash([]);
    span(g, x, y + u * 3 + 44, x + u, 'h'); span(g, x - 34, y, y + u * 3, 'v'); span(g, x2 - u * 1.15, y + u * 3 + 44, x2 + u * 2.15, 'h');
    g.lineWidth = 2; g.strokeRect(16, 16, w - 32, h - 32);
    const bw = w * 0.26, bh = h * 0.22; g.strokeRect(w - 16 - bw, h - 16 - bh, bw, bh);
    for (const k of [1, 2, 3]) line(g, w - 16 - bw, h - 16 - (bh * k) / 4, w - 16, h - 16 - (bh * k) / 4);
  } },
  // the two rockets at one scale, from the game's own sizes
  rockets: { w: 0.46, h: 0.66, paper: '#e4dcc8', draw: (g, w, h) => {
    squared(g, w, h, 'rgba(70,90,120,.13)', 22);
    const m = (h * 0.80) / 70, foot = h * 0.91, y = (v: number): number => foot - v * m;
    g.strokeStyle = '#2a2f3a'; g.lineWidth = 2.4;
    for (const [id, x] of [['spacex-rideshare', w * 0.36], ['electron', w * 0.72]] as const) {
      const s = rocketSpec(id), a = s.r * m, b = s.rf * m, top = s.fairing + (s.height - s.fairing) * 0.45;
      g.beginPath(); g.moveTo(x - a, y(0)); g.lineTo(x - a, y(s.fairing - s.r)); g.lineTo(x - b, y(s.fairing)); g.lineTo(x - b, y(top)); g.quadraticCurveTo(x - b * 0.8, y(s.height * 0.985), x, y(s.height));
      g.quadraticCurveTo(x + b * 0.8, y(s.height * 0.985), x + b, y(top)); g.lineTo(x + b, y(s.fairing)); g.lineTo(x + a, y(s.fairing - s.r)); g.lineTo(x + a, y(0)); g.closePath(); g.stroke();
      line(g, x - a, y(s.split), x + a, y(s.split)); line(g, x - b, y(s.fairing), x + b, y(s.fairing));
      span(g, x + b + 22, y(0), y(s.height), 'v');
    }
    g.lineWidth = 3; line(g, w * 0.1, foot, w * 0.92, foot);
  } },
  // the forecast itself, month by month, as somebody inked it on squared paper
  forecast: { w: 0.98, h: 0.52, paper: '#e9e2d0', draw: (g, w, h) => {
    squared(g, w, h, 'rgba(60,110,120,.20)', 19);
    const sun = planSunMonths() ?? [], low = h * 0.86;
    const x = (i: number): number => w * (0.07 + (0.87 * i) / 143), y = (f: number): number => h * (0.86 - ((f - 60) / 190) * 0.72);
    g.strokeStyle = '#33302a'; g.lineWidth = 2.4; line(g, x(0), h * 0.10, x(0), low); line(g, x(0), low, x(143), low);
    for (let k = 0; k <= 11; k++) line(g, x(k * 12), low, x(k * 12), h * 0.885);
    if (!sun.length) return;
    g.beginPath(); sun.forEach((m, i) => { if (i) g.lineTo(x(i), y(m.f107)); else g.moveTo(x(i), y(m.f107)); });
    g.strokeStyle = '#2b3f9c'; g.lineWidth = 4.2; g.lineJoin = 'round'; g.stroke();
    g.lineTo(x(143), low); g.lineTo(x(0), low); g.closePath(); g.save(); g.clip(); g.strokeStyle = 'rgba(43,63,156,.30)'; g.lineWidth = 1.4;
    for (let k = -h; k < w; k += 13) line(g, k, h, k + h, 0);
    g.restore();
  } },
};
/** A sheet that has hung for months: the lower corners have come forward, each its own way. */
function hung(w: number, h: number, seed: number): PlaneGeometry {
  const g = new PlaneGeometry(w, h, 16, 14);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / w, y = Math.max(0, 0.5 - p.getY(i) / h), side = Math.abs(x * 2);
    p.setZ(i, 0.004 * side ** 2 * (1 - y) + 0.030 * y ** 2.8 * side ** 1.7 * (1 + 0.7 * Math.sin(seed * 12.9) * Math.sign(x)) + 0.004 * Math.sin(x * 5 + seed) * y);
  }
  g.computeVertexNormals();
  return g;
}
let blob: CanvasTexture | null = null;
function shade(): CanvasTexture {
  if (blob) return blob;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.filter = 'blur(6px)'; g.fillStyle = '#fff'; g.fillRect(14, 14, 100, 100);
  return (blob = new CanvasTexture(c));
}
function Hung({ at, w, h, turn, seed, map, color = '#ffffff', children }: { at: [number, number]; w: number; h: number; turn: number; seed: number; map: Texture | null; color?: string; children?: React.ReactNode }): React.JSX.Element {
  const geo = useMemo(() => hung(w, h, seed), [w, h, seed]);
  const mat = useMemo(() => new MeshStandardMaterial({ map, color, roughness: 0.86, side: DoubleSide }), [map, color]);
  useDispose(geo);
  useDispose(mat);
  return (
    <group position={[WALL[0] + at[0], WALL[1] + at[1], WALL[2] + 0.0015]} rotation-z={turn}>
      <mesh position={[0.012, -0.022, -0.006]} renderOrder={1} raycast={() => null}><planeGeometry args={[w * 1.24, h * 1.24]} /><meshBasicMaterial color="#000" alphaMap={shade()} transparent opacity={0.72} depthWrite={false} /></mesh>
      <mesh geometry={geo} material={mat} />
      {[-0.46, 0.46].map((x) => <mesh key={x} position={[x * w, h * 0.47, 0.006]} material={sharedMaterial('brass')} scale={[1, 1, 0.6]}><sphereGeometry args={[0.0065, 14, 10]} /></mesh>)}
      {children}
    </group>
  );
}
function Drawing({ id, at, turn, seed }: { id: string; at: [number, number]; turn: number; seed: number }): React.JSX.Element {
  const d = DRAW[id]!;
  const map = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = Math.round(d.w * 1050); c.height = Math.round(d.h * 1050);
    const g = c.getContext('2d')!;
    g.fillStyle = d.paper; g.fillRect(0, 0, c.width, c.height);
    // handled, folded once
    let s = seed * 97;
    const r = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 70; i++) {
      const x = r() * c.width, y = r() * c.height, q = 40 + r() * 160, k = g.createRadialGradient(x, y, 0, x, y, q);
      k.addColorStop(0, r() > 0.5 ? 'rgba(255,255,255,.030)' : 'rgba(40,30,10,.035)'); k.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = k; g.fillRect(x - q, y - q, q * 2, q * 2);
    }
    d.draw(g, c.width, c.height);
    g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(c.width / 2, 0, 2, c.height); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(c.width / 2 + 2, 0, 2, c.height);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [d, seed]);
  useDispose(map);
  return <Hung at={at} w={d.w} h={d.h} turn={turn} seed={seed} map={map} />;
}
function Flown({ p, i }: { p: PastFlight; i: number }): React.JSX.Element {
  const patch = usePicture(`img/patches/${patchOf(p.challengeId ?? p.design.scenarioId)}.webp`);
  return (
    <Hung at={[0.92 + (i % 3) * 0.42, i < 3 ? 0.46 : 0.03]} w={0.29} h={0.35} turn={[0.03, -0.024, 0.014, -0.034][i % 4]!} seed={i + 21} map={null} color="#ddd3bd">
      {patch && <mesh position={[0, 0.03, 0.007]}><circleGeometry args={[0.108, 48]} /><meshStandardMaterial map={patch} transparent alphaTest={0.4} roughness={0.95} color="#d8cfbf" /></mesh>}
    </Hung>
  );
}
export function BoardPapers({ past }: { past: readonly PastFlight[] }): React.JSX.Element {
  return (
    <group name="board_papers">
      <Drawing id="forecast" at={[-1.62, 0.335]} turn={-0.012} seed={3} />
      <Drawing id="craft" at={[-0.56, 0.27]} turn={0.016} seed={8} />
      <Drawing id="rockets" at={[0.30, 0.22]} turn={-0.020} seed={5} />
      {past.slice(-6).map((p, i) => <Flown key={p.id} p={p} i={i} />)}
    </group>
  );
}
