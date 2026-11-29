import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlowMaterial } from './labUtils';
import { buildDigitalInstrument, buildLabBenchPedestal } from '../../graphics/apparatusBuilders';
import {
  createBorosilicateGlass,
  createOrganicTissue,
  getBirchBarkTexture,
} from '../../graphics/pbrMaterials';
import { SimulationOutput } from '../../types/science';

export function buildGeneticsEvolutionScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(buildLabBenchPedestal(0x10b981));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  if (moduleId === 'B17') {
    const cells = Array.from({ length: 4 }, (_, i) => {
      const g = new THREE.Group();
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 24), createBorosilicateGlass(0x38bdf8, 0.28));
      const nuc = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 18), createBorosilicateGlass(0xa855f7, 0.22));
      const chrom = new THREE.Mesh(new THREE.TorusKnotGeometry(0.24, 0.06, 48, 10), createGlowMaterial(i % 2 === 0 ? 0xf43f5e : 0xa855f7, 1.2));
      const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.35, 8), createGlowMaterial(0xfacc15, 0.9));
      g.add(shell, nuc, chrom, spindle);
      stage.add(g);
      return g;
    });
    const analyzer = buildDigitalInstrument('PLOIDY n/2n', 0xa855f7);
    analyzer.position.set(-2.5, 0, 0.9);
    analyzer.rotation.y = 0.5;
    stage.add(analyzer);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const isMeiosis = Math.round(params.divisionMode ?? 0) === 1;
        cells.forEach((c, idx) => {
          c.visible = isMeiosis || idx < 2;
          const ang = (idx / (isMeiosis ? 4 : 2)) * Math.PI * 2 + elapsed * 0.5;
          const rad = isMeiosis ? 1.45 : 1.1;
          c.position.set(Math.cos(ang) * rad, 1.55 + Math.sin(elapsed * 2 + idx) * 0.1, Math.sin(ang) * rad);
          c.children[2].rotation.y = elapsed * 1.4;
        });
      },
    };
  }

  // B18: Textured Birch Bark Trunk + Canopy Branches + Winged Peppered Moths
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.88 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.08, 3.2, 28), trunkMat);
  trunk.position.y = 1.6;
  const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 1), createOrganicTissue(0x15803d, 0.2));
  canopy.position.set(0, 3.3, 0);
  stage.add(trunk, canopy);

  const moths = Array.from({ length: 12 }, (_, i) => {
    const mg = new THREE.Group();
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.26), wingMat);
    wingL.position.x = -0.11;
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.26), wingMat);
    wingR.position.x = 0.11;
    mg.add(wingL, wingR);
    const a = (i / 12) * Math.PI * 2;
    mg.position.set(Math.cos(a) * 1.02, 0.65 + (i % 4) * 0.62, Math.sin(a) * 1.02);
    mg.lookAt(0, mg.position.y, 0);
    stage.add(mg);
    return { mg, wingMat };
  });

  let lastSootBucket = -1;
  return {
    group,
    updateParams(n) { params = { ...n }; },
    tick(_dt, elapsed, sim) {
      const soot = params.sootLevel ?? 85;
      const paleFreq = Number(sim.visualState.paleFreq ?? 25);
      const bucket = Math.round(soot / 20) * 20;
      if (bucket !== lastSootBucket) {
        lastSootBucket = bucket;
        const tex = getBirchBarkTexture(bucket);
        if (tex) {
          trunkMat.map = tex;
          trunkMat.color.setHex(0xffffff);
          trunkMat.needsUpdate = true;
        } else {
          const barkVal = Math.round(235 - soot * 1.9);
          trunkMat.color.setRGB(barkVal / 255, barkVal / 255, barkVal / 255);
        }
      }
      const paleCount = Math.round((paleFreq / 100) * moths.length);
      moths.forEach(({ mg, wingMat }, idx) => {
        const isPale = idx < paleCount;
        wingMat.color.setHex(isPale ? 0xf8fafc : 0x1e293b);
        mg.children[0].rotation.z = Math.sin(elapsed * 6 + idx) * 0.16;
        mg.children[1].rotation.z = -Math.sin(elapsed * 6 + idx) * 0.16;
      });
    },
  };
}
