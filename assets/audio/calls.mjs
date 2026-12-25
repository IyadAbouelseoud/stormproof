// The calls that are spoken: scene, key, station, and the values of the number in it, if there is one. Used by lines.mjs and by
// web/test/sound.test.ts. A line with a live number is listed once for each value it takes in a flight (read off every demo
// flight on 25 December 2026); any other value shows its subtitle without a voice.
const range = (a, b, step = 1) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);
const L = 'systems-lead', S = 'science', P = 'power-spacecraft', O = 'orbit-comms', G = 'ground';
// scene, key, station, values
export const CALLS = [
  ['briefing', 'radio.angola.1', G], ['briefing', 'radio.jeddah.1', G],
  ...[L, S, P, O].flatMap((r) => ['go', 'risk', 'hold'].map((v) => ['launch', `verdict.${v}`, r])),
  ['launch', 'radio.locked', L], ['launch', 'radio.range', G], ['launch', 'radio.count', L], ['launch', 'radio.water', P], ['launch', 'launch.ignition', G],
  ['launch', 'launch.liftoff', O], ['launch', 'radio.tower', G], ['launch', 'radio.course', O], ['launch', 'radio.thin', S], ['launch', 'radio.engine_off', P],
  ['launch', 'launch.stage', P], ['launch', 'radio.relight', G], ['launch', 'launch.fairing', S], ['launch', 'radio.cutoff', G],
  ['launch', 'launch.separation', O], ['launch', 'launch.panels', P], ['launch', 'launch.signal', G],
  ['orbit', 'radio.sending', O], ['orbit', 'radio.holding', S], ['orbit', 'radio.falling', P], ['orbit', 'radio.record_ends', S],
  ['orbit', 'radio.riding', P], ['orbit', 'radio.going_safe', P],
  ['orbit', 'radio.storm', O, [7, 7.3, 7.7, 8, 8.3, 8.7, 9].map((kp) => ({ kp }))],
  ['orbit', 'ev.gap', O, [5, 6, 12, 13, 25, 26, 27, 50, 51, 100, 101, 200, 201, 202, 203].map((x) => ({ x }))], ['orbit', 'ev.gap_over', O, [4, 5, 6].map((x) => ({ x }))],
  ['orbit', 'ev.height', O, range(250, 550, 50).map((x) => ({ x }))], ['orbit', 'ev.year', L, range(1, 8).map((years) => ({ years }))],
  ['orbit', 'ev.turns', P, range(5000, 40000, 5000).map((n) => ({ n }))], ['orbit', 'ev.promise', L],
  ['orbit', 'ev.order', S, [...range(2, 6).map((n) => ({ n, of: 6 })), ...range(2, 9).map((n) => ({ n, of: 9 }))]],
  ['orbit', 'ev.sun', S], ['orbit', 'ev.sun_high', S],
];
/** Subtitles with no voice, on purpose: their number can be anything, or nobody on the loop says them. */
export const SILENT = ['ev.quiet', 'mem.last', 'mem.further', 'mem.record', 'radio.angola.2', 'radio.jeddah.2'];
