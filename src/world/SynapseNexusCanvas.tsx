import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { ALL_MODULES, SYNAPSE_LINKS } from '../data';
import { Discipline } from '../types/science';
import { disposeObjectTree } from '../simulation/renderers/labUtils';
import { applyStudioIBL, createTextBadgeSprite } from '../graphics/pbrMaterials';

interface SynapseNexusCanvasProps {
  completedModules: string[];
  selectedModuleId: string | null;
  onSelectModule: (id: string) => void;
}

const DISC_COLOR: Record<Discipline, { num: number; hex: string }> = {
  biology: { num: 0x10b981, hex: '#10b981' },
  chemistry: { num: 0x38bdf8, hex: '#38bdf8' },
  physics: { num: 0xa855f7, hex: '#a855f7' },
};

export const SynapseNexusCanvas: React.FC<SynapseNexusCanvasProps> = ({
  completedModules,
  selectedModuleId,
  onSelectModule,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef({ completedModules, selectedModuleId, onSelectModule });
  propsRef.current = { completedModules, selectedModuleId, onSelectModule };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050814);

    const camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      200
    );
    camera.position.set(0, 5.5, 27);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);

    const disposeIBL = applyStudioIBL(renderer, scene);

    scene.add(new THREE.AmbientLight(0xcbd5e1, 0.75));
    const pointLight = new THREE.PointLight(0x38bdf8, 2.2, 70);
    pointLight.position.set(8, 12, 14);
    scene.add(pointLight);

    // Starfield backdrop
    const starPos = new Float32Array(240 * 3);
    for (let i = 0; i < 240; i++) {
      starPos[i * 3] = Math.sin(i * 12.9898) * 55;
      starPos[i * 3 + 1] = Math.cos(i * 78.233) * 40;
      starPos[i * 3 + 2] = -25 - (i % 30);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.22 })));

    const graphGroup = new THREE.Group();
    scene.add(graphGroup);

    // Central Holographic Synapse Core
    const centralCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.15, 1),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.2, wireframe: true })
    );
    const centralInner = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 0),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.5 })
    );
    graphGroup.add(centralCore, centralInner);

    // Position 45 modules on 3 discipline orbital rings with subtle ring guides & labels
    const nodePositions = new Map<string, THREE.Vector3>();
    const nodeMeshes: THREE.Mesh[] = [];

    const bioMods = ALL_MODULES.filter((m) => m.discipline === 'biology');
    const chemMods = ALL_MODULES.filter((m) => m.discipline === 'chemistry');
    const physMods = ALL_MODULES.filter((m) => m.discipline === 'physics');

    const placeRing = (mods: typeof ALL_MODULES, yBase: number, radius: number, tilt: number, colorNum: number) => {
      const guide = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.035, 8, 64),
        new THREE.MeshBasicMaterial({ color: colorNum, transparent: true, opacity: 0.25 })
      );
      guide.rotation.x = Math.PI / 2;
      guide.position.y = yBase;
      graphGroup.add(guide);

      mods.forEach((m, idx) => {
        const a = (idx / mods.length) * Math.PI * 2;
        const pos = new THREE.Vector3(
          Math.cos(a) * radius,
          yBase + Math.sin(a * 2) * tilt,
          Math.sin(a) * radius
        );
        nodePositions.set(m.id, pos);
        const dc = DISC_COLOR[m.discipline];
        const sphere = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 22, 22),
          new THREE.MeshPhysicalMaterial({
            color: dc.num,
            emissive: dc.num,
            emissiveIntensity: 0.75,
            roughness: 0.18,
            clearcoat: 0.7,
          })
        );
        sphere.position.copy(pos);
        sphere.userData = { moduleId: m.id };
        graphGroup.add(sphere);
        nodeMeshes.push(sphere);

        const badge = createTextBadgeSprite(m.id, dc.hex, 1.05);
        badge.position.set(pos.x, pos.y + 0.72, pos.z);
        graphGroup.add(badge);
      });
    };

    placeRing(bioMods, 4.4, 8.8, 1.0, DISC_COLOR.biology.num);
    placeRing(chemMods, 0.0, 10.6, 1.2, DISC_COLOR.chemistry.num);
    placeRing(physMods, -4.4, 8.8, 1.0, DISC_COLOR.physics.num);

    // Build 72 glowing Bezier Synapse Edges + Pulse Particles
    const edgeObjects: { line: THREE.Line; curve: THREE.QuadraticBezierCurve3; fromId: string; toId: string; pulse: THREE.Mesh }[] = [];

    for (const link of SYNAPSE_LINKS) {
      const p1 = nodePositions.get(link.fromId);
      const p2 = nodePositions.get(link.toId);
      if (!p1 || !p2) continue;
      const mid = p1.clone().add(p2).multiplyScalar(0.38);
      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const pts = curve.getPoints(20);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.32 });
      const line = new THREE.Line(geo, mat);
      graphGroup.add(line);

      const pulse = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      graphGroup.add(pulse);
      edgeObjects.push({ line, curve, fromId: link.fromId, toId: link.toId, pulse });
    }

    let dragging = false;
    let movedDist = 0;
    let lastPos = { x: 0, y: 0 };
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onDown = (e: MouseEvent) => {
      dragging = true;
      movedDist = 0;
      lastPos = { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: MouseEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastPos.x;
      const dy = e.clientY - lastPos.y;
      movedDist += Math.hypot(dx, dy);
      lastPos = { x: e.clientX, y: e.clientY };
      graphGroup.rotation.y += dx * 0.007;
      graphGroup.rotation.x = THREE.MathUtils.clamp(graphGroup.rotation.x + dy * 0.005, -0.9, 0.9);
    };
    const onUp = (e: MouseEvent) => {
      dragging = false;
      if (movedDist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(nodeMeshes, false);
      if (hits.length > 0) {
        const modId = hits[0].object.userData.moduleId as string;
        propsRef.current.onSelectModule(modId);
      }
    };

    const onWheel = (e: WheelEvent) => {
      camera.position.z = THREE.MathUtils.clamp(camera.position.z + e.deltaY * 0.02, 14, 42);
    };

    renderer.domElement.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let t = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      t += 0.016;
      if (!dragging) graphGroup.rotation.y += 0.0018;
      centralCore.rotation.y = -t * 0.6;
      centralInner.rotation.x = t * 0.9;

      const { completedModules: cm, selectedModuleId: sel } = propsRef.current;

      for (const mesh of nodeMeshes) {
        const id = mesh.userData.moduleId as string;
        const done = cm.includes(id);
        const isSel = id === sel;
        const mat = mesh.material as THREE.MeshPhysicalMaterial;
        mat.emissiveIntensity = isSel ? 2.1 : done ? 1.35 : 0.45;
        mesh.scale.setScalar(isSel ? 1.48 : done ? 1.15 : 0.88);
      }

      edgeObjects.forEach((e, idx) => {
        const active = cm.includes(e.fromId) || cm.includes(e.toId);
        const focused = sel === e.fromId || sel === e.toId;
        const mat = e.line.material as THREE.LineBasicMaterial;
        mat.color.setHex(focused ? 0xfacc15 : active ? 0x38bdf8 : 0x334155);
        mat.opacity = focused ? 0.95 : active ? 0.65 : 0.2;
        e.pulse.visible = active || focused;
        if (e.pulse.visible) {
          e.pulse.position.copy(e.curve.getPointAt((t * 0.35 + idx * 0.07) % 1));
        }
      });

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('mousedown', onDown);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      disposeIBL();
      disposeObjectTree(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />;
};
