import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlowMaterial, createMetalMaterial, createStudioPedestal } from './labUtils';
import { SimulationOutput } from '../../types/science';

export function buildGeneticsEvolutionScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(createStudioPedestal(0x10b981));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  if (moduleId === 'B17') {
    // 3D Spindle Fibres & Separating Chromosomes (Mitosis 2 cells vs Meiosis 4 gametes)
    const cells = Array.from({ length: 4 }, (_, i) => {
      const g = new THREE.Group();
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.75, 22, 22),
        new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28 })
      );
      const chrom = new THREE.Mesh(new THREE.TorusKnotGeometry(0.24, 0.06, 36, 8), createGlowMaterial(i % 2 === 0 ? 0xf43f5e : 0xa855f7, 1.2));
      g.add(shell, chrom);
      stage.add(g);
      return g;
    });
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const isMeiosis = Math.round(params.divisionMode ?? 0) === 1;
        cells.forEach((c, idx) => {
          c.visible = isMeiosis || idx < 2;
          const ang = (idx / (isMeiosis ? 4 : 2)) * Math.PI * 2 + elapsed * 0.5;
          const rad = isMeiosis ? 1.45 : 1.1;
          c.position.set(Math.cos(ang) * rad, 1.5 + Math.sin(elapsed * 2 + idx) * 0.1, Math.sin(ang) * rad);
          c.children[1].rotation.y = elapsed * 1.4;
        });
      },
    };
  }

  // B18: Woodland Birch Bark Canopy + Peppered Moths (Pale vs Dark Selection)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.05, 3.2, 24), trunkMat);
  trunk.position.y = 1.6;
  stage.add(trunk);

  const moths = Array.from({ length: 12 }, (_, i) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.04, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    const a = (i / 12) * Math.PI * 2;
    m.position.set(Math.cos(a) * 1.02, 0.6 + (i % 4) * 0.65, Math.sin(a) * 1.02);
    m.lookAt(0, m.position.y, 0);
    stage.add(m);
    return m;
  });

  return {
    group,
    updateParams(n) { params = { ...n }; },
    tick(_dt, elapsed, sim) {
      const soot = params.sootLevel ?? 85;
      const paleFreq = Number(sim.visualState.paleFreq ?? 25);
      const barkVal = Math.round(235 - soot * 1.9);
      trunkMat.color.setRGB(barkVal / 255, barkVal / 255, barkVal / 255);
      const paleCount = Math.round((paleFreq / 100) * moths.length);
      moths.forEach((m, idx) => {
        const isPale = idx < paleCount;
        (m.material as THREE.MeshStandardMaterial).color.setHex(isPale ? 0xf8fafc : 0x1e293b);
        m.rotation.z = Math.sin(elapsed * 6 + idx) * 0.12;
      });
      void createMetalMaterial;
    },
  };
}
