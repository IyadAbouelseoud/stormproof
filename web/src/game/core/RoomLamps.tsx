// Small lamps for the rooms. Three.js builds every material again when the number of lights changes, which stopped the
// game for seconds at each doorway. So the lights are mounted once, always the same number, and a <RoomLamp> in a place
// or scene only says where one is wanted; the brightest asks near the view get them. Never mount a pointLight yourself.
import React, { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, Vector3, type Group, type HemisphereLight, type PointLight, type Vector3Tuple } from 'three';
import { useQualitySettings } from './settings';

interface Ask { at: Vector3; color: Color; intensity: number; distance: number; score: number; node: Group; gain?: { current: number } }
const asks = new Set<Ask>();
/** Light from below in space: Earthshine. SpaceStage sets it; 0 on the ground. */
export const earthshine = { value: 0 };

/** `gain` is read every frame: for a light that lives, such as a flame. */
export function RoomLamp({ position, color, intensity, distance, gain }: { position: Vector3Tuple; color: string; intensity: number; distance: number; gain?: { current: number } }): React.JSX.Element {
  const node = useRef<Group>(null);
  const ask = useRef<Ask | null>(null);
  useEffect(() => {
    const a: Ask = { at: new Vector3(), color: new Color(), intensity: 0, distance: 1, score: 0, node: node.current!, gain };
    ask.current = a;
    asks.add(a);
    return () => { asks.delete(a); };
  }, []);
  useEffect(() => { const a = ask.current; if (a) { a.color.set(color); a.intensity = intensity; a.distance = distance; } }, [color, intensity, distance]);
  return <group ref={node} position={position} />;
}
const shown = (g: Group): boolean => { for (let o: Group | null = g; o; o = o.parent as Group | null) if (!o.visible) return false; return true; };

export function RoomLamps(): React.JSX.Element {
  const count = useQualitySettings((s) => (s.level === 'lite' ? 2 : s.quality === 'low' ? 3 : 5));
  const lights = useRef<(PointLight | null)[]>([]);
  const below = useRef<HemisphereLight>(null);
  useFrame(({ camera }) => {
    if (below.current) below.current.intensity = earthshine.value;
    for (const a of asks) {
      a.node.getWorldPosition(a.at);
      a.score = shown(a.node) ? (a.intensity * (a.gain?.current ?? 1)) / (4 + a.at.distanceToSquared(camera.position)) : 0;
    }
    const best = [...asks].filter((a) => a.score > 0).sort((a, b) => b.score - a.score);
    for (let i = 0; i < count; i++) {
      const l = lights.current[i];
      const a = best[i];
      if (!l) continue;
      l.intensity = a ? a.intensity * (a.gain?.current ?? 1) : 0;
      if (a) { l.position.copy(a.at); l.color.copy(a.color); l.distance = a.distance; }
    }
  });
  return (
    <>
      <hemisphereLight ref={below} color="#1B2436" groundColor="#7FB0F2" intensity={0} />
      {Array.from({ length: count }, (_, i) => <pointLight key={`${count}-${i}`} ref={(l) => { lights.current[i] = l; }} intensity={0} decay={2} />)}
    </>
  );
}
