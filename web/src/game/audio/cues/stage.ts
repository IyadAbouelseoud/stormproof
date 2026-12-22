// The sounds of wave 1. Files are made by assets/audio/build.py; levels and lengths: public/audio/manifest.json.
// Some sounds answer to two names, one from the build plan and one from the scene that plays it.
import type { CueDef, CueTable } from '../../core/contracts';

const f = (name: string, count = 1): string[] =>
  count === 1 ? [`audio/${name}.mp3`] : Array.from({ length: count }, (_, i) => `audio/${name}-${i + 1}.mp3`);

const fx = (name: string, count = 1, more: Partial<CueDef> = {}): CueDef => ({ files: f(name, count), bus: 'effects', pitch: 0.03, refDistance: 1.5, ...more });
const bed = (name: string, more: Partial<CueDef> = {}): CueDef => ({ files: f(name), bus: 'world', loop: true, ...more });
const ui = (name: string, count = 1, more: Partial<CueDef> = {}): CueDef => ({ files: f(name, count), bus: 'interface', pitch: 0.02, ...more });

const wingRelease = fx('wing-release', 2);
const wingSwing = fx('wing-swing', 1, { gain: 0.8 });
const wingLock = fx('wing-lock', 2);
const relay = fx('power-relay', 3, { gain: 0.7 });
const bearing = bed('turntable-turn', { bus: 'effects', refDistance: 1.5 });
const wheelRun = bed('wheel-run', { bus: 'effects', refDistance: 1 });

export const STAGE_CUES: CueTable = {
  // the hall
  'hall.vent': bed('hall-vent'),
  'hall.night': bed('hall-night'),
  'lamp.on': fx('lamp-on', 1, { pitch: 0 }),
  'lamp.switch': fx('lamp-switch', 1, { pitch: 0.01 }),
  'lamp.warm': fx('lamp-warm', 1, { pitch: 0 }),
  'lamp.hum': bed('lamp-hum', { refDistance: 0.8 }),
  'panels.on': fx('panels-on', 1, { pitch: 0, refDistance: 5 }),

  // the bench
  'part.lift': fx('part-lift', 3, { gain: 0.8 }),
  'part.carry': fx('part-carry', 2, { gain: 0.6, pitch: 0.06 }),
  'part.near': fx('part-near', 3, { gain: 0.6 }),
  'part.slide': fx('part-slide', 2, { gain: 0.8 }),
  'part.seat': fx('part-seat', 4),
  'part.latch': fx('part-latch', 4),
  'part.set': fx('part-set', 3, { gain: 0.8 }),
  'part.refuse': fx('part-refuse', 2, { gain: 0.8 }),
  'fixture.answer': fx('fixture-answer', 2),
  'torque.click': fx('torque-click', 4, { gain: 0.9, pitch: 0.015 }),
  'cover.on': fx('cover-on', 2),
  'turntable.turn': bearing,
  'turn.roll': bearing,
  'turn.detent': fx('turn-detent', 3, { gain: 0.6 }),
  'turntable.stop': fx('turntable-stop', 1),

  // first power-on
  'power.relay': relay,
  'relay.click': relay,
  'power.hum': bed('power-hum', { bus: 'effects', refDistance: 0.8 }),
  'wing.release': wingRelease,
  'holddown.release': wingRelease,
  'wing.swing': wingSwing,
  'hinge.swing': wingSwing,
  'wing.lock': wingLock,
  'hinge.lock': wingLock,
  'wheel.spinup': fx('wheel-spinup', 1, { gain: 0.45, pitch: 0, refDistance: 1 }),
  'wheel.run': wheelRun,
  'wheel.hum': wheelRun,

  // the door
  'door.motor': bed('door-motor', { bus: 'effects', refDistance: 6 }),
  'door.stop': fx('door-stop', 1, { refDistance: 6, pitch: 0.01 }),

  // panels and controls
  'ui.tick': ui('ui-tick', 3),
  'ui.confirm': ui('ui-confirm', 2),
  'switch.press': ui('ui-confirm', 2),
  'ui.warn': ui('ui-warn', 2),
  'ui.page': ui('ui-page', 2),
  'ui.handover': ui('ui-handover'),
  'ui.vote': ui('ui-vote', 3),

  // the loop
  'radio.static': bed('radio-static', { bus: 'voice' }),
  'radio.open': fx('radio-open', 2, { bus: 'voice', pitch: 0 }),
  'radio.close': fx('radio-close', 2, { bus: 'voice', pitch: 0 }),

  // the pad
  'pad.wind': bed('pad-wind'),
  'pad.sea': bed('pad-sea'),

  // orbit
  'orbit.carrier': bed('orbit-carrier'),
  'orbit.wheel': bed('orbit-wheel'),
};
