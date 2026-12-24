// The board on the hall's west wall. The board itself is the interface: each mission has its pictures, its things on the
// ledge and one sheet; the challenges are slips. A sheet taken up unfolds, and we lean in to read it.
import React, { useMemo } from 'react';
import { CapsuleGeometry, Matrix4, Euler, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useMission } from '../../../store';
import { RoomLamp } from '../../core/RoomLamps';
import { SITE } from '../../core/contracts';
import { dressingOf } from '../../core/dressing';
import { pickMission, useGame } from '../../core/mission';
import { useText } from '../../core/text';
import { Paper, PaperSync, poseOn, useBoardView, usePapers, useRoom } from '../../hud/paper';
import { sharedMaterial } from '../../look';
import { Solids, once } from '../../places/build';
import { ALL_CHALLENGES } from '../../../challenges';
import { BOARD, L, NOTES_TOP, TOP, W, hung, look, missionOf, useBoard, xOf } from './board';

/** The two pictures of each mission: the river without and with water, the city by its sea. */
export function printsOf(id: string): { key: string; src: string; date: string; credit: string }[] {
  const all = dressingOf(id).targetImages.filter((p) => p.kind === 'optical');
  const pick = id === 'angola'
    ? [all.find((p) => p.place === 'river' && p.date === '2017-10-07'), all.find((p) => p.place === 'river' && p.date === '2018-03-11')]
    : [all.find((p) => p.place === 'target')];
  return pick.flatMap((p, i) => (p ? [{ key: `${id}-print-${i}`, src: p.src, date: p.date, credit: p.credit }] : []));
}
export const PRINT = { angola: { w: 0.352, layout: 200 }, 'jeddah-flood': { w: 0.3, layout: 176 } } as const;
export const CALENDAR = { w: 0.372, layout: 220 };

// ---- things on the ledge --------------------------------------------------------------------------
const LEDGE = -0.643;
const angolaThings = once((b) => {
  // A jar of red soil: heaped a little, a cork in the neck.
  b.lathe('soil_red', [[0, 0.004], [0.03, 0.004], [0.031, 0.02], [0.031, 0.052], [0.024, 0.056], [0.012, 0.061], [0, 0.062]], [0, 0, 0], 40);
  b.lathe('glass_pane', [[0, 0], [0.033, 0], [0.034, 0.004], [0.034, 0.075], [0.03, 0.084], [0.023, 0.088], [0.023, 0.096], [0.025, 0.098]], [0, 0, 0], 48);
  b.lathe('cork', [[0, 0.112], [0.0225, 0.112], [0.0215, 0.09], [0, 0.09]], [0, 0, 0], 32);
  // A rain gauge that has not been read for a while: a graduated tube in a brass clip, dust in its bottom.
  b.lathe('glass_pane', [[0, 0.004], [0.011, 0.004], [0.0115, 0.13], [0.019, 0.142], [0.0195, 0.15]], [0.135, 0, 0.004], 32);
  b.lathe('soil_red', [[0, 0.005], [0.0102, 0.005], [0.0102, 0.012], [0, 0.0125]], [0.135, 0, 0.004], 24);
  b.lathe('brass', [[0.0125, 0.05], [0.0135, 0.05], [0.0135, 0.058], [0.0125, 0.058]], [0.135, 0, 0.004], 32);
  b.lathe('brass', [[0, 0], [0.018, 0], [0.018, 0.004], [0.0118, 0.0045], [0.0118, 0.012]], [0.135, 0, 0.004], 32);
  for (let i = 1; i < 9; i++) b.lathe('steel_dark', [[0.0117, 0.012 + i * 0.0125], [0.0119, 0.0124 + i * 0.0125]], [0.135, 0, 0.004], 16, -0.5, i % 2 ? 0.5 : 0.9);
});
const jeddahThings = once((b) => {
  b.box('wood_dark', [0.1, 0.008, 0.07], [0, 0.004, 0]);
});
function Pods(): React.JSX.Element {
  // Acacia pods: flat, curled, with a bulge at each seed.
  const g = useMemo(() => {
    const parts = [0, 1, 2].flatMap((k) => Array.from({ length: 9 }, (_, i) => {
      const a = -0.9 + i * 0.23;
      const r = 0.03 - k * 0.003;
      const c = new CapsuleGeometry(0.0042, 0.0038, 4, 10);
      const m = new Matrix4().compose(new Vector3(Math.sin(a) * r + k * 0.021 - 0.02, 0.003 + k * 0.0035, Math.cos(a) * r - 0.02 + k * 0.006), new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, -a - Math.PI / 2 + k * 0.4)), new Vector3(1.15, 1, 0.55));
      return c.applyMatrix4(m);
    }));
    return mergeGeometries(parts)!;
  }, []);
  return <mesh geometry={g} material={sharedMaterial('cardboard')} castShadow />;
}
/** A lump of the coral stone old Jeddah is built from: pitted, sawn flat below. */
function Coral(): React.JSX.Element {
  const g = useMemo(() => {
    const s = new CapsuleGeometry(0.026, 0.022, 16, 40);
    s.rotateZ(Math.PI / 2 - 0.1);
    const p = s.getAttribute('position');
    const q = new Vector3();
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i);
      const n = Math.sin(q.x * 210 + 1) * Math.sin(q.y * 190 + 2) * Math.sin(q.z * 205) + 0.5 * Math.sin(q.x * 420) * Math.sin(q.y * 460 + 1) * Math.sin(q.z * 440 + 2);
      q.multiplyScalar(1 + (n > 0.18 ? -0.1 : 0.05 * n));
      p.setXYZ(i, q.x, Math.max(-0.018, q.y), q.z);
    }
    s.computeVertexNormals();
    return s;
  }, []);
  return <mesh geometry={g} position={[0, 0.026, 0]} material={sharedMaterial('coral_stone')} castShadow receiveShadow />;
}

export function BoardWorld(): React.JSX.Element {
  const { dir, lang } = useText();
  const rtl = dir === 'rtl';
  const picked = useGame((s) => s.picked);
  const challengeId = useGame((s) => s.challengeId);
  const scenarioId = useMission((s) => s.design.scenarioId);
  const { col, notes } = useBoard();
  const onId = picked ? challengeId ?? scenarioId : null;
  const height = usePapers((s) => s.px[notes ? 'notes' : onId ?? '']);
  const room = useRoom();
  useBoardView(() => poseOn(BOARD, look(onId, notes, col, rtl), rtl ? -0.1 : 0.1), [onId, notes, col, rtl, height, room]);
  const all = hung(rtl);
  const on = all.find((h) => h.id === onId);
  const s = rtl ? -1 : 1;
  const ax = xOf('angola', rtl);
  const jx = xOf('jeddah-flood', rtl);
  const near = on ?? all.find((h) => h.col === col)!;
  return (
    <group position={SITE.board.center} rotation-y={Math.PI / 2} name="briefing_board">
      <PaperSync />
      {printsOf('angola').map((p, i) => <Paper key={p.key} id={p.key} {...PRINT.angola} photo={p.src} at={[ax + s * (i ? 0.172 : -0.176), TOP - (i ? 0.048 : 0)]} over={i ? 0.002 : 0} turn={i ? -0.022 : 0.014} guess={225} />)}
      {printsOf('jeddah-flood').map((p) => <Paper key={p.key} id={p.key} {...PRINT['jeddah-flood']} photo={p.src} at={[jx - s * 0.2, TOP]} turn={0.011} guess={224} />)}
      <Paper id="calendar" {...CALENDAR} at={[jx + s * 0.155, TOP - 0.03]} turn={-0.012} guess={230} />
      {all.map((h) => (
        <Paper
          key={`${h.id}-${lang}`} id={h.id} w={W} layout={L} at={[h.x, h.top]} turn={h.turn} lift={h.id === onId ? 0.03 : 0} over={h.id === onId ? 0.012 : 0} guess={ALL_CHALLENGES.some((c) => c.id === h.id) ? 130 : 220}
          onClick={() => { const c = ALL_CHALLENGES.find((x) => x.id === h.id); if (h.id !== onId) pickMission(c ? missionOf(c) : h.id, c?.id ?? null); }}
        />
      ))}
      <Paper id="notes" w={W} layout={L} at={[on?.x ?? 0, NOTES_TOP]} turn={-0.005} lift={notes ? 0.045 : 0} over={0.02} shown={notes} guess={440} />
      <group position={[0, LEDGE, 0.03]}>
        <group position={[ax + s * 0.12, 0, 0]} scale={1.45}><Solids of={angolaThings()} /></group>
        <group position={[ax + s * 0.12 + 0.1, 0, 0.012]} scale={1.45}><Pods /></group>
        <group position={[jx + s * 0.24, 0, 0.002]} scale={1.35}><Solids of={jeddahThings()} /><group position={[0, 0.008, 0]}><Coral /></group></group>
      </group>
      {/* the hall's own picture lamp, lit */}
      <mesh position={[0, 0.858, 0.2]} material={sharedMaterial('light_lamp')}><boxGeometry args={[0.66, 0.006, 0.026]} /></mesh>
      <RoomLamp position={[-0.62, 0.8, 0.52]} color="#FFE0BE" intensity={1.0} distance={4} />
      <RoomLamp position={[0.62, 0.8, 0.52]} color="#FFE0BE" intensity={1.0} distance={4} />
      <RoomLamp position={[near.x, near.top - 0.1, 0.85]} color="#FFEBD2" intensity={on ? 0.75 : 0.35} distance={1.8} />
    </group>
  );
}
