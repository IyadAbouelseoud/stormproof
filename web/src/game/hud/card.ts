// A printed card of one flight, made on the device. The picture on it is the flight itself: once round the circle is the
// whole flight, the line is the height of every day, and the rays are the Sun of every month. Nothing on it is decoration.
import { sunMonths } from '../../engineAdapter';
import type { SimResult } from '../../engineAdapter';
import type { PastFlight } from '../core/mission';
import type { Text } from '../core/text';

export const CARD = { w: 1080, h: 1350 } as const;
const C = { night: '#0b111b', deep: '#05080d', bone: '#ece5d8', soft: '#b9b3a6', faint: '#7f7c74', brass: '#e6c68c', sol: '#ff5a1f', amber: '#ffc766', lapis: '#93a6ff', paper: '#f1ebdf' };
const css = (name: string, fall: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || getComputedStyle(document.querySelector('.sp-game') ?? document.body).getPropertyValue(name).trim() || fall;

/** The days that really happened, launch day first: until it fell, or until the record ends. */
export function realDays(r: SimResult): SimResult['timeline'] {
  const cut = r.timeline.findIndex((d) => d.forecast);
  return cut > 0 ? r.timeline.slice(0, cut + 1) : r.timeline;
}
const warmth = (f: number): string => {
  const k = Math.min(1, Math.max(0, (f - 70) / 150));
  const a = [201, 161, 90]; const b = [255, 90, 31];
  return `rgb(${a.map((x, i) => Math.round(x + (b[i]! - x) * k)).join(' ')})`;
};

export async function drawCard(p: PastFlight, n: number, r: SimResult, tx: Text): Promise<HTMLCanvasElement> {
  const { t, num, lang } = tx;
  const ui = css('--ui', 'sans-serif');
  const display = css('--display', ui);
  const words = `${t(`mission.${p.design.scenarioId}.title`)} ${t('box.flight', { n: num(n) })}`;
  await Promise.all([`800 80px ${display}`, `600 30px ${ui}`, `400 24px ${ui}`].map((f) => document.fonts?.load(f, `${words}A1`).catch(() => undefined)));
  const c = document.createElement('canvas');
  c.width = CARD.w; c.height = CARD.h;
  const g = c.getContext('2d')!;
  const rtl = lang === 'ar';
  g.direction = rtl ? 'rtl' : 'ltr';
  const M = 92;
  const start = rtl ? CARD.w - M : M;
  const end = rtl ? M : CARD.w - M;
  const say = (s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'start', most?: number): number => {
    let f = font;
    g.font = f;
    // A long line is set smaller, never squeezed.
    if (most) for (let px = Number(/(\d+)px/.exec(f)![1]); g.measureText(s).width > most && px > 14; ) { px -= 2; f = font.replace(/\d+px/, `${px}px`); g.font = f; }
    g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y);
    return g.measureText(s).width;
  };

  // paper, then the print on it
  g.fillStyle = C.paper; g.fillRect(0, 0, CARD.w, CARD.h);
  const sky = g.createRadialGradient(540, 520, 60, 540, 560, 900);
  sky.addColorStop(0, '#16233a'); sky.addColorStop(0.45, C.night); sky.addColorStop(1, C.deep);
  g.fillStyle = sky; g.fillRect(34, 34, CARD.w - 68, CARD.h - 68);

  say('STORMPROOF', start, 128, `800 54px 'Big Shoulders Display', sans-serif`, C.bone);
  say(t('box.flight', { n: num(n) }), end, 124, `600 30px ${ui}`, C.brass, 'end');

  // ---- the flight ----
  const days = realDays(r);
  const last = days.at(-1)!;
  const fell = r.outcome.kind === 'reentered';
  const total = Math.max(1, days.length - 1);
  const cx = 540, cy = 530, earth = 118;
  const top = Math.max(420, ...days.map((d) => d.altitudeKm));
  const at = (km: number): number => earth + ((Math.max(km, 0) / top) * 150);
  // a small gap at the top parts the first day from the last
  const angle = (i: number): number => -Math.PI / 2 + 0.05 + (i / total) * (Math.PI * 2 - 0.1);
  const rays = new Map((sunMonths() ?? []).map((m) => [m.month, m]));
  const first = Date.parse(`${days[0]!.date}T00:00:00Z`);
  for (const month of [...new Set(days.map((d) => d.date.slice(0, 7)))]) {
    const f = rays.get(month)?.f107;
    if (f === undefined || f === null) continue;
    const [y, m] = month.split('-').map(Number) as [number, number];
    const a = angle(Math.max(0, (Date.UTC(y, m - 1, 1) - first) / 864e5)), b = angle(Math.min(total, (Date.UTC(y, m, 1) - first) / 864e5));
    const len = Math.max(4, (f - 60) * 0.42);
    g.beginPath(); g.arc(cx, cy, 292 + len, a + 0.004, Math.max(a + 0.006, b - 0.004)); g.arc(cx, cy, 292, Math.max(a + 0.006, b - 0.004), a + 0.004, true); g.closePath();
    g.fillStyle = warmth(f); g.globalAlpha = 0.9; g.fill(); g.globalAlpha = 1;
  }
  g.lineWidth = 1; g.strokeStyle = 'rgb(236 229 216 / .16)';
  for (const km of [200, 400]) if (km < top) { g.beginPath(); g.arc(cx, cy, at(km), 0, Math.PI * 2); g.stroke(); }
  // the Earth: a dark ball with a lit edge of air
  const air = g.createRadialGradient(cx, cy, earth - 10, cx, cy, earth + 26);
  air.addColorStop(0, 'rgb(90 150 255 / .75)'); air.addColorStop(0.35, 'rgb(70 130 255 / .34)'); air.addColorStop(1, 'rgb(60 120 255 / 0)');
  g.fillStyle = air; g.beginPath(); g.arc(cx, cy, earth + 26, 0, Math.PI * 2); g.fill();
  const ball = g.createRadialGradient(cx - 40, cy - 46, 10, cx, cy, earth);
  ball.addColorStop(0, '#24456f'); ball.addColorStop(0.6, '#10243f'); ball.addColorStop(1, '#081222');
  g.fillStyle = ball; g.beginPath(); g.arc(cx, cy, earth, 0, Math.PI * 2); g.fill();
  // the height of every day
  const path = new Path2D();
  days.forEach((d, i) => { const a = angle(i), k = at(d.altitudeKm); path[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * k, cy + Math.sin(a) * k); });
  if (fell) path.lineTo(cx + Math.cos(angle(total)) * earth, cy + Math.sin(angle(total)) * earth);
  g.lineJoin = 'round';
  g.save(); g.shadowColor = C.brass; g.shadowBlur = 22; g.lineWidth = 4.5; g.strokeStyle = C.bone; g.stroke(path); g.restore();
  // storms, on the day they struck
  days.forEach((d, i) => { if ((d.stormKp ?? 0) < 7) return; const a = angle(i), k = at(d.altitudeKm); g.beginPath(); g.arc(cx + Math.cos(a) * k, cy + Math.sin(a) * k, 5 + (d.stormKp! - 7) * 2.5, 0, Math.PI * 2); g.fillStyle = C.sol; g.fill(); g.lineWidth = 2; g.strokeStyle = C.deep; g.stroke(); });
  const dot = (i: number, color: string, s: number): void => { const a = angle(i), k = i === total && fell ? earth : at(days[i]!.altitudeKm); g.save(); g.shadowColor = color; g.shadowBlur = 26; g.fillStyle = color; g.beginPath(); g.arc(cx + Math.cos(a) * k, cy + Math.sin(a) * k, s, 0, Math.PI * 2); g.fill(); g.restore(); };
  dot(0, C.bone, 7);
  dot(total, fell ? C.amber : C.lapis, 10);

  // ---- the words ----
  let y = 1026;
  say(t(`mission.${p.design.scenarioId}.title`), start, y, `800 74px ${display}`, C.bone, 'start', CARD.w - 2 * M);
  y += 62;
  const met = r.score.requirements.filter((q) => q.met).length;
  say(`${t('box.days', { n: num(total) })}${fell ? '' : ` ${t('box.still')}`}`, start, y, `600 44px ${ui}`, met === r.score.requirements.length ? C.brass : C.bone);
  y += 58;
  const stars = r.operations?.totals;
  const facts = [
    [t('card.launched'), tx.date(days[0]!.date)],
    [t(fell ? 'card.fell' : 'card.seen'), tx.date(last.date)],
    [t('card.goals'), t('card.of', { n: num(met), max: num(r.score.requirements.length) })],
    ...(stars ? [[t('card.photos'), t('box.stars', { n: num(stars.stars), max: num(stars.maxStars) })]] : []),
  ] as [string, string][];
  const wide = (CARD.w - 2 * M) / facts.length;
  facts.forEach(([k, v], i) => {
    const x = rtl ? start - i * wide : start + i * wide;
    say(k, x, y, `400 21px ${ui}`, C.soft, 'start', wide - 14);
    say(v, x, y + 32, `600 25px ${ui}`, C.bone, 'start', wide - 14);
  });
  y += 82;
  g.fillStyle = 'rgb(230 198 140 / .35)'; g.fillRect(M, y - 14, CARD.w - 2 * M, 1);
  say(t('card.key'), start, y + 20, `400 20px ${ui}`, C.soft, 'start', CARD.w - 2 * M);
  say(t('card.game'), start, y + 48, `400 20px ${ui}`, C.faint, 'start', CARD.w - 2 * M);
  return c;
}
