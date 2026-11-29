import * as THREE from 'three';
import { LabSceneController } from './types';
import { createArrow3D, createGlowMaterial } from './labUtils';
import { buildDigitalInstrument, buildLabBenchPedestal } from '../../graphics/apparatusBuilders';
import { createBorosilicateGlass, createBrushedMetal } from '../../graphics/pbrMaterials';
import { SimulationOutput } from '../../types/science';

export function buildMechanicsEnergyScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(buildLabBenchPedestal(0xa855f7));
  let params = { ...initialParams };
  const stage = new THREE.Group();
  group.add(stage);

  const chrome = createBrushedMetal(0xcbd5e1, 0.22, 0.9);
  const darkMetal = createBrushedMetal(0x334155, 0.45, 0.72);

  if (moduleId === 'P01') {
    const track = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 0.95), darkMetal);
    track.position.set(0, 0.2, -1.05);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.06, 0.06), chrome);
    railL.position.set(0, 0.3, -1.35);
    const railR = railL.clone();
    railR.position.z = -0.75;
    const buffer = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 0.8), createGlowMaterial(0xef4444, 0.8));
    buffer.position.set(2.7, 0.5, -1.05);

    const tram = new THREE.Group();
    const tramBody = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.48, 0.58), createGlowMaterial(0x38bdf8, 0.75));
    const tramWin = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.2, 0.6), createBorosilicateGlass(0xe0f2fe, 0.7));
    tramWin.position.y = 0.08;
    tram.add(tramBody, tramWin);
    for (const wx of [-0.32, 0.32]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.62, 14), chrome);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, -0.22, 0);
      tram.add(wheel);
    }
    tram.position.set(-2.2, 0.62, -1.05);

    const brakeArrow = createArrow3D(0xf43f5e, 0.85);
    brakeArrow.rotation.z = Math.PI / 2;
    brakeArrow.position.set(0, 0.65, -1.05);

    const seaTank = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.95, 1.55), createBorosilicateGlass(0x0284c7, 0.42));
    seaTank.position.set(0, 0.52, 1.15);
    const barge = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 0.88), createBrushedMetal(0xf59e0b, 0.35, 0.5));
    const container1 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.32, 0.65), new THREE.MeshStandardMaterial({ color: 0x0ea5e9 }));
    container1.position.set(-0.35, 0.38, 0);
    const container2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.32, 0.65), new THREE.MeshStandardMaterial({ color: 0x10b981 }));
    container2.position.set(0.35, 0.38, 0);
    barge.add(hull, container1, container2);
    barge.position.set(0, 0.9, 1.15);
    stage.add(track, railL, railR, buffer, tram, brakeArrow, seaTank, barge);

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
        brakeArrow.position.x = tram.position.x - 0.65;
        brakeArrow.scale.y = 0.5 + decel * 0.22;
        barge.position.y = 1.05 - THREE.MathUtils.clamp(density, 0.4, 1.15) * 0.48 + Math.sin(elapsed * 2.2) * 0.03;
      },
    };
  }

  if (moduleId === 'P02') {
    const basePad = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, 1.2), darkMetal);
    basePad.position.y = 0.1;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 1.2, 12), chrome);
    mast.position.y = 0.7;
    const pivotPin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.45, 14), createGlowMaterial(0xfacc15, 0.9));
    pivotPin.rotation.x = Math.PI / 2;
    pivotPin.position.y = 1.3;
    const beamGroup = new THREE.Group();
    beamGroup.position.set(0, 1.35, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.18, 0.28), createBrushedMetal(0xf59e0b, 0.35, 0.65));
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 8), chrome);
    cable.position.set(2.05, -0.35, 0);
    const load = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.55, 0.48), createGlowMaterial(0xf43f5e, 0.9));
    load.position.set(2.05, -0.75, 0);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.6, 0.58), createGlowMaterial(0x38bdf8, 0.9));
    counter.position.set(-1.0, 0.3, 0);
    beamGroup.add(beam, cable, load, counter);

    const track = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 0.8), darkMetal);
    track.position.set(0, 0.06, 1.55);
    const cart = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 0.56), createGlowMaterial(0x10b981, 0.8));
    cart.position.set(-1.5, 0.34, 1.55);
    const bumper = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 12, 24), createGlowMaterial(0xfacc15, 1.3));
    bumper.rotation.y = Math.PI / 2;
    bumper.position.set(1.5, 0.34, 1.55);
    const gauge = buildDigitalInstrument('MOMENT / kN', 0xf59e0b);
    gauge.position.set(-2.5, 0, -1.0);
    gauge.rotation.y = 0.5;
    stage.add(basePad, mast, pivotPin, beamGroup, track, cart, bumper, gauge);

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

  // P03: Multi-Pillar Roller-Coaster Potential ↔ Kinetic Energy Track + Grid Meter
  const trackPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = -2.6 + t * 5.2;
    const y = 0.45 + Math.pow(Math.max(0, 1 - t * 1.6), 2) * 2.4 + (t > 0.5 ? Math.sin((t - 0.5) * Math.PI * 2) * 0.5 + 0.5 : 0);
    trackPts.push(new THREE.Vector3(x, y, 0));
  }
  const curve = new THREE.CatmullRomCurve3(trackPts);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.075, 10, false), chrome);
  for (let i = 0; i <= 6; i++) {
    const pt = curve.getPointAt(i / 6);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, Math.max(0.3, pt.y), 10), darkMetal);
    pillar.position.set(pt.x, pt.y / 2, 0);
    stage.add(pillar);
  }
  const car = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.36), createGlowMaterial(0xa855f7, 1.4));
  const meter = buildDigitalInstrument('EFF % / m/s', 0xa855f7);
  meter.position.set(-2.3, 0, 1.5);
  meter.rotation.y = 0.45;
  stage.add(tube, car, meter);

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
