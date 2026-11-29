import * as THREE from 'three';
import { LabSceneController } from './types';
import { createGlassMaterial, createGlowMaterial, createMetalMaterial, createStudioPedestal } from './labUtils';
import { SimulationOutput } from '../../types/science';

export function buildParticleThermalScene(
  moduleId: string,
  initialParams: Record<string, number>,
  _initialSim: SimulationOutput
): LabSceneController {
  const group = new THREE.Group();
  group.add(createStudioPedestal(moduleId.startsWith('P') ? 0xa855f7 : 0x38bdf8));

  let params = { ...initialParams };

  // Main glass cylinder / chamber
  const chamber = new THREE.Mesh(
    new THREE.CylinderGeometry(1.7, 1.7, 3.0, 32, 1, true),
    createGlassMaterial(0xdbeafe, 0.22)
  );
  chamber.position.y = 1.65;
  group.add(chamber);

  const basePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(1.76, 1.82, 0.22, 32),
    createMetalMaterial(0x334155, 0.4, 0.7)
  );
  basePlate.position.y = 0.12;
  group.add(basePlate);

  // Heater glow coil under chamber
  const heaterMat = createGlowMaterial(0xf97316, 1.1);
  const heater = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.08, 12, 32), heaterMat);
  heater.rotation.x = Math.PI / 2;
  heater.position.y = 0.24;
  group.add(heater);

  // Movable Piston (used in P04, C01, C06)
  const piston = new THREE.Mesh(
    new THREE.CylinderGeometry(1.62, 1.62, 0.22, 32),
    createMetalMaterial(0x64748b, 0.28, 0.85)
  );
  piston.position.y = 3.1;
  group.add(piston);

  const pistonRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 1.4, 16),
    createMetalMaterial(0xcbd5e1, 0.2, 0.9)
  );
  pistonRod.position.y = 3.85;
  group.add(pistonRod);

  // Secondary apparatus elements depending on module
  const extraGroup = new THREE.Group();
  group.add(extraGroup);

  // For P05 vacuum flask: outer metallic shell + matte/silver inner sleeve + escaping IR rays
  const irArrows: THREE.Mesh[] = [];
  let innerWallMat: THREE.MeshStandardMaterial | null = null;
  if (moduleId === 'P05') {
    piston.visible = false;
    pistonRod.visible = false;
    innerWallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide });
    const innerFlask = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.5, 32), innerWallMat);
    innerFlask.position.y = 1.45;
    extraGroup.add(innerFlask);

    const coffeeTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1.12, 1.12, 0.1, 32),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.2 })
    );
    coffeeTop.position.y = 2.68;
    extraGroup.add(coffeeTop);

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const ray = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.85, 8),
        createGlowMaterial(0xf43f5e, 1.5)
      );
      ray.rotation.z = Math.PI / 2;
      ray.rotation.y = ang;
      ray.position.set(Math.cos(ang) * 2.1, 1.5 + (i % 2) * 0.5, Math.sin(ang) * 2.1);
      extraGroup.add(ray);
      irArrows.push(ray);
    }
  }

  // For C01: horizontal NH3 / HCl diffusion glass tube with white smoke ring
  let smokeRing: THREE.Mesh | null = null;
  if (moduleId === 'C01') {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 5.2, 24),
      createGlassMaterial(0xe0f2fe, 0.28)
    );
    tube.rotation.z = Math.PI / 2;
    tube.position.set(0, 3.8, 0);
    extraGroup.add(tube);

    smokeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.09, 12, 28),
      createGlowMaterial(0xf8fafc, 1.2)
    );
    smokeRing.rotation.y = Math.PI / 2;
    smokeRing.position.set(0.6, 3.8, 0);
    extraGroup.add(smokeRing);
  }

  // For C05: Exothermic/Endothermic energy crystal core + catalyst ring
  let energyRing: THREE.Mesh | null = null;
  if (moduleId === 'C05') {
    piston.visible = false;
    pistonRod.visible = false;
    energyRing = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.65, 0.14, 64, 12),
      createGlowMaterial(0xf97316, 1.4)
    );
    energyRing.position.y = 1.65;
    extraGroup.add(energyRing);
  }

  // For C06: Haber catalyst mesh pellets inside chamber
  const catalystPellets: THREE.Mesh[] = [];
  if (moduleId === 'C06') {
    for (let i = 0; i < 7; i++) {
      const p = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.22),
        createMetalMaterial(0x94a3b8, 0.4, 0.85)
      );
      p.position.set(Math.cos(i * 0.9) * 0.9, 0.5, Math.sin(i * 0.9) * 0.9);
      extraGroup.add(p);
      catalystPellets.push(p);
    }
  }

  // Instanced colliding gas/liquid/solid particles
  const count = 84;
  const pGeo = new THREE.SphereGeometry(0.11, 14, 14);
  const pMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7, roughness: 0.2 });
  const particles = new THREE.InstancedMesh(pGeo, pMat, count);
  group.add(particles);

  const pos = Array.from({ length: count }, (_, i) =>
    new THREE.Vector3(
      ((i % 7) - 3) * 0.34,
      0.5 + Math.floor(i / 7) * 0.18,
      (((i * 3) % 7) - 3) * 0.34
    )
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
      // Determine ceiling height and speed from module
      let ceilingY = 3.0;
      let speed = 1.5;
      let solidLock = false;

      if (moduleId === 'P04') {
        const vol = params.volumeL ?? 4.5;
        ceilingY = 1.0 + (vol / 5.0) * 2.1;
        piston.position.y = ceilingY + 0.1;
        pistonRod.position.y = ceilingY + 0.85;
        speed = 1.2 + ((params.tempC ?? 20) / 120) * 2.6;
        heaterMat.emissiveIntensity = 0.3 + ((params.tempC ?? 20) / 120) * 1.8;
      } else if (moduleId === 'C01') {
        const heat = params.heatInput ?? 18;
        solidLock = heat < 20;
        ceilingY = heat < 35 ? 1.5 : 3.0;
        piston.position.y = ceilingY + 0.1;
        pistonRod.position.y = ceilingY + 0.85;
        speed = solidLock ? 0.35 : 0.7 + (heat / 100) * 3.2;
        heaterMat.emissiveIntensity = 0.2 + (heat / 100) * 2.0;
        if (smokeRing) {
          const mr = params.molMass ?? 56;
          smokeRing.position.x = THREE.MathUtils.lerp(1.4, -0.4, (72 - mr) / 68);
          smokeRing.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.08);
        }
      } else if (moduleId === 'C06') {
        const press = params.pressureAtm ?? 40;
        const temp = params.tempC ?? 625;
        const cat = params.catalystOn ?? 0;
        ceilingY = 3.0 - (press / 300) * 1.3;
        piston.position.y = ceilingY + 0.1;
        pistonRod.position.y = ceilingY + 0.85;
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
          energyRing.rotation.x = elapsed * 0.7;
          energyRing.rotation.y = elapsed * 1.1;
          const mat = energyRing.material as THREE.MeshStandardMaterial;
          mat.color.setHex(exo ? 0xf97316 : 0x38bdf8);
          mat.emissive.setHex(exo ? 0xf97316 : 0x38bdf8);
        }
      } else if (moduleId === 'P05') {
        const finish = params.surfaceFinish ?? 0;
        const loss = Number(sim.visualState.totalLoss ?? 30);
        if (innerWallMat) {
          innerWallMat.color.setHex(finish === 1 ? 0xe2e8f0 : 0x0f172a);
          innerWallMat.metalness = finish === 1 ? 0.95 : 0.15;
          innerWallMat.roughness = finish === 1 ? 0.12 : 0.85;
        }
        speed = 0.7 + (loss / 40) * 1.8;
        irArrows.forEach((a, idx) => {
          const pulse = ((elapsed * (0.6 + loss / 30) + idx * 0.2) % 1);
          const r = 1.6 + pulse * 1.1;
          const ang = (idx / 8) * Math.PI * 2;
          a.position.x = Math.cos(ang) * r;
          a.position.z = Math.sin(ang) * r;
          a.scale.setScalar(Math.max(0.25, loss / 35));
        });
      }

      // Animate particles
      for (let i = 0; i < count; i++) {
        if (solidLock) {
          const gx = ((i % 4) - 1.5) * 0.36;
          const gy = 0.55 + Math.floor((i % 16) / 4) * 0.24;
          const gz = (Math.floor(i / 16) - 2) * 0.36;
          dummy.position.set(
            gx + Math.sin(elapsed * 18 + i) * 0.03,
            gy + Math.cos(elapsed * 16 + i) * 0.03,
            gz
          );
        } else {
          pos[i].addScaledVector(vel[i], step * speed);
          const rXZ = Math.hypot(pos[i].x, pos[i].z);
          if (rXZ > 1.42) {
            const nx = pos[i].x / rXZ;
            const nz = pos[i].z / rXZ;
            pos[i].x = nx * 1.42;
            pos[i].z = nz * 1.42;
            vel[i].x *= -1;
            vel[i].z *= -1;
          }
          if (pos[i].y < 0.38) {
            pos[i].y = 0.38;
            vel[i].y = Math.abs(vel[i].y);
          }
          if (pos[i].y > ceilingY - 0.15) {
            pos[i].y = ceilingY - 0.15;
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
