// Holds its children on a place on the ground, in any of the three ways of looking (orbitView.ts). The group faces the
// camera. `size`: one unit of the children is this share of the picture's height, so a marker keeps its size on screen;
// leave it out and one unit is a kilometre. Hidden while the place is behind the Earth.
//   <GroundMark lat={d.target.lat} lon={d.target.lon} size={0.05}><mesh>...</mesh></GroundMark>
// Give the children's materials depthTest={false}: in 'near' the Earth writes no depth.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3, type Camera, type Group, type PerspectiveCamera } from 'three';
import { EARTH_R_KM, OUT_R, orbitView } from './orbitView';

/** The place in scene units, as drawn for this camera. */
export function groundPoint(lat: number, lon: number, km: number, cam: Camera, out = new Vector3()): Vector3 {
  if (orbitView.from === 'outside') return orbitView.placeOut(lat, lon, km, out);
  const p = orbitView.placeNear(lat, lon, km, out);
  // The Earth moves with the camera, all but the thousandth part that turns metres into kilometres.
  return p.set(p.x + cam.position.x * 0.999, p.y + cam.position.y * 0.999, p.z + cam.position.z * 0.999);
}
/** True while the camera can see the place: on this side of the limb. */
export function groundSeen(lat: number, lon: number, cam: Camera): boolean {
  const p = groundPoint(lat, lon, 0, cam, new Vector3());
  const c = orbitView.from === 'outside' ? new Vector3() : new Vector3(cam.position.x * 0.999, cam.position.y * 0.999 - EARTH_R_KM - orbitView.view.altitudeKm, cam.position.z * 0.999);
  return p.clone().sub(c).dot(cam.position.clone().sub(p)) > 0;
}
export function GroundMark({ lat, lon, km = 0, size, children }: { lat: number; lon: number; km?: number; size?: number; children: React.ReactNode }): React.JSX.Element {
  const g = useRef<Group>(null);
  const p = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    if (!g.current) return;
    g.current.visible = groundSeen(lat, lon, camera);
    g.current.position.copy(groundPoint(lat, lon, km, camera, p));
    g.current.quaternion.copy(camera.quaternion);
    const unit = orbitView.from === 'outside' ? OUT_R / EARTH_R_KM : 1;
    g.current.scale.setScalar(size ? size * 2 * Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360) * p.distanceTo(camera.position) : unit);
  });
  return <group ref={g} name="ground_mark">{children}</group>;
}
