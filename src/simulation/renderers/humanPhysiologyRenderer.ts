import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlassMaterial, createGlowMaterial, createMetalMaterial, createStudioPedestal } from './labUtils';
import { SimulationOutput } from '../../types/science';

export function buildHumanPhysiologyScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(createStudioPedestal(0xf43f5e));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  if (moduleId === 'B07') {
    // Bile Fat Emulsification Droplets + 3D Intestinal Villus Finger
    const villus = new THREE.Mesh(new THREE.CapsuleGeometry(0.75, 1.8, 12, 24), new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.4 }));
    villus.position.set(-1.1, 1.45, 0);
    stage.add(villus);
    const lacteal = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 12), createGlowMaterial(0xfacc15, 1.1));
    lacteal.position.set(-1.1, 1.35, 0);
    stage.add(lacteal);
    const droplets = Array.from({ length: 14 }, (_, i) => {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), createGlowMaterial(0xf59e0b, 0.9));
      d.position.set(0.8 + (i % 3) * 0.6, 0.7 + Math.floor(i / 3) * 0.45, ((i % 2) - 0.5) * 0.6);
      stage.add(d);
      return d;
    });
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const bile = params.bileLevel ?? 10;
        const s = 1.45 - (bile / 100) * 0.95;
        droplets.forEach((d, idx) => {
          d.scale.setScalar(s);
          d.position.y = 0.7 + ((idx % 5) * 0.42) + Math.sin(elapsed * 2 + idx) * 0.08;
        });
      },
    };
  }

  if (moduleId === 'B09') {
    // Beating 4-Chamber Heart + Coronary Artery Ring
    const heartGroup = new THREE.Group();
    heartGroup.position.y = 1.65;
    const lv = new THREE.Mesh(new THREE.SphereGeometry(0.82, 24, 24), createGlowMaterial(0xe11d48, 0.8));
    lv.scale.set(0.95, 1.25, 0.9);
    lv.position.set(0.42, -0.1, 0);
    const rv = new THREE.Mesh(new THREE.SphereGeometry(0.68, 24, 24), createGlowMaterial(0x3b82f6, 0.75));
    rv.position.set(-0.45, -0.05, 0);
    const aorta = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.18, 14, 28, Math.PI), createGlowMaterial(0xf43f5e, 0.9));
    aorta.position.set(0.1, 0.85, 0);
    const plaqueRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 10, 32), createGlowMaterial(0xfacc15, 1.1));
    plaqueRing.rotation.x = Math.PI / 2;
    heartGroup.add(lv, rv, aorta, plaqueRing);
    stage.add(heartGroup);
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const bpm = params.heartRateBpm ?? 65;
        const plaque = params.plaquePct ?? 75;
        const beat = 1 + Math.pow(Math.max(0, Math.sin(elapsed * (bpm / 60) * Math.PI * 2)), 4) * 0.14;
        heartGroup.scale.setScalar(beat);
        plaqueRing.scale.setScalar(0.6 + (plaque / 100) * 0.65);
        plaqueRing.visible = plaque > 5;
      },
    };
  }

  if (moduleId === 'B10') {
    // Spiked Pathogen + Complementary Y-Shaped Antibodies
    const pathogen = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), createGlowMaterial(0xf43f5e, 0.9));
    pathogen.position.y = 1.6;
    stage.add(pathogen);
    const antibodies = Array.from({ length: 6 }, (_, i) => {
      const ab = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.55, 12), createGlowMaterial(0x38bdf8, 1.3));
      const a = (i / 6) * Math.PI * 2;
      ab.position.set(Math.cos(a) * 1.9, 1.6, Math.sin(a) * 1.9);
      ab.lookAt(0, 1.6, 0);
      stage.add(ab);
      return ab;
    });
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const match = Math.round(params.antibodyShape ?? 0) === 1;
        const vax = params.vaccineCoveragePct ?? 22;
        pathogen.rotation.y = elapsed * 0.6;
        const dist = match ? 1.15 : 2.1;
        antibodies.forEach((ab, idx) => {
          const a = (idx / 6) * Math.PI * 2 + elapsed * 0.4;
          ab.position.set(Math.cos(a) * dist, 1.6, Math.sin(a) * dist);
          ab.lookAt(0, 1.6, 0);
          ab.visible = idx < Math.max(1, Math.round((vax / 100) * 6));
        });
      },
    };
  }

  if (moduleId === 'B11') {
    // Inflating Lungs + Diaphragm Dome + Bell Jar Thorax
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 2.8, 28, 1, true), createGlassMaterial(0xdbeafe, 0.22));
    jar.position.y = 1.65;
    stage.add(jar);
    const lungL = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 20), createGlowMaterial(0xfb7185, 0.85));
    lungL.position.set(-0.58, 1.8, 0);
    const lungR = lungL.clone();
    lungR.position.set(0.58, 1.8, 0);
    const diaphragm = new THREE.Mesh(new THREE.SphereGeometry(1.45, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), createGlowMaterial(0xf59e0b, 0.8));
    diaphragm.position.y = 0.25;
    stage.add(lungL, lungR, diaphragm);
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const pull = (params.diaphragmPull ?? 30) / 100;
        const health = (params.alveolarHealth ?? 50) / 100;
        const breath = 0.5 + 0.5 * Math.sin(elapsed * 2.2);
        const s = 0.72 + breath * pull * 0.48;
        lungL.scale.set(s, s * 1.25, s);
        lungR.scale.set(s, s * 1.25, s);
        diaphragm.scale.y = 0.75 - breath * pull * 0.45;
        const col = health >= 0.8 ? 0xfb7185 : 0x78716c;
        (lungL.material as THREE.MeshStandardMaterial).color.setHex(col);
      },
    };
  }

  if (moduleId === 'B12') {
    // Contracting Muscle Fibres + ATP/Lactic Acid Glow Spheres
    const fibres: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 2.4, 8, 16), createGlowMaterial(0xe11d48, 0.85));
      f.rotation.z = Math.PI / 2;
      f.position.set(0, 0.8 + i * 0.35, (i % 2 - 0.5) * 0.5);
      stage.add(f);
      fibres.push(f);
    }
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const sprint = params.sprintIntensity ?? 90;
        const lactic = Number(sim.visualState.lactic ?? 5);
        fibres.forEach((f, idx) => {
          const flex = 1 + Math.sin(elapsed * (2 + sprint * 0.08) + idx) * 0.14;
          f.scale.set(1 / flex, flex, 1);
          const mat = f.material as THREE.MeshStandardMaterial;
          mat.color.setHex(lactic <= 2.0 ? 0x10b981 : 0xf43f5e);
          mat.emissive.setHex(lactic <= 2.0 ? 0x059669 : 0xe11d48);
        });
      },
    };
  }

  if (moduleId === 'B13') {
    // Glomerulus Coil + Bowman's Capsule & Nephron Loop
    const capsule = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 24, 0, Math.PI * 1.4), createGlassMaterial(0xfef08a, 0.35));
    capsule.position.set(-1.1, 1.65, 0);
    stage.add(capsule);
    const glomerulus = new THREE.Mesh(new THREE.TorusKnotGeometry(0.45, 0.11, 60, 10), createGlowMaterial(0xf43f5e, 1.2));
    glomerulus.position.set(-1.1, 1.65, 0);
    stage.add(glomerulus);
    const tubule = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.18, 12, 32, Math.PI * 1.3), createGlowMaterial(0xf59e0b, 0.9));
    tubule.position.set(0.8, 1.3, 0);
    stage.add(tubule);
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const bar = params.filtrationBar ?? 3;
        glomerulus.rotation.y = elapsed * (0.4 + bar * 0.12);
        glomerulus.scale.setScalar(0.8 + (bar / 12) * 0.45);
      },
    };
  }

  // B14: Human Eye Accommodation Lens + Pupil Iris Constriction + Light Rays
  const sclera = new THREE.Mesh(new THREE.SphereGeometry(1.45, 32, 24, 0, Math.PI * 1.55), createGlassMaterial(0xf1f5f9, 0.25));
  sclera.rotation.y = -Math.PI * 0.25;
  sclera.position.y = 1.65;
  stage.add(sclera);
  const iris = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.24, 14, 32), createGlowMaterial(0x38bdf8, 0.9));
  iris.rotation.y = Math.PI / 2;
  iris.position.set(-1.15, 1.65, 0);
  stage.add(iris);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 24), createGlassMaterial(0xbae6fd, 0.6));
  lens.position.set(-0.7, 1.65, 0);
  stage.add(lens);
  const foveaSpot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), createGlowMaterial(0xfacc15, 1.6));
  foveaSpot.position.set(1.38, 1.65, 0);
  stage.add(foveaSpot);

  return {
    group,
    updateParams(n) { params = { ...n }; },
    tick(_dt, _elapsed, sim) {
      const cil = (params.ciliaryTension ?? 10) / 100;
      const ir = (params.irisCircular ?? 10) / 100;
      const sharp = Number(sim.visualState.sharpness ?? 30) / 100;
      lens.scale.set(0.35 + cil * 0.55, 1.15 - cil * 0.18, 1.15 - cil * 0.18);
      iris.scale.setScalar(1.25 - ir * 0.48);
      foveaSpot.scale.setScalar(1.8 - sharp * 1.1);
      void createMetalMaterial;
    },
  };
}
