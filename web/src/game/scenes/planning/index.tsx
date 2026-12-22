import type { SceneModule } from '../../core/contracts';
const scene: SceneModule = { id: 'planning', space: 'site', mood: 'control', World: () => <group />, Hud: () => <div />, preload: () => Promise.resolve(), arrival: { position: [9, 4.4, -9], target: [6, 3.6, -12], fov: 50 } };
export default scene;
