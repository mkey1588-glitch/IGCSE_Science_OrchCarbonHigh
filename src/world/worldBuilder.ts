import * as THREE from 'three';
import { ALL_MODULES, DISTRICT_MAP, DISTRICTS, SCANNER_LANDMARKS, SYNTHESIS_QUESTS } from '../data';
import { Discipline, DistrictId } from '../types/science';

export interface BeaconHandle {
  kind: 'module' | 'synthesis' | 'landmark';
  id: string;
  districtId: DistrictId;
  discipline?: Discipline;
  worldPos: THREE.Vector3;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
}

export interface WorldHandles {
  root: THREE.Group;
  waterUniforms: { uTime: { value: number }; uSunColor: { value: THREE.Color } };
  beacons: BeaconHandle[];
  turbines: THREE.Group[];
  lighthouseBeam: THREE.Mesh;
  tramGroup: THREE.Group;
  ferryGroup: THREE.Group;
  treeMesh: THREE.InstancedMesh;
}

const DISCIPLINE_COLOR: Record<Discipline, number> = {
  biology: 0x10b981,
  chemistry: 0x38bdf8,
  physics: 0xa855f7,
};

export function getTerrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  // Central harbor bay radius ~17 -> underwater, outer ring 18..58 -> coastal terrain
  if (r < 17) return -1.6;
  const ring = Math.sin(Math.min(1, (r - 17) / 36) * Math.PI);
  const northCliff = z < -28 ? Math.min(3.5, (-28 - z) * 0.16) : 0;
  return Math.max(0.15, ring * 1.4 + northCliff);
}

export function buildVeridiaWorld(): WorldHandles {
  const root = new THREE.Group();
  const beacons: BeaconHandle[] = [];
  const turbines: THREE.Group[] = [];

  // 1. Custom GLSL Animated Ocean Water
  const waterUniforms = {
    uTime: { value: 0 },
    uSunColor: { value: new THREE.Color(0xbae6fd) },
  };
  const waterGeo = new THREE.PlaneGeometry(240, 240, 64, 64);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float w = sin(pos.x * 0.22 + uTime * 1.3) * 0.14 + cos(pos.z * 0.19 + uTime * 1.1) * 0.14;
        pos.y += w;
        vWave = w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSunColor;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vec3 deep = vec3(0.03, 0.16, 0.30);
        vec3 shallow = vec3(0.05, 0.42, 0.58);
        vec3 col = mix(deep, shallow, clamp(vWave * 2.5 + 0.5, 0.0, 1.0));
        col += uSunColor * smoothstep(0.15, 0.28, vWave) * 0.22;
        gl_FragColor = vec4(col, 0.90);
      }
    `,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = -0.35;
  root.add(water);

  // 2. Sculpted Coastal Ring Island
  const terrainGeo = new THREE.PlaneGeometry(132, 132, 96, 96);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cSand = new THREE.Color(0xd6c79c);
  const cGrass = new THREE.Color(0x1e5c45);
  const cRock = new THREE.Color(0x334155);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = getTerrainHeight(x, z);
    posAttr.setY(i, h);
    const col = h < 0.2 ? cSand : h > 2.1 ? cRock : cGrass;
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.05 });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  root.add(terrain);

  // 3. Harbor Promenade Ring & Pier Docks
  const ringRoad = new THREE.Mesh(
    new THREE.RingGeometry(24, 27, 64),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75, side: THREE.DoubleSide })
  );
  ringRoad.rotation.x = -Math.PI / 2;
  ringRoad.position.y = 0.88;
  root.add(ringRoad);

  // 4. District Architectural Landmarks
  for (const dist of DISTRICTS) {
    const [cx, cz] = dist.center;
    const baseY = getTerrainHeight(cx, cz);
    const dGroup = new THREE.Group();
    dGroup.position.set(cx, baseY, cz);

    // District Plaza Pad
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(8.8, 9.2, 0.28, 32),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.3 })
    );
    plaza.position.y = 0.05;
    plaza.receiveShadow = true;
    dGroup.add(plaza);

    const accentMat = new THREE.MeshStandardMaterial({
      color: dist.accentHex,
      emissive: dist.accentHex,
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });

    if (dist.id === 'kitchen') {
      const cafe = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.2, 4.2), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 }));
      cafe.position.set(0, 1.6, 2.2);
      cafe.castShadow = true;
      const awning = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.25, 2.2), accentMat);
      awning.position.set(0, 2.5, -0.2);
      dGroup.add(cafe, awning);
    } else if (dist.id === 'conservatory') {
      const dome = new THREE.Mesh(
        new THREE.IcosahedronGeometry(4.8, 1),
        new THREE.MeshPhysicalMaterial({ color: 0x34d399, transparent: true, opacity: 0.42, roughness: 0.15, wireframe: false })
      );
      dome.position.set(0, 1.2, 0);
      const wire = new THREE.Mesh(
        new THREE.IcosahedronGeometry(4.86, 1),
        new THREE.MeshStandardMaterial({ color: 0x10b981, wireframe: true })
      );
      wire.position.set(0, 1.2, 0);
      dGroup.add(dome, wire);
    } else if (dist.id === 'clinic') {
      const clinic = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.8, 4.5), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 }));
      clinic.position.set(0, 1.9, 0);
      clinic.castShadow = true;
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.6, 0.25), accentMat);
      crossV.position.set(0, 2.5, 2.35);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 0.25), accentMat);
      crossH.position.set(0, 2.5, 2.35);
      dGroup.add(clinic, crossV, crossH);
    } else if (dist.id === 'foundry') {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(6.5, 4.0, 5.0), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.55 }));
      hall.position.set(0, 2.0, 0);
      hall.castShadow = true;
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 6.2, 16), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      stack.position.set(2.2, 3.1, -1.5);
      dGroup.add(hall, stack);
    } else if (dist.id === 'grid') {
      const sub = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.6, 4.0), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6 }));
      sub.position.set(0, 1.3, 0);
      dGroup.add(sub);
    } else if (dist.id === 'observatory') {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 3.8, 24), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4 }));
      tower.position.set(0, 1.9, 0);
      const obsDome = new THREE.Mesh(new THREE.SphereGeometry(3.25, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), accentMat);
      obsDome.position.set(0, 3.7, 0);
      dGroup.add(tower, obsDome);
    }

    // Mentor NPC pillar
    const npcBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.9, 6, 12), accentMat);
    npcBody.position.set(0, 1.0, 3.2);
    dGroup.add(npcBody);

    root.add(dGroup);
  }

  // 5. Lighthouse + Spinning Offshore Wind Turbines + Tram + Bay Ferry
  const lighthouse = new THREE.Group();
  lighthouse.position.set(-22, getTerrainHeight(-22, 12), 12);
  const lhTower = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 10, 20), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
  lhTower.position.y = 5;
  lhTower.castShadow = true;
  const lhLamp = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 16), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 2.0 }));
  lhLamp.position.y = 10.4;
  const lighthouseBeam = new THREE.Mesh(
    new THREE.ConeGeometry(3.2, 22, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
  );
  lighthouseBeam.rotation.z = Math.PI / 2;
  lighthouseBeam.position.set(11, 10.4, 0);
  lighthouse.add(lhTower, lhLamp, lighthouseBeam);
  root.add(lighthouse);

  for (let i = 0; i < 4; i++) {
    const tGroup = new THREE.Group();
    tGroup.position.set(-48 - i * 4, 0.5, 4 + (i - 1.5) * 9);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 11, 12), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
    mast.position.y = 5.5;
    const rotor = new THREE.Group();
    rotor.position.set(0.35, 11, 0);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.2, 0.35), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
      const ang = (b / 3) * Math.PI * 2;
      blade.position.set(0, Math.cos(ang) * 2.1, Math.sin(ang) * 2.1);
      blade.rotation.x = -ang;
      rotor.add(blade);
    }
    tGroup.add(mast, rotor);
    root.add(tGroup);
    turbines.push(rotor);
  }

  const tramGroup = new THREE.Group();
  const tramBody = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 3.2), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4 }));
  tramBody.position.y = 1.5;
  tramGroup.add(tramBody);
  root.add(tramGroup);

  const ferryGroup = new THREE.Group();
  const ferryHull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 5.2), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
  ferryHull.position.y = 0.25;
  const ferryCabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 2.4), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.35 }));
  ferryCabin.position.y = 1.1;
  ferryGroup.add(ferryHull, ferryCabin);
  root.add(ferryGroup);

  // 6. Instanced Stylized Coastal Trees
  const treeCount = 70;
  const treeGeo = new THREE.ConeGeometry(0.95, 3.4, 7);
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
  const treeMesh = new THREE.InstancedMesh(treeGeo, treeMat, treeCount);
  treeMesh.castShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < treeCount; i++) {
    const a = (i / treeCount) * Math.PI * 2 + 0.13;
    const rad = 45 + (i % 5) * 3.5;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    dummy.position.set(x, getTerrainHeight(x, z) + 1.5, z);
    dummy.scale.setScalar(0.85 + (i % 3) * 0.28);
    dummy.updateMatrix();
    treeMesh.setMatrixAt(i, dummy.matrix);
  }
  root.add(treeMesh);

  // 7. Spawn 45 Quest Beacons + 12 Synthesis Beacons + 12 Scanner Landmarks
  for (const mod of ALL_MODULES) {
    const dist = DISTRICT_MAP[mod.districtId];
    const wx = dist.center[0] + mod.worldOffset[0];
    const wz = dist.center[1] + mod.worldOffset[1];
    const wy = getTerrainHeight(wx, wz);

    const g = new THREE.Group();
    g.position.set(wx, wy, wz);
    const col = DISCIPLINE_COLOR[mod.discipline];

    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.8, 0.35, 16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.35 })
    );
    ped.position.y = 0.18;

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.5, roughness: 0.2 })
    );
    core.position.y = 1.45;
    core.userData = { beaconId: mod.id, beaconKind: 'module' };

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.05, 8, 24),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.2 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.42;

    g.add(ped, core, ring);
    root.add(g);
    beacons.push({
      kind: 'module',
      id: mod.id,
      districtId: mod.districtId,
      discipline: mod.discipline,
      worldPos: new THREE.Vector3(wx, wy, wz),
      group: g,
      coreMesh: core,
      ringMesh: ring,
    });
  }

  for (const syn of SYNTHESIS_QUESTS) {
    const dist = DISTRICT_MAP[syn.districtId];
    const wx = dist.center[0] + syn.worldOffset[0];
    const wz = dist.center[1] + syn.worldOffset[1];
    const wy = getTerrainHeight(wx, wz);

    const g = new THREE.Group();
    g.position.set(wx, wy, wz);
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.6 })
    );
    core.position.y = 1.7;
    core.userData = { beaconId: syn.id, beaconKind: 'synthesis' };

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.3 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.48;
    g.add(core, ring);
    root.add(g);
    beacons.push({
      kind: 'synthesis',
      id: syn.id,
      districtId: syn.districtId,
      worldPos: new THREE.Vector3(wx, wy, wz),
      group: g,
      coreMesh: core,
      ringMesh: ring,
    });
  }

  for (const lm of SCANNER_LANDMARKS) {
    const dist = DISTRICT_MAP[lm.districtId];
    const wx = dist.center[0] + lm.worldOffset[0];
    const wz = dist.center[1] + lm.worldOffset[1];
    const wy = getTerrainHeight(wx, wz);
    const g = new THREE.Group();
    g.position.set(wx, wy, wz);
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.9, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.1 })
    );
    core.position.y = 0.65;
    core.userData = { beaconId: lm.id, beaconKind: 'landmark' };
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.8, 20),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.16;
    g.add(core, ring);
    root.add(g);
    beacons.push({
      kind: 'landmark',
      id: lm.id,
      districtId: lm.districtId,
      worldPos: new THREE.Vector3(wx, wy, wz),
      group: g,
      coreMesh: core,
      ringMesh: ring,
    });
  }

  return {
    root,
    waterUniforms,
    beacons,
    turbines,
    lighthouseBeam,
    tramGroup,
    ferryGroup,
    treeMesh,
  };
}
