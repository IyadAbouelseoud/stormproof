// Orbit in 3D, in three views: beside the satellite, the two paths from outside, and straight down through the camera.
// She flies on her own line; the pale one flies where the 2019 forecast said she would be. The lower one is the faster
// one, so ours runs ahead as it sinks and the forecast is left above and behind. The gap is drawn to be read, not to scale.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, MathUtils, Matrix4, Mesh, type LineSegments, MeshBasicMaterial, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type Group, type Object3D, type PerspectiveCamera } from 'three';
import { useMission } from '../../../store';
import { camera, damp } from '../../core/camera';
import { RoomLamp } from '../../core/RoomLamps';
import { flightClock, useClock } from '../../core/clock';
import type { CameraPose } from '../../core/contracts';
import { dressingOf, floodPicture, orderPicture, rainOfDay } from '../../core/dressing';
import { reducedMotion } from '../../core/settings';
import { skyAt } from '../../core/sky';
import { look } from '../../look/state';
import { useDispose } from '../../places/build';
import { Satellite } from '../../satellite/Satellite';
import { GroundMark } from '../../sky/GroundMark';
import { EARTH_R_KM, OUT_R, orbitView } from '../../sky/orbitView';
import { SpaceStage } from '../../sky/SpaceStage';
import { loadPicture, usePicture } from '../../sky/textures';
import { GroundPatch } from './GroundPatch';
import { PathLine, ringPoints } from './lines';
import { beatClock, BEATS, FALL_SECONDS, fell, operations, passOf, stepOps, stripOf, useOps, waits } from './ops';
import { sunUpTo } from './sun';
import { hologram } from './ghost';
import { GROUND_SPEED, phase, track } from './track';
import { AHEAD, COMING, GROUND, LAST, LAST_NEAR, LEAVE, REST, ORBIT, PASS, ARRIVE, HIT, SHIP_OUT, STORM, between, flightPose, lens, outsidePose, useViews, viewFor, type View } from './views';

/** Metres beside the satellite for a gap in kilometres: small ones can be told apart, large ones stay in view. */
export const gapNear = (km: number): number => Math.sign(km) * 1.25 * (1 - Math.exp(-Math.abs(km) / 60));
/** Kilometres as drawn from outside: small gaps larger than life so the eye finds them, large ones smaller. */
export const gapOut = (km: number): number => Math.sign(km) * 1100 * (1 - Math.exp(-Math.abs(km) / 95));
/** The label that hangs on the gap: World places it, Hud writes it. */
export const gapLabel: { el: HTMLElement | null } = { el: null };
/** Seconds a rain picture stands. */
export const RAIN_SECONDS = 0.85;
export const rainAt = (t: number, n: number): number => Math.max(0, Math.min(n - 1, Math.floor((t - 1.6) / RAIN_SECONDS)));

/** Seconds of the flight back to her from outside. */
const BACK_IN = (hurry: boolean): number => (hurry ? 0.6 : 1.3);
const Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0);
const turn = new Quaternion();
/** How far past the middle of the frame the target may slip before she holds it: this many seconds of ground, 3 km. */
const HOLD_S = 0.4;
/** Where the forecast's satellite flies while there is no gap, metres from ours. */
const GHOST = [-1.3, 0, 0.62] as const;
const frame = { p: new Vector3(), q: new Quaternion() };
const up = new Vector3(), ahead = new Vector3(), right = new Vector3(), tmp = new Vector3();
const basis = new Matrix4();
/** Her own axes in the 'outside' scene: y away from the Earth, -z the way she flies. */
function follow(): void {
  orbitView.satOut(frame.p);
  up.copy(frame.p).normalize();
  orbitView.satOut(ahead, 0.002).sub(frame.p);
  right.copy(ahead).cross(up).normalize();
  ahead.copy(up).cross(right);
  frame.q.setFromRotationMatrix(basis.makeBasis(right, up, tmp.copy(ahead).negate()));
}
/** From the nadir to a place `d` radians of orbit ahead, as the camera has to lean. */
const lean = (d: number, km: number): number => Math.atan2(EARTH_R_KM * Math.sin(d), EARTH_R_KM + km - EARTH_R_KM * Math.cos(d));

function bracketMark(): Mesh[] {
  const m = new MeshBasicMaterial({ color: new Color('#e6c68c').multiplyScalar(1.7), depthTest: false, depthWrite: false, transparent: true });
  const out: Mesh[] = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const flat of [true, false]) {
    const b = new Mesh(new BoxGeometry(flat ? 0.34 : 0.05, flat ? 0.05 : 0.34, 0.001), m);
    b.position.set(sx * (0.5 - (flat ? 0.17 : 0.025)), sy * (0.5 - (flat ? 0.025 : 0.17)), 0);
    b.renderOrder = 6;
    out.push(b);
  }
  const dot = new Mesh(new BoxGeometry(0.07, 0.07, 0.001), m);
  dot.renderOrder = 6;
  return [...out, dot];
}
/** Bits of paint, foil and glass that come off her and burn on the way: streaks in the wind. */
function sparkMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uT: { value: 0 }, uHot: { value: 0 }, uWide: { value: 0.5 } },
    vertexShader: `attribute vec3 seed; attribute float tail; uniform float uT, uHot, uWide; varying float vA;
      void main(){ float life = fract( uT * ( 0.7 + seed.y * 0.9 ) + seed.x * 17.0 ); float r = 0.07 + seed.z * 0.2 + life * 0.42 * seed.z; float a = seed.x * 6.2832;
        float back = life * life * 6.0 - tail * ( 0.05 + life * 0.5 );
        // Torn from her outline: the ends of the wings, the corners of the body.
        vec2 from = vec2( cos( a ), sin( a ) ); from /= max( abs( from.x ), abs( from.y ) );
        vec3 p = vec3( from * vec2( uWide, 0.17 ) * ( 1.0 + life * 1.5 * seed.z ) - vec2( 0.0, life * life * 0.35 ), 0.02 + back );
        vA = ( 1.0 - life ) * ( 1.0 - tail ) * step( seed.y, uHot * 1.1 );
        gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 ); }`,
    fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4( vec3( 1.0, 0.52, 0.2 ) * vA * 3.0, 1.0 ); }',
  });
}
function sparkLines(n = 150): BufferGeometry {
  const seed: number[] = [], tail: number[] = [];
  // Spread by the golden ratio: the same every time, without a pattern.
  for (let i = 0; i < n; i++) for (const e of [0, 1]) { seed.push((i * 0.61803) % 1, (i * 0.75488) % 1, (i * 0.56984) % 1); tail.push(e); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(new Float32Array(n * 6), 3));
  g.setAttribute('seed', new Float32BufferAttribute(seed, 3));
  g.setAttribute('tail', new Float32BufferAttribute(tail, 1));
  return g;
}
/** What is left of her: pieces that fall behind each at its own pace, every one with its own trail. */
function pieceMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, side: 2,
    uniforms: { uT: { value: 0 }, uG: { value: 0 }, uFade: { value: 0 } },
    vertexShader: `attribute vec3 seed; attribute vec2 at; uniform float uT, uG; varying vec2 vAt; varying float vS;
      void main(){ vAt = at; vS = seed.x;
        float late = max( 0.0, uG - seed.z * 0.22 ); float g = late * late * ( 1.6 + seed.y );
        vec3 dir = normalize( vec3( 0.5 + seed.x * 0.9, -0.16 - seed.y * 0.34, 0.8 ) );
        vec3 p = vec3( 0.0, 0.0, 0.1 ) + dir * g * 11.0;
        float len = min( g * 11.0, 0.25 + 3.4 * uG * ( 0.4 + seed.z ) );
        vec4 a = modelViewMatrix * vec4( p, 1.0 ), b = modelViewMatrix * vec4( p - dir * len + vec3( 0.0, 0.10 * len, 0.0 ), 1.0 );
        vec2 along = a.xy / a.z - b.xy / b.z; along /= max( length( along ), 1e-5 );
        vec4 q = mix( a, b, at.x );
        float w = ( 0.007 + 0.011 * seed.y ) * min( 1.0, len * 3.0 ) * ( 1.0 - 0.75 * at.x ) * ( 1.0 - 0.1 * a.z );
        q.xy += vec2( along.y, -along.x ) * at.y * w;
        gl_Position = projectionMatrix * q; }`,
    fragmentShader: `uniform float uT, uFade; varying vec2 vAt; varying float vS;
      void main(){ float side = max( 0.0, 1.0 - vAt.y * vAt.y ); float head = exp( - vAt.x * 26.0 );
        float flick = 0.8 + 0.2 * sin( uT * ( 17.0 + vS * 23.0 ) + vS * 40.0 );
        float tail = pow( max( 0.0, 1.0 - vAt.x ), 2.4 ) * ( 0.75 + 0.25 * sin( vAt.x * 60.0 * ( 0.5 + vS ) - uT * 21.0 ) );
        // Each goes out in its own time.
        float on = smoothstep( vS * 0.55, vS * 0.55 + 0.4, uFade );
        gl_FragColor = vec4( ( vec3( 1.0, 0.72, 0.42 ) * head * 7.0 + vec3( 1.0, 0.30, 0.06 ) * tail * 1.3 ) * side * flick * on, 1.0 ); }`,
  });
}
function pieceShape(n = 13, cuts = 12): BufferGeometry {
  const seed: number[] = [], at: number[] = [], index: number[] = [];
  for (let i = 0; i < n; i++) for (let c = 0; c <= cuts; c++) for (const s of [-1, 1]) {
    const v = at.length / 2;
    seed.push((i * 0.61803) % 1, (i * 0.75488) % 1, (i * 0.56984) % 1); at.push(c / cuts, s);
    if (c < cuts && s === -1) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(new Float32Array((at.length / 2) * 3), 3));
  g.setAttribute('seed', new Float32BufferAttribute(seed, 3));
  g.setAttribute('at', new Float32BufferAttribute(at, 2));
  return g.setIndex(index);
}
/** Hot air piled up in front of her in the last minutes, and the tail it leaves. */
function wakeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: 1, // the far half only: she stays solid in front of it
    uniforms: { uT: { value: 0 }, uHot: { value: 0 } },
    vertexShader: 'varying vec3 vP, vN, vV; void main(){ vP = position; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( - p.xyz ); gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float uT, uHot; varying vec3 vP, vN, vV;
      float h( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5 ); }
      float n( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main(){ float back = clamp( vP.z * 0.5 + 0.5, 0.0, 1.0 ); float a = atan( vP.y, vP.x );
        float streak = n( vec2( a * 4.0, vP.z * 1.3 - uT * 6.0 ) ) * 0.55 + n( vec2( a * 15.0, vP.z * 3.4 - uT * 14.0 ) ) * 0.45;
        streak = smoothstep( 0.3, 0.95, streak );
        float face = abs( dot( normalize( vN ), normalize( vV ) ) ); // soft at the edge: hot air has no skin
        float soft = face * face * face;
        float cap = exp( - back * 9.0 ) * soft;
        float tail = pow( 1.0 - back, 2.2 ) * ( 0.10 + streak ) * soft * smoothstep( 0.0, 0.12, back );
        vec3 c = mix( vec3( 1.0, 0.20, 0.035 ), vec3( 1.0, 0.66, 0.34 ), clamp( cap * 1.6 + tail * 0.5, 0.0, 1.0 ) );
        float body = cap * 1.3 + tail * 1.5;
        gl_FragColor = vec4( c * body * uHot * 2.3, 1.0 ); }`,
  });
}

export function World(): React.JSX.Element | null {
  const flight = useMission((s) => s.flight);
  const day = useClock((s) => Math.floor(s.day));
  const { mode, stop, beat } = useOps();
  const views = useViews();
  const want = viewFor(mode, beat, views);
  // The picture's own view: from outside we first fly back to her, then change.
  const [from, setFrom] = useState<View>('near');
  const ghost = useRef<Group>(null);
  const ship = useRef<Group>(null);
  const shipTurn = useRef<Group>(null);
  const mark = useRef<Group>(null);
  const wings = useRef<{ o: Object3D; x: number; y: number; z: number; q: Quaternion }[]>([]);
  const heat = useRef(0);
  const kpNow = useRef(0);
  /** Starlight in the Earth's shadow, and the aurora's own light from below. */
  const night = useRef(0);
  const green = useRef(0);
  /** In the last minutes: what is left of the daylight, and the light of the air itself. */
  const last = useRef(0);
  const flame = useRef(0);
  const rest = useRef(0);
  const sunset = useRef(false);
  /** The bright ground on her back while the camera stands behind her and a place comes up. */
  const back = useRef(0);
  /** The lit rim of the Earth and the first sunlight, on the side of her the camera sees at sunrise and sunset. */
  const rim = useRef(0);
  const rimAt = useRef<Group>(null);
  /** The blue of the Earth on her other side while the Sun is low. */
  const shine = useRef(0);
  const dressed = useRef(-1);
  const outK = useRef(0);
  const outAt = useRef(0);
  /** From far off she needs a light of her own, from where we look. */
  const seenBy = useRef<Group>(null);
  /** The flight's camera takes over from the pose the last move ended on, bit by bit. */
  const rest0 = useRef<{ pose: CameraPose; at: number } | null>(null);
  const holo = useMemo(hologram, []);
  useEffect(() => () => holo.drop(), [holo]);
  const [glow, setGlow] = useState(0);
  const [dark, setDark] = useState(false);
  const sky = useMemo(() => (flight ? skyAt(flight, day) : null), [flight, day]);
  const id = flight?.design.scenarioId ?? 'angola';
  const place = dressingOf(id).look;

  const lines = useMemo(() => {
    const along = new Float32Array(81 * 3);
    // A few metres of its path on either side of the pale one, gone before they reach a panel.
    const fade: number[] = [];
    for (let i = 0; i <= 80; i++) { const z = ((i - 40) / 40) ** 3 * 9; along[i * 3 + 1] = -z * z * 0.0016; along[i * 3 + 2] = z; fade.push(Math.max(0, 1 - Math.abs(z) / 2.6) ** 1.6); }
    // From outside each path is light left behind: brightest just after her, faint where she has yet to come.
    const glowing = Array.from({ length: 361 }, (_, i) => 0.16 + 0.84 * Math.exp(-(((360 - i) % 360) / 360) * 4.2));
    return {
      nearPlan: new PathLine(along, { color: '#93a6ff', width: 1.1, opacity: 0.4, gain: 1.2, fade }),
      ours: new PathLine(ringPoints(), { color: '#ffe2b0', width: 2.6, opacity: 1, gain: 2.4, fade: glowing }),
      plan: new PathLine(ringPoints(), { color: '#7f97ff', width: 2, opacity: 1, gain: 1.8, fade: glowing }),
      gap: new PathLine([0, 0, 0, 0, 1, 0], { color: '#93a6ff', width: 1.6, opacity: 0.9, gain: 1.4, dash: [0.03, 0.02] }),
    };
  }, []);
  useEffect(() => () => { for (const l of Object.values(lines)) l.drop(); }, [lines]);
  const brackets = useMemo(bracketMark, []);
  useEffect(() => () => { for (const b of brackets) { b.geometry.dispose(); (b.material as MeshBasicMaterial).dispose(); } }, [brackets]);
  const wake = useMemo(wakeMaterial, []);
  useDispose(wake);
  const wakeShape = useMemo(() => { const g = new SphereGeometry(1, 40, 28); g.rotateX(Math.PI / 2); return g; }, []);
  useDispose(wakeShape);
  const spark = useMemo(sparkMaterial, []);
  useDispose(spark);
  const sparks = useMemo(sparkLines, []);
  useDispose(sparks);
  const sparkMesh = useRef<LineSegments>(null);
  const piece = useMemo(pieceMaterial, []);
  useDispose(piece);
  const pieces = useMemo(pieceShape, []);
  useDispose(pieces);
  const pieceMesh = useRef<Mesh>(null);
  const wakeMesh = useRef<Mesh>(null);

  // ---- the ground under the camera ----
  const o = operations();
  const at = stop && (mode === 'stopped' || mode === 'answer') ? stop : null;
  const strip = stop?.kind === 'strip' ? stripOf(stop.id) : null;
  const flood = stop?.kind === 'flood-look' ? passOf(stop) : null;
  const orderPic = strip ? orderPicture(id, strip.order.opensDate) : null;
  // Radar looks through the cloud, so under it lies the ground as last seen, for finding the way.
  const radar = flight?.design.parts.camera === 'camera-radar';
  const floodPic = flood ? (radar ? null : floodPicture(id, flood.date)) ?? orderPicture(id, flood.date) : null;
  const below = floodPic ?? orderPic;
  const belowTex = usePicture(below?.src);
  const rain = useMemo(() => (stop?.kind === 'event' && flight ? rainOfDay(id, dressingOf(id).eventDate ?? '') : []), [stop?.kind, flight, id]);
  const [hour, setHour] = useState(0);
  const rainTex = usePicture(rain[hour]?.src);
  useEffect(() => { for (const r of rain) void loadPicture(r.src); }, [rain]);

  const started = useRef(false);
  if (flight && !started.current) { started.current = true; if (Math.abs(orbitView.view.altitudeKm - flight.design.orbit.altitudeKm) > 1) orbitView.start(flight.design.orbit.type, flight.design.orbit.altitudeKm); }

  // ---- views: what the camera does when the moment changes ----
  const shot = want !== 'near' ? want : mode === 'ending' || mode === 'over' ? 'last' : beat === 'coming' ? 'coming' : stop?.kind === 'storm' && at ? (beat === 'through' ? 'hit' : beat === 'alert' ? 'arrive' : 'storm') : 'near';
  const wide = beat === 'rain' ? 430 : flood && !radar ? 104 : 33; // the frame lies well inside NASA's picture
  useEffect(() => {
    if (from !== 'outside' || want === 'outside') return undefined;
    let on = true;
    // The way back is the way out (useFrame), a little faster.
    const wait = setTimeout(() => { if (on) setFrom(want); }, reducedMotion() ? 0 : BACK_IN(Boolean(at)) * 1000);
    return () => { on = false; clearTimeout(wait); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, from]);
  useEffect(() => { if (from === 'outside' || from === want) return; if (from === 'down') { if (useOps.getState().stop?.kind === 'strip' && !reducedMotion()) track.next(); else track.face(); } setFrom(want); }, [want, from]);
  const was = useRef<View>('near');
  useLayoutEffect(() => {
    const before = was.current;
    was.current = from;
    rest0.current = null;
    if (from === 'outside') {
      if (before === 'outside') return;
      follow();
      camera.frame = frame;
      outK.current = reducedMotion() ? 1 : 0;
      void camera.to(LEAVE, { seconds: 0 });
      return;
    }
    camera.frame = null;
    if (from !== want) return;
    if (before === 'outside') void camera.to(ORBIT, { seconds: 0 });
    if (shot === 'down') {
      const km = orbitView.view.altitudeKm;
      camera.frame = at ? PASS : AHEAD;
      if (at) { void camera.to(lens(wide * (beat === 'rain' ? 2.6 : 2.4), km), { seconds: 0 }); void camera.to(lens(wide, km), { seconds: 1.5 }); }
      else { void camera.to({ ...GROUND, fov: 60 }, { seconds: 0 }); void camera.to(GROUND, { seconds: 1.8 }); }
      return;
    }
    const pose: CameraPose = shot === 'coming' ? COMING : shot === 'arrive' ? ARRIVE : shot === 'storm' ? STORM : shot === 'hit' ? HIT : shot === 'last' ? (fell() ? LAST : REST) : before === 'down' ? flightPose(reducedMotion() ? -0.6 : phase()) : ORBIT;
    // Up from the lens is a cut; between places near her the camera moves.
    void camera.to(pose, { seconds: before === 'down' ? 0 : shot === 'last' ? 4.5 : shot === 'arrive' ? 2.8 : shot === 'hit' ? 1.1 : shot === 'coming' ? 1.7 : 2.1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, shot, wide]);
  useEffect(() => () => { camera.frame = null; }, []);

  useFrame(({ clock, camera: cam, size }, raw) => {
    if (!flight) return;
    const dt = Math.min(raw, 0.1);
    const s = useOps.getState();
    const now = skyAt(flight, useClock.getState().day);
    const v = orbitView.view;
    v.altitudeKm = now.altitudeKm;
    const k = stepOps(flightClock.held ? 0 : dt); // the menu stops a pass too

    // ---- where she is ----
    if (track.following && s.stop && s.stop.kind !== 'storm' && s.stop.kind !== 'event') {
      const rest = -BEATS.centreAt * GROUND_SPEED;
      if (s.beat === 'coming') { const x = Math.min(1, beatClock.t / beatClock.coming); track.offset = rest - 0.09 - 0.28 * (1 - x) ** 2; }
      else if (s.beat === 'framing') {
        // At the ground's true speed up to the middle; then she turns with the place, so that it never leaves the frame.
        const past = beatClock.t - BEATS.centreAt;
        track.offset = (past < 0 ? past : waits() ? 0 : HOLD_S * (1 - Math.exp(-past / HOLD_S))) * GROUND_SPEED;
      }
    }
    track.step(dt, flightClock.playing && s.mode === 'flying' ? 0.05 + 0.028 * useClock.getState().speed : 0);

    // ---- the storm in the sky ----
    const storms = o?.storms;
    const kpStorm = s.stop?.kind === 'storm' && s.mode !== 'flying' ? storms?.find((x) => x.id === s.stop!.id)?.kp : s.passing?.storm?.kp;
    kpNow.current = damp(kpNow.current, kpStorm ?? Math.min(now.kp ?? 0, 5), kpStorm ? 1.4 : 0.8, dt);
    v.kp = kpNow.current;
    night.current = orbitView.from === 'outside' ? 0 : 1 - orbitView.lit;
    last.current = s.mode === 'ending' && fell() ? 1 : 0;
    rest.current = (s.mode === 'ending' || s.mode === 'over') && !fell() ? 1 : 0;
    back.current = damp(back.current, s.beat === 'coming' ? orbitView.lit : 0, 3, dt);
    const ph = phase() * (180 / Math.PI), near = orbitView.from === 'near' && !last.current && !rest.current && s.stop?.kind !== 'storm' ? 1 : 0;
    const swell = (a: number, b: number, c: number, d: number): number => near * MathUtils.smoothstep(ph, a, b) * (1 - MathUtils.smoothstep(ph, c, d));
    const up1 = swell(-121, -115, -100, -72), down1 = swell(78, 100, 116, 121);
    rim.current = (up1 + down1) * (0.1 + 0.9 * orbitView.lit);
    shine.current = swell(-135, -116, -95, -70) + swell(80, 100, 120, 140);
    // It stands close to her edge, so that it grazes: hot there and gone a hand further on. It moves with the Sun, and its glint over the cells.
    const low = MathUtils.clamp((119 - Math.abs(ph)) / 40, 0, 1), sway = Math.sin(clock.elapsedTime * 0.23) * 0.12;
    rimAt.current?.position.set(-0.66 + 0.12 * low + sway, -0.05 + 0.5 * low, ph < 0 ? 0.24 : -0.24);
    green.current = orbitView.from === 'outside' || v.sun.y > 0 ? 0 : MathUtils.smoothstep(v.kp, 6, 9);

    // ---- her own movements ----
    // The hours after the call. Riding it out she is knocked about; in safe mode she turns her edge to it and goes dark.
    const answered = s.mode === 'answer' ? storms?.find((x) => x.id === s.stop?.id)?.policy : undefined;
    const hit = answered === 'ride-out' && s.beat === 'through' ? Math.sin(Math.min(1, beatClock.t / BEATS.through) * Math.PI) : 0;
    if (hit) camera.shake(dt * 1.1 * hit);
    // Her lights drop out twice while she is hit.
    const cut = hit > 0 && ((beatClock.t > 0.9 && beatClock.t < 1.25) || (beatClock.t > 2 && beatClock.t < 2.6));
    if (cut !== dark) setDark(cut);
    heat.current = MathUtils.smoothstep(k, 0.24, 0.66);
    if (Math.abs(glow - heat.current) > 0.03) setGlow(heat.current);
    if (k > 0.3 && k < 0.95) camera.shake(dt * 1.25 * k);
    const t = clock.elapsedTime;
    const g = ship.current, tilt = shipTurn.current;
    const out = orbitView.from === 'outside';
    if (out) follow();
    outK.current = out ? (reducedMotion() ? 1 : MathUtils.smoothstep(outAt.current, 0.1, 0.9)) : 0;
    const big = out ? MathUtils.lerp(SHIP_OUT.start, SHIP_OUT.end, outK.current) : 1;
    if (out) seenBy.current?.position.set(...camera.pose.position).setLength(1.6);
    const gone = Math.max(0, (k - 0.8) / 0.2);
    if (g && tilt) {
      if (out) { g.position.copy(frame.p); g.quaternion.copy(frame.q); } else { g.position.set(gone * gone * 5, -gone * gone * 2.2, gone * gone * 8); g.quaternion.identity(); }
      g.scale.setScalar(big);
      const aim = s.beat === 'coming' || s.beat === 'framing' ? lean(-track.offset, now.altitudeKm) : 0;
      const tumble = Math.max(0, k - 0.5);
      // Her wheels hold her loosely: she swings a few degrees, slowly, and the Sun walks over her cells.
      const drift = s.beat ? 0.012 : reducedMotion() ? 0.008 : 0.05;
      tilt.rotation.x = damp(tilt.rotation.x, aim + Math.sin(t * 0.13) * drift + hit * 0.05 * Math.sin(t * 5.3) + tumble * tumble * 14, s.beat ? 3.2 : 1.6, dt);
      tilt.rotation.y = damp(tilt.rotation.y, Math.sin(t * 0.087 + 1) * drift * 1.5 + tumble * 1.2 + (answered === 'safe-mode' ? 0.95 : 0) + hit * 0.06 * Math.sin(t * 3.7), 1.8, dt);
      tilt.rotation.z = Math.sin(t * 0.071 + 2) * drift + tumble * tumble * 7;
      g.visible = k < 0.9 && !(from === 'down');
    }
    // The wings tear away one after the other.
    wings.current.forEach((w, i) => {
      const tear = 0.58 + i * 0.1, side = i ? -1 : 1;
      const off = Math.max(0, k - tear) * 24;
      // The air bends them back first, shaking; then the hinge goes and the wing turns over and over behind her.
      const bend = MathUtils.smoothstep(k, 0.34, tear) ** 2;
      const flutter = bend * 0.07 * Math.sin(t * 23 + i * 2) * (reducedMotion() ? 0 : 1);
      w.o.quaternion.copy(w.q).premultiply(turn.setFromAxisAngle(Y, -side * (bend * 0.85 + flutter + off * 0.9)));
      if (off) w.o.quaternion.premultiply(turn.setFromAxisAngle(X, off * 1.3));
      w.o.position.set(w.x + side * off * 0.16, w.y + off * 0.1, w.z + off * off * 0.55);
      w.o.visible = off < 6;
    });
    if (wakeMesh.current) {
      const hot = MathUtils.smoothstep(k, 0.26, 0.66) * (1 - MathUtils.smoothstep(k, 0.8, 0.9));
      wake.uniforms.uT!.value = t;
      wake.uniforms.uHot!.value = hot;
      flame.current = hot * (0.86 + 0.14 * Math.sin(t * 7.1) * Math.sin(t * 4.3));
      wakeMesh.current.visible = hot > 0.004;
      // Tight on her leading faces; narrower once the wings are gone.
      const wide = 1 - 0.38 * MathUtils.smoothstep(k, 0.62, 0.74), long = 0.9 + hot * 2.4;
      wakeMesh.current.scale.set(0.42 * wide, 0.36 * wide, long);
      wakeMesh.current.position.set(0, 0, long - 0.24);
      spark.uniforms.uT!.value = t;
      spark.uniforms.uHot!.value = MathUtils.smoothstep(k, 0.34, 0.64) * (1 - MathUtils.smoothstep(k, 0.82, 0.9));
      spark.uniforms.uWide!.value = MathUtils.lerp(0.46, 0.11, MathUtils.smoothstep(k, 0.58, 0.72));
      if (sparkMesh.current) sparkMesh.current.visible = hot > 0.004;
    }

    if (pieceMesh.current) {
      const past = last.current ? s.fall / FALL_SECONDS : 0; // runs on a little into the silence
      const g = Math.max(0, (past - 0.8) / 0.2);
      pieceMesh.current.visible = g > 0;
      piece.uniforms.uT!.value = t;
      piece.uniforms.uG!.value = g;
      piece.uniforms.uFade!.value = 1 - MathUtils.smoothstep(past, 0.9, 1.1);
    }
    // The Sun goes down behind the Earth as she breaks: the pieces burn against the dark.
    if (last.current && k > 0.6 && !sunset.current) { sunset.current = true; track.sunrise(-2.25); }
    if (sunset.current && last.current) look.exposure = 1; // the eye is on the fire and does not open to the dark
    // The camera comes in slowly while the fire grows, and stays behind when she breaks.
    if (last.current && shot === 'last' && !camera.moving && k < 1) {
      const c = MathUtils.smootherstep(k, 0.22, 0.7);
      const mix3 = (a: readonly number[], b: readonly number[]): [number, number, number] => [0, 1, 2].map((i) => MathUtils.lerp(a[i]!, b[i]!, c)) as [number, number, number];
      camera.hold({ ...LAST, position: mix3(LAST.position, LAST_NEAR.position), target: mix3(LAST.target, LAST_NEAR.target), keep: MathUtils.lerp(LAST.keep!, LAST_NEAR.keep!, c) });
    }

    // ---- the forecast's satellite and the two paths ----
    const gap = now.ghostAltitudeKm === null || k > 0.02 ? null : now.ghostAltitudeKm - now.altitudeKm;
    const seen = gap !== null && from !== 'down' && !(s.stop?.kind === 'storm' && s.mode !== 'flying');
    const h = ghost.current;
    const L = lines;
    L.nearPlan.visible = !out && seen && Math.abs(gap ?? 0) > 0.3 && s.beat !== 'coming';
    L.ours.visible = out;
    L.plan.visible = L.gap.visible = out && seen;
    if (h) {
      // The pale one is a drawing, not a lamp: fainter where there is less light to see it by.
      if (t - dressed.current > 1 || t < dressed.current) { dressed.current = t; holo.dress(h); }
      holo.set(out ? 1.1 : 0.055 + 0.7 * orbitView.lit, reducedMotion() ? 0 : t);
      L.nearPlan.material.opacity = 0.14 + 0.26 * orbitView.lit;
      h.visible = seen && Math.abs(gap ?? 0) > 0.3 && s.beat !== 'coming';
      if (gap !== null) {
        if (out) {
          const km = gapOut(gap);
          orbitView.satOut(h.position, -0.26, now.altitudeKm + km);
          h.quaternion.copy(frame.q).multiply(turn.setFromAxisAngle(X, 0.26 * outK.current));
          h.scale.setScalar(big);
          L.gap.position.copy(frame.p);
          L.gap.quaternion.copy(frame.q);
          const units = (km / EARTH_R_KM) * OUT_R;
          L.gap.put([0, 0, 0, 0, units, 0]);
          L.plan.scale.setScalar(OUT_R * (1 + (now.altitudeKm + km) / EARTH_R_KM));
        } else {
          const y = gapNear(gap), far = Math.abs(y);
          // Placed so that it crosses clear sky, up and back from her, and never passes under a panel.
          if (h.scale.x !== 1 || h.position.length() > 5) h.position.set(GHOST[0], GHOST[1], GHOST[2]);
          const [dx, dy, dz] = [GHOST[0] - far * 0.26, GHOST[1] + y * 0.23, GHOST[2] + far * 1.2];
          h.position.set(damp(h.position.x, dx, 2, dt), damp(h.position.y, dy, 2, dt), damp(h.position.z, dz, 2, dt));
          h.quaternion.identity();
          h.scale.setScalar(1);
          L.nearPlan.position.copy(h.position);
        }
      }
    }
    if (out) { L.ours.quaternion.copy(frame.q); L.plan.quaternion.copy(frame.q); L.ours.scale.setScalar(OUT_R * (1 + now.altitudeKm / EARTH_R_KM)); }
    const label = gapLabel.el;
    if (label) {
      const on = Math.abs(gap ?? 0) >= 1 && (out ? L.gap.visible && outK.current > 0.6 : Boolean(h?.visible) && s.mode === 'flying' && !camera.moving && Math.abs(gap ?? 0) >= 4);
      let inside = true;
      if (on && h) {
        tmp.copy(h.position);
        if (out) tmp.lerp(frame.p, 0.35); else tmp.x -= 0.26;
        tmp.project(cam as PerspectiveCamera);
        inside = tmp.z < 1 && Math.abs(tmp.x) < 0.96 && Math.abs(tmp.y) < 0.9;
        const beside = out ? Math.max(40, size.height * 0.085) : 14;
        // On the side with room for it: away from the telemetry, and never over the edge of a phone.
        const x = ((tmp.x + 1) / 2) * size.width, w = label.offsetWidth, rtl = document.documentElement.dir === 'rtl';
        const left = rtl ? x - beside - w > 8 : x + beside + w > size.width - 8;
        label.style.transform = `translate(${left ? x - beside - w : x + beside}px, ${((1 - tmp.y) / 2) * size.height - 14}px)`;
      }
      label.style.opacity = on && inside ? '1' : '0';
    }
    if (mark.current) mark.current.visible = s.beat === 'coming' || s.beat === 'rain' || out;

    // ---- a camera that is never quite still ----
    const free = from === 'near' && want === 'near' && shot === 'near';
    if (from === 'outside' && !camera.moving) {
      // Out and back along one path that always has the Earth in view: 0 beside her, 1 the whole Earth.
      const far = outsidePose(orbitView.view.sun, frame.p.length());
      outAt.current = MathUtils.clamp(outAt.current + dt / (want === 'outside' ? 3 : -BACK_IN(Boolean(at))), 0, 1);
      const k = reducedMotion() ? 1 : MathUtils.smootherstep(outAt.current, 0, 1);
      camera.hold(k < 1 ? between(LEAVE, far, k) : far);
    } else outAt.current = 0;
    if (free && !camera.moving) {
      const calm = reducedMotion();
      rest0.current ??= { pose: camera.pose, at: t };
      const since = t - rest0.current.at, k = calm ? 1 : MathUtils.smootherstep(since, 0, 5);
      // Before the clock runs she stands as the launch left her. With reduced motion one view is held.
      const go = s.mode === 'ready' ? ORBIT : flightPose(calm ? -0.6 : phase());
      const p = k < 1 ? between(rest0.current.pose, go, k) : go;
      camera.hold(calm ? p : { ...p, position: [p.position[0], p.position[1] + Math.sin(since * 0.11) * 0.02, p.position[2]] });
    }
    if (s.beat === 'rain') { const i = rainAt(beatClock.t, rain.length); if (i !== hour) setHour(i); } else if (hour) setHour(0);
  });

  if (!flight || !sky) return null;
  const d = flight.design;
  const sun = sunUpTo(sky.date)[0];
  const image = sun ? { src: sun.src, date: sun.date, wavelength: sun.wavelength, credit: sun.credit, standIn: false } : sky.sunImage;
  const storm = stop?.kind === 'storm' && mode === 'answer' ? o?.storms.find((x) => x.id === stop.id) : undefined;
  const asleep = storm?.policy === 'safe-mode' || (beat === 'told' && Boolean(storm?.reset));
  const down = from === 'down' && Boolean(at);
  return (
    <>
      {/* before SpaceStage: they use the same moment of the track as the Earth does */}
      <GroundPatch picture={belowTex} box={below?.bbox ?? [0, 0, 1, 1]} gain={(flood ?? (stop?.kind === 'strip' ? passOf(stop) : null))?.daylight === false ? 0.16 : flood ? 0.95 : 0.9} month={Number(sky.date.slice(5, 7))} cloudy={Boolean(floodPic) && below?.place === 'flood'} show={(down || (beat === 'coming' && Boolean(flood) && !radar)) && Boolean(below) && stop?.kind !== 'event'} />
      <GroundPatch picture={rainTex} box={rain[0]?.bbox ?? [0, 0, 1, 1]} rain show={down && beat === 'rain' && rain.length > 0} />
      <SpaceStage month={Number(sky.date.slice(5, 7))} sunImage={image} from={from} />
      <group ref={ship}>
        <group ref={shipTurn}>
          <Satellite formFactor={d.formFactor} parts={d.parts} deploy={1} power={glow > 0.86 ? 'off' : glow > 0.52 || asleep || dark ? 'safe' : 'on'} heat={glow}
            onNodes={(n) => { wings.current = ['wing_px', 'wing_nx'].map((w) => n.get(w)).filter((x): x is Object3D => Boolean(x)).map((x) => ({ o: x, x: x.position.x, y: x.position.y, z: x.position.z, q: x.quaternion.clone() })); }} />
        </group>
        <mesh ref={wakeMesh} geometry={wakeShape} material={wake} visible={false} frustumCulled={false} renderOrder={5} />
        <lineSegments ref={sparkMesh} geometry={sparks} material={spark} visible={false} frustumCulled={false} renderOrder={6} />
        <RoomLamp position={[1.3, 1.1, -1.5]} color="#9db4e6" intensity={1.5} distance={9} gain={night} />
        <RoomLamp position={[-1.7, 0.9, -1.3]} color="#8fa9de" intensity={22} distance={12} gain={last} />
        <RoomLamp position={[-1.7, 0.9, 1.3]} color="#8fa9de" intensity={15} distance={12} gain={rest} />
        <group ref={rimAt}><RoomLamp position={[0, 0, 0]} color="#ffab66" intensity={1.15} distance={6} gain={rim} /></group>
        <group ref={seenBy}><RoomLamp position={[0, 0, 0]} color="#fff1dc" intensity={380} distance={60} gain={outK} /></group>
        <RoomLamp position={[1.5, -1.2, 0.7]} color="#3f78e0" intensity={9} distance={9} gain={shine} />
        <RoomLamp position={[1.1, -0.9, 1.7]} color="#dfe6ee" intensity={13} distance={12} gain={back} />
        <RoomLamp position={[-0.35, 0.12, -0.95]} color="#ff8038" intensity={6} distance={7} gain={flame} />
        <RoomLamp position={[0.1, -0.75, -0.35]} color="#ff5a1e" intensity={7} distance={6} gain={flame} />
        <RoomLamp position={[-0.2, -2.3, 0.1]} color="#46f09a" intensity={6} distance={12} gain={green} />
      </group>
      <mesh ref={pieceMesh} geometry={pieces} material={piece} visible={false} frustumCulled={false} renderOrder={7} />
      <group ref={ghost} position={[GHOST[0], GHOST[1], GHOST[2]]} visible={false}><Satellite formFactor={d.formFactor} parts={d.parts} deploy={1} power="off" ghost /></group>
      {Object.entries(lines).map(([name, l]) => <primitive key={name} object={l} dispose={null} />)}
      <group ref={mark} visible={false}><GroundMark lat={place.lat} lon={place.lon} size={0.05}>{brackets.map((b, i) => <primitive key={i} object={b} />)}</GroundMark></group>
    </>
  );
}
