import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlassMaterial, createGlowMaterial, createMetalMaterial, createStudioPedestal } from './labUtils';
import { SimulationOutput } from '../../types/science';

export function buildBotanyEcologyScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(createStudioPedestal(0x10b981));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  if (moduleId === 'B06') {
    // Pondweed Beaker + Movable LED Lamp + O2 Bubble Stream
    const beaker = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.2, 28, 1, true), createGlassMaterial(0xdbeafe, 0.25));
    beaker.position.set(-0.9, 1.2, 0);
    stage.add(beaker);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.5, 12), new THREE.MeshStandardMaterial({ color: 0x16a34a }));
    stem.position.set(-0.9, 0.9, 0);
    stage.add(stem);

    const lamp = new THREE.Group();
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 20), createGlowMaterial(0xfef08a, 2.0));
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.7, 20), createMetalMaterial(0x334155, 0.4, 0.7));
    hood.rotation.z = -Math.PI / 2;
    hood.position.x = 0.25;
    lamp.add(bulb, hood);
    lamp.position.set(1.8, 1.4, 0);
    stage.add(lamp);

    const bubbles = Array.from({ length: 14 }, (_, i) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), createGlowMaterial(0x38bdf8, 1.3));
      b.position.set(-0.9 + Math.sin(i) * 0.2, 0.5 + i * 0.15, Math.cos(i) * 0.2);
      stage.add(b);
      return b;
    });

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const d = params.lampDistCm ?? 50;
        const rate = Number(sim.visualState.bubbles ?? 10);
        lamp.position.x = -0.2 + (d / 60) * 3.1;
        bubbles.forEach((b, idx) => {
          const y = ((elapsed * (0.4 + rate * 0.04) + idx * 0.18) % 1.8) + 0.5;
          b.position.y = y;
        });
      },
    };
  }

  if (moduleId === 'B08') {
    // Leafy Shoot Potometer + Spinning Fan + Meniscus Bubble
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.2, 16), createGlassMaterial(0xe0f2fe, 0.35));
    tube.rotation.z = Math.PI / 2;
    tube.position.set(0.2, 0.85, 0);
    stage.add(tube);
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), createGlowMaterial(0xf59e0b, 1.5));
    stage.add(bubble);
    const shoot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.7, 12), new THREE.MeshStandardMaterial({ color: 0x15803d }));
    shoot.position.set(-1.3, 1.7, 0);
    stage.add(shoot);
    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68), new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.6 }));
    canopy.position.set(-1.3, 2.55, 0);
    stage.add(canopy);
    const fan = new THREE.Group();
    fan.position.set(2.3, 2.2, 0);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.3, 0.22), createMetalMaterial(0x38bdf8, 0.3, 0.6));
    const blade2 = blade1.clone();
    blade2.rotation.x = Math.PI / 2;
    fan.add(blade1, blade2);
    stage.add(fan);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const wind = params.windSpeed ?? 0;
        const rate = Number(sim.visualState.rate ?? 1);
        fan.rotation.x = elapsed * (0.5 + wind * 1.4);
        bubble.position.set(1.6 - ((elapsed * rate * 0.18) % 2.6), 0.85, 0);
        canopy.scale.setScalar(rate > 6.5 ? 0.82 : 1.0);
      },
    };
  }

  if (moduleId === 'B16') {
    // Flower Carpel & Growing Pollen Tube + Seed Sprout
    const ovary = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 24), new THREE.MeshPhysicalMaterial({ color: 0x22c55e, transparent: true, opacity: 0.5 }));
    ovary.position.set(-0.9, 1.0, 0);
    stage.add(ovary);
    const style = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.6, 16), new THREE.MeshPhysicalMaterial({ color: 0x4ade80, transparent: true, opacity: 0.45 }));
    style.position.set(-0.9, 2.1, 0);
    stage.add(style);
    const pollenTube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 10), createGlowMaterial(0xfacc15, 1.5));
    pollenTube.position.set(-0.9, 2.1, 0);
    stage.add(pollenTube);
    const sprout = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.4, 16), createGlowMaterial(0x10b981, 0.9));
    sprout.position.set(1.4, 1.0, 0);
    stage.add(sprout);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const germ = Number(sim.visualState.germ ?? 15) / 100;
        pollenTube.scale.y = 0.2 + germ * 0.85;
        pollenTube.position.y = 2.8 - pollenTube.scale.y * 0.85;
        sprout.scale.set(0.5 + germ * 0.7, 0.3 + germ * 1.1, 0.5 + germ * 0.7);
        sprout.rotation.z = Math.sin(elapsed * 2) * 0.06;
      },
    };
  }

  if (moduleId === 'B19') {
    // 4-Tier 3D Trophic Energy Pyramid + Orbiting Nitrogen Atoms
    const tiers: THREE.Mesh[] = [];
    const colors = [0x10b981, 0x38bdf8, 0xf59e0b, 0xf43f5e];
    for (let i = 0; i < 4; i++) {
      const w = 3.2 - i * 0.72;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, 0.48, w), createGlowMaterial(colors[i], 0.85));
      box.position.y = 0.45 + i * 0.62;
      stage.add(box);
      tiers.push(box);
    }
    const nAtom = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), createGlowMaterial(0xa855f7, 1.6));
    stage.add(nAtom);
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const t4 = Number(sim.visualState.trophic4 ?? 15);
        const s = THREE.MathUtils.clamp(t4 / 45, 0.35, 1.25);
        tiers[3].scale.setScalar(s);
        nAtom.position.set(Math.cos(elapsed * 2) * 2.2, 1.6 + Math.sin(elapsed * 3) * 0.6, Math.sin(elapsed * 2) * 2.2);
      },
    };
  }

  // B21: River Catchment Eutrophication Algal Mat & Fish Recovery
  const river = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.55, 2.8), new THREE.MeshPhysicalMaterial({ color: 0x0284c7, transparent: true, opacity: 0.65 }));
  river.position.y = 0.4;
  stage.add(river);
  const algaeMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, transparent: true, opacity: 0.85, roughness: 0.8 });
  const algae = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.1, 2.75), algaeMat);
  algae.position.y = 0.7;
  stage.add(algae);
  const fish = Array.from({ length: 6 }, () => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.45, 10), createGlowMaterial(0x38bdf8, 1.0));
    f.rotation.z = Math.PI / 2;
    stage.add(f);
    return f;
  });

  return {
    group,
    updateParams(n) { params = { ...n }; },
    tick(_dt, elapsed, sim) {
      const doMg = Number(sim.visualState.doMgL ?? 3);
      const nit = params.nitrateRunoff ?? 90;
      algaeMat.opacity = THREE.MathUtils.clamp((nit / 100) * 0.85, 0.05, 0.88);
      (river.material as THREE.MeshPhysicalMaterial).color.setHex(doMg >= 8.0 ? 0x0ea5e9 : 0x3f6212);
      fish.forEach((f, idx) => {
        f.visible = idx < Math.max(1, Math.round((doMg / 10) * 6));
        f.position.set(Math.sin(elapsed * 1.4 + idx) * 1.5, 0.42, (idx - 2.5) * 0.4);
      });
    },
  };
}
