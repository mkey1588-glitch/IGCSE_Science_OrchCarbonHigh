import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlowMaterial } from './labUtils';
import {
  buildDigitalInstrument,
  buildGraduatedBeaker,
  buildLabBenchPedestal,
} from '../../graphics/apparatusBuilders';
import {
  createBorosilicateGlass,
  createBrushedMetal,
  createOrganicTissue,
  getIrisTexture,
} from '../../graphics/pbrMaterials';
import { SimulationOutput } from '../../types/science';

export function buildHumanPhysiologyScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(buildLabBenchPedestal(0xf43f5e));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  if (moduleId === 'B07') {
    const villus = new THREE.Mesh(new THREE.CapsuleGeometry(0.75, 1.85, 14, 28), createOrganicTissue(0xfb7185, 0.3));
    villus.position.set(-1.1, 1.45, 0);
    const lacteal = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 14), createGlowMaterial(0xfacc15, 1.1));
    lacteal.position.set(-1.1, 1.35, 0);
    const capillary = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 10, 28), createGlowMaterial(0xe11d48, 0.9));
    capillary.position.set(-1.1, 1.4, 0.28);
    const bileBeaker = buildGraduatedBeaker(1.15, 2.0, 0xca8a04, 0.65);
    bileBeaker.group.position.set(1.25, 0, 0);
    const droplets = Array.from({ length: 14 }, (_, i) => {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), createGlowMaterial(0xf59e0b, 0.9));
      d.position.set(0.85 + (i % 3) * 0.4, 0.55 + Math.floor(i / 3) * 0.3, ((i % 2) - 0.5) * 0.45);
      stage.add(d);
      return d;
    });
    stage.add(villus, lacteal, capillary, bileBeaker.group);
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const bile = params.bileLevel ?? 10;
        const s = 1.45 - (bile / 100) * 0.95;
        droplets.forEach((d, idx) => {
          d.scale.setScalar(s);
          d.position.y = 0.55 + (idx % 5) * 0.3 + Math.sin(elapsed * 2 + idx) * 0.06;
        });
      },
    };
  }

  if (moduleId === 'B09') {
    const heartGroup = new THREE.Group();
    heartGroup.position.y = 1.65;
    const lv = new THREE.Mesh(new THREE.SphereGeometry(0.84, 28, 28), createOrganicTissue(0xe11d48, 0.45));
    lv.scale.set(0.92, 1.32, 0.88);
    lv.position.set(0.42, -0.15, 0);
    const rv = new THREE.Mesh(new THREE.SphereGeometry(0.68, 28, 28), createOrganicTissue(0x2563eb, 0.4));
    rv.scale.set(0.9, 1.18, 0.85);
    rv.position.set(-0.46, -0.05, 0);
    const la = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 20), createOrganicTissue(0xf43f5e, 0.45));
    la.position.set(0.48, 0.72, -0.1);
    const ra = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 20), createOrganicTissue(0x3b82f6, 0.4));
    ra.position.set(-0.48, 0.72, -0.1);
    const aorta = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.17, 14, 32, Math.PI), createOrganicTissue(0xf43f5e, 0.55));
    aorta.position.set(0.08, 0.92, 0);
    const venaCava = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.2, 14), createOrganicTissue(0x1d4ed8, 0.35));
    venaCava.position.set(-0.62, 1.25, -0.1);
    const plaqueRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.08, 12, 36), createGlowMaterial(0xfacc15, 1.1));
    plaqueRing.rotation.x = Math.PI / 2;
    heartGroup.add(lv, rv, la, ra, aorta, venaCava, plaqueRing);
    const ecg = buildDigitalInstrument('CARDIAC L/min', 0xf43f5e);
    ecg.position.set(-2.5, 0, 0.7);
    ecg.rotation.y = 0.45;
    stage.add(heartGroup, ecg);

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
    const pathogen = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 2), createOrganicTissue(0xf43f5e, 0.55));
    pathogen.position.y = 1.6;
    for (let i = 0; i < 12; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 12);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 10), createGlowMaterial(0xfbbf24, 1.1));
      spike.position.set(Math.sin(phi) * Math.cos(theta) * 0.95, Math.cos(phi) * 0.95, Math.sin(phi) * Math.sin(theta) * 0.95);
      spike.lookAt(spike.position.clone().multiplyScalar(2));
      spike.rotateX(Math.PI / 2);
      pathogen.add(spike);
    }
    stage.add(pathogen);

    const antibodies = Array.from({ length: 6 }, () => {
      const abGroup = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.42, 10), createGlowMaterial(0x38bdf8, 1.3));
      const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.35, 10), createGlowMaterial(0x38bdf8, 1.3));
      armL.position.set(-0.14, 0.28, 0);
      armL.rotation.z = 0.65;
      const armR = armL.clone();
      armR.position.x = 0.14;
      armR.rotation.z = -0.65;
      abGroup.add(stem, armL, armR);
      stage.add(abGroup);
      return abGroup;
    });

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const match = Math.round(params.antibodyShape ?? 0) === 1;
        const vax = params.vaccineCoveragePct ?? 22;
        pathogen.rotation.y = elapsed * 0.55;
        const dist = match ? 1.32 : 2.15;
        antibodies.forEach((ab, idx) => {
          const a = (idx / 6) * Math.PI * 2 + elapsed * 0.4;
          ab.position.set(Math.cos(a) * dist, 1.6, Math.sin(a) * dist);
          ab.lookAt(0, 1.6, 0);
          ab.rotateX(Math.PI / 2);
          ab.visible = idx < Math.max(1, Math.round((vax / 100) * 6));
        });
      },
    };
  }

  if (moduleId === 'B11') {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 2.8, 36, 1, true), createBorosilicateGlass(0xdbeafe, 0.25));
    jar.position.y = 1.65;
    const trachea = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.3, 16), createBrushedMetal(0xe2e8f0, 0.3, 0.4));
    trachea.position.set(0, 2.75, 0);
    const bronchusL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.72, 12), createBrushedMetal(0xe2e8f0, 0.3, 0.4));
    bronchusL.position.set(-0.28, 2.15, 0);
    bronchusL.rotation.z = 0.7;
    const bronchusR = bronchusL.clone();
    bronchusR.position.x = 0.28;
    bronchusR.rotation.z = -0.7;
    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.04, 8, 28, Math.PI * 1.4), createBrushedMetal(0xf8fafc, 0.4, 0.2));
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = -Math.PI * 0.2;
      rib.position.y = 1.2 + r * 0.36;
      stage.add(rib);
    }
    stage.add(bronchusL, bronchusR);
    const lungL = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 24), createOrganicTissue(0xfb7185, 0.4));
    lungL.position.set(-0.58, 1.8, 0);
    const lungR = lungL.clone();
    lungR.position.set(0.58, 1.8, 0);
    const diaphragm = new THREE.Mesh(new THREE.SphereGeometry(1.45, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), createOrganicTissue(0xf59e0b, 0.4));
    diaphragm.position.y = 0.25;
    const spiro = buildDigitalInstrument('O₂ SAT %', 0xf43f5e);
    spiro.position.set(-2.45, 0, 0.7);
    spiro.rotation.y = 0.45;
    stage.add(jar, trachea, lungL, lungR, diaphragm, spiro);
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
        (lungL.material as THREE.MeshPhysicalMaterial).color.setHex(col);
      },
    };
  }

  if (moduleId === 'B12') {
    const boneL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.2, 16), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 }));
    boneL.rotation.z = Math.PI / 2;
    boneL.position.set(0, 0.42, 0);
    stage.add(boneL);
    const fibres: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 2.3, 10, 18), createOrganicTissue(0xe11d48, 0.45));
      f.rotation.z = Math.PI / 2;
      f.position.set(0, 0.95 + (i % 3) * 0.38, (Math.floor(i / 3) - 0.5) * 0.52);
      stage.add(f);
      fibres.push(f);
    }
    const lactateMeter = buildDigitalInstrument('LACTATE', 0xf43f5e);
    lactateMeter.position.set(-2.4, 0, 0.9);
    lactateMeter.rotation.y = 0.45;
    stage.add(lactateMeter);
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const sprint = params.sprintIntensity ?? 90;
        const lactic = Number(sim.visualState.lactic ?? 5);
        fibres.forEach((f, idx) => {
          const flex = 1 + Math.sin(elapsed * (2 + sprint * 0.08) + idx) * 0.14;
          f.scale.set(1 / flex, flex, 1);
          const mat = f.material as THREE.MeshPhysicalMaterial;
          mat.color.setHex(lactic <= 2.0 ? 0x10b981 : 0xf43f5e);
          mat.emissive.setHex(lactic <= 2.0 ? 0x059669 : 0xe11d48);
        });
      },
    };
  }

  if (moduleId === 'B13') {
    const capsule = new THREE.Mesh(new THREE.SphereGeometry(1.1, 28, 28, 0, Math.PI * 1.4), createBorosilicateGlass(0xfef08a, 0.35));
    capsule.position.set(-1.1, 1.65, 0);
    const glomerulus = new THREE.Mesh(new THREE.TorusKnotGeometry(0.48, 0.11, 72, 12), createOrganicTissue(0xf43f5e, 0.65));
    glomerulus.position.set(-1.1, 1.65, 0);
    const tubule = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.18, 14, 36, Math.PI * 1.3), createOrganicTissue(0xf59e0b, 0.45));
    tubule.position.set(0.8, 1.3, 0);
    const collectingDuct = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.2, 16), createOrganicTissue(0xfbbf24, 0.35));
    collectingDuct.position.set(1.85, 1.25, 0);
    const afferent = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.1, 12), createOrganicTissue(0xef4444, 0.5));
    afferent.rotation.z = Math.PI / 2;
    afferent.position.set(-2.0, 1.9, 0);
    const efferent = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.1, 12), createOrganicTissue(0x3b82f6, 0.4));
    efferent.rotation.z = Math.PI / 2;
    efferent.position.set(-2.0, 1.4, 0);
    for (let u = 0; u < 3; u++) {
      const solute = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), createGlowMaterial(u === 0 ? 0x10b981 : 0xfde047, 1.2));
      solute.position.set(0.2 + u * 0.55, 1.8 - u * 0.25, 0);
      stage.add(solute);
    }
    stage.add(afferent, efferent);
    const dialysisGauge = buildDigitalInstrument('UREA / ADH', 0xf59e0b);
    dialysisGauge.position.set(-2.5, 0, 1.1);
    dialysisGauge.rotation.y = 0.5;
    stage.add(capsule, glomerulus, tubule, collectingDuct, dialysisGauge);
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

  // B14: Textured Anatomical Eye Sphere + Radial Iris Texture + Accommodation Lens + Light Rays
  const sclera = new THREE.Mesh(new THREE.SphereGeometry(1.45, 36, 28, 0, Math.PI * 1.55), createBorosilicateGlass(0xf1f5f9, 0.28));
  sclera.rotation.y = -Math.PI * 0.25;
  sclera.position.y = 1.65;
  const irisTex = getIrisTexture('#38bdf8');
  const iris = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.72, 32),
    new THREE.MeshStandardMaterial({
      color: irisTex ? 0xffffff : 0x38bdf8,
      map: irisTex ?? null,
      side: THREE.DoubleSide,
      roughness: 0.3,
    })
  );
  iris.rotation.y = Math.PI / 2;
  iris.position.set(-1.15, 1.65, 0);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.55, 28, 28), createBorosilicateGlass(0xbae6fd, 0.62));
  lens.position.set(-0.7, 1.65, 0);
  const opticNerve = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.9, 14), createOrganicTissue(0xfbbf24, 0.35));
  opticNerve.rotation.z = Math.PI / 2;
  opticNerve.position.set(1.75, 1.65, 0);
  const foveaSpot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 16), createGlowMaterial(0xfacc15, 1.6));
  foveaSpot.position.set(1.38, 1.65, 0);
  const ciliaryRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.08, 10, 28), createOrganicTissue(0xf43f5e, 0.45));
  ciliaryRing.rotation.y = Math.PI / 2;
  ciliaryRing.position.set(-0.7, 1.65, 0);
  for (let s = 0; s < 6; s++) {
    const a = (s / 6) * Math.PI * 2;
    const lig = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.38, 6), createGlowMaterial(0xf8fafc, 0.8));
    lig.position.set(-0.7, 1.65 + Math.cos(a) * 0.62, Math.sin(a) * 0.62);
    lig.rotation.x = a;
    stage.add(lig);
  }
  stage.add(sclera, iris, lens, opticNerve, foveaSpot, ciliaryRing);

  return {
    group,
    updateParams(n) { params = { ...n }; },
    tick(_dt, _elapsed, sim) {
      const cil = (params.ciliaryTension ?? 10) / 100;
      const ir = (params.irisCircular ?? 10) / 100;
      const sharp = Number(sim.visualState.sharpness ?? 30) / 100;
      lens.scale.set(0.35 + cil * 0.55, 1.15 - cil * 0.18, 1.15 - cil * 0.18);
      iris.scale.setScalar(1.25 - ir * 0.45);
      foveaSpot.scale.setScalar(1.8 - sharp * 1.1);
    },
  };
}
