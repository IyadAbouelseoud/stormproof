// NASA's pictures of the Sun as the crew has them on a day: the newest one taken so far, never one from later.
import { SKY, type SunPicture } from '../../../skyData';

const LIST: SunPicture[] = SKY.sun.filter((p) => p.wavelength === 'AIA 171').sort((a, b) => (a.date < b.date ? -1 : 1));
/** The newest `n` pictures up to a date, oldest first. */
export function sunUpTo(date: string, n = 1): SunPicture[] {
  let i = LIST.length;
  while (i > 0 && LIST[i - 1]!.date > date) i--;
  return LIST.slice(Math.max(0, i - n), i);
}
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
