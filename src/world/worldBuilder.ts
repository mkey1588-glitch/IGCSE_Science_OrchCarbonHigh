import * as THREE from 'three';
import { ALL_MODULES, DISTRICT_MAP, DISTRICTS, SCANNER_LANDMARKS, SYNTHESIS_QUESTS } from '../data';
import { Discipline, DistrictId } from '../types/science';
import {
  animateCharacter,
  ArticulatedCharacterHandle,
  buildArticulatedCharacter,
  buildDetailedTree,
  buildQuestPedestal,
  buildStreetLamp,
} from '../graphics/modelFactory';
import {
  createBorosilicateGlass,
  createBrushedMetal,
  getCobbleTexture,
  getFacadeTexture,
  getRoofTileTexture,
  getWoodPlankTexture,
} from '../graphics/pbrMaterials';

export interface BeaconHandle {
  kind: 'module' | 'synthesis' | 'landmark';
  id: string;
  districtId: DistrictId;
  discipline?: Discipline;
  worldPos: THREE.Vector3;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  outerRing: THREE.Mesh;
}

export interface WorldHandles {
  root: THREE.Group;
  waterUniforms: { uTime: { value: number }; uSunColor: { value: THREE.Color } };
  skyUniforms: { uTopColor: { value: THREE.Color }; uHorizonColor: { value: THREE.Color } };
  clouds: THREE.Group[];
  stars: THREE.Points;
  beacons: BeaconHandle[];
  turbines: THREE.Group[];
  lighthouseBeam: THREE.Mesh;
  tramGroup: THREE.Group;
  ferryGroup: THREE.Group;
  mentors: ArticulatedCharacterHandle[];
  colliders: THREE.Box3[];
  animateWorld: (elapsed: number, isNight: boolean) => void;
}

const DISCIPLINE_COLOR: Record<Discipline, { num: number; hex: string }> = {
  biology: { num: 0x10b981, hex: '#10b981' },
  chemistry: { num: 0x38bdf8, hex: '#38bdf8' },
  physics: { num: 0xa855f7, hex: '#a855f7' },
};

export function getTerrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r <= 16 || r >= 54) return -2.0;
  const u = (r - 16) / 38;
  const arch = Math.sin(u * Math.PI) * 2.4 - 0.35;
  const northCliff = z < -28 && r < 50 ? Math.min(3.2, (-28 - z) * 0.15) : 0;
  return arch + northCliff;
}

function addPitchedBuilding(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  z: number,
  wallHex: string,
  roofHex: string
) {
  const wallTex = getFacadeTexture(wallHex);
  const roofTex = getRoofTileTexture(roofHex);
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallTex ? 0xffffff : wallHex,
    map: wallTex ?? null,
    roughness: 0.72,
    metalness: 0.08,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.set(x, h / 2, z);
  body.castShadow = true;
  body.receiveShadow = true;
  parent.add(body);

  const roofMat = new THREE.MeshStandardMaterial({
    color: roofTex ? 0xffffff : roofHex,
    map: roofTex ?? null,
    roughness: 0.65,
  });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.42, 4), roofMat);
  roof.position.set(x, h + h * 0.21, z);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  parent.add(roof);
}

export function buildVeridiaWorld(): WorldHandles {
  const root = new THREE.Group();
  const beacons: BeaconHandle[] = [];
  const turbines: THREE.Group[] = [];
  const clouds: THREE.Group[] = [];
  const mentors: ArticulatedCharacterHandle[] = [];
  const colliders: THREE.Box3[] = [];

  // 1. Procedural Gradient Sky Dome + Stars + Cloud Clusters
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x0b2545) },
    uHorizonColor: { value: new THREE.Color(0x38bdf8) },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(165, 32, 20),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y * 1.4, 0.0, 1.0);
          gl_FragColor = vec4(mix(uHorizonColor, uTopColor, pow(h, 0.65)), 1.0);
        }
      `,
    })
  );
  root.add(skyDome);

  const starCount = 260;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = (i * 2.39996) % (Math.PI * 2);
    const phi = Math.acos(0.15 + ((i * 0.618) % 0.85));
    const r = 148;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xf8fafc, size: 1.1, transparent: true, opacity: 0.0 })
  );
  root.add(stars);

  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9, transparent: true, opacity: 0.86 });
  for (let i = 0; i < 16; i++) {
    const cg = new THREE.Group();
    const ang = (i / 16) * Math.PI * 2;
    const rad = 68 + (i % 3) * 18;
    cg.position.set(Math.cos(ang) * rad, 32 + (i % 4) * 4, Math.sin(ang) * rad);
    for (let p = 0; p < 4; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.8 - p * 0.35, 12, 12), cloudMat);
      puff.position.set((p - 1.5) * 2.1, (p % 2) * 0.7, ((p * 3) % 2 - 0.5) * 1.4);
      puff.scale.set(1.3, 0.72, 1.0);
      cg.add(puff);
    }
    root.add(cg);
    clouds.push(cg);
  }

  // 2. Enhanced GLSL Animated Ocean Water
  const waterUniforms = {
    uTime: { value: 0 },
    uSunColor: { value: new THREE.Color(0xbae6fd) },
  };
  const waterGeo = new THREE.PlaneGeometry(600, 600, 96, 96);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec3 pos = position;
        float w1 = sin(pos.x * 0.24 + uTime * 1.4) * 0.14;
        float w2 = cos(pos.z * 0.21 + uTime * 1.15) * 0.14;
        float w3 = sin((pos.x + pos.z) * 0.42 - uTime * 1.9) * 0.06;
        pos.y += w1 + w2 + w3;
        vWave = w1 + w2 + w3;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunColor;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        float dist = length(vWorldPos.xz);
        vec3 deep = vec3(0.02, 0.14, 0.28);
        vec3 shallow = vec3(0.05, 0.48, 0.65);
        float shore = 1.0 - smoothstep(13.0, 22.0, abs(dist - 16.5));
        vec3 col = mix(deep, shallow, clamp(vWave * 2.0 + 0.45 + shore * 0.35, 0.0, 1.0));
        col += uSunColor * smoothstep(0.14, 0.30, vWave) * 0.32;
        gl_FragColor = vec4(col, 0.92);
      }
    `,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = -0.25;
  root.add(water);

  // 3. Sculpted Coastal Island Terrain + Harbor Cobblestone Promenade
  const terrainGeo = new THREE.PlaneGeometry(136, 136, 112, 112);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cSeabed = new THREE.Color(0x082f49);
  const cSand = new THREE.Color(0xe5d3a8);
  const cGrass = new THREE.Color(0x1f6e4b);
  const cHigh = new THREE.Color(0x165a3c);
  const cRock = new THREE.Color(0x475569);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = getTerrainHeight(x, z);
    posAttr.setY(i, h);
    const col = h < -0.5 ? cSeabed : h < 0.25 ? cSand : h > 2.2 ? cRock : h > 1.3 ? cHigh : cGrass;
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.04 })
  );
  terrain.receiveShadow = true;
  root.add(terrain);

  const cobbleTex = getCobbleTexture();
  const ringRoad = new THREE.Mesh(
    new THREE.RingGeometry(23.5, 27.5, 72),
    new THREE.MeshStandardMaterial({
      color: cobbleTex ? 0xffffff : 0x334155,
      map: cobbleTex ?? null,
      roughness: 0.78,
      side: THREE.DoubleSide,
    })
  );
  ringRoad.rotation.x = -Math.PI / 2;
  ringRoad.position.y = getTerrainHeight(25.5, 0) + 0.08;
  ringRoad.receiveShadow = true;
  root.add(ringRoad);

  // Wooden Harbor Piers extending into central bay
  const woodTex = getWoodPlankTexture();
  const woodMat = new THREE.MeshStandardMaterial({
    color: woodTex ? 0xffffff : 0x78350f,
    map: woodTex ?? null,
    roughness: 0.8,
  });
  for (let p = 0; p < 3; p++) {
    const a = (p / 3) * Math.PI * 2 + 0.4;
    const pier = new THREE.Group();
    pier.position.set(Math.cos(a) * 16.5, 0.35, Math.sin(a) * 16.5);
    pier.rotation.y = -a + Math.PI / 2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 9.0), woodMat);
    deck.receiveShadow = true;
    pier.add(deck);
    for (let b = -3; b <= 3; b += 3) {
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.3, 10), woodMat);
      postL.position.set(-1.35, 0.2, b);
      const postR = postL.clone();
      postR.position.x = 1.35;
      pier.add(postL, postR);
    }
    root.add(pier);
  }

  // 4. Multi-Part Architectural Complexes for All 6 Districts (placed on outer plaza edge facing inward!)
  const chrome = createBrushedMetal(0xcbd5e1, 0.25, 0.85);
  for (const dist of DISTRICTS) {
    const [cx, cz] = dist.center;
    const baseY = getTerrainHeight(cx, cz);
    const dGroup = new THREE.Group();
    dGroup.position.set(cx, baseY, cz);

    // Orient district group so +Z points away from harbor center (buildings sit at +Z edge, leaving -Z promenade wide open!)
    const outAngle = Math.atan2(cx, cz);
    dGroup.rotation.y = outAngle;

    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(9.4, 9.9, 0.3, 36),
      new THREE.MeshStandardMaterial({
        color: cobbleTex ? 0x94a3b8 : 0x1e293b,
        map: cobbleTex ?? null,
        roughness: 0.65,
        metalness: 0.2,
      })
    );
    plaza.position.y = 0.08;
    plaza.receiveShadow = true;
    dGroup.add(plaza);

    const plazaTrim = new THREE.Mesh(
      new THREE.TorusGeometry(9.45, 0.09, 10, 48),
      new THREE.MeshStandardMaterial({ color: dist.accentHex, emissive: dist.accentHex, emissiveIntensity: 0.85 })
    );
    plazaTrim.rotation.x = Math.PI / 2;
    plazaTrim.position.y = 0.22;
    dGroup.add(plazaTrim);

    if (dist.id === 'kitchen') {
      // Two-story Harbor Café + Striped Awning + Bistro Parasols + Eco-Laundromat
      addPitchedBuilding(dGroup, 6.2, 4.2, 4.2, -1.8, 5.2, '#475569', '#b45309');
      addPitchedBuilding(dGroup, 4.4, 3.2, 3.8, 3.8, 4.8, '#334155', '#0284c7');
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 0.22, 1.9),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 })
      );
      awning.position.set(-1.8, 2.4, 2.3);
      dGroup.add(awning);
      for (const tx of [-3.2, -0.4]) {
        const table = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.15, 0.8, 16), chrome);
        table.position.set(tx, 0.55, 1.5);
        const parasol = new THREE.Mesh(
          new THREE.ConeGeometry(1.1, 0.55, 8),
          new THREE.MeshStandardMaterial({ color: tx < -1 ? 0xef4444 : 0x0ea5e9 })
        );
        parasol.position.set(tx, 2.1, 1.5);
        dGroup.add(table, parasol);
      }
      colliders.push(new THREE.Box3(new THREE.Vector3(cx - 6, 0, cz + 2), new THREE.Vector3(cx + 6, 8, cz + 8)));
    } else if (dist.id === 'conservatory') {
      // Grand Geodesic Biodome + Vertical Strawberry LED Racks
      const ringWall = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.1, 1.2, 24), createBrushedMetal(0x334155, 0.5, 0.5));
      ringWall.position.set(0, 0.6, 7.6);
      const glassDome = new THREE.Mesh(
        new THREE.SphereGeometry(4.7, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
        createBorosilicateGlass(0x6ee7b7, 0.34)
      );
      glassDome.position.set(0, 1.15, 7.6);
      const ribs = new THREE.Mesh(
        new THREE.IcosahedronGeometry(4.76, 1),
        new THREE.MeshStandardMaterial({ color: 0x10b981, wireframe: true })
      );
      ribs.position.set(0, 1.15, 7.6);
      const innerRack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.8, 0.8, 3.2, 12),
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.0 })
      );
      innerRack.position.set(0, 1.8, 7.6);
      dGroup.add(ringWall, glassDome, ribs, innerRack);
    } else if (dist.id === 'clinic') {
      // Curved Modern Hospital Wing + Helipad + Rotating DNA Tower
      addPitchedBuilding(dGroup, 7.2, 4.6, 4.4, 0, 5.0, '#e2e8f0', '#0284c7');
      const crossV = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 1.6, 0.25),
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 1.2 })
      );
      crossV.position.set(0, 3.0, 2.75);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.25), crossV.material);
      crossH.position.set(0, 3.0, 2.75);
      const sprintLane = new THREE.Mesh(
        new THREE.BoxGeometry(11.0, 0.08, 2.2),
        new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.75 })
      );
      sprintLane.position.set(0, 0.22, -4.5);
      dGroup.add(crossV, crossH, sprintLane);
    } else if (dist.id === 'foundry') {
      // Foundry Hall + Multi-Tray Distillation Tower + Storage Spheres
      addPitchedBuilding(dGroup, 6.8, 4.4, 4.5, -1.6, 5.2, '#334155', '#475569');
      const distTower = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 7.6, 20), chrome);
      distTower.position.set(3.4, 3.8, 4.5);
      for (let ty = 1.6; ty <= 6.2; ty += 1.5) {
        const catwalk = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.08, 8, 24), createBrushedMetal(0xf59e0b, 0.4, 0.7));
        catwalk.rotation.x = Math.PI / 2;
        catwalk.position.set(3.4, ty, 4.5);
        dGroup.add(catwalk);
      }
      const sphereTank = new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 20), chrome);
      sphereTank.position.set(4.8, 1.35, 1.8);
      dGroup.add(distTower, sphereTank);
    } else if (dist.id === 'grid') {
      // 132 kV Substation + Lattice Pylon + Transformer Coils
      addPitchedBuilding(dGroup, 5.4, 3.2, 3.8, 0, 5.2, '#1e293b', '#6d28d9');
      for (const px of [-2.4, 2.4]) {
        const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 2.4, 16), chrome);
        coil.position.set(px, 1.2, 2.6);
        const cap = new THREE.Mesh(
          new THREE.TorusGeometry(0.6, 0.1, 10, 24),
          new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0xa855f7, emissiveIntensity: 1.2 })
        );
        cap.rotation.x = Math.PI / 2;
        cap.position.set(px, 2.35, 2.6);
        dGroup.add(coil, cap);
      }
    } else if (dist.id === 'observatory') {
      // Astronomical Slit-Dome Observatory + Telescope Barrel + Solar Array
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 4.0, 28), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 }));
      drum.position.set(0, 2.0, 5.0);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(3.45, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        createBrushedMetal(0x6366f1, 0.28, 0.78)
      );
      dome.position.set(0, 3.9, 5.0);
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 3.8, 16), chrome);
      scope.position.set(0, 5.2, 2.8);
      scope.rotation.x = Math.PI / 3;
      const dish = new THREE.Mesh(new THREE.SphereGeometry(1.4, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.35), chrome);
      dish.position.set(-4.5, 2.2, 3.8);
      dish.rotation.x = -Math.PI / 3;
      dGroup.add(drum, dome, scope, dish);
    }

    // Articulated District Mentor standing cleanly on the plaza edge
    const mentor = buildArticulatedCharacter({
      coatColor: 0xf8fafc,
      accentColor: new THREE.Color(dist.accentHex).getHex(),
      hatType: dist.id === 'kitchen' ? 'chef' : dist.id === 'foundry' || dist.id === 'grid' ? 'helmet' : 'visor',
      withBackpack: false,
    });
    mentor.group.position.set(0, 0.2, 1.5);
    mentor.group.rotation.y = Math.PI; // Face toward incoming promenade
    dGroup.add(mentor.group);
    mentors.push(mentor);

    root.add(dGroup);
  }

  // 5. Striped Coastal Fresnel Lighthouse + Offshore Wind Turbines + Multi-Window Tram + Hydrogen Ferry
  const lighthouse = new THREE.Group();
  lighthouse.position.set(-44, getTerrainHeight(-44, 24), 24);
  for (let s = 0; s < 5; s++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3 - s * 0.08, 1.38 - s * 0.08, 2.0, 20),
      new THREE.MeshStandardMaterial({ color: s % 2 === 0 ? 0xf8fafc : 0xe11d48, roughness: 0.45 })
    );
    seg.position.y = 1.0 + s * 2.0;
    seg.castShadow = true;
    lighthouse.add(seg);
  }
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.2, 0.4, 20), createBrushedMetal(0x1e293b, 0.4, 0.8));
  gallery.position.y = 10.1;
  const lhLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.85, 18, 18),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 2.0 })
  );
  lhLamp.position.y = 11.1;
  const lhCap = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.2, 18), createBrushedMetal(0xe11d48, 0.4, 0.4));
  lhCap.position.y = 12.2;
  const beamHolder = new THREE.Group();
  beamHolder.position.y = 11.1;
  const lighthouseBeam = new THREE.Mesh(
    new THREE.ConeGeometry(3.4, 24, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
  );
  lighthouseBeam.rotation.z = Math.PI / 2;
  lighthouseBeam.position.x = 12;
  beamHolder.add(lighthouseBeam);
  lighthouse.add(gallery, lhLamp, lhCap, beamHolder);
  root.add(lighthouse);

  for (let i = 0; i < 4; i++) {
    const tGroup = new THREE.Group();
    tGroup.position.set(-48 - i * 4, 0.5, 4 + (i - 1.5) * 9);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 11.5, 14), chrome);
    mast.position.y = 5.75;
    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 0.8), chrome);
    nacelle.position.set(-0.2, 11.5, 0);
    const rotor = new THREE.Group();
    rotor.position.set(0.65, 11.5, 0);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.4, 0.36), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
      const ang = (b / 3) * Math.PI * 2;
      blade.position.set(0, Math.cos(ang) * 2.2, Math.sin(ang) * 2.2);
      blade.rotation.x = -ang;
      rotor.add(blade);
    }
    tGroup.add(mast, nacelle, rotor);
    root.add(tGroup);
    turbines.push(rotor);
  }

  // Multi-Window Electric Tram
  const tramGroup = new THREE.Group();
  const tramChassis = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 3.6), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 }));
  tramChassis.position.y = 1.65;
  const tramWindows = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 0.5, 2.9),
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.55 })
  );
  tramWindows.position.y = 1.85;
  const tramRoof = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.18, 3.3), chrome);
  tramRoof.position.y = 2.35;
  tramGroup.add(tramChassis, tramWindows, tramRoof);
  root.add(tramGroup);

  // Twin-Hull Hydrogen Fuel-Cell Ferry
  const ferryGroup = new THREE.Group();
  const pontoonL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 5.6), chrome);
  pontoonL.position.set(-0.9, 0.15, 0);
  const pontoonR = pontoonL.clone();
  pontoonR.position.x = 0.9;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 5.2), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
  deck.position.y = 0.6;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.1, 2.8), createBorosilicateGlass(0x38bdf8, 0.55));
  cabin.position.y = 1.3;
  const h2Tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.1, 8, 12), new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.6 }));
  h2Tank.rotation.x = Math.PI / 2;
  h2Tank.position.set(0, 2.1, -0.4);
  ferryGroup.add(pontoonL, pontoonR, deck, cabin, h2Tank);
  root.add(ferryGroup);

  // 6. Multi-Crown Stylized Trees & Coastal Streetlamps
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2 + 0.13;
    const rad = 45.5 + (i % 3) * 1.8;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    const tree = buildDetailedTree(i);
    tree.position.set(x, getTerrainHeight(x, z) - 0.1, z);
    tree.scale.setScalar(0.85 + (i % 3) * 0.25);
    root.add(tree);
  }

  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const x = Math.cos(a) * 23.2;
    const z = Math.sin(a) * 23.2;
    const lamp = buildStreetLamp();
    lamp.position.set(x, getTerrainHeight(x, z), z);
    lamp.rotation.y = -a + Math.PI;
    root.add(lamp);
  }

  // 7. Spawn Labelled Holographic Quest Pedestals (45 Modules + 12 Synthesis Crises + 12 Scanner Landmarks)
  for (const mod of ALL_MODULES) {
    const dist = DISTRICT_MAP[mod.districtId];
    const wx = dist.center[0] + mod.worldOffset[0];
    const wz = dist.center[1] + mod.worldOffset[1];
    const wy = getTerrainHeight(wx, wz);

    const dc = DISCIPLINE_COLOR[mod.discipline];
    const ped = buildQuestPedestal(mod.id, dc.num, dc.hex, false);
    ped.group.position.set(wx, wy, wz);
    ped.coreMesh.userData = { beaconId: mod.id, beaconKind: 'module' };
    root.add(ped.group);

    beacons.push({
      kind: 'module',
      id: mod.id,
      districtId: mod.districtId,
      discipline: mod.discipline,
      worldPos: new THREE.Vector3(wx, wy, wz),
      group: ped.group,
      coreMesh: ped.coreMesh,
      ringMesh: ped.ringMesh,
      outerRing: ped.outerRing,
    });
  }

  for (const syn of SYNTHESIS_QUESTS) {
    const dist = DISTRICT_MAP[syn.districtId];
    const wx = dist.center[0] + syn.worldOffset[0];
    const wz = dist.center[1] + syn.worldOffset[1];
    const wy = getTerrainHeight(wx, wz);

    const ped = buildQuestPedestal('CRISIS', 0xf59e0b, '#f59e0b', true);
    ped.group.position.set(wx, wy, wz);
    ped.coreMesh.userData = { beaconId: syn.id, beaconKind: 'synthesis' };
    root.add(ped.group);

    beacons.push({
      kind: 'synthesis',
      id: syn.id,
      districtId: syn.districtId,
      worldPos: new THREE.Vector3(wx, wy, wz),
      group: ped.group,
      coreMesh: ped.coreMesh,
      ringMesh: ped.ringMesh,
      outerRing: ped.outerRing,
    });
  }

  for (const lm of SCANNER_LANDMARKS) {
    const dist = DISTRICT_MAP[lm.districtId];
    const wx = dist.center[0] + lm.worldOffset[0];
    const wz = dist.center[1] + lm.worldOffset[1];
    const wy = getTerrainHeight(wx, wz);

    const ped = buildQuestPedestal('SCAN', 0x22d3ee, '#22d3ee', false);
    ped.group.position.set(wx, wy, wz);
    ped.coreMesh.userData = { beaconId: lm.id, beaconKind: 'landmark' };
    root.add(ped.group);

    beacons.push({
      kind: 'landmark',
      id: lm.id,
      districtId: lm.districtId,
      worldPos: new THREE.Vector3(wx, wy, wz),
      group: ped.group,
      coreMesh: ped.coreMesh,
      ringMesh: ped.ringMesh,
      outerRing: ped.outerRing,
    });
  }

  return {
    root,
    waterUniforms,
    skyUniforms,
    clouds,
    stars,
    beacons,
    turbines,
    lighthouseBeam,
    tramGroup,
    ferryGroup,
    mentors,
    colliders,
    animateWorld(elapsed: number, isNight: boolean) {
      waterUniforms.uTime.value = elapsed;
      (stars.material as THREE.PointsMaterial).opacity = isNight ? 0.85 : 0.0;
      clouds.forEach((c, idx) => {
        c.position.x += Math.sin(elapsed * 0.04 + idx) * 0.008;
      });
      turbines.forEach((t, i) => {
        t.rotation.x = elapsed * (1.8 + i * 0.22);
      });
      beamHolder.rotation.y = elapsed * 0.45;
      const tramAngle = elapsed * 0.22;
      tramGroup.position.set(Math.cos(tramAngle) * 25.5, getTerrainHeight(25.5, 0), Math.sin(tramAngle) * 25.5);
      tramGroup.rotation.y = -tramAngle;
      ferryGroup.position.set(
        Math.cos(elapsed * 0.28) * 9.5,
        -0.25 + Math.sin(elapsed * 2) * 0.06,
        Math.sin(elapsed * 0.28) * 9.5
      );
      ferryGroup.rotation.y = -elapsed * 0.28;
      mentors.forEach((m) => animateCharacter(m, elapsed, false, false));
    },
  };
}
