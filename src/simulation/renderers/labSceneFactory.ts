import * as THREE from 'three';
import { LabSceneController } from './types';
import { buildParticleThermalScene } from './particleThermalRenderer';
import { buildAtomicCrystalChemScene } from './atomicCrystalChemRenderer';
import { buildCellularMicroscopeScene } from './cellularMicroscopeRenderer';
import { buildBotanyEcologyScene } from './botanyEcologyRenderer';
import { buildHumanPhysiologyScene } from './humanPhysiologyRenderer';
import { buildGeneticsEvolutionScene } from './geneticsEvolutionRenderer';
import { buildMechanicsEnergyScene } from './mechanicsEnergyRenderer';
import { buildWavesOpticsCircuitsScene } from './wavesOpticsCircuitsRenderer';
import { buildNuclearSpaceScene } from './nuclearSpaceRenderer';
import { createGlowMaterial, createStudioPedestal } from './labUtils';
import { SimulationOutput } from '../../types/science';

const PARTICLE_THERMAL_IDS = new Set(['C01', 'C05', 'C06', 'P04', 'P05']);
const ATOMIC_CHEM_IDS = new Set(['C02', 'C03', 'C04', 'C07', 'C08', 'C09', 'C10', 'C11', 'C12']);
const CELLULAR_IDS = new Set(['B01', 'B02', 'B03', 'B04', 'B05', 'B15', 'B20']);
const BOTANY_IDS = new Set(['B06', 'B08', 'B16', 'B19', 'B21']);
const PHYSIOLOGY_IDS = new Set(['B07', 'B09', 'B10', 'B11', 'B12', 'B13', 'B14']);
const GENETICS_IDS = new Set(['B17', 'B18']);
const MECHANICS_IDS = new Set(['P01', 'P02', 'P03']);
const WAVES_CIRCUITS_IDS = new Set(['P06', 'P07', 'P08', 'P09']);
const NUCLEAR_SPACE_IDS = new Set(['P10', 'P11', 'P12']);

export function createLabSceneController(
  id: string,
  initialParams: Record<string, number>,
  initialSim: SimulationOutput
): LabSceneController {
  if (PARTICLE_THERMAL_IDS.has(id)) return buildParticleThermalScene(id, initialParams, initialSim);
  if (ATOMIC_CHEM_IDS.has(id)) return buildAtomicCrystalChemScene(id, initialParams, initialSim);
  if (CELLULAR_IDS.has(id)) return buildCellularMicroscopeScene(id, initialParams, initialSim);
  if (BOTANY_IDS.has(id)) return buildBotanyEcologyScene(id, initialParams, initialSim);
  if (PHYSIOLOGY_IDS.has(id)) return buildHumanPhysiologyScene(id, initialParams, initialSim);
  if (GENETICS_IDS.has(id)) return buildGeneticsEvolutionScene(id, initialParams, initialSim);
  if (MECHANICS_IDS.has(id)) return buildMechanicsEnergyScene(id, initialParams, initialSim);
  if (WAVES_CIRCUITS_IDS.has(id)) return buildWavesOpticsCircuitsScene(id, initialParams, initialSim);
  if (NUCLEAR_SPACE_IDS.has(id)) return buildNuclearSpaceScene(id, initialParams, initialSim);

  // Coupled Multi-Science Synthesis Crisis Reactor Visualization (SYN-*)
  const group = new THREE.Group();
  group.add(createStudioPedestal(0xf59e0b));
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 1), createGlowMaterial(0xf59e0b, 1.5));
  core.position.y = 1.75;
  group.add(core);

  const ringBio = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.06, 12, 48), createGlowMaterial(0x10b981, 1.4));
  const ringChem = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.06, 12, 48), createGlowMaterial(0x38bdf8, 1.4));
  const ringPhys = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.06, 12, 48), createGlowMaterial(0xa855f7, 1.4));
  ringBio.position.y = ringChem.position.y = ringPhys.position.y = 1.75;
  group.add(ringBio, ringChem, ringPhys);

  return {
    group,
    updateParams() {},
    tick(_dt, elapsed, sim) {
      const p = sim.goalProgress / 100;
      core.rotation.y = elapsed * (0.8 + p * 1.4);
      core.scale.setScalar(0.85 + p * 0.35);
      (core.material as THREE.MeshStandardMaterial).color.setHex(sim.goalMet ? 0x10b981 : 0xf59e0b);
      ringBio.rotation.set(elapsed * 0.9, elapsed * 0.4, 0);
      ringChem.rotation.set(0, elapsed * 0.7, elapsed * 0.8);
      ringPhys.rotation.set(elapsed * 0.5, 0, elapsed * 1.1);
    },
  };
}
