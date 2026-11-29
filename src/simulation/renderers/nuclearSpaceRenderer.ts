import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlowMaterial } from './labUtils';
import { buildDigitalInstrument, buildLabBenchPedestal } from '../../graphics/apparatusBuilders';
import { createBrushedMetal, getEarthTexture } from '../../graphics/pbrMaterials';
import { SimulationOutput } from '../../types/science';

export function buildNuclearSpaceScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(buildLabBenchPedestal(0x6366f1));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);
  const chrome = createBrushedMetal(0xcbd5e1, 0.22, 0.9);
  const darkMetal = createBrushedMetal(0x334155, 0.45, 0.72);

  if (moduleId === 'P10') {
    const emitterMount = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), darkMetal);
    emitterMount.position.set(-2.15, 0.5, 0);
    const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.45, 0.95, 24), createGlowMaterial(0xa855f7, 1.1));
    emitter.rotation.z = Math.PI / 2;
    emitter.position.set(-2.1, 1.4, 0);
    const shieldMat = createBrushedMetal(0x94a3b8, 0.35, 0.85);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.85, 1.55), shieldMat);
    shield.position.set(0, 1.4, 0);
    const shieldStand = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 1.6), darkMetal);
    shieldStand.position.set(0, 0.2, 0);
    const detector = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.05, 24), chrome);
    detector.rotation.z = Math.PI / 2;
    detector.position.set(2.1, 1.4, 0);
    const geiger = buildDigitalInstrument('CPM / Bq', 0xa855f7);
    geiger.position.set(2.1, 0, 1.2);
    geiger.rotation.y = -0.45;
    stage.add(emitterMount, emitter, shieldStand, shield, detector, geiger);

    const particles = Array.from({ length: 16 }, () => {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), createGlowMaterial(0x38bdf8, 1.8));
      stage.add(p);
      return p;
    });

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const sh = Math.round(params.shieldMaterial ?? 0);
        const em = Math.round(params.emissionType ?? 2);
        const dose = Number(sim.visualState.dosePct ?? 100);
        shield.visible = sh > 0;
        if (sh === 1) {
          shieldMat.color.setHex(0xf8fafc);
          shield.scale.x = 0.25;
        } else if (sh === 2) {
          shieldMat.color.setHex(0xcbd5e1);
          shield.scale.x = 0.7;
        } else {
          shieldMat.color.setHex(0x334155);
          shield.scale.x = 1.6;
        }
        const passFrac = dose / 100;
        particles.forEach((p, idx) => {
          const t = (elapsed * 1.6 + idx * 0.14) % 1;
          const blocked = idx / particles.length >= passFrac;
          const maxX = blocked && sh > 0 ? 0.0 : 2.1;
          const x = -1.7 + t * (maxX + 1.7);
          p.visible = !blocked || x <= 0;
          p.position.set(x, 1.4 + Math.sin(idx * 2.1) * 0.12, Math.cos(idx * 1.7) * 0.12);
          (p.material as THREE.MeshStandardMaterial).color.setHex(em === 0 ? 0xf59e0b : em === 1 ? 0x38bdf8 : 0xa855f7);
        });
      },
    };
  }

  if (moduleId === 'P11') {
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.85, 32, 32), createGlowMaterial(0xfbbf24, 1.9));
    sun.position.set(-2.0, 1.7, 0);
    const corona = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.04, 10, 36), createGlowMaterial(0xf97316, 1.2));
    corona.position.copy(sun.position);

    const earthPivot = new THREE.Group();
    earthPivot.position.set(1.1, 1.7, 0);
    const earthTex = getEarthTexture();
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 32, 32),
      new THREE.MeshStandardMaterial({
        color: earthTex ? 0xffffff : 0x0284c7,
        map: earthTex ?? null,
        roughness: 0.45,
      })
    );
    const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.85, 10), createGlowMaterial(0xf8fafc, 1.1));
    const eqRing = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.02, 8, 32), createGlowMaterial(0x38bdf8, 0.8));
    eqRing.rotation.x = Math.PI / 2;
    earthPivot.add(earth, axis, eqRing);

    const sat = new THREE.Group();
    const satBus = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.2), chrome);
    const panelL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.42), createGlowMaterial(0x38bdf8, 1.2));
    panelL.position.z = -0.3;
    const panelR = panelL.clone();
    panelR.position.z = 0.3;
    sat.add(satBus, panelL, panelR);
    const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.02, 8, 48), createGlowMaterial(0x6366f1, 0.6));
    orbitRing.rotation.x = Math.PI / 2;
    orbitRing.position.set(1.1, 1.7, 0);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 }));
    moon.position.set(2.3, 1.85, 0.5);
    const comet = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), createGlowMaterial(0x38bdf8, 1.5));
    comet.position.set(-0.5, 2.5, -1.2);
    const cometTail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.85, 12), createGlowMaterial(0xbae6fd, 1.0));
    cometTail.rotation.z = -Math.PI / 2;
    cometTail.position.set(-0.05, 2.5, -1.2);
    const orbitMeter = buildDigitalInstrument('ORBIT km/s', 0x6366f1);
    orbitMeter.position.set(-2.4, 0, 1.1);
    orbitMeter.rotation.y = 0.45;
    stage.add(sun, corona, earthPivot, sat, orbitRing, moon, comet, cometTail, orbitMeter);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const tilt = params.axialTiltDeg ?? 0;
        const rad = params.orbitRadiusKm ?? 10;
        earthPivot.rotation.z = THREE.MathUtils.degToRad(-tilt);
        earth.rotation.y = elapsed * 0.9;
        corona.rotation.y = elapsed * 0.4;
        const rOrbit = 0.85 + (rad / 42) * 1.05;
        const spd = 2.6 - (rad / 42) * 1.4;
        sat.position.set(1.1 + Math.cos(elapsed * spd) * rOrbit, 1.7, Math.sin(elapsed * spd) * rOrbit);
        sat.lookAt(1.1, 1.7, 0);
      },
    };
  }

  // P12: Morphing Stellar Core + Accretion Disk + Redshifting Galaxies
  const starMat = createGlowMaterial(0xfbbf24, 1.7);
  const star = new THREE.Mesh(new THREE.SphereGeometry(0.85, 32, 32), starMat);
  star.position.y = 1.75;
  const accretion = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.12, 16, 48), createGlowMaterial(0xf43f5e, 1.6));
  accretion.rotation.x = Math.PI / 2.4;
  accretion.position.y = 1.75;
  const specMeter = buildDigitalInstrument('REDSHIFT z', 0xef4444);
  specMeter.position.set(-2.5, 0, 1.2);
  specMeter.rotation.y = 0.5;
  const galaxies = Array.from({ length: 12 }, (_, i) => {
    const gg = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), createGlowMaterial(0xef4444, 1.5));
    const spiral = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 16), createGlowMaterial(0xf97316, 1.0));
    spiral.rotation.x = Math.PI / 2;
    gg.add(core, spiral);
    gg.userData.ang = (i / 12) * Math.PI * 2;
    stage.add(gg);
    return gg;
  });
  stage.add(star, accretion, specMeter);

  return {
    group,
    updateParams(n) { params = { ...n }; },
    tick(_dt, elapsed) {
      const mass = params.starMassSolar ?? 1;
      const dist = params.galaxyDistMly ?? 100;
      const highMass = mass > 10;
      starMat.color.setHex(highMass ? 0x09090b : 0xfde047);
      starMat.emissive.setHex(highMass ? 0x6366f1 : 0xf59e0b);
      star.scale.setScalar(highMass ? 0.65 : 0.9 + Math.sin(elapsed * 2) * 0.06);
      accretion.visible = highMass;
      accretion.rotation.z = elapsed * 1.6;
      const spread = 1.3 + (dist / 1000) * 1.8;
      galaxies.forEach((g, idx) => {
        const a = (g.userData.ang as number) + elapsed * 0.25;
        g.position.set(Math.cos(a) * spread, 1.75 + Math.sin(idx) * 0.45, Math.sin(a) * spread);
      });
    },
  };
}
