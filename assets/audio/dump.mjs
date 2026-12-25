// The game's own sound tables as JSON, for assets/audio/measure.py: cues, the launch second by second, and the music's notes.
//   node assets/audio/dump.mjs > out.json
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const web = new URL('../../web/', import.meta.url);
const at = createRequire(new URL('package.json', web)).resolve('vite');
const vite = await import(pathToFileURL(at).href);
const { fileURLToPath } = await import('node:url');
const s = await vite.createServer({ root: fileURLToPath(web), logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
try {
  const load = (p) => s.ssrLoadModule(p);
  const { CUES } = await load('/src/game/audio/cues/index.ts');
  const launch = await load('/src/game/scenes/launch/sound.ts');
  const { BEATS } = await load('/src/game/scenes/launch/ascent.ts');
  const { DEFAULTS } = await load('/src/game/core/settings.ts');
  const out = { cues: CUES, launch: launch.score(280, false), beats: BEATS, volumes: DEFAULTS.volumes, speakLate: launch.lateBy(280) };
  const music = await load('/src/game/audio/score.ts').catch(() => null);
  if (music) out.music = music.forMeasuring();
  const mix = await load('/src/game/audio/mix.ts').catch(() => null);
  if (mix) out.mix = mix.MIX;
  process.stdout.write(JSON.stringify(out));
} finally { await s.close(); }
