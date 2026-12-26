// Serves a built site the way GitHub Pages does: gzip for text, nothing for pictures and models, ten minutes of cache.
//   node qa/play/pages.mjs <folder> <port>
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { createGzip } from 'node:zlib';
const root = resolve(process.argv[2]); const port = Number(process.argv[3]);
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };
createServer((q, s) => {
  let f = join(root, normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname))); if (f !== root && !f.startsWith(root + sep)) { s.writeHead(403).end(); return; }
  try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); statSync(f); } catch { s.writeHead(404).end(); return; }
  const zip = /\.(html|js|css|json|svg)$/.test(f); s.writeHead(200, { 'content-type': TYPE[extname(f)] ?? 'application/octet-stream', 'cache-control': 'max-age=600', ...(zip && { 'content-encoding': 'gzip' }) });
  const r = createReadStream(f); (zip ? r.pipe(createGzip()) : r).pipe(s);
}).listen(port, 'localhost', () => console.log(`serving ${root} on ${port}`));
