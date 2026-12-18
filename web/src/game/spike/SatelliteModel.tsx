// The Phase 1 spike satellite: Blender-script GLB, click selection, deploy clip, full cleanup.
import React, { useEffect, useMemo, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import {
  AnimationClip,
  AnimationMixer,
  LoopOnce,
  Mesh,
  MeshStandardMaterial,
  type Material,
  type Object3D,
} from 'three';
import { disposeObject3D } from '../three/dispose';
import { useContinuousFrames } from '../three/GameCanvas';

/** Same-origin, relative to the page (works under the GitHub Pages subpath, base './'). */
export const SPIKE_MODEL_URL = `${import.meta.env.BASE_URL}models/spike/satellite-3u.glb`;

export const SELECTABLE_NODES = ['chassis', 'wing_left', 'wing_right', 'camera_body', 'camera_lens', 'antenna'] as const;
export type NodeId = (typeof SELECTABLE_NODES)[number];
const isNodeId = (n: string): n is NodeId => (SELECTABLE_NODES as readonly string[]).includes(n);

export type Pose = 'stowed' | 'deploying' | 'deployed' | 'stowing';
export interface DeployCommand {
  seq: number;
  to: 'deployed' | 'stowed';
  instant: boolean;
}

const pendingDisposal = new Map<Object3D, number>();
function scheduleDisposal(key: Object3D, run: () => void): void {
  cancelDisposal(key);
  pendingDisposal.set(
    key,
    window.setTimeout(() => {
      pendingDisposal.delete(key);
      run();
    }, 0),
  );
}
function cancelDisposal(key: Object3D): void {
  const id = pendingDisposal.get(key);
  if (id !== undefined) window.clearTimeout(id);
  pendingDisposal.delete(key);
}

export const HIGHLIGHT_HEX = 0x5f78ff; // lapis family: selection colour in the design system (sol is reserved for the Sun)
/** Pointer travel (px) above which a press is a camera drag, not a click. */
const CLICK_SLOP = 6;

export interface SatelliteModelProps {
  selected: NodeId | null;
  onSelect: (id: NodeId) => void;
  command: DeployCommand | null;
  onPose: (pose: Pose) => void;
  /** Node names actually present in the loaded GLB (the accessible mirror checks these, A11). */
  onNodes: (ids: NodeId[]) => void;
}

// three's own type flags: safer than instanceof if two copies of three ever end up in a bundle
export const isMesh = (o: Object3D): o is Mesh => (o as Mesh).isMesh === true;
export const isStandard = (m: Material): m is MeshStandardMaterial =>
  (m as MeshStandardMaterial).isMeshStandardMaterial === true;

/** Highlights one node subtree by swapping in emissive clones; returns an undo that disposes them. */
function highlight(root: Object3D, id: NodeId | null): () => void {
  if (!id) return () => undefined;
  const swapped: Array<[Mesh, Material | Material[]]> = [];
  root.getObjectByName(id)?.traverse((o) => {
    if (!isMesh(o)) return;
    const orig = o.material;
    const tint = (m: Material): Material => {
      const c = m.clone();
      if (isStandard(c)) {
        c.emissive.setHex(HIGHLIGHT_HEX);
        c.emissiveIntensity = 0.55;
      }
      return c;
    };
    o.material = Array.isArray(orig) ? orig.map(tint) : tint(orig);
    swapped.push([o, orig]);
  });
  return () => {
    for (const [mesh, orig] of swapped) {
      const clones = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      clones.forEach((m) => m.dispose());
      mesh.material = orig;
    }
  };
}

export function SatelliteModel({ selected, onSelect, command, onPose, onNodes }: SatelliteModelProps): React.JSX.Element {
  // useDraco=false: no Draco decoder (its default path is a CDN, A8). useMeshopt=false until a model is
  // actually meshopt-compressed (Phase 2A), so the unused wasm decoder is not shipped.
  const gltf = useGLTF(SPIKE_MODEL_URL, false, false);
  const scene = gltf.scene;
  const invalidate = useThree((s) => s.invalidate);
  const mixer = useMemo(() => new AnimationMixer(scene), [scene]);
  const clip = useMemo(() => AnimationClip.findByName(gltf.animations, 'deploy'), [gltf.animations]);
  const [playing, setPlaying] = useState(false);
  useContinuousFrames(playing);

  useFrame((_, dt) => {
    if (playing) mixer.update(Math.min(dt, 0.1));
  });

  // report the loaded node ids once
  useEffect(() => {
    onNodes(SELECTABLE_NODES.filter((n) => scene.getObjectByName(n)));
  }, [scene, onNodes]);

  // selection highlight
  useEffect(() => {
    const undo = highlight(scene, selected);
    invalidate();
    return () => {
      undo();
      invalidate();
    };
  }, [scene, selected, invalidate]);

  // deploy / stow
  useEffect(() => {
    if (!command || !clip) return undefined;
    const action = mixer.clipAction(clip);
    action.setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.reset();
    const end = command.to === 'deployed' ? clip.duration : 0;
    if (command.instant) {
      // reduced motion: jump straight to the final pose
      action.time = end;
      action.paused = true;
      action.play();
      mixer.update(0);
      setPlaying(false);
      onPose(command.to);
      invalidate();
      return undefined;
    }
    action.timeScale = command.to === 'deployed' ? 1 : -1;
    action.time = command.to === 'deployed' ? 0 : clip.duration;
    action.play();
    setPlaying(true);
    onPose(command.to === 'deployed' ? 'deploying' : 'stowing');
    const done = () => {
      setPlaying(false);
      onPose(command.to);
      invalidate();
    };
    mixer.addEventListener('finished', done);
    return () => mixer.removeEventListener('finished', done);
  }, [command, clip, mixer, onPose, invalidate]);

  // Unmount: stop the mixer, free every GPU resource, drop the loader cache entry. Deferred one
  // task and cancelled if the effect runs again: React StrictMode (dev) runs cleanup + setup on a
  // component that stays mounted, and clearing the cache then would re-suspend and hide the model.
  useEffect(() => {
    cancelDisposal(scene);
    return () =>
      scheduleDisposal(scene, () => {
        mixer.stopAllAction();
        mixer.uncacheRoot(scene);
        disposeObject3D(scene);
        useGLTF.clear(SPIKE_MODEL_URL);
        document.body.style.cursor = '';
      });
  }, [mixer, scene]);

  const pick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > CLICK_SLOP) return; // that was an orbit drag
    e.stopPropagation();
    let o: Object3D | null = e.object;
    while (o && !isNodeId(o.name)) o = o.parent;
    if (o && isNodeId(o.name)) onSelect(o.name);
  };

  return (
    <primitive
      object={scene}
      onClick={pick}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
      }}
    />
  );
}

/** Shown when the GLB cannot load (brief §12.10 error.model): a plain 3U box. */
export function FallbackSatellite(): React.JSX.Element {
  return (
    <mesh>
      <boxGeometry args={[0.1, 0.3405, 0.1]} />
      <meshStandardMaterial color="#8a8f98" metalness={0.3} roughness={0.6} />
    </mesh>
  );
}
