// NASA pictures as textures, loaded once and kept while in use. A missing one resolves to null: the caller
// shows its plain version instead of a hole.
import { useEffect, useState } from 'react';
import { ClampToEdgeWrapping, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three';

const loader = new TextureLoader();
const cache = new Map<string, { tex: Promise<Texture | null>; users: number }>();
export function loadPicture(src: string, wrap = false): Promise<Texture | null> {
  let e = cache.get(src);
  if (!e) {
    e = {
      users: 0,
      tex: loader.loadAsync(import.meta.env.BASE_URL + src).then((t) => {
        t.colorSpace = SRGBColorSpace;
        t.wrapS = wrap ? RepeatWrapping : ClampToEdgeWrapping;
        t.anisotropy = 8;
        return t;
      }).catch(() => { if (import.meta.env.DEV) console.warn(`[sky] picture missing: ${src}`); return null; }),
    };
    cache.set(src, e);
  }
  return e.tex;
}
/** The texture for a path; keeps showing the last one until the next is ready, so nothing pops. */
export function usePicture(src: string | null | undefined, wrap = false): Texture | null {
  const [tex, setTex] = useState<Texture | null>(null);
  useEffect(() => {
    if (!src) { setTex(null); return undefined; }
    let on = true;
    const p = loadPicture(src, wrap);
    const e = cache.get(src)!;
    e.users++;
    void p.then((t) => { if (on) setTex(t); });
    return () => {
      on = false;
      e.users--;
      // Sun pictures change through the flight: let old ones go, a little later in case it is shown again.
      setTimeout(() => { if (!e.users && cache.get(src) === e) { cache.delete(src); void p.then((t) => t?.dispose()); } }, 8000);
    };
  }, [src, wrap]);
  return tex;
}
