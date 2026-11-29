import * as THREE from 'three';
import { LabSceneController } from './types';
import { createArrow3D, createGlowMaterial, createMetalMaterial, createStudioPedestal } from './labUtils';
import { SimulationOutput } from '../../types/science';

export function buildMechanicsEnergyScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(createStudioPedestal(0xa855f7));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  if (moduleId === 'P01') {
    // Coastal Tram Braking Track + Buoyancy Barge Tank
    const track = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.9), createMetalMaterial(0x334155, 0.5, 0.6));
    track.position.set(0, 0.2, -1.0);
    stage.add(track);
    const tram = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 0.55), createGlowMaterial(0x38bdf8, 0.8));
    tram.position.set(-2.2, 0.5, -1.0);
    stage.add(tram);
    const brakeArrow = createArrow3D(0xf43f5e, 0.8);
    brakeArrow.rotation.z = Math.PI / 2;
    brakeArrow.position.set(0, 0.5, -1.0);
    stage.add(brakeArrow);

    const seaTank = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.9, 1.5),
      new THREE.MeshPhysicalMaterial({ color: 0x0284c7, transparent: true, opacity: 0.45 })
    );
    seaTank.position.set(0, 0.5, 1.1);
    stage.add(seaTank);
    const barge = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.85), createMetalMaterial(0xf59e0b, 0.4, 0.5));
    barge.position.set(0, 0.9, 1.1);
    stage.add(barge);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const stopDist = Number(sim.visualState.stopDist ?? 150);
        const density = Number(sim.visualState.density ?? 0.95);
        const decel = params.brakeDecel ?? 1.25;
        const cycle = (elapsed * 0.45) % 1;
        const frac = Math.min(1, cycle * 1.4);
        const travel = THREE.MathUtils.clamp(stopDist / 160, 0.25, 1.25) * 3.6;
        tram.position.x = -2.2 + travel * (1 - Math.pow(1 - frac, 2));
        brakeArrow.position.x = tram.position.x - 0.5;
        brakeArrow.scale.y = 0.5 + decel * 0.22;
        barge.position.y = 1.1 - THREE.MathUtils.clamp(density, 0.4, 1.15) * 0.48 + Math.sin(elapsed * 2.2) * 0.03;
      },
    };
  }

  if (moduleId === 'P02') {
    // Tilting Harbor Crane Moment Beam + Crumple Bumper Carts
    const pivot = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 16), createMetalMaterial(0x64748b, 0.4, 0.8));
    pivot.position.set(0, 0.65, 0);
    stage.add(pivot);
    const beamGroup = new THREE.Group();
    beamGroup.position.set(0, 1.25, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.16, 0.26), createMetalMaterial(0xf59e0b, 0.35, 0.7));
    const load = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.45), createGlowMaterial(0xf43f5e, 0.9));
    load.position.set(2.0, -0.35, 0);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.6, 0.55), createGlowMaterial(0x38bdf8, 0.9));
    counter.position.set(-1.0, 0.25, 0);
    beamGroup.add(beam, load, counter);
    stage.add(beamGroup);

    const cart = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 0.6), createGlowMaterial(0x10b981, 0.8));
    cart.position.set(-1.5, 0.32, 1.5);
    const bumper = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.07, 10, 20), createGlowMaterial(0xfacc15, 1.3));
    bumper.rotation.y = Math.PI / 2;
    bumper.position.set(1.5, 0.32, 1.5);
    stage.add(cart, bumper);

    return {
      group,
      updateParams(n) { params = { ...n }; },
      tick(_dt, elapsed, sim) {
        const dist = params.counterDist ?? 3.0;
        const net = Number(sim.visualState.netMoment ?? -30);
        counter.position.x = -0.4 - (dist / 14) * 1.9;
        beamGroup.rotation.z = THREE.MathUtils.clamp(-net * 0.008, -0.32, 0.32);
        const t = (elapsed * 0.65) % 1;
        cart.position.x = t < 0.7 ? -1.8 + (t / 0.7) * 2.8 : 1.0 - ((t - 0.7) / 0.3) * 0.6;
        bumper.scale.x = t > 0.65 && t < 0.85 ? 0.55 : 1.0;
      },
    };
  }

  // P03: Roller-Coaster Potential ↔ Kinetic Energy Loop Track
  const trackPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = -2.6 + t * 5.2;
    const y = 0.45 + Math.pow(Math.max(0, 1 - t * 1.6), 2) * 2.4 + (t > 0.5 ? Math.sin((t - 0.5) * Math.PI * 2) * 0.5 + 0.5 : 0);
    trackPts.push(new THREE.Vector3(x, y, 0));
  }
  const curve = new THREE.CatmullRomCurve3(trackPts);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.07, 8, false), createMetalMaterial(0x94a3b8, 0.3, 0.8));
  stage.add(tube);
  const car = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 0.32), createGlowMaterial(0xa855f7, 1.4));
  stage.add(car);

  return {
    group,
    updateParams(n) { params = { ...n }; },
    tick(_dt, elapsed, sim) {
      const h = params.dropHeight ?? 12;
      const spd = Number(sim.visualState.speed ?? 12);
      tube.scale.y = 0.6 + (h / 45) * 0.7;
      const u = (elapsed * (0.18 + spd * 0.014)) % 1;
      const pt = curve.getPointAt(u);
      car.position.set(pt.x, pt.y * tube.scale.y + 0.14, pt.z);
    },
  };
}
