import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlowMaterial, createMetalMaterial } from './labUtils';
import {
  buildBunsenBurner,
  buildBuretteAssembly,
  buildDigitalInstrument,
  buildErlenmeyerFlask,
  buildGraduatedBeaker,
  buildLabBenchPedestal,
  buildMoleculeAssembly,
  buildRetortStand,
} from '../../graphics/apparatusBuilders';
import { createBorosilicateGlass, createBrushedMetal } from '../../graphics/pbrMaterials';
import { SimulationOutput } from '../../types/science';

export function buildAtomicCrystalChemScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(buildLabBenchPedestal(0x38bdf8));

  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  if (moduleId === 'C02') {
    const atoms: { pos: [number, number, number]; color: number; radius: number }[] = [];
    const bonds: [number, number][] = [];
    for (let x = -1; x <= 1; x++) {
      for (let y = 0; y <= 2; y++) {
        for (let z = -1; z <= 1; z++) {
          atoms.push({ pos: [x * 0.85, 0.75 + y * 0.85, z * 0.85], color: (x + y + z) % 2 === 0 ? 0x38bdf8 : 0x10b981, radius: 0.19 });
        }
      }
    }
    for (let i = 0; i < atoms.length; i++) {
      for (let j = i + 1; j < atoms.length; j++) {
        const d = Math.hypot(
          atoms[i].pos[0] - atoms[j].pos[0],
          atoms[i].pos[1] - atoms[j].pos[1],
          atoms[i].pos[2] - atoms[j].pos[2]
        );
        if (d < 0.92) bonds.push([i, j]);
      }
    }
    const lattice = buildMoleculeAssembly(atoms, bonds);
    stage.add(lattice);
    const probe = buildDigitalInstrument('COND S/m', 0x10b981);
    probe.position.set(2.4, 0, 0.6);
    probe.rotation.y = -0.4;
    stage.add(probe);

    const carriers = Array.from({ length: 18 }, () => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), createGlowMaterial(0xfacc15, 1.8));
      stage.add(e);
      return e;
    });

    return {
      group,
      updateParams(next) { params = { ...next }; },
      tick(_dt, elapsed) {
        const lat = Math.round(params.latticeType ?? 0);
        const temp = params.tempC ?? 25;
        const molten = lat === 0 && temp >= 801;
        const conducts = lat >= 2 || molten;
        for (let idx = 0; idx < 27; idx++) {
          const n = lattice.children[idx] as THREE.Mesh;
          const ix = Math.floor(idx / 9) - 1;
          const iy = Math.floor((idx % 9) / 3);
          const iz = (idx % 3) - 1;
          const jitter = molten ? Math.sin(elapsed * 6 + idx) * 0.18 : Math.sin(elapsed * 2 + idx) * 0.015;
          n.position.set(ix * 0.85 + jitter, 0.75 + iy * (lat === 2 ? 1.15 : 0.85) + jitter * 0.4, iz * 0.85);
          const mat = n.material as THREE.MeshPhysicalMaterial;
          if (lat === 1) mat.color.setHex(0xe2e8f0);
          else if (lat === 2) mat.color.setHex(0x475569);
          else if (lat === 3) mat.color.setHex(0xd97706);
          else mat.color.setHex((ix + iy + iz) % 2 === 0 ? 0xa855f7 : 0x22c55e);
        }
        carriers.forEach((c, idx) => {
          c.visible = conducts;
          c.position.set(((elapsed * 2.4 + idx * 0.4) % 3.0) - 1.5, 0.75 + (idx % 3) * 0.9, ((idx % 3) - 1) * 0.65);
        });
      },
    };
  }

  if (moduleId === 'C03') {
    const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.9, 20), createBrushedMetal(0x334155, 0.4, 0.8));
    steeringColumn.position.set(0, 0.45, 0);
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 12, 36), createBrushedMetal(0x0f172a, 0.5, 0.4));
    wheelRim.rotation.x = Math.PI / 2;
    wheelRim.position.y = 0.92;
    const bagMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.42, clearcoat: 0.2 });
    const bag = new THREE.Mesh(new THREE.SphereGeometry(1.05, 32, 24), bagMat);
    bag.position.set(0, 1.85, 0);
    const syringeBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.2, 24), createBorosilicateGlass(0xdbeafe, 0.35));
    syringeBarrel.rotation.z = Math.PI / 2;
    syringeBarrel.position.set(2.0, 1.1, 0);
    const plunger = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.25, 16), createBrushedMetal(0x475569, 0.4, 0.7));
    plunger.rotation.z = Math.PI / 2;
    plunger.position.set(2.4, 1.1, 0);
    const plungerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 10), createBrushedMetal(0xcbd5e1, 0.2, 0.9));
    plungerRod.rotation.z = Math.PI / 2;
    plungerRod.position.set(3.0, 1.1, 0);
    for (let sp = 0; sp < 3; sp++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 1.05), createBrushedMetal(0x475569, 0.4, 0.75));
      spoke.position.set(0, 0.9, 0);
      spoke.rotation.y = (sp / 3) * Math.PI * 2;
      stage.add(spoke);
    }
    stage.add(plunger, plungerRod);
    const gauge = buildDigitalInstrument('N₂ dm³', 0x38bdf8);
    gauge.position.set(-2.3, 0, 0.7);
    gauge.rotation.y = 0.4;
    stage.add(steeringColumn, wheelRim, bag, syringeBarrel, gauge);

    return {
      group,
      updateParams(next) { params = { ...next }; },
      tick(_dt, elapsed, sim) {
        const mass = params.massAzide ?? 40;
        const pur = params.purityPct ?? 75;
        const vol = ((mass * (pur / 100)) / 65) * 1.5 * 24;
        const s = THREE.MathUtils.clamp(vol / 66, 0.38, 1.55);
        bag.scale.set(s * (1 + Math.sin(elapsed * 4) * 0.02), s * 0.82, s);
        bagMat.color.setHex(sim.goalMet ? 0x34d399 : vol > 72 ? 0xf43f5e : 0xe2e8f0);
      },
    };
  }

  if (moduleId === 'C04') {
    const beaker = buildGraduatedBeaker(1.75, 2.5, 0x0284c7, 0.75);
    stage.add(beaker.group);
    const psu = buildDigitalInstrument('DC PSU (A)', 0xf59e0b);
    psu.position.set(-2.5, 0, 0.4);
    psu.rotation.y = 0.45;
    stage.add(psu);

    const anode = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.3, 0.55), createMetalMaterial(0xb45309, 0.3, 0.88));
    anode.position.set(-0.85, 1.55, 0);
    const cathodeCore = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.3, 0.55), createMetalMaterial(0x64748b, 0.3, 0.88));
    cathodeCore.position.set(0.85, 1.55, 0);
    const copperPlate = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.6, 0.6), createMetalMaterial(0xd97706, 0.22, 0.92));
    copperPlate.position.set(0.85, 1.15, 0);
    const clampL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.3), createGlowMaterial(0xef4444, 0.8));
    clampL.position.set(-0.85, 2.7, 0);
    const clampR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.3), createGlowMaterial(0x1e293b, 0.4));
    clampR.position.set(0.85, 2.7, 0);
    stage.add(anode, cathodeCore, copperPlate, clampL, clampR);

    const ions = Array.from({ length: 18 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), createGlowMaterial(i % 2 === 0 ? 0x38bdf8 : 0xfacc15, 1.4));
      stage.add(m);
      return m;
    });

    return {
      group,
      updateParams(next) { params = { ...next }; },
      tick(_dt, elapsed, sim) {
        const mode = Math.round(params.electrolyteMode ?? 0);
        const amps = params.currentA ?? 1.0;
        const cu = Number(sim.visualState.cuMass ?? 0);
        beaker.liquidMat.color.setHex(mode === 1 ? 0x0ea5e9 : mode === 2 ? 0x34d399 : 0x94a3b8);
        copperPlate.visible = mode === 1;
        copperPlate.scale.set(0.75 + Math.min(cu, 3) * 0.22, 1, 1);
        ions.forEach((ion, idx) => {
          const dir = idx % 2 === 0 ? 1 : -1;
          const speed = 0.35 + amps * 0.22;
          ion.position.set((((elapsed * speed * dir + idx * 0.23) % 1.45) + 1.45) % 1.45 - 0.72, 0.4 + (idx % 5) * 0.32, ((idx % 3) - 1) * 0.32);
        });
      },
    };
  }

  if (moduleId === 'C07') {
    // Authentic Retort Stand + Burette + LatheGeometry Erlenmeyer Flask + Stirrer Plate + pH Meter
    const stirPlate = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 1.8), createBrushedMetal(0x1e293b, 0.4, 0.6));
    stirPlate.position.set(0.35, 0.11, 0);
    const flask = buildErlenmeyerFlask(0.95, 0xe2e8f0, 0.55);
    flask.group.position.set(0.35, 0.22, 0);
    const burette = buildBuretteAssembly();
    burette.group.position.set(0, 0.2, 0);
    const phMeter = buildDigitalInstrument('pH PROBE', 0xec4899);
    phMeter.position.set(-2.3, 0, 0.6);
    phMeter.rotation.y = 0.45;
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), createGlowMaterial(0x38bdf8, 1.2));
    stage.add(stirPlate, flask.group, burette.group, phMeter, drop);

    return {
      group,
      updateParams(next) { params = { ...next }; },
      tick(_dt, elapsed, sim) {
        const ph = Number(sim.visualState.ph ?? 1.0);
        // Phenolphthalein stays colourless below pH 8.20 (including pH 7.00 equivalence)
        if (ph < 8.2) flask.liquidMat.color.setHex(0xe2e8f0);
        else if (ph <= 10.0) flask.liquidMat.color.setHex(0xf9a8d4);
        else flask.liquidMat.color.setHex(0xdb2777);
        const vol = Number(sim.visualState.vol ?? params.naohVol ?? 5);
        burette.meniscus.scale.y = Math.max(0.15, 1.0 - vol / 60);
        burette.valveHandle.rotation.z = Math.sin(elapsed * 2) * 0.15;
        const t = (elapsed * 1.8) % 1;
        drop.position.set(0.35, 1.9 - t * 0.9, 0);
      },
    };
  }

  if (moduleId === 'C08') {
    const trough = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.25, 2.4), createBorosilicateGlass(0xbae6fd, 0.26));
    trough.position.y = 0.65;
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(3.68, 0.85, 2.28),
      new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.48, roughness: 0.1 })
    );
    water.position.y = 0.48;
    const metalBall = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 18), createMetalMaterial(0xe2e8f0, 0.2, 0.95));
    const flameMat = createGlowMaterial(0xd946ef, 1.8);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.88, 18), flameMat);
    const halogenJar = buildGraduatedBeaker(0.6, 1.45, 0xfef08a, 0.8);
    halogenJar.group.position.set(2.55, 0, 0);
    const safetyShield = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.6, 0.08), createBorosilicateGlass(0xe0f2fe, 0.2));
    safetyShield.position.set(0, 0.9, 1.5);
    const dishLi = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.16, 18), createBrushedMetal(0xe2e8f0, 0.3, 0.7));
    dishLi.position.set(-2.5, 0.1, -0.6);
    const dishNa = dishLi.clone();
    dishNa.position.set(-2.5, 0.1, 0.2);
    const dishK = dishLi.clone();
    dishK.position.set(-2.5, 0.1, 1.0);
    const jar2 = buildGraduatedBeaker(0.5, 1.3, 0x7e22ce, 0.7);
    jar2.group.position.set(2.55, 0, -1.2);
    stage.add(trough, water, metalBall, flame, halogenJar.group, safetyShield, dishLi, dishNa, dishK, jar2.group);

    return {
      group,
      updateParams(next) { params = { ...next }; },
      tick(_dt, elapsed) {
        const m = Math.round(params.group1Metal ?? 0);
        const h = Math.round(params.halogenPair ?? 0);
        const spd = [1.5, 3.5, 6.5][m] ?? 2;
        const x = Math.sin(elapsed * spd) * 1.1;
        const z = Math.cos(elapsed * spd * 0.8) * 0.65;
        metalBall.position.set(x, 0.92, z);
        flame.visible = m >= 1;
        flameMat.color.setHex(m === 2 ? 0xd946ef : 0xfacc15);
        flameMat.emissive.setHex(m === 2 ? 0xc026d3 : 0xeab308);
        flame.position.set(x, 1.38 + Math.sin(elapsed * 14) * 0.08, z);
        halogenJar.liquidMat.color.setHex(h === 2 ? 0xd97706 : h === 1 ? 0x7e22ce : 0x94a3b8);
      },
    };
  }

  if (moduleId === 'C09') {
    const hullMat = createMetalMaterial(0x64748b, 0.45, 0.78);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.1, 1.5), hullMat);
    hull.position.y = 1.25;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.4, 4), hullMat);
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.x = Math.PI / 4;
    bow.position.set(2.4, 1.25, 0);
    const anodeMat = createMetalMaterial(0x94a3b8, 0.3, 0.85);
    const anode1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.2), anodeMat);
    anode1.position.set(-0.9, 1.0, 0.82);
    const anode2 = anode1.clone();
    anode2.position.set(0.9, 1.0, 0.82);
    const sea = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.6, 0.35, 36),
      new THREE.MeshPhysicalMaterial({ color: 0x0284c7, transparent: true, opacity: 0.45 })
    );
    sea.position.y = 0.25;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 1.15), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
    bridge.position.set(-1.1, 2.15, 0);
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.65, 16), createBrushedMetal(0xf59e0b, 0.4, 0.6));
    funnel.position.set(-1.25, 2.75, 0);
    const prop = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 8, 16), createBrushedMetal(0xd97706, 0.25, 0.9));
    prop.rotation.y = Math.PI / 2;
    prop.position.set(-2.0, 0.95, 0);
    const anode3 = anode1.clone();
    anode3.position.set(0, 1.0, -0.82);
    stage.add(bridge, funnel, prop, anode3);
    const alloyBlock = buildMoleculeAssembly(
      [
        { pos: [-2.4, 2.5, -0.5], color: 0x94a3b8, radius: 0.22 },
        { pos: [-1.8, 2.5, -0.5], color: 0x1e293b, radius: 0.16 },
        { pos: [-1.2, 2.5, -0.5], color: 0x94a3b8, radius: 0.22 },
      ],
      [[0, 1], [1, 2]]
    );
    stage.add(hull, bow, anode1, anode2, sea, alloyBlock);

    return {
      group,
      updateParams(next) { params = { ...next }; },
      tick(_dt, elapsed) {
        const anode = Math.round(params.anodeMetal ?? 0);
        hull.position.y = 1.25 + Math.sin(elapsed * 2) * 0.05;
        bow.position.y = hull.position.y;
        if (anode === 2) {
          hullMat.color.setHex(0x94a3b8);
          anodeMat.color.setHex(0xe2e8f0);
        } else if (anode === 0) {
          hullMat.color.setHex(0x9a3412);
          anodeMat.color.setHex(0xd97706);
        } else {
          hullMat.color.setHex(0x7c2d12);
          anodeMat.color.setHex(0x475569);
        }
      },
    };
  }

  if (moduleId === 'C10') {
    const tanks: ReturnType<typeof buildGraduatedBeaker>[] = [];
    for (let i = 0; i < 4; i++) {
      const b = buildGraduatedBeaker(0.55, 1.45, 0x78350f, 0.72);
      b.group.position.set(-2.1 + i * 1.4, 0, 0.3);
      stage.add(b.group);
      tanks.push(b);
      if (i < 3) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.35, 10), createBrushedMetal(0x94a3b8, 0.3, 0.8));
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(-1.4 + i * 1.4, 1.25, 0.3);
        stage.add(pipe);
      }
    }
    const ghgMol = buildMoleculeAssembly(
      [
        { pos: [0, 2.75, -0.4], color: 0x1e293b, radius: 0.28 },
        { pos: [-0.72, 2.75, -0.4], color: 0xef4444, radius: 0.22 },
        { pos: [0.72, 2.75, -0.4], color: 0xef4444, radius: 0.22 },
      ],
      [[0, 1], [0, 2]]
    );
    stage.add(ghgMol);

    return {
      group,
      updateParams(next) { params = { ...next }; },
      tick(_dt, elapsed, sim) {
        const safety = Number(sim.visualState.waterSafety ?? 20);
        const ghg = params.ghgIndex ?? 520;
        tanks.forEach((t, idx) => {
          if (idx === 0) t.liquidMat.color.setHex(0x78350f);
          else if (idx === 1) t.liquidMat.color.setHex(0x92400e);
          else if (idx === 2) t.liquidMat.color.setHex(safety > 60 ? 0x38bdf8 : 0xca8a04);
          else t.liquidMat.color.setHex(safety >= 95 ? 0x22d3ee : 0x64748b);
        });
        const vib = 0.03 + ((ghg - 280) / 320) * 0.16;
        ghgMol.children[1].position.x = -0.72 - Math.sin(elapsed * 14) * vib;
        ghgMol.children[2].position.x = 0.72 + Math.sin(elapsed * 14) * vib;
        ghgMol.rotation.y = elapsed * 0.7;
      },
    };
  }

  if (moduleId === 'C11') {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 3.6, 32, 1, true), createBorosilicateGlass(0xe2e8f0, 0.28));
    tower.position.set(-0.6, 1.9, 0);
    stage.add(tower);
    const trays: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.08, 28), new THREE.MeshStandardMaterial({ color: 0x475569 }));
      tray.position.set(-0.6, 0.55 + i * 0.56, 0);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 10), createBrushedMetal(0xcbd5e1, 0.25, 0.85));
      spout.rotation.z = Math.PI / 2;
      spout.position.set(0.55, 0.55 + i * 0.56, 0);
      stage.add(tray, spout);
      trays.push(tray);
    }
    const monomerGroup = buildMoleculeAssembly(
      Array.from({ length: 6 }, (_, i) => ({ pos: [2.0, 0.6 + i * 0.42, (i % 2) * 0.25] as [number, number, number], color: i % 2 === 0 ? 0x38bdf8 : 0x10b981, radius: 0.17 })),
      [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]]
    );
    const brFlask = buildErlenmeyerFlask(0.55, 0xf97316, 0.6);
    brFlask.group.position.set(2.0, 0, 1.4);
    stage.add(monomerGroup, brFlask.group);

    return {
      group,
      updateParams(next) { params = { ...next }; },
      tick(_dt, elapsed, sim) {
        const active = Math.round(params.trayHeight ?? 1) - 1;
        trays.forEach((tr, idx) => {
          const mat = tr.material as THREE.MeshStandardMaterial;
          const isAct = idx === active;
          mat.emissive.setHex(isAct ? 0xf59e0b : 0x000000);
          mat.emissiveIntensity = isAct ? 1.5 : 0;
        });
        brFlask.liquidMat.color.setHex(Number(sim.visualState.yieldPct ?? 0) >= 82 ? 0xe2e8f0 : 0xf97316);
        monomerGroup.rotation.y = elapsed * 1.1;
      },
    };
  }

  // C12: Chromatography Jar + Retort Clip + Bunsen Burner + Flame Test Wire
  const tank = buildGraduatedBeaker(1.0, 2.5, 0xe0f2fe, 0.18);
  tank.group.position.set(-1.3, 0, 0);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.3, 0.04), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 }));
  paper.position.set(-1.3, 1.4, 0);
  const frontLine = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.04, 0.06), createGlowMaterial(0x38bdf8, 1.2));
  const dyeSpot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 14), createGlowMaterial(0xf43f5e, 1.3));

  const burner = buildBunsenBurner();
  burner.group.position.set(1.5, 0, 0);
  const loopWire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 8), createBrushedMetal(0xe2e8f0, 0.2, 0.9));
  loopWire.rotation.z = Math.PI / 2.6;
  loopWire.position.set(2.2, 1.3, 0);
  const stand = buildRetortStand(3.0, 2.6);
  stand.position.set(-1.6, 0, -0.8);
  stage.add(tank.group, paper, frontLine, dyeSpot, burner.group, loopWire, stand);

  return {
    group,
    updateParams(next) { params = { ...next }; },
    tick(_dt, elapsed) {
      const f = params.solventFront ?? 2.5;
      const flameIdx = Math.round(params.flameSample ?? 0);
      const yBase = 0.35;
      frontLine.position.set(-1.3, yBase + (f / 10) * 1.9, 0.03);
      dyeSpot.position.set(-1.3, yBase + ((f * 0.72) / 10) * 1.9, 0.04);
      const colors = [0xfacc15, 0xef4444, 0xc084fc, 0x10b981];
      const col = colors[flameIdx] ?? 0xfacc15;
      burner.flameMat.color.setHex(col);
      burner.flameMat.emissive.setHex(col);
      burner.outerFlame.scale.y = 0.95 + Math.sin(elapsed * 16) * 0.12;
    },
  };
}
