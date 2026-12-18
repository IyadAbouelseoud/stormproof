// Dev/test-only test hooks for the spike (A11): rendered only when DEBUG_3D is true, which Vite
// resolves at build time, so none of this reaches the production bundle.
import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { Box3, Vector3 } from 'three';
import { SELECTABLE_NODES, isMesh, isStandard, type NodeId } from './SatelliteModel';

export interface SpikeProbe {
  /** Canvas-relative CSS px of a node's bounding-box centre (null if not loaded). */
  project: (id: NodeId) => { x: number; y: number } | null;
  /** Nodes whose meshes currently carry the selection highlight. */
  highlighted: () => NodeId[];
  frames: () => number;
  /** Visible meshes in the scene graph. */
  meshes: () => number;
}

declare global {
  interface Window {
    __spProbe?: SpikeProbe;
  }
}

export function DebugProbe({ highlightHex }: { highlightHex: number }): null {
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    window.__spProbe = {
      project: (id) => {
        const node = scene.getObjectByName(id);
        if (!node) return null;
        const c = new Box3().setFromObject(node).getCenter(new Vector3()).project(camera);
        return { x: ((c.x + 1) / 2) * size.width, y: ((1 - c.y) / 2) * size.height };
      },
      highlighted: () =>
        SELECTABLE_NODES.filter((id) => {
          let lit = false;
          const node = scene.getObjectByName(id);
          // the node's own mesh(es): the node itself, or its primitive children, not a nested part
          node?.traverse((o) => {
            if (!isMesh(o)) return;
            const own = o === node || (o.parent === node && !(SELECTABLE_NODES as readonly string[]).includes(o.name));
            if (!own) return;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            if (mats.some((m) => isStandard(m) && m.emissive.getHex() === highlightHex)) lit = true;
          });
          return lit;
        }),
      frames: () => gl.info.render.frame,
      meshes: () => {
        let n = 0;
        scene.traverseVisible((o) => {
          if (isMesh(o)) n += 1;
        });
        return n;
      },
    };
    return () => {
      delete window.__spProbe;
    };
  }, [scene, camera, size, gl, highlightHex]);
  return null;
}
