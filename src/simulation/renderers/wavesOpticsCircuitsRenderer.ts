import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlassMaterial, createGlowMaterial, createMetalMaterial, createStudioPedestal } from './labUtils';
import { SimulationOutput } from '../../types/science';

export function buildWavesOpticsCircuitsScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(createStudioPedestal(0xa855f7));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  if (moduleId === 'P06') {
    // 3D Vertex Ripple Tank + Seawall Gap + SONAR Echo Pulse
    const geo = new THREE.PlaneGeometry(5.2, 3.6, 36, 24);
    geo.rotateX(-Math.PI / 2);
    const waveMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25, metalness: 0.35, wireframe: false });
    const water = new THREE.Mesh(geo, waveMat);
    water.position.y = 0.6;
    stage.add(water);

    const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.8, 1.4), createMetalMaterial(0x475569, 0.6, 0.4));
    wallL.position.set(0, 0.7, -1.15);
    const wallR = wallL.clone();
    wallR.position.set(0, 0.7, 1.15);
    stage.add(wallL, wallR);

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
    // Optical Fibre Core + Bouncing TIR Laser Rays + Converging Lighthouse Lens
    const fibre = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 0.85), createGlassMaterial(0xbae6fd, 0.34));
    fibre.position.set(-0.4, 1.4, 0);
    stage.add(fibre);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 24), createGlassMaterial(0x38bdf8, 0.45));
    lens.scale.set(0.32, 1.25, 1.25);
    lens.position.set(2.1, 1.4, 0);
    stage.add(lens);

    const rayMat = createGlowMaterial(0xf43f5e, 1.8);
    const ray1 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8), rayMat);
    const ray2 = ray1.clone();
    const ray3 = ray1.clone();
    stage.add(ray1, ray2, ray3);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, _elapsed, sim) {
        const inc = params.incidenceDeg ?? 24;
        const tir = Boolean(sim.visualState.tirActive);
        const rad = THREE.MathUtils.degToRad(90 - inc);
        rayMat.color.setHex(tir ? 0x10b981 : 0xf43f5e);
        rayMat.emissive.setHex(tir ? 0x10b981 : 0xf43f5e);
        ray1.position.set(-1.3, 1.4, 0);
        ray1.rotation.z = Math.PI / 2 - rad;
        ray2.position.set(0.0, 1.4, 0);
        ray2.rotation.z = Math.PI / 2 + rad;
        ray3.position.set(1.2, tir ? 1.4 : 2.3, 0);
        ray3.rotation.z = tir ? Math.PI / 2 - rad : 0.3;
      },
    };
  }

  if (moduleId === 'P08') {
    // Smart Streetlight Circuit + Sun Orb over LDR + Fuse Wire
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 12), createMetalMaterial(0x475569, 0.4, 0.7));
    pole.position.set(1.5, 1.2, 0);
    stage.add(pole);
    const bulbMat = createGlowMaterial(0xfacc15, 0.2);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 20), bulbMat);
    bulb.position.set(1.2, 2.35, 0);
    stage.add(bulb);

    const ldr = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.15, 20), createGlowMaterial(0xa855f7, 0.9));
    ldr.position.set(-1.4, 0.3, 0);
    stage.add(ldr);
    const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 16), createGlowMaterial(0xfde047, 1.6));
    stage.add(sunOrb);

    const fuseMat = createGlowMaterial(0xf97316, 1.2);
    const fuseWire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 10), fuseMat);
    fuseWire.rotation.z = Math.PI / 2;
    fuseWire.position.set(0, 0.35, 0.8);
    stage.add(fuseWire);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, _elapsed, sim) {
        const lux = params.ambientLux ?? 85;
        const on = Boolean(sim.visualState.lampsOn);
        const blown = Boolean(sim.visualState.blown);
        sunOrb.position.set(-1.4, 1.9, 0);
        sunOrb.scale.setScalar(0.35 + (lux / 100) * 0.95);
        bulbMat.emissiveIntensity = on && !blown ? 2.2 : 0.1;
        fuseWire.visible = !blown;
      },
    };
  }

  // P09: Wind Turbine Spinning Coil Between N–S Magnets + Step-Up Transformer
  const rotor = new THREE.Group();
  rotor.position.set(-1.3, 1.8, 0);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 16), createMetalMaterial(0xe2e8f0, 0.2, 0.8));
  rotor.add(hub);
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.06), createMetalMaterial(0xf8fafc, 0.3, 0.4));
    const a = (i / 3) * Math.PI * 2;
    blade.position.set(0, Math.cos(a) * 0.78, Math.sin(a) * 0.78);
    blade.rotation.x = -a;
    rotor.add(blade);
  }
  stage.add(rotor);

  const magN = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 0.7), createGlowMaterial(0xef4444, 0.7));
  magN.position.set(-0.3, 1.2, -0.7);
  const magS = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 0.7), createGlowMaterial(0x3b82f6, 0.7));
  magS.position.set(-0.3, 1.2, 0.7);
  stage.add(magN, magS);

  const core = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.16, 12, 4), createMetalMaterial(0x475569, 0.4, 0.85));
  core.rotation.z = Math.PI / 4;
  core.position.set(1.4, 1.25, 0);
  stage.add(core);
  const secCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 16), createGlowMaterial(0xf59e0b, 1.1));
  secCoil.position.set(1.95, 1.25, 0);
  stage.add(secCoil);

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
