// Paper with real words. A sheet is a mesh pinned to a board; its words are HTML laid on it by the same
// projection the camera uses, so they sit on the paper like print and are still text: sharp at any size,
// selectable, right to left, read by a screen reader, reached with Tab. The words decide the size: a <Sheet>
// has a fixed width in layout pixels, its measured height becomes the height of the <Paper>.
//   World: <PaperSync /> once, and a <Paper id> for each sheet.   Hud: a <Sheet id> with the words.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { CanvasTexture, Matrix4, PlaneGeometry, Vector4, type Group, type Mesh, type PerspectiveCamera, type Vector3Tuple } from 'three';
import { create } from 'zustand';
import { audio } from '../audio';
import { camera, damp, useInset } from '../core/camera';
import type { CameraPose } from '../core/contracts';
import { reducedMotion } from '../core/settings';
import { sharedMaterial } from '../look';
import { usePicture } from '../sky/textures';
import './paper.css';

interface PaperState {
  /** Height of the words in layout pixels. */
  px: Record<string, number>;
  /** Width over height of a print's picture, once it is known. */
  aspect: Record<string, number>;
  /** The sheet under the pointer or the focus. */
  hot: string | null;
}
export const usePapers = create<PaperState>(() => ({ px: {}, aspect: {}, hot: null }));
/** White border round a print, in layout pixels. */
export const BORDER = 12;

interface Words { el: HTMLElement; layout: number }
interface Anchor { group: Group; w: number; /** Share of the sheet that has unfolded. */ open: number }
const words = new Map<string, Words>();
const anchors = new Map<string, Anchor>();

// ---- the board as a place -----------------------------------------------------------------------
export interface BoardFrame { center: Vector3Tuple; /** Unit vectors in the site's axes. */ right: Vector3Tuple; normal: Vector3Tuple }
/** Metres on the board, from its centre. */
export interface Rect { x: number; y: number; w: number; h: number }
/** Screen pixels to a metre of board when a rectangle fills the free part of the window. */
export function scaleOf(r: Rect): number {
  const i = useInset.getState();
  return Math.min((window.innerWidth * (1 - i.left - i.right)) / r.w, (window.innerHeight * (1 - i.top - i.bottom)) / r.h);
}
/** A camera pose that shows a rectangle of the board whole, a little from one side so it is a place and not a page. */
export function poseOn(b: BoardFrame, r: Rect, side = 0.1): CameraPose {
  const d = Math.max(0.9, r.h * 1.55);
  const at = (k: 0 | 1 | 2): number => b.center[k] + b.right[k] * r.x + (k === 1 ? r.y : 0);
  const target: Vector3Tuple = [at(0), at(1), at(2)];
  const position = target.map((v, k) => v + b.normal[k]! * d + b.right[k]! * d * side + (k === 1 ? 0.03 * d : 0)) as Vector3Tuple;
  return { position, target, fov: (Math.atan(r.h / 2 / d) * 360) / Math.PI, keep: r.w / 2, look: { yaw: 0.22, pitch: 0.1 } };
}

// ---- 3D -----------------------------------------------------------------------------------------
let blob: CanvasTexture | null = null;
/** One soft shadow for every sheet: the picture lamps cast none. */
function shadowTexture(): CanvasTexture {
  if (blob) return blob;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 128);
  g.filter = 'blur(7px)';
  g.fillStyle = '#fff';
  g.fillRect(16, 16, 96, 96);
  blob = new CanvasTexture(c);
  return blob;
}
/** A unit sheet hanging from its top edge, the lower corners lifting a little from the wall. */
function sheetGeometry(seed: number, curl: number): PlaneGeometry {
  const g = new PlaneGeometry(1, 1, 8, 10);
  const p = g.getAttribute('position');
  const lean = Math.sin(seed * 12.9) * 0.5;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i) - 0.5;
    const down = -y;
    p.setXYZ(i, x, y, curl * down ** 2.4 * (0.004 + 0.008 * Math.abs(x * 2) ** 2 * (1 + lean * Math.sign(x))));
  }
  g.computeVertexNormals();
  return g;
}
/** Clear of the heads of the brass pins that are in the cork already. */
const PAPER_Z = 0.0075;
/** Words are set this much larger and brought back by the projection: a browser draws text in perspective at its own size and then stretches it. */
const FINE = 2;

export interface PaperProps {
  id: string;
  /** Width in metres. */
  w: number;
  /** The same width in layout pixels: must match its <Sheet>. */
  layout: number;
  /** Where the pin goes in: centre of the top edge, metres on the board. */
  at: [number, number];
  /** Radians. Straightens when the sheet is taken up. */
  turn?: number;
  /** How far it is lifted from the board, metres. */
  lift?: number;
  /** Lies on top of its neighbours. */
  over?: number;
  photo?: string | null;
  tint?: 'paper' | 'paper_blue';
  pin?: boolean;
  /** Height in layout pixels until the words are there. */
  guess?: number;
  shown?: boolean;
  /** Seconds before it is pinned up, for a wall that fills while you watch. */
  after?: number;
  onClick?: () => void;
}
export function Paper({ id, w, layout, at, turn = 0, lift = 0, over = 0, photo, tint = 'paper', pin = true, guess = 200, shown = true, after, onClick }: PaperProps): React.JSX.Element {
  const group = useRef<Group>(null);
  const sheet = useRef<Mesh>(null);
  const shade = useRef<Mesh>(null);
  const picture = useRef<Mesh>(null);
  const hot = usePapers((s) => s.hot === id);
  const px = usePapers((s) => s.px[id]);
  const seed = useMemo(() => [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 997, [id]);
  const geometry = useMemo(() => sheetGeometry(seed, photo === undefined ? 1 : 0.1), [seed, photo === undefined]) // eslint-disable-line react-hooks/exhaustive-deps;
  useEffect(() => () => geometry.dispose(), [geometry]);
  const tex = usePicture(photo);
  const k = w / layout;
  const goal = (px ?? guess) * k;
  const state = useRef({ h: goal, z: after === undefined ? 0 : 0.35, wait: after ?? 0, up: after === undefined ? 1 : 0 });
  useEffect(() => {
    const image = tex?.image as { width: number; height: number } | undefined;
    if (image?.width) usePapers.setState((s) => ({ aspect: { ...s.aspect, [id]: image.width / image.height } }));
  }, [tex, id]);
  const aspect = usePapers((s) => s.aspect[id]) ?? 1;
  useEffect(() => {
    const g = group.current!;
    const a: Anchor = { group: g, w, open: 1 };
    anchors.set(id, a);
    return () => { if (anchors.get(id) === a) anchors.delete(id); };
  }, [id, w]);
  useFrame((_, raw) => {
    const g = group.current;
    const a = anchors.get(id);
    if (!g || !a) return;
    const dt = Math.min(raw, 0.1);
    const calm = reducedMotion();
    const s = state.current;
    if (s.wait > 0) { s.wait -= dt; if (s.wait > 0 && !calm) { g.visible = false; return; } s.wait = 0; audio.play('board.pin'); }
    s.up = calm ? 1 : damp(s.up, 1, 11, dt);
    s.h = calm ? goal : damp(s.h, goal, 9, dt);
    s.z = calm ? lift : damp(s.z, lift + (hot ? 0.012 : 0), 9, dt);
    g.visible = shown;
    g.position.set(at[0], at[1], PAPER_Z + over + s.z);
    g.rotation.z = calm ? turn : damp(g.rotation.z, lift > 0.02 || hot ? turn * 0.25 : turn, 8, dt);
    a.open = Math.min(1, s.h / goal);
    sheet.current?.scale.set(w, s.h, 1);
    const spread = 1.31 + s.z * 1.2;
    shade.current?.scale.set(w * spread, s.h * spread, 1);
    shade.current?.position.set(0.004, -s.h / 2 - 0.006 - s.z * 0.35, -s.z - over * 0.6 - 0.0015);
    if (picture.current) picture.current.visible = s.h > (w - 2 * BORDER * k) / aspect;
  });
  const pw = w - 2 * BORDER * k;
  const ph = pw / aspect;
  return (
    <group
      ref={group} position={[at[0], at[1], PAPER_Z + over]} rotation-z={turn} name={`paper_${id}`}
      onClick={onClick && ((e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onClick(); })}
    >
      <mesh ref={shade} renderOrder={1}><planeGeometry /><meshBasicMaterial color="#000" alphaMap={shadowTexture()} transparent opacity={0.6} depthWrite={false} /></mesh>
      <mesh ref={sheet} geometry={geometry} material={sharedMaterial(tint)} receiveShadow />
      {photo !== undefined && (
        <mesh ref={picture} position={[0, -BORDER * k - ph / 2, 0.0022]}>
          <planeGeometry args={[pw, ph]} />
          {tex ? <meshStandardMaterial key="p" map={tex} roughness={0.42} /> : <meshStandardMaterial key="n" color="#5b5a55" roughness={0.6} />}
        </mesh>
      )}
      {pin && (
        <group position={[0, -0.014, 0.004]}>
          <mesh position={[0, 0, 0.007]} material={sharedMaterial('brass')} scale={[1, 1, 0.55]}><sphereGeometry args={[0.0085, 20, 14]} /></mesh>
          <mesh position={[0, 0, 0.002]} rotation-x={Math.PI / 2} material={sharedMaterial('brass')}><cylinderGeometry args={[0.0035, 0.0035, 0.006, 12]} /></mesh>
        </group>
      )}
    </group>
  );
}

const vp = new Matrix4();
const m4 = new Matrix4();
const O = new Vector4();
const U = new Vector4();
const V = new Vector4();
const n5 = (x: number): string => (Math.abs(x) < 1e-9 ? '0' : x.toPrecision(7));
/** Runs after the picture is drawn, so the words use the very camera of this frame. */
export function PaperSync(): null {
  useFrame(({ camera: cam, size }) => {
    if (!words.size) return;
    vp.multiplyMatrices((cam as PerspectiveCamera).projectionMatrix, cam.matrixWorldInverse);
    for (const [id, { el, layout }] of words) {
      const a = anchors.get(id);
      let on = Boolean(a?.group.visible) && el.dataset.covered !== 'true';
      if (a && on) {
        const k = a.w / layout / FINE;
        m4.multiplyMatrices(vp, a.group.matrixWorld);
        O.set(-a.w / 2, 0, 0.003, 1).applyMatrix4(m4);
        U.set(k, 0, 0, 0).applyMatrix4(m4);
        V.set(0, -k, 0, 0).applyMatrix4(m4);
        const h = (usePapers.getState().px[id] ?? 0) * FINE;
        const wide = layout * FINE;
        const row = (p: Vector4): [number, number, number] => [((p.x + p.w) / 2) * size.width, ((p.w - p.y) / 2) * size.height, p.w];
        const [ox, oy, ow] = row(O);
        const [ux, uy, uw] = row(U);
        const [vx, vy, vw] = row(V);
        const ends = [[0, 0], [wide, 0], [0, h], [wide, h]].map(([x, y]) => { const q = ow + uw * x! + vw * y!; return [(ox + ux * x! + vx * y!) / q, (oy + uy * x! + vy * y!) / q, q] as const; });
        on = ends.every((e) => e[2] > 0.02);
        if (on) {
          const xs = ends.map((e) => e[0]);
          const ys = ends.map((e) => e[1]);
          on = Math.max(...xs) > 24 && Math.min(...xs) < size.width - 24 && Math.max(...ys) > 24 && Math.min(...ys) < size.height - 24;
          el.style.transform = `matrix3d(${[ux / ow, uy / ow, 0, uw / ow, vx / ow, vy / ow, 0, vw / ow, 0, 0, 1, 0, ox / ow, oy / ow, 0, 1].map(n5).join()})`;
          el.style.clipPath = a.open < 0.995 ? `inset(0 0 ${((1 - a.open) * 100).toFixed(1)}% 0)` : '';
        }
      }
      if ((el.dataset.on === 'true') !== on) el.dataset.on = String(on);
    }
  }, 2);
  return null;
}

// ---- HTML ---------------------------------------------------------------------------------------
export interface SheetProps {
  id: string;
  layout: number;
  children?: React.ReactNode;
  className?: string;
  /** The whole sheet is one button. */
  onPick?: () => void;
  pickLabel?: string;
  pickId?: string;
  autoFocus?: boolean;
  /** Keep a place at the top for the print's picture; its words for a screen reader. */
  photo?: string;
  /** Longest it may be in layout pixels; the rest scrolls. */
  max?: number;
  testId?: string;
  /** Another sheet lies on it: its words are not drawn. */
  covered?: boolean;
}
export function Sheet({ id, layout, covered, children, className, onPick, pickLabel, pickId, autoFocus, photo, max, testId }: SheetProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const aspect = usePapers((s) => s.aspect[id]) ?? 1;
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current!;
    const mine: Words = { el, layout };
    words.set(id, mine);
    const measure = (): void => {
      const h = Math.round(el.offsetHeight / FINE);
      if (h && usePapers.getState().px[id] !== h) usePapers.setState((s) => ({ px: { ...s.px, [id]: h } }));
      const body = el.querySelector('.sp-paper__body');
      if (body) setScrolls(body.scrollHeight > body.clientHeight + 3);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { ro.disconnect(); if (words.get(id) === mine) words.delete(id); };
  }, [id, layout]);
  const heat = (on: boolean) => (): void => { if (onPick) usePapers.setState((s) => ({ hot: on ? id : s.hot === id ? null : s.hot })); };
  useEffect(() => () => usePapers.setState((s) => (s.hot === id ? { hot: null } : s)), [id]);
  return (
    <div
      ref={ref} className={`sp-paper ${className ?? ''}`} style={{ width: layout * FINE }} data-covered={covered || undefined} data-on="false" data-testid={testId}
      onPointerEnter={heat(true)} onPointerLeave={heat(false)} onFocus={heat(true)} onBlur={heat(false)}
    >
      <div className="sp-paper__in" style={{ width: layout, zoom: FINE }}>
      {photo !== undefined && <div role="img" aria-label={photo} style={{ margin: `${BORDER}px ${BORDER}px 0`, height: (layout - 2 * BORDER) / aspect }} />}
      <div className="sp-paper__body" style={max ? { maxHeight: max } : undefined} data-more={scrolls || undefined} tabIndex={scrolls ? 0 : undefined}>{children}</div>
      </div>
      {onPick && <button type="button" className="sp-paper__hit" aria-label={pickLabel} data-testid={pickId} data-autofocus={autoFocus || undefined} onClick={() => { audio.play('ui.page'); onPick(); }} />}
    </div>
  );
}

/** Keys along the foot of a board. Tells the camera what is left free above it. */
export function BoardFoot({ children, label }: { children: React.ReactNode; label?: string }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = (): void => {
      const h = window.innerHeight;
      const r = el.getBoundingClientRect();
      const next = { left: 0, right: 0, top: (h < 520 ? 52 : 66) / h, bottom: Math.min(0.5, (h - r.top + 8) / h) };
      const was = useInset.getState();
      if (Math.abs(was.bottom - next.bottom) + Math.abs(was.top - next.top) > 0.002) useInset.setState(next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); useInset.setState({ left: 0, right: 0, top: 0, bottom: 0 }); };
  }, []);
  return <div ref={ref} className="sp-boardfoot" role="group" aria-label={label}>{children}</div>;
}
/** Goes to a part of the board, and again when the window or the keys change what fits. */
export function useBoardView(pick: () => CameraPose, deps: readonly unknown[], seconds = 1.1): void {
  const first = useRef(true);
  useEffect(() => {
    void camera.to(pick(), { seconds: first.current ? 0.9 : seconds, ease: 'inOut' });
    first.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
/** The free part of the window, rounded so that a pixel more or less does not move the camera. */
export function useRoom(): string {
  const i = useInset();
  const [win, setWin] = useState(() => [window.innerWidth, window.innerHeight]);
  useEffect(() => { const f = (): void => setWin([window.innerWidth, window.innerHeight]); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return `${win.join('x')}:${i.top.toFixed(2)}:${i.bottom.toFixed(2)}`;
}
