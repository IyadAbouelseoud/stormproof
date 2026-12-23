// The hero object, the same in every scene. Origin = body centre, long axis = y, camera end = -y, wings on +x and -x,
// access side +z, cells face -z when the wings are out. Models and mounts: public/models/manifests/sat.json.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, Color, CylinderGeometry, Group, MathUtils, Mesh, Object3D, Quaternion, ShaderMaterial, TorusGeometry, Vector3,
  type IUniform, type Material, type MeshStandardMaterial, type PerspectiveCamera,
} from 'three';
import type { PartSlot, SatelliteProps } from '../core/contracts';
import { applySharedMaterials, releaseMaterial, sharedMaterial } from '../look';
import { gather, loadJson, loadModel, nodes, shadows, useLoaded } from '../look/models';
import { hingeAt } from './motion';

export const BODY_M = { '1U': [0.1, 0.1135, 0.1], '3U': [0.1, 0.3405, 0.1], '6U': [0.2263, 0.3405, 0.1] } as const;

export interface Mount { id: string; slot: PartSlot; position: [number, number, number]; quaternion: [number, number, number, number]; insert: [number, number, number]; part: string }
interface Hinge { node: string; axis: [number, number, number]; stowed: number; deployed: number; from: number; to: number }
export interface SatManifest {
  mounts: Mount[];
  hinges: Hinge[];
  wheels: { nodes: string[] };
  parts: Record<string, { file: string; slot: PartSlot; bounds?: { min: number[]; max: number[] } }>;
}
export const loadSatManifest = (): Promise<SatManifest> => loadJson<SatManifest>('models/manifests/sat.json');
const FAR_FILE = 'models/sat/sat-3u-far.glb';
/** Everything the bench needs before the first frame. */
export const preloadSatellite = (parts: SatelliteProps['parts']): Promise<void> =>
  loadSatManifest().then((m) => Promise.all([
    loadModel('models/sat/frame-3u.glb'),
    loadModel(FAR_FILE),
    ...Object.values(parts).map((id) => (id ? loadPart(m, id) : Promise.resolve(null))),
  ])).then(() => undefined);

/** Size of a tier whose own model is not built yet, against the middle one that is. A stand-in, on purpose. */
const TIER: Record<string, number> = {
  'camera-budget': 0.8, 'camera-sharp': 1.12, 'camera-radar': 1.12, 'panels-small': 0.8, 'panels-large': 1.12, 'battery-small': 0.78, 'battery-large': 1.12,
  'radio-slow': 0.9, 'radio-fast': 1.06, 'computer-basic': 0.86, 'computer-large': 1.1, 'pointing-basic': 0.86, 'pointing-precise': 1.1, 'fuel-large': 1.15,
};
export interface PartModel { scene: Group; scale: number; standIn: boolean }
export function loadPart(m: SatManifest, id: string): Promise<PartModel | null> {
  const own = m.parts[id];
  if (own) return loadModel(own.file).then((scene) => ({ scene, scale: 1, standIn: false }));
  const slot = id.split('-')[0];
  const like = Object.entries(m.parts).find(([, p]) => p.slot === slot);
  return like ? loadModel(like[1].file).then((scene) => ({ scene, scale: TIER[id] ?? 1, standIn: true })) : Promise.resolve(null);
}

/** One part on its own, origin on its mounting face, +y out of the mount: for the tray and the hand. */
export function PartObject({ id, onReady }: { id: string; onReady?: (o: Object3D) => void }): React.JSX.Element | null {
  const m = useLoaded(loadSatManifest, 'sat');
  const model = useLoaded(() => (m ? loadPart(m, id) : new Promise<PartModel | null>(() => undefined)), `${id}:${m ? 1 : 0}`);
  const made = useMemo(() => {
    if (!model) return null;
    const o = model.scene.clone(true);
    o.scale.setScalar(model.scale);
    applySharedMaterials(o);
    shadows(o, true);
    return o;
  }, [model]);
  useEffect(() => { if (made) onReady?.(made); }, [made, onReady]);
  return made && <primitive object={made} dispose={null} />;
}

// ---- the forecast's satellite ------------------------------------------------------------------
const ghostUniforms = { uTime: { value: 0 } };
function ghostMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { ...ghostUniforms, uColor: { value: new Color('#93A6FF') } },
    vertexShader: `varying vec3 vN, vV; varying float vD;
      void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( - p.xyz ); vD = - p.z; gl_Position = projectionMatrix * p; }`,
    // Rim up close; further away the body fills in, so it never thins out to nothing.
    fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec3 vN, vV; varying float vD;
      void main() { float rim = pow( 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ), 2.2 );
        float far = smoothstep( 2.0, 60.0, vD );
        gl_FragColor = vec4( uColor * ( mix( 0.10, 0.75, far ) + rim * 1.5 ) * ( 0.94 + 0.06 * sin( uTime * 1.7 ) ), 1.0 ); }`,
  });
}

// ---- frames without a model yet ----------------------------------------------------------------
/** What rides in the second half of a 6U; everything else is in the first. */
const FAR_HALF: ReadonlySet<string> = new Set(['radio', 'pointing', 'fuel']);
/** Drops the triangles that lie wholly inside `cut` (in the space of `root`) and gives those meshes their own index. */
function carve(root: Object3D, cut: (p: Vector3) => boolean, only?: RegExp): void {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const p = new Vector3();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !mesh.geometry.index || (only && !only.test((mesh.material as Material).name))) return;
    const pos = mesh.geometry.getAttribute('position');
    const m = inv.clone().multiply(mesh.matrixWorld);
    const gone = new Uint8Array(pos.count);
    let any = false;
    for (let i = 0; i < pos.count; i++) if (cut(p.fromBufferAttribute(pos, i).applyMatrix4(m))) { gone[i] = 1; any = true; }
    if (!any) return;
    const ix = mesh.geometry.index;
    const keep: number[] = [];
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
      if (!(gone[a] && gone[b] && gone[c])) keep.push(a, b, c);
    }
    const g = new BufferGeometry();
    for (const [k, v] of Object.entries(mesh.geometry.attributes)) g.setAttribute(k, v);
    g.setIndex(keep);
    mesh.geometry = g;
  });
}
/**
 * The hair-thin wires and tabs on the cells are a third of a pixel wide on the bench and broke up into dashes.
 * They go, and the cell's own shader draws its fingers and busbars, which stay whole at any distance.
 */
const CELL_WIRE = /^alu_machined$/;
const onFrame = (p: Vector3): boolean => Math.abs(p.x) < 0.0375 && (p.z < -0.0501 || (p.z > 0.0499 && p.y < -0.0719)) && (Math.abs(p.y) < 0.0402 || (Math.abs(p.y) > 0.0719 && Math.abs(p.y) < 0.1525));
const onWing = (p: Vector3): boolean => p.z > -0.0315 && p.z < 0.0395;
function dropFingers(root: Object3D): void {
  const gone: Object3D[] = [];
  root.traverse((o) => { if ((o as Mesh).isMesh && ((o as Mesh).material as Material).name === 'solar_finger') gone.push(o); });
  for (const o of gone) o.removeFromParent();
}
/**
 * One 6U body out of the one frame that is modelled: two halves with the rails between them taken away, joined by
 * shared plates on both faces and both ends, so it stands on four corner rails like a real one. The first half has
 * the access cover; the second a plain plate.
 */
function doubleFrame(frame: Object3D): Group {
  const g = new Group();
  const [x, y, z] = BODY_M['6U'];
  const off = x / 2 - 0.05;
  for (const side of [1, -1]) {
    const f = frame.clone(true);
    f.position.x = side * off;
    const drop: Object3D[] = [];
    f.traverse((o) => { const slot = /^socket_([a-z]+)_\d$/.exec(o.name)?.[1]; if (slot && FAR_HALF.has(slot) === (side === 1)) drop.push(o); });
    if (side === -1) f.getObjectByName('cover_z')?.removeFromParent();
    for (const o of drop) o.removeFromParent();
    f.position.x = 0;
    carve(f, (p) => p.x * side < -0.0408);
    f.position.x = side * off;
    g.add(f);
  }
  const w = x - 0.2;
  const add = (sx: number, sy: number, sz: number, py: number, pz: number, m: string): Mesh => {
    const b = new Mesh(new BoxGeometry(sx, sy, sz), sharedMaterial(m));
    const uv = b.geometry.getAttribute('uv'); // in metres, like the models
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(sx, sz), uv.getY(i) * Math.min(1, Math.max(sy, sz)));
    b.position.set(0, py, pz);
    g.add(b);
    return b;
  };
  const joint = w + 0.0184; // from cover edge to cover edge, over the place of the inner rails
  add(joint - 0.004, y - 0.02, z - 0.008, 0, 0, 'kapton_gold');
  const screw = new CylinderGeometry(0.0021, 0.0023, 0.0014, 12).rotateX(Math.PI / 2);
  const bolt = (sx: number, sy: number, sz: number): void => { const b = new Mesh(screw, sharedMaterial('steel_screw')); b.position.set(sx, sy, sz); g.add(b); };
  for (const s of [-1, 1]) {
    add(joint, y - 0.0126, 0.0022, 0, s * 0.0489, 'alu_brushed');
    add(joint, 0.0022, z - 0.002, s * (y / 2 - 0.0061), 0, 'alu_brushed');
    for (const e of [-1, 1]) for (let i = 0; i < 7; i++) bolt(e * (joint / 2 - 0.0045), (i - 3) * 0.0495, s * 0.0505);
  }
  // The plain side, over the second half.
  const lid = add(0.0824, 0.309, 0.0022, -0.0055, 0.0488, 'alu_brushed');
  lid.position.x = -off;
  const raised = add(0.066, 0.27, 0.001, -0.0055, 0.0503, 'alu_brushed');
  raised.position.x = -off;
  // Cells on the shared face too, and a Sun sensor in each gap between them.
  const cell = new BoxGeometry(0.036, 0.0343, 0.0006);
  const uv = cell.getAttribute('uv'); // as on the modelled cells: metres, the split at v = 1
  for (const k of [-1, 0, 1]) {
    const foil = add(0.0412, 0.0785, 0.0004, k * 0.112, -0.0502, 'kapton_gold');
    foil.position.x = 0;
    for (const h of [-1, 1]) {
      const c = new Mesh(cell.clone(), sharedMaterial('solar_cell'));
      const t = c.geometry.getAttribute('uv');
      for (let i = 0; i < t.count; i++) t.setXY(i, (uv.getX(i) - 0.5) * 0.036, 1 + (h > 0 ? uv.getY(i) : uv.getY(i) - 1) * 0.0343);
      c.position.set(0, k * 0.112 + h * 0.0179, -0.0506);
      g.add(c);
    }
  }
  for (const s of [-1, 1]) {
    add(0.024, 0.02, 0.005, s * 0.056, -0.0516, 'anodised_black');
    const eye = new Mesh(new CylinderGeometry(0.0062, 0.0062, 0.0012, 24).rotateX(Math.PI / 2), sharedMaterial('glass_lens'));
    eye.position.set(0, s * 0.056, -0.0546);
    const rim = new Mesh(new TorusGeometry(0.0068, 0.0009, 8, 28), sharedMaterial('brass'));
    rim.position.copy(eye.position);
    g.add(eye, rim);
  }
  // The second half has no part at the camera end: a plate with a navigation antenna closes it.
  const top = -(y / 2 - 0.0058);
  const shut = add(0.0834, 0.0022, 0.0834, top, 0, 'alu_brushed');
  shut.position.x = -off;
  const patch = add(0.03, 0.0045, 0.03, top - 0.003, 0, 'plastic_white');
  patch.position.x = -off;
  const foot = add(0.04, 0.0018, 0.04, top - 0.0018, 0, 'anodised_black');
  foot.position.x = -off;
  const pin = new CylinderGeometry(0.0023, 0.0023, 0.0016, 12);
  for (const e of [-1, 1]) for (const f of [-1, 1]) { const b = new Mesh(pin, sharedMaterial('steel_screw')); b.position.set(-off + e * 0.0365, top - 0.0016, f * 0.0365); g.add(b); }
  for (const e of [-1, 1]) for (let i = 0; i < 5; i++) bolt(-off + e * 0.0372, -0.0055 + (i - 2) * 0.0725, 0.0505);
  return g;
}
/** The light model for when it is small on screen: 2,700 triangles for one 3U. */
function farBody(far: Object3D, ff: '3U' | '6U'): Group {
  const g = new Group();
  g.name = 'satellite_far';
  if (ff === '3U') { g.add(far.clone(true)); return g; }
  const off = BODY_M['6U'][0] / 2 - 0.05;
  for (const [side, inner] of [[1, 'wing_nx'], [-1, 'wing_px']] as const) {
    const f = far.clone(true);
    f.position.x = side * off;
    f.getObjectByName(inner)?.removeFromParent();
    g.add(f);
  }
  return g;
}
function standInFrame(ff: '1U'): Group {
  const [x, y, z] = BODY_M[ff];
  const g = new Group();
  const box = (w: number, h: number, d: number, px: number, py: number, pz: number, m: string): void => {
    const b = new Mesh(new BoxGeometry(w, h, d), sharedMaterial(m));
    const uv = b.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(w, d), uv.getY(i) * Math.max(h, d));
    b.position.set(px, py, pz);
    g.add(b);
  };
  const r = 0.0085;
  box(x - r * 2, y - 0.013, z - 0.004, 0, 0, 0, 'alu_brushed');
  box(x - 0.004, y - 0.013, z - r * 2, 0, 0, 0, 'alu_brushed');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(r, y, r, sx * (x / 2 - r / 2), 0, sz * (z / 2 - r / 2), 'anodised_black');
  box(0.078, 0.078, 0.002, 0, 0, -(z / 2 - 0.0012), 'solar_cell');
  return g;
}

/** Metres at which the light model takes over, for a 40 degree lens; it gives back a little closer so it never flickers. */
const FAR_AT = 4;
const HOLDS = ['holddown_px', 'holddown_nx'];
/** Inside the body, behind its walls. */
const deep = (o: Object3D): boolean => { for (let q: Object3D | null = o; q; q = q.parent) if (/^shown_(battery|computer|pointing)$/.test(q.name)) return true; return false; };
/** Rate-independent approach; three time constants reach 95 %. */
const near = (a: number, b: number, rate: number, dt: number): number => a + (b - a) * (1 - Math.exp(-rate * dt));

export interface SatelliteExtra {
  /** Called when a different model set is in place, with every named node. */
  onNodes?: (n: Map<string, Object3D>, m: SatManifest) => void;
  /** Moves the hinges every frame without a render; wins over `deploy`. */
  drive?: { current: number };
  /** Slots whose part is shown, hidden or handled on its own (`shown_<slot>` in the nodes). The rest is gathered into few draws. */
  apart?: readonly PartSlot[];
  /** Whether the tape antennas unroll with the wings. On a bench they would go into the fixture under them. */
  tapes?: boolean;
}

export function Satellite({ formFactor, parts, deploy = 0, power = 'off', heat = 0, open = false, ghost = false, onNodes, drive, apart, tapes = true }: SatelliteProps & SatelliteExtra): React.JSX.Element {
  const m = useLoaded(loadSatManifest, 'sat');
  const wanted = Object.entries(parts).filter((e): e is [PartSlot, string] => Boolean(e[1])).sort();
  const key = `${formFactor}|${wanted.map((e) => e[1]).join()}|${m ? 1 : 0}`;
  const fresh = useLoaded(() => {
    if (!m) return new Promise<null>(() => undefined);
    return Promise.all([
      formFactor !== '1U' ? loadModel('models/sat/frame-3u.glb') : Promise.resolve(null),
      Promise.all(wanted.map(([slot, id]) => loadPart(m, id).then((p) => ({ slot, id, p })))),
      formFactor !== '1U' ? loadModel(FAR_FILE).catch(() => null) : Promise.resolve(null),
    ]).then(([frame, fitted, far]) => ({ frame, fitted, far, ff: formFactor }));
  }, key);
  // Changing a part keeps the old satellite on the bench until the new one is ready.
  const held = useRef(fresh);
  if (fresh) held.current = fresh;
  const set = held.current;

  const heatU = useRef<IUniform<number>>({ value: 0 }).current;
  const hot = heat > 0.001;
  const built = useMemo(() => {
    if (!m || !set) return null;
    const { frame, fitted, far, ff } = set;
    const small = far && ff !== '1U' ? farBody(far, ff) : null;
    if (ghost && small) {
      // The forecast's satellite is a glow with a shape: the light model has all of it.
      const g = ghostMaterial();
      small.traverse((o) => { if ((o as Mesh).isMesh) (o as Mesh).material = g; });
      shadows(small, false, false);
      return { body: small, small: null, smallNodes: null, inside: null, own: [g] as Material[], geos: gather(small, (x) => HINGED.test(x.name)), all: nodes(small) };
    }
    const body = new Group();
    body.name = 'satellite_body';
    const bare = frame?.clone(true) ?? null;
    if (bare) { dropFingers(bare); carve(bare, onFrame, CELL_WIRE); }
    const f = !bare ? standInFrame('1U') : ff === '6U' ? doubleFrame(bare) : bare;
    body.add(f);
    const names = nodes(f);
    const [bx, by] = BODY_M[ff];
    for (const { slot, p } of fitted) {
      if (!p) continue;
      const o = p.scene.clone(true);
      o.name = `shown_${slot}`;
      if (slot === 'panels') {
        dropFingers(o);
        carve(o, onWing, CELL_WIRE);
        // The pair sits on the body, not on a mount; other frames get it moved out or cut down to their size.
        if (ff === '1U') o.scale.set(1, 1 / 3, 1);
        else if (ff === '6U') { for (const s of ['px', 'nx']) for (const n of [`wing_${s}`, `holddown_${s}`]) { const w = o.getObjectByName(n); if (w) w.position.x += (s === 'px' ? 1 : -1) * (bx / 2 - 0.05); } }
        o.scale.multiplyScalar(p.scale);
        body.add(o);
        continue;
      }
      o.scale.setScalar(p.scale);
      const mount = names.get(`socket_${slot}_1`);
      if (mount) { mount.add(o); continue; }
      const d = m.mounts.find((q) => q.slot === slot);
      if (!d) continue;
      const own = new Group();
      own.name = d.id;
      own.position.set(...d.position);
      if (Math.abs(d.position[1]) > 0.12) own.position.y = Math.sign(d.position[1]) * (by / 2 - 0.0066);
      else own.position.y *= 0.3;
      own.quaternion.set(...d.quaternion);
      own.add(o);
      body.add(own);
    }
    let own: Material[] = [];
    if (ghost) {
      const g = ghostMaterial();
      own = [g];
      body.traverse((o) => { if ((o as Mesh).isMesh) (o as Mesh).material = g; });
      shadows(body, false, false);
    } else {
      own = applySharedMaterials(body, hot ? { heat: heatU } : {});
      // Loose screws, wires, chips and what sits deep inside would triple the shadow passes and change nothing you see.
      shadows(body, (x) => !/screw|gold|wire|chip|led_|glass|cord|kapton|connector|solder|plastic/.test((x.material as Material).name ?? '') && !deep(x));
      // Lights are this satellite's own, so one can be off while another is on.
      body.traverse((o) => {
        const mesh = o as Mesh;
        const mat = mesh.material as Material | undefined;
        if (mesh.isMesh && mat && !Array.isArray(mat) && mat.name.startsWith('led_')) {
          const lamp = sharedMaterial(mat.name, { ao: mesh.geometry.hasAttribute('color'), heat: heatU }) as MeshStandardMaterial;
          lamp.userData.full = lamp.emissiveIntensity;
          mesh.material = lamp;
          mesh.castShadow = false;
          own.push(lamp);
        }
      });
    }
    // Battery and fuel sit where nothing shows them until the cover is off or the wings are out.
    const inside = new Group();
    inside.name = 'inside';
    body.add(inside);
    body.updateMatrixWorld(true);
    for (const q of ['battery', 'fuel'] as const) {
      const o = apart?.includes(q) ? undefined : body.getObjectByName(`shown_${q}`);
      if (o) inside.attach(o);
    }
    const free = new Set(['inside', ...HOLDS, ...m.hinges.map((h) => h.node), ...m.wheels.nodes, 'cover_z', 'screw_1', 'screw_2', 'screw_3', 'screw_4', ...(apart ?? []).map((q) => `shown_${q}`)]);
    const geos = ghost ? [] : gather(body, (x) => free.has(x.name) || (x as Mesh).isMesh && ((x as Mesh).material as Material).name?.startsWith('led_'));
    const all = nodes(body);
    if (small) {
      own.push(...applySharedMaterials(small, hot ? { heat: heatU } : {}));
      shadows(small, true);
      geos.push(...gather(small, (x) => HINGED.test(x.name)));
      small.visible = false;
    }
    return { body, small, smallNodes: small && nodes(small), inside, own, geos, all };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, set, ghost, hot]);
  useEffect(() => {
    if (!built) return undefined;
    if (m) onNodes?.(built.all, m);
    return () => { for (const x of built.own) releaseMaterial(x); for (const g of built.geos) g.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built]);

  const lit = useRef(0);
  const wheel = useRef(0);
  const cover = useRef(open ? 1 : 0);
  // The closed pose of every moving node, kept for as long as the node lives. Never clear it: on a slow page an effect runs
  // after the first frame has moved the hinges, and the open pose would be taken for the closed one.
  const base = useRef(new WeakMap<Object3D, { p: Vector3; q: Quaternion }>());
  useFrame((state, raw) => {
    if (!built || !m) return;
    const dt = Math.min(raw, 0.1);
    heatU.value = heat;
    if (ghost) ghostUniforms.uTime.value = state.clock.elapsedTime;
    const rest = (n: Object3D): { p: Vector3; q: Quaternion } => {
      let r = base.current.get(n);
      if (!r) { r = { p: n.position.clone(), q: n.quaternion.clone() }; base.current.set(n, r); }
      return r;
    };
    const out = drive ? drive.current : deploy;
    const { small } = built;
    const cam = state.camera as PerspectiveCamera;
    const d = built.body.parent!.getWorldPosition(axis).distanceTo(cam.position) * (cam.isPerspectiveCamera ? Math.tan(MathUtils.degToRad(cam.fov / 2)) / 0.364 : 1);
    if (small) { small.visible = d > (small.visible ? FAR_AT * 0.92 : FAR_AT); built.body.visible = !small.visible; }
    // The cords that hold the wings are cut as they open.
    for (const id of HOLDS) { const n = built.all.get(id); if (n) n.visible = out < 0.004; }
    if (built.inside) built.inside.visible = open || cover.current > 0.01 || out > 0.001;
    for (const h of m.hinges) for (const n of [built.all.get(h.node), built.smallNodes?.get(h.node)]) {
      if (!n) continue;
      const late = h.node.includes('_nx_') || h.node.startsWith('antenna_2') ? 1 : 0;
      const a = MathUtils.degToRad(h.stowed + (h.deployed - h.stowed) * hingeAt(tapes || !h.node.startsWith('antenna') ? out : 0, h.from, h.to, late));
      n.quaternion.copy(rest(n).q).multiply(turn.setFromAxisAngle(axis.set(...h.axis), a));
    }
    // LEDs: steady when on, a slow single blink in safe mode.
    const t = state.clock.elapsedTime;
    const want = power === 'on' ? 1 : power === 'safe' ? (t % 1.6 < 0.16 ? 1 : 0.06) : 0;
    lit.current = near(lit.current, want, 26, dt);
    for (const x of built.own) if (x.name.startsWith('led_')) {
      const beat = x.name === 'led_blue' && power === 'on' ? 0.35 + 0.65 * Number(t % 2.2 < 0.12 || (t % 2.2 > 0.24 && t % 2.2 < 0.36)) : 1;
      (x as MeshStandardMaterial).emissiveIntensity = (x.userData.full as number) * lit.current * beat;
    }
    wheel.current = near(wheel.current, power === 'on' ? 48 : power === 'safe' ? 8 : 0, power === 'off' ? 0.5 : 0.9, dt);
    if (wheel.current > 0.01) for (const id of m.wheels.nodes) built.all.get(id)?.rotateY(wheel.current * dt);
    const c = built.all.get('cover_z');
    if (c) {
      cover.current = near(cover.current, open ? 1 : 0, 6, dt);
      const k = cover.current;
      c.visible = k < 0.985;
      c.position.copy(rest(c).p);
      c.position.z += 0.16 * k * k + 0.02 * Math.min(1, k * 3);
      c.position.y -= 0.1 * k * k;
    }
  });

  const [x, y, z] = BODY_M[formFactor];
  if (built) return <group name="satellite"><primitive object={built.body} dispose={null} />{built.small && <primitive object={built.small} dispose={null} />}</group>;
  return (
    <group name="satellite">
      <mesh material={sharedMaterial('alu_brushed')} castShadow><boxGeometry args={[x, y, z]} /></mesh>
    </group>
  );
}
const HINGED = /^wing_[np]x(_inner|_outer)?$/;
const turn = new Quaternion();
const axis = new Vector3();
