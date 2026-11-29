import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlowMaterial, createMetalMaterial } from './labUtils';
import {
  buildBunsenBurner,
  buildDigitalInstrument,
  buildLabBenchPedestal,
  buildMoleculeAssembly,
  buildRetortStand,
} from '../../graphics/apparatusBuilders';
import { createBorosilicateGlass, createBrushedMetal } from '../../graphics/pbrMaterials';
import { SimulationOutput } from '../../types/science';

export function buildParticleThermalScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(buildLabBenchPedestal(moduleId.startsWith('P') ? 0xa855f7 : 0x38bdf8));

  let params = { ...initialParams };
  const chrome = createBrushedMetal(0xcbd5e1, 0.2, 0.9);
  const darkMetal = createBrushedMetal(0x1e293b, 0.45, 0.72);

  // Heavy Pressure Chamber with Top/Bottom Flanges, Support Columns & Pressure Gauge
  const chamber = new THREE.Mesh(
    new THREE.CylinderGeometry(1.65, 1.65, 3.0, 40, 1, true),
    createBorosilicateGlass(0xdbeafe, 0.26)
  );
  chamber.position.y = 1.75;
  group.add(chamber);

  const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.95, 0.24, 36), darkMetal);
  baseFlange.position.y = 0.22;
  const topFlange = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.08, 12, 36), chrome);
  topFlange.rotation.x = Math.PI / 2;
  topFlange.position.y = 3.24;
  group.add(baseFlange, topFlange);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.08, 12), chrome);
    strut.position.set(Math.cos(a) * 1.76, 1.74, Math.sin(a) * 1.76);
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 6), chrome);
    nut.position.set(Math.cos(a) * 1.76, 3.28, Math.sin(a) * 1.76);
    group.add(strut, nut);
  }

  // Induction Heater Coil & Benchtop Digital Thermometer/Manometer
  const heaterMat = createGlowMaterial(0xf97316, 1.1);
  const heater = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.09, 14, 36), heaterMat);
  heater.rotation.x = Math.PI / 2;
  heater.position.y = 0.36;
  group.add(heater);

  const meter = buildDigitalInstrument(moduleId === 'P04' ? 'BAR / K' : 'TEMP °C', 0x38bdf8);
  meter.position.set(-2.5, 0.0, 0.8);
  meter.rotation.y = 0.45;
  group.add(meter);

  // Articulated Piston Head + Seals + Rod + Handle
  const pistonGroup = new THREE.Group();
  const pistonDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.58, 0.24, 36), chrome);
  const oRing = new THREE.Mesh(new THREE.TorusGeometry(1.59, 0.045, 10, 36), darkMetal);
  oRing.rotation.x = Math.PI / 2;
  const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.5, 18), chrome);
  pistonRod.position.y = 0.8;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 20), darkMetal);
  handle.position.y = 1.55;
  pistonGroup.add(pistonDisc, oRing, pistonRod, handle);
  pistonGroup.position.y = 3.1;
  group.add(pistonGroup);

  const extraGroup = new THREE.Group();
  group.add(extraGroup);

  // Module-specific detailed scientific sub-assemblies
  const irArrows: THREE.Mesh[] = [];
  let innerWallMat: THREE.MeshStandardMaterial | null = null;
  if (moduleId === 'P05') {
    pistonGroup.visible = false;
    innerWallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide });
    const innerFlask = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 2.45, 36), innerWallMat);
    innerFlask.position.y = 1.55;
    const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.14, 0.38, 28), createBrushedMetal(0xb45309, 0.65, 0.15));
    stopper.position.y = 2.95;
    const coffeeTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08, 1.08, 0.1, 32),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.18 })
    );
    coffeeTop.position.y = 2.75;
    extraGroup.add(innerFlask, stopper, coffeeTop);

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.85, 10), createGlowMaterial(0xf43f5e, 1.4));
      ray.rotation.z = -Math.PI / 2;
      ray.rotation.y = ang;
      ray.position.set(Math.cos(ang) * 2.1, 1.5 + (i % 2) * 0.5, Math.sin(ang) * 2.1);
      extraGroup.add(ray);
      irArrows.push(ray);
    }
  }

  let smokeRing: THREE.Mesh | null = null;
  if (moduleId === 'C01') {
    const standL = buildRetortStand(3.9, 3.6);
    standL.position.set(-2.3, 0, -0.4);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 4.8, 28, 1, true), createBorosilicateGlass(0xe0f2fe, 0.3));
    tube.rotation.z = Math.PI / 2;
    tube.position.set(0, 3.7, 0);
    const cottonL = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
    cottonL.position.set(-2.2, 3.7, 0);
    const cottonR = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), new THREE.MeshStandardMaterial({ color: 0xf43f5e }));
    cottonR.position.set(2.2, 3.7, 0);
    smokeRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.085, 14, 28), createGlowMaterial(0xf8fafc, 1.3));
    smokeRing.rotation.y = Math.PI / 2;
    smokeRing.position.set(0.6, 3.7, 0);
    extraGroup.add(standL, tube, cottonL, cottonR, smokeRing);
  }

  let energyRing: THREE.Group | null = null;
  if (moduleId === 'C05') {
    pistonGroup.visible = false;
    energyRing = buildMoleculeAssembly(
      [
        { pos: [-0.55, 1.75, 0], color: 0xf97316, radius: 0.28 },
        { pos: [0.55, 1.75, 0], color: 0xf97316, radius: 0.28 },
        { pos: [0, 2.45, 0.35], color: 0x38bdf8, radius: 0.24 },
        { pos: [0, 1.15, -0.35], color: 0x38bdf8, radius: 0.24 },
      ],
      [[0, 1], [0, 2], [1, 2], [0, 3], [1, 3]]
    );
    const burner = buildBunsenBurner();
    burner.group.position.set(2.5, 0, 0.6);
    extraGroup.add(energyRing, burner.group);
  }

  const catalystPellets: THREE.Mesh[] = [];
  if (moduleId === 'C06') {
    for (let i = 0; i < 9; i++) {
      const p = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), createMetalMaterial(0x94a3b8, 0.35, 0.85));
      p.position.set(Math.cos(i * 0.7) * 0.95, 0.56, Math.sin(i * 0.7) * 0.95);
      extraGroup.add(p);
      catalystPellets.push(p);
    }
  }

  // Instanced colliding gas/liquid/solid particles
  const count = 90;
  const pGeo = new THREE.SphereGeometry(0.11, 14, 14);
  const pMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.18, clearcoat: 0.6 });
  const particles = new THREE.InstancedMesh(pGeo, pMat, count);
  group.add(particles);

  const pos = Array.from({ length: count }, (_, i) =>
    new THREE.Vector3(((i % 7) - 3) * 0.32, 0.65 + Math.floor(i / 7) * 0.16, (((i * 3) % 7) - 3) * 0.32)
  );
  const vel = Array.from({ length: count }, (_, i) =>
    new THREE.Vector3(Math.sin(i * 1.7), Math.cos(i * 2.3), Math.sin(i * 3.1)).normalize()
  );
  const dummy = new THREE.Object3D();

  return {
    group,
    updateParams(nextParams) {
      params = { ...nextParams };
    },
    tick(dt, elapsed, sim) {
      const step = Math.min(dt, 0.05);
      let ceilingY = 3.05;
      let speed = 1.5;
      let solidLock = false;

      if (moduleId === 'P04') {
        const vol = params.volumeL ?? 4.5;
        ceilingY = 1.1 + (vol / 5.0) * 2.05;
        pistonGroup.position.y = ceilingY;
        speed = 1.2 + ((params.tempC ?? 20) / 120) * 2.6;
        heaterMat.emissiveIntensity = 0.3 + ((params.tempC ?? 20) / 120) * 1.8;
      } else if (moduleId === 'C01') {
        const heat = params.heatInput ?? 18;
        solidLock = heat < 20;
        ceilingY = heat < 35 ? 1.65 : 3.05;
        pistonGroup.position.y = ceilingY;
        speed = solidLock ? 0.35 : 0.7 + (heat / 100) * 3.2;
        heaterMat.emissiveIntensity = 0.2 + (heat / 100) * 2.0;
        if (smokeRing) {
          const mr = params.molMass ?? 56;
          smokeRing.position.x = THREE.MathUtils.lerp(1.3, -0.4, (72 - mr) / 68);
          smokeRing.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.08);
        }
      } else if (moduleId === 'C06') {
        const press = params.pressureAtm ?? 40;
        const temp = params.tempC ?? 625;
        const cat = params.catalystOn ?? 0;
        ceilingY = 3.05 - (press / 300) * 1.25;
        pistonGroup.position.y = ceilingY;
        speed = 0.8 + ((temp - 200) / 450) * 2.8;
        heaterMat.emissiveIntensity = 0.4 + ((temp - 200) / 450) * 1.8;
        catalystPellets.forEach((p) => {
          (p.material as THREE.MeshStandardMaterial).emissive.setHex(cat ? 0x10b981 : 0x000000);
          (p.material as THREE.MeshStandardMaterial).emissiveIntensity = cat ? 1.1 : 0;
        });
      } else if (moduleId === 'C05') {
        const dh = (params.bondsBroken ?? 480) - (params.bondsFormed ?? 430);
        const exo = dh < 0;
        speed = exo ? 2.4 : 1.0;
        pMat.color.setHex(exo ? 0xf97316 : 0x38bdf8);
        pMat.emissive.setHex(exo ? 0xea580c : 0x0284c7);
        if (energyRing) {
          energyRing.rotation.y = elapsed * 0.9;
        }
      } else if (moduleId === 'P05') {
        const finish = params.surfaceFinish ?? 0;
        const loss = Number(sim.visualState.totalLoss ?? 30);
        if (innerWallMat) {
          innerWallMat.color.setHex(finish === 1 ? 0xe2e8f0 : 0x0f172a);
          innerWallMat.metalness = finish === 1 ? 0.95 : 0.15;
          innerWallMat.roughness = finish === 1 ? 0.1 : 0.85;
        }
        speed = 0.7 + (loss / 40) * 1.8;
        irArrows.forEach((a, idx) => {
          const pulse = (elapsed * (0.6 + loss / 30) + idx * 0.2) % 1;
          const r = 1.6 + pulse * 1.1;
          const ang = (idx / 8) * Math.PI * 2;
          a.position.x = Math.cos(ang) * r;
          a.position.z = Math.sin(ang) * r;
          a.scale.setScalar(Math.max(0.25, loss / 35));
        });
      }

      for (let i = 0; i < count; i++) {
        if (solidLock) {
          const gx = ((i % 4) - 1.5) * 0.36;
          const gy = 0.65 + Math.floor((i % 16) / 4) * 0.24;
          const gz = (Math.floor(i / 16) - 2) * 0.36;
          dummy.position.set(
            gx + Math.sin(elapsed * 18 + i) * 0.03,
            gy + Math.cos(elapsed * 16 + i) * 0.03,
            gz
          );
        } else {
          pos[i].addScaledVector(vel[i], step * speed);
          const rXZ = Math.hypot(pos[i].x, pos[i].z);
          if (rXZ > 1.38) {
            const nx = pos[i].x / rXZ;
            const nz = pos[i].z / rXZ;
            pos[i].x = nx * 1.38;
            pos[i].z = nz * 1.38;
            vel[i].x *= -1;
            vel[i].z *= -1;
          }
          if (pos[i].y < 0.5) {
            pos[i].y = 0.5;
            vel[i].y = Math.abs(vel[i].y);
          }
          if (pos[i].y > ceilingY - 0.18) {
            pos[i].y = ceilingY - 0.18;
            vel[i].y = -Math.abs(vel[i].y);
          }
          dummy.position.copy(pos[i]);
        }
        dummy.updateMatrix();
        particles.setMatrixAt(i, dummy.matrix);
      }
      particles.instanceMatrix.needsUpdate = true;
    },
  };
}
