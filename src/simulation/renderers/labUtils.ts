import * as THREE from 'three';

export function createGlassMaterial(color = 0xdbeafe, opacity = 0.24): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    transparent: true,
    opacity,
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.4,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createMetalMaterial(color = 0x94a3b8, roughness = 0.3, metalness = 0.82): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export function createGlowMaterial(color: number, intensity = 1.4): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.25,
    metalness: 0.2,
  });
}

export function createStudioPedestal(accentHex = 0x38bdf8): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6, 4.9, 0.28, 48),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.45 })
  );
  base.position.y = -0.15;
  base.receiveShadow = true;
  g.add(base);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(4.62, 0.04, 12, 64),
    createGlowMaterial(accentHex, 1.1)
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.01;
  g.add(ring);

  const grid = new THREE.GridHelper(8.4, 14, accentHex, 0x1e293b);
  grid.position.y = 0.005;
  (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = 0.35;
  g.add(grid);

  return g;
}

export function createArrow3D(color: number, length = 1.4): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, length, 12),
    createGlowMaterial(color, 1.2)
  );
  shaft.position.y = length / 2;
  g.add(shaft);

  const head = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.36, 16),
    createGlowMaterial(color, 1.3)
  );
  head.position.y = length + 0.18;
  g.add(head);
  return g;
}

export function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && typeof m.dispose === 'function') m.dispose();
      }
    }
  });
}
