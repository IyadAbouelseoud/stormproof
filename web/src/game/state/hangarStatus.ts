// Tiny main-chunk mirror of the hangar's empty sockets (game rule G1, content/assembly/RULES.md).
// The Launch screen reads it without pulling the assembly data or three.js into the main chunk.
// Written by the hangar route whenever its build or the design changes; empty in the #classic flow.
// The list is stamped with the design it was measured against: if the scenario, frame or any part
// changes while the hangar is closed (a mission code, a scenario switch), the hangar rebuilds from
// that design on its next visit, so the old list no longer applies and Launch ignores it.
import { create } from 'zustand';
import type { FormFactor, PartSlot } from '@stormproof/engine';

export interface DesignStamp {
  scenarioId: string;
  formFactor: FormFactor;
  parts: Record<string, string>;
}

export const useHangarStatus = create<{ missing: PartSlot[]; stamp: DesignStamp | null }>(() => ({ missing: [], stamp: null }));

export const stampOf = (d: DesignStamp): DesignStamp => ({ scenarioId: d.scenarioId, formFactor: d.formFactor, parts: { ...d.parts } });

/** The empty mounts that still apply to this design (an empty list when the stamp is stale). */
export function launchMissing(missing: PartSlot[], stamp: DesignStamp | null, design: DesignStamp): PartSlot[] {
  if (!missing.length || !stamp) return [];
  if (stamp.scenarioId !== design.scenarioId || stamp.formFactor !== design.formFactor) return [];
  const keys = new Set([...Object.keys(stamp.parts), ...Object.keys(design.parts)]);
  for (const k of keys) if (stamp.parts[k] !== design.parts[k]) return [];
  return missing;
}
