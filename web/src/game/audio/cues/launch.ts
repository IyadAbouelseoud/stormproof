// The launch's sounds. Made by assets/audio/launch.py; levels and lengths: public/audio/manifest-launch.json.
// When each is heard: scenes/launch/sound.ts.
import type { CueDef, CueTable } from '../../core/contracts';

const fx = (name: string, more: Partial<CueDef> = {}): CueDef => ({ files: [`audio/launch-${name.replaceAll('.', '-')}.mp3`], bus: 'effects', pitch: 0, ...more });
const bed = (name: string, more: Partial<CueDef> = {}): CueDef => fx(name, { loop: true, ...more });

// The one loud place in the game: these go well above the rest.
const LOUD = 1.45;

export const LAUNCH_CUES: CueTable = {
  'launch.go.1': fx('go.1'), 'launch.go.2': fx('go.2'), 'launch.go.3': fx('go.3'), 'launch.go.4': fx('go.4'),
  'launch.nogo': fx('nogo'),
  'launch.charge': fx('charge', { gain: 0.8 }),
  'launch.commit': fx('commit'),
  'launch.vent': bed('vent'),
  'launch.water': bed('water'),
  'launch.ignite': fx('ignite', { gain: LOUD }),
  'launch.roar': bed('roar', { gain: LOUD }),
  'launch.crackle': bed('crackle', { gain: LOUD }),
  'launch.rumble': bed('rumble', { gain: LOUD }),
  'launch.clamps': fx('clamps', { gain: 0.5 * LOUD }),
  'launch.pass': fx('pass', { gain: LOUD }),
  'launch.hull': bed('hull'),
  'launch.second': bed('second'),
  'launch.cutoff': fx('cutoff', { gain: 0.8 }),
  'launch.stage': fx('stage', { gain: 1.2 }),
  'launch.relight': fx('relight', { gain: 0.6 }),
  'launch.fairing': fx('fairing', { gain: 0.9 }),
  'launch.sun': fx('sun', { gain: 0.8 }),
  'launch.release': fx('release', { gain: 0.8 }),
  'launch.signal': fx('signal', { gain: 0.7 }),
};
