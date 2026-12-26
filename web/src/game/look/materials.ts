// The shared material library in the game: assets/materials/library.json, the textures of
// assets/textures/build.py, baked light, and reflections of the room. Same names as in Blender.
//
// UV0 is in metres. Colour and roughness textures multiply (0.5 = unchanged). Rooms carry a light map on
// UV1 in three groups; everything else is lit by the live lights and by the room captured at the bench.
import {
  Color, DoubleSide, FrontSide, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, NoColorSpace,
  RepeatWrapping, ShaderChunk, Texture, ImageBitmapLoader, Vector3, type IUniform, type Material, type MeshPhysicalMaterialParameters, type Object3D,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import library from '../../../../assets/materials/library.json';
import satelliteLib from '../../../../assets/materials/satellite.json';
import hallLib from '../../../../assets/materials/hall.json';
import launchLib from '../../../../assets/materials/launch.json';
import controlLib from '../../../../assets/materials/control-room.json';
import { useSettings, type Level } from '../state/settingsStore';
import { light } from './models';
import { QUALITY_TAPS, U } from './state';

interface Entry {
  color: string; metal?: number; rough?: number; opacity?: number; doubleSided?: boolean;
  clearcoat?: number; clearcoatRough?: number; emissive?: string; emissiveIntensity?: number;
  set?: string; tile?: number; group?: 'night' | 'lamp' | 'work';
}
const LIB: Record<string, Entry> = Object.assign({}, ...[library, satelliteLib, hallLib, launchLib, controlLib].map((l) => l.materials as unknown as Record<string, Entry>)) as Record<string, Entry>;
// A silicon cell is nearly black; its blue is the thin-film reflection, which needs a metal's tinted highlight. Its
// fingers, busbars and coverglass are drawn by the shader (LK_CELL).
// The curtain is there to catch glints, not to hang as fog in front of the hall.
LIB.vinyl_clear = { ...LIB.vinyl_clear!, color: '#9C8A80', opacity: 0.025, rough: 0.55 };
// Seen through a barrel, coated glass is dark with one clean reflection, not milky.
LIB.glass_clear = { ...LIB.glass_clear!, color: '#20262C', opacity: 0.06 };
LIB.solar_cell = { ...LIB.solar_cell!, color: '#070C28', metal: 0.3, rough: 0.42 };
// Aluminised film: a mirror under amber. The library's half-metal reads as orange paint in warm light.
LIB.kapton_gold = { ...LIB.kapton_gold!, color: '#E3AE42', metal: 1, rough: 0.17 };
export const MATERIAL_NAMES: readonly string[] = Object.keys(LIB);

const BASE = import.meta.env?.BASE_URL ?? '/';
/** Sets that cover many square metres: mixed from shifted copies so no patch is ever seen twice in a row. */
const LARGE = new Set(['epoxy', 'paint', 'concrete', 'sand', 'laminate', 'carpet']);
const NO_ROUGH = new Set(['foam', 'cork', 'sand', 'carpet']);
const NORMAL_SCALE: Record<string, number> = { epoxy: 0.55, brushed: 0.55, machined: 0.6, kapton: 1.15, vinyl: 0.1, anodised: 0.5, laminate: 0.45 };
const EMIT = { night: 0, lamp: 1, work: 2 } as const;

// ---- textures ---------------------------------------------------------------------------------
// Pictures are decoded away from the main thread: an <img> would be decoded at its first draw, all of them in one frame.
const bitmap = (flip: boolean): ImageBitmapLoader => new ImageBitmapLoader().setOptions({ imageOrientation: flip ? 'flipY' : 'from-image', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
const upright = bitmap(true);
const asIs = bitmap(false);
/** Below high quality every picture is the half-size copy (assets/textures/half.py): a quarter of the memory and of the wait. Decided as it loads. */
export const fitUrl = (url: string): string => (useSettings.getState().quality === 'high' ? url : url.replace(/\.webp$/, '.half.webp'));
const images = new Map<string, { tex: Texture; ready: Promise<void> }>();
function image(url: string): { tex: Texture; ready: Promise<void> } {
  let e = images.get(url);
  if (!e) {
    const tex = new Texture();
    tex.flipY = false; // the bitmap is turned already
    const ready = upright.loadAsync(fitUrl(url)).then((b) => { tex.image = b; tex.needsUpdate = true; }, () => { console.warn(`[look] texture missing: ${url}`); });
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.colorSpace = NoColorSpace;
    tex.minFilter = LinearMipmapLinearFilter;
    tex.anisotropy = 8;
    e = { tex, ready };
    images.set(url, e);
  }
  return e;
}
const setUrl = (set: string, file: string): string => `${BASE}textures/${set}/${file}.webp`;
/** Resolves when the textures behind these materials are on the page. */
export function preloadMaterials(names: readonly string[]): Promise<void> {
  const jobs: Promise<void>[] = [];
  for (const n of names) {
    const set = LIB[n]?.set;
    if (!set) continue;
    sharedMaterial(n);
    const lite = useSettings.getState().level === 'lite';
    for (const f of lite ? ['color', ...(set === 'kapton' ? ['normal'] : [])] : ['color', 'normal', ...(NO_ROUGH.has(set) ? [] : ['rough'])]) jobs.push(image(setUrl(set, f)).ready);
  }
  return Promise.all(jobs).then(() => undefined);
}

/** three's chunks change between versions: say so at once instead of quietly losing a feature. */
function swapIn(src: string, find: string | RegExp, by: string): string {
  const out = src.replace(find, by);
  if (out === src) console.warn(`[look] three's shader changed, not found: ${String(find).slice(0, 60)}`);
  return out;
}

// ---- the shader -------------------------------------------------------------------------------
/** Baked light for one atlas: night, lamp and work share UV1. */
export interface LightMaps { id: string; night: Texture; lamp: Texture; work: Texture; range: Vector3; box: boolean }
export interface Variant {
  /** Vertex colour holds baked occlusion. */
  ao?: boolean;
  light?: LightMaps;
  /** Re-entry glow, 0..1, shared with the owner of the object. */
  heat?: IUniform<number>;
  /** Hangs and breathes in the draught. */
  sway?: boolean;
}

const PARS = /* glsl */ `
uniform vec3 uGroups, uGlow, uRoomMin, uRoomMax;
uniform float uPeak, uRoomWork;
uniform vec4 uProbe;
#ifdef USE_ENVMAP
  uniform samplerCube uEnvLamp, uEnvWork, uEnvWorkSoft;
#endif
#ifdef LK_LIGHT
  uniform sampler2D uLightLamp, uLightWork;
  uniform vec3 uLightRange;
#endif
#ifdef LK_HEAT
  uniform float uHeat;
  varying vec3 vHotP, vHotW, vHotN;
#endif
float lkAO = 1.0;
#ifdef LK_CELL
  uniform vec4 uGlass; // bulb position, and how much of the room the coverglass shows (0 in space)
  // A line d away and w wide, never thinner on screen than a pixel: it fades instead of breaking up.
  float lkLine( float d, float w, float px ) { float r = max( w, px ); return ( w / r ) * ( 1.0 - smoothstep( r * 0.5, r * 0.5 + px, abs( d ) ) ); }
  // Coverglass: the lamp and the tall windows of the hall, where they really stand, so every panel shows another part.
  vec3 lkGlass( vec3 p, vec3 r ) {
    vec2 t = max( ( vec2( 7.0, 6.0 ) - p.xz ) / r.xz, ( vec2( -11.0, -6.0 ) - p.xz ) / r.xz );
    float k = min( t.x, t.y );
    vec3 h = p + r * k;
    float along = ( t.x < t.y ? h.z : h.x ) + 0.22 * h.y;
    float pane = smoothstep( 0.02, 0.62, 0.5 + 0.5 * cos( ( along + 0.55 ) * 6.2832 / 4.4 ) );
    float tall = smoothstep( 0.1, 2.4, h.y ) * ( 1.0 - smoothstep( 4.2, 6.5, h.y ) );
    vec3 c = vec3( 0.42, 0.62, 1.0 ) * pane * tall * ( 0.35 + 0.65 * smoothstep( 0.0, 3.0, h.y ) );
    vec3 b = uGlass.xyz - p;
    float along2 = max( dot( b, r ), 0.0 );
    float off = length( b - r * along2 ) / ( 0.10 + 0.16 * along2 );
    // Looking down it shows the lit mat, then the floor of the hall going dark.
    vec3 low = vec3( 0.0 );
    if ( r.y < 0.0 ) {
      vec3 q = p + r * ( ( 0.93 - p.y ) / min( r.y, -1e-3 ) );
      vec2 e = abs( q.xz - vec2( -2.0, 0.0 ) ) - vec2( 1.0, 0.45 );
      float on = 1.0 - smoothstep( -0.12, 0.25, max( e.x, e.y ) );
      vec2 m = q.xz - vec2( -1.85, 0.1 );
      low = mix( vec3( 0.030, 0.036, 0.046 ) * exp( - 0.35 * max( e.x, e.y ) ), vec3( 0.046, 0.062, 0.078 ) * ( 0.45 + exp( - dot( m, m ) * 3.0 ) ), on ) * 0.15 * uGroups.y * smoothstep( 0.0, 0.12, - r.y );
    }
    return low + c * 0.055 * uGroups.x + vec3( 1.0, 0.72, 0.42 ) * exp( - off * off ) * 0.34 * uGroups.y * step( 1e-4, along2 );
  }
#endif
float lkLum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
float lkHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float lkValue( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( lkHash( i ), lkHash( i + vec2( 1, 0 ) ), f.x ), mix( lkHash( i + vec2( 0, 1 ) ), lkHash( i + vec2( 1, 1 ) ), f.x ), f.y );
}
vec2 lkA = vec2( 0.0 ), lkB = vec2( 0.0 ), lkDx, lkDy; float lkF = 0.0;
vec4 lkTex( sampler2D s, vec2 uv ) {
  #ifdef LK_LARGE
    return mix( textureGrad( s, uv + lkA, lkDx, lkDy ), textureGrad( s, uv + lkB, lkDx, lkDy ), lkF );
  #else
    return texture2D( s, uv );
  #endif
}
`;

const MAP = /* glsl */ `
float lkPatch = 0.5;
#ifdef USE_MAP
  #ifdef LK_LARGE
    lkDx = dFdx( vMapUv ); lkDy = dFdy( vMapUv );
    float lkK = lkValue( vMapUv * 0.9 ) * 7.0, lkI = floor( lkK );
    lkA = sin( vec2( 3.0, 7.0 ) * lkI ); lkB = sin( vec2( 3.0, 7.0 ) * ( lkI + 1.0 ) );
    lkF = smoothstep( 0.25, 0.75, fract( lkK ) );
    lkPatch = lkValue( vMapUv * 0.23 + 4.7 ) * 0.65 + lkValue( vMapUv * 0.71 ) * 0.35;
  #endif
  vec4 lkC = lkTex( map, vMapUv );
  diffuseColor.rgb *= 2.0 * lkC.rgb * mix( 0.90, 1.10, lkPatch );
  diffuseColor.a *= lkC.a;
#endif
`;
const COLOR = /* glsl */ `
#ifdef LK_AO
  lkAO = vColor.r;
  diffuseColor.rgb *= mix( 0.80, 1.0, lkAO );
#endif
#ifdef LK_CELL
  // Fingers every 1.6 mm, a busbar along the split and along the outer edge. The split is at v = 1.
  float lkV = abs( vUv.y - 1.0 ), lkPx = length( vec2( dFdx( vUv.x ), dFdy( vUv.x ) ) ), lkPy = length( vec2( dFdx( vUv.y ), dFdy( vUv.y ) ) );
  float lkFinger = lkLine( ( fract( vUv.x / 0.0016 ) - 0.5 ) * 0.0016, 0.00011, lkPx );
  lkFinger = mix( 0.069, lkFinger, 1.0 - smoothstep( 0.00022, 0.00048, lkPx ) ); // their average, well before two pixels a line
  float lkBar = max( lkLine( lkV - 0.0016, 0.0005, lkPy ), lkLine( lkV - 0.0325, 0.0004, lkPy ) );
  float lkMetal = max( lkFinger * 0.4, lkBar * 0.7 );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.46, 0.55 ), lkMetal );
#endif
`;
const ROUGH = /* glsl */ `
float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
  roughnessFactor = clamp( roughness * 2.0 * lkTex( roughnessMap, vRoughnessMapUv ).g * mix( 0.86, 1.14, lkPatch ), 0.03, 1.0 );
#endif
`;
/** Normals that average out with distance become roughness, so foil and floors do not sparkle. */
const NORMAL = swapIn(ShaderChunk.normal_fragment_maps, /vec3 mapN = texture2D\( normalMap, vNormalMapUv \)\.xyz \* 2\.0 - 1\.0;/, `vec3 mapN = lkTex( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
  float lkLen = clamp( length( mapN ), 0.3, 1.0 );
  float lkVar = max( ( 1.0 - lkLen ) / lkLen - 0.012, 0.0 ) * normalScale.x * normalScale.x;
  roughnessFactor = pow( clamp( pow4( roughnessFactor ) + 2.0 * lkVar, 0.0, 1.0 ), 0.25 );`) + /* glsl */ `
#ifdef LK_FINE
  // Edges and screw heads shrink below a pixel with distance; what they would sparkle becomes a soft sheen.
  roughnessFactor = max( roughnessFactor, LK_FINE * smoothstep( 0.00025, 0.0011, length( fwidth( vViewPosition ) ) ) );
#endif
`;

const ENV = swapIn(swapIn(ShaderChunk.envmap_physical_pars_fragment, 'vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );', `vec4 envMapColor = vec4( uGroups.x * textureLod( envMap, worldNormal, ENVMAP_MAX_LOD ).rgb
        + ( uGroups.y * textureLod( uEnvLamp, worldNormal, ENVMAP_MAX_LOD ).rgb + ( uGroups.z > 0.001 ? uGroups.z * textureLod( uEnvWorkSoft, worldNormal, ENVMAP_MAX_LOD ).rgb : vec3( 0.0 ) ) ) * uProbe.w, 1.0 );`), 'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );', `
      #ifdef LK_BOX
        vec3 lkP = ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz + cameraPosition;
        vec3 lkT = max( ( uRoomMax - lkP ) / reflectVec, ( uRoomMin - lkP ) / reflectVec );
        reflectVec = normalize( lkP + reflectVec * min( min( lkT.x, lkT.y ), lkT.z ) - uProbe.xyz );
      #endif
      float lkLod = roughnessToMip( roughness );
      vec4 envMapColor = vec4( uGroups.x * textureLod( envMap, reflectVec, lkLod ).rgb
        + ( uGroups.y * textureLod( uEnvLamp, reflectVec, lkLod ).rgb + ( uGroups.z > 0.001 ? uGroups.z * textureLod( uEnvWork, reflectVec, lkLod ).rgb : vec3( 0.0 ) ) ) * uProbe.w, 1.0 );`);

/**
 * Rooms have the panels' light in the bake, so panels (every spot after the first) must not light them twice:
 * there they only take light away where something moving stands in the way.
 */
const LIGHTS = (): string => {
  const c = ShaderChunk.lights_fragment_begin;
  const at = c.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )');
  const end = c.indexOf('#if ( NUM_SUN_LIGHTS > 0 )', at);
  let spot = c.slice(at, end);
  spot = swapIn(spot, /directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? (?:LK_SPOT_SHADOW|getShadow)\( spotShadowMap[\s\S]*? : 1\.0);/, `#if defined( LK_BOX ) && UNROLLED_LOOP_INDEX > 0
			lkS = 1.0; // nothing that moves on the bench shades the hall
		#else
			lkS = $1;
		#endif
		directLight.color *= lkS;
		#if defined( LK_LIGHT ) && UNROLLED_LOOP_INDEX > 0
			lkWork = min( lkWork, mix( 1.0, lkS, 0.62 ) );
		#endif`);
  spot = swapIn(spot, /RE_Direct\( directLight, [^;]*;/, `#if ! defined( LK_LIGHT ) || UNROLLED_LOOP_INDEX == 0
			lkSpec = reflectedLight.directSpecular;
			lkRough = material.roughness;
			#if UNROLLED_LOOP_INDEX == 3
				material.roughness = max( lkRough, 0.62 ); // the cold edge: a soft rim, no glints on bevels
			#endif
			#ifdef USE_CLEARCOAT
				lkCoat = clearcoatSpecularDirect;
			#endif
			$&
			material.roughness = lkRough;
			#if UNROLLED_LOOP_INDEX > 0 && UNROLLED_LOOP_INDEX < 3
				// The captured room already shows the panels as they are, so their highlight comes from there.
				reflectedLight.directSpecular = mix( reflectedLight.directSpecular, lkSpec, saturate( uGroups.z * 4.0 ) );
				#ifdef USE_CLEARCOAT
					clearcoatSpecularDirect = mix( clearcoatSpecularDirect, lkCoat, saturate( uGroups.z * 4.0 ) );
				#endif
			#endif
		#endif`);
  return `float lkWork = 1.0, lkS = 1.0, lkRough = 0.0;\nvec3 lkSpec, lkCoat = vec3( 0.0 );\n${c.slice(0, at)}${spot}${c.slice(end)}`;
};

const MAPS = swapIn(swapIn(swapIn(ShaderChunk.lights_fragment_maps, /#ifdef USE_LIGHTMAP[\s\S]*?#endif/, `#ifdef USE_LIGHTMAP
    vec3 lkN = texture2D( lightMap, vLightMapUv ).rgb, lkL = texture2D( uLightLamp, vLightMapUv ).rgb, lkW = texture2D( uLightWork, vLightMapUv ).rgb;
    lkN = lkN * lkN;
    lkN = mix( vec3( lkLum( lkN ) ), lkN, 0.45 ); // moonlight has little colour
    vec3 lkBaked = PI * ( uGroups.x * uLightRange.x * lkN + uGroups.y * uLightRange.y * lkL * lkL + lkWork * uGroups.z * uLightRange.z * lkW * lkW );
    #ifdef LK_BOX
      lkBaked -= PI * ( 1.0 - uRoomWork ) * uGroups.z * uLightRange.z * lkW * lkW;
    #endif
    irradiance += lkBaked;
  #endif`), 'iblIrradiance += getIBLIrradiance( geometryNormal );', `iblIrradiance += getIBLIrradiance( geometryNormal );
      #ifdef USE_LIGHTMAP
        // The bake already holds this; what is left tells how much of the captured room reaches this spot.
        float lkReach = clamp( lkLum( lkBaked ) / max( lkLum( iblIrradiance ), 1e-5 ), 0.0, 1.25 );
        iblIrradiance = vec3( 0.0 );
      #endif`), '\tradiance += iblRadiance;', `#ifdef USE_LIGHTMAP
      iblRadiance *= mix( lkReach, 1.0, 0.25 );
    #endif
    radiance += iblRadiance;`);

const AO = `${ShaderChunk.aomap_fragment}
#ifdef LK_AO
  reflectedLight.indirectDiffuse *= lkAO;
  reflectedLight.indirectSpecular *= saturate( pow( saturate( dot( geometryNormal, geometryViewDir ) ) + lkAO, exp2( - 16.0 * material.roughness - 1.0 ) ) - 1.0 + lkAO );
  reflectedLight.directDiffuse *= mix( 0.72, 1.0, lkAO );
  reflectedLight.directSpecular *= mix( 0.6, 1.0, lkAO );
#endif
#if defined( LK_CELL ) && defined( LK_LITE )
  if ( uGlass.w > 0.001 ) {
    vec3 lkW = ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz + cameraPosition;
    reflectedLight.indirectSpecular += lkGlass( lkW, reflect( normalize( lkW - cameraPosition ), inverseTransformDirection( geometryNormal, viewMatrix ) ) ) * uGlass.w;
  }
#elif defined( LK_CELL ) && defined( USE_CLEARCOAT )
  if ( uGlass.w > 0.001 ) {
    vec3 lkW = ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz + cameraPosition;
    vec3 lkR = reflect( normalize( lkW - cameraPosition ), inverseTransformDirection( geometryClearcoatNormal, viewMatrix ) );
    clearcoatSpecularIndirect += lkGlass( lkW, lkR ) * uGlass.w * ( 1.0 + 3.0 * pow( 1.0 - saturate( dot( geometryClearcoatNormal, geometryViewDir ) ), 3.0 ) );
  }
#endif
#ifdef LK_GLASS
  // Glass lets the room through but keeps all of its own reflection; it thickens at a glancing angle.
  #ifdef LK_SHEET
    // Dim warm light turns olive on the film; what the curtain gives back is a paler, narrower streak.
    { float s = lkLum( reflectedLight.directSpecular + reflectedLight.indirectSpecular ); reflectedLight.directSpecular = vec3( 0.0 ); reflectedLight.indirectSpecular = vec3( 1.0, 0.86, 0.76 ) * min( s, 9.0 * s * s / ( 0.12 + s ) ) * 0.6; }
  #endif
  float lkEdge = 1.0 - saturate( abs( dot( normalize( vNormal ), geometryViewDir ) ) );
  float lkBody = mix( diffuseColor.a, 1.0, 0.55 * lkEdge * lkEdge * lkEdge );
  float lkShine = saturate( lkLum( reflectedLight.directSpecular + reflectedLight.indirectSpecular ) );
#endif
`;
const EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
#ifdef LK_GROUP
  totalEmissiveRadiance *= LK_GROUP == 0 ? uGlow.x : ( LK_GROUP == 1 ? uGlow.y : uGlow.z );
#endif
#ifdef LK_HEAT
  // The air comes from ahead and below. White where a corner or an edge meets it first, orange behind that, dull red, then soot
  // on the lee side. Illustration, not a temperature.
  vec3 lkWind = vec3( 0.0, -0.44, -0.9 );
  float lkFace = max( 0.0, dot( normalize( vHotN ), lkWind ) );
  float lkFirst = smoothstep( -0.10, 0.20, dot( vHotW, lkWind ) );
  float lkN = lkValue( vHotP.xy * 31.0 + vHotP.z * 23.0 ) * 0.6 + lkValue( vHotP.xy * 97.0 - vHotP.z * 71.0 ) * 0.4;
  float lkRim = 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) );
  float lkT = uHeat * ( 0.10 + 0.34 * lkFace * lkFirst + 0.62 * pow( lkFirst, 3.0 ) * ( 0.35 + 0.65 * lkFace ) + 0.30 * lkFirst * lkRim * lkRim + ( lkN - 0.5 ) * 0.34 );
  totalEmissiveRadiance += vec3( 0.9, 0.05, 0.006 ) * smoothstep( 0.10, 0.42, lkT ) * 0.7 + vec3( 1.5, 0.42, 0.06 ) * smoothstep( 0.32, 0.66, lkT ) * 1.6 + vec3( 2.2, 1.7, 1.1 ) * smoothstep( 0.62, 0.95, lkT ) * 3.0;
  float lkSoot = smoothstep( 0.15, 0.9, uHeat ) * smoothstep( 0.1, 0.75, lkN + 0.35 * uHeat );
  #ifdef LK_CELL
    lkSoot = max( lkSoot, 0.9 * smoothstep( 0.1, 0.6, uHeat ) );
  #endif
  diffuseColor.rgb *= 1.0 - 0.92 * lkSoot;
  roughnessFactor = mix( roughnessFactor, 0.9, lkSoot );
  metalnessFactor *= 1.0 - 0.8 * lkSoot;
#endif
`;

function patch(shader: WebGLProgramParametersWithUniforms, v: Variant): void {
  Object.assign(shader.uniforms, U);
  if (v.light) Object.assign(shader.uniforms, { uLightLamp: { value: v.light.lamp }, uLightWork: { value: v.light.work }, uLightRange: { value: v.light.range } });
  if (v.heat) {
    shader.uniforms.uHeat = v.heat;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHotP, vHotW, vHotN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHotP = position; vHotW = ( modelMatrix * vec4( position, 1.0 ) ).xyz; vHotN = ( modelMatrix * vec4( normal, 0.0 ) ).xyz;');
  }
  if (v.sway) {
    // Strips of vinyl hang from the frame: still at the top, a slow breath at the hem, each strip a little late.
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec3 w = ( modelMatrix * vec4( position, 1.0 ) ).xyz; float hang = clamp( ( 2.7 - w.y ) / 2.7, 0.0, 1.0 ); float k = hang * hang * 0.028 / length( modelMatrix[ 0 ].xyz );
    float g = 0.6 + 0.4 * sin( uWind * 0.13 );
    transformed.x += k * g * ( sin( uWind * 0.71 + w.z * 2.1 + w.y * 0.8 ) + 0.4 * sin( uWind * 1.7 + w.z * 5.0 ) );
    transformed.z += k * g * ( sin( uWind * 0.63 + w.x * 2.3 + w.y * 0.8 ) + 0.4 * sin( uWind * 1.9 + w.x * 5.0 ) ); }`);
  }
  let f = shader.fragmentShader;
  const swap = (chunk: string, by: string): void => { f = f.replace(`#include <${chunk}>`, by); };
  swap('envmap_physical_pars_fragment', `${PARS}\n${ENV}`);
  swap('map_fragment', MAP);
  swap('color_fragment', COLOR);
  swap('roughnessmap_fragment', ROUGH);
  swap('normal_fragment_maps', NORMAL);
  swap('emissivemap_fragment', EMISSIVE);
  swap('lights_fragment_begin', LIGHTS());
  swap('lights_fragment_maps', MAPS);
  swap('aomap_fragment', AO);
  swap('opaque_fragment', `#ifdef LK_GLASS
    float lkOut = saturate( lkBody + lkShine );
    outgoingLight = ( ( totalDiffuse + totalEmissiveRadiance ) * lkBody + totalSpecular ) / max( lkOut, 1e-3 );
    diffuseColor.a = lkOut;
  #endif
  // A pin-sharp glint smaller than a pixel would flicker as a white dot: hold it just above paper white.
  { float lkTop = max( uPeak, lkLum( totalEmissiveRadiance ) ), lkNow = lkLum( outgoingLight ); outgoingLight *= min( 1.0, lkTop / max( lkNow, 1e-5 ) ); }
  #include <opaque_fragment>`);
  shader.fragmentShader = f;
}

/** What a library material wears at full quality and at lite. */
const dress = new WeakMap<Material, (few: boolean) => void>();
function plain(m: MeshStandardMaterial, lite: boolean): void {
  dress.get(m)?.(lite);
  const p = m as MeshPhysicalMaterial;
  if (p.isMeshPhysicalMaterial) { p.userData.coat ??= p.clearcoat; p.clearcoat = lite ? 0 : (p.userData.coat as number); }
  if (lite) m.defines!.LK_LITE = 1; else delete m.defines!.LK_LITE;
}
/** Any material on stage, the library's or a scene's own, as this level draws it. Asks for a new shader only if something changed. */
export function fitMaterial(m: Material, q: Level): void {
  // Drawn back and front one after the other, three.js looks its shader up twice in every frame. Thin sheets look the same in one go.
  if (m.transparent && m.side === DoubleSide) m.forceSinglePass = true;
  const s = m as MeshStandardMaterial;
  if (!s.isMeshStandardMaterial || loose.has(s)) return;
  const lite = q === 'lite';
  s.defines ??= {};
  if (Boolean(s.defines.LK_LITE) === lite) return;
  if (lite) s.defines.LK_LITE = 1; else delete s.defines.LK_LITE;
  s.needsUpdate = true;
}

// ---- making them ------------------------------------------------------------------------------
const made = new Map<string, MeshStandardMaterial>();
const loose = new Set<MeshStandardMaterial>();

function build(name: string, v: Variant): MeshStandardMaterial {
  const d = LIB[name] ?? { color: '#8A8F98' };
  const glass = d.opacity !== undefined && d.opacity < 1;
  const p: MeshPhysicalMaterialParameters = {
    name, color: new Color(d.color), metalness: d.metal ?? 0, roughness: d.rough ?? 0.5,
    side: d.doubleSided ? DoubleSide : FrontSide,
  };
  if (d.emissive) { p.emissive = new Color(d.emissive); p.emissiveIntensity = d.emissiveIntensity ?? 1; }
  if (glass) { p.transparent = true; p.opacity = d.opacity; p.depthWrite = false; }
  const lite = useSettings.getState().level === 'lite';
  const coat = (d.clearcoat ?? 0) > 0;
  if (coat) { p.clearcoat = d.clearcoat; p.clearcoatRoughness = d.clearcoatRough ?? 0.05; }
  const m = coat ? new MeshPhysicalMaterial(p) : new MeshStandardMaterial(p);
  const defines: Record<string, string | number> = { ...m.defines, LK_TAPS: QUALITY_TAPS[useSettings.getState().level] };
  if (d.set) {
    const rep = 1 / (d.tile ?? 1);
    const put = (file: string): Texture => {
      const t = image(setUrl(d.set!, file)).tex;
      const c = t.clone(); // same picture on the card, own repeat
      c.version = 0; // nothing to send before the picture is here
      c.repeat.set(rep, rep);
      void image(setUrl(d.set!, file)).ready.then(() => { c.needsUpdate = true; });
      return c;
    };
    m.map = put('color');
    m.normalScale.setScalar(NORMAL_SCALE[d.set] ?? 0.8);
    const set = d.set;
    let fine: { normal: Texture; rough: Texture | null } | null = null;
    /** Lite reads one picture a surface. Foil is nothing but its creases, so it keeps them. */
    dress.set(m, (few) => {
      if (!few) fine ??= { normal: put('normal'), rough: NO_ROUGH.has(set) ? null : put('rough') };
      const crease = few && set === 'kapton' ? (fine?.normal ?? put('normal')) : null;
      m.normalMap = few ? crease : fine!.normal;
      m.roughnessMap = few ? null : fine!.rough;
      if (LARGE.has(set) && !few) m.defines!.LK_LARGE = 1; else delete m.defines!.LK_LARGE;
    });
    if (d.set === 'paintworn') { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
  }
  if (glass) defines.LK_GLASS = 1;
  if (name === 'vinyl_clear') defines.LK_SHEET = 1;
  if (d.emissive && d.group) defines.LK_GROUP = EMIT[d.group];
  else if (name === 'glass_frosted') defines.LK_GROUP = EMIT.night;
  if (v.ao) { m.vertexColors = true; defines.LK_AO = 1; }
  if (v.light) {
    m.lightMap = v.light.night;
    m.lightMap.channel = 1;
    defines.LK_LIGHT = 1;
    if (v.light.box) defines.LK_BOX = 1;
  }
  if (v.heat) defines.LK_HEAT = 1;
  if (name === 'solar_cell') { defines.LK_CELL = 1; defines.USE_UV = ''; }
  if (!v.light && !glass) defines.LK_FINE = name === 'kapton_gold' ? '0.27' : name === 'alu_brushed' ? '0.45' : d.metal && d.metal > 0.5 ? '0.5' : '0.3';
  m.defines = defines;
  plain(m, lite);
  if (name === 'vinyl_clear') v = { ...v, sway: true };
  m.onBeforeCompile = (s) => patch(s, v);
  m.customProgramCacheKey = () => `lk:${v.ao ? 1 : 0}${v.light ? 1 : 0}${v.heat ? 1 : 0}${v.sway ? 1 : 0}`;
  loose.add(m);
  return m;
}

/** The one shared material of that name. Never dispose it, never edit it: ask for a variant or clone first. */
export function sharedMaterial(name: string, v: Variant = {}): Material {
  if (v.heat) return build(name, v); // belongs to one object: its owner releases it with releaseMaterial
  const key = `${name}${v.ao ? '+ao' : ''}${v.light ? `@${v.light.id}` : ''}`;
  let m = made.get(key);
  if (!m) {
    if (!(name in LIB)) console.warn(`[look] '${name}' is not in assets/materials/library.json`);
    m = build(name, v);
    made.set(key, m);
  }
  return m;
}
export function releaseMaterial(m: Material): void {
  loose.delete(m as MeshStandardMaterial);
  m.dispose();
}

/** Swaps every material in a loaded model for the shared one of the same name. Vertex colours are read as occlusion. */
export function applySharedMaterials(root: Object3D, v: Omit<Variant, 'ao'> = {}): Material[] {
  const own = new Map<string, Material>();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const ao = mesh.geometry.hasAttribute('color') && !v.light;
    const light = v.light && mesh.geometry.hasAttribute('uv1') ? v.light : undefined;
    const one = (x: Material): Material => {
      if (!(x.name in LIB)) return x;
      if (!v.heat) return sharedMaterial(x.name, { ao, light });
      const k = `${x.name}${ao ? '+' : ''}`;
      let m = own.get(k);
      if (!m) { m = sharedMaterial(x.name, { ao, heat: v.heat }); own.set(k, m); }
      return m;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material);
  });
  return [...own.values()];
}

/** Shadow samples follow the quality setting. */
export function setMaterialQuality(q: Level): void {
  for (const m of loose) {
    if (!m.defines || m.defines.LK_TAPS === QUALITY_TAPS[q]) continue;
    m.defines.LK_TAPS = QUALITY_TAPS[q];
    if (Boolean(m.defines.LK_LITE) !== (q === 'lite')) plain(m, q === 'lite');
    m.needsUpdate = true;
  }
}

/** Light maps are data: linear, no mipmaps, clamped. */
export function loadLightMaps(id: string, url: (group: string) => string, range: { night: number; lamp: number; work: number }, box: boolean): Promise<LightMaps> {
  const one = (g: string): Promise<Texture> => asIs.loadAsync(box || light() ? fitUrl(url(g)) : url(g)).then((b) => {
    const t = new Texture(b);
    t.colorSpace = NoColorSpace;
    t.generateMipmaps = false;
    t.minFilter = t.magFilter = LinearFilter;
    t.flipY = false; // glTF UVs
    t.channel = 1;
    t.needsUpdate = true;
    return t;
  });
  return Promise.all([one('night'), one('lamp'), one('work')]).then(([night, lamp, work]) => ({
    id, night, lamp, work, range: new Vector3(range.night, range.lamp, range.work), box,
  }));
}
