// Launch in 3D: the control room and its window, the hall door, the pad at dawn, the climb, then space. Everything is a
// function of ascent.t (ascent.ts); this file carries it to the camera (shots.ts), the flame, the smoke, the light and
// the sound (sound.ts). The player does the last two things by hand.
import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Group, MathUtils, Matrix4, Quaternion, Vector3, type Object3D, type PerspectiveCamera, type Vector3Tuple } from 'three';
import { useMission } from '../../../store';
import { audio } from '../../audio';
import { hushPlace } from '../../audio/places';
import { RoomLamp } from '../../core/RoomLamps';
import { openDoor, useSite } from '../../core/SiteStage';
import { camera, damp } from '../../core/camera';
import { flightClock } from '../../core/clock';
import type { RoleId } from '../../core/contracts';
import { placeOf } from '../../core/dressing';
import { director, useDirector } from '../../core/director';
import { commitLaunch, setPhase, useGame } from '../../core/mission';
import { reducedMotion, useGameSettings, useQualitySettings } from '../../core/settings';
import { skyAt } from '../../core/sky';
import { say } from '../../hud';
import { earthshine } from '../../core/RoomLamps';
import { look } from '../../look';
import { picture, sunReach, warmStage } from '../../look/LookRig';
import { skyNow } from '../../places/pad/outdoor';
import { PAD_TOP, usePad } from '../../places/PadExterior';
import { Rocket, flameRadius, rocketSpec, stillRocket, type RocketDrive, type RocketSpec } from '../../places/Rocket';
import { SunWall } from '../../places/SunWall';
import { Satellite } from '../../satellite/Satellite';
import { OUT } from '../../places/pad/sky';
import { useDawn } from '../../sky/Dawn';
import { EARTH_R_KM } from '../../sky/Earth';
import { orbitView } from '../../sky/orbitView';
import { SpaceStage } from '../../sky/SpaceStage';
import { ORBIT_POSE } from '../orbit/pose';
import { Breath, FarLand, LastBlue, LowEarth, VapourCone } from './Air';
import { Debris } from './Debris';
import { Plume, flameLength } from './Plume';
import { BEATS, DECK, RESUME, SHORT, UNDER_DECK, advance, ascent, beatAt, burnAt, climb, countAt, eastAt, gapAt, leanAt, thinAt, useBeat } from './ascent';
import { useCalendar } from './calendar';
import { useHold } from './hold';
import { light } from './light';
import { RIDE, SWING, bigness, cloudSize, siteShot, spaceShot, standPose, sway, windowPose, type Frame, type Shot } from './shots';
import { LaunchSound } from './sound';
import { SmokePass } from './volume';

/** Switches for measuring what each part costs. */
const QA: { still: boolean; smoke: boolean; flame: boolean; site: boolean; place: readonly [number, number] | null } = { place: null, still: false, smoke: true, flame: true, site: true };
// For looking and measuring (qa/play/launch.mjs), never in the shipped game.
if (import.meta.env.DEV || import.meta.env.VITE_QA) Object.assign(window, { __launch: {
  ascent, BEATS, look, orbitView, qa: QA,
  store: useMission, game: useGame,
  setRocket: (rocketId: string) => useMission.setState((s) => ({ design: { ...s.design, rocketId } })),
  go: () => { commitLaunch(); setPhase('ascent'); },
} });
/** Where she is let go: [latitude, longitude] below her. The camera looks north-east from there, at the coast of the mission. */
const COAST: Record<string, readonly [number, number]> = { angola: [-16.5, 10], 'jeddah-flood': [20, 37] };
const [PX, PY, PZ] = PAD_TOP;
const GROUND = 0.3;
const { smoothstep, clamp, lerp } = MathUtils;

/** The Sun's angle ahead along the orbit at which it stands on the edge of the Earth. The orbit's tilt to it: 38 degrees. */
const TILT = (38 * Math.PI) / 180;
const riseAngle = (km: number): number => Math.acos(clamp(-Math.sqrt(1 - (EARTH_R_KM / (EARTH_R_KM + km)) ** 2) / Math.cos(TILT), -1, 1));
/** Height of the picture's Earth below, km. Drawn, not told: nothing on screen gives it as a number. */
const viewKm = (t: number, goal: number): number => lerp(78, goal, smoothstep(t, BEATS.space, BEATS.release) ** 1.6);

/** How the stack lies in space: it crosses the picture from left to right, climbing, with the coming Sun behind it. */
function stackFrame(): Frame & { turn: Quaternion } {
  const a = riseAngle(230);
  const toSun = new Vector3(Math.sin(TILT), Math.cos(TILT) * Math.cos(a), -Math.cos(TILT) * Math.sin(a)).normalize();
  const flat = toSun.clone().setY(0).normalize();
  const right = flat.clone().cross(new Vector3(0, 1, 0));
  const axis = right.multiplyScalar(0.80).addScaledVector(new Vector3(0, 1, 0), 0.50).addScaledVector(flat, 0.22).normalize();
  // Rolled so that one of her flat sides is turned to the camera at the end of its swing (shots.ts).
  const eye = toSun.clone().multiplyScalar(-Math.cos(SWING)).addScaledVector(flat.clone().cross(new Vector3(0, 1, 0)), Math.sin(SWING));
  const side = eye.add(toSun).projectOnPlane(axis).normalize();
  return { axis, side, toSun, turn: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(side, axis, side.clone().cross(axis))) };
}
const FRAME = stackFrame();
const IDENTITY = new Quaternion();
const BOUNCE = FRAME.toSun.clone().multiplyScalar(-1.9).addScaledVector(FRAME.toSun.clone().cross(new Vector3(0, 1, 0)).normalize(), 1.7).add(new Vector3(0, 1.1, 0));
const REST_BOUNCE = RIDE.eye.clone().multiplyScalar(1.4).addScaledVector(RIDE.eye.clone().cross(new Vector3(0, 1, 0)).normalize(), 0.9);

/** Calls on the loop, in order. */
const CALLS: readonly [number, string, RoleId | 'ground'][] = [
  [BEATS.range, 'radio.range', 'ground'], [BEATS.count, 'radio.count', 'systems-lead'], [BEATS.deluge + 0.3, 'radio.water', 'power-spacecraft'],
  [BEATS.ignition + 0.15, 'launch.ignition', 'ground'], [BEATS.liftoff + 0.5, 'launch.liftoff', 'orbit-comms'], [BEATS.under + 1.2, 'radio.tower', 'ground'],
  [BEATS.track + 4.5, 'radio.course', 'orbit-comms'], [BEATS.down + 1.4, 'radio.thin', 'science'], [BEATS.engineOff + 0.4, 'radio.engine_off', 'power-spacecraft'],
  [BEATS.staging + 1.3, 'launch.stage', 'power-spacecraft'], [BEATS.relight + 1.1, 'radio.relight', 'ground'], [BEATS.sunrise + 0.9, 'launch.fairing', 'science'], [BEATS.cutoff + 0.8, 'radio.cutoff', 'ground'],
];

/** The shutter everywhere else. */
const SHUTTER = look.shutter;
/** How hard the ground shakes where the camera stands, 0..1. */
function shakeAt(t: number, late: number, shot: Shot['id']): number {
  if (t < BEATS.ignition + late || t >= BEATS.cutoff) return 0;
  if (shot === 'under') return 0.80;
  if (shot === 'stand') return lerp(0.25, 0.56, smoothstep(t, BEATS.ignition + late, BEATS.liftoff + late)) * (1 - 0.35 * smoothstep(t, BEATS.under - 2, BEATS.under));
  if (shot === 'track') return 0.24;
  if (shot === 'deck') return 0.30 * (1 - 0.5 * smoothstep(t, BEATS.cone - 1.5, BEATS.cone));
  if (shot === 'cone') return 0.34 + 0.30 * Math.exp(-(((t - BEATS.cone - 1.1) / 0.5) ** 2));
  if (shot === 'fall') return 0.46 * (1 - 0.5 * smoothstep(t, BEATS.fall, BEATS.down));
  if (shot === 'veil') return 0.05;
  return t < BEATS.engineOff ? 0.42 : t < BEATS.relight ? 0 : 0.16;
}

function useSmoke(on: boolean, spec: RocketSpec): React.RefObject<SmokePass | null> {
  const gl = useThree((s) => s.gl);
  const view = useThree((s) => s.camera) as PerspectiveCamera;
  const quality = useQualitySettings((s) => s.quality);
  const pass = useRef<SmokePass | null>(null);
  useEffect(() => {
    if (!on) return undefined;
    const p = new SmokePass(view);
    p.enabled = false;
    pass.current = p;
    look.extra = p;
    void p.warm(gl);
    return () => { pass.current = null; if (look.extra === p) look.extra = null; setTimeout(() => p.dispose(), 100); };
  }, [on, gl, view]);
  useEffect(() => { pass.current?.quality(quality === 'high' ? 0.3 : quality === 'medium' ? 0.3 : 0.22, quality === 'high' ? 42 : quality === 'medium' ? 36 : 28); }, [quality, on, gl, view]);
  useEffect(() => {
    const p = pass.current;
    if (!p) return;
    p.u.uBase.value.set(...PAD_TOP);
    p.u.uGroundY.value = GROUND - PY;
    p.u.uS.value = cloudSize(spec);
    p.u.uMouthAt.value.set(0, -2.2, 24);
    const k = lerp(0.75, 2.1, bigness(spec));
    const v = [...spec.vents.map((x) => ({ at: x.at, dir: x.dir, w: 1 })), { at: [-spec.r * 1.2, 0.4, spec.r] as Vector3Tuple, dir: [-0.7, -0.1, 0.7] as Vector3Tuple, w: 1.25 }].slice(0, 4);
    v.forEach((x, i) => { p.u.uVents.value[i]!.set(...x.at, x.w); p.u.uVentDir.value[i]!.set(...x.dir).normalize(); });
    p.u.uVentSize.value = k;
  }, [spec, on, gl, view]);
  return pass;
}

export function World(): React.JSX.Element {
  const design = useMission((s) => s.design);
  const flight = useMission((s) => s.flight);
  const phase = useGame((s) => s.phase);
  const space = useDirector((s) => s.space);
  const flashes = useGameSettings((s) => s.flashes);
  const canvas = useThree((s) => s.gl.domElement);
  const world = useThree((s) => s.scene);
  const hall = useRef<Object3D | undefined>(undefined);
  useEffect(() => () => { if (hall.current) hall.current.visible = true; }, []);
  const spec = rocketSpec(design.rocketId);
  const size = cloudSize(spec);
  const drive = useRef(stillRocket());
  const rocket = useRef<Group>(null);
  const upper = useRef<Group>(null);
  const space3d = useRef<Group>(null);
  const sat = useRef<Group>(null);
  const nozzle = useRef<Group>(null);
  const deploy = useRef(0);
  const shown = useCalendar((s) => s.date) ?? design.launchDate;
  const flying = phase === 'ascent' || phase === 'release' || phase === 'wings';
  const sky = useMemo(() => (flight ? skyAt(flight, 0) : null), [flight]);
  const smoke = useSmoke(space === 'site', spec);
  const done = useRef(new Set<string>());
  const blind = useRef(0);
  const sound = useRef<LaunchSound | null>(null);
  /** Where the two lights of the climb's dark part stand: beyond her where the Sun will come, and below on the near side. */
  const edge = useMemo(() => {
    const h = spec.height, flat = FRAME.toSun.clone().setY(0).normalize(), right = flat.clone().cross(new Vector3(0, 1, 0));
    const mid = FRAME.axis.clone().multiplyScalar(-h * 0.3);
    return {
      rim: mid.clone().addScaledVector(flat, h * 0.95).addScaledVector(right, h * 0.55).add(new Vector3(0, h * 0.7, 0)).toArray() as Vector3Tuple,
      lift: mid.clone().addScaledVector(flat, -h * 0.75).addScaledVector(right, -h * 0.5).add(new Vector3(0, -h * 0.55, 0)).toArray() as Vector3Tuple,
    };
  }, [spec.height]);
  const fire = useMemo(() => ({ main: { current: 0 }, trench: { current: 0 }, second: { current: 0 }, bounce: { current: 0 }, dawn: { current: 0 }, rim: { current: 0 }, lift: { current: 0 } }), []);
  const hand = useRef({ shot: '' as string, seen: 0, speed: 0, last: 0 });
  const metres = PX - standPose(spec).position[0];

  useEffect(() => () => { sound.current?.quiet(); look.exposure = 1; look.contact = true; look.shutter = SHUTTER; usePad.setState({ season: null, arms: 0, strongback: 0, floods: 1 }); openDoor(0); }, []);
  useEffect(() => {
    const lost = (): void => sound.current?.quiet();
    canvas.addEventListener('webglcontextlost', lost);
    return () => canvas.removeEventListener('webglcontextlost', lost);
  }, [canvas]);

  // Join the sequence where the saved phase says.
  const was = useRef(phase);
  useEffect(() => {
    const came = was.current;
    was.current = phase;
    if (flying && !sound.current) { sound.current = new LaunchSound(metres, reducedMotion()); sound.current.ready(); }
    if (phase === 'commit') { const s = new LaunchSound(metres, reducedMotion()); s.ready(); }
    if (phase === 'ascent' && ascent.t === 0) {
      const calm = reducedMotion();
      ascent.short = useGame.getState().past.length > 0 || calm;
      // A flight that was cut off by a reload starts again at the count.
      ascent.t = ascent.short ? SHORT.from : came === 'ascent' ? RESUME : 0.001;
      Object.assign(ascent, { released: 0, wings: 0 });
      done.current.clear();
      // The door is already on its way up when the picture comes: a closed one is only black.
      useSite.setState((s) => ({ door: Math.max(s.door, 0.42) }));
    }
    if ((phase === 'release' || phase === 'wings') && ascent.t < BEATS.release) {
      ascent.t = BEATS.release;
      ascent.released = phase === 'wings' ? 1 : 0;
    }
    if (flying) {
      orbitView.start(design.orbit.type, design.orbit.altitudeKm);
      orbitView.free();
      if (ascent.t < BEATS.space) { director.stage({ mood: 'dawn', space: 'site' }); audio.music('none'); }
      const b = beatAt(ascent);
      if (useBeat.getState().beat !== b) useBeat.setState({ beat: b });
    }
  }, [phase, design, spec, flying, metres]);
  // Before dawn the eye is used to the dark room; outside it settles again.
  useEffect(() => { if (!flying) look.exposure = 1.45; }, [flying]);
  // The shaders of space are built while the player reads the launch day, not at the cut to it: a skip comes at any moment.
  const warmed = useRef<Group | null>(null);
  const bounce = useRef<Group>(null);
  const warmSpace = (): void => { const g = space3d.current; if (g && warmed.current !== g) { warmed.current = g; warmStage(g, skyNow()); } };
  const once = (id: string, f: () => void): void => { if (!done.current.has(id)) { done.current.add(id); f(); } };

  useFrame((st, raw) => {
    const p = smoke.current;
    if (!flying) {
      if (phase === 'commit' && !useCalendar.getState().running) warmSpace();
      // Waiting: only the vapour at the hull moves, far off in the window. Holding the key leans in towards it.
      if (p) { p.enabled = space === 'site'; p.kind = 'vapour'; p.u.uTime.value = st.clock.elapsedTime % 600; paintAir(p, 0, 1); }
      const k = useHold.getState().k;
      const w = windowPose(spec);
      if (!camera.moving && k > 0) camera.hold({ ...w, fov: w.fov * (1 - 0.2 * k) });
      return;
    }
    const held = flightClock.held;
    if (held) { sound.current?.quiet(); return; }
    // After a reload or a lost context the count waits for the picture, but not for ever.
    if (picture.shown < 0.2 && blind.current < 15) { blind.current += Math.min(raw, 0.1); sound.current?.quiet(); return; }
    if (picture.shown > 0.9) blind.current = 0;
    const dt = Math.min(raw, 0.1);
    const a = ascent;
    const calm = reducedMotion();
    const before = a.t;
    if (!QA.still) advance(a, dt);
    const { t } = a;
    // From kilometres back the hall is less than a dot, and it cost as much as all the rest of the picture.
    hall.current ??= world.getObjectByName('hall');
    if (hall.current) hall.current.visible = !(flying && t > BEATS.down);
    const beat = beatAt(a);
    const b = useBeat.getState();
    if (b.beat !== beat || (beat === 'count' && b.count !== countAt(t))) useBeat.setState({ beat, count: countAt(t) });
    sound.current?.at(t);
    // A call is made when its moment passes; after a skip only the one that belongs to now.
    for (const [at, key, from] of CALLS) if (before < at && t >= at && t - at < 1) { audio.play('radio.open', { gain: 0.5 }); say(key, from); }
    if (t >= BEATS.fairing - 54 && t < BEATS.release) once('music', () => audio.music('launch'));

    const d = drive.current;
    const late = metres / 343;
    d.burn = QA.flame ? burnAt(t, !flashes) : 0;
    d.thin = thinAt(t);
    d.stage = gapAt(t);
    d.fairing = clamp((t - BEATS.fairing) / 6, 0, 1);
    d.frost = 1 - 0.85 * smoothstep(t, BEATS.ignition, BEATS.track);
    // Set once: writing the engines' matrices in every frame made the graphics chip wait, for a movement nobody sees in the fire.
    d.gimbal = t > BEATS.liftoff && t < BEATS.engineOff ? 0.25 : 0;
    const flicker = 1 + 0.05 * Math.sin(t * 13.1) + 0.035 * Math.sin(t * 21.7 + 1);
    const wantSpace = t >= BEATS.space;
    if (wantSpace !== (space === 'space')) {
      director.stage(wantSpace ? { space: 'space', mood: 'space' } : { space: 'site', mood: 'dawn' });
      // Until she speaks there is nothing to hear but the engine. The flight brings its own sounds.
      if (wantSpace) hushPlace(audio);
    }

    if (!wantSpace) warmSpace();

    if (!wantSpace) {
      const y = climb(t);
      const e = eastAt(y);
      if (rocket.current) { rocket.current.position.set(PX + e, PY + y, PZ); rocket.current.rotation.z = -leanAt(y); }
      // The site gets ready: door, arms, strongback, light in the east.
      openDoor(t > BEATS.door && t < BEATS.wide ? 1 : 0);
      const pad = usePad.getState();
      const arms = t > BEATS.wide - 3 ? 1 : 0;
      if (pad.arms !== arms || pad.strongback !== arms || pad.floods !== 1) usePad.setState({ arms, strongback: arms, floods: 1 });
      const dawn = t < BEATS.wide ? 0.55 : t < BEATS.under ? 0.42 : t < BEATS.deck ? 0.58 : t < BEATS.down ? 0.85 : 0.68;
      OUT.uHigh.value = smoothstep(y, 500, 3600) * (t < BEATS.down ? 0.75 : 0);
      // In the far view the flame is drawn as large as it looks to those who have seen one: kilometres of lit gas.
      light.grow = t < BEATS.down ? 1 : lerp(11, 34, smoothstep(t, BEATS.down, BEATS.space)) * lerp(1.6, 1, size);
      if (t >= BEATS.down) d.thin = lerp(0.50, 1, smoothstep(t, BEATS.down, BEATS.space - 1.5));
      if (useDawn.getState().goal !== dawn) useDawn.setState({ goal: dawn });
      look.exposure = t < BEATS.road + 1.5 ? 1.5 : t < BEATS.ignition ? 1.05 : t < BEATS.under ? 0.70 : t < BEATS.deck ? 0.80 : t < BEATS.fall ? 0.80 : t < BEATS.down ? 1.0 : 0.85;
      look.contact = t < BEATS.stand;

      // ---- flame, smoke and what they light
      const burn = d.burn * flicker;
      const tail = flameLength(d.thin, 'first') * flameRadius(spec, 'first');
      const low = 1 - smoothstep(y, 0, 60 * lerp(0.6, 1, size)); // the trench is on fire while the flame reaches into it
      const strong = lerp(0.42, 1, size);
      fire.main.current = burn;
      fire.trench.current = burn * low;
      fire.dawn.current = smoothstep(y, DECK[1], DECK[1] + 900);
      if (nozzle.current) nozzle.current.position.set(e - 5 * size - 1, Math.max(1.5, y - tail * 0.30), 6 * size + 1);
      light.at.value.set(e, Math.max(GROUND - PY + 2, y - tail * 0.34), 0);
      light.fire.value.set(1, 0.37, 0.04).multiplyScalar(2100 * strong * burn);
      if (p) {
        const lit = t >= BEATS.ignition;
        p.enabled = QA.smoke;
        p.kind = t >= BEATS.track ? 'high' : lit ? 'smoke' : 'vapour';
        p.u.uCover.value = t < UNDER_DECK ? 0.60 : t < BEATS.down ? 0.46 : 3;
        p.u.uWide.value = 0.075 + 0.32 * d.thin;
        p.u.uFarSun.value = t < BEATS.down ? 820 : 1000;
        p.u.uTime.value = t;
        p.u.uAge.value = Math.max(0, t - BEATS.ignition);
        p.u.uUp.value = Math.max(0, t - BEATS.liftoff);
        p.u.uTop.value = y;
        // From four kilometres the trail is drawn as wide as the winds up there spread it.
        p.u.uS.value = t < BEATS.down ? size : 2.6 * Math.max(size, 0.8);
        p.u.uFar.value = t < BEATS.down ? 0 : 1;
        p.u.uTail.value = tail * 0.5;
        paintAir(p, burn * (t < BEATS.under ? 1 : 0.4), 1 - 0.9 * smoothstep(t, BEATS.ignition - 1.5, BEATS.ignition));
        p.u.uMouth.value.set(1, 0.34, 0.03).multiplyScalar(2900 * strong * burn * low);
      }

      // ---- camera
      const h = hand.current;
      // The operator follows a little late and catches up: a spring on the rocket's height.
      if (t - before > 0.5 || h.last > t) { h.seen = y; h.speed = 0; } else {
        const w = calm ? 5 : 3.4;
        h.speed += (w * w * (y - h.seen) - 2 * w * 0.86 * (h.speed - (climb(t + 0.01) - climb(t)) / 0.01 * 0.86)) * dt;
        h.seen += h.speed * dt;
      }
      h.last = t;
      const shot = siteShot(t, spec, h.seen, a.short, calm);
      // The ground shakes the camera: with a long shutter the rocket would smear. High-speed film of launches is crisp.
      look.shutter = t > BEATS.ignition ? 0.0025 : SHUTTER;
      aim(shot, t, calm);
      const s = shakeAt(t, late, shot.id);
      if (s > camera.trauma) camera.shake(s - camera.trauma);
      return;
    }

    // ---- space
    look.shutter = 0.006;
    if (p) p.enabled = false;
    light.grow = 1;
    openDoor(0);
    // The deck's own shade is baked in, and under one hard Sun the rest is shadow: the contact pass costs more than it shows here.
    look.contact = t >= BEATS.cutoff && a.released > 0.5;
    sunReach.value = t >= BEATS.cutoff && a.released < 0.5 ? 1.7 : 0.7; // the others on the deck throw shadows as well
    fire.main.current = 0;
    fire.trench.current = 0;
    fire.second.current = d.burn * flicker * (t < BEATS.staging ? 1 : 0.25) * (1 - smoothstep(t, BEATS.nose, BEATS.nose + 1));
    // White paint in full sun: the half that leaves on the camera's side lights the side of her that faces us.
    // At rest a weak one stands in for the sunlit cloud on her near side: she is the brightest thing there.
    const rest = t >= BEATS.cutoff;
    // Up here the Sun reaches her before it reaches the ground: a burning edge that grows until it is there itself.
    fire.rim.current = (0.35 + 0.65 * smoothstep(t, BEATS.space + 1, BEATS.fairing)) * smoothstep(t, BEATS.space, BEATS.space + 2) * (1 - smoothstep(t, BEATS.sunrise, BEATS.sunrise + 1.2));
    fire.lift.current = smoothstep(t, BEATS.space + 1, BEATS.staging) * (1 - smoothstep(t, BEATS.sunrise, BEATS.sunrise + 1.2));
    fire.bounce.current = rest ? 0.125 * (1 - smoothstep(a.released, 0.3, 1)) : smoothstep(t, BEATS.sunrise + 0.3, BEATS.sunrise + 2.2);
    bounce.current?.position.copy(rest ? REST_BOUNCE : BOUNCE);
    if (t >= BEATS.cutoff) {
      once('place', () => { const [lat, lon] = QA.place ?? COAST[placeOf(design.scenarioId)] ?? COAST.angola!; orbitView.over(lat, lon); orbitView.step(9); orbitView.free(); look.now.exposure *= REST_EYE / look.exposure; /* a cut for the eye too */ });
      orbitView.u -= dt * 0.018; // she hangs over the coast while the player decides
    }
    if (a.released === 0) {
      // The Earth's edge first in the dark; the Sun is brought over it at its beat, whatever the height.
      const km = viewKm(t, design.orbit.altitudeKm);
      orbitView.view.altitudeKm = km;
      const ahead = riseAngle(km) + lerp(lerp(0.085, 0.032, smoothstep(t, BEATS.space, BEATS.staging)), -0.050, smoothstep(t, BEATS.sunrise - 1.2, BEATS.sunrise + 3.2)) - 0.07 * smoothstep(t, BEATS.sunrise + 3, BEATS.cutoff);
      // After the cut the Sun stands high, to the left of her: over low light the ground's fine structure would be all shadow.
      orbitView.noon = orbitView.u + (t < BEATS.cutoff ? ahead : -0.1);
      const shot = spaceShot(t, spec, FRAME, d.stage);
      if (t < BEATS.release) {
        aim(shot, t, calm);
        const s = shakeAt(t, late, shot.id);
        if (s > camera.trauma) camera.shake(s - camera.trauma);
      } else once('rest', () => { void camera.to(shot.pose, { seconds: 0 }); });
    } else orbitView.view.altitudeKm = design.orbit.altitudeKm;
    if (t > BEATS.staging) once('staging', () => camera.shake(0.5));
    if (t > BEATS.fairing) once('fairing', () => camera.shake(0.4));
    if (t >= BEATS.release && phase === 'ascent') once('release', () => setPhase('release'));

    // The satellite lets go, drifts clear, and stands up over the Earth.
    const r = MathUtils.smootherstep(a.released, 0, 1);
    if (sat.current) sat.current.quaternion.copy(t < BEATS.cutoff ? FRAME.turn : RIDE.turn).slerp(IDENTITY, r);
    if (upper.current) {
      const back = -(spec.fairing + 0.8) - 1.1 * a.released - 13 * a.released * a.released - (phase === 'wings' ? 220 * a.wings : 0);
      const ride = t < BEATS.cutoff ? FRAME : RIDE;
      upper.current.quaternion.copy(ride.turn);
      upper.current.position.copy(ride.axis).multiplyScalar(back).add(new Vector3(0, -4 * a.released ** 2, 0)).addScaledVector(RIDE.eye, -5 * a.released ** 2);
      upper.current.visible = a.wings < 0.7;
    }
    if (a.released > 0) once('let-go', () => { audio.play('launch.release'); say('launch.separation', 'orbit-comms'); void camera.to(ORBIT_POSE, { seconds: 5 }); });
    if (a.wings > 0) once('wings', () => { audio.play('wing.release'); audio.play('wing.swing'); void camera.to(ORBIT_POSE, { seconds: 0 }); });
    deploy.current = clamp(a.wings / 0.85, 0, 1);
    if (a.wings >= 0.85) once('lock', () => { audio.play('wing.lock'); say('launch.panels', 'power-spacecraft'); });
    if (a.wings >= 1) once('signal', () => { audio.play('launch.signal'); say('launch.signal', 'ground'); });
  });

  /** Holds the camera on a shot; a new shot is a cut. */
  function aim(shot: Shot, t: number, calm: boolean): void {
    const h = hand.current;
    const { pose } = shot;
    if (!calm && shot.hand > 0) {
      const [x, y] = sway(t, pose.fov, shot.hand);
      const from = new Vector3(...pose.position);
      const to = new Vector3(...pose.target).sub(from);
      const len = to.length();
      const right = to.clone().normalize().cross(new Vector3(0, 1, 0)).normalize();
      pose.target = [pose.target[0] + right.x * x * len, pose.target[1] + y * len, pose.target[2] + right.z * x * len];
    }
    if (h.shot !== shot.id) {
      const first = h.shot === '' && shot.id === 'road';
      h.shot = shot.id;
      // From the control room down to the door is a cut on the sound of its motor.
      void camera.to(pose, { seconds: first ? 0 : 0 });
    } else camera.hold(pose);
  }

  const stack = (
    <Rocket
      rocketId={design.rocketId} drive={drive}
      first={<Plume stage="first" spec={spec} drive={drive} ground={space === 'site' ? GROUND : undefined} />}
      second={<Plume stage="second" spec={spec} drive={drive} />}
    />
  );
  const strong = lerp(0.4, 1, size);
  return (
    <>
      <group name="site" visible={space === 'site'}>
        <SunWall date={shown} />
        <group ref={rocket} position={PAD_TOP}>
          {stack}
          <VapourCone spec={spec} />
          {/* Up here the Sun has come over the edge of the sea already. */}
          <group position={[spec.height * 1.1, spec.height * 0.55, spec.height * 0.9]}><RoomLamp position={[0, 0, 0]} color="#FFB56B" intensity={spec.height ** 2 * 9} distance={spec.height * 6} gain={fire.dawn} /></group>
        </group>
        <group position={PAD_TOP}>
          <Debris spec={spec} size={size} />
          <FarLand />
          <group ref={nozzle}><RoomLamp position={[0, 0, 0]} color="#FF8A3C" intensity={26000 * strong} distance={900} gain={fire.main} /></group>
          <RoomLamp position={[-3, 1.5, 30]} color="#FF7A2C" intensity={9000 * strong} distance={260} gain={fire.trench} />
        </group>
      </group>
      {/* Loads by itself while the calendar runs: the pad must not vanish for it. */}
      <Suspense fallback={null}>{sky && (
        <group ref={space3d} visible={space === 'space'}>
          <SpaceStage month={Number(sky.date.slice(5, 7))} sunImage={sky.sunImage} waiting={space !== 'space'} />
          <Eye drive={drive} />
          <LastBlue />
          <LowEarth />
          <group ref={upper} position={FRAME.axis.clone().multiplyScalar(-(spec.fairing + 0.8))} quaternion={FRAME.turn}>
            {stack}
            <group position={[-spec.r * 5, -spec.r * 2, 0]}><RoomLamp position={[0, 0, 0]} color="#FFC79A" intensity={2600 * strong} distance={260} gain={fire.second} /></group>
            <Breath at={[0, spec.split, 0]} size={spec.r * 2.4} since={() => ascent.t - BEATS.staging} lit={() => 0.35} />
            <Breath at={[0, spec.fairing + spec.rf, 0]} size={spec.rf * 1.3} since={() => ascent.t - BEATS.fairing} lit={() => 0.3} />
          </group>
          <group position={edge.rim}><RoomLamp position={[0, 0, 0]} color="#FF8B45" intensity={spec.height ** 2 * 2.6} distance={spec.height * 8} gain={fire.rim} /></group>
          <group position={edge.lift}><RoomLamp position={[0, 0, 0]} color="#7FA9E8" intensity={spec.height ** 2 * 0.36} distance={spec.height * 8} gain={fire.lift} /></group>
          <group ref={bounce} position={BOUNCE}><RoomLamp position={[0, 0, 0]} color="#FFDDB4" intensity={125} distance={12} gain={fire.bounce} /></group>
          <group ref={sat} quaternion={FRAME.turn}><Satellite formFactor={design.formFactor} parts={design.parts} drive={deploy} power={phase === 'wings' ? 'on' : 'safe'} /></group>
        </group>
      )}</Suspense>
    </>
  );
}

/** Held down over the day side: cloud keeps its form and she is the brightest thing there. */
const REST_EYE = 0.95;
/** How far the eye is open in space. Stands after <SpaceStage>, which sets its own first: a dark-adapted eye for the
 *  staging, half closed by a flame, caught by the Sun, then at rest. */
function Eye({ drive }: { drive: React.RefObject<RocketDrive> }): null {
  useFrame(() => {
    const { t } = ascent;
    if (t < BEATS.space) return;
    if (t >= BEATS.cutoff) { look.exposure *= lerp(REST_EYE, 1, smoothstep(ascent.released, 0.3, 1)); return; }
    const dark = 1 - smoothstep(t, BEATS.sunrise - 0.2, BEATS.sunrise + 1.3);
    const open = t < BEATS.staging ? lerp(5, 1.6, drive.current.burn) : lerp(5, 2.6, drive.current.burn);
    const bright = lerp(0.5, 1, smoothstep(t, BEATS.sunrise + 1.6, BEATS.sunrise + 6));
    look.exposure = open * dark + bright * (1 - dark);
    earthshine.value += 0.085 * dark + 0.5 * (1 - dark) * (1 - smoothstep(t, BEATS.cutoff, BEATS.cutoff + 0.1));
  });
  return null;
}

/** Colours of the air round the smoke: cold from above, the east low down. `flood` is what the pad's lamps give the vapour. */
function paintAir(p: SmokePass, burn: number, vent: number): void {
  const k = useDawn.getState().goal;
  const { u } = p;
  dawnNow = damp(dawnNow, k, 0.35, 1 / 60);
  u.uSky.value.setRGB(0.130, 0.185, 0.290).multiplyScalar(0.45 + 0.75 * dawnNow);
  u.uLow.value.setRGB(0.058, 0.074, 0.110).multiplyScalar(0.4 + 0.7 * dawnNow);
  u.uEast.value.setRGB(0.66, 0.36, 0.235).multiplyScalar(0.15 + 0.85 * dawnNow);
  light.sky.value.copy(u.uSky.value);
  // Next to a fire this bright the sky's own light all but disappears.
  u.uSky.value.multiplyScalar(1 - 0.2 * burn);
  u.uEast.value.multiplyScalar(1 - 0.35 * burn);
  u.uVent.value = vent;
  if (p.kind === 'vapour') u.uFire.value.set(0.30, 0.28, 0.25);
  else { u.uFire.value.copy(light.fire.value); u.uFireAt.value.copy(light.at.value); }
}
let dawnNow = 0.45;
