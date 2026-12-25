// The canvas for the whole session: look, site, the current scene's 3D and, while travelling, the one we are leaving.
import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { LookRig, MOODS, look } from '../look';
import { orbitView } from '../sky/orbitView';
import { audio } from '../audio';
import { CameraRig, camera as rig } from './camera';
import { tickClock } from './clock';
import { Contained } from './Contained';
import { useDirector } from './director';
import { drawn } from './drawn';
import { GameCanvas } from './GameCanvas';
import { RoomLamps } from './RoomLamps';
import { SiteStage } from './SiteStage';
import { useText } from './text';

function Heartbeat(): null {
  const forward = useMemo(() => new Vector3(), []);
  const camera = useThree((s) => s.camera);
  const get = useThree((s) => s.get);
  // For looking and measuring in development, never in the shipped game.
  if (import.meta.env.DEV || import.meta.env.VITE_QA) Object.assign(window, { __stage: { get, camera: rig, look, orbitView, moods: MOODS } });
  const last = useRef(0);
  useEffect(() => { drawn.live = true; return () => { drawn.live = false; }; }, []);
  useFrame(({ gl }, dt) => {
    if (gl.info.render.frame !== last.current) { last.current = gl.info.render.frame; drawn.count++; }
    tickClock(dt);
    camera.getWorldDirection(forward);
    look.focus = rig.distance;
    audio.setListener(camera.position.toArray(), forward.toArray());
  });
  return null;
}

export function Stage({ onLeave }: { onLeave: () => void }): React.JSX.Element {
  const { t } = useText();
  const { scene, leaving, mods, mood } = useDirector();
  const ids = [...new Set([leaving, scene])].filter((x) => x !== null);
  return (
    <GameCanvas live label={t('stage.canvas')} className="sp-stage" role="group" onFallback={onLeave} lostText={{ body: t('error.lost'), restore: t('error.restore'), leave: t('error.classic') }}>
      <color attach="background" args={['#05070a']} />
      <Heartbeat />
      <RoomLamps />
      <LookRig mood={mood} />
      <SiteStage />
      {ids.map((id) => {
        const World = mods[id]?.World;
        return World ? <Contained key={id} name={id}><Suspense fallback={null}><World /></Suspense></Contained> : null;
      })}
      <CameraRig />
    </GameCanvas>
  );
}
