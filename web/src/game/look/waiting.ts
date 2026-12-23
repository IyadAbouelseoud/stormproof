// What stands on the black page until the first picture: how many files are in, then that the light is being set.
// Counts are real (three's loading manager); nothing is shown if the wait is short.
import { DefaultLoadingManager } from 'three';
import { text } from '../core/text';
import { look } from './state';

const STYLE = 'position:absolute;inset-inline:0;inset-block-end:12%;z-index:12;margin:0;text-align:center;font:500 15px/1.4 var(--text,system-ui,sans-serif);color:#C9CDD4;pointer-events:none';

export function waiting(canvas: HTMLCanvasElement): () => void {
  const host = canvas.closest<HTMLElement>('.sp-game');
  if (!host || look.captured > 0) return () => undefined;
  const p = document.createElement('p');
  p.setAttribute('role', 'status');
  p.dataset.testid = 'waiting';
  p.style.cssText = STYLE;
  let n = 0;
  let of = 0;
  const before = DefaultLoadingManager.onProgress;
  DefaultLoadingManager.onProgress = (url, done, total) => { n = done; of = total; before?.(url, done, total); };
  const t0 = performance.now();
  let said = '';
  const timer = setInterval(() => {
    const site = !['launch', 'orbit'].includes(host.dataset.scene ?? '');
    if (look.captured > 0 || !site) { stop(); return; }
    if (performance.now() - t0 < 700) return;
    const { t, num } = text();
    const say = n < of ? t('hangar.wait.files', { n: num(n), of: num(of) }) : t('hangar.wait.light');
    if (!p.isConnected) host.append(p);
    if (say !== said) { said = say; p.textContent = say; }
  }, 150);
  const stop = (): void => { clearInterval(timer); p.remove(); DefaultLoadingManager.onProgress = before; };
  return stop;
}
