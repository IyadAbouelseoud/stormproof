/**
 * Passes over a ground site, propagated day by day from launch (v2).
 *
 * The same circular-orbit equations as orbit.ts (period, inclination, J2 node drift, Earth rotation), but the
 * satellite's place carries over from one day to the next and its altitude follows the flight's timeline.
 * orbit.ts restarts the same day at every call; that stays as it is, because the frozen gauges use it.
 *
 * Start: midnight UTC of launch day, at the ascending node. A sun-synchronous orbit is placed so that it crosses
 * southbound at 10:30 local mean time, as the density tables assume; its inclination is the sun-synchronous one
 * for each day's altitude, so it stays there. The 51.6 deg orbit starts at longitude 0 (illustrative, as orbit.ts).
 */
import type { OrbitType } from './contracts';
import { J2, MU_KM3_S2, OMEGA_EARTH_RAD_S, R_EARTH_KM } from './constants';
import { inclinationDeg, periodS } from './orbit';

const DEG = Math.PI / 180;
const TAU = 2 * Math.PI;
const wrap = (x: number): number => ((x % TAU) + TAU) % TAU;
/** Local mean time of the southbound (daylight) equator crossing of the SSO, hours. docs/SCIENCE.md. */
export const SSO_SOUTHBOUND_LOCAL_H = 10.5;

/** Longitude of the ascending node at 00:00 UTC on launch day, deg. */
export const nodeLonAtLaunchDeg = (type: OrbitType): number =>
  // The mean Sun stands over 180 deg at 00:00 UTC, and the northbound crossing is 12 h of local time later.
  type === 'SSO' ? SSO_SOUTHBOUND_LOCAL_H * 15 - 180 : 0;

export interface Overflight {
  /** Whole days since launch, and minutes into that UTC day. */
  day: number;
  startMin: number;
  midMin: number;
  durationMin: number;
  southbound: boolean;
}

/** maskDeg: seen above this elevation (radio). halfSwathKm: ground distance from the track, by altitude (camera). */
export type Reach = { maskDeg: number } | { halfSwathKm: number | ((altKm: number) => number) };

export interface OverflightInputs {
  type: OrbitType;
  /** Altitude at the start of each day since launch, km. */
  altKm: readonly number[];
  latDeg: number;
  lonDeg: number;
  reach: Reach;
}

/** Every spell with the site in reach, in time order. */
export function siteOverflights(x: OverflightInputs): Overflight[] {
  const lat = x.latDeg * DEG;
  const lon = x.lonDeg * DEG;
  const sx = Math.cos(lat) * Math.cos(lon);
  const sy = Math.cos(lat) * Math.sin(lon);
  const sz = Math.sin(lat);
  const out: Overflight[] = [];
  let u0 = 0;
  let node = nodeLonAtLaunchDeg(x.type) * DEG;
  for (let day = 0; day < x.altKm.length; day++) {
    const alt = x.altKm[day]!;
    const a = R_EARTH_KM + alt;
    const inc = inclinationDeg(x.type, alt) * DEG;
    const n = TAU / periodS(alt);
    const nodeRate = (-1.5 * J2 * R_EARTH_KM * R_EARTH_KM * Math.sqrt(MU_KM3_S2) * Math.cos(inc)) / Math.pow(a, 3.5) - OMEGA_EARTH_RAD_S;
    const ci = Math.cos(inc);
    const si = Math.sin(inc);
    let reach: number; // central angle, rad
    if ('maskDeg' in x.reach) reach = Math.acos((R_EARTH_KM * Math.cos(x.reach.maskDeg * DEG)) / a) - x.reach.maskDeg * DEG;
    else reach = (typeof x.reach.halfSwathKm === 'number' ? x.reach.halfSwathKm : x.reach.halfSwathKm(alt)) / R_EARTH_KM;
    const cosReach = Math.cos(reach);
    const uNorth = Math.asin(Math.max(-1, Math.min(1, sz / si)));
    if (reach > 0) for (const southbound of [false, true]) {
      const target = southbound ? Math.PI - uNorth : uNorth;
      for (let tc = wrap(target - u0) / n; tc < 86400; tc += TAU / n) {
        // Quick look: how far east or west of the site the track crosses its parallel.
        let O = node + nodeRate * tc;
        let u = u0 + n * tc;
        const px = Math.cos(O) * Math.cos(u) - Math.sin(O) * ci * Math.sin(u);
        const py = Math.sin(O) * Math.cos(u) + Math.cos(O) * ci * Math.sin(u);
        if (px * sx + py * sy + sz * sz < Math.cos(Math.min(Math.PI / 2, reach * 2.5))) continue;
        // Closest approach: step along the track until the site is abeam.
        let t = tc;
        let dot = 0;
        let speed = 0;
        for (let k = 0; k < 4; k++) {
          O = node + nodeRate * t;
          u = u0 + n * t;
          const [cO, sO, cu, su] = [Math.cos(O), Math.sin(O), Math.cos(u), Math.sin(u)];
          const x1 = cO * cu - sO * ci * su;
          const y1 = sO * cu + cO * ci * su;
          const vx = n * (-cO * su - sO * ci * cu) - nodeRate * y1;
          const vy = n * (-sO * su + cO * ci * cu) + nodeRate * x1;
          const vz = n * si * cu;
          speed = Math.hypot(vx, vy, vz);
          dot = x1 * sx + y1 * sy + si * su * sz;
          t += Math.atan2((vx * sx + vy * sy + vz * sz) / speed, dot) / speed;
        }
        if (dot < cosReach) continue;
        const half = Math.acos(Math.min(1, cosReach / dot)) / speed;
        out.push({ day, startMin: (t - half) / 60, midMin: t / 60, durationMin: (2 * half) / 60, southbound });
      }
    }
    u0 = wrap(u0 + n * 86400);
    node = wrap(node + nodeRate * 86400);
  }
  return out.sort((p, q) => p.day - q.day || p.midMin - q.midMin);
}

/**
 * Elevation of the Sun's centre above the horizon, deg, at a fractional day number since 1970.
 * Low-precision solar position (Astronomical Almanac; about 0.01 deg), no refraction.
 */
export function sunElevationDeg(dayNumber: number, latDeg: number, lonDeg: number): number {
  const d = dayNumber - 10957.5; // days since J2000.0 (2000-01-01 12:00)
  const g = (357.528 + 0.9856003 * d) * DEG;
  const lambda = (280.46 + 0.9856474 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const eps = (23.439 - 4e-7 * d) * DEG;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const gmst = (280.46062 + 360.98564737 * d) * DEG;
  const h = gmst + lonDeg * DEG - ra;
  return Math.asin(Math.sin(latDeg * DEG) * Math.sin(dec) + Math.cos(latDeg * DEG) * Math.cos(dec) * Math.cos(h)) / DEG;
}
