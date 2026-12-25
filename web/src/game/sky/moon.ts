// The Moon on a date: where it stands and how much of it is lit. Low-precision formula of the Astronomical Almanac
// (section D, "Low-precision formulae for geocentric coordinates of the Moon", good to 0.3 degrees; Sun: section C, 0.01).
import { Vector3 } from 'three';

const RAD = Math.PI / 180;
const sin = (d: number): number => Math.sin(d * RAD);
const cos = (d: number): number => Math.cos(d * RAD);
/** Ecliptic longitude and latitude of the Moon, and longitude of the Sun, degrees. `at`: UTC, milliseconds. */
export function moonAt(at: number): { lon: number; lat: number; sun: number } {
  const n = at / 86_400_000 + 2440587.5 - 2451545, T = n / 36525;
  const lon = 218.32 + 481267.881 * T + 6.29 * sin(135 + 477198.87 * T) - 1.27 * sin(259.3 - 413335.36 * T) + 0.66 * sin(235.7 + 890534.22 * T)
    + 0.21 * sin(269.9 + 954397.74 * T) - 0.19 * sin(357.5 + 35999.05 * T) - 0.11 * sin(186.5 + 966404.03 * T);
  const lat = 5.13 * sin(93.3 + 483202.02 * T) + 0.28 * sin(228.2 + 960400.89 * T) - 0.28 * sin(318.3 + 6003.15 * T) - 0.17 * sin(217.6 - 407332.21 * T);
  const g = 357.528 + 0.9856003 * n;
  const wrap = (x: number): number => ((x % 360) + 360) % 360;
  return { lon: wrap(lon), lat, sun: wrap(280.46 + 0.9856474 * n + 1.915 * sin(g) + 0.02 * sin(2 * g)) };
}
/** Unit vector, y to the celestial north pole. */
function equatorial(lon: number, lat: number, out: Vector3): Vector3 {
  const e = 23.439, x = cos(lat) * cos(lon), y = cos(lat) * sin(lon), z = sin(lat);
  return out.set(x, y * sin(e) + z * cos(e), -(y * cos(e) - z * sin(e)));
}
/**
 * How the Moon stands to the Sun that day: `apart` from it, radians, and in which `bearing` seen from the Sun, from north
 * to the east. The picture turns the Sun round the orbit as it likes; the Moon keeps its true place beside it, so phase,
 * height over the Sun's path and the hours it is up at night are right. `light`: its light as a share of a full Moon's.
 */
export function moonBySun(date: string): { apart: number; bearing: number; light: number } {
  const p = moonAt(Date.parse(`${date.slice(0, 10)}T12:00:00Z`));
  const s = equatorial(p.sun, 0, new Vector3()), m = equatorial(p.lon, p.lat, new Vector3());
  const apart = Math.acos(Math.max(-1, Math.min(1, s.dot(m))));
  const north = new Vector3(0, 1, 0).addScaledVector(s, -s.y).normalize(), east = new Vector3().crossVectors(north, s).normalize();
  // Phase law after Allen: a half Moon gives not half the light but a tenth.
  const f = 180 - apart / RAD;
  return { apart, bearing: Math.atan2(m.dot(east), m.dot(north)), light: 10 ** (-0.4 * (0.026 * f + 4e-9 * f ** 4)) };
}
const n = new Vector3(), e = new Vector3();
/** Direction to the Moon in the scene, from the scene's Sun and north pole. */
export function moonDir(sun: Vector3, pole: Vector3, by: { apart: number; bearing: number }, out: Vector3): Vector3 {
  n.copy(pole).addScaledVector(sun, -pole.dot(sun)).normalize();
  e.crossVectors(n, sun).normalize();
  const k = Math.sin(by.apart);
  return out.copy(sun).multiplyScalar(Math.cos(by.apart)).addScaledVector(n, k * Math.cos(by.bearing)).addScaledVector(e, k * Math.sin(by.bearing)).normalize();
}
