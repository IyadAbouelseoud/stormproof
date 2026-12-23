// The flight's sounds, through the frame and over the radio only. Files are made by assets/audio/flight.py; levels and
// lengths: public/audio/manifest-flight.json.
import type { CueDef, CueTable } from '../../core/contracts';

const f = (name: string, count = 1): string[] =>
  count === 1 ? [`audio/flight-${name}.mp3`] : Array.from({ length: count }, (_, i) => `audio/flight-${name}-${i + 1}.mp3`);
const fx = (name: string, count = 1, more: Partial<CueDef> = {}): CueDef => ({ files: f(name, count), bus: 'effects', pitch: 0.02, ...more });

export const FLIGHT_CUES: CueTable = {
  'flight.slew': fx('slew', 1, { gain: 0.8 }),
  'flight.lock': fx('lock', 1, { gain: 0.7 }),
  'flight.shutter': fx('shutter', 2),
  'flight.readout': fx('readout', 1, { gain: 0.8, pitch: 0 }),
  'flight.hold': fx('hold', 1, { gain: 0.8 }),
  'flight.print': fx('print', 2, { gain: 0.8 }),
  'flight.downlink': fx('downlink', 1, { gain: 0.6, pitch: 0 }),
  'flight.breakup': fx('breakup', 1, { gain: 0.8, pitch: 0 }),
  'flight.crackle': fx('crackle', 2, { gain: 0.6 }),
  'flight.storm': fx('storm', 1, { loop: true, pitch: 0 }),
  'flight.safe': fx('safe', 1, { pitch: 0 }),
  'flight.ride': fx('ride', 1, { pitch: 0 }),
  'flight.reset': fx('reset', 1, { pitch: 0 }),
  'flight.fall': fx('fall', 1, { pitch: 0 }),
};
