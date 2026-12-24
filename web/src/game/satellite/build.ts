// Puts the models together: one body with its parts for near, one light body for far. No React here.
import {
  AdditiveBlending, BufferAttribute, Color, Group, Mesh, ShaderMaterial, Skeleton, SkinnedMesh, Sphere, Vector3,
  type Bone, type BufferGeometry, type IUniform, type Material, type MeshStandardMaterial, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FormFactor, PartSlot } from '../core/contracts';
import { applySharedMaterials, sharedMaterial } from '../look';
import { gather, nodes, plain, shadows } from '../look/models';
import { mountOf, proud, type SatManifest } from './manifest';

export interface Fitted { slot: PartSlot; id: string; scene: Group }
export interface Built {
  body: Group; own: Material[]; geos: { dispose(): void }[]; all: Map<string, Object3D>;
  /** Parts behind walls, hidden while nothing can show them. */
  inside: Group | null;
  /** Screws and springs, hidden from about a metre. */
  fine: Object3D[];
  /** Frame nodes that a fitted part replaces, with that part's slot. */
  hidden: { node: Object3D; slot: PartSlot }[];
  /** The body is open at the sides: no panels cover them. */
  bare: boolean;
}
const MOVES = /^(wing_[np]x(_inner|_outer)?|antenna_\d(_tip)?|radar_[np]z_(inner|outer)|holddown_\w+|tapes_\w+|inside)$/;
const HINGE = /^(wing_[np]x_(inner|outer)|antenna_\d(_tip)?|radar_[np]z_(inner|outer))$/;
const BLINKS = /^(holddown|tapes)_|_fine$/;
const isLed = (o: Object3D): boolean => (o as Mesh).isMesh && ((o as Mesh).material as Material).name?.startsWith('led_');
/** Loose screws, wires, chips and what sits deep inside would triple the shadow passes and change nothing you see. */
const THIN = /screw|gold|wire|chip|led_|glass|cord|kapton|connector|solder|plastic|copper|mirror|osr/;
const deep = (o: Object3D): boolean => { for (let q: Object3D | null = o; q; q = q.parent) if (/^(shown_(battery|computer|pointing|fuel)|harness)$/.test(q.name)) return true; return false; };

/** Places the wings of a panels file at the mounts of this frame. */
function placeWings(o: Object3D, m: SatManifest, ff: FormFactor): void {
  for (const [side, n] of [['px', 1], ['nx', 2]] as const) o.getObjectByName(`wing_${side}`)?.position.set(...mountOf(m, ff, 'panels', n).position);
}

export function buildNear(m: SatManifest, ff: FormFactor, frame: Group, fitted: Fitted[], opts: { apart: readonly PartSlot[]; opens: boolean; heat: IUniform<number>; hot: boolean }): Built {
  const { apart, opens, heat, hot } = opts;
  const body = new Group();
  body.name = 'satellite_body';
  body.userData.ff = ff;
  const f = frame.clone(true);
  body.add(f);
  const names = nodes(f);
  const hidden: Built['hidden'] = [];
  for (const { slot, id, scene } of fitted) {
    const o = scene.clone(true);
    o.name = `shown_${slot}`;
    o.userData.part = id;
    for (const h of m.parts[id]!.hides) { const node = names.get(h); if (node && apart.includes(slot)) hidden.push({ node, slot }); else node?.removeFromParent(); }
    if (slot === 'panels') { placeWings(o, m, ff); body.add(o); continue; }
    o.position.y += proud(m, ff, id);
    names.get(`socket_${slot}_1`)?.add(o);
  }
  const own = applySharedMaterials(body, hot ? { heat } : {});
  shadows(body, (x) => !THIN.test((x.material as Material).name ?? '') && !deep(x));
  // Lights are this satellite's own, so one can be off while another is on.
  body.traverse((o) => {
    if (!isLed(o)) return;
    const mesh = o as Mesh;
    const lamp = sharedMaterial((mesh.material as Material).name, { ao: mesh.geometry.hasAttribute('color'), heat }) as MeshStandardMaterial;
    lamp.userData.full = lamp.emissiveIntensity;
    mesh.material = lamp;
    mesh.castShadow = false;
    own.push(lamp);
  });
  const inside = new Group();
  inside.name = 'inside';
  body.add(inside);
  body.updateMatrixWorld(true);
  for (const q of ['battery', 'fuel'] as const) { const o = apart.includes(q) ? undefined : body.getObjectByName(`shown_${q}`); if (o) inside.attach(o); }
  const free = new Set<string>([...hidden.map((h) => h.node.name), ...(opens ? [...m.frames[ff].covers, ...m.wheels.nodes] : ['wheel_z'])]);
  for (const q of apart) { free.add(`shown_${q}`); for (const { slot, id } of fitted) if (slot === q) for (const s of m.parts[id]!.screws) free.add(s); }
  const geos = gather(body, (x) => free.has(x.name) || MOVES.test(x.name) || x.name.endsWith('_fine') || isLed(x));
  // Nothing is handled on its own: wings, tapes and radar need no draws per leaf.
  const joints = apart.length ? [] : bind(body, (x) => HINGE.test(x.name), (x) => BLINKS.test(x.name) || isLed(x), false);
  const all = nodes(body);
  return { body, own, geos: [...geos, ...joints], all, inside, hidden, fine: [...all].filter(([n]) => n.endsWith('_fine')).map(([, o]) => o), bare: !fitted.some((p) => p.slot === 'panels') };
}

/**
 * One draw per material for the whole body, moving wings and all: every hinge node is the bone of the pieces that hang on it.
 * `moves` names the bones, `blinks` the nodes that are switched on and off and so keep meshes of their own; without `still`
 * the pieces that never move are left as they are.
 */
export function bind(body: Object3D, moves: (o: Object3D) => boolean, blinks: (o: Object3D) => boolean, still = true): { dispose(): void }[] {
  body.updateMatrixWorld(true);
  const bones: Object3D[] = [body];
  const sets = new Map<Material, { mesh: Mesh; bone: number }[]>();
  body.traverse((o) => {
    if (o !== body && moves(o)) bones.push(o);
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    let home: Object3D = mesh;
    for (let q: Object3D | null = mesh; q && q !== body; q = q.parent) { if (blinks(q)) return; if (home === mesh && moves(q)) home = q; }
    if (!still && home === mesh) return;
    const list = sets.get(mesh.material as Material) ?? [];
    list.push({ mesh, bone: home === mesh ? 0 : bones.indexOf(home) });
    sets.set(mesh.material as Material, list);
  });
  const skeleton = new Skeleton(bones as Bone[]); // any node will do as a bone: only its matrix is read
  const made: { dispose(): void }[] = [skeleton];
  for (const [material, list] of sets) {
    const shaded = list.some((x) => x.mesh.geometry.hasAttribute('color'));
    const parts = list.map(({ mesh, bone }) => {
      const g = plain(mesh.geometry, mesh.matrixWorld, shaded);
      const n = g.getAttribute('position').count;
      const index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { index[i * 4] = bone; weight[i * 4] = 1; }
      return g.setAttribute('skinIndex', new BufferAttribute(index, 4)).setAttribute('skinWeight', new BufferAttribute(weight, 4));
    });
    const geo = mergeGeometries(parts);
    for (const x of parts) x.dispose();
    if (!geo) continue;
    const one = new SkinnedMesh(geo, material);
    one.name = `bound_${material.name}`;
    one.castShadow = list.some((x) => x.mesh.castShadow);
    one.receiveShadow = true;
    one.boundingSphere = new Sphere(new Vector3(), 0.75); // wings, radar and tapes at full reach
    for (const x of list) x.mesh.removeFromParent();
    body.add(one);
    one.bind(skeleton, body.matrixWorld);
    made.push(geo);
  }
  return made;
}

export function buildFar(m: SatManifest, ff: FormFactor, far: Group, ids: [PartSlot, string][], opts: { ghost: boolean; heat: IUniform<number>; hot: boolean }): Built {
  const body = new Group();
  body.name = 'satellite_far';
  const lib = nodes(far);
  const f = lib.get(`far_${ff}`)!.clone(true);
  body.add(f);
  for (const [slot, id] of ids) {
    if (slot === 'panels') {
      const o = (lib.get(`far_${id}_${ff}`) ?? lib.get(`far_${id}`))?.clone(true);
      if (!o) continue;
      o.traverse((x) => { x.name = x.name.replace(/^[sml]1?_(?=wing)/, ''); });
      placeWings(o, m, ff);
      body.add(o);
      continue;
    }
    const o = lib.get(`far_${id}`)?.clone(true);
    if (m.parts[id]?.hides.includes('payload_plate')) f.getObjectByName('payload_plate_far')?.removeFromParent();
    if (!o) continue;
    const q = mountOf(m, ff, slot);
    const at = new Group();
    at.position.set(...q.position);
    at.quaternion.set(...q.quaternion);
    o.position.y = proud(m, ff, id);
    at.add(o);
    body.add(at);
  }
  let own: Material[];
  if (opts.ghost) {
    // The forecast's satellite is a glow with a shape: the light model has all of it.
    const g = ghostMaterial();
    own = [g];
    body.traverse((o) => { if ((o as Mesh).isMesh) (o as Mesh).material = g; });
    shadows(body, false, false);
  } else {
    own = applySharedMaterials(body, opts.hot ? { heat: opts.heat } : {});
    shadows(body, true);
  }
  const moves = (x: Object3D): boolean => MOVES.test(x.name);
  const geos = opts.ghost ? gather(body, moves) : bind(body, moves, (x) => BLINKS.test(x.name));
  return { body, own, geos, all: nodes(body), inside: null, hidden: [], fine: [], bare: false };
}

export const ghostTime = { value: 0 };
function ghostMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uTime: ghostTime, uColor: { value: new Color('#93A6FF') } },
    vertexShader: `varying vec3 vN, vV; varying float vD;
      void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( - p.xyz ); vD = - p.z; gl_Position = projectionMatrix * p; }`,
    // Rim up close; further away the body fills in, so it never thins out to nothing.
    fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec3 vN, vV; varying float vD;
      void main() { float rim = pow( 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ), 2.2 );
        float far = smoothstep( 2.0, 60.0, vD );
        gl_FragColor = vec4( uColor * ( mix( 0.10, 0.75, far ) + rim * 1.5 ) * ( 0.94 + 0.06 * sin( uTime * 1.7 ) ), 1.0 ); }`,
  });
}

/** One part on its own, origin on its mounting face, +y out of the mount. A pair of panels gives one wing. */
export function buildLoose(m: SatManifest, id: string, scene: Group, side: 'px' | 'nx'): { object: Group; geos: BufferGeometry[]; own: Material[] } {
  const p = m.parts[id]!;
  const object = new Group();
  object.name = `loose_${id}`;
  const o = scene.clone(true);
  if (p.slot === 'panels') {
    const w = o.getObjectByName(`wing_${side}`)!;
    w.position.set(0, 0, 0);
    w.quaternion.identity();
    object.add(w);
  } else object.add(o);
  const own = applySharedMaterials(object);
  shadows(object, (x) => !/screw|wire|cord|solder/.test((x.material as Material).name ?? ''));
  const geos = gather(object, (x) => MOVES.test(x.name) || p.screws.includes(x.name));
  return { object, geos, own };
}
