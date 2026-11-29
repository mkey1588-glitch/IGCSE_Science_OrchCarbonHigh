import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlowMaterial } from './labUtils';
import {
  buildDigitalInstrument,
  buildErlenmeyerFlask,
  buildGraduatedBeaker,
  buildLabBenchPedestal,
  buildMoleculeAssembly,
  buildRetortStand,
} from '../../graphics/apparatusBuilders';
import { createBorosilicateGlass, createBrushedMetal, createOrganicTissue } from '../../graphics/pbrMaterials';
import { SimulationOutput } from '../../types/science';

export function buildBotanyEcologyScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(buildLabBenchPedestal(0x10b981));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  if (moduleId === 'B06') {
    const beaker = buildGraduatedBeaker(1.1, 2.2, 0x38bdf8, 0.8);
    beaker.group.position.set(-1.1, 0, 0);
    const funnel = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.0, 24, 1, true), createBorosilicateGlass(0xe0f2fe, 0.3));
    funnel.position.set(-1.1, 0.65, 0);
    const testTube = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.2, 20), createBorosilicateGlass(0xe0f2fe, 0.35));
    testTube.position.set(-1.1, 1.75, 0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.1, 12), createOrganicTissue(0x16a34a, 0.25));
    stem.position.set(-1.1, 0.6, 0);
    const ruler = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 0.35), createBrushedMetal(0x475569, 0.4, 0.7));
    ruler.position.set(0.7, 0.04, 0);
    stage.add(beaker.group, funnel, testTube, stem, ruler);

    const lamp = new THREE.Group();
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.12, 18), createBrushedMetal(0x1e293b, 0.4, 0.7));
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.4, 12), createBrushedMetal(0xcbd5e1, 0.2, 0.9));
    neck.position.y = 0.7;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 20), createGlowMaterial(0xfef08a, 2.0));
    bulb.position.set(-0.22, 1.35, 0);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.6, 20), createBrushedMetal(0x334155, 0.35, 0.8));
    hood.rotation.z = -Math.PI / 2;
    hood.position.set(0.05, 1.35, 0);
    lamp.add(stand, neck, bulb, hood);
    lamp.position.set(1.8, 0.08, 0);
    stage.add(lamp);

    const bubbles = Array.from({ length: 14 }, (_, i) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), createGlowMaterial(0x38bdf8, 1.3));
      b.position.set(-1.1 + Math.sin(i) * 0.12, 0.5 + i * 0.14, Math.cos(i) * 0.12);
      stage.add(b);
      return b;
    });

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const d = params.lampDistCm ?? 50;
        const rate = Number(sim.visualState.bubbles ?? 10);
        lamp.position.x = -0.1 + (d / 60) * 2.9;
        bubbles.forEach((b, idx) => {
          b.position.y = ((elapsed * (0.4 + rate * 0.04) + idx * 0.18) % 1.85) + 0.45;
        });
      },
    };
  }

  if (moduleId === 'B08') {
    const stand = buildRetortStand(2.8, 1.7);
    stand.position.set(-1.3, 0, -0.4);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.2, 18), createBorosilicateGlass(0xe0f2fe, 0.35));
    tube.rotation.z = Math.PI / 2;
    tube.position.set(0.2, 0.85, 0);
    const reservoir = buildErlenmeyerFlask(0.55, 0x38bdf8, 0.7);
    reservoir.group.position.set(0.6, 0.9, 0);
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), createGlowMaterial(0xf59e0b, 1.5));
    const shoot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.7, 12), createOrganicTissue(0x15803d, 0.2));
    shoot.position.set(-1.3, 1.7, 0);
    const leaves = Array.from({ length: 5 }, (_, i) => {
      const lf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), createOrganicTissue(0x22c55e, 0.25));
      const a = (i / 5) * Math.PI * 2;
      lf.position.set(-1.3 + Math.cos(a) * 0.42, 2.35 + (i % 2) * 0.28, Math.sin(a) * 0.42);
      stage.add(lf);
      return lf;
    });
    const fanBase = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 1.4, 14), createBrushedMetal(0x334155, 0.4, 0.7));
    fanBase.position.set(2.3, 0.7, 0);
    const fan = new THREE.Group();
    fan.position.set(2.3, 2.1, 0);
    const cage = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.04, 8, 28), createBrushedMetal(0xcbd5e1, 0.2, 0.9));
    cage.rotation.y = Math.PI / 2;
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.22), createBrushedMetal(0x38bdf8, 0.3, 0.6));
    const blade2 = blade1.clone();
    blade2.rotation.x = Math.PI / 2;
    fan.add(blade1, blade2);
    stage.add(stand, tube, reservoir.group, bubble, shoot, fanBase, cage, fan);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const wind = params.windSpeed ?? 0;
        const rate = Number(sim.visualState.rate ?? 1);
        fan.rotation.x = elapsed * (0.5 + wind * 1.4);
        bubble.position.set(1.6 - ((elapsed * rate * 0.18) % 2.6), 0.85, 0);
        leaves.forEach((l) => l.scale.setScalar(rate > 6.5 ? 0.78 : 1.0));
      },
    };
  }

  if (moduleId === 'B16') {
    const receptacle = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.3, 0.4, 18), createOrganicTissue(0x16a34a, 0.2));
    receptacle.position.set(-0.9, 0.25, 0);
    const ovary = new THREE.Mesh(new THREE.SphereGeometry(0.72, 24, 24), createBorosilicateGlass(0x22c55e, 0.45));
    ovary.position.set(-0.9, 0.95, 0);
    const ovule = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), createGlowMaterial(0xfbbf24, 0.9));
    ovule.position.set(-0.9, 0.9, 0);
    const style = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.5, 18), createBorosilicateGlass(0x4ade80, 0.4));
    style.position.set(-0.9, 2.05, 0);
    const pollenTube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.65, 10), createGlowMaterial(0xfacc15, 1.5));
    pollenTube.position.set(-0.9, 2.05, 0);
    stage.add(receptacle, ovary, ovule, style, pollenTube);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), createOrganicTissue(0xfb7185, 0.3));
      petal.scale.set(1.2, 0.22, 0.7);
      petal.position.set(-0.9 + Math.cos(a) * 0.95, 0.55, Math.sin(a) * 0.95);
      petal.rotation.y = -a;
      petal.rotation.z = 0.4;
      stage.add(petal);
    }

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.48, 0.8, 20), new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.75 }));
    pot.position.set(1.5, 0.4, 0);
    const sprout = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.3, 16), createOrganicTissue(0x10b981, 0.45));
    sprout.position.set(1.5, 1.2, 0);
    stage.add(pot, sprout);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const germ = Number(sim.visualState.germ ?? 15) / 100;
        pollenTube.scale.y = 0.2 + germ * 0.85;
        pollenTube.position.y = 2.75 - pollenTube.scale.y * 0.82;
        sprout.scale.set(0.5 + germ * 0.7, 0.3 + germ * 1.1, 0.5 + germ * 0.7);
        sprout.rotation.z = Math.sin(elapsed * 2) * 0.06;
      },
    };
  }

  if (moduleId === 'B19') {
    const tiers: THREE.Mesh[] = [];
    const colors = [0x10b981, 0x38bdf8, 0xf59e0b, 0xf43f5e];
    for (let i = 0; i < 4; i++) {
      const w = 3.2 - i * 0.72;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, 0.48, w), createOrganicTissue(colors[i], 0.45));
      box.position.y = 0.4 + i * 0.62;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.08, w + 0.06), createBrushedMetal(0xcbd5e1, 0.3, 0.8));
      trim.position.y = 0.16 + i * 0.62;
      stage.add(box, trim);
      tiers.push(box);
    }
    const nMol = buildMoleculeAssembly(
      [
        { pos: [0, 0, 0], color: 0xa855f7, radius: 0.18 },
        { pos: [0.35, 0.2, 0], color: 0xef4444, radius: 0.14 },
        { pos: [-0.35, 0.2, 0], color: 0xef4444, radius: 0.14 },
        { pos: [0, -0.35, 0], color: 0xef4444, radius: 0.14 },
      ],
      [[0, 1], [0, 2], [0, 3]]
    );
    stage.add(nMol);
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const t4 = Number(sim.visualState.trophic4 ?? 15);
        tiers[3].scale.setScalar(THREE.MathUtils.clamp(t4 / 45, 0.35, 1.25));
        nMol.position.set(Math.cos(elapsed * 1.6) * 2.3, 1.6 + Math.sin(elapsed * 2.5) * 0.5, Math.sin(elapsed * 1.6) * 2.3);
        nMol.rotation.y = elapsed;
      },
    };
  }

  // B21: River Catchment Diorama with Reed Buffer Bank, Algal Mat & Fish Recovery
  const river = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.6, 2.8), createBorosilicateGlass(0x0284c7, 0.55));
  river.position.y = 0.42;
  const bank = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.72, 0.8), new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.85 }));
  bank.position.set(0, 0.42, -1.75);
  const reeds = Array.from({ length: 10 }, (_, i) => {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.1, 8), createOrganicTissue(0x22c55e, 0.25));
    r.position.set(-1.9 + i * 0.42, 0.95, -1.45);
    stage.add(r);
    return r;
  });
  const algaeMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, transparent: true, opacity: 0.85, roughness: 0.8 });
  const algae = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.1, 2.75), algaeMat);
  algae.position.y = 0.75;
  const doProbe = buildDigitalInstrument('DO mg/L', 0x38bdf8);
  doProbe.position.set(2.5, 0, 1.2);
  doProbe.rotation.y = -0.5;
  const fish = Array.from({ length: 6 }, () => {
    const fg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), createOrganicTissue(0x38bdf8, 0.5));
    body.scale.set(1.6, 0.7, 0.6);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 6), createGlowMaterial(0x0ea5e9, 0.8));
    tail.rotation.z = -Math.PI / 2;
    tail.position.x = -0.26;
    fg.add(body, tail);
    stage.add(fg);
    return fg;
  });
  stage.add(river, bank, algae, doProbe);

  return {
    group,
    updateParams(n) { params = { ...n }; },
    tick(_dt, elapsed, sim) {
      const doMg = Number(sim.visualState.doMgL ?? 3);
      const nit = params.nitrateRunoff ?? 90;
      const reedPct = params.reedBufferPct ?? 10;
      algaeMat.opacity = THREE.MathUtils.clamp((nit / 100) * 0.85, 0.05, 0.88);
      (river.material as THREE.MeshPhysicalMaterial).color.setHex(doMg >= 8.0 ? 0x0ea5e9 : 0x3f6212);
      reeds.forEach((r, idx) => {
        r.visible = idx < Math.max(1, Math.round((reedPct / 100) * 10));
      });
      fish.forEach((f, idx) => {
        f.visible = idx < Math.max(1, Math.round((doMg / 10) * 6));
        f.position.set(Math.sin(elapsed * 1.4 + idx) * 1.45, 0.42, (idx - 2.5) * 0.38);
      });
    },
  };
}
