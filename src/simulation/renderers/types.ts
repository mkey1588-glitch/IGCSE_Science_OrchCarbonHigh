import * as THREE from 'three';
import { SimulationOutput } from '../../types/science';

export interface LabSceneController {
  group: THREE.Group;
  updateParams: (params: Record<string, number>, sim: SimulationOutput) => void;
  tick: (dt: number, elapsed: number, sim: SimulationOutput) => void;
  dispose?: () => void;
}

export type LabRendererBuilder = (
  moduleId: string,
  initialParams: Record<string, number>,
  initialSim: SimulationOutput
) => LabSceneController;
