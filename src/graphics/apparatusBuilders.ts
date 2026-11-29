import * as THREE from 'three';
import {
  createBorosilicateGlass,
  createBrushedMetal,
  getGraduatedScaleTexture,
  createTextBadgeSprite,
} from './pbrMaterials';

export function buildLabBenchPedestal(accentHex = 0x38bdf8): THREE.Group {
  const g = new THREE.Group();
  const darkMetal = createBrushedMetal(0x0f172a, 0.42, 0.72);
  const chrome = createBrushedMetal(0xcbd5e1, 0.2, 0.9);
  const glow = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.1,
    roughness: 0.25,
  });

  // Tiered circular optical/lab table
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.1, 0.34, 48), darkMetal);
  slab.position.y = -0.18;
  slab.receiveShadow = true;

  const rim = new THREE.Mesh(new THREE.TorusGeometry(4.82, 0.05, 14, 64), glow);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.01;

  const steelTrim = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.035, 12, 64), chrome);
  steelTrim.rotation.x = Math.PI / 2;
  steelTrim.position.y = 0.0;

  // Back lab rail & benchtop posts
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5.2, 16), chrome);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, 0.45, -3.1);
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 12), chrome);
  postL.position.set(-2.4, 0.22, -3.1);
  const postR = postL.clone();
  postR.position.set(2.4, 0.22, -3.1);

  const grid = new THREE.GridHelper(8.2, 16, accentHex, 0x1e293b);
  grid.position.y = 0.004;
  (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = 0.3;

  g.add(slab, rim, steelTrim, rail, postL, postR, grid);
  return g;
}

export function buildRetortStand(height = 3.4, clampY = 2.2): THREE.Group {
  const g = new THREE.Group();
  const iron = createBrushedMetal(0x1e293b, 0.55, 0.65);
  const chrome = createBrushedMetal(0xe2e8f0, 0.18, 0.92);

  const foot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.75), iron);
  foot.position.y = 0.05;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, height, 14), chrome);
  rod.position.set(-0.35, height / 2 + 0.05, 0);
  const bosshead = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.16), iron);
  bosshead.position.set(-0.35, clampY, 0);
  const clampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 10), chrome);
  clampArm.rotation.z = Math.PI / 2;
  clampArm.position.set(-0.02, clampY, 0);
  const jaws = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 20, Math.PI * 1.4), iron);
  jaws.rotation.x = Math.PI / 2;
  jaws.rotation.z = -Math.PI * 0.2;
  jaws.position.set(0.35, clampY, 0);

  g.add(foot, rod, bosshead, clampArm, jaws);
  return g;
}

export function buildErlenmeyerFlask(
  scale = 1.0,
  liquidColor = 0x38bdf8,
  fill = 0.45
): { group: THREE.Group; liquidMat: THREE.MeshPhysicalMaterial; liquidMesh: THREE.Mesh } {
  const group = new THREE.Group();
  const profile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.95, 0),
    new THREE.Vector2(1.02, 0.15),
    new THREE.Vector2(0.32, 1.35),
    new THREE.Vector2(0.3, 1.95),
    new THREE.Vector2(0.38, 2.04),
  ];
  const glassGeo = new THREE.LatheGeometry(profile, 36);
  const glass = new THREE.Mesh(glassGeo, createBorosilicateGlass(0xdbeafe, 0.3));
  group.add(glass);

  const liqH = 0.15 + fill * 1.1;
  const topR = THREE.MathUtils.lerp(0.98, 0.34, fill);
  const liqProfile = [
    new THREE.Vector2(0.01, 0.04),
    new THREE.Vector2(0.93, 0.04),
    new THREE.Vector2(0.96, 0.14),
    new THREE.Vector2(topR, liqH),
    new THREE.Vector2(0.01, liqH),
  ];
  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: liquidColor,
    transparent: true,
    opacity: 0.78,
    roughness: 0.12,
    ior: 1.33,
  });
  const liquidMesh = new THREE.Mesh(new THREE.LatheGeometry(liqProfile, 32), liquidMat);
  group.add(liquidMesh);

  const tex = getGraduatedScaleTexture();
  if (tex) {
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.85, 0.85, 24, 1, true, -0.5, 1.0),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.75, depthWrite: false })
    );
    label.position.y = 0.62;
    group.add(label);
  }

  group.scale.setScalar(scale);
  return { group, liquidMat, liquidMesh };
}

export function buildGraduatedBeaker(
  radius = 1.0,
  height = 2.0,
  liquidColor = 0x0284c7,
  fill = 0.65
): { group: THREE.Group; liquidMat: THREE.MeshPhysicalMaterial; liquidMesh: THREE.Mesh } {
  const group = new THREE.Group();
  const profile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(radius, 0),
    new THREE.Vector2(radius, height * 0.94),
    new THREE.Vector2(radius * 1.08, height),
  ];
  const glass = new THREE.Mesh(new THREE.LatheGeometry(profile, 36), createBorosilicateGlass(0xdbeafe, 0.28));
  group.add(glass);

  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: liquidColor,
    transparent: true,
    opacity: 0.56,
    roughness: 0.1,
    ior: 1.33,
  });
  const liqH = Math.max(0.1, height * fill);
  const liquidMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.95, radius * 0.95, liqH, 32),
    liquidMat
  );
  liquidMesh.position.y = liqH / 2 + 0.03;
  group.add(liquidMesh);

  const tex = getGraduatedScaleTexture();
  if (tex) {
    const scaleBand = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.005, radius * 1.005, height * 0.78, 24, 1, true, -0.4, 0.8),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.8, depthWrite: false })
    );
    scaleBand.position.y = height * 0.45;
    group.add(scaleBand);
  }

  return { group, liquidMat, liquidMesh };
}

export function buildBuretteAssembly(): { group: THREE.Group; valveHandle: THREE.Mesh; meniscus: THREE.Mesh } {
  const group = new THREE.Group();
  group.add(buildRetortStand(4.1, 2.85));

  const tube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 2.4, 24, 1, true),
    createBorosilicateGlass(0xe0f2fe, 0.35)
  );
  tube.position.set(0.35, 3.05, 0);
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.32, 16),
    createBorosilicateGlass(0xe0f2fe, 0.35)
  );
  tip.rotation.x = Math.PI;
  tip.position.set(0.35, 1.72, 0);

  const valveBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.24, 12),
    createBrushedMetal(0xf8fafc, 0.3, 0.1)
  );
  valveBody.rotation.x = Math.PI / 2;
  valveBody.position.set(0.35, 1.95, 0);

  const valveHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.06, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 })
  );
  valveHandle.position.set(0.35, 1.95, 0.13);

  const meniscus = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 1.6, 16),
    new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.6 })
  );
  meniscus.position.set(0.35, 2.8, 0);

  group.add(tube, tip, valveBody, valveHandle, meniscus);
  return { group, valveHandle, meniscus };
}

export function buildBunsenBurner(): {
  group: THREE.Group;
  outerFlame: THREE.Mesh;
  innerFlame: THREE.Mesh;
  flameMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const baseMetal = createBrushedMetal(0x334155, 0.45, 0.8);
  const brass = createBrushedMetal(0xd97706, 0.28, 0.85);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 0.14, 24), baseMetal);
  base.position.y = 0.07;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.22, 16), brass);
  collar.position.y = 0.25;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.82, 20), brass);
  barrel.position.y = 0.72;
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.35, 10), brass);
  nozzle.rotation.z = Math.PI / 2;
  nozzle.position.set(-0.28, 0.18, 0);

  const flameMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.8,
    transparent: true,
    opacity: 0.82,
  });
  const outerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.95, 20), flameMat);
  outerFlame.position.y = 1.6;
  const innerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.48, 16),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.9 })
  );
  innerFlame.position.y = 1.38;

  group.add(base, collar, barrel, nozzle, outerFlame, innerFlame);
  return { group, outerFlame, innerFlame, flameMat };
}

export function buildDigitalInstrument(label: string, accentHex = 0x38bdf8): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.65, 0.65), createBrushedMetal(0x1e293b, 0.4, 0.6));
  body.position.y = 0.33;
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.32, 0.04),
    new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.65 })
  );
  screen.position.set(0, 0.42, 0.32);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 14), createBrushedMetal(0xcbd5e1, 0.2, 0.9));
  dial.rotation.x = Math.PI / 2;
  dial.position.set(-0.26, 0.16, 0.34);
  const portRed = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
  portRed.rotation.x = Math.PI / 2;
  portRed.position.set(0.18, 0.16, 0.34);
  const portBlk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
  portBlk.rotation.x = Math.PI / 2;
  portBlk.position.set(0.32, 0.16, 0.34);

  const badge = createTextBadgeSprite(label, '#38bdf8', 1.1);
  badge.position.set(0, 0.85, 0);

  g.add(body, screen, dial, portRed, portBlk, badge);
  return g;
}

export function buildMoleculeAssembly(
  atoms: { pos: [number, number, number]; color: number; radius: number }[],
  bonds: [number, number][]
): THREE.Group {
  const g = new THREE.Group();
  const strutMat = createBrushedMetal(0xe2e8f0, 0.25, 0.5);
  for (const a of atoms) {
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(a.radius, 18, 18),
      new THREE.MeshPhysicalMaterial({ color: a.color, roughness: 0.18, clearcoat: 0.7 })
    );
    sphere.position.set(...a.pos);
    g.add(sphere);
  }
  for (const [i, j] of bonds) {
    const p1 = new THREE.Vector3(...atoms[i].pos);
    const p2 = new THREE.Vector3(...atoms[j].pos);
    const mid = p1.clone().add(p2).multiplyScalar(0.5);
    const len = p1.distanceTo(p2);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 10), strutMat);
    cyl.position.copy(mid);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
    g.add(cyl);
  }
  return g;
}
