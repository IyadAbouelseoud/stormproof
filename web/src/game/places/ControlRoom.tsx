// The control room (SITE.controlRoom): upstairs on the hall's north side. South window into the hall, east
// window to the pad, a round glass table that shows the Earth, three desks, the Lead's lectern, the wall
// screen with the Sun, and the black box wall. Blockout at true size; the Story lane builds the real one.
import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, type Mesh } from 'three';
import { RoomLamp } from '../core/RoomLamps';
import { useDirector } from '../core/director';
import { Solids, once } from './build';

/** Points other scenes compose with, in site metres. */
export const ROOM = {
  floor: 2.75,
  table: [6.5, 3.55, -11.5] as [number, number, number],
  /** Centre of the globe over the table; radius of the Earth on it. */
  globe: [6.5, 3.98, -11.5] as [number, number, number],
  globeR: 0.34,
  /** Wall screen, facing +x. */
  sunScreen: { center: [2.1, 4.35, -11.5] as [number, number, number], size: 1.5 },
  /** Black box wall, facing +z. */
  wall: { center: [6.4, 4.3, -14.9] as [number, number, number], size: [4.6, 1.5] as [number, number] },
};
const [X0, X1, Y0, Y1, Z0, Z1] = [2, 11, 2.75, 5.65, -15, -8.12];

const room = once((b) => {
  b.box('carpet_navy', [X1 - X0, 0.12, Z1 - Z0], [6.5, Y0 - 0.06, (Z0 + Z1) / 2]);
  b.box('wall_panel', [X1 - X0, 0.12, Z1 - Z0], [6.5, Y1 + 0.06, (Z0 + Z1) / 2]);
  b.wall('wall_panel', 'x', Z0 - 0.06, [X0, X1], [Y0, Y1], null);
  b.wall('wall_panel', 'x', Z1, [X0, X1], [Y0, Y1], { a: 3.4, b: 9.6, y0: 3.6, y1: 5.15 });
  b.wall('wall_panel', 'z', X0 - 0.06, [Z0, Z1], [Y0, Y1], null);
  b.wall('wall_panel', 'z', X1 + 0.06, [Z0, Z1], [Y0, Y1], { a: -14.2, b: -9, y0: 3.55, y1: 5.1 });
  // window frames
  for (const x of [3.4, 6.5, 9.6]) b.box('steel_paint_navy', [0.07, 1.6, 0.16], [x, 4.37, Z1]);
  for (const y of [3.6, 5.15]) b.box('steel_paint_navy', [6.27, 0.07, 0.18], [6.5, y, Z1]);
  for (const z of [-14.2, -11.6, -9]) b.box('steel_paint_navy', [0.16, 1.6, 0.07], [X1 + 0.06, 4.32, z]);
  for (const y of [3.55, 5.1]) b.box('steel_paint_navy', [0.18, 0.07, 5.27], [X1 + 0.06, y, -11.6]);
  // The panes are only a hint of dust: a real glass here mirrors every lamp in the room as a blot over the pad.
  // skirting and cable tray: something close and something far
  b.box('steel_paint_grey', [X1 - X0, 0.1, 0.03], [6.5, Y0 + 0.05, Z0 + 0.02]).box('steel_paint_grey', [8.6, 0.05, 0.16], [6.5, 5.45, Z0 + 0.1]);
  // ceiling grid
  for (let x = 3.2; x < 11; x += 1.2) b.box('steel_paint_grey', [0.025, 0.02, Z1 - Z0], [x, Y1 - 0.01, (Z0 + Z1) / 2]);
  for (let z = -14.4; z < -8.2; z += 1.2) b.box('steel_paint_grey', [X1 - X0, 0.02, 0.025], [6.5, Y1 - 0.01, z]);
  // the table: brass rim, glass top, six legs
  const [tx, ty, tz] = ROOM.table;
  b.lathe('brass', [[0.93, -0.035], [1.0, -0.035], [1.01, 0], [1.0, 0.03], [0.965, 0.03], [0.96, 0.005], [0.93, 0.005]], [tx, ty, tz], 72);
  // Dark satin glass: a clear one mirrored the bench lamp of the hall as a pale block.
  b.cyl('anodised_black', 0.96, 0.96, 0.014, [tx, ty + 0.006, tz], undefined, 72);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    b.bar('wood_dark', [tx + Math.cos(a) * 0.8, Y0, tz + Math.sin(a) * 0.8], [tx + Math.cos(a) * 0.86, ty - 0.03, tz + Math.sin(a) * 0.86], 0.07);
  }
  b.lathe('wood_dark', [[0.7, 0], [0.86, 0], [0.86, 0.07], [0.7, 0.07]], [tx, ty - 0.11, tz], 48);
  b.lathe('brass', [[0.09, 0], [0.1, 0.02], [0.03, 0.04], [0.02, 0.07]], [tx, ty + 0.012, tz], 32);
  // three desks with consoles: Science (west), Power (north), Orbit (east, under the pad window)
  const desk = (x: number, z: number, turn: number): void => {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const at = (dx: number, y: number, dz: number): [number, number, number] => [x + dx * c + dz * s, Y0 + y, z - dx * s + dz * c];
    const r: [number, number, number] = [0, turn, 0];
    b.box('wood_dark', [1.7, 0.04, 0.8], at(0, 0.74, 0), r);
    for (const dx of [-0.78, 0.78]) b.box('steel_paint_grey', [0.05, 0.72, 0.74], at(dx, 0.36, 0), r);
    b.box('steel_paint_grey', [0.42, 0.55, 0.6], at(0.5, 0.43, 0), r);
    b.box('steel_paint_navy', [0.62, 0.3, 0.3], at(-0.48, 0.91, -0.2), r).box('anodised_black', [0.56, 0.2, 0.01], at(-0.48, 0.92, -0.045), r);
    for (let i = 0; i < 6; i++) b.cyl('brass', 0.011, 0.011, 0.02, at(-0.71 + i * 0.09, 0.86, -0.035), [Math.PI / 2, turn, 0], 10);
    for (let i = 0; i < 3; i++) b.box(i === 1 ? 'led_amber' : 'led_green', [0.012, 0.012, 0.008], at(-0.7 + i * 0.05, 0.99, -0.036), r);
    b.box('chip_black', [0.56, 0.34, 0.035], at(0.32, 1.08, -0.18), r).box('screen', [0.52, 0.3, 0.004], at(0.32, 1.08, -0.16), r).box('chip_black', [0.05, 0.16, 0.05], at(0.32, 0.84, -0.2), r).box('chip_black', [0.24, 0.015, 0.16], at(0.32, 0.77, -0.18), r);
    b.box('chip_black', [0.42, 0.02, 0.14], at(0.3, 0.775, 0.12), r);
    // desk lamp: base, two arms, shade with its bulb
    b.cyl('brass', 0.07, 0.08, 0.02, at(-0.05, 0.77, -0.24), undefined, 20).bar('brass', at(-0.05, 0.78, -0.24), at(-0.12, 1.12, -0.26), 0.014).bar('brass', at(-0.12, 1.12, -0.26), at(-0.02, 1.28, -0.06), 0.014);
    b.cyl('brass', 0.03, 0.085, 0.1, at(0, 1.24, -0.02), [0.35, turn, 0], 20, true).ball('light_lamp', 0.026, at(0.002, 1.215, -0.012), 12);
    // chair
    b.box('rubber_black', [0.46, 0.07, 0.46], at(0.1, 0.48, 0.72), r).box('rubber_black', [0.42, 0.5, 0.06], at(0.1, 0.84, 0.95), r).cyl('steel_dark', 0.025, 0.025, 0.36, at(0.1, 0.27, 0.72), undefined, 10);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; b.bar('steel_dark', at(0.1, 0.1, 0.72), at(0.1 + Math.cos(a) * 0.29, 0.05, 0.72 + Math.sin(a) * 0.29), 0.035); }
  };
  desk(2.65, -9.6, Math.PI / 2);
  desk(4.0, -14.45, 0);
  desk(10.4, -11.4, -Math.PI / 2);
  // the Lead stands: a lectern by the table
  b.box('wood_dark', [0.62, 0.04, 0.46], [8.15, Y0 + 1.1, -13.0], [0.3, -0.5, 0]).box('wood_dark', [0.12, 1.06, 0.12], [8.15, Y0 + 0.54, -13.02], [0, -0.5, 0]).box('wood_dark', [0.5, 0.05, 0.4], [8.15, Y0 + 0.03, -13.02], [0, -0.5, 0]).box('paper', [0.42, 0.006, 0.3], [8.15, Y0 + 1.126, -12.995], [0.3, -0.5, 0]);
  // Sun screen frame and the black box wall
  const s = ROOM.sunScreen;
  b.box('chip_black', [0.08, s.size + 0.12, s.size + 0.12], [s.center[0] - 0.03, s.center[1], s.center[2]]);
  const w = ROOM.wall;
  b.box('cork', [w.size[0], w.size[1], 0.03], [w.center[0], w.center[1], w.center[2] - 0.03]);
  for (const y of [-1, 1]) b.box('wood_dark', [w.size[0] + 0.1, 0.05, 0.06], [w.center[0], w.center[1] + (y * w.size[1]) / 2, w.center[2] - 0.02]);
  for (const x of [-1, 1]) b.box('wood_dark', [0.05, w.size[1] + 0.1, 0.06], [w.center[0] + (x * w.size[0]) / 2, w.center[1], w.center[2] - 0.02]);
  // picture lights over the wall
  for (const x of [-1.3, 1.3]) b.box('brass', [0.7, 0.05, 0.07], [w.center[0] + x, 5.2, w.center[2] + 0.24]).box('light_lamp', [0.62, 0.012, 0.04], [w.center[0] + x, 5.172, w.center[2] + 0.24]).bar('brass', [w.center[0] + x, 5.21, w.center[2]], [w.center[0] + x, 5.21, w.center[2] + 0.24], 0.018);
});

/** The walls do not cast shadows, so the bench lamp of the hall shone straight through them onto the glass table. */
function LampBlock(): React.JSX.Element {
  const ref = useRef<Mesh>(null);
  // Not at dawn: then the low Sun has to come in through the window.
  useFrame(() => { if (ref.current) ref.current.visible = useDirector.getState().scene !== 'launch'; });
  return (
    <mesh ref={ref} position={[(X0 + X1) / 2, (Y0 + Y1) / 2, (Z0 + Z1) / 2]} castShadow>
      <boxGeometry args={[X1 - X0 + 0.1, Y1 - Y0 + 0.1, Z1 - Z0 + 0.1]} />
      <meshBasicMaterial colorWrite={false} depthWrite={false} side={DoubleSide} />
    </mesh>
  );
}

export function ControlRoom(): React.JSX.Element {
  return (
    <group name="control_room">
      <Solids of={room()} cast={false} />
      <LampBlock />
      {/* The lamps on the desks, the picture lights and the table's own glow. */}
      <RoomLamp position={[2.7, 3.95, -9.55]} color="#FFC58F" intensity={0.55} distance={5} />
      <RoomLamp position={[4.6, 4.5, -14.3]} color="#FFC890" intensity={0.8} distance={5} />
      <RoomLamp position={[6.5, 4.25, -11.5]} color="#9DB4E8" intensity={0.7} distance={6} />
    </group>
  );
}
