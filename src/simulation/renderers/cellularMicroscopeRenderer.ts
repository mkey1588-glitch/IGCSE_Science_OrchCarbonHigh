import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlassMaterial, createGlowMaterial, createMetalMaterial, createStudioPedestal } from './labUtils';
import { SimulationOutput } from '../../types/science';

export function buildCellularMicroscopeScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(createStudioPedestal(0x10b981));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  if (moduleId === 'B01') {
    // Rotating specimen turntable + holographic DNA helices
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 24), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 }));
    body.scale.set(1.3, 0.65, 1.0);
    body.position.y = 1.1;
    stage.add(body);
    const legs: THREE.Mesh[] = [];
    for (let i = 0; i < 10; i++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.9, 8), createMetalMaterial(0xea580c, 0.5, 0.2));
      const side = i % 2 === 0 ? 1 : -1;
      leg.position.set(((Math.floor(i / 2) - 2) * 0.35), 0.75, side * 0.82);
      leg.rotation.x = side * 0.65;
      stage.add(leg);
      legs.push(leg);
    }
    const dnaHalo = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.05, 10, 48), createGlowMaterial(0x10b981, 1.3));
    dnaHalo.rotation.x = Math.PI / 2;
    dnaHalo.position.y = 1.9;
    stage.add(dnaHalo);
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const cls = Math.round(params.specimenClass ?? 0);
        const dna = params.dnaMatchPct ?? 50;
        stage.rotation.y = elapsed * 0.55;
        (body.material as THREE.MeshStandardMaterial).color.setHex([0x78350f, 0xeab308, 0xf97316, 0x16a34a][cls] ?? 0xf97316);
        legs.forEach((l, idx) => {
          if (cls === 3) l.visible = false;
          else if (cls === 1) l.visible = idx < 6;
          else if (cls === 0) l.visible = idx < 8;
          else l.visible = true;
        });
        dnaHalo.scale.setScalar(0.7 + (dna / 100) * 0.5);
      },
    };
  }

  if (moduleId === 'B02') {
    // 3D Cutaway Cell with Wall, Nucleus, Chloroplasts, Mitochondria & Vacuole
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.9, 2.1), new THREE.MeshPhysicalMaterial({ color: 0x22c55e, transparent: true, opacity: 0.28 }));
    wall.position.y = 1.35;
    stage.add(wall);
    const nucleus = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 20), createGlowMaterial(0x8b5cf6, 0.9));
    nucleus.position.set(-0.6, 1.4, 0.2);
    stage.add(nucleus);
    const vacuole = new THREE.Mesh(new THREE.SphereGeometry(0.65, 24, 24), createGlassMaterial(0x38bdf8, 0.45));
    vacuole.scale.set(1.2, 0.85, 0.9);
    vacuole.position.set(0.35, 1.35, -0.1);
    stage.add(vacuole);
    const chloroplasts = Array.from({ length: 6 }, (_, i) => {
      const ch = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), createGlowMaterial(0x10b981, 1.1));
      ch.scale.set(1.5, 0.7, 0.8);
      ch.position.set(Math.cos(i * 1.1) * 0.85, 0.9 + (i % 2) * 0.8, Math.sin(i * 1.1) * 0.65);
      stage.add(ch);
      return ch;
    });
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const type = Math.round(params.cellType ?? 0);
        const zoom = params.objectiveZoom ?? 200;
        const s = 0.65 + (zoom / 1500) * 0.7;
        stage.scale.setScalar(s);
        stage.rotation.y = elapsed * 0.35;
        wall.visible = type !== 0;
        vacuole.visible = type === 1;
        nucleus.visible = type !== 2;
        chloroplasts.forEach((c) => (c.visible = type === 1));
      },
    };
  }

  if (moduleId === 'B03') {
    // Osmosis Plant Cell Wall + Turgid/Plasmolysed Protoplast + ATP Pump Arrows
    const cellWall = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.0, 2.2), createGlassMaterial(0x4ade80, 0.32));
    cellWall.position.y = 1.4;
    stage.add(cellWall);
    const protoplast = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 28, 28),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.45, transparent: true, opacity: 0.82 })
    );
    protoplast.position.y = 1.4;
    stage.add(protoplast);
    const waterMols = Array.from({ length: 16 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), createGlowMaterial(0x38bdf8, 1.4));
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
    // 3D DNA Double Helix + Food-Test Tube Rack
    const helix = new THREE.Group();
    helix.position.set(-1.2, 0.5, 0);
    for (let i = 0; i < 12; i++) {
      const y = i * 0.24;
      const a = i * 0.55;
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), createGlowMaterial(i % 2 === 0 ? 0x38bdf8 : 0xfacc15, 1.0));
      b1.position.set(Math.cos(a) * 0.55, y, Math.sin(a) * 0.55);
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), createGlowMaterial(i % 2 === 0 ? 0xf43f5e : 0x10b981, 1.0));
      b2.position.set(-Math.cos(a) * 0.55, y, -Math.sin(a) * 0.55);
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 8), createMetalMaterial(0xe2e8f0, 0.3, 0.6));
      rung.position.y = y;
      rung.rotation.z = Math.PI / 2;
      rung.rotation.y = -a;
      helix.add(b1, b2, rung);
    }
    stage.add(helix);

    const tubeMat = new THREE.MeshPhysicalMaterial({ color: 0x0284c7, transparent: true, opacity: 0.75 });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.9, 24), tubeMat);
    tube.position.set(1.2, 1.25, 0);
    stage.add(tube);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        helix.rotation.y = elapsed * 0.9;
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
    // 3D Enzyme Active-Site Pacman + Complementary Substrate + Denaturation Unfolding
    const enzymeMat = createGlowMaterial(0x10b981, 0.8);
    const enzyme = new THREE.Mesh(new THREE.SphereGeometry(1.05, 32, 24, 0, Math.PI * 1.65), enzymeMat);
    enzyme.position.set(-0.6, 1.5, 0);
    stage.add(enzyme);

    const substrate = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 16), createGlowMaterial(0xf59e0b, 1.2));
    substrate.rotation.z = Math.PI / 2;
    stage.add(substrate);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const denat = Boolean(sim.visualState.denatured);
        const rate = Number(sim.visualState.rate ?? 20);
        if (denat) {
          enzymeMat.color.setHex(0xf43f5e);
          enzymeMat.emissive.setHex(0xe11d48);
          enzyme.scale.set(1.45, 0.65, 1.25);
          enzyme.rotation.z = Math.sin(elapsed * 8) * 0.25;
          substrate.position.set(1.4, 1.5 + Math.sin(elapsed * 5) * 0.35, 0.4);
        } else {
          enzymeMat.color.setHex(0x10b981);
          enzymeMat.emissive.setHex(0x059669);
          enzyme.scale.setScalar(1);
          enzyme.rotation.z = 0;
          const cycle = (elapsed * (0.5 + rate / 50)) % 2;
          substrate.position.set(1.3 - Math.abs(cycle - 1) * 1.4, 1.5, 0);
        }
      },
    };
  }

  if (moduleId === 'B15') {
    // Petri Dish Agar Plate + Antibiotic Disc + Expanding Clear Zone of Inhibition
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.35, 36), createGlassMaterial(0xdbeafe, 0.3));
    dish.position.y = 0.25;
    stage.add(dish);
    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.14, 36), new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.7 }));
    lawn.position.y = 0.36;
    stage.add(lawn);
    const clearZone = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.16, 36), createGlowMaterial(0x0ea5e9, 0.55));
    clearZone.position.y = 0.37;
    stage.add(clearZone);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 24), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    disc.position.y = 0.41;
    stage.add(disc);
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, _elapsed, sim) {
        const cleared = Number(sim.visualState.cleared ?? 10);
        const s = 0.5 + (cleared / 100) * 4.2;
        clearZone.scale.set(s, 1, s);
      },
    };
  }

  // B20: Industrial Fermenter Cutaway + Spinning Impeller + Plasmid Ring
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 3.0, 32, 1, true), createGlassMaterial(0xbfdbfe, 0.25));
  tank.position.y = 1.6;
  stage.add(tank);
  const brothMat = new THREE.MeshPhysicalMaterial({ color: 0x10b981, transparent: true, opacity: 0.42 });
  const broth = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 2.2, 32), brothMat);
  broth.position.y = 1.25;
  stage.add(broth);
  const impeller = new THREE.Group();
  impeller.position.y = 1.2;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 12), createMetalMaterial(0xcbd5e1, 0.2, 0.9));
  shaft.position.y = 0.5;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 0.25), createMetalMaterial(0x94a3b8, 0.3, 0.85));
  impeller.add(shaft, blade);
  stage.add(impeller);

  const plasmid = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.09, 12, 36), createGlowMaterial(0xf59e0b, 1.4));
  plasmid.position.set(2.3, 1.8, 0);
  stage.add(plasmid);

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
