import * as THREE from 'three';
import { createBrushedMetal, createTextBadgeSprite } from './pbrMaterials';

export interface ArticulatedCharacterHandle {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Group;
  packCore: THREE.Mesh;
}

export function buildArticulatedCharacter(options: {
  coatColor?: number;
  accentColor?: number;
  skinColor?: number;
  hairColor?: number;
  withBackpack?: boolean;
  hatType?: 'visor' | 'cap' | 'chef' | 'helmet' | 'none';
}): ArticulatedCharacterHandle {
  const {
    coatColor = 0xf8fafc,
    accentColor = 0x38bdf8,
    skinColor = 0xf1c27d,
    hairColor = 0x1e293b,
    withBackpack = true,
    hatType = 'visor',
  } = options;

  const group = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.48, metalness: 0.12 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.2 });
  const bootMat = createBrushedMetal(0x0f172a, 0.4, 0.3);

  // Pelvis & Torso Coat
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.28), darkMat);
  pelvis.position.y = 0.72;
  pelvis.castShadow = true;
  group.add(pelvis);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 0.32), coatMat);
  torso.position.y = 1.08;
  torso.castShadow = true;
  group.add(torso);

  const chestBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 16), accentMat);
  chestBadge.rotation.x = Math.PI / 2;
  chestBadge.position.set(0.14, 1.2, 0.17);
  group.add(chestBadge);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 16), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.38;
  group.add(collar);

  // Head + Hair + Visor/Hat
  const head = new THREE.Group();
  head.position.y = 1.56;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 18), skinMat);
  cranium.castShadow = true;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.7 })
  );
  hair.position.y = 0.02;
  head.add(cranium, hair);

  if (hatType === 'visor') {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.16), accentMat);
    visor.position.set(0, 0.02, 0.16);
    head.add(visor);
  } else if (hatType === 'chef') {
    const toque = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.28, 16), coatMat);
    toque.position.y = 0.24;
    head.add(toque);
  } else if (hatType === 'helmet') {
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 })
    );
    helm.position.y = 0.05;
    head.add(helm);
  }
  group.add(head);

  // Articulated Arms
  const makeArm = (side: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.34, 1.32, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.24, 6, 10), coatMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 12), accentMat);
    cuff.position.y = -0.34;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), skinMat);
    hand.position.y = -0.43;
    armPivot.add(upper, cuff, hand);
    group.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Articulated Legs
  const makeLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.13, 0.68, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.34, 6, 10), darkMat);
    thigh.position.y = -0.25;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.28), bootMat);
    boot.position.set(0, -0.58, 0.04);
    boot.castShadow = true;
    legPivot.add(thigh, boot);
    group.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Synapse Backpack
  const packCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), accentMat);
  if (withBackpack) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.18), darkMat);
    pack.position.set(0, 1.08, -0.23);
    packCore.position.set(0, 1.12, -0.34);
    group.add(pack, packCore);
  }

  return { group, leftArm, rightArm, leftLeg, rightLeg, head, packCore };
}

export function animateCharacter(
  char: ArticulatedCharacterHandle,
  elapsed: number,
  isMoving: boolean,
  sprint: boolean
) {
  const freq = sprint ? 11.5 : 8.0;
  const amp = isMoving ? 0.65 : 0.05;
  const swing = Math.sin(elapsed * freq) * amp;
  char.leftLeg.rotation.x = swing;
  char.rightLeg.rotation.x = -swing;
  char.leftArm.rotation.x = -swing * 0.85;
  char.rightArm.rotation.x = swing * 0.85;
  char.head.rotation.y = isMoving ? 0 : Math.sin(elapsed * 0.9) * 0.14;
  char.packCore.rotation.y = elapsed * 2.2;
}

export function buildDetailedTree(seed: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  const leafColors = [0x15803d, 0x166534, 0x22c55e, 0x0f766e];
  const leafMat = new THREE.MeshStandardMaterial({
    color: leafColors[seed % leafColors.length],
    roughness: 0.78,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 2.2, 8), trunkMat);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  g.add(trunk);

  const crowns = [
    [0, 2.6, 0, 1.15],
    [-0.55, 2.2, 0.35, 0.82],
    [0.52, 2.35, -0.3, 0.88],
    [0.15, 3.25, 0.15, 0.72],
  ];
  for (const [cx, cy, cz, r] of crowns) {
    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
    foliage.position.set(cx, cy, cz);
    foliage.castShadow = true;
    foliage.receiveShadow = true;
    g.add(foliage);
  }
  return g;
}

export function buildStreetLamp(): THREE.Group {
  const g = new THREE.Group();
  const iron = createBrushedMetal(0x1e293b, 0.45, 0.75);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.45, 10), iron);
  base.position.y = 0.22;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.4, 10), iron);
  pole.position.y = 1.9;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.08), iron);
  arm.position.set(0.32, 3.55, 0);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.6 })
  );
  bulb.position.set(0.65, 3.42, 0);
  g.add(base, pole, arm, bulb);
  return g;
}

export function buildQuestPedestal(
  label: string,
  colorNum: number,
  colorHex: string,
  isCrisis = false
): { group: THREE.Group; coreMesh: THREE.Mesh; ringMesh: THREE.Mesh; outerRing: THREE.Mesh } {
  const group = new THREE.Group();
  const darkMetal = createBrushedMetal(0x0f172a, 0.35, 0.75);
  const glowMat = new THREE.MeshStandardMaterial({
    color: colorNum,
    emissive: colorNum,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.3,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.9, 0.24, 24), darkMetal);
  base.position.y = 0.12;
  base.receiveShadow = true;
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 0.25, 24), darkMetal);
  plinth.position.y = 0.36;

  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.045, 10, 32), glowMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = 0.48;

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.03, 8, 28), glowMat);
  outerRing.position.y = isCrisis ? 1.72 : 1.48;

  const coreMesh = new THREE.Mesh(
    isCrisis ? new THREE.IcosahedronGeometry(0.46, 0) : new THREE.OctahedronGeometry(0.4, 0),
    glowMat
  );
  coreMesh.position.y = isCrisis ? 1.72 : 1.48;

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.42, 2.2, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: colorNum,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beam.position.y = 1.45;

  const sprite = createTextBadgeSprite(label, colorHex, isCrisis ? 2.1 : 1.65);
  sprite.position.y = isCrisis ? 2.75 : 2.35;

  group.add(base, plinth, ringMesh, outerRing, coreMesh, beam, sprite);
  return { group, coreMesh, ringMesh, outerRing };
}
