import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const textureCache = new Map<string, THREE.CanvasTexture>();

export function applyStudioIBL(renderer: THREE.WebGLRenderer, scene: THREE.Scene): () => void {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new RoomEnvironment();
  const rt = pmrem.fromScene(envScene, 0.04);
  scene.environment = rt.texture;
  scene.environmentIntensity = 0.85;
  envScene.dispose();
  return () => {
    rt.dispose();
    pmrem.dispose();
  };
}

function getCanvasTex(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function getFacadeTexture(wallHex: string, windowHex = '#bae6fd'): THREE.CanvasTexture | null {
  return getCanvasTex(
    `facade:${wallHex}:${windowHex}`,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = wallHex;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(15,23,42,0.16)';
      for (let y = 0; y < h; y += 32) {
        ctx.fillRect(0, y, w, 2);
      }
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 4; col++) {
          const x = 18 + col * 60;
          const y = 20 + row * 78;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(x - 3, y - 3, 38, 48);
          const grad = ctx.createLinearGradient(x, y, x, y + 42);
          grad.addColorStop(0, windowHex);
          grad.addColorStop(1, '#1e3a5f');
          ctx.fillStyle = grad;
          ctx.fillRect(x, y, 32, 42);
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.fillRect(x + 3, y + 3, 6, 36);
        }
      }
    }
  );
}

export function getRoofTileTexture(baseHex = '#9a3412'): THREE.CanvasTexture | null {
  return getCanvasTex(
    `roof:${baseHex}`,
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, y, w, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(0, y + 3, w, 2);
      }
      for (let x = 0; x < w; x += 24) {
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.fillRect(x, 0, 2, h);
      }
    },
    3,
    2
  );
}

export function getCobbleTexture(): THREE.CanvasTexture | null {
  return getCanvasTex(
    'cobble',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, w, h);
      for (let row = 0; row < 12; row++) {
        for (let col = 0; col < 12; col++) {
          const offset = (row % 2) * 10;
          const x = (col * 22 + offset) % w;
          const y = row * 22;
          const shade = 48 + ((row * 7 + col * 13) % 24);
          ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 20})`;
          ctx.beginPath();
          ctx.roundRect(x + 2, y + 2, 18, 18, 4);
          ctx.fill();
        }
      }
    },
    6,
    6
  );
}

export function getWoodPlankTexture(): THREE.CanvasTexture | null {
  return getCanvasTex(
    'wood',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        const y = i * 32;
        ctx.fillStyle = i % 2 === 0 ? '#92400e' : '#78350f';
        ctx.fillRect(0, y, w, 30);
        ctx.fillStyle = '#451a03';
        ctx.fillRect(0, y + 30, w, 2);
        ctx.fillStyle = 'rgba(255,215,170,0.08)';
        ctx.fillRect(0, y + 4, w, 4);
      }
    },
    2,
    4
  );
}

export function getGraduatedScaleTexture(): THREE.CanvasTexture | null {
  return getCanvasTex('gradScale', 128, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
    ctx.font = 'bold 12px monospace';
    for (let i = 1; i <= 10; i++) {
      const y = h - i * 22;
      const major = i % 2 === 0;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(major ? 54 : 36, y);
      ctx.stroke();
      if (major) {
        ctx.fillText(`${i * 10}`, 60, y + 4);
      }
    }
  });
}

export function getEarthTexture(): THREE.CanvasTexture | null {
  return getCanvasTex('earthMap', 512, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1e3a8a');
    grad.addColorStop(0.5, '#0284c7');
    grad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Continents
    ctx.fillStyle = '#15803d';
    const blobs = [
      [95, 85, 52, 42],
      [135, 160, 34, 48],
      [255, 78, 42, 32],
      [270, 140, 38, 52],
      [350, 82, 72, 45],
      [410, 175, 36, 26],
    ];
    for (const [bx, by, rx, ry] of blobs) {
      ctx.beginPath();
      ctx.ellipse(bx, by, rx, ry, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Polar ice & clouds
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, 18);
    ctx.fillRect(0, h - 18, w, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.ellipse((i * 37) % w, 40 + ((i * 29) % (h - 80)), 26, 7, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function getBirchBarkTexture(sootPct = 0): THREE.CanvasTexture | null {
  const bucket = Math.round(sootPct / 20) * 20;
  return getCanvasTex(`birch:${bucket}`, 256, 256, (ctx, w, h) => {
    const base = Math.round(230 - bucket * 1.9);
    ctx.fillStyle = `rgb(${base},${base},${base - 6})`;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = `rgba(30,41,59,${0.4 + bucket * 0.004})`;
    for (let i = 0; i < 28; i++) {
      const y = (i * 19) % h;
      const x = (i * 53) % w;
      ctx.fillRect(x, y, 36 + (i % 24), 4 + (i % 4));
    }
    if (bucket < 40) {
      ctx.fillStyle = 'rgba(134, 239, 172, 0.45)';
      for (let i = 0; i < 10; i++) {
        ctx.beginPath();
        ctx.arc((i * 71) % w, (i * 43) % h, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

export function getIrisTexture(colorHex = '#38bdf8'): THREE.CanvasTexture | null {
  return getCanvasTex(`iris:${colorHex}`, 256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(cx, cy, 24, cx, cy, 120);
    grad.addColorStop(0, '#020617');
    grad.addColorStop(0.32, colorHex);
    grad.addColorStop(0.85, '#1e3a8a');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 42, cy + Math.sin(a) * 42);
      ctx.lineTo(cx + Math.cos(a) * 114, cy + Math.sin(a) * 114);
      ctx.stroke();
    }
  });
}

export function createTextBadgeSprite(
  label: string,
  accentHex = '#38bdf8',
  scale = 1.8
): THREE.Sprite {
  if (typeof document === 'undefined') {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ color: accentHex }));
    spr.scale.set(scale, scale * 0.45, 1);
    return spr;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(9, 14, 28, 0.88)';
  ctx.beginPath();
  ctx.roundRect(12, 14, 232, 68, 20);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 49);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale * 0.375, 1);
  return sprite;
}

export function createBorosilicateGlass(color = 0xdbeafe, opacity = 0.28): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    transparent: true,
    opacity,
    roughness: 0.06,
    metalness: 0.04,
    ior: 1.5,
    reflectivity: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createBrushedMetal(color = 0x94a3b8, roughness = 0.26, metalness = 0.88): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export function createOrganicTissue(color = 0xf43f5e, emissiveIntensity = 0.25): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    emissive: color,
    emissiveIntensity,
    roughness: 0.32,
    metalness: 0.05,
    clearcoat: 0.45,
    clearcoatRoughness: 0.28,
  });
}
