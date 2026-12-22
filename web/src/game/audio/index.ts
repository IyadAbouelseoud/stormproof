import { useGameSettings } from '../core/settings';
import { CUES } from './cues';
import { Mixer } from './mixer';
import { MUSIC } from './music';
import { startPlaces } from './places';

export const audio = new Mixer(CUES, MUSIC, import.meta.env.BASE_URL, import.meta.env.DEV);

let started = false;
/** Sound starts with the player's first touch or key. */
export function startAudio(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const apply = (s: ReturnType<typeof useGameSettings.getState>): void => audio.setVolumes(s.volumes, s.muted);
  apply(useGameSettings.getState());
  useGameSettings.subscribe(apply);
  startPlaces(audio);
  const unlock = (): void => audio.unlock();
  for (const e of ['pointerdown', 'pointerup', 'keydown'] as const) window.addEventListener(e, unlock, { capture: true });
  document.addEventListener('visibilitychange', () => audio.setHidden(document.hidden));
}
