declare module 'n8ao' {
  import type { Pass } from 'postprocessing';
  import type { Camera, Color, Scene } from 'three';
  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number);
    autoDetectTransparency: boolean;
    configuration: {
      aoRadius: number; distanceFalloff: number; intensity: number; color: Color; aoSamples: number; denoiseSamples: number;
      denoiseRadius: number; denoiseIterations: number; halfRes: boolean; gammaCorrection: boolean; screenSpaceRadius: boolean;
      transparencyAware: boolean; accumulate: boolean;
    };
    setQualityMode(mode: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void;
    camera: Camera;
  }
}
