// Title: the hall at night, and the lamp over the bench coming on. The hall itself is mounted by core/SiteStage.
import React, { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { audio } from '../../audio';
import { reducedMotion } from '../../core/settings';
import { useGame } from '../../core/mission';
import { MOODS, look } from '../../look';
import { hallReady } from '../../places/Hall';
import { FINISHED_PARTS, preloadSatellite } from '../../satellite/Satellite';
import { BenchSet } from '../hangar/Bench';
import { dressBench } from '../hangar/store';
import { Patches, TitleHands, lampKey } from './Hands';

/** Seconds of darkness once the room is there, before the switch: short for who has already waited. */
const dark = (): number => (from0 > 4000 ? 0.35 : 1.2);
let from0 = 0;
/** The lamp comes on once per visit; later the title is simply lit. */
let lit = false;
/** Resolves when the title's picture is complete: whatever only later scenes need waits for this. */
let lampIsOn: () => void = () => undefined;
export const lampOn = new Promise<void>((r) => { lampIsOn = r; });
void lampOn.then(() => { document.documentElement.dataset.lamp = 'on'; });

/** A cold filament draws hard, overshoots a little and settles. 0..1 over about a second. */
export function filament(t: number): number {
  if (t <= 0) return 0;
  const warm = 1 - Math.exp(-((t / 0.16) ** 1.6));
  return warm * (1 + 0.09 * Math.exp(-t / 0.22) * Math.sin(Math.min(1, t / 0.3) * Math.PI));
}

export function TitleWorld(): React.JSX.Element {
  const built = useGame((s) => s.built);
  useEffect(() => dressBench(built), [built]);
  /** Clock time at which the room could first be seen. Not a sum of frames: a slow machine gets its lamp just as soon. */
  const from = useRef(0);
  const clicked = useRef(false);
  /** The satellite's files are in: the lamp never comes on over an empty turntable. */
  const whole = useRef(false);
  useEffect(() => { void preloadSatellite(FINISHED_PARTS, { closed: true }).catch(() => undefined).then(() => { whole.current = true; }); }, []);
  const hum = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!lit && !reducedMotion()) {
      look.lamp = 0;
      look.exposure = MOODS.dark.exposure / MOODS.lamp.exposure; // the eye is used to the dark
    } else lit = true;
    const h = hum;
    return () => { look.lamp = null; look.exposure = 1; h.current?.(); h.current = null; };
  }, []);
  useFrame(() => {
    if (lit) {
      lampIsOn();
      if (lampKey.at) {
        // Off: the wire cools through red in a quarter of a second. On: as the first time. The eye follows more slowly.
        const s = (performance.now() - lampKey.at) / 1000;
        look.lamp = lampKey.on ? filament(s) : Math.exp(-s / 0.09);
        const open = MOODS.dark.exposure / MOODS.lamp.exposure;
        look.exposure = lampKey.on ? 1 : 1 + (open - 1) * Math.min(1, s / 1.6);
        if (lampKey.on && s > 2) { look.lamp = null; lampKey.at = 0; }
        if (!lampKey.on) { hum.current?.(); hum.current = null; return; }
      }
      hum.current ??= audio.loop('lamp.hum', { at: look.bulb, gain: 0.25, fade: 2 });
      return;
    }
    if (!hallReady.bench || !whole.current || look.captured === 0) return;
    from.current ||= from0 = performance.now();
    const on = (performance.now() - from.current) / 1000 - dark();
    if (on < 0) return;
    if (!clicked.current) {
      clicked.current = true;
      lampIsOn();
      audio.play('lamp.switch', { at: look.bulb });
      audio.play('lamp.warm', { at: look.bulb, gain: 0.7 });
      look.exposure = 1;
    }
    look.lamp = filament(on - 0.05);
    if (on > 2) { lit = true; look.lamp = null; }
  });
  return <><BenchSet live={false} finished /><Patches /><TitleHands /></>;
}
