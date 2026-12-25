import { useClock } from '../core/clock';
import { useDirector } from '../core/director';
import { useGameSettings } from '../core/settings';
import { CUES } from './cues';
import { Mixer } from './mixer';
import { startPlaces, stormPlace } from './places';
import { VoiceBook, VoiceLoop, type Call } from './voices';

export const audio = new Mixer(CUES, import.meta.env.BASE_URL, import.meta.env.DEV);

let started = false;
let label: ((key: string, from: Call['from']) => void) | null = null;
/** For words that stand on a lamp or a button and not in the subtitles, such as each station's Go: says what is written there. */
export const speakLabel = (key: string, from: Call['from']): void => label?.(key, from);
/** Sound starts with the player's first touch or key. */
export function startAudio(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const apply = (s: ReturnType<typeof useGameSettings.getState>): void => audio.setVolumes(s.volumes, s.muted);
  apply(useGameSettings.getState());
  useGameSettings.subscribe(apply);
  startPlaces(audio);
  void startVoices();
  const unlock = (): void => audio.unlock();
  for (const e of ['pointerdown', 'pointerup', 'keydown'] as const) window.addEventListener(e, unlock, { capture: true });
  document.addEventListener('visibilitychange', () => audio.setHidden(document.hidden));
}

/** The voices follow the subtitles: what appears there is said, in the words and the language it appears in. */
async function startVoices(): Promise<void> {
  // The subtitles import this file, so they are asked for only now.
  const [{ useLoop }, { makeText }, { useMission }] = await Promise.all([import('../hud/kit'), import('../core/text'), import('../../store')]);
  const book = new VoiceBook();
  let storm = 0;
  const settings = (): ReturnType<typeof useGameSettings.getState> => useGameSettings.getState();
  const words = (l: { key: string; params?: Record<string, string | number> }): string => makeText(settings().language, settings().presentation).t(l.key, l.params);
  const params = new Map<number, Record<string, string | number> | undefined>();
  const loop = new VoiceLoop((f, from, trouble, ended) => audio.speak(f, from, trouble, ended), (text, from) => book.find(settings().language, text, from), () => performance.now() / 1000, () => storm);

  let seen = 0;
  useLoop.subscribe(({ lines }) => {
    loop.showing(lines.map((l) => l.id));
    for (const l of lines) {
      if (l.id <= seen) continue;
      seen = l.id;
      if (l.key === 'radio.storm') { const kp = Number(l.params?.kp) || 7; storm = Math.min(1, Math.max(0.35, (kp - 6) / 3)); stormPlace(kp); }
      // A station somebody sits at has no radio voice: its line is for that person to read out.
      if (l.from !== 'ground' && useMission.getState().teamMode) continue;
      params.set(l.id, l.params);
      loop.call({ id: l.id, key: l.key, from: l.from, text: words(l) });
    }
    for (const id of params.keys()) if (id < seen - 6) params.delete(id);
  });
  audio.onLoop = (cue, on) => { if (cue === 'flight.storm' && !on) { storm = 0; stormPlace(null); } };
  const held = (): void => loop.hold(audio.held || useClock.getState().holds.length > 0);
  useClock.subscribe(held);
  audio.onHold = held;

  let labels = 0;
  label = (key, from) => { if (from === 'ground' || !useMission.getState().teamMode) loop.call({ id: --labels, key, from, text: words({ key }) }); };

  let { language, presentation } = settings();
  const fetchAhead = (): void => { const { scene } = useDirector.getState(); if (scene) audio.prepareFiles(book.common(language, scene)); };
  useGameSettings.subscribe((s) => {
    if (s.language === language && s.presentation === presentation) return;
    ({ language, presentation } = s);
    loop.reword((c: Call) => words({ key: c.key, params: params.get(c.id) }), useLoop.getState().lines.map((l) => l.id));
    fetchAhead();
  });
  let scene = useDirector.getState().scene;
  useDirector.subscribe((d) => {
    if (d.scene === scene || d.travelling) return;
    // Nobody finishes a sentence in a room that has been left.
    if (scene && !(scene === 'launch' && d.scene === 'orbit')) loop.stop();
    scene = d.scene;
    fetchAhead();
  });
  audio.onReady(() => {
    fetch(`${import.meta.env.BASE_URL}audio/voice/index.json`).then((r) => r.json()).then((i) => { book.read(i as Parameters<VoiceBook['read']>[0]); fetchAhead(); }).catch(() => undefined);
  });
}
