// Outside: half a kilometre of concrete and road, the service tower, strongback, tank, four lightning masts,
// flame trench, floodlights, dunes, sea and horizon; and the hall seen from the pad. Blockout at true size.
// The rocket is placed by the scene (scenes/launch), at PAD_TOP.
import React, { useMemo } from 'react';
import { BufferAttribute, PlaneGeometry, type Vector3Tuple } from 'three';
import { RoomLamp } from '../core/RoomLamps';
import { SITE } from '../core/contracts';
import { sharedMaterial } from '../look';
import { Dawn } from '../sky/Dawn';
import { Solids, once } from './build';

const [PX, , PZ] = SITE.pad.center;
/** Where a rocket's base stands. */
export const PAD_TOP: Vector3Tuple = [PX, 3.2, PZ];
const SHORE = 1050;

const hard = once((b) => {
  // crawlway and apron
  b.box('concrete', [PX - 62 - 13, 0.1, 9], [(PX - 62 + 13) / 2, 0.02, 0]);
  b.box('concrete', [124, 0.4, 104], [PX, 0.1, 0]);
  for (let x = 30; x < PX - 70; x += 14) b.box('line_grey', [6, 0.02, 0.18], [x, 0.085, 0]);
  // launch mount with the flame trench under it
  for (const z of [-1, 1]) b.box('concrete', [22, 3, 6.5], [PX, 1.6, z * 6.3]);
  b.box('steel_paint_grey', [9, 0.5, 7], [PX, 2.9, 0]);
  b.box('steel_dark', [30, 0.12, 5.6], [PX + 6, 0.36, 0]);
  // service tower, 30 m, with decks and an access arm
  const tz = -9.5;
  b.lattice('steel_paint_grey', PX, tz, 0.3, 30, 6, 6, 0.3, 3.7);
  for (let y = 4; y <= 30; y += 3.7) { b.box('steel_paint_grey', [6.6, 0.12, 6.6], [PX, y, tz]); b.box('line_yellow', [6.6, 0.05, 0.05], [PX, y + 1.1, tz + 3.3]); }
  b.box('steel_paint_grey', [1.4, 0.2, 4.2], [PX, 15.1, tz + 4.6]).box('steel_paint_navy', [2.4, 3, 2.4], [PX, 31.7, tz]);
  for (const x of [-3, 3]) b.box('led_amber', [0.2, 0.2, 0.2], [PX + x, 30.4, tz + 3]);
  // strongback leaning clear of the rocket
  b.bar('steel_paint_navy', [PX - 6, 0.5, 1.2], [PX - 9.5, 26, 1.2], 0.45).bar('steel_paint_navy', [PX - 6, 0.5, -1.2], [PX - 9.5, 26, -1.2], 0.45);
  for (let i = 1; i < 9; i++) { const x = PX - 6 - (3.5 * i) / 9; const y = 0.5 + (25.5 * i) / 9; b.bar('steel_paint_navy', [x, y, -1.2], [x, y, 1.2], 0.22).bar('steel_paint_navy', [x, y, -1.2], [x - 0.39, y + 2.83, 1.2], 0.16); }
  // propellant tank on legs, pipes to the mount
  b.ball('rocket_white', 5, [PX + 26, 6.6, -26], 40);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; b.bar('steel_paint_grey', [PX + 26 + Math.cos(a) * 4.7, 0.3, -26 + Math.sin(a) * 4.7], [PX + 26 + Math.cos(a) * 4.6, 6.4, -26 + Math.sin(a) * 4.6], 0.32); }
  b.bar('mli_silver', [PX + 21, 1.1, -26], [PX + 3, 1.1, -26], 0.4).bar('mli_silver', [PX + 3, 1.1, -26], [PX + 3, 1.1, -13], 0.4);
  // four lightning masts
  for (const [x, z] of [[-34, -34], [34, -34], [-34, 34], [34, 34]] as const) { b.lattice('steel_paint_grey', PX + x, z, 0.3, 78, 3.4, 0.9, 0.22, 7.5); b.cyl('plastic_white', 0.18, 0.3, 9, [PX + x, 82.5, z], undefined, 10); b.box('led_amber', [0.35, 0.35, 0.35], [PX + x, 78.4, z + 0.5]); }
  // floodlights on poles
  for (const [x, z] of [[-48, 24], [-48, -24], [40, 30], [16, 44]] as const) { b.cyl('steel_paint_grey', 0.12, 0.18, 14, [PX + x, 7, z], undefined, 10); for (let i = 0; i < 3; i++) b.box('light_panel', [0.7, 0.5, 0.7], [PX + x, 14.2, z + (i - 1) * 0.95]); }
  // the hall and control room from outside; the door side is open
  const c = 'wall_panel';
  b.wall(c, 'z', 12.3, [-8.3, 8.3], [0, 10.4], { a: -2.5, b: 2.5, y0: 0, y1: 6 }, 0.2).wall(c, 'x', 8.4, [-12.3, 12.4], [0, 10.4], null, 0.2).wall(c, 'z', -12.4, [-15.3, 8.4], [0, 10.4], null, 0.2);
  b.box('steel_paint_navy', [25.2, 0.3, 17.2], [0, 10.6, 0]);
  b.wall(c, 'x', -8.7, [-12.3, 1.8], [0, 10.4], null, 0.2).wall(c, 'x', -8.7, [1.8, 12.3], [5.95, 10.4], null, 0.2);
  b.wall(c, 'z', 11.35, [-15.3, -8.3], [0, 5.95], { a: -14.2, b: -9, y0: 3.55, y1: 5.1 }, 0.2).wall(c, 'x', -15.4, [1.7, 11.4], [0, 5.95], null, 0.2);
  b.box('steel_paint_navy', [9.9, 0.2, 7.4], [6.5, 6.05, -11.9]);
  b.box('light_lamp', [0.12, 0.2, 0.5], [12.5, 6.6, 0]);
});

/** Dunes: low near the road and the pad, higher to the sides, flat to the shore. */
function dunes(): PlaneGeometry {
  const g = new PlaneGeometry(2600, 2600, 260, 260);
  g.rotateX(-Math.PI / 2);
  g.translate(150, 0, 0);
  const p = g.getAttribute('position') as BufferAttribute;
  const uv = g.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const road = x > -30 && x < PX + 60 ? Math.max(0, Math.abs(z) - 12) : 60;
    const pad = Math.max(0, Math.hypot(x - PX, z) - 78);
    const home = Math.max(0, Math.hypot(x, z + 3) - 26);
    const calm = Math.min(1, road / 55, pad / 60, home / 60);
    const shore = Math.min(1, Math.max(0, (SHORE - x) / 220));
    const h = 2.6 * Math.sin(x * 0.021 + Math.sin(z * 0.013) * 2.2) * Math.sin(z * 0.027 + 1.7) + 1.3 * Math.sin(x * 0.067 + z * 0.041) + 0.6 * Math.sin(z * 0.13 - x * 0.09);
    p.setY(i, -0.12 + Math.max(-0.4, h + 0.9) * calm * shore - (1 - shore) * 2.5);
    uv.setXY(i, x, z);
  }
  g.computeVertexNormals();
  return g;
}
let land: PlaneGeometry | null = null;

export function PadExterior(): React.JSX.Element {
  const ground = useMemo(() => (land ??= dunes()), []);
  return (
    <group name="pad_exterior">
      <Dawn />
      <mesh geometry={ground} material={sharedMaterial('sand')} receiveShadow />
      <mesh position={[SHORE + 6900, -1.1, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[14200, 24000]} /><meshStandardMaterial color="#16222e" roughness={0.32} metalness={0.05} /></mesh>
      <Solids of={hard()} />
      <RoomLamp position={[PX - 46, 13, 0]} color="#FFF3E2" intensity={2600} distance={160} />
      <RoomLamp position={[PX + 16, 13, 40]} color="#FFF3E2" intensity={2200} distance={160} />
    </group>
  );
}
