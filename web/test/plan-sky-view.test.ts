// The three ways of looking at one moment agree with each other (web/src/game/sky/orbitView.ts).
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { EARTH_R_KM, OUT_R, orbitView } from '../src/game/sky/orbitView';

describe('orbit view', () => {
  it.each(['SSO', 'ISS51.6'] as const)('%s: near and outside show the same place, satellite and Sun', (type) => {
    orbitView.start(type, 500);
    for (const u of [-0.5, 0.8, 2.2, 4]) {
      orbitView.u = u;
      orbitView.node = u * 0.7;
      orbitView.step(0);
      const { lat, lon, sun } = orbitView.view;
      // Straight under the satellite.
      const under = orbitView.placeNear(lat, lon);
      expect(under.x).toBeCloseTo(0, 5);
      expect(under.y).toBeCloseTo(-500, 5);
      expect(under.z).toBeCloseTo(0, 5);
      const sat = orbitView.satOut(new Vector3());
      expect(sat.distanceTo(orbitView.placeOut(lat, lon, 500))).toBeCloseTo(0, 6);
      expect(sat.length()).toBeCloseTo(OUT_R * (1 + 500 / EARTH_R_KM), 6);
      // The Sun stands equally high over the ground in both.
      expect(orbitView.sunOut.dot(sat.clone().normalize())).toBeCloseTo(sun.y, 6);
      const ahead = orbitView.satOut(new Vector3(), 0.001).sub(sat).normalize();
      expect(orbitView.sunOut.dot(ahead)).toBeCloseTo(-sun.z, 2);
    }
  });
  it('a target asked for comes under the satellite', () => {
    orbitView.start('SSO', 500);
    orbitView.over(-17.3, 14.2);
    for (let i = 0; i < 400; i++) orbitView.step(0.05);
    const p = orbitView.placeNear(-17.3, 14.2);
    expect(Math.hypot(p.x, p.z)).toBeLessThan(1);
    orbitView.free();
  });
});
