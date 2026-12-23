// Briefing: the board on the hall's west wall. Two missions and the challenges, pinned as cards; the one
// picked comes forward into the light. Then the job in one breath, and "accept".
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import type { Group } from 'three';
import { RoomLamp } from '../../core/RoomLamps';
import { ALL_CHALLENGES, JEDDAH_CHALLENGES, type Challenge } from '../../../challenges';
import { SCENARIO_IDS } from '../../../engineAdapter';
import { useMission } from '../../../store';
import { audio } from '../../audio';
import { camera, damp } from '../../core/camera';
import { SITE, type SceneModule } from '../../core/contracts';
import { dressingOf, pictureFor } from '../../core/dressing';
import { acceptMission, challengeById, hasFlown, pickMission, promiseOf, useGame } from '../../core/mission';
import { useText } from '../../core/text';
import { Button, Dock, GoalList, HudLayer, Icon, Panel, WhoseCall } from '../../hud';
import { sharedMaterial } from '../../look';
import { usePicture } from '../../sky/textures';
import './briefing.css';

const missionOf = (c: Challenge): string => (JEDDAH_CHALLENGES.includes(c) ? 'jeddah-flood' : 'angola');

interface CardSpec { id: string; scenarioId: string; challenge: string | null; at: [number, number]; size: [number, number]; turn: number }
const CARDS: CardSpec[] = [
  { id: 'angola', scenarioId: 'angola', challenge: null, at: [-0.88, 0.02], size: [0.68, 0.92], turn: 0.018 },
  { id: 'jeddah-flood', scenarioId: 'jeddah-flood', challenge: null, at: [-0.1, -0.02], size: [0.68, 0.92], turn: -0.014 },
  ...ALL_CHALLENGES.map((c, i): CardSpec => ({ id: c.id, scenarioId: missionOf(c), challenge: c.id, at: [0.58 + (i % 2) * 0.46, 0.27 - Math.floor(i / 2) * 0.54], size: [0.38, 0.47], turn: [0.03, -0.02, -0.025, 0.015][i % 4]! })),
];

function Card({ c, on }: { c: CardSpec; on: boolean }): React.JSX.Element {
  const ref = useRef<Group>(null);
  const [near, setNear] = useState(false);
  const pic = usePicture(pictureFor(c.scenarioId, dressingOf(c.scenarioId).eventDate ?? '2019-08-15')?.src);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = Math.min(dt, 0.1);
    g.position.z = damp(g.position.z, on ? 0.1 : near ? 0.035 : 0.012, 7, k);
    g.rotation.z = damp(g.rotation.z, on ? 0 : c.turn, 7, k);
  });
  const [w, h] = c.size;
  const pick = (e: ThreeEvent<MouseEvent>): void => { e.stopPropagation(); audio.play('ui.page'); pickMission(c.scenarioId, c.challenge); };
  return (
    <group
      ref={ref} position={[c.at[0], c.at[1], 0.012]} rotation-z={c.turn} onClick={pick}
      onPointerOver={(e) => { e.stopPropagation(); setNear(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { setNear(false); document.body.style.cursor = ''; }}
    >
      <mesh material={sharedMaterial('paper')} castShadow receiveShadow><boxGeometry args={[w, h, 0.004]} /></mesh>
      <mesh position={[0, h * 0.14, 0.003]}>
        <planeGeometry args={[w * 0.88, h * 0.6]} />
        {pic ? <meshStandardMaterial key="p" map={pic} roughness={0.55} /> : <meshStandardMaterial key="n" color={c.scenarioId === 'angola' ? '#6d5b41' : '#3e5a66'} roughness={0.7} />}
      </mesh>
      {[0, 1, 2].slice(0, c.challenge ? 2 : 3).map((i) => <mesh key={i} position={[-w * (0.03 + i * 0.05), -h * (0.27 + i * 0.07), 0.003]}><planeGeometry args={[w * (0.8 - i * 0.1), h * 0.018]} /><meshStandardMaterial color="#4b4740" roughness={0.9} /></mesh>)}
      <mesh position={[0, h * 0.47, 0.012]} material={sharedMaterial('brass')} castShadow><sphereGeometry args={[0.012, 16, 10]} /></mesh>
    </group>
  );
}
function World(): React.JSX.Element {
  const picked = useGame((s) => s.picked);
  const challengeId = useGame((s) => s.challengeId);
  const scenarioId = useMission((s) => s.design.scenarioId);
  const onId = picked ? challengeId ?? scenarioId : null;
  const on = CARDS.find((c) => c.id === onId);
  // Step up to the chosen card; step back when it is put down.
  useEffect(() => {
    const [bx, by] = SITE.board.center;
    const at = on?.at ?? [0, 0];
    void camera.to({ position: [bx + (on ? (on.challenge ? 1.35 : 1.75) : 2.75), by + at[1] * 0.8 + 0.04, -at[0]], target: [bx, by + at[1], -at[0]], fov: 38, keep: on ? 0.5 : 1.35, look: { yaw: 0.25, pitch: 0.12 } }, { seconds: 1.5 });
  }, [on]);
  return (
    <group position={[SITE.board.center[0] + 0.06, SITE.board.center[1], 0]} rotation-y={Math.PI / 2} name="briefing_board">
      <mesh material={sharedMaterial('cork')} receiveShadow><boxGeometry args={[2.7, 1.3, 0.02]} /></mesh>
      {([[0, 0.67, 2.8, 0.06], [0, -0.67, 2.8, 0.06], [1.37, 0, 0.06, 1.4], [-1.37, 0, 0.06, 1.4]] as const).map(([x, v, w, h]) => <mesh key={`${x},${v}`} position={[x, v, 0.01]} material={sharedMaterial('wood_dark')} castShadow receiveShadow><boxGeometry args={[w, h, 0.05]} /></mesh>)}
      {CARDS.map((c) => <Card key={c.id} c={c} on={c.id === onId} />)}
      {/* the picture lamp over the board */}
      <mesh position={[0, 0.86, 0.3]} material={sharedMaterial('brass')}><boxGeometry args={[1.5, 0.05, 0.09]} /></mesh>
      <mesh position={[0, 0.832, 0.3]} material={sharedMaterial('light_lamp')}><boxGeometry args={[1.42, 0.008, 0.05]} /></mesh>
      <RoomLamp position={[-0.6, 0.72, 0.5]} color="#FFD2A0" intensity={0.95} distance={4} />
      <RoomLamp position={[0.7, 0.72, 0.5]} color="#FFD2A0" intensity={0.95} distance={4} />
      <RoomLamp position={[on ? on.at[0] : 0, (on ? on.at[1] : 0) + 0.2, 0.75]} color="#FFE2BF" intensity={on ? 0.8 : 0} distance={1.6} />
    </group>
  );
}

function Hud(): React.JSX.Element {
  const tx = useText();
  const { t } = tx;
  const picked = useGame((s) => s.picked);
  const challengeId = useGame((s) => s.challengeId);
  const design = useMission((s) => s.design);
  const past = useGame((s) => s.past);
  const c = challengeById(challengeId);
  const goals = useMemo(() => promiseOf(design).requirements, [design]);
  const d = dressingOf(design.scenarioId);
  const key = `mission.${design.scenarioId}`;
  if (!picked) {
    return (
      <HudLayer>
        <Dock wide label={t('act.briefing')}>
          <Panel label={t('act.briefing')} title={t('mission.select_title')} testId="pick">
            <p>{t('mission.select_hint')}</p>
            <div className="sp-pick">
              {SCENARIO_IDS.map((id, i) => (
                <button key={id} type="button" className="sp-pick__big" data-autofocus={i === 0 || undefined} onClick={() => { audio.play('ui.page'); pickMission(id); }} data-testid={`pick-${id}`}>
                  <strong>{t(`mission.${id}.title`)}</strong><span>{t(`mission.${id}.card`)}</span>
                  {hasFlown(id, past) && <small><Icon name="ok" size={14} /> {t('mission.flown')}</small>}
                </button>
              ))}
            </div>
            <h3 className="sp-engraved">{t('mission.challenges')}</h3>
            <div className="sp-pick">
              {ALL_CHALLENGES.map((x) => (
                <button key={x.id} type="button" className="sp-pick__row" onClick={() => { audio.play('ui.page'); pickMission(missionOf(x), x.id); }} data-testid={`pick-${x.id}`}>
                  <span>{x.title[tx.lang]}</span><small>{t(`mission.${missionOf(x)}.place`)}</small>
                </button>
              ))}
            </div>
          </Panel>
        </Dock>
      </HudLayer>
    );
  }
  return (
    <HudLayer>
      <Dock wide label={t('act.briefing')}>
        <Panel label={t(c ? 'mission.challenge' : 'act.briefing')} title={c ? c.title[tx.lang] : t(`${key}.title`)} testId="brief">
          <WhoseCall control="mission.accept" />
          <p>{c ? c.text[tx.lang] : t(`${key}.brief`)}</p>
          <h3 className="sp-engraved">{t('brief.objectives')}</h3>
          <GoalList goals={goals} />
          {d.eventDate && <p className="sp-small">{t('brief.event', { date: tx.date(d.eventDate) })}</p>}
          <details className="sp-more"><summary>{t('brief.limits')}</summary>
            <ul>{Array.from({ length: d.limits }, (_, i) => <li key={i}>{t(`${key}.limit${i + 1}`)}</li>)}</ul>
          </details>
        </Panel>
        <div className="sp-actions sp-actions--dock">
          <Button look="primary" icon="arrow" data-autofocus control="mission.accept" onClick={() => void acceptMission()} testId="accept">{t('brief.accept')}</Button>
          <Button onClick={() => useGame.setState({ picked: false })} testId="change-mission">{t('brief.change_mission')}</Button>
        </div>
      </Dock>
    </HudLayer>
  );
}

const scene: SceneModule = {
  id: 'briefing', space: 'site', mood: 'lamp', places: ['hall'], music: 'hall', next: ['hangar'],
  World, Hud, preload: () => Promise.resolve(),
  arrival: { position: [-9.15, 1.95, 0.05], target: [-11.8, 2, 0], fov: 40, keep: 1.0, look: { yaw: 0.18, pitch: 0.1 } },
};
export default scene;
