// Orbit in 3D, in three views: beside the satellite, the two paths from outside, and straight down through the camera.
// She flies on her own line; the pale one flies where the 2019 forecast said she would be. The lower one is the faster
// one, so ours runs ahead as it sinks and the forecast is left above and behind. The gap is drawn to be read, not to scale.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BoxGeometry, Color, MathUtils, Matrix4, Mesh, MeshBasicMaterial, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type Group, type Object3D, type PerspectiveCamera } from 'three';
import { useMission } from '../../../store';
import { camera, damp } from '../../core/camera';
import { RoomLamp } from '../../core/RoomLamps';
import { flightClock, useClock } from '../../core/clock';
import type { CameraPose } from '../../core/contracts';
import { dressingOf, floodPicture, orderPicture, rainOfDay } from '../../core/dressing';
import { reducedMotion } from '../../core/settings';
import { skyAt } from '../../core/sky';
import { useDispose } from '../../places/build';
import { Satellite } from '../../satellite/Satellite';
import { GroundMark } from '../../sky/GroundMark';
import { DOWN_POSE, EARTH_R_KM, OUT_R, orbitView } from '../../sky/orbitView';
import { SpaceStage } from '../../sky/SpaceStage';
import { loadPicture, usePicture } from '../../sky/textures';
import { GroundPatch } from './GroundPatch';
import { PathLine, ringPoints } from './lines';
import { beatClock, BEATS, fell, operations, passOf, stepOps, stripOf, useOps, waits } from './ops';
import { sunUpTo } from './sun';
import { GROUND_SPEED, track } from './track';
import { COMING, LAST, LEAVE, REST, ORBIT, OUTSIDE, SHIP_OUT, STORM, lens, useViews, viewFor, type View } from './views';

/** Metres beside the satellite for a gap in kilometres: small ones can be told apart, large ones stay in view. */
export const gapNear = (km: number): number => Math.sign(km) * 1.25 * (1 - Math.exp(-Math.abs(km) / 60));
/** Kilometres as drawn from outside: small gaps larger than life so the eye finds them, large ones smaller. */
export const gapOut = (km: number): number => Math.sign(km) * 330 * (1 - Math.exp(-Math.abs(km) / 95));
/** The label that hangs on the gap: World places it, Hud writes it. */
export const gapLabel: { el: HTMLElement | null } = { el: null };
/** Seconds a rain picture stands. */
export const RAIN_SECONDS = 0.85;
export const rainAt = (t: number, n: number): number => Math.max(0, Math.min(n - 1, Math.floor((t - 1.6) / RAIN_SECONDS)));

const Y = new Vector3(0, 1, 0);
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
/** Hot air piled up in front of her in the last minutes, and the tail it leaves. */
function wakeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, side: 2, // no seam where the shell meets a panel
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
        float body = cap * 0.7 + tail * 0.8;
        gl_FragColor = vec4( c * body * uHot * 1.5, 1.0 ); }`,
  });
}

export function World(): React.JSX.Element | null {
  const flight = useMission((s) => s.flight);
  const day = useClock((s) => Math.floor(s.day));
  const { mode, stop, beat } = useOps();
  const views = useViews();
  const want = viewFor(mode, beat, stop?.kind, views);
  // The picture's own view: from outside we first fly back to her, then change.
  const [from, setFrom] = useState<View>('near');
  const ghost = useRef<Group>(null);
  const ship = useRef<Group>(null);
  const shipTurn = useRef<Group>(null);
  const mark = useRef<Group>(null);
  const wings = useRef<{ o: Object3D; x: number; y: number; z: number }[]>([]);
  const heat = useRef(0);
  const kpNow = useRef(0);
  /** Starlight in the Earth's shadow, and the aurora's own light from below. */
  const night = useRef(0);
  const green = useRef(0);
  /** In the last minutes: what is left of the daylight, and the light of the air itself. */
  const last = useRef(0);
  const flame = useRef(0);
  const rest = useRef(0);
  const pale = useRef<{ of: number; list: Color[] }>({ of: -1, list: [] });
  const outK = useRef(0);
  const restSince = useRef(0);
  const [glow, setGlow] = useState(0);
  const sky = useMemo(() => (flight ? skyAt(flight, day) : null), [flight, day]);
  const id = flight?.design.scenarioId ?? 'angola';
  const look = dressingOf(id).look;

  const lines = useMemo(() => {
    const along = new Float32Array(81 * 3);
    for (let i = 0; i <= 80; i++) { const z = (i - 40) * 1.4; along[i * 3 + 1] = -z * z * 0.0016; along[i * 3 + 2] = z; }
    return {
      nearPlan: new PathLine(along, { color: '#93a6ff', width: 1.6, opacity: 0.4, gain: 1.4 }),
      ours: new PathLine(ringPoints(), { color: '#f3ead9', width: 2.4, opacity: 0.95, gain: 1.7 }),
      plan: new PathLine(ringPoints(), { color: '#93a6ff', width: 2.6, opacity: 0.95, gain: 1.6 }),
      gap: new PathLine([0, 0, 0, 0, 1, 0], { color: '#93a6ff', width: 1.6, opacity: 0.9, gain: 1.4, dash: [0.03, 0.02] }),
    };
  }, []);
  useEffect(() => () => { for (const l of Object.values(lines)) l.drop(); }, [lines]);
  const brackets = useMemo(bracketMark, []);
  const wake = useMemo(wakeMaterial, []);
  useDispose(wake);
  const wakeShape = useMemo(() => { const g = new SphereGeometry(1, 40, 28); g.rotateX(Math.PI / 2); return g; }, []);
  useDispose(wakeShape);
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
  const shot = want !== 'near' ? want : mode === 'ending' || mode === 'over' ? 'last' : beat === 'coming' ? 'coming' : stop?.kind === 'storm' && at ? 'storm' : 'near';
  const wide = beat === 'rain' ? 430 : flood && !radar ? 150 : 51;
  useEffect(() => {
    if (from !== 'outside' || want === 'outside') return undefined;
    let on = true;
    void camera.to(LEAVE, { seconds: at ? 0.55 : 1.5, ease: 'inOut' }).then(() => { if (on) setFrom(want); });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, from]);
  useEffect(() => { if (from !== 'outside' && from !== want) setFrom(want); }, [want, from]);
  const was = useRef<View>('near');
  useLayoutEffect(() => {
    const before = was.current;
    was.current = from;
    restSince.current = -1;
    if (from === 'outside') {
      if (before === 'outside') return;
      follow();
      camera.frame = frame;
      outK.current = reducedMotion() ? 1 : 0;
      void camera.to(LEAVE, { seconds: 0 });
      void camera.to(OUTSIDE, { seconds: 2.6 });
      return;
    }
    camera.frame = null;
    if (from !== want) return;
    if (before === 'outside') void camera.to(ORBIT, { seconds: 0 });
    if (shot === 'down') {
      const km = orbitView.view.altitudeKm;
      if (at) { void camera.to(lens(wide * (beat === 'rain' ? 2.6 : 9), km), { seconds: 0 }); void camera.to(lens(wide, km), { seconds: 1.5 }); }
      else { void camera.to({ ...DOWN_POSE, fov: 60 }, { seconds: 0 }); void camera.to(DOWN_POSE, { seconds: 1.8 }); }
      return;
    }
    const pose: CameraPose = shot === 'coming' ? COMING : shot === 'storm' ? STORM : shot === 'last' ? (fell() ? LAST : REST) : ORBIT;
    // Up from the lens is a cut; between places near her the camera moves.
    void camera.to(pose, { seconds: before === 'down' ? 0 : shot === 'last' ? 4.5 : shot === 'coming' ? 1.7 : 2.1 });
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
    const k = stepOps(dt);

    // ---- where she is ----
    if (track.following && s.stop && s.stop.kind !== 'storm' && s.stop.kind !== 'event') {
      const rest = -BEATS.centreAt * GROUND_SPEED;
      if (s.beat === 'coming') { const x = Math.min(1, beatClock.t / beatClock.coming); track.offset = rest - 0.09 - 0.28 * (1 - x) ** 2; }
      else if (s.beat === 'framing') track.offset = (Math.min(beatClock.t, waits() ? BEATS.centreAt : 99) - BEATS.centreAt) * GROUND_SPEED;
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
    green.current = orbitView.from === 'outside' || v.sun.y > 0 ? 0 : MathUtils.smoothstep(v.kp, 6, 9);

    // ---- her own movements ----
    // The hours after the call. Riding it out she is knocked about; in safe mode she turns her edge to it and goes dark.
    const answered = s.mode === 'answer' ? storms?.find((x) => x.id === s.stop?.id)?.policy : undefined;
    const hit = answered === 'ride-out' && s.beat === 'through' ? Math.sin(Math.min(1, beatClock.t / BEATS.through) * Math.PI) : 0;
    if (hit) camera.shake(dt * 1.1 * hit);
    heat.current = MathUtils.smoothstep(k, 0.22, 0.8) * 0.46;
    if (Math.abs(glow - heat.current) > 0.03) setGlow(heat.current);
    if (k > 0.3 && k < 0.95) camera.shake(dt * 1.25 * k);
    const t = clock.elapsedTime;
    const g = ship.current, tilt = shipTurn.current;
    const out = orbitView.from === 'outside';
    if (out) follow();
    outK.current = out ? damp(outK.current, from !== want ? 0 : 1, from !== want ? 5 : 1.5, dt) : 0;
    const big = out ? MathUtils.lerp(SHIP_OUT.start, SHIP_OUT.end, outK.current) : 1;
    const gone = MathUtils.smoothstep(k, 0.84, 1);
    if (g && tilt) {
      if (out) { g.position.copy(frame.p); g.quaternion.copy(frame.q); } else { g.position.set(gone * 1.5, -gone * 9, -gone * 38); g.quaternion.identity(); }
      g.scale.setScalar(big);
      const aim = s.beat === 'coming' || s.beat === 'framing' ? lean(-track.offset, now.altitudeKm) : 0;
      const tumble = Math.max(0, k - 0.5);
      tilt.rotation.x = damp(tilt.rotation.x, aim + Math.sin(t * 0.21) * 0.012 + hit * 0.05 * Math.sin(t * 5.3) + tumble * tumble * 14, s.beat ? 3.2 : 1.6, dt);
      tilt.rotation.y = damp(tilt.rotation.y, Math.sin(t * 0.13) * 0.02 + tumble * 1.2 + (answered === 'safe-mode' ? 0.95 : 0) + hit * 0.06 * Math.sin(t * 3.7), 1.8, dt);
      tilt.rotation.z = Math.sin(t * 0.17) * 0.01 + tumble * tumble * 7;
      g.visible = k < 0.99 && !(from === 'down');
    }
    // The wings tear away one after the other.
    wings.current.forEach((w, i) => {
      const off = Math.max(0, k - (0.6 + i * 0.075)) * 24;
      w.o.position.set(w.x + (i ? -1 : 1) * off * 0.12, w.y + off * 0.1, w.z + off * off * 0.55);
      w.o.visible = off < 6;
    });
    if (wakeMesh.current) {
      const hot = MathUtils.smoothstep(k, 0.34, 0.78) * (1 - MathUtils.smoothstep(k, 0.9, 1));
      wake.uniforms.uT!.value = t;
      wake.uniforms.uHot!.value = hot;
      flame.current = hot * (0.86 + 0.14 * Math.sin(t * 7.1) * Math.sin(t * 4.3));
      wakeMesh.current.visible = hot > 0.004;
      wakeMesh.current.scale.set(0.4, 0.34, 1.0 + hot * 2.4);
      wakeMesh.current.position.set(0, 0, 0.72 + hot * 2.2);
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
      if (t - pale.current.of > 1 || t < pale.current.of) {
        const list = new Set<Color>();
        h.traverse((x) => { const c = ((x as Mesh).material as ShaderMaterial | undefined)?.uniforms?.uColor?.value as Color | undefined; if (c?.isColor) list.add(c); });
        pale.current = { of: t, list: [...list] };
      }
      const faint = out ? 0.8 : 0.045 + 0.475 * orbitView.lit;
      for (const c of pale.current.list) c.set('#93a6ff').multiplyScalar(faint);
      L.nearPlan.material.opacity = 0.14 + 0.26 * orbitView.lit;
      h.visible = seen && Math.abs(gap ?? 0) > 0.3 && s.beat !== 'coming';
      if (gap !== null) {
        if (out) {
          const km = gapOut(gap);
          orbitView.satOut(h.position, -0.012, now.altitudeKm + km);
          h.quaternion.copy(frame.q);
          h.scale.setScalar(big);
          L.gap.position.copy(frame.p);
          L.gap.quaternion.copy(frame.q);
          const units = (km / EARTH_R_KM) * OUT_R;
          L.gap.put([0, 0, 0, 0, units, 0.012 * OUT_R]);
          L.plan.scale.setScalar(OUT_R * (1 + (now.altitudeKm + km) / EARTH_R_KM));
        } else {
          const y = gapNear(gap), far = Math.abs(y);
          // Placed so that it crosses clear sky, up and back from her, and never passes under a panel.
          if (h.scale.x !== 1 || h.position.length() > 5) h.position.set(GHOST[0], GHOST[1], GHOST[2]);
          const [dx, dy, dz] = [GHOST[0] - far * 0.32, GHOST[1] + y * 0.34, GHOST[2] + far * 0.86];
          h.position.set(damp(h.position.x, dx, 2, dt), damp(h.position.y, dy, 2, dt), damp(h.position.z, dz, 2, dt));
          h.quaternion.identity();
          h.scale.setScalar(1);
          L.nearPlan.position.set(h.position.x, h.position.y, 0);
        }
      }
    }
    if (out) { L.ours.quaternion.copy(frame.q); L.plan.quaternion.copy(frame.q); L.ours.scale.setScalar(OUT_R * (1 + now.altitudeKm / EARTH_R_KM)); }
    const label = gapLabel.el;
    if (label) {
      const on = L.gap.visible && outK.current > 0.6 && Math.abs(gap ?? 0) >= 1;
      label.style.opacity = on ? '1' : '0';
      if (on && h) {
        tmp.copy(h.position).lerp(frame.p, 0.5).project(cam as PerspectiveCamera);
        // On the side with room for it: away from the telemetry, and never over the edge of a phone.
        const x = ((tmp.x + 1) / 2) * size.width, w = label.offsetWidth, rtl = document.documentElement.dir === 'rtl';
        const left = rtl ? x - 40 - w > 8 : x + 40 + w > size.width - 8;
        label.style.transform = `translate(${left ? x - 40 - w : x + 40}px, ${((1 - tmp.y) / 2) * size.height - 14}px)`;
      }
    }
    if (mark.current) mark.current.visible = s.beat === 'coming' || s.beat === 'rain' || out;

    // ---- a camera that is never quite still ----
    if (from === 'near' && want === 'near' && shot === 'near' && !camera.moving && !reducedMotion()) {
      if (restSince.current < 0) restSince.current = t;
      const a = Math.sin((t - restSince.current) * 0.05) * 0.17;
      const rise = Math.sin((t - restSince.current) * 0.031) * 0.12;
      const p = new Vector3(...ORBIT.position).applyAxisAngle(Y, a);
      camera.hold({ ...ORBIT, position: [p.x, p.y + rise, p.z] });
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
      <GroundPatch picture={belowTex} box={below?.bbox ?? [0, 0, 1, 1]} gain={(flood ?? (stop?.kind === 'strip' ? passOf(stop) : null))?.daylight === false ? 0.16 : 0.62} show={down && Boolean(below) && stop?.kind !== 'event'} />
      <GroundPatch picture={rainTex} box={rain[0]?.bbox ?? [0, 0, 1, 1]} rain show={down && beat === 'rain' && rain.length > 0} />
      <SpaceStage month={Number(sky.date.slice(5, 7))} sunImage={image} from={from} />
      <group ref={ship}>
        <group ref={shipTurn}>
          <Satellite formFactor={d.formFactor} parts={d.parts} deploy={1} power={glow > 0.4 ? 'off' : glow > 0.24 || asleep ? 'safe' : 'on'} heat={glow}
            onNodes={(n) => { wings.current = ['wing_px', 'wing_nx'].map((w) => n.get(w)).filter((x): x is Object3D => Boolean(x)).map((x) => ({ o: x, x: x.position.x, y: x.position.y, z: x.position.z })); }} />
        </group>
        <mesh ref={wakeMesh} geometry={wakeShape} material={wake} visible={false} frustumCulled={false} renderOrder={5} />
        <RoomLamp position={[1.3, 1.1, -1.5]} color="#9db4e6" intensity={1.5} distance={9} gain={night} />
        <RoomLamp position={[-1.7, 0.9, -1.3]} color="#8fa9de" intensity={9} distance={12} gain={last} />
        <RoomLamp position={[-1.7, 0.9, 1.3]} color="#8fa9de" intensity={15} distance={12} gain={rest} />
        <RoomLamp position={[-0.35, 0.12, -0.95]} color="#ff9152" intensity={9} distance={7} gain={flame} />
        <RoomLamp position={[-0.4, -1.6, 1.7]} color="#46f09a" intensity={2.6} distance={9} gain={green} />
      </group>
      <group ref={ghost} position={[GHOST[0], GHOST[1], GHOST[2]]} visible={false}><Satellite formFactor={d.formFactor} parts={d.parts} deploy={1} power="off" ghost /></group>
      {Object.entries(lines).map(([name, l]) => <primitive key={name} object={l} dispose={null} />)}
      <group ref={mark} visible={false}><GroundMark lat={look.lat} lon={look.lon} size={0.05}>{brackets.map((b, i) => <primitive key={i} object={b} />)}</GroundMark></group>
    </>
  );
}
