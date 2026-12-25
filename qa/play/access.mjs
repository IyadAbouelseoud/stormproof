// Accessibility problems of each scene: axe, contrast against the real pixels, target sizes, the way Tab goes, clipped words.
//   sh qa/play/turn.sh gpu timeout 100 node qa/play/access.mjs only=title,briefing [lang=ar] [size=390x844] [mission=angola] [more=crew=1] [click=start-clock,wait:4000,key:Escape] [skip=axe,tab] [shot=name]
// `click` runs before the checks: a test id, wait:<ms>, key:<name> or focus (prints what has the focus).
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(new URL('../../web/package.json', import.meta.url));
const { chromium } = req('@playwright/test'); const { AxeBuilder } = req('@axe-core/playwright');
const o = { port: '3032', only: 'title,briefing,hangar,planning,launch,orbit,debrief,archive', lang: 'en', size: '1440x900', mission: 'angola', more: '', click: '', skip: '', wait: '3500', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const [width, height] = o.size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const ctx = await b.newContext({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600 });
const eye = await ctx.newPage();
const focus = (p) => p.evaluate(() => { const e = document.activeElement; return `${e?.tagName}.${e?.dataset?.testid ?? ''} "${(e?.getAttribute('aria-label') ?? e?.textContent ?? '').trim().slice(0, 50)}"`; });
/** Every line of text on screen: where, colour with all opacities, size as drawn. */
const texts = () => { const out = []; const w = document.createTreeWalker(document.querySelector('.sp-game'), NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const e = n.parentElement; if (!n.data.trim() || e.closest('.sp-hidden,[disabled]') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const r = document.createRange(); r.selectNodeContents(n); const q = [...r.getClientRects()].filter((x) => x.width > 3 && x.height > 3); if (!q.length) continue;
    const c = getComputedStyle(e); let a = 1; for (let x = e; x; x = x.parentElement) a *= Number(getComputedStyle(x).opacity);
    const paper = e.closest('.sp-paper'); const k = paper ? (paper.getBoundingClientRect().width / paper.offsetWidth) * 2 : 1; const px = parseFloat(c.fontSize) * k;
    const x = q[0].left + q[0].width / 2, y = q[0].top + q[0].height / 2; const top = document.elementFromPoint(x, y);
    let scroller = false; for (let s = e; s; s = s.parentElement) if (/auto|scroll/.test(getComputedStyle(s).overflowY) && s.scrollHeight > s.clientHeight + 2) scroller = true;
    let cut = ''; for (let s = e; s && !s.matches('.sp-game'); s = s.parentElement) { const g = getComputedStyle(s); if (/hidden|clip/.test(g.overflowX) && s.scrollWidth > s.clientWidth + 2 && s.clientWidth > 2) cut = 'cut'; }
    out.push({ t: n.data.trim().slice(0, 46), cls: `${e.tagName.toLowerCase()}.${(e.className?.baseVal ?? e.className ?? '').split(' ')[0]} in .${(e.parentElement?.className?.baseVal ?? e.parentElement?.className ?? '').split(' ')[0]}`, c: c.color, a, px, bold: Number(c.fontWeight) >= 700, q: q.map((z) => [z.left, z.top, z.width, z.height]), scroller, cut, off: q.some((z) => z.left < -2 || z.right > innerWidth + 2 || z.bottom > innerHeight + 2 || z.top < -2), under: top && !e.contains(top) && !top.contains(e) && !top.matches('.sp-paper__hit') && !top.closest('.sp-paper') ? `${top.tagName}.${top.className?.baseVal ?? top.className}` : '' }); }
  return out; };
/** In a page of its own: contrast of each colour against the pixels of its rectangles. */
const measure = async ({ png, list }) => { const i = new Image(); i.src = `data:image/png;base64,${png}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; const lum = (r, gg, bb) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(bb);
  return list.map((x) => { const m = x.c.match(/[\d.]+/g).map(Number); const a = (m[3] ?? 1) * x.a; const all = [];
    for (const [l, t, w, h] of x.q) { const L = Math.max(0, Math.floor(l)), T = Math.max(0, Math.floor(t)), W = Math.min(i.width - L, Math.ceil(w)), H = Math.min(i.height - T, Math.ceil(h)); if (W < 1 || H < 1) continue; const d = g.getImageData(L, T, W, H).data;
      for (let k = 0; k < d.length; k += 4 * Math.max(1, Math.floor(d.length / 8000))) { const f = lum(m[0] * a + d[k] * (1 - a), m[1] * a + d[k + 1] * (1 - a), m[2] * a + d[k + 2] * (1 - a)), z = lum(d[k], d[k + 1], d[k + 2]); all.push((Math.max(f, z) + 0.05) / (Math.min(f, z) + 0.05)); } }
    all.sort((p, q) => p - q); return { low: all[Math.floor(all.length * 0.1)] ?? 99, mid: all[Math.floor(all.length / 2)] ?? 99 }; }); };
for (const scene of o.only.split(',')) {
  const p = await ctx.newPage(); const say = (k, x) => console.log(`  [${k}] ${x}`);
  console.log(`== ${scene} ${o.lang} ${o.size} ${o.more} ${o.click}`);
  try {
    await p.goto(`http://localhost:${o.port}/#scene=${scene}&mission=${o.mission}&quality=low&lang=${o.lang}${o.more ? `&${o.more}` : ''}`);
    await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 40000 }); await p.waitForTimeout(Number(o.wait));
    for (const c of o.click.split(',').filter(Boolean)) { if (c.startsWith('wait:')) await p.waitForTimeout(Number(c.slice(5))); else if (c.startsWith('key:')) await p.keyboard.press(c.slice(4)); else if (c === 'focus') say('focus', await focus(p)); else if (c.startsWith('eval:')) say('eval', JSON.stringify(await p.evaluate(c.slice(5)))); else await p.locator(`[data-testid="${c}"]`).first().click({ timeout: 8000 }); await p.waitForTimeout(250); }
    say('page', await p.evaluate(() => `${document.documentElement.lang} ${document.documentElement.dir} "${document.title}" motion=${document.documentElement.dataset.motion} canvas=${document.querySelector('canvas')?.getAttribute('aria-label')}/${document.querySelector('canvas')?.getAttribute('role')} scrollX=${document.documentElement.scrollWidth}`));
    if (!o.skip.includes('axe')) { const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).disableRules(['color-contrast']).analyze(); for (const v of r.violations) for (const n of v.nodes.slice(0, 4)) say('axe', `${v.id}: ${n.target.join(' ')} | ${n.html.slice(0, 160)}`); }
    // Words out of sight, then the pixels that lie behind them (their own shadow stays).
    const list = await p.evaluate(texts); const s = await p.addStyleTag({ content: '.sp-game *:not(svg):not(svg *) { -webkit-text-fill-color: transparent !important; } ' });
    const png = (await p.screenshot({ scale: 'css' })).toString('base64'); await s.evaluate((e) => e.remove());
    if (o.shot) { mkdirSync('qa/play/shots/access', { recursive: true }); await p.screenshot({ path: `qa/play/shots/access/${o.shot}-${scene}.jpg`, type: 'jpeg', quality: 80 }); }
    const got = await eye.evaluate(measure, { png, list }); const seen = new Set();
    list.map((x, i) => ({ ...x, ...got[i] })).sort((x, y) => x.low - y.low).forEach((x) => { const need = x.px >= 24 || (x.px >= 18.66 && x.bold) ? 3 : 4.5; if (x.low >= need || seen.has(x.cls)) return; seen.add(x.cls); say('contrast', `${x.low.toFixed(2)} (middle ${x.mid.toFixed(2)}, needs ${need}) ${x.px.toFixed(1)}px ${x.cls} "${x.t}"${x.scroller ? ' (in a scroller)' : ''}${x.under ? ` covered by ${x.under}` : ''}`); });
    list.filter((x) => (x.off || x.cut) && !x.scroller).slice(0, 8).forEach((x) => say('clipped', `${x.cut || 'off screen'} ${x.cls} "${x.t}" ${x.q[0].map(Math.round)}`)); list.filter((x) => x.under && x.under !== 'CANVAS.' && !x.scroller).slice(0, 6).forEach((x) => say('covered', `${x.cls} "${x.t}" by ${x.under}`));
    const pp = list.filter((x) => x.cls.includes('sp-paper') || x.cls.includes('sp-mission')).slice(0, 4).map((x) => `${x.px.toFixed(1)}px "${x.t.slice(0, 18)}"`); if (pp.length) say('paper size', pp.join(' | ')); say('smallest', [...list].sort((x, y) => x.px - y.px).slice(0, 3).map((x) => `${x.px.toFixed(1)} "${x.t.slice(0, 20)}"`).join(' | '));
    for (const x of await p.evaluate(() => { const out = []; for (const e of document.querySelectorAll('.sp-game :is(button,a[href],input,summary,[role=tab])')) { if (!e.checkVisibility({ visibilityProperty: true }) || e.disabled) continue; const r = (e.matches('label input') ? e.closest('label') : e).getBoundingClientRect(); if (r.width >= 24 && r.height >= 24) continue; const x = r.left + r.width / 2, y = r.top + r.height / 2; const hit = (a, c) => { const q = document.elementFromPoint(x + a, y + c); return q && (q === e || e.contains(q) || e.closest('label')?.contains(q)); }; out.push(`${Math.round(r.width)}x${Math.round(r.height)} ${e.className} "${(e.getAttribute('aria-label') ?? e.textContent).slice(0, 40)}" reach24=${[[0, -11.5], [0, 11.5], [-11.5, 0], [11.5, 0]].every(([a, c]) => hit(a, c))}`); } return out; })) say('small', x);
    if (!o.skip.includes('tab')) { const rows = []; const rings = [];
      for (let n = 0; n < 45; n++) { await p.keyboard.press('Tab'); const x = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return { id: 'BODY' }; const f = e.closest('.sp-seg__key,.sp-switch') ?? e; const r = f.getBoundingClientRect(), g = getComputedStyle(f); const at = [[0.5, 0.5], [0.1, 0.2], [0.9, 0.2], [0.1, 0.8], [0.9, 0.8]].map(([a, c]) => document.elementFromPoint(r.left + r.width * a, r.top + r.height * c)); const mine = at.filter((q) => q && (f.contains(q) || q.contains(f))).length;
          window.__n ??= new Map(); if (!window.__n.has(e)) window.__n.set(e, window.__n.size); return { id: window.__n.get(e), name: (e.getAttribute('aria-label') ?? (e.labels?.[0]?.textContent || e.textContent) ?? '').trim().slice(0, 34), tag: `${e.tagName.toLowerCase()}.${e.dataset.testid ?? e.className.split?.(' ')[0] ?? ''}`, mine, off: r.right < 1 || r.bottom < 1 || r.left > innerWidth - 1 || r.top > innerHeight - 1, ring: g.outlineStyle !== 'none' && parseFloat(g.outlineWidth) > 0, oc: g.outlineColor, r: [r.left, r.top, r.width, r.height], by: mine < 3 ? at.map((q) => q && `${q.tagName}.${q.className?.baseVal ?? q.className}`.slice(0, 40))[0] : '', off_: parseFloat(g.outlineOffset) }; });
        if (rows.some((y) => y.id === x.id && x.id !== 'BODY')) break; rows.push(x); if (x.id === 'BODY') { if (rows.filter((y) => y.id === 'BODY').length > 1) break; continue; } if (!x.ring) say('focus', `no ring: ${x.tag} "${x.name}"`); if (x.off || x.mine < 3) say('focus', `${x.off ? 'off screen' : `hidden ${5 - x.mine}/5 by ${x.by}`}: ${x.tag} "${x.name}"`); if (x.ring && x.off_ >= 0) { const [l, t, w, h] = x.r; rings.push({ c: x.oc, a: 1, q: [[l - 8, t - 8, w + 16, 3], [l - 8, t + h + 5, w + 16, 3]], tag: `${x.tag} "${x.name}"` }); } }
      say('order', rows.map((x) => x.name ?? x.id).join(' > '));
      const rr = await eye.evaluate(measure, { png, list: rings }); rr.forEach((x, i) => { if (x.mid < 3) say('ring', `${x.low.toFixed(2)} (middle ${x.mid.toFixed(2)}) ${rings[i].tag}`); }); }
  } catch (e) { say('failed', String(e.message).slice(0, 300)); }
  await p.close();
}
await b.close();
