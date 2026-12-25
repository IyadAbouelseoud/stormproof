// The board on the hall's west wall. The board itself is the interface: each mission has its pictures, its things on the
// ledge and one sheet; the challenges are slips. A sheet taken up unfolds, and we lean in to read it.
import React, { useMemo } from 'react';
import { CapsuleGeometry, Matrix4, Euler, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useMission } from '../../../store';
import { RoomLamp } from '../../core/RoomLamps';
import { SITE } from '../../core/contracts';
import { placeOf } from '../../core/dressing';
import { pickMission, useGame } from '../../core/mission';
import { useText } from '../../core/text';
import { Paper, PaperSync, poseOn, useBoardView, usePapers, useRoom, type PaperProps } from '../../hud/paper';
import { sharedMaterial } from '../../look';
import { Solids, once } from '../../places/build';
import { ALL_CHALLENGES, patchOf } from '../../../challenges';
import { Bundle } from './Bundle';
import { Rake } from './Rake';
import { BOARD, CALENDAR, L, PRINTS, SHEET_IDS, W, isSmall, look, missionOf, spots, useBoard, useFolded, BUNDLE_L } from './board';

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
  const { dir } = useText();
  const rtl = dir === 'rtl';
  const picked = useGame((s) => s.picked);
  const challengeId = useGame((s) => s.challengeId);
  const scenarioId = useMission((s) => placeOf(s.design.scenarioId));
  const { col, notes } = useBoard();
  const onId = picked ? challengeId ?? scenarioId : null;
  const height = usePapers((s) => s.px[notes ? 'notes' : onId ?? '']);
  const room = useRoom();
  const folded = useFolded();
  const small = isSmall();
  useBoardView(() => poseOn(BOARD, look(onId, notes, col, rtl, folded), rtl ? -0.1 : 0.1), [onId, notes, col, rtl, folded, small && height, room]);
  const at = spots(onId, small, rtl, notes, folded);
  const s = rtl ? -1 : 1;
  const card = onId ? at[onId]! : null;
  const taken = (id: string): Partial<PaperProps> => (id === onId ? { lift: 0.022, over: 0.012 } : {});
  // The ledge carries the things of the missions that hang above it.
  const only = onId ? scenarioId : null;
  return (
    <group position={SITE.board.center} rotation-y={Math.PI / 2} name="briefing_board">
      <PaperSync />
      {PRINTS.map((p) => <Paper key={p.key} id={p.key} layout={p.layout} photo={p.src} guess={230} {...at[p.key]!} />)}
      <Paper id="calendar" layout={CALENDAR} guess={230} {...at.calendar!} />
      {SHEET_IDS.map((id) => {
        const c = ALL_CHALLENGES.find((x) => x.id === id);
        return <Paper key={id} id={id} layout={L} guess={c ? 82 : 220} {...at[id]!} {...taken(id)} patch={c && { src: `img/patches/${patchOf(id)}.webp`, x: 42, y: 41, size: 54 }} onClick={() => { if (id !== onId) pickMission(c ? missionOf(c) : id, c?.id ?? null); }} />;
      })}
      <Paper id="bundle" layout={BUNDLE_L} guess={190} over={0.006} {...at.bundle!} onClick={() => useBoard.setState({ open: true })} />
      <Bundle />
      <Rake side={s} />
      <Paper id="notes" w={W} layout={L} at={[card?.at[0] ?? 0, 0.585]} turn={-0.006 * s} lift={0.03} over={0.034} away={!notes} guess={440} />
      <group position={[0, LEDGE, 0.03]}>
        {only !== 'jeddah-flood' && <group position={[(only ? -0.56 : -0.62) * s, 0, 0]} scale={only ? 1.8 : 1.45}><Solids of={angolaThings()} /><group position={[-0.075 * s, 0, 0.008]}><Pods /></group></group>}
        {only !== 'angola' && <group position={[(only ? -0.56 : 0.24) * s, 0, 0.002]} scale={only ? 1.7 : 1.35}><Solids of={jeddahThings()} /><group position={[0, 0.008, 0]}><Coral /></group></group>}
      </group>
      {/* The reader's own pool: from beyond the prints and close, so it lies on them and its glare goes past the eye. */}
      <RoomLamp position={[1.4 * s, -0.3, 0.95]} color="#FFF3E4" intensity={onId ? 2.9 : 1.5} distance={4} />
      {/* The hall's own picture lamp, lit: close to the top edge, so the light falls away down the board. */}
      <mesh position={[0, 0.858, 0.2]} material={sharedMaterial('light_lamp')}><boxGeometry args={[0.66, 0.006, 0.026]} /></mesh>
      {/* It rakes: one lamp high at the reading side, close to the cork; what fills the rest is the hall's evening. */}
      <RoomLamp position={[-1.02 * s, 0.86, 0.34]} color="#FFCF9A" intensity={1.05} distance={4.2} />
      <RoomLamp position={[0.35 * s, 0.90, 0.30]} color="#FFD7A8" intensity={0.8} distance={3.4} />
      <RoomLamp position={[card ? card.at[0] + 0.25 * s : 0, 1.7, 1.25]} color="#F2F1EC" intensity={onId ? 3.6 : 2.8} distance={5} />
    </group>
  );
}
