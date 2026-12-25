// Everything round the satellite in space: stars, the Sun of the day, the Earth, the aurora, and how the eye settles.
// Launch and orbit share it.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, MathUtils, Quaternion, Vector3 } from 'three';
import { useMission } from '../../store';
import { look } from '../look';
import { SPACE } from '../look/moods/space';
import { earthshine } from '../core/RoomLamps';
import { flightClock, useClock } from '../core/clock';
import type { SkyState } from '../core/contracts';
import { Aurora } from './Aurora';
import { sunThrough } from './air';
import { Earth, overPlace } from './Earth';
import { EARTH_R_KM, OUT_R, orbitView, type SpaceFrom } from './orbitView';
import { Stars } from './Stars';
import { MoonDisc } from './MoonDisc';
import { moonBySun, moonDir } from './moon';
import { SunDisc, type LowSun } from './SunDisc';

const face = new Vector3();
const NORTH = new Vector3(0, 1, 0);
/** How far the eye opens on the night side, against the day side. */
const NIGHT_EYE = 7;
/** The eye on the day side. The stage opens it by itself at night; a scene that takes look.exposure for a moment multiplies this. */
export const SPACE_EXPOSURE = 1;
export interface SpaceStageProps {
  month: number;
  sunImage: SkyState['sunImage'];
  /** Mounted but not yet on screen, so that its shaders and pictures are ready when the climb gets there. */
  waiting?: boolean;
  /** The way of looking, see orbitView.ts. The scene moves the camera itself. */
  from?: SpaceFrom;
  /** 0 = the Sun as the eye would meet it, 1 = through the dark filter, so that NASA's picture can be read. */
  readSun?: number;
}
export function SpaceStage({ month, sunImage, waiting = false, from = 'near', readSun = 0 }: SpaceStageProps): React.JSX.Element {
  const view = useMemo(() => ({ current: orbitView.view }), []);
  const region = useMission((s) => (s.flight?.design ?? s.design).scenarioId);
  if (!waiting) orbitView.from = from;
  const dir = useMemo(() => ({ current: new Vector3(1, 0, 0) }), []);
  const air = useMemo(() => ({ current: new Color(1, 1, 1) }), []);
  const seen = useRef(0);
  const edge = useMemo(() => ({ current: { low: new Color(1, 1, 1), top: new Color(1, 1, 1), flat: 1 } as LowSun }), []);
  /** The Moon of one night: taken when the Sun is up, so that days flying by do not send it racing across the sky. */
  const moon = useMemo(() => ({ date: '', ...moonBySun('2024-01-25'), pole: new Vector3() }), []);
  const glare = useRef(0);
  // The stars turn with the sky the Earth hangs in: the poles agree, and they wheel once an orbit.
  const turn = useRef(new Quaternion());
  const tint = useMemo(() => new Color(), []);
  useEffect(() => () => { look.sunFrom = null; look.sunGain = 1; orbitView.from = 'near'; look.exposure = 1; earthshine.value = 0; SPACE.space.sun.color = '#FFFFFF'; }, []);
  useFrame(({ camera }, raw) => {
    if (waiting) return;
    const dt = Math.min(raw, 0.1);
    orbitView.pace = flightClock.playing ? 1.6 : 0.6;
    orbitView.step(dt);
    const v = orbitView.view;
    const out = orbitView.from === 'outside';
    if (out) turn.current.setFromAxisAngle(NORTH, -orbitView.node);
    else overPlace(v.lat, v.lon, v.heading, turn.current);
    dir.current.copy(out ? orbitView.sunOut : v.sun);
    look.sunFrom = dir.current.toArray() as [number, number, number];
    // Sunlight that has come through the rim of the Earth's air is red, then gone.
    let sum: [number, number, number] = [0, 0, 0];
    if (out) {
      // From far off the Earth can stand before the Sun: the glare in the lens goes with it.
      const c = camera.position, b = c.dot(dir.current), h = Math.sqrt(Math.max(0, c.lengthSq() - b * b)) / OUT_R;
      const k = b > 0 ? 1 : MathUtils.smoothstep(h, 0.985, 1.02);
      sum = [k, k, k];
    }
    else for (const k of [-0.0035, 0, 0.0035]) { const s = sunThrough(v.altitudeKm, v.sun.y + k); for (let i = 0; i < 3; i++) sum[i]! += s[i]! / 3; }
    air.current.setRGB(...sum);
    const most = Math.max(...sum);
    look.sunGain = out ? 1 : most;
    if (out) SPACE.space.sun.color = '#FFFFFF';
    else if (most > 0.001) SPACE.space.sun.color = `#${tint.setRGB(sum[0] / most, sum[1] / most, sum[2] / most).getHexString()}`;
    // The Sun's own width through the air: drawn larger than life, it takes that much longer to come up.
    if (!out) {
      const at = (k: number, c: Color): Color => { const s = sunThrough(v.altitudeKm, v.sun.y + k); return c.setRGB(s[0], s[1], s[2]); };
      at(-0.006, edge.current.low); at(0.006, edge.current.top);
      const over = v.sun.y + Math.sqrt(1 - (EARTH_R_KM / (EARTH_R_KM + v.altitudeKm)) ** 2); // over the hard edge of the Earth
      edge.current.flat = MathUtils.lerp(0.52, 1, MathUtils.smoothstep(over, 0.0, 0.05));
    } else { edge.current.low.setRGB(...sum); edge.current.top.setRGB(...sum); edge.current.flat = 1; }
    const day = useMission.getState().flight?.truth.timeline[Math.floor(useClock.getState().day)]?.date;
    const date = orbitView.moonDate ?? day ?? sunImage?.date;
    if (date && date !== moon.date && (!moon.date || orbitView.moonDate || !flightClock.playing || v.sun.y > 0.1)) { moon.date = date; Object.assign(moon, moonBySun(date)); }
    moonDir(dir.current, out ? NORTH : moon.pole.copy(NORTH).applyQuaternion(turn.current), moon, orbitView.moon);
    orbitView.moonLight = MathUtils.damp(orbitView.moonLight, moon.light, 2, dt);
    // The eye: closed down over the day side, opening once the ground below and the limb ahead are dark.
    const night = out ? 0.5 * MathUtils.smoothstep(-face.copy(camera.position).normalize().dot(dir.current), 0, 0.6) * (1 - most) : MathUtils.smoothstep(-v.sun.y, 0, 0.32) * (1 - 0.42 * most);
    // It closes a little more while the Sun itself stands in the picture.
    const facing = most * MathUtils.smoothstep(camera.getWorldDirection(face).dot(dir.current), 0.8, 0.94);
    glare.current = MathUtils.damp(glare.current, facing, 3, dt);
    look.exposure = NIGHT_EYE ** night * (1 - 0.3 * glare.current * sum[1]);
    seen.current = MathUtils.damp(seen.current, out ? 0.42 : night * (1 - 0.5 * most), 0.9, dt);
    // The surroundings (earthLight.ts) bring most of the Earth's light; this is what it lacks: a little from the whole sky below.
    earthshine.value = out ? 0 : 0.136 - 0.04 * MathUtils.smoothstep(v.sun.y, 0, 0.3) + 0.1 * Math.max(0, v.sun.y);
  });
  return (
    <>
      <Stars turn={turn} seen={seen} />
      <SunDisc image={sunImage} dir={dir} air={air} edge={edge} read={readSun} />
      <MoonDisc sun={dir} dark={seen} />
      <Earth view={view} month={month} region={region} live={!waiting} />
      <Aurora view={view} />
    </>
  );
}
