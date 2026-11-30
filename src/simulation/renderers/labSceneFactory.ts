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
import { createGlowMaterial } from './labUtils';
import { buildDigitalInstrument, buildLabBenchPedestal } from '../../graphics/apparatusBuilders';
import { createBorosilicateGlass, createBrushedMetal } from '../../graphics/pbrMaterials';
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

  if (id === 'SYN-C3') {
    const group = new THREE.Group();
    group.add(buildLabBenchPedestal(0x10b981));

    const chrome = createBrushedMetal(0xcbd5e1, 0.25, 0.88);
    const copper = createBrushedMetal(0xd97706, 0.28, 0.85);
    const glass = createBorosilicateGlass(0xdbeafe, 0.22);

    // 1. Central CHP Heat-Recovery Manifold & Allocation Valve
    const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.8, 24), copper);
    manifold.position.set(0, 1.0, -0.35);
    const valveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 10, 24), createGlowMaterial(0xf59e0b, 1.3));
    valveWheel.position.set(0, 1.45, 0.2);
    group.add(manifold, valveWheel);

    // 2. Left: Conservatory Greenhouse Dome & Strawberry Growth Tray + Canopy Heat Pipe
    const canopyPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.65, 12), chrome);
    canopyPipe.rotation.z = Math.PI / 2;
    canopyPipe.position.set(-1.1, 1.15, -0.2);
    const domeBase = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.22, 1.35), chrome);
    domeBase.position.set(-2.0, 0.25, 0.2);
    const canopyGlowMat = createGlowMaterial(0x10b981, 1.2);
    const cropStrip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.9), canopyGlowMat);
    cropStrip.position.set(-2.0, 0.42, 0.2);
    const domeGlass = new THREE.Mesh(new THREE.SphereGeometry(0.92, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass);
    domeGlass.position.set(-2.0, 0.36, 0.2);
    group.add(canopyPipe, domeBase, cropStrip, domeGlass);

    for (let i = 0; i < 4; i++) {
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 })
      );
      bush.position.set(-2.45 + i * 0.3, 0.56, 0.2 + (i % 2 === 0 ? -0.15 : 0.15));
      group.add(bush);
    }

    // 3. Right: Vacuum Thermal Distiller Column + Mist Eliminator + Potable Water Receiver
    const desalPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.65, 12), chrome);
    desalPipe.rotation.z = Math.PI / 2;
    desalPipe.position.set(1.1, 1.15, -0.2);
    const distillerChamber = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 1.9, 24), glass);
    distillerChamber.position.set(2.0, 1.15, 0.1);
    const mistMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.16, 20), createGlowMaterial(0x38bdf8, 1.1));
    mistMesh.position.set(2.0, 1.75, 0.1);
    const brinePool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.52, 0.5, 20),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25 })
    );
    brinePool.position.set(2.0, 0.45, 0.1);
    const condenserCoil = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 10, 24), copper);
    condenserCoil.rotation.x = Math.PI / 2;
    condenserCoil.position.set(2.0, 1.2, 0.1);
    const distillateFlask = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.72, 18), glass);
    distillateFlask.position.set(2.85, 0.52, 0.45);
    const electricHeaterRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.06, 10, 24),
      createGlowMaterial(0xf97316, 1.3)
    );
    electricHeaterRing.rotation.x = Math.PI / 2;
    electricHeaterRing.position.set(2.0, 0.22, 0.1);
    group.add(
      desalPipe,
      distillerChamber,
      mistMesh,
      brinePool,
      condenserCoil,
      distillateFlask,
      electricHeaterRing
    );

    const meter = buildDigitalInstrument('HEAT / DESAL', 0x38bdf8);
    meter.position.set(0, 0.15, 2.25);
    group.add(meter);

    return {
      group,
      updateParams() {},
      tick(_dt, elapsed, sim) {
        const rate = Number(sim.visualState.photosynthesisRate ?? 12);
        const extKw = Number(sim.visualState.extDesalKw ?? 10);
        canopyGlowMat.emissiveIntensity = 0.5 + (rate / 60) * 1.6;
        (electricHeaterRing.material as THREE.MeshStandardMaterial).emissiveIntensity =
          0.35 + (extKw / 42) * 1.8;
        valveWheel.rotation.z = elapsed * 0.9;
        condenserCoil.position.y = 1.18 + Math.sin(elapsed * 2.4) * 0.04;
      },
    };
  }

  // Coupled Multi-Science Synthesis Crisis Tokamak / Reactor Visualization (SYN-*)
  const group = new THREE.Group();
  group.add(buildLabBenchPedestal(0xf59e0b));

  const chrome = createBrushedMetal(0xcbd5e1, 0.22, 0.9);
  const containment = new THREE.Mesh(new THREE.SphereGeometry(2.35, 32, 24), createBorosilicateGlass(0xdbeafe, 0.16));
  containment.position.y = 1.75;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 2), createGlowMaterial(0xf59e0b, 1.5));
  core.position.y = 1.75;
  group.add(containment, core);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.2, 12), chrome);
    pylon.position.set(Math.cos(a) * 2.45, 1.1, Math.sin(a) * 2.45);
    group.add(pylon);
  }
  const meter = buildDigitalInstrument('SYNTHESIS', 0xf59e0b);
  meter.position.set(-2.5, 0, 1.2);
  meter.rotation.y = 0.5;
  group.add(meter);

  const ringBio = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.06, 14, 48), createGlowMaterial(0x10b981, 1.4));
  const ringChem = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.06, 14, 48), createGlowMaterial(0x38bdf8, 1.4));
  const ringPhys = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.06, 14, 48), createGlowMaterial(0xa855f7, 1.4));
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
