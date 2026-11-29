import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BeaconHandle, buildVeridiaWorld, getTerrainHeight } from './worldBuilder';
import { DISTRICT_MAP, DISTRICTS } from '../data';
import { DistrictId, TimeOfDay } from '../types/science';
import { disposeObjectTree } from '../simulation/renderers/labUtils';

export interface NearbyPrompt {
  kind: 'module' | 'synthesis' | 'landmark';
  id: string;
}

interface OverworldCanvasProps {
  paused: boolean;
  timeOfDay: TimeOfDay;
  completedModules: string[];
  completedSyntheses: string[];
  discoveredLandmarks: string[];
  teleportDistrictSignal: { id: DistrictId; nonce: number } | null;
  scannerPulseNonce: number;
  onDistrictChange: (districtId: DistrictId) => void;
  onNearbyChange: (nearby: NearbyPrompt | null) => void;
  onSelectBeacon: (kind: 'module' | 'synthesis' | 'landmark', id: string) => void;
}

export const OverworldCanvas: React.FC<OverworldCanvasProps> = ({
  paused,
  timeOfDay,
  completedModules,
  completedSyntheses,
  discoveredLandmarks,
  teleportDistrictSignal,
  scannerPulseNonce,
  onDistrictChange,
  onNearbyChange,
  onSelectBeacon,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const timeOfDayRef = useRef(timeOfDay);
  timeOfDayRef.current = timeOfDay;

  const completedRef = useRef({ completedModules, completedSyntheses, discoveredLandmarks });
  completedRef.current = { completedModules, completedSyntheses, discoveredLandmarks };

  const callbacksRef = useRef({ onDistrictChange, onNearbyChange, onSelectBeacon });
  callbacksRef.current = { onDistrictChange, onNearbyChange, onSelectBeacon };

  const playerTargetRef = useRef<THREE.Vector3 | null>(null);
  const playerPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, getTerrainHeight(0, 34), 34));
  const scannerWaveRef = useRef<{ active: boolean; radius: number }>({ active: false, radius: 0 });

  // Handle Fast Travel Teleport
  useEffect(() => {
    if (!teleportDistrictSignal) return;
    const dist = DISTRICT_MAP[teleportDistrictSignal.id];
    if (!dist) return;
    const [cx, cz] = dist.center;
    playerPosRef.current.set(cx, getTerrainHeight(cx, cz), cz + 6);
    playerTargetRef.current = null;
  }, [teleportDistrictSignal]);

  // Handle Field Scanner Pulse
  useEffect(() => {
    if (scannerPulseNonce > 0) {
      scannerWaveRef.current = { active: true, radius: 0.5 };
    }
  }, [scannerPulseNonce]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c192c);
    scene.fog = new THREE.FogExp2(0x0c192c, 0.0085);

    const camera = new THREE.PerspectiveCamera(
      52,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.2,
      260
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(container.clientWidth, container.clientHeight),
      0.28,
      0.4,
      0.86
    );
    composer.addPass(bloom);

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x1e293b, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    sunLight.position.set(38, 52, 28);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 140;
    sunLight.shadow.camera.left = -62;
    sunLight.shadow.camera.right = 62;
    sunLight.shadow.camera.top = 62;
    sunLight.shadow.camera.bottom = -62;
    scene.add(sunLight);

    const world = buildVeridiaWorld();
    scene.add(world.root);

    // Explorer Avatar
    const avatar = new THREE.Group();
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.42, 0.85, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.2 })
    );
    torso.position.y = 0.85;
    torso.castShadow = true;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.24, 0.35),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.4 })
    );
    visor.position.set(0, 1.25, 0.25);
    const haloRing = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.78, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = 0.12;
    avatar.add(torso, visor, haloRing);
    scene.add(avatar);

    // Field Scanner Ring
    const scanRingMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const scanRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 48), scanRingMat);
    scanRing.rotation.x = -Math.PI / 2;
    scanRing.visible = false;
    scene.add(scanRing);

    // Input State
    const keys = new Set<string>();
    let yaw = 0;
    let pitch = 0.55;
    let camDist = 17;
    let isOrbiting = false;
    let lastMouse = { x: 0, y: 0 };
    let pointerDownPos = { x: 0, y: 0 };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      keys.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
    };

    const onMouseDown = (e: MouseEvent) => {
      if (pausedRef.current) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      if (e.button === 2 || e.button === 0) {
        isOrbiting = e.button === 2;
        lastMouse = { x: e.clientX, y: e.clientY };
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (pausedRef.current || !isOrbiting) return;
      const dx = e.clientX - lastMouse.x;
      const dy = e.clientY - lastMouse.y;
      lastMouse = { x: e.clientX, y: e.clientY };
      yaw -= dx * 0.006;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.005, 0.22, 1.15);
    };

    const onMouseUp = (e: MouseEvent) => {
      if (pausedRef.current) return;
      if (e.button === 2) {
        isOrbiting = false;
        return;
      }
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6 || e.button !== 0) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const beaconMeshes = world.beacons.map((b) => b.coreMesh);
      const hits = raycaster.intersectObjects(beaconMeshes, false);
      if (hits.length > 0) {
        const { beaconId, beaconKind } = hits[0].object.userData as {
          beaconId: string;
          beaconKind: 'module' | 'synthesis' | 'landmark';
        };
        callbacksRef.current.onSelectBeacon(beaconKind, beaconId);
        return;
      }

      // Click on terrain to walk there
      const groundHits = raycaster.intersectObject(world.root, true);
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        if (Math.hypot(pt.x, pt.z) > 15.5) {
          playerTargetRef.current = new THREE.Vector3(pt.x, getTerrainHeight(pt.x, pt.z), pt.z);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (pausedRef.current) return;
      camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.015, 8, 34);
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    renderer.domElement.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });
    renderer.domElement.addEventListener('contextmenu', onContextMenu);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastNearestKey = '';
    let lastDistrict: DistrictId = 'kitchen';

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (pausedRef.current) return;
      elapsed += dt;

      // Time-of-Day atmosphere
      const tod = timeOfDayRef.current;
      if (tod === 'day') {
        scene.background = new THREE.Color(0x0f253f);
        (scene.fog as THREE.FogExp2).color.setHex(0x0f253f);
        sunLight.color.setHex(0xfffbeb);
        sunLight.intensity = 1.55;
        hemiLight.intensity = 0.85;
        world.waterUniforms.uSunColor.value.setHex(0xbae6fd);
      } else if (tod === 'sunset') {
        scene.background = new THREE.Color(0x281733);
        (scene.fog as THREE.FogExp2).color.setHex(0x281733);
        sunLight.color.setHex(0xfb923c);
        sunLight.intensity = 1.35;
        hemiLight.intensity = 0.65;
        world.waterUniforms.uSunColor.value.setHex(0xfdba74);
      } else {
        scene.background = new THREE.Color(0x050914);
        (scene.fog as THREE.FogExp2).color.setHex(0x050914);
        sunLight.color.setHex(0x818cf8);
        sunLight.intensity = 0.65;
        hemiLight.intensity = 0.45;
        world.waterUniforms.uSunColor.value.setHex(0x6366f1);
      }

      // WASD / Arrow movement + click-to-move
      const sprint = keys.has('shift') ? 1.65 : 1.0;
      const moveSpeed = 13.5 * sprint;
      const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const moveDir = new THREE.Vector3();
      if (keys.has('w') || keys.has('arrowup')) moveDir.add(forward);
      if (keys.has('s') || keys.has('arrowdown')) moveDir.sub(forward);
      if (keys.has('d') || keys.has('arrowright')) moveDir.add(right);
      if (keys.has('a') || keys.has('arrowleft')) moveDir.sub(right);

      if (moveDir.lengthSq() > 0.01) {
        playerTargetRef.current = null;
        moveDir.normalize().multiplyScalar(moveSpeed * dt);
        const nx = THREE.MathUtils.clamp(playerPosRef.current.x + moveDir.x, -56, 56);
        const nz = THREE.MathUtils.clamp(playerPosRef.current.z + moveDir.z, -56, 56);
        if (Math.hypot(nx, nz) > 16.5) {
          playerPosRef.current.set(nx, getTerrainHeight(nx, nz), nz);
        }
        avatar.rotation.y = Math.atan2(moveDir.x, moveDir.z);
      } else if (playerTargetRef.current) {
        const diff = new THREE.Vector3().subVectors(playerTargetRef.current, playerPosRef.current);
        diff.y = 0;
        if (diff.length() < 0.6) {
          playerTargetRef.current = null;
        } else {
          diff.normalize().multiplyScalar(moveSpeed * dt);
          const nx = playerPosRef.current.x + diff.x;
          const nz = playerPosRef.current.z + diff.z;
          if (Math.hypot(nx, nz) > 16.5) {
            playerPosRef.current.set(nx, getTerrainHeight(nx, nz), nz);
          }
          avatar.rotation.y = Math.atan2(diff.x, diff.z);
        }
      }

      avatar.position.copy(playerPosRef.current);

      // Camera smooth follow
      const camTarget = new THREE.Vector3(
        playerPosRef.current.x,
        playerPosRef.current.y + 1.4,
        playerPosRef.current.z
      );
      const camOffset = new THREE.Vector3(
        Math.sin(yaw) * Math.cos(pitch) * camDist,
        Math.sin(pitch) * camDist,
        Math.cos(yaw) * Math.cos(pitch) * camDist
      );
      camera.position.lerp(camTarget.clone().add(camOffset), 0.14);
      camera.lookAt(camTarget);

      // Animate World Elements
      world.waterUniforms.uTime.value = elapsed;
      world.turbines.forEach((t, i) => (t.rotation.x = elapsed * (1.8 + i * 0.2)));
      world.lighthouseBeam.parent!.rotation.y = elapsed * 0.45;
      const tramAngle = elapsed * 0.22;
      world.tramGroup.position.set(Math.cos(tramAngle) * 25.5, 0.85, Math.sin(tramAngle) * 25.5);
      world.tramGroup.rotation.y = -tramAngle;
      world.ferryGroup.position.set(Math.cos(elapsed * 0.3) * 9.5, -0.3 + Math.sin(elapsed * 2) * 0.08, Math.sin(elapsed * 0.3) * 9.5);
      world.ferryGroup.rotation.y = -elapsed * 0.3;

      // Scanner wave
      if (scannerWaveRef.current.active) {
        scannerWaveRef.current.radius += dt * 22;
        scanRing.visible = true;
        scanRing.position.set(playerPosRef.current.x, playerPosRef.current.y + 0.3, playerPosRef.current.z);
        scanRing.scale.setScalar(scannerWaveRef.current.radius);
        scanRingMat.opacity = Math.max(0, 0.7 - scannerWaveRef.current.radius / 22);
        if (scannerWaveRef.current.radius > 16) {
          scannerWaveRef.current.active = false;
          scanRing.visible = false;
        }
      }

      // Beacons bob + completion tint + nearest detection
      const { completedModules: cm, completedSyntheses: cs, discoveredLandmarks: dl } = completedRef.current;
      let nearest: BeaconHandle | null = null;
      let nearestDist = 4.6;

      for (const b of world.beacons) {
        b.coreMesh.rotation.y = elapsed * 1.4;
        b.coreMesh.position.y = (b.kind === 'synthesis' ? 1.7 : 1.45) + Math.sin(elapsed * 2.5 + b.worldPos.x) * 0.14;
        const done =
          b.kind === 'module'
            ? cm.includes(b.id)
            : b.kind === 'synthesis'
            ? cs.includes(b.id)
            : dl.includes(b.id);
        const mat = b.coreMesh.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = done ? 0.55 : 1.55;
        b.ringMesh.scale.setScalar(done ? 1.15 : 1.0 + Math.sin(elapsed * 3) * 0.08);

        const d = playerPosRef.current.distanceTo(b.worldPos);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = b;
        }
      }

      const nextKey = nearest ? `${nearest.kind}:${nearest.id}` : '';
      if (nextKey !== lastNearestKey) {
        lastNearestKey = nextKey;
        callbacksRef.current.onNearbyChange(nearest ? { kind: nearest.kind, id: nearest.id } : null);
      }

      // Nearest district detection
      let closestDist: DistrictId = lastDistrict;
      let bestD = Infinity;
      for (const d of DISTRICTS) {
        const dist = Math.hypot(playerPosRef.current.x - d.center[0], playerPosRef.current.z - d.center[1]);
        if (dist < bestD) {
          bestD = dist;
          closestDist = d.id;
        }
      }
      if (closestDist !== lastDistrict) {
        lastDistrict = closestDist;
        callbacksRef.current.onDistrictChange(closestDist);
      }

      composer.render();
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('resize', onResize);
      disposeObjectTree(scene);
      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="fixed inset-0 w-full h-full cursor-grab active:cursor-grabbing" />;
};
