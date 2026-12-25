// The control room (SITE.controlRoom): upstairs on the hall's north side. South window into the hall, east window to
// the pad, the Earth over a glass table, four stations, the Sun on the west wall, the past flights on the north wall.
// One model with one set of baked light, both from assets/blender/control-room. Named places inside it: table_earth,
// table_top, wall_sun, wall_flights, cards_00..11, window_pad, window_hall, lead_stand, dress_angola, dress_jeddah.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BackSide, DoubleSide, ImageBitmapLoader, Mesh, SRGBColorSpace, ShaderMaterial, Texture, Vector3, Vector4, type Group, type Material, type Object3D, type Scene,
} from 'three';
import { useMission } from '../../store';
import { RoomLamp } from '../core/RoomLamps';
import { camera } from '../core/camera';
import { useDirector } from '../core/director';
import { reducedMotion } from '../core/settings';
import { applySharedMaterials, captureRoom, loadLightMaps, look, sharedMaterial, type LightMaps } from '../look';
import { loadJson, loadModel, nodes, shadows, useLoaded } from '../look/models';
import { U } from '../look/state';
import { dressingOf, placeOf } from '../core/dressing';
import { useSettings } from '../state/settingsStore';
import { RoomLife, bulbs } from './room/Life';
import { tableGlass } from './room/globe';
import { screens } from './room/screens';
import { LAMP_AT, R as ROOM_U } from './room/seen';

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
interface Built { root: Group; light: LightMaps | undefined; full: Vector3 }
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

/** Marks of use drawn over the baked light, in the room's own metres: a bake holds soft light, not a scratch or a grain of cork. */
const WEAR: Record<string, string> = {
  // Steel cupboards along the north wall: hands round the pulls, shoes along the foot, chips at the door edges, a few long scratches.
  desk_putty: `
    float big = wFbm(p.xy * 3.1 + p.z * 2.3), fine = wFbm(p.xy * vec2(34.0, 9.0) + p.z * 11.0);
    diffuseColor.rgb *= 0.86 + 0.26 * big;
    roughnessFactor = clamp(roughnessFactor * (0.62 + 0.55 * fine + 0.25 * big), 0.2, 1.0);
    if (p.z < -14.3 && p.y < 3.46 && p.x > 4.5 && p.x < 8.32) {
      float h = p.y - 2.75, cell = (p.x - 4.505) / 0.95, own = wHash(vec2(floor(cell * 2.0), 3.0));
      float x = (fract(cell) - 0.5) * 0.95, seam = min(abs(x), 0.4725 - abs(x));
      diffuseColor.rgb *= 0.90 + 0.16 * own;
      float shoe = smoothstep(0.24, 0.04, h) * smoothstep(0.42, 0.75, wFbm(vec2(p.x * 7.0, h * 46.0)));
      float hand = exp(-pow((abs(x) - 0.075) / 0.050, 2.0) - pow((h - 0.40) / 0.105, 2.0)) * (0.55 + 0.7 * wFbm(p.xy * 22.0));
      diffuseColor.rgb *= 1.0 - 0.50 * shoe - 0.34 * hand;
      diffuseColor.rgb *= 1.0 - 0.38 * smoothstep(0.016, 0.004, seam) - 0.16 * smoothstep(0.07, 0.0, seam) * big;
      roughnessFactor = mix(roughnessFactor, 0.24, 0.7 * hand);
      float chip = step(0.70, wFbm(p.xy * vec2(95.0, 62.0))) * smoothstep(0.030, 0.008, min(seam, abs(h - 0.065)));
      float line = abs(h - 0.22 - 0.30 * own - x * (own - 0.5) * 0.7 - 0.004 * wFbm(p.xy * 30.0));
      float scratch = smoothstep(0.0016, 0.0004, line) * step(0.52, wFbm(vec2(p.x * 9.0, own * 20.0)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.14), 0.75 * chip);
      diffuseColor.rgb *= 1.0 + 0.55 * scratch;
    }`,
  // Agglomerated cork: grains of bark in every brown, three panels butted together, paler where sheets never hung.
  cork_board: `
    diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.21, 0.72, 0.07))), diffuseColor.rgb, 0.72) * vec3(0.70, 0.72, 0.76);
    vec2 q = p.xy; vec3 grain = wCell(q * 105.0); vec3 lump = wCell(q * 38.0 + 7.0);
    float big = wFbm(q * 1.7 + 3.0);
    diffuseColor.rgb *= mix(0.74, 1.20, grain.x) * mix(0.93, 1.06, lump.x);
    diffuseColor.rgb *= mix(vec3(1.06, 0.98, 0.88), vec3(0.92, 1.0, 1.08), big);
    diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.10, 0.02, grain.y) * step(0.5, lump.x) - 0.50 * step(0.94, grain.z) * smoothstep(0.02, 0.14, grain.y) * (0.6 + 0.4 * lump.z);
    float joint = abs(fract((q.x - 4.1) / 1.5333 + 0.5) - 0.5) * 1.5333;
    diffuseColor.rgb *= (1.0 - 0.6 * smoothstep(0.0022, 0.0008, joint)) * (0.93 + 0.10 * wHash(vec2(floor((q.x - 4.1) / 1.5333), 9.0)));
    float edge = min(min(q.x - 4.1, 8.7 - q.x), min(q.y - 3.55, 5.05 - q.y));
    diffuseColor.rgb *= 1.0 - 0.28 * exp(-max(edge, 0.0) / 0.05);`,
  // Painted plaster: roller marks, hairlines; over the pad window boards with filled joints, and what the rain left under the roof.
  wall_plaster: `
    float s = p.x + p.z; vec2 q = vec2(s, p.y);
    float big = wFbm(q * 1.3), roll = wFbm(vec2(s * 5.0, p.y * 0.9));
    diffuseColor.rgb *= 0.90 + 0.12 * big + 0.09 * roll;
    float crack = abs(wFbm(q * 2.1 + 5.0) - 0.5);
    diffuseColor.rgb *= 1.0 - 0.28 * smoothstep(0.0022, 0.0004, crack) * smoothstep(0.5, 0.62, wFbm(q * 0.8 + 9.0));
    if (p.x > 10.6 && p.y > 4.9) {
      float board = abs(fract(p.z / 0.9 + 0.2) - 0.5) * 0.9;
      diffuseColor.rgb *= 1.0 - 0.34 * smoothstep(0.0035, 0.0010, board);
      vec2 k = vec2(board - 0.022, abs(fract(p.y / 0.16) - 0.5) * 0.16);
      diffuseColor.rgb *= 1.0 - 0.40 * smoothstep(0.0055, 0.0035, length(k));
      float run = wFbm(vec2(p.z * 13.0, 2.0)), low = 5.65 - 0.75 * run * run;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.80, 0.73, 0.62), 0.75 * smoothstep(low - 0.02, low + 0.16, p.y) * (0.5 + 0.7 * wFbm(vec2(p.z * 42.0, p.y * 3.0))));
      diffuseColor.rgb *= 1.0 - 0.26 * exp(-(5.65 - p.y) / 0.04);
    }`,
};
const WEAR_PARS = `
varying vec3 vWear; uniform float uOn[6]; uniform vec3 uLampAt[6]; uniform float uDusk, uEven;
/** Which lamp lights this spot, by distance: one map holds them all. And a little more depth between pool and corner. */
vec3 wLamp(vec3 p, float x){ float a = uEven, b = 1.0;
  if (uEven < 0.0) { a = b = 0.0; for (int i = 0; i < 6; i++) { vec3 d = p - uLampAt[i]; float w = dot(d, d) + 0.03; w = 1.0 / (w * w); a += w * uOn[i]; b += w; } }
  return vec3(0.98, 1.0, 1.06) * (a / b) * mix(0.42, 1.18, smoothstep(0.012, 0.16, x)); }
float wHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + 1.0), f.x), f.y); }
float wFbm(vec2 p){ return 0.5 * wNoise(p) + 0.3 * wNoise(p * 2.13 + 3.1) + 0.2 * wNoise(p * 4.31 + 7.7); }
// Nearest grain: its shade, how far its edge is, and a second number of its own. Fades to the middle when grains are smaller than a dot.
vec3 wCell(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; vec2 id = i;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = vec2(float(x), float(y)); vec2 d = c + vec2(wHash(i + c), wHash(i + c + 17.0)) - f; float l = dot(d, d); if (l < a) { b = a; a = l; id = i + c; } else b = min(b, l); }
  float far = clamp(max(fwidth(p.x), fwidth(p.y)) * 1.1, 0.0, 1.0);
  return mix(vec3(wHash(id + 31.0), sqrt(b) - sqrt(a), wHash(id + 53.0)), vec3(0.5, 0.5, 0.0), far); }
`;
/** The baked light, with a hand on it: dusk is blue, a lamp's share goes when it is switched off, and pools stay pools. */
function light(src: string): string {
  const out = src.replace('lkN = mix( vec3( lkLum( lkN ) ), lkN, 0.45 );', 'lkN = lkLum( lkN ) * vec3( 0.62, 0.92, 1.55 ) * ( 0.32 + 1.26 * uDusk );')
    .replace('uGroups.y * uLightRange.y * lkL * lkL', 'uGroups.y * uLightRange.y * lkL * lkL * wLamp( vWear, lkLum( lkL * lkL ) * uLightRange.y )');
  if (!out.includes('wLamp') && src.includes('lightMap')) console.warn('[room] the baked light has changed: lamps have no switch');
  return out;
}
const worn = new WeakSet<Material>();
/** Only this room's own variants are touched: they carry its light map, so no other place shares them. */
function wear(m: Material): void {
  const by = WEAR[m.name] ?? '';
  if (worn.has(m)) return;
  worn.add(m);
  const [first, key] = [m.onBeforeCompile, m.customProgramCacheKey()];
  m.onBeforeCompile = (sh, r) => {
    first.call(m, sh, r);
    Object.assign(sh.uniforms, { uOn: ROOM_U.uOn, uLampAt: ROOM_U.uLampAt, uDusk: ROOM_U.uDusk, uEven: ROOM_U.uEven });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWear;').replace('#include <project_vertex>', '#include <project_vertex>\nvWear = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = light(sh.fragmentShader).replace('#include <common>', `#include <common>\n${WEAR_PARS}`).replace('#include <metalnessmap_fragment>', `{ vec3 p = vWear; ${by} }\n#include <metalnessmap_fragment>`);
  };
  m.customProgramCacheKey = () => `${key}:room:${by ? m.name : ''}`;
}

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
      screens.uniforms.uPage!.value = map;
      root.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        const n = nameOf(m);
        if (NO_LIGHT.test(n)) m.geometry.deleteAttribute('uv1'); // these shine or reflect; they carry no baked light
      });
      applySharedMaterials(root, { light });
      root.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        const n = nameOf(m);
        if (n === 'monitor_pic') m.material = screens;
        if (n === 'bulb_desk') m.material = bulbs;
        if (n === 'glass_table') { m.material = tableGlass; m.renderOrder = 1; m.name = 'table_pane'; }
        if (light && m.geometry.hasAttribute('uv1')) for (const x of [m.material].flat()) wear(x);
      });
      shadows(root, false);
      return { root, light, full: light ? light.range.clone() : new Vector3(1, 1, 1) };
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
      float glow = exp( - ( az - 0.25 ) * ( az - 0.25 ) * 1.6 );
      vec3 low = vec3( 0.112, 0.176, 0.290 );
      vec3 c = mix( low, vec3( 0.022, 0.062, 0.168 ), 1.0 - exp( - up * 4.2 ) );
      c += vec3( 0.105, 0.052, 0.022 ) * glow * exp( - up * 11.0 );
      float cloud = n2( vec2( az * 4.0 + 3.0, el * 38.0 ) ) * 0.6 + n2( vec2( az * 11.0, el * 85.0 ) ) * 0.4;
      c *= 1.0 - 0.20 * smoothstep( 0.42, 0.85, cloud ) * smoothstep( 0.03, 0.10, el ) * smoothstep( 0.45, 0.12, el );
      // the ground: mist far off, dark sand near, a strip of sea under the sky
      float px = fwidth( el );
      float dune = - 0.008 - 0.007 * n1( az * 5.0 + 7.0 ) - 0.003 * n1( az * 23.0 );
      float down = max( - el, 0.0 );
      vec3 land = mix( vec3( 0.0085, 0.0125, 0.0150 ), low * 0.42, exp( - down * 34.0 ) );
      // scrub: clumps that grow and darken towards us, pale sand between them, a track running out to the pad
      float dep = log( down + 0.004 ), bush = n2( vec2( az * 1.5 / ( down + 0.012 ), dep * 6.0 ) ) * 0.6 + n2( vec2( az * 4.2 / ( down + 0.012 ), dep * 14.0 + 5.0 ) ) * 0.4;
      land *= mix( 1.75, 0.42, smoothstep( 0.34, 0.62, bush ) );
      land = mix( land, low * 0.36, 0.7 * smoothstep( 0.010 + 0.10 * down, 0.0, abs( az - 0.022 - 0.9 * down + 0.02 * sin( dep * 3.0 ) ) - 0.020 * down * 6.0 ) );
      c = mix( c, low * 0.86, smoothstep( px, - px, el ) );
      c = mix( c, land, smoothstep( px, - px, el - dune ) );
      // the pad, half a kilometre off: tower, rocket in its floodlights, lightning masts, red lights
      vec2 p = vec2( az - 0.022, el - dune ) * 500.0;
      float w = fwidth( p.x ) * 0.6;
      vec3 steel = low * 0.42;
      for ( int i = 0; i < 4; i ++ ) {
        float x = i == 0 ? - 46.0 : i == 1 ? - 30.0 : i == 2 ? 24.0 : 45.0, tall = 74.0 + 9.0 * h1( x );
        float half1 = mix( 1.7, 0.35, clamp( p.y / tall, 0.0, 1.0 ) );
        c = mix( c, steel, 0.62 * smoothstep( w, - w, abs( p.x - x ) - half1 ) * smoothstep( - w, w, p.y ) * smoothstep( w, - w, p.y - tall ) );
        float b = length( p - vec2( x, tall ) );
        c += vec3( 1.0, 0.08, 0.05 ) * ( 0.55 * exp( - b * b * 0.45 ) + 0.03 * exp( - b * 0.4 ) ) * smoothstep( 0.2, 0.9, 0.5 + 0.5 * sin( uT * 2.1 + x ) );
      }
      float rungs = 0.62 + 0.28 * smoothstep( 0.35, 0.5, abs( fract( p.y / 7.0 ) - 0.5 ) );
      c = mix( c, steel, rungs * smoothstep( w, - w, abs( p.x + 9.5 ) - 3.4 ) * step( 0.0, p.y ) * smoothstep( w, - w, p.y - 66.0 ) );
      float nose = 1.9 * sqrt( clamp( ( 60.0 - p.y ) / 9.0, 0.0, 1.0 ) );
      c = mix( c, vec3( 0.36, 0.37, 0.38 ) * ( 0.62 + 0.5 * exp( - p.y * 0.05 ) ), smoothstep( w, - w, abs( p.x ) - nose ) * step( 0.0, p.y ) );
      float haze = exp( - length( ( p - vec2( - 3.0, 10.0 ) ) * vec2( 0.8, 0.8 ) ) * 0.05 );
      c += vec3( 0.075, 0.072, 0.062 ) * haze;
      for ( int i = 0; i < 4; i ++ ) { float x = i == 0 ? - 36.0 : i == 1 ? - 16.0 : i == 2 ? 14.0 : 33.0; float r = length( p - vec2( x, 5.5 ) ); c += vec3( 1.0, 0.95, 0.82 ) * ( 0.8 * exp( - r * r * 0.5 ) + 0.05 * exp( - r * 0.35 ) ); }
      // now and then a car on the coast road: two lamps, their light on the ground before them
      float run = fract( uT / 47.0 ), car = mix( -0.62, 0.52, run ), ey = dune - 0.0155;
      vec2 k = vec2( az - car, el - ey ) * 520.0; float go = smoothstep( 0.0, 0.04, run ) * smoothstep( 0.62, 0.56, run );
      for ( int i = 0; i < 2; i ++ ) { float r = length( k - vec2( float( i ) * 1.5, 0.0 ) ); c += vec3( 1.0, 0.88, 0.66 ) * go * ( 0.7 * exp( - r * r * 1.6 ) + 0.03 * exp( - r * 0.5 ) ); }
      c += vec3( 0.10, 0.085, 0.06 ) * go * exp( - pow( ( k.x - 9.0 ) / 7.0, 2.0 ) - pow( ( k.y + 1.4 ) / 1.1, 2.0 ) );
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
    OUTSIDE.uniforms.uT!.value = reducedMotion() ? 0 : clock.elapsedTime;
    OUTSIDE.uniforms.uK!.value = 0.35 + 0.65 * ROOM_U.uDusk.value;
  });
  return <mesh ref={ref} position={[11.32, 4.325, -11.6]} rotation-y={Math.PI / 2} material={OUTSIDE} raycast={() => null}><planeGeometry args={[6.2, 2.4]} /></mesh>;
}

/** Drawn light over the table (the air, the ring, labels) belongs to the eye, not to the room: no window mirrors it. */
const UNSEEN = ['table_globe', 'sun_track', 'rocket_models', 'table_pane'];
const veil = (scene: Scene, name: string): { visible: boolean } => {
  let o: Object3D | undefined;
  return { get visible() { o = scene.getObjectByName(name); return Boolean(o?.visible); }, set visible(v) { if (o) o.visible = v; } };
};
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
  useEffect(() => {
    const all = UNSEEN.map((n) => veil(scene, n));
    for (const v of all) look.hideFromCapture.add(v);
    captureRoom();
    return () => { for (const v of all) look.hideFromCapture.delete(v); };
  }, [built, scene]);
  return null;
}

/** The live lamps follow the switches too. */
const on = LAMP_AT.map((_, i) => ({ get current(): number { return ROOM_U.uOn.value[i]!; }, set current(_v: number) { /* the switch decides */ } }));
export function ControlRoom(): React.JSX.Element {
  const built = useLoaded(loadControlRoom, 'control');
  const mission = useMission((s) => s.design.scenarioId);
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const launch = useDirector((s) => s.scene === 'launch');
  // For the capture scripts only.
  useEffect(() => { if (import.meta.env.DEV || import.meta.env.VITE_QA) Object.assign(window, { __room: { camera, gl, scene } }); }, [gl, scene]);
  const parts = useMemo(() => (built ? nodes(built.root) : null), [built]);
  useEffect(() => {
    if (!parts) return;
    for (const [id, n] of Object.entries(DRESS)) { const o = parts.get(n); if (o) o.visible = id === placeOf(mission); }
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
  const fine = useSettings((s) => s.quality) !== 'low';
  useEffect(() => { if (fine === Boolean(tableGlass.defines.FINE)) return; if (fine) tableGlass.defines.FINE = 1; else delete tableGlass.defines.FINE; tableGlass.needsUpdate = true; }, [fine]);
  return (
    <group name="control_room">
      {built && <primitive object={built.root} dispose={null} />}
      {built && <RoomLight built={built} />}
      {!built && <mesh position={[ROOM.table[0], ROOM.table[1], ROOM.table[2]]} material={sharedMaterial('anodised_black')}><cylinderGeometry args={[1, 1, 0.05, 48]} /></mesh>}
      {built && <RoomLife target={dressingOf(mission).target} />}
      <Outside />
      <LampBlock />
      {/* For what is not in the bake: the flight cards under the picture lights, and what the scenes put on the table. */}
      {!launch && [5.25, 7.55].map((x, i) => <RoomLamp key={x} position={[x, 5.15, -14.1]} color="#FFC58F" intensity={1.35} distance={3.2} gain={on[i + 4]} />)}
      {!launch && <RoomLamp position={[8.3, 4.75, -12.3]} color="#FFC890" intensity={0.5} distance={3.2} gain={on[3]} />}
    </group>
  );
}
