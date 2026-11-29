import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlowMaterial } from './labUtils';
import { buildDigitalInstrument, buildLabBenchPedestal } from '../../graphics/apparatusBuilders';
import { createBorosilicateGlass, createBrushedMetal } from '../../graphics/pbrMaterials';
import { SimulationOutput } from '../../types/science';

export function buildWavesOpticsCircuitsScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(buildLabBenchPedestal(0xa855f7));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);
  const chrome = createBrushedMetal(0xcbd5e1, 0.2, 0.9);
  const darkMetal = createBrushedMetal(0x334155, 0.45, 0.72);

  if (moduleId === 'P06') {
    const basin = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.75, 3.8), createBorosilicateGlass(0xbae6fd, 0.22));
    basin.position.y = 0.42;
    const geo = new THREE.PlaneGeometry(5.2, 3.6, 44, 30);
    geo.rotateX(-Math.PI / 2);
    const waveMat = new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.16, metalness: 0.15, clearcoat: 0.8 });
    const water = new THREE.Mesh(geo, waveMat);
    water.position.y = 0.65;
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, 1.4), darkMetal);
    wallL.position.set(0, 0.75, -1.15);
    const wallR = wallL.clone();
    wallR.position.set(0, 0.75, 1.15);
    const sonarTransducer = buildDigitalInstrument('SONAR kHz', 0x38bdf8);
    sonarTransducer.position.set(-2.2, 0, 2.2);
    sonarTransducer.rotation.y = 0.25;
    const dipperBar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 12), chrome);
    dipperBar.rotation.x = Math.PI / 2;
    dipperBar.position.set(-2.35, 0.85, 0);
    const boatHull = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.42), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    boatHull.position.set(1.6, 0.78, 0);
    const reef1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), darkMetal);
    reef1.position.set(1.6, 0.22, 0.2);
    const reef2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), darkMetal);
    reef2.position.set(1.3, 0.2, -0.3);
    stage.add(basin, water, wallL, wallR, sonarTransducer, dipperBar, boatHull, reef1, reef2);

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed) {
        const lam = params.wavelengthM ?? 3;
        const gap = params.gapWidthM ?? 16;
        const k = (2 * Math.PI) / Math.max(0.6, lam * 0.25);
        const gapHalf = 0.25 + (gap / 18) * 0.95;
        wallL.position.z = -gapHalf - 0.7;
        wallR.position.z = gapHalf + 0.7;

        for (let i = 0; i < posAttr.count; i++) {
          const x = posAttr.getX(i);
          const z = posAttr.getZ(i);
          let y = 0;
          if (x < 0) {
            y = Math.sin(x * k - elapsed * 4.5) * 0.14;
          } else {
            const dist = Math.hypot(x, z);
            const spread = THREE.MathUtils.clamp(lam / gap, 0.25, 1.25);
            const mask = Math.abs(z) < gapHalf + x * spread * 0.85 ? 1 : 0.18;
            y = Math.sin(dist * k - elapsed * 4.5) * 0.14 * mask;
          }
          posAttr.setY(i, y);
        }
        posAttr.needsUpdate = true;
        geo.computeVertexNormals();
      },
    };
  }

  if (moduleId === 'P07') {
    // Precision Optical Bench + Laser Emitter + Glass Fibre Block + Biconvex Lens + Focal Target
    const benchRail = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 0.9), darkMetal);
    benchRail.position.y = 0.12;
    const laserBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.95, 18), chrome);
    laserBody.rotation.z = Math.PI / 2;
    laserBody.position.set(-2.35, 1.4, 0);
    const mount1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.2, 12), chrome);
    mount1.position.set(-2.35, 0.75, 0);
    const mount2 = mount1.clone();
    mount2.position.set(2.05, 0.75, 0);
    const fibre = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.85, 0.85), createBorosilicateGlass(0xbae6fd, 0.36));
    fibre.position.set(-0.2, 1.4, 0);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.75, 28, 28), createBorosilicateGlass(0x38bdf8, 0.52));
    lens.scale.set(0.32, 1.25, 1.25);
    lens.position.set(2.05, 1.4, 0);
    const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 10, 32), chrome);
    lensRing.rotation.y = Math.PI / 2;
    lensRing.position.set(2.05, 1.4, 0);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 1.2), darkMetal);
    screen.position.set(2.9, 1.4, 0);
    const screenMount = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.2, 12), chrome);
    screenMount.position.set(2.9, 0.7, 0);
    const prism = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.7, 3), createBorosilicateGlass(0xe0f2fe, 0.45));
    prism.position.set(-0.2, 2.3, 0);
    const clampA = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.9, 0.95), darkMetal);
    clampA.position.set(-1.3, 0.55, 0);
    const clampB = clampA.clone();
    clampB.position.set(0.9, 0.55, 0);
    stage.add(screen, screenMount, prism, clampA, clampB);

    const rayMat = createGlowMaterial(0xf43f5e, 1.8);
    const ray1 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.0, 10), rayMat);
    const ray2 = ray1.clone();
    const ray3 = ray1.clone();
    stage.add(benchRail, laserBody, mount1, mount2, fibre, lens, lensRing, ray1, ray2, ray3);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, _elapsed, sim) {
        const inc = params.incidenceDeg ?? 24;
        const tir = Boolean(sim.visualState.tirActive);
        const rad = THREE.MathUtils.degToRad(90 - inc);
        rayMat.color.setHex(tir ? 0x10b981 : 0xf43f5e);
        rayMat.emissive.setHex(tir ? 0x10b981 : 0xf43f5e);
        ray1.position.set(-1.15, 1.4, 0);
        ray1.rotation.z = Math.PI / 2 - rad;
        ray2.position.set(0.05, 1.4, 0);
        ray2.rotation.z = Math.PI / 2 + rad;
        ray3.position.set(1.2, tir ? 1.4 : 2.25, 0);
        ray3.rotation.z = tir ? Math.PI / 2 - rad : 0.3;
      },
    };
  }

  if (moduleId === 'P08') {
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 2.6), new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.6 }));
    board.position.y = 0.08;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.4, 14), chrome);
    pole.position.set(1.5, 1.25, 0);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.35, 18), darkMetal);
    shade.position.set(1.2, 2.52, 0);
    const bulbMat = createGlowMaterial(0xfacc15, 0.2);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 20), bulbMat);
    bulb.position.set(1.2, 2.32, 0);

    const ldr = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 24), createGlowMaterial(0xa855f7, 0.9));
    ldr.position.set(-1.4, 0.24, 0);
    const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 18), createGlowMaterial(0xfde047, 1.6));
    const fuseHolderL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.24), chrome);
    fuseHolderL.position.set(-0.6, 0.28, 0.8);
    const fuseHolderR = fuseHolderL.clone();
    fuseHolderR.position.x = 0.6;
    const fuseWire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 10), createGlowMaterial(0xf97316, 1.3));
    fuseWire.rotation.z = Math.PI / 2;
    fuseWire.position.set(0, 0.32, 0.8);
    const ammeter = buildDigitalInstrument('AMPS (A)', 0x38bdf8);
    ammeter.position.set(-1.5, 0.16, -0.8);
    stage.add(board, pole, shade, bulb, ldr, sunOrb, fuseHolderL, fuseHolderR, fuseWire, ammeter);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, _elapsed, sim) {
        const lux = params.ambientLux ?? 85;
        const on = Boolean(sim.visualState.lampsOn);
        const blown = Boolean(sim.visualState.blown);
        sunOrb.position.set(-1.4, 1.95, 0);
        sunOrb.scale.setScalar(0.35 + (lux / 100) * 0.95);
        bulbMat.emissiveIntensity = on && !blown ? 2.2 : 0.1;
        fuseWire.visible = !blown;
      },
    };
  }

  // P09: Wind Turbine + N-S Stator Magnets + Copper Armature Coil + Step-Up Iron Core Transformer
  const rotor = new THREE.Group();
  rotor.position.set(-1.35, 1.85, 0);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 18), chrome);
  const nacelle = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.42, 0.42), darkMetal);
  nacelle.position.set(-0.45, 0, 0);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 1.85, 14), chrome);
  tower.position.set(-1.8, 0.92, 0);
  rotor.add(hub);
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.55, 0.06), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    const a = (i / 3) * Math.PI * 2;
    blade.position.set(0, Math.cos(a) * 0.78, Math.sin(a) * 0.78);
    blade.rotation.x = -a;
    rotor.add(blade);
  }
  const magN = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, 0.72), createGlowMaterial(0xef4444, 0.75));
  magN.position.set(-0.3, 1.25, -0.75);
  const magS = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, 0.72), createGlowMaterial(0x3b82f6, 0.75));
  magS.position.set(-0.3, 1.25, 0.75);
  const core = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.16, 12, 4), darkMetal);
  core.rotation.z = Math.PI / 4;
  core.position.set(1.45, 1.25, 0);
  const priCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.7, 18), createBrushedMetal(0xd97706, 0.25, 0.9));
  priCoil.position.set(0.95, 1.25, 0);
  const secCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 18), createGlowMaterial(0xf59e0b, 1.1));
  secCoil.position.set(1.98, 1.25, 0);
  const kvMeter = buildDigitalInstrument('GRID kV', 0xa855f7);
  kvMeter.position.set(2.4, 0, 1.4);
  kvMeter.rotation.y = -0.5;
  stage.add(tower, nacelle, rotor, magN, magS, core, priCoil, secCoil, kvMeter);

  return {
    group,
    updateParams(n) { params = { ...n }; },
    tick(_dt, elapsed) {
      const rpm = params.turbineRpm ?? 30;
      const ratio = params.turnsRatio ?? 1;
      rotor.rotation.x = elapsed * (rpm * 0.06);
      secCoil.scale.set(1, 0.6 + (ratio / 20) * 0.9, 1);
    },
  };
}
