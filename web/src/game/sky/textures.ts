// NASA pictures as textures, loaded once and kept while in use. A missing one resolves to null: the caller
// shows its plain version instead of a hole.
import { useEffect, useState } from 'react';
import { ClampToEdgeWrapping, Data3DTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RedFormat, RGFormat, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader } from 'three';

const loader = new TextureLoader();
const cache = new Map<string, { tex: Promise<Texture | null>; users: number }>();
/** `grey`: one value to a dot instead of a colour, at a quarter of the memory; decoded away from the main thread. */
async function greyMap(src: string): Promise<Texture> {
  const r = await fetch(import.meta.env.BASE_URL + src);
  if (!r.ok) throw new Error(String(r.status));
  const image = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new Texture(image);
  t.format = RedFormat;
  t.colorSpace = NoColorSpace;
  t.flipY = false; // already turned
  t.minFilter = LinearMipmapLinearFilter;
  t.wrapS = RepeatWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  // The picture itself is not needed once the graphics chip has it.
  t.onUpdate = () => { image.close(); t.onUpdate = null; };
  return t;
}
export function loadPicture(src: string, wrap = false, grey = false): Promise<Texture | null> {
  let e = cache.get(src);
  if (!e) {
    e = {
      users: 0,
      tex: (grey ? greyMap(src) : loader.loadAsync(import.meta.env.BASE_URL + src)).then((t) => {
        if (grey) return t;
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
export function usePicture(src: string | null | undefined, wrap = false, grey = false): Texture | null {
  const [tex, setTex] = useState<Texture | null>(null);
  useEffect(() => {
    if (!src) { setTex(null); return undefined; }
    let on = true;
    const p = loadPicture(src, wrap, grey);
    const e = cache.get(src)!;
    e.users++;
    void p.then((t) => { if (on) setTex(t); });
    return () => {
      on = false;
      e.users--;
      // Sun pictures change through the flight: let old ones go, a little later in case it is shown again.
      setTimeout(() => { if (!e.users && cache.get(src) === e) { cache.delete(src); void p.then((t) => t?.dispose()); } }, 8000);
    };
  }, [src, wrap, grey]);
  return tex;
}

let noise: Data3DTexture | null = null;
/** The block of noise that sharpens the maps below the size of their dots (pipeline/cloud_noise.py). Kept for the session: 0.7 MB. */
export function noiseBlock(): Data3DTexture {
  if (noise) return noise;
  const n = 64;
  const t = new Data3DTexture(new Uint8Array(n * n * n * 2).fill(128), n, n, n);
  t.format = RGFormat;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  noise = t;
  void fetch(`${import.meta.env.BASE_URL}img/earth/detail/noise.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => {
    if (b?.byteLength === n * n * n * 2) { t.image.data = new Uint8Array(b); t.needsUpdate = true; }
  }).catch(() => undefined);
  return t;
}
