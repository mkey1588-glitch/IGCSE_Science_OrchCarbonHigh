import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlowMaterial, createMetalMaterial } from './labUtils';
import {
  buildDigitalInstrument,
  buildGraduatedBeaker,
  buildLabBenchPedestal,
  buildMoleculeAssembly,
} from '../../graphics/apparatusBuilders';
import { createBorosilicateGlass, createBrushedMetal, createOrganicTissue } from '../../graphics/pbrMaterials';
import { SimulationOutput } from '../../types/science';

export function buildCellularMicroscopeScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(buildLabBenchPedestal(0x10b981));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  if (moduleId === 'B01') {
    const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.82, 28, 24), createOrganicTissue(0xf97316, 0.25));
    carapace.scale.set(1.35, 0.58, 1.05);
    carapace.position.y = 1.05;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), createGlowMaterial(0x0f172a, 0.2));
    eyeL.position.set(0.95, 1.25, 0.28);
    const eyeR = eyeL.clone();
    eyeR.position.z = -0.28;
    const clawL = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.45, 6, 10), createOrganicTissue(0xea580c, 0.2));
    clawL.position.set(1.1, 0.95, 0.65);
    clawL.rotation.z = -0.5;
    const clawR = clawL.clone();
    clawR.position.z = -0.65;
    stage.add(carapace, eyeL, eyeR, clawL, clawR);

    const legs: THREE.Mesh[] = [];
    for (let i = 0; i < 10; i++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.03, 0.95, 10), createMetalMaterial(0xea580c, 0.4, 0.25));
      const side = i % 2 === 0 ? 1 : -1;
      leg.position.set((Math.floor(i / 2) - 2) * 0.35, 0.72, side * 0.85);
      leg.rotation.x = side * 0.68;
      stage.add(leg);
      legs.push(leg);
    }
    const dnaHalo = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.05, 12, 48), createGlowMaterial(0x10b981, 1.3));
    dnaHalo.rotation.x = Math.PI / 2;
    dnaHalo.position.y = 1.9;
    stage.add(dnaHalo);
    const seqAnalyzer = buildDigitalInstrument('DNA SEQ %', 0x10b981);
    seqAnalyzer.position.set(-2.5, 0, 0.8);
    seqAnalyzer.rotation.y = 0.5;
    stage.add(seqAnalyzer);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const cls = Math.round(params.specimenClass ?? 0);
        const dna = params.dnaMatchPct ?? 50;
        carapace.rotation.y = elapsed * 0.45;
        (carapace.material as THREE.MeshPhysicalMaterial).color.setHex([0x78350f, 0xeab308, 0xf97316, 0x16a34a][cls] ?? 0xf97316);
        legs.forEach((l, idx) => {
          if (cls === 3) l.visible = false;
          else if (cls === 1) l.visible = idx < 6;
          else if (cls === 0) l.visible = idx < 8;
          else l.visible = true;
        });
        dnaHalo.scale.setScalar(0.7 + (dna / 100) * 0.48);
      },
    };
  }

  if (moduleId === 'B02') {
    // Compound Microscope Turret + Illuminated Slide + Cutaway Eukaryotic Cell
    const scopeBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 1.8), createBrushedMetal(0x1e293b, 0.4, 0.75));
    scopeBase.position.set(-2.4, 0.1, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 0.35), createBrushedMetal(0x334155, 0.35, 0.8));
    arm.position.set(-2.9, 1.2, 0);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.9, 16), createBrushedMetal(0xcbd5e1, 0.2, 0.9));
    turret.position.set(-2.3, 2.0, 0);
    const slideStage = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 1.0), createBrushedMetal(0x0f172a, 0.3, 0.8));
    slideStage.position.set(-2.3, 1.1, 0);
    stage.add(scopeBase, arm, turret, slideStage);

    const cellGroup = new THREE.Group();
    cellGroup.position.set(0.7, 1.45, 0);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.9, 2.1), createBorosilicateGlass(0x22c55e, 0.28));
    const nucleus = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 24), createOrganicTissue(0x8b5cf6, 0.55));
    nucleus.position.set(-0.6, 0.1, 0.2);
    const nucleolus = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), createGlowMaterial(0xc084fc, 1.0));
    nucleolus.position.copy(nucleus.position);
    const vacuole = new THREE.Mesh(new THREE.SphereGeometry(0.65, 24, 24), createBorosilicateGlass(0x38bdf8, 0.45));
    vacuole.scale.set(1.2, 0.85, 0.9);
    vacuole.position.set(0.35, 0, -0.1);
    cellGroup.add(wall, nucleus, nucleolus, vacuole);
    const chloroplasts = Array.from({ length: 8 }, (_, i) => {
      const ch = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.22, 6, 12), createOrganicTissue(0x10b981, 0.5));
      ch.position.set(Math.cos(i * 0.9) * 0.85, (i % 2 === 0 ? 0.55 : -0.45), Math.sin(i * 0.9) * 0.65);
      ch.rotation.z = Math.PI / 2;
      cellGroup.add(ch);
      return ch;
    });
    stage.add(cellGroup);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const type = Math.round(params.cellType ?? 0);
        const zoom = params.objectiveZoom ?? 200;
        const s = 0.62 + (zoom / 1500) * 0.62;
        cellGroup.scale.setScalar(s);
        cellGroup.rotation.y = elapsed * 0.35;
        wall.visible = type !== 0;
        vacuole.visible = type === 1;
        nucleus.visible = type !== 2;
        nucleolus.visible = type !== 2;
        chloroplasts.forEach((c) => (c.visible = type === 1));
      },
    };
  }

  if (moduleId === 'B03') {
    // Plant Cell Osmosis Chamber + Aquaporin Channel Proteins + Active Transport ATP Pumps
    const cellWall = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.0, 2.2), createBorosilicateGlass(0x4ade80, 0.32));
    cellWall.position.y = 1.45;
    const protoplast = new THREE.Mesh(new THREE.SphereGeometry(0.95, 28, 28), createOrganicTissue(0x10b981, 0.4));
    protoplast.position.y = 1.45;
    stage.add(cellWall, protoplast);
    for (let i = 0; i < 4; i++) {
      const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 12), createGlowMaterial(0xf59e0b, 1.2));
      pump.rotation.z = Math.PI / 2;
      pump.position.set(i < 2 ? -1.4 : 1.4, 1.1 + (i % 2) * 0.7, 0.3);
      stage.add(pump);
    }
    const waterMols = Array.from({ length: 18 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), createGlowMaterial(0x38bdf8, 1.4));
      m.position.set(Math.cos(i) * 1.8, 0.7 + (i % 4) * 0.4, Math.sin(i) * 1.4);
      stage.add(m);
      return m;
    });
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const turgor = Number(sim.visualState.turgor ?? 30);
        const s = 0.52 + (turgor / 100) * 0.58;
        protoplast.scale.set(s * 1.25, s * 0.9, s);
        waterMols.forEach((w, idx) => {
          const r = 1.85 - ((elapsed * 0.6 + idx * 0.15) % 1) * (turgor > 60 ? 1.1 : -0.6);
          const ang = idx * 0.7 + elapsed * 0.4;
          w.position.x = Math.cos(ang) * r;
          w.position.z = Math.sin(ang) * r;
        });
      },
    };
  }

  if (moduleId === 'B04') {
    const helix = new THREE.Group();
    helix.position.set(-1.3, 0.45, 0);
    for (let i = 0; i < 14; i++) {
      const y = i * 0.22;
      const a = i * 0.52;
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), createGlowMaterial(i % 2 === 0 ? 0x38bdf8 : 0xfacc15, 1.0));
      b1.position.set(Math.cos(a) * 0.55, y, Math.sin(a) * 0.55);
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), createGlowMaterial(i % 2 === 0 ? 0xf43f5e : 0x10b981, 1.0));
      b2.position.set(-Math.cos(a) * 0.55, y, -Math.sin(a) * 0.55);
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 8), createMetalMaterial(0xe2e8f0, 0.3, 0.6));
      rung.position.y = y;
      rung.rotation.z = Math.PI / 2;
      rung.rotation.y = -a;
      helix.add(b1, b2, rung);
    }
    const bath = buildGraduatedBeaker(1.05, 1.8, 0x38bdf8, 0.65);
    bath.group.position.set(1.25, 0, 0);
    const tubeMat = new THREE.MeshPhysicalMaterial({ color: 0x0284c7, transparent: true, opacity: 0.85, roughness: 0.15 });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.0, 24), tubeMat);
    tube.position.set(1.25, 1.35, 0);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 0.65), createBrushedMetal(0x475569, 0.4, 0.7));
    rack.position.set(1.25, 2.0, 0);
    stage.add(helix, bath.group, tube, rack);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        helix.rotation.y = elapsed * 0.85;
        const t = Math.round(params.reagentTest ?? 0);
        const temp = params.bathTempC ?? 25;
        if (t === 0) tubeMat.color.setHex(0x1e1b4b);
        else if (t === 1) tubeMat.color.setHex(sim.goalMet ? 0xdc2626 : temp >= 55 ? 0xeab308 : 0x0284c7);
        else if (t === 2) tubeMat.color.setHex(0xa855f7);
        else tubeMat.color.setHex(0xf1f5f9);
      },
    };
  }

  if (moduleId === 'B05') {
    // Detailed 3D Globular Enzyme + Active-Site Cleft + Substrate Molecule + Wash Thermometer
    const enzymeGroup = new THREE.Group();
    enzymeGroup.position.set(-0.55, 1.55, 0);
    const enzymeMat = createOrganicTissue(0x10b981, 0.45);
    const lobeUpper = new THREE.Mesh(new THREE.SphereGeometry(0.95, 28, 24, 0, Math.PI * 1.65), enzymeMat);
    const grooveRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.12, 12, 24, Math.PI * 1.2), createGlowMaterial(0x34d399, 0.9));
    grooveRing.rotation.z = Math.PI * 0.4;
    const helixCoil = new THREE.Mesh(new THREE.TorusKnotGeometry(0.45, 0.08, 48, 8), createGlowMaterial(0x059669, 0.7));
    helixCoil.position.set(-0.25, 0, 0);
    enzymeGroup.add(lobeUpper, grooveRing, helixCoil);

    const substrate = buildMoleculeAssembly(
      [
        { pos: [0, 0, 0], color: 0xf59e0b, radius: 0.28 },
        { pos: [0.5, 0.18, 0], color: 0xfbbf24, radius: 0.22 },
        { pos: [0.5, -0.18, 0], color: 0xfde047, radius: 0.22 },
      ],
      [[0, 1], [0, 2]]
    );
    const thermo = buildDigitalInstrument('WASH °C / pH', 0x10b981);
    thermo.position.set(-2.5, 0, 0.8);
    thermo.rotation.y = 0.5;
    stage.add(enzymeGroup, substrate, thermo);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const denat = Boolean(sim.visualState.denatured);
        const rate = Number(sim.visualState.rate ?? 20);
        if (denat) {
          enzymeMat.color.setHex(0xf43f5e);
          enzymeMat.emissive.setHex(0xe11d48);
          enzymeGroup.scale.set(1.42, 0.65, 1.22);
          enzymeGroup.rotation.z = Math.sin(elapsed * 8) * 0.22;
          substrate.position.set(1.5, 1.55 + Math.sin(elapsed * 5) * 0.35, 0.4);
        } else {
          enzymeMat.color.setHex(0x10b981);
          enzymeMat.emissive.setHex(0x059669);
          enzymeGroup.scale.setScalar(1);
          enzymeGroup.rotation.z = 0;
          const cycle = (elapsed * (0.5 + rate / 50)) % 2;
          substrate.position.set(1.3 - Math.abs(cycle - 1) * 1.35, 1.55, 0);
        }
      },
    };
  }

  if (moduleId === 'B15') {
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 0.38, 40, 1, true), createBorosilicateGlass(0xdbeafe, 0.32));
    dish.position.y = 0.26;
    const dishBottom = new THREE.Mesh(new THREE.CylinderGeometry(2.14, 2.14, 0.08, 40), createBorosilicateGlass(0xdbeafe, 0.4));
    dishBottom.position.y = 0.06;
    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(2.02, 2.02, 0.14, 40), new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.72 }));
    lawn.position.y = 0.22;
    const clearZone = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.16, 40), createGlowMaterial(0x0ea5e9, 0.55));
    clearZone.position.y = 0.23;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 24), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    disc.position.y = 0.28;
    const colonies = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), createGlowMaterial(0xfacc15, 0.7));
      c.position.set(Math.cos(a) * 1.55, 0.3, Math.sin(a) * 1.55);
      stage.add(c);
      return c;
    });
    stage.add(dish, dishBottom, lawn, clearZone, disc);
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, _elapsed, sim) {
        const cleared = Number(sim.visualState.cleared ?? 10);
        const s = 0.5 + (cleared / 100) * 4.2;
        clearZone.scale.set(s, 1, s);
        const radius = 0.4 * s;
        colonies.forEach((c) => {
          c.visible = Math.hypot(c.position.x, c.position.z) > radius;
        });
      },
    };
  }

  // B20: Cutaway Stainless/Glass Bioreactor + Cooling Jacket Coils + Impeller + Plasmid
  const jacket = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 2.75, 36, 1, true), createBorosilicateGlass(0x38bdf8, 0.2));
  jacket.position.y = 1.65;
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 3.05, 36, 1, true), createBorosilicateGlass(0xbfdbfe, 0.28));
  tank.position.y = 1.65;
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(1.44, 1.44, 0.2, 36), createBrushedMetal(0x334155, 0.35, 0.85));
  topCap.position.y = 3.22;
  const brothMat = new THREE.MeshPhysicalMaterial({ color: 0x10b981, transparent: true, opacity: 0.48, ior: 1.33 });
  const broth = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 2.2, 32), brothMat);
  broth.position.y = 1.25;
  const impeller = new THREE.Group();
  impeller.position.y = 1.2;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.0, 14), createMetalMaterial(0xcbd5e1, 0.2, 0.92));
  shaft.position.y = 0.6;
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.24), createMetalMaterial(0x94a3b8, 0.3, 0.85));
  const blade2 = blade1.clone();
  blade2.position.y = 0.9;
  blade2.rotation.y = Math.PI / 2;
  impeller.add(shaft, blade1, blade2);
  const plasmid = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.09, 14, 36), createGlowMaterial(0xf59e0b, 1.4));
  plasmid.position.set(2.4, 1.8, 0);
  const meter = buildDigitalInstrument('TEMP / pH', 0x10b981);
  meter.position.set(-2.4, 0, 0.7);
  meter.rotation.y = 0.45;
  stage.add(jacket, tank, topCap, broth, impeller, plasmid, meter);

  return {
    group,
    updateParams(n) { params = { ...n }; },
    tick(_dt, elapsed, sim) {
      const o2 = params.impellerO2 ?? 30;
      const yieldPct = Number(sim.visualState.yieldPct ?? 20);
      impeller.rotation.y = elapsed * (1.2 + o2 * 0.07);
      plasmid.rotation.y = elapsed * 1.3;
      brothMat.color.setHex(yieldPct >= 90 ? 0x10b981 : (params.coolingTempC ?? 50) > 42 ? 0xef4444 : 0xeab308);
    },
  };
}
