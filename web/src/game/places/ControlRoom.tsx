// The control room (SITE.controlRoom): upstairs on the hall's north side. South window into the hall, east window to
// the pad, the Earth over a glass table, four stations, the Sun on the west wall, the past flights on the north wall.
// One model with one set of baked light, both from assets/blender/control-room. Named places inside it: table_earth,
// table_top, wall_sun, wall_flights, cards_00..11, window_pad, window_hall, lead_stand, dress_angola, dress_jeddah.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BackSide, DoubleSide, ImageBitmapLoader, Mesh, MeshBasicMaterial, SRGBColorSpace, ShaderMaterial, Texture, Vector3, Vector4, type Group, type Object3D, type Scene,
} from 'three';
import { useMission } from '../../store';
import { RoomLamp } from '../core/RoomLamps';
import { camera } from '../core/camera';
import { useDirector } from '../core/director';
import { applySharedMaterials, captureRoom, loadLightMaps, look, sharedMaterial, type LightMaps } from '../look';
import { loadJson, loadModel, nodes, shadows, useLoaded } from '../look/models';
import { U } from '../look/state';

type V3 = [number, number, number];
/** Points other scenes compose with, in site metres. */
export const ROOM = {
  floor: 2.75,
  table: [6.5, 3.55, -11.5] as V3,
  /** Centre of the globe over the table; radius of the Earth on it. */
  globe: [6.5, 3.98, -11.5] as V3,
  globeR: 0.34,
  /** Wall screen, facing +x. */
  sunScreen: { center: [2.1, 4.35, -11.5] as V3, size: 1.5 },
  /** Black box wall, facing +z. */
  wall: { center: [6.4, 4.3, -14.9] as V3, size: [4.6, 1.5] as [number, number] },
};
/** Where a flight card hangs: its middle, just clear of the cork. The brass rail runs behind its top edge. */
export interface CardPlace { node: string; position: V3; size: [number, number]; normal: V3 }
/** Two rows of six, oldest first from the top left. The same places as the empties cards_00..cards_11. */
export const FLIGHT_CARDS: readonly CardPlace[] = Array.from({ length: 12 }, (_, i) => ({
  node: `cards_${String(i).padStart(2, '0')}`,
  position: [ROOM.wall.center[0] + ((i % 6) - 2.5) * 0.72, ROOM.wall.center[1] + 0.3 - Math.floor(i / 6) * 0.52, ROOM.wall.center[2] + 0.01],
  size: [0.6, 0.44],
  normal: [0, 0, 1],
}));

const MIN = new Vector3(2, 2.75, -15);
const MAX = new Vector3(11, 5.65, -8.12);
/** Where the room is captured for its reflections: standing at the table. */
const PROBE = new Vector4(7.7, 4.35, -10.3, 1);
/** Strength of the light of the Earth, the Sun screen and the monitors, as baked. */
const SCREENS = 1;
const DRESS: Record<string, string> = { angola: 'dress_angola', 'jeddah-flood': 'dress_jeddah' };
const NO_LIGHT = /glass|bulb_desk|well_light|led_|monitor_pic/;
const BASE = import.meta.env?.BASE_URL ?? '/';

interface Manifest { light?: { range?: { night: number; lamp: number; work: number } } }
interface Built { root: Group; light: LightMaps | undefined; full: Vector3; pictures: MeshBasicMaterial }
const nameOf = (m: Mesh): string => (Array.isArray(m.material) ? m.material[0]?.name : m.material.name) ?? '';

let picture: Promise<Texture> | null = null;
/** What the monitors show: drawings by assets/textures/control.py, no readings. */
const loadPictures = (): Promise<Texture> => (picture ??= new ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  .loadAsync(`${BASE}textures/monitors/color.webp`).then((b) => {
    const t = new Texture(b);
    t.colorSpace = SRGBColorSpace;
    t.flipY = false;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }));

let room: Promise<Built> | null = null;
/** Loaded once and kept; the light maps are freed when nobody is in the room and sent again at the next visit. */
export function loadControlRoom(): Promise<Built> {
  if (!room) {
    room = (async (): Promise<Built> => {
      const man = await loadJson<Manifest>('models/manifests/control.json');
      const range = man.light?.range;
      const [root, light, map] = await Promise.all([
        loadModel('models/control/room.glb'),
        range ? loadLightMaps('control', (g) => `${BASE}models/control/light/${g}.webp`, range, true).catch(() => undefined) : undefined,
        loadPictures().catch(() => null),
      ]);
      const pictures = new MeshBasicMaterial({ map, color: map ? '#ffffff' : '#0b1220' });
      root.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        const n = nameOf(m);
        if (NO_LIGHT.test(n)) m.geometry.deleteAttribute('uv1'); // these shine or reflect; they carry no baked light
        if (n === 'monitor_pic') m.material = pictures;
        if (n === 'glass_table') m.renderOrder = 1;
      });
      applySharedMaterials(root, { light });
      shadows(root, false);
      return { root, light, full: light ? light.range.clone() : new Vector3(1, 1, 1), pictures };
    })();
    room.catch(() => { room = null; });
  }
  return room;
}

/** The walls cast no shadows, so the bench lamp of the hall would shine straight through them. At dawn the low Sun must come in. */
function LampBlock(): React.JSX.Element {
  const ref = useRef<Mesh>(null);
  useFrame(() => { if (ref.current) ref.current.visible = look.now.groups.y > 0.02 && !(look.sunFrom && useDirector.getState().scene === 'launch' && look.now.groups.y < 0.35); });
  return (
    <mesh ref={ref} position={[(MIN.x + MAX.x) / 2, (MIN.y + MAX.y) / 2, (MIN.z + MAX.z) / 2]} castShadow>
      <boxGeometry args={[MAX.x - MIN.x + 0.1, MAX.y - MIN.y + 0.1, MAX.z - MIN.z + 0.1]} />
      <meshBasicMaterial colorWrite={false} depthWrite={false} side={DoubleSide} />
    </mesh>
  );
}

/** What stands outside the window while the pad itself is not on stage: the hour before dawn, the sea, one lit tower far off. */
const OUTSIDE = new ShaderMaterial({
  side: BackSide,
  uniforms: { uT: { value: 0 }, uK: { value: 1 } },
  vertexShader: 'varying vec3 vW; void main() { vW = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: /* glsl */ `
    uniform float uT, uK; varying vec3 vW;
    float h1( float x ) { return fract( sin( x * 91.7 ) * 4375.5 ); }
    float n1( float x ) { float i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( h1( i ), h1( i + 1.0 ), f ); }
    float n2( vec2 p ) { float i = floor( p.y ), f = fract( p.y ); f = f * f * ( 3.0 - 2.0 * f ); return mix( n1( p.x + i * 17.3 ), n1( p.x + i * 17.3 + 17.3 ), f ); }
    void main() {
      vec3 d = normalize( vW - cameraPosition );
      float el = d.y / max( d.x, 0.05 ), az = d.z / max( d.x, 0.05 );
      float up = max( el, 0.0 );
      float glow = exp( - az * az * 1.1 );
      vec3 c = mix( vec3( 0.150, 0.170, 0.225 ), vec3( 0.026, 0.052, 0.125 ), 1.0 - exp( - up * 4.2 ) );
      c += vec3( 0.200, 0.095, 0.042 ) * glow * exp( - up * 15.0 );
      float cloud = n2( vec2( az * 5.0 + 3.0, el * 46.0 ) ) * 0.6 + n2( vec2( az * 13.0, el * 95.0 ) ) * 0.4;
      c *= 1.0 - 0.34 * smoothstep( 0.46, 0.78, cloud ) * smoothstep( 0.02, 0.07, el ) * smoothstep( 0.42, 0.12, el );
      // the ground: dunes near, a strip of sea under the sky
      float dune = - 0.026 - 0.010 * n1( az * 3.0 + 7.0 ) - 0.004 * n1( az * 17.0 );
      vec3 sea = mix( vec3( 0.070, 0.082, 0.112 ), vec3( 0.150, 0.130, 0.120 ), glow * 0.55 );
      vec3 land = vec3( 0.016, 0.018, 0.024 ) * ( 0.8 + 0.6 * n2( vec2( az * 30.0, el * 160.0 ) ) );
      float px = fwidth( el );
      c = mix( c, sea, smoothstep( px, - px, el ) );
      c = mix( c, land, smoothstep( px, - px, el - dune ) );
      // the pad, half a kilometre off: tower, rocket in its floodlights, a red light on top
      vec2 p = vec2( az - 0.022, el - dune ) * 500.0;
      float w = fwidth( p.x ) * 0.7;
      float tower = smoothstep( w, - w, abs( p.x + 6.0 ) - 2.2 ) * step( 0.0, p.y ) * smoothstep( w, - w, p.y - 64.0 );
      float rocket = smoothstep( w, - w, abs( p.x ) - 1.9 ) * step( 0.0, p.y ) * smoothstep( w, - w, p.y - 58.0 );
      c = mix( c, vec3( 0.030, 0.034, 0.042 ) + vec3( 0.10, 0.09, 0.07 ) * ( 1.0 - p.y / 70.0 ), tower );
      c = mix( c, vec3( 0.62, 0.60, 0.55 ) * ( 0.45 + 0.75 * exp( - p.y * 0.03 ) ), rocket );
      float haze = exp( - length( ( p - vec2( 0.0, 16.0 ) ) * vec2( 1.0, 0.55 ) ) * 0.042 );
      c += vec3( 0.23, 0.22, 0.19 ) * haze * haze;
      for ( int i = 0; i < 4; i ++ ) { vec2 q = p - vec2( - 34.0 + 23.0 * float( i ), 7.0 ); float r = length( q ); c += vec3( 1.0, 0.95, 0.82 ) * ( 0.9 * exp( - r * r * 0.35 ) + 0.10 * exp( - r * 0.30 ) ); }
      float b = length( p - vec2( - 6.0, 66.0 ) );
      c += vec3( 1.0, 0.07, 0.04 ) * ( 0.8 * exp( - b * b * 0.5 ) + 0.05 * exp( - b * 0.35 ) ) * smoothstep( 0.2, 0.9, 0.5 + 0.5 * sin( uT * 2.1 ) );
      gl_FragColor = vec4( c * uK, 1.0 );
    }`,
});
function Outside(): React.JSX.Element {
  const ref = useRef<Mesh>(null);
  const scene = useThree((s) => s.scene);
  const pad = useRef<{ at: number; there: boolean }>({ at: 0, there: false });
  useFrame(({ clock }) => {
    const p = pad.current;
    if (clock.elapsedTime - p.at > 0.2) { p.at = clock.elapsedTime; p.there = Boolean(scene.getObjectByName('pad_exterior')); }
    if (ref.current) ref.current.visible = !p.there;
    OUTSIDE.uniforms.uT!.value = clock.elapsedTime;
  });
  return <mesh ref={ref} position={[11.32, 4.325, -11.6]} rotation-y={Math.PI / 2} material={OUTSIDE} raycast={() => null}><planeGeometry args={[6.2, 2.4]} /></mesh>;
}

const inside = (p: Vector3): boolean => p.z < MAX.z - 0.02 && p.z > MIN.z - 0.5 && p.x > MIN.x - 0.5 && p.x < MAX.x + 0.3 && p.y > MIN.y - 0.5;
/** While the eye is in here, shiny things see this room and not the hall; and its own screens keep their strength. */
function RoomLight({ built }: { built: Built }): null {
  const scene = useThree((s) => s.scene) as Scene;
  const here = useRef(false);
  const hall = useMemo(() => ({ probe: U.uProbe.value.clone(), min: U.uRoomMin.value.clone(), max: U.uRoomMax.value.clone() }), []);
  useEffect(() => {
    const { light, full } = built;
    const old = scene.onBeforeRender;
    // The third group is nearly off for the hall's sake. Here its light is given back; a capture takes each group at one.
    scene.onBeforeRender = (...a) => { old.apply(scene, a); if (light) light.range.z = (full.z * SCREENS) / (U.uProbe.value.w === 0 ? 1 : Math.max(U.uGroups.value.z, 2e-4)); };
    return () => { scene.onBeforeRender = old; };
  }, [built, scene]);
  const enter = (on: boolean): void => {
    here.current = on;
    const w = U.uProbe.value.w;
    U.uProbe.value.copy(on ? PROBE : hall.probe).setW(w);
    U.uRoomMin.value.copy(on ? MIN : hall.min);
    U.uRoomMax.value.copy(on ? MAX : hall.max);
    captureRoom();
  };
  useFrame(({ camera }) => { if (inside(camera.position) !== here.current) enter(!here.current); });
  useEffect(() => () => { if (here.current) enter(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { captureRoom(); }, [built]);
  return null;
}

export function ControlRoom(): React.JSX.Element {
  const built = useLoaded(loadControlRoom, 'control');
  const mission = useMission((s) => s.design.scenarioId);
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const launch = useDirector((s) => s.scene === 'launch');
  // For the capture scripts only.
  useEffect(() => { if (import.meta.env.DEV || import.meta.env.VITE_QA) Object.assign(window, { __room: { camera, gl } }); }, [gl]);
  const parts = useMemo(() => (built ? nodes(built.root) : null), [built]);
  useEffect(() => {
    if (!parts) return;
    for (const [id, n] of Object.entries(DRESS)) { const o = parts.get(n); if (o) o.visible = id === mission; }
  }, [parts, mission]);
  // At the window the glass would lay a film over the pad.
  useEffect(() => { const o = parts?.get('room__glass_pane'); if (o) o.visible = !launch; }, [parts, launch]);
  // The hall has a dark stand-in for this room behind its window; out of the way while the real one is here.
  useEffect(() => {
    let o: Object3D | undefined;
    const t = setInterval(() => { o ??= scene.getObjectByName('control_dark'); if (o) o.visible = false; }, 250);
    return () => { clearInterval(t); if (o) o.visible = true; };
  }, [scene]);
  useEffect(() => {
    if (!built?.light) return undefined;
    const { night, lamp, work } = built.light;
    return () => { for (const t of [night, lamp, work]) t.dispose(); };
  }, [built]);
  useFrame(() => { built?.pictures.color.setScalar(0.5); });
  return (
    <group name="control_room">
      {built && <primitive object={built.root} dispose={null} />}
      {built && <RoomLight built={built} />}
      {!built && <mesh position={[ROOM.table[0], ROOM.table[1], ROOM.table[2]]} material={sharedMaterial('anodised_black')}><cylinderGeometry args={[1, 1, 0.05, 48]} /></mesh>}
      <Outside />
      <LampBlock />
      {/* For what is not in the bake: the flight cards under the picture lights, and what the scenes put on the table. */}
      {!launch && [5.25, 7.55].map((x) => <RoomLamp key={x} position={[x, 5.15, -14.1]} color="#FFC58F" intensity={0.55} distance={3} />)}
      {!launch && <RoomLamp position={[8.3, 4.75, -12.3]} color="#FFC890" intensity={0.5} distance={3.2} />}
    </group>
  );
}
