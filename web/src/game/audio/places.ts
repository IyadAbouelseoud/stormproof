// What a place sounds like: loops that belong to where the camera is, not to a scene's code.
import type { Mixer } from './mixer';
import { useDirector } from '../core/director';

const HERE: Record<string, readonly string[]> = {
  title: ['hall.night'], hangar: ['hall.vent'], briefing: ['hall.vent'], planning: ['hall.vent'],
  debrief: ['hall.vent'], archive: ['hall.night'], launch: ['hall.vent'], pad: ['pad.wind', 'pad.sea'], orbit: ['orbit.carrier', 'orbit.wheel'],
};
let on: { key: string; loops: (() => void)[] } = { key: '', loops: [] };
function placeSound(audio: Mixer, key: string): void {
  if (key === on.key) return;
  for (const l of on.loops) l();
  on = { key, loops: (HERE[key] ?? []).filter((c) => audio.has(c)).map((c) => audio.loop(c, { fade: 1.2 })) };
}
/** The beds stop, for a silence that is part of the scene. The next change of scene brings them back. */
export const hushPlace = (audio: Mixer): void => placeSound(audio, '');
/** Follows the director. `mood` tells the pad from the control room and space from both. */
export function startPlaces(audio: Mixer): () => void {
  const see = (): void => { const d = useDirector.getState(); placeSound(audio, d.space === 'space' ? 'orbit' : d.mood === 'dawn' ? 'pad' : d.scene ?? ''); };
  see();
  const off = useDirector.subscribe(see);
  return () => { off(); placeSound(audio, ''); };
}
