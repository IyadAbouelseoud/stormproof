import { describe, expect, it } from 'vitest';
import { holes } from '../src/game/audio/mixer';
import { airAt, limiterTrim } from '../src/game/audio/mix';
import { answer, Composer, forMeasuring, seeded, voicing } from '../src/game/audio/score';
import { crossed } from '../src/game/audio/places';
import { PATIENCE, VoiceBook, VoiceLoop, weight, type Call } from '../src/game/audio/voices';
import type { Speech } from '../src/game/audio/mixer';

const flush = async (): Promise<void> => { for (let i = 0; i < 4; i++) await Promise.resolve(); };
/** A loop with a pretend mouth: `log` is what was begun, `end()` lets the current clip finish. */
function booth(known: (text: string) => boolean = () => true) {
  const log: string[] = [], cut: string[] = [];
  const s = { now: 0, said: 0, open: 0, most: 0, end: () => undefined as void };
  const loop = new VoiceLoop(async (file, from, _trouble, ended): Promise<Speech> => {
    log.push(from ? `${file}@${from.toFixed(2)}` : file);
    s.most = Math.max(s.most, ++s.open);
    s.end = () => { s.open--; ended(); };
    return { seconds: 3, get said() { return from + s.said; }, stop: () => { s.open--; cut.push(file); } };
  }, (text) => (known(text) ? { file: text, seconds: 3, scene: 'x' } : undefined), () => s.now);
  let id = 0;
  const call = async (key: string, text = key): Promise<Call> => { const c: Call = { id: ++id, key, from: 'science', text }; loop.call(c); await flush(); return c; };
  return { loop, log, cut, s, call };
}
const SMALL = 'ev.one', STORY = 'radio.gap', NOW = 'radio.storm';

describe('the voices on the loop', () => {
  it('knows what cannot wait', () => { expect([SMALL, STORY, NOW, 'launch.ignition'].map(weight)).toEqual([1, 2, 3, 3]); });
  it('says one call at a time, and the next when it is over', async () => {
    const b = booth();
    await b.call(STORY, 'a'); await b.call(STORY, 'b');
    expect(b.log).toEqual(['a']);
    b.s.end(); await flush();
    expect(b.log).toEqual(['a', 'b']);
    expect(b.s.most).toBe(1);
  });
  it('lets what matters more cut in, and small talk never', async () => {
    const b = booth();
    await b.call(STORY, 'story'); await b.call(NOW, 'storm'); await b.call(SMALL, 'chat');
    expect(b.log).toEqual(['story', 'storm']);
    expect(b.cut).toEqual(['story']);
  });
  it('drops what has waited too long, or whose words are gone', async () => {
    const b = booth();
    await b.call(STORY, 'a'); await b.call(STORY, 'late');
    b.s.now = PATIENCE + 0.1; b.s.end(); await flush();
    await b.call(STORY, 'c'); await b.call(STORY, 'gone');
    b.loop.showing([3]); b.s.end(); await flush();
    expect(b.log).toEqual(['a', 'c']);
  });
  it('goes on without a clip, and stops small talk under a line that has none', async () => {
    const b = booth((t) => t !== 'none');
    await b.call(SMALL, 'chat'); await b.call(NOW, 'none');
    expect(b.cut).toEqual(['chat']);
    expect(b.loop.speaking).toBeNull();
  });
  it('stops in mid word while the game is held and goes on from there', async () => {
    const b = booth();
    await b.call(STORY, 'a');
    b.s.said = 1.5; b.loop.hold(true); await flush();
    expect(b.s.open).toBe(0);
    b.loop.hold(false); await flush();
    expect(b.log).toEqual(['a', 'a@1.38']);
  });
  it('says nothing that is called while held until it is let go', async () => {
    const b = booth();
    b.loop.hold(true); await b.call(STORY, 'a');
    expect(b.log).toEqual([]);
    b.loop.hold(false); await flush();
    expect(b.log).toEqual(['a']);
  });
  it('changes language at once', async () => {
    const b = booth();
    const c = await b.call(STORY, 'hello');
    b.loop.reword(() => 'marhaban', [c.id]); await flush();
    expect(b.log).toEqual(['hello', 'marhaban']);
    expect(b.s.most).toBe(1);
  });
  it('finds a clip by the station and the exact words only', () => {
    const book = new VoiceBook();
    book.read({ en: [['Go', 'science', 'a.mp3', 1, 'launch'], ['Go', 'ground', 'b.mp3', 1, 'launch'], ['2 left', 'ground', 'c.mp3', 1, 'launch']] });
    expect(book.find('en', 'Go', 'ground')?.file).toBe('audio/voice/b.mp3');
    expect(book.find('en', 'Go.', 'ground')).toBeUndefined();
    expect(book.find('ar', 'Go', 'ground')).toBeUndefined();
    expect(book.common('en', 'launch')).toHaveLength(2);
  });
});

describe('the mix', () => {
  it('carries everything at sea level and nothing in space', () => {
    expect(airAt(1).hz).toBeCloseTo(16000);
    expect(airAt(1).gain).toBe(1);
    expect(airAt(0).gain).toBe(0);
    expect(airAt(0.5).hz).toBeLessThan(airAt(0.8).hz);
    expect(limiterTrim()).toBeLessThan(1);
  });
  it('takes no whole word out of a call', () => {
    for (let i = 0; i < 40; i++) {
      const h = holes(5, i / 39, seeded(i));
      expect(h.every(([at, len]) => at >= 0.25 && len < 0.08)).toBe(true);
      expect(h.reduce((a, [, len]) => a + len, 0)).toBeLessThan(5 / 6);
    }
  });
  it('hears the hull when she goes into the light and out of it, not when the clock jumps', () => {
    expect(crossed(-2.1, -2.05)).toBe(true);
    expect(crossed(2.05, 2.1)).toBe(true);
    expect(crossed(3.1, -3.1)).toBe(false);
    expect(crossed(0, 0.1)).toBe(false);
  });
});

describe('the music', () => {
  it('never lets the hall have the fourth note; the Sun brings it', () => {
    for (let seed = 0; seed < 20; seed++) {
      const c = new Composer('hall', seeded(seed));
      for (let i = 0; i < 40; i++) expect(c.next()!.notes.some((n) => n.key % 12 === 7 && n.key > 60)).toBe(false);
    }
    expect(answer('sun').some((n) => n.key === 67)).toBe(true);
    expect(answer('parted').some((n) => n.key === 67)).toBe(false);
  });
  it('comes to an end', () => {
    const c = new Composer('end', seeded(1));
    let n = 0;
    while (c.next()) expect(++n).toBeLessThan(20);
  });
  it('plays every note from a key close by', () => {
    const { phrases, moments } = forMeasuring();
    for (const n of [...Object.values(phrases), ...Object.values(moments)].flat()) expect(Math.abs(12 * Math.log2(voicing(n.on, n.key).rate))).toBeLessThanOrEqual(6);
  });
});
