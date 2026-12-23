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
import { useSettings, type Quality } from '../state/settingsStore';
import { QUALITY_TAPS, U } from './state';

interface Entry {
  color: string; metal?: number; rough?: number; opacity?: number; doubleSided?: boolean;
  clearcoat?: number; clearcoatRough?: number; emissive?: string; emissiveIntensity?: number;
  set?: string; tile?: number; group?: 'night' | 'lamp' | 'work';
}
const LIB: Record<string, Entry> = { ...(library.materials as unknown as Record<string, Entry>) };
// In the hall's light a silicon cell at its measured albedo is a black tile; the blue people know is the thin-film
// reflection, which needs a metal's tinted highlight.
// The curtain is there to catch glints, not to hang as fog in front of the hall.
LIB.vinyl_clear = { ...LIB.vinyl_clear!, color: '#9AA4A8', opacity: 0.05, rough: 0.2 };
// Seen through a barrel, coated glass is dark with one clean reflection, not milky.
LIB.glass_clear = { ...LIB.glass_clear!, color: '#20262C', opacity: 0.06 };
LIB.solar_cell = { ...LIB.solar_cell!, color: '#17275E', metal: 0.55, rough: 0.3 };
// Aluminised film: a mirror under amber. The library's half-metal reads as orange paint in warm light.
LIB.kapton_gold = { ...LIB.kapton_gold!, color: '#E3AE42', metal: 1, rough: 0.17 };
export const MATERIAL_NAMES: readonly string[] = Object.keys(LIB);

const BASE = import.meta.env?.BASE_URL ?? '/';
/** Sets that cover many square metres: mixed from shifted copies so no patch is ever seen twice in a row. */
const LARGE = new Set(['epoxy', 'paint', 'concrete', 'sand', 'laminate', 'carpet']);
const NO_ROUGH = new Set(['foam', 'cork', 'sand', 'carpet']);
const NORMAL_SCALE: Record<string, number> = { epoxy: 0.55, brushed: 0.55, machined: 0.6, kapton: 1.15, vinyl: 0.5, anodised: 0.5, laminate: 0.45 };
const EMIT = { night: 0, lamp: 1, work: 2 } as const;

// ---- textures ---------------------------------------------------------------------------------
// Pictures are decoded away from the main thread: an <img> would be decoded at its first draw, all of them in one frame.
const bitmap = (flip: boolean): ImageBitmapLoader => new ImageBitmapLoader().setOptions({ imageOrientation: flip ? 'flipY' : 'from-image', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
const upright = bitmap(true);
const asIs = bitmap(false);
const images = new Map<string, { tex: Texture; ready: Promise<void> }>();
function image(url: string): { tex: Texture; ready: Promise<void> } {
  let e = images.get(url);
  if (!e) {
    const tex = new Texture();
    tex.flipY = false; // the bitmap is turned already
    const ready = upright.loadAsync(url).then((b) => { tex.image = b; tex.needsUpdate = true; }, () => { console.warn(`[look] texture missing: ${url}`); });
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
    for (const f of ['color', 'normal', ...(NO_ROUGH.has(set) ? [] : ['rough'])]) jobs.push(image(setUrl(set, f)).ready);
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
  varying float vLead;
#endif
float lkAO = 1.0;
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
			#ifdef USE_CLEARCOAT
				lkCoat = clearcoatSpecularDirect;
			#endif
			$&
			#if UNROLLED_LOOP_INDEX > 0
				// The captured room already shows the panels as they are, so their highlight comes from there.
				reflectedLight.directSpecular = mix( reflectedLight.directSpecular, lkSpec, saturate( uGroups.z * 4.0 ) );
				#ifdef USE_CLEARCOAT
					clearcoatSpecularDirect = mix( clearcoatSpecularDirect, lkCoat, saturate( uGroups.z * 4.0 ) );
				#endif
			#endif
		#endif`);
  return `float lkWork = 1.0, lkS = 1.0;\nvec3 lkSpec, lkCoat = vec3( 0.0 );\n${c.slice(0, at)}${spot}${c.slice(end)}`;
};

const MAPS = swapIn(swapIn(swapIn(ShaderChunk.lights_fragment_maps, /#ifdef USE_LIGHTMAP[\s\S]*?#endif/, `#ifdef USE_LIGHTMAP
    vec3 lkN = texture2D( lightMap, vLightMapUv ).rgb, lkL = texture2D( uLightLamp, vLightMapUv ).rgb, lkW = texture2D( uLightWork, vLightMapUv ).rgb;
    vec3 lkBaked = PI * ( uGroups.x * uLightRange.x * lkN * lkN + uGroups.y * uLightRange.y * lkL * lkL + lkWork * uGroups.z * uLightRange.z * lkW * lkW );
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
#ifdef LK_GLASS
  // Glass lets the room through but keeps all of its own reflection; it thickens at a glancing angle.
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
  // From dull red to straw at the leading face. Illustration, not a temperature.
  float lkH = saturate( uHeat * 1.35 - ( 1.0 - vLead ) * 0.75 );
  totalEmissiveRadiance += ( vec3( 1.0, 0.09, 0.012 ) * smoothstep( 0.02, 0.45, lkH ) + vec3( 1.2, 0.55, 0.12 ) * smoothstep( 0.35, 1.0, lkH ) * 2.4 ) * lkH * 4.0;
  diffuseColor.rgb *= mix( 1.0, 0.25, lkH );
#endif
`;

function patch(shader: WebGLProgramParametersWithUniforms, v: Variant): void {
  Object.assign(shader.uniforms, U);
  if (v.light) Object.assign(shader.uniforms, { uLightLamp: { value: v.light.lamp }, uLightWork: { value: v.light.work }, uLightRange: { value: v.light.range } });
  if (v.heat) {
    shader.uniforms.uHeat = v.heat;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLead;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLead = 0.5 - 0.5 * normalize( ( modelMatrix * vec4( normal, 0.0 ) ).xyz ).y;');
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
  const coat = (d.clearcoat ?? 0) > 0;
  if (coat) { p.clearcoat = d.clearcoat; p.clearcoatRoughness = d.clearcoatRough ?? 0.05; }
  const m = coat ? new MeshPhysicalMaterial(p) : new MeshStandardMaterial(p);
  const defines: Record<string, string | number> = { ...m.defines, LK_TAPS: QUALITY_TAPS[useSettings.getState().quality] };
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
    m.normalMap = put('normal');
    m.normalScale.setScalar(NORMAL_SCALE[d.set] ?? 0.8);
    if (!NO_ROUGH.has(d.set)) m.roughnessMap = put('rough');
    if (LARGE.has(d.set)) defines.LK_LARGE = 1;
    if (d.set === 'paintworn') { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
  }
  if (glass) defines.LK_GLASS = 1;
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
  if (!v.light && !glass) defines.LK_FINE = name === 'kapton_gold' ? '0.27' : name === 'alu_brushed' ? '0.45' : d.metal && d.metal > 0.5 ? '0.5' : '0.3';
  m.defines = defines;
  m.onBeforeCompile = (s) => patch(s, v);
  m.customProgramCacheKey = () => `lk:${v.ao ? 1 : 0}${v.light ? 1 : 0}${v.heat ? 1 : 0}`;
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
export function setMaterialQuality(q: Quality): void {
  for (const m of loose) {
    if (m.defines && m.defines.LK_TAPS !== QUALITY_TAPS[q]) { m.defines.LK_TAPS = QUALITY_TAPS[q]; m.needsUpdate = true; }
  }
}

/** Light maps are data: linear, no mipmaps, clamped. */
export function loadLightMaps(id: string, url: (group: string) => string, range: { night: number; lamp: number; work: number }, box: boolean): Promise<LightMaps> {
  const one = (g: string): Promise<Texture> => asIs.loadAsync(url(g)).then((b) => {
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
