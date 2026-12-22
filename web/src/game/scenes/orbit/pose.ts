import type { CameraPose } from '../../core/contracts';
/** Where the camera rests in orbit. The launch ends on it, so the change of scene is not seen. */
export const ORBIT_POSE: CameraPose = { position: [1.08, 0.36, -0.84], target: [0, 0.03, 0], fov: 38, keep: 0.5, look: { yaw: 3.1, pitch: 0.7 } };
