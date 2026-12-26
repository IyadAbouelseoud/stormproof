import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** The title's scripts are asked for by the page itself, all at once. Otherwise each is found only after the one before it
 *  has been read, one trip to the server after another. */
const early = (names: readonly string[]): Plugin => ({
  name: 'early-scripts',
  transformIndexHtml: {
    order: 'post',
    handler: (_, { bundle }) => {
      if (!bundle) return [];
      const want = new Set<string>();
      const add = (file: string): void => {
        const c = bundle[file];
        if (c?.type !== 'chunk' || want.has(file)) return;
        want.add(file);
        c.imports.forEach(add);
      };
      for (const c of Object.values(bundle)) if (c.type === 'chunk' && names.some((n) => c.facadeModuleId?.replaceAll('\\', '/').endsWith(n))) add(c.fileName);
      const entry = Object.values(bundle).find((c) => c.type === 'chunk' && c.isEntry);
      if (entry?.type === 'chunk') for (const f of [entry.fileName, ...entry.imports]) want.delete(f); // the page has these already
      return [...want].map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${f}` }, injectTo: 'head' as const }));
    },
  },
});

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), early(['game/core/Stage.tsx', 'game/scenes/title/index.tsx', 'game/places/Hall.tsx'])],
  base: './',
  server: {
    port: 3000,
  },
  build: {
    // Libraries change less often than the game: a returning player keeps them.
    rollupOptions: { output: { manualChunks: { three: ['three'], react: ['react', 'react-dom'] } } },
  },
});
