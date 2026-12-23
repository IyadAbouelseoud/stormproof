// The dev server on port 3000 without live reload, so edits elsewhere never reload the page in the middle of a
// capture. node qa/play/corner-serve.mjs
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const web = new URL('../../web/', import.meta.url);
const vite = join(dirname(createRequire(new URL('package.json', web)).resolve('vite/package.json')), 'dist/node/index.js');
const { createServer } = await import(pathToFileURL(vite).href);
const s = await createServer({ root: fileURLToPath(web), configFile: fileURLToPath(new URL('vite.config.ts', web)), server: { port: 3000, strictPort: true, hmr: false } });
await s.listen();
s.printUrls();
