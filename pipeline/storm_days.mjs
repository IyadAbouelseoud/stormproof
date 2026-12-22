// Writes pipeline/storm_days.json: the dates of the storm alerts (Kp at or above the engine's own
// threshold), read through the engine's test loader so the rule for "alert" has one home.
//   node pipeline/storm_days.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { realpathSync } from 'node:fs';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const vitest = realpathSync(at('../engine/node_modules/vitest/package.json'));
const vite = await import(pathToFileURL(createRequire(vitest).resolve('vite')).href);
const server = await vite.createServer({
  root: at('../engine'), configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom',
});
try {
  const { testEngineData } = await server.ssrLoadModule('/test/helpers/engine.ts');
  const { STORM_ALERT_KP } = await server.ssrLoadModule('/src/constants.ts');
  const days = [...new Set(testEngineData().storms.filter((s) => s.kpMax >= STORM_ALERT_KP).map((s) => s.date))].sort();
  writeFileSync(at('storm_days.json'), JSON.stringify({ kpAtLeast: STORM_ALERT_KP, days }) + '\n');
  console.log(days.length, 'storm-alert days,', days[0], 'to', days.at(-1));
} finally {
  await server.close();
}
