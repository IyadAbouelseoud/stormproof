// For the capture scripts only (qa/play/sat.mjs): window.__sat({...props, loose: [...]}) shows any satellite or loose parts in the
// place of the scene's own. Compiled out of the shipped game.
import { useSyncExternalStore } from 'react';
import type { SatelliteProps } from '../core/contracts';

export interface QaSet extends Partial<SatelliteProps> { loose?: { id: string; at: [number, number, number]; turn?: [number, number, number]; side?: 'px' | 'nx' }[]; off?: string[]; alone?: boolean; turn?: [number, number, number]; lift?: [number, number, number] }
const ON = Boolean(import.meta.env?.VITE_QA) || Boolean(import.meta.env?.DEV);
let now: QaSet | null = null;
const ears = new Set<() => void>();
if (ON && typeof window !== 'undefined') (window as unknown as { __sat: (q: QaSet | null) => void }).__sat = (q) => { now = q; ears.forEach((f) => f()); };
const hear = (f: () => void): (() => void) => { ears.add(f); return () => { ears.delete(f); }; };
const get = (): QaSet | null => now;
export const useQa: () => QaSet | null = ON ? () => useSyncExternalStore(hear, get, get) : () => null;
