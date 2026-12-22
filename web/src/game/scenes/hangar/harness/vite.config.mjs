// The dev server without live reload: other lanes' edits must not reload the page in the middle of a capture.
import react from '@vitejs/plugin-react';
export default { plugins: [react()], base: './', root: new URL('../../../../..', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'), server: { port: 3000, strictPort: true, hmr: false } };
