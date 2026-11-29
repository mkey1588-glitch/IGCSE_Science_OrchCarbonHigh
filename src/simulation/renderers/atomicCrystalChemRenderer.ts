import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlassMaterial, createGlowMaterial, createMetalMaterial, createStudioPedestal } from './labUtils';
import { SimulationOutput } from '../../types/science';

export function buildAtomicCrystalChemScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(createStudioPedestal(0x38bdf8));

  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  // Module-specific interactive 3D builds
  if (moduleId === 'C02') {
    // 3D Lattice nodes + electrons/ions
    const nodes: THREE.Mesh[] = [];
    const bonds: THREE.Mesh[] = [];
    for (let x = -1; x <= 1; x++) {
      for (let y = 0; y <= 2; y++) {
        for (let z = -1; z <= 1; z++) {
          const atom = new THREE.Mesh(
            new THREE.SphereGeometry(0.2, 16, 16),
            new THREE.MeshStandardMaterial({ color: (x + y + z) % 2 === 0 ? 0x38bdf8 : 0x10b981, roughness: 0.25, metalness: 0.4 })
          );
          atom.position.set(x * 0.9, 0.75 + y * 0.9, z * 0.9);
          stage.add(atom);
          nodes.push(atom);
        }
      }
    }
    const carriers = Array.from({ length: 18 }, () => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), createGlowMaterial(0xfacc15, 1.8));
      stage.add(e);
      return e;
    });
    void bonds;
    return {
      group,
      updateParams(next) {
        params = { ...next };
      },
      tick(_dt, elapsed) {
        const lat = Math.round(params.latticeType ?? 0);
        const temp = params.tempC ?? 25;
        const molten = lat === 0 && temp >= 801;
        const conducts = lat >= 2 || molten;
        nodes.forEach((n, idx) => {
          const ix = (idx % 3) - 1;
          const iy = Math.floor((idx % 9) / 3);
          const iz = Math.floor(idx / 9) - 1;
          const jitter = molten ? Math.sin(elapsed * 6 + idx) * 0.22 : Math.sin(elapsed * 2 + idx) * 0.02;
          const yScale = lat === 2 ? 1.25 : 0.9;
          n.position.set(ix * 0.9 + jitter, 0.75 + iy * yScale + jitter * 0.5, iz * 0.9);
          const mat = n.material as THREE.MeshStandardMaterial;
          if (lat === 1) mat.color.setHex(0xe2e8f0);
          else if (lat === 2) mat.color.setHex(0x475569);
          else if (lat === 3) mat.color.setHex(0xd97706);
          else mat.color.setHex((ix + iy + iz) % 2 === 0 ? 0xa855f7 : 0x22c55e);
        });
        carriers.forEach((c, idx) => {
          c.visible = conducts;
          const lane = (idx % 3) - 1;
          c.position.set(
            ((elapsed * 2.4 + idx * 0.4) % 3.2) - 1.6,
            0.75 + (idx % 3) * 0.95,
            lane * 0.7
          );
        });
      },
    };
  }

  if (moduleId === 'C03') {
    // Airbag Cushion + Gas Syringe + NaN3 Powder Dish
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.1 });
    const bag = new THREE.Mesh(new THREE.SphereGeometry(1.1, 32, 24), bagMat);
    bag.position.set(0, 1.9, 0);
    stage.add(bag);

    const canister = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.5, 0.7, 24),
      createMetalMaterial(0x475569, 0.3, 0.85)
    );
    canister.position.set(0, 0.4, 0);
    stage.add(canister);

    return {
      group,
      updateParams(next) {
        params = { ...next };
      },
      tick(_dt, elapsed, sim) {
        const mass = params.massAzide ?? 40;
        const pur = params.purityPct ?? 75;
        const vol = ((mass * (pur / 100)) / 65) * 1.5 * 24;
        const s = THREE.MathUtils.clamp(vol / 66, 0.35, 1.65);
        bag.scale.set(s * (1 + Math.sin(elapsed * 4) * 0.02), s * 0.85, s);
        bagMat.color.setHex(sim.goalMet ? 0x34d399 : vol > 72 ? 0xf43f5e : 0xe2e8f0);
      },
    };
  }

  if (moduleId === 'C04') {
    // Electrolytic Beaker + Anode/Cathode + Copper Coating + Migrating Ions
    const beaker = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 2.5, 32, 1, true), createGlassMaterial(0xbfdbfe, 0.25));
    beaker.position.y = 1.3;
    stage.add(beaker);
    const liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(1.74, 1.74, 1.9, 32),
      new THREE.MeshPhysicalMaterial({ color: 0x0284c7, transparent: true, opacity: 0.45, roughness: 0.1 })
    );
    liquid.position.y = 1.0;
    stage.add(liquid);

    const anode = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 0.5), createMetalMaterial(0xb45309, 0.35, 0.85));
    anode.position.set(-0.85, 1.6, 0);
    stage.add(anode);

    const cathodeCore = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 0.5), createMetalMaterial(0x64748b, 0.35, 0.85));
    cathodeCore.position.set(0.85, 1.6, 0);
    stage.add(cathodeCore);

    const copperPlateMat = createMetalMaterial(0xd97706, 0.25, 0.9);
    const copperPlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.5, 0.56), copperPlateMat);
    copperPlate.position.set(0.85, 1.25, 0);
    stage.add(copperPlate);

    const ions = Array.from({ length: 18 }, (_, i) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 12, 12),
        createGlowMaterial(i % 2 === 0 ? 0x38bdf8 : 0xfacc15, 1.4)
      );
      stage.add(m);
      return m;
    });

    return {
      group,
      updateParams(next) {
        params = { ...next };
      },
      tick(_dt, elapsed, sim) {
        const mode = Math.round(params.electrolyteMode ?? 0);
        const amps = params.currentA ?? 1.0;
        const cu = Number(sim.visualState.cuMass ?? 0);
        (liquid.material as THREE.MeshPhysicalMaterial).color.setHex(mode === 1 ? 0x0ea5e9 : mode === 2 ? 0x34d399 : 0x94a3b8);
        copperPlate.visible = mode === 1;
        copperPlate.scale.set(0.75 + Math.min(cu, 3) * 0.22, 1, 1);
        ions.forEach((ion, idx) => {
          const dir = idx % 2 === 0 ? 1 : -1;
          const speed = 0.35 + amps * 0.22;
          ion.position.set(
            ((((elapsed * speed * dir + idx * 0.23) % 1.5) + 1.5) % 1.5) - 0.75,
            0.4 + (idx % 5) * 0.32,
            ((idx % 3) - 1) * 0.32
          );
        });
      },
    };
  }

  if (moduleId === 'C07') {
    // Titration Burette + Conical Flask + Indicator Colour Shift
    const flask = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.8, 32, 1, true), createGlassMaterial(0xe0f2fe, 0.28));
    flask.position.y = 0.95;
    stage.add(flask);

    const liqMat = new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.7, roughness: 0.15 });
    const liq = new THREE.Mesh(new THREE.ConeGeometry(1.12, 0.95, 32), liqMat);
    liq.position.y = 0.55;
    stage.add(liq);

    const burette = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.4, 20), createGlassMaterial(0xf8fafc, 0.35));
    burette.position.set(0, 3.1, 0);
    stage.add(burette);

    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), createGlowMaterial(0x38bdf8, 1.2));
    stage.add(drop);

    return {
      group,
      updateParams(next) {
        params = { ...next };
      },
      tick(_dt, elapsed, sim) {
        const ph = Number(sim.visualState.ph ?? 2);
        if (ph < 6.4) liqMat.color.setHex(0xe2e8f0);
        else if (ph <= 7.6) liqMat.color.setHex(0xf9a8d4);
        else liqMat.color.setHex(0xdb2777);
        const t = (elapsed * 1.8) % 1;
        drop.position.set(0, 1.9 - t * 1.1, 0);
      },
    };
  }

  if (moduleId === 'C08') {
    // Alkali Metal Water Trough + Fizzing Metal + Coloured Flame
    const trough = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.2, 2.4), createGlassMaterial(0xbae6fd, 0.24));
    trough.position.y = 0.65;
    stage.add(trough);
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(3.68, 0.85, 2.28),
      new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.45, roughness: 0.12 })
    );
    water.position.y = 0.48;
    stage.add(water);
    const metalBall = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 18), createMetalMaterial(0xe2e8f0, 0.2, 0.95));
    stage.add(metalBall);
    const flameMat = createGlowMaterial(0xd946ef, 1.8);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 16), flameMat);
    stage.add(flame);
    const halogenJar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.3, 24), createGlassMaterial(0xfef08a, 0.35));
    halogenJar.position.set(2.5, 0.7, 0);
    stage.add(halogenJar);

    return {
      group,
      updateParams(next) {
        params = { ...next };
      },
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
        flame.position.set(x, 1.35 + Math.sin(elapsed * 14) * 0.08, z);
        (halogenJar.material as THREE.MeshPhysicalMaterial).color.setHex(h === 2 ? 0xd97706 : h === 1 ? 0x7e22ce : 0x94a3b8);
      },
    };
  }

  if (moduleId === 'C09') {
    // Ferry Steel Hull + Bolted Sacrificial Anode Blocks + Seawater
    const hullMat = createMetalMaterial(0x64748b, 0.45, 0.75);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.1, 1.5), hullMat);
    hull.position.y = 1.25;
    stage.add(hull);
    const anodeMat = createMetalMaterial(0x94a3b8, 0.3, 0.85);
    const anode1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.2), anodeMat);
    anode1.position.set(-0.9, 1.0, 0.82);
    const anode2 = anode1.clone();
    anode2.position.set(0.9, 1.0, 0.82);
    stage.add(anode1, anode2);
    const sea = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.6, 0.25, 32),
      new THREE.MeshPhysicalMaterial({ color: 0x0284c7, transparent: true, opacity: 0.42 })
    );
    sea.position.y = 0.35;
    stage.add(sea);

    return {
      group,
      updateParams(next) {
        params = { ...next };
      },
      tick(_dt, elapsed) {
        const anode = Math.round(params.anodeMetal ?? 0);
        hull.position.y = 1.25 + Math.sin(elapsed * 2) * 0.05;
        if (anode === 2) {
          hullMat.color.setHex(0x94a3b8);
          anodeMat.color.setHex(0xe2e8f0);
          anode1.scale.setScalar(0.85 + Math.sin(elapsed * 3) * 0.05);
        } else if (anode === 0) {
          hullMat.color.setHex(0x9a3412); // Rusting copper-coupled iron
          anodeMat.color.setHex(0xd97706);
        } else {
          hullMat.color.setHex(0x7c2d12);
          anodeMat.color.setHex(0x475569);
        }
      },
    };
  }

  if (moduleId === 'C10') {
    // 4-Stage Water Treatment Cascade + Vibrating CO2/CH4 Molecules
    const tanks: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 1.3, 24),
        new THREE.MeshPhysicalMaterial({ color: 0x78350f, transparent: true, opacity: 0.65 })
      );
      tank.position.set(-2.1 + i * 1.4, 0.75, 0);
      stage.add(tank);
      tanks.push(tank);
    }
    const ghgMol = new THREE.Group();
    ghgMol.position.set(0, 2.7, 0);
    const cAtom = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), createMetalMaterial(0x1e293b, 0.3, 0.4));
    const o1 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), createGlowMaterial(0xef4444, 0.8));
    o1.position.x = -0.62;
    const o2 = o1.clone();
    o2.position.x = 0.62;
    ghgMol.add(cAtom, o1, o2);
    stage.add(ghgMol);

    return {
      group,
      updateParams(next) {
        params = { ...next };
      },
      tick(_dt, elapsed, sim) {
        const safety = Number(sim.visualState.waterSafety ?? 20);
        const ghg = params.ghgIndex ?? 520;
        tanks.forEach((t, idx) => {
          const mat = t.material as THREE.MeshPhysicalMaterial;
          if (idx === 0) mat.color.setHex(0x78350f);
          else if (idx === 1) mat.color.setHex(0x92400e);
          else if (idx === 2) mat.color.setHex(safety > 60 ? 0x38bdf8 : 0xca8a04);
          else mat.color.setHex(safety >= 95 ? 0x22d3ee : 0x64748b);
        });
        const vib = 0.04 + ((ghg - 280) / 320) * 0.16;
        ghgMol.children[1].position.x = -0.62 - Math.sin(elapsed * 14) * vib;
        ghgMol.children[2].position.x = 0.62 + Math.sin(elapsed * 14) * vib;
        ghgMol.rotation.y = elapsed * 0.8;
      },
    };
  }

  if (moduleId === 'C11') {
    // Fractional Distillation Column + Highlighted Draw-Off Tray + Polymer Chain
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 3.6, 28, 1, true), createGlassMaterial(0xe2e8f0, 0.25));
    tower.position.y = 1.9;
    stage.add(tower);
    const trays: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const tray = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 0.92, 0.08, 24),
        new THREE.MeshStandardMaterial({ color: 0x475569, emissive: 0x000000 })
      );
      tray.position.y = 0.55 + i * 0.56;
      stage.add(tray);
      trays.push(tray);
    }
    const monomerGroup = new THREE.Group();
    monomerGroup.position.set(2.1, 1.5, 0);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), createGlowMaterial(i % 2 === 0 ? 0x38bdf8 : 0x10b981, 0.9));
      m.position.y = i * 0.38 - 0.8;
      monomerGroup.add(m);
    }
    stage.add(monomerGroup);

    return {
      group,
      updateParams(next) {
        params = { ...next };
      },
      tick(_dt, elapsed) {
        const active = Math.round(params.trayHeight ?? 1) - 1;
        trays.forEach((tr, idx) => {
          const mat = tr.material as THREE.MeshStandardMaterial;
          const isAct = idx === active;
          mat.emissive.setHex(isAct ? 0xf59e0b : 0x000000);
          mat.emissiveIntensity = isAct ? 1.5 : 0;
        });
        monomerGroup.rotation.y = elapsed * 1.2;
      },
    };
  }

  // C12: Paper Chromatography Strip + Bunsen Burner Coloured Flame
  const paper = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 2.7, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 })
  );
  paper.position.set(-1.1, 1.6, 0);
  stage.add(paper);
  const frontLine = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.04, 0.06), createGlowMaterial(0x38bdf8, 1.2));
  const dyeSpot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 14), createGlowMaterial(0xf43f5e, 1.3));
  stage.add(frontLine, dyeSpot);

  const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.0, 20), createMetalMaterial(0x475569, 0.3, 0.8));
  burner.position.set(1.4, 0.5, 0);
  stage.add(burner);
  const bunsenMat = createGlowMaterial(0x2dd4bf, 1.9);
  const bunsenFlame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.15, 18), bunsenMat);
  bunsenFlame.position.set(1.4, 1.55, 0);
  stage.add(bunsenFlame);

  return {
    group,
    updateParams(next) {
      params = { ...next };
    },
    tick(_dt, elapsed) {
      const f = params.solventFront ?? 2.5;
      const flameIdx = Math.round(params.flameSample ?? 0);
      const yBase = 0.45;
      frontLine.position.set(-1.1, yBase + (f / 10) * 2.2, 0.03);
      dyeSpot.position.set(-1.1, yBase + ((f * 0.72) / 10) * 2.2, 0.04);
      const colors = [0xfacc15, 0xef4444, 0xc084fc, 0x10b981];
      const col = colors[flameIdx] ?? 0xfacc15;
      bunsenMat.color.setHex(col);
      bunsenMat.emissive.setHex(col);
      bunsenFlame.scale.y = 0.95 + Math.sin(elapsed * 16) * 0.12;
    },
  };
}
