// A few words in a hand, drawn as pen strokes: joined small letters, each a run of points the pen passes through.
// Letters stand on y = 0, are 10 high and lean to the right. Latin only; other words stay in the page's own type.
import React, { useMemo } from 'react';

type P = readonly [number, number];
/** Width, the pen's way (without the way in from the last letter), and strokes made after the word is written. */
const PEN: Record<string, { w: number; go: P[]; after?: P[] }> = {
  a: { w: 10.5, go: [[7, 9], [4, 9.6], [1.4, 5], [2.8, 0.4], [6, 3], [8, 9.4], [7.7, 3], [8.8, 0.3], [10.5, 2]] },
  c: { w: 8, go: [[6.4, 8.2], [4.4, 9.8], [1.7, 6], [2.2, 1.6], [4.6, 0.2], [8, 2.2]] },
  d: { w: 10.5, go: [[7, 9], [4, 9.6], [1.4, 5], [2.8, 0.4], [6, 3], [8.6, 19.5], [7.9, 9], [7.7, 3], [8.8, 0.3], [10.5, 2]] },
  e: { w: 7.6, go: [[4.6, 4.6], [6, 7.8], [4.2, 9.8], [1.8, 6.6], [2, 2], [4.2, 0.2], [7.6, 2.2]] },
  f: { w: 8, go: [[4.4, 12], [6.4, 18], [4.8, 20], [3.4, 15], [3.2, 0], [3, -7], [4.6, -7.4], [5, -1], [8, 2.2]] },
  g: { w: 10.5, go: [[7, 9], [4, 9.6], [1.4, 5], [2.8, 0.6], [6, 3], [8, 9.4], [7.5, 0], [6, -7.4], [3, -7.4], [4.6, -2.6], [10.5, 2]] },
  h: { w: 10, go: [[4.6, 14], [4.8, 19.4], [2.9, 17], [2.3, 0.3], [3.2, 6.4], [5.8, 9.6], [7.3, 7.4], [7.1, 2.6], [8.2, 0.3], [10, 2]] },
  i: { w: 5.8, go: [[2.8, 9.4], [2.5, 3], [3.6, 0.3], [5.8, 2]], after: [[3.5, 14], [3.9, 14.5]] },
  l: { w: 6, go: [[4.4, 13], [4.8, 19.4], [2.9, 17], [2.5, 3.6], [3.7, 0.3], [6, 2]] },
  n: { w: 10, go: [[2.4, 9.4], [2.2, 0.4], [3.2, 6.4], [5.8, 9.6], [7.3, 7.4], [7.1, 2.6], [8.2, 0.3], [10, 2]] },
  o: { w: 8.6, go: [[5, 9.6], [1.6, 6.4], [2.4, 1], [5.2, 0.4], [7, 4.6], [5.6, 9.2], [6.4, 7.6], [8.6, 8]] },
  r: { w: 7.8, go: [[2.6, 9.2], [3.4, 10.8], [4.6, 8.8], [6.4, 8.8], [5.8, 3], [6.4, 0.4], [7.8, 2]] },
  s: { w: 7.4, go: [[4, 10.4], [4.4, 7.6], [5.8, 3], [4, 0.2], [1.8, 1.4], [4, 0.6], [7.4, 2]] },
  t: { w: 6.6, go: [[3.8, 16], [3.2, 4], [4.2, 0.3], [6.6, 2]], after: [[0.6, 10.8], [3.6, 11.4], [7.2, 11.2]] },
  y: { w: 10, go: [[2.4, 9.4], [2.4, 3.4], [4.6, 0.6], [6.8, 3.6], [8.2, 9.4], [7.4, 0], [5.8, -7.4], [3, -7.2], [4.8, -2.6], [10, 2]] },
};
const LEAN = 0.24;
const SPACE = 7;
/** A smooth line through the points (Catmull-Rom as Bezier curves). */
function line(p: P[]): string {
  const f = (x: number): string => x.toFixed(2);
  const q = p.map(([x, y]): P => [x + y * LEAN, -y]);
  let d = `M${f(q[0]![0])} ${f(q[0]![1])}`;
  for (let i = 0; i < q.length - 1; i++) {
    const [a, b, c, e] = [q[i - 1] ?? q[i]!, q[i]!, q[i + 1]!, q[i + 2] ?? q[i + 1]!];
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return d;
}
function write(text: string): { d: string; w: number; h: number } | null {
  const rows: string[] = [];
  for (const word of text.split(' ')) { const last = rows.at(-1); if (last && last.length + word.length < (text.length > 16 ? 7 : 10)) rows[rows.length - 1] = `${last} ${word}`; else rows.push(word); }
  let d = '';
  let wide = 0;
  let k = 0;
  // No hand makes the same letter twice: each point is moved a little, always in the same way for the same word.
  const off = (): number => (Math.sin(++k * 12.9898) * 43758.5453 % 1) * 0.35;
  for (const [r, row] of rows.entries()) {
    const y0 = -r * 25;
    let x = r * 3;
    for (const word of row.split(' ')) {
      const way: P[] = [[x - 0.6, y0 + 1.6]];
      const after: P[][] = [];
      for (const ch of word) {
        const g = PEN[ch];
        if (!g) return null;
        const put = ([a, b]: P): P => [x + a + off(), y0 + b + off()];
        way.push(...g.go.map(put));
        if (g.after) after.push(g.after.map(put));
        x += g.w;
      }
      d += line(way) + after.map(line).join('');
      x += SPACE;
    }
    wide = Math.max(wide, x - SPACE);
  }
  return { d, w: wide + 8, h: 32 + (rows.length - 1) * 25 };
}
export function Hand({ text }: { text: string }): React.JSX.Element {
  const ink = useMemo(() => write(text), [text]);
  if (!ink) return <em>{text}</em>;
  const px = 0.92;
  return <em data-ink><svg role="img" aria-label={text} viewBox={`-3 -22 ${ink.w} ${ink.h}`} width={ink.w * px} height={ink.h * px}><path d={ink.d} /></svg></em>;
}
