// Photo mode inside the canvas: the world's clock stands still, the camera is the player's, and a picture is taken
// larger than the screen where the machine can, after enough frames have been gathered to make it clean.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { look } from '../look';
import { useSettings } from '../state/settingsStore';
import { camera as rig } from './camera';
import { useDirector } from './director';
import { START, cancelPicture, freeze, handOver, lensOf, photoCamera, pictureWanted, real, usePhoto } from './photo';
import { reducedMotion } from './settings';

/** Frames gathered for one picture, and its size in millions of dots. */
const GATHER = { lite: 3, low: 3, medium: 30, high: 44, ultra: 64 } as const;
const SIZE = { lite: 1.6, low: 2.5, medium: 3.7, high: 8.3, ultra: 8.3 } as const;

export function PhotoRig(): null {
  const get = useThree((s) => s.get);
  const on = usePhoto((s) => s.on);
  const job = useRef<{ n: number; dpr: number } | null>(null);
  useEffect(() => {
    if (!on) return undefined;
    const s = get();
    const cam = s.camera as PerspectiveCamera;
    const thaw = freeze(s.clock);
    const keep = { open: look.open, focus: look.focus };
    photoCamera.start(cam, rig.distance, useDirector.getState().space === 'site');
    // Rooms are seen through an open lens already; outside everything is sharp until the player opens it.
    const { space, mood } = useDirector.getState();
    usePhoto.setState({ ...START, blur: space === 'site' && mood !== 'dawn' ? 1 : 0, lens: Math.round(lensOf(cam.fov)) });
    return () => {
      thaw();
      cancelPicture();
      Object.assign(look, keep);
      if (job.current) { get().setDpr(job.current.dpr); job.current = null; }
    };
  }, [on, get]);
  useFrame(({ camera, size }) => {
    if (!on) return;
    const cam = camera as PerspectiveCamera;
    const p = usePhoto.getState();
    photoCamera.step(real.dt, cam, p.lens, p.tilt, reducedMotion());
    look.focus = photoCamera.distance * p.focus;
    look.open = p.blur;
    cam.aspect = size.width / size.height;
    if (cam.view) cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  });
  // After the picture has been drawn, in the same turn: later the canvas is empty.
  useFrame(({ gl, size, viewport, setDpr }) => {
    if (!on || !pictureWanted()) return;
    const level = useSettings.getState().level;
    if (!job.current) {
      job.current = { n: 0, dpr: viewport.dpr };
      setDpr(Math.max(viewport.dpr, Math.sqrt((SIZE[level] * 1e6) / (size.width * size.height))));
      return;
    }
    if (++job.current.n < GATHER[level]) return;
    handOver(gl.domElement);
    setDpr(job.current.dpr);
    job.current = null;
  }, 2);
  return null;
}
