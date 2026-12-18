// WebGL2 feature detection (rebuild Phase 1). Lives in the main chunk: it must not import three.

type CanvasLike = { getContext: (id: string, opts?: unknown) => unknown };

/**
 * True when the browser can create a WebGL2 context. The probe context is released straight
 * away (WEBGL_lose_context) so it does not count against the browser's live-context limit.
 */
export function detectWebGL2(makeCanvas: () => CanvasLike = () => document.createElement('canvas')): boolean {
  try {
    const gl = makeCanvas().getContext('webgl2') as
      | { getExtension?: (n: string) => { loseContext?: () => void } | null }
      | null
      | undefined;
    if (!gl) return false;
    gl.getExtension?.('WEBGL_lose_context')?.loseContext?.();
    return true;
  } catch {
    return false;
  }
}
