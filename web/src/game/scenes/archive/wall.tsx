// The north wall of the control room as a board: where past flights hang, and where a flight just flown is taken apart.
import React, { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { damp } from '../../core/camera';
import { RoomLamp } from '../../core/RoomLamps';
import { ROOM } from '../../places/ControlRoom';
import { lamps } from '../../places/room/seen';
import type { BoardFrame } from '../../hud/paper';

export const WALL: BoardFrame = { center: ROOM.wall.center, right: [1, 0, 0], normal: [0, 0, 1] };
/** Highest line a sheet hangs from, metres above the middle: under the frame, on the upper rail. */
export const HANG = 0.665;
export const W = 0.62;
export const L = 340;
export const K = W / L;

/** Everything inside is placed in metres from the middle of the wall. `lit`: the picture lamps are up. */
export function OnWall({ lit, x = 0, children }: { lit: boolean; x?: number; children: React.ReactNode }): React.JSX.Element {
  const gain = useRef(0.12);
  const goal = useRef(0);
  useEffect(() => { goal.current = lit ? 1 : 0.12; lamps.wall = lit; return () => { lamps.wall = false; }; }, [lit]);
  useFrame((_, dt) => { gain.current = damp(gain.current, goal.current, 5, Math.min(dt, 0.1)); });
  return (
    <group position={ROOM.wall.center} name="black_box">
      {children}
      <RoomLamp position={[x - 0.85, 0.98, 0.42]} color="#FFD3A0" intensity={0.8} distance={4.4} gain={gain} />
      <RoomLamp position={[x + 0.85, 0.98, 0.42]} color="#FFD3A0" intensity={0.8} distance={4.4} gain={gain} />
      <RoomLamp position={[x, 0.05, 1.7]} color="#FFE0BC" intensity={2.0} distance={4.8} gain={gain} />
    </group>
  );
}
