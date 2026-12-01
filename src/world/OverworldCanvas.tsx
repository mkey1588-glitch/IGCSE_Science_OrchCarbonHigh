import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BeaconHandle, buildVeridiaWorld, getTerrainHeight } from './worldBuilder';
import { DISTRICT_MAP, DISTRICTS } from '../data';
import { DistrictId, TimeOfDay } from '../types/science';
import { disposeObjectTree } from '../simulation/renderers/labUtils';
import { applyStudioIBL } from '../graphics/pbrMaterials';
import { animateCharacter, buildArticulatedCharacter } from '../graphics/modelFactory';

export interface NearbyPrompt {
  kind: 'module' | 'synthesis' | 'landmark';
  id: string;
}

interface OverworldCanvasProps {
  initialDistrict: DistrictId;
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

function getPromenadeSpawnForDistrict(id: DistrictId): { pos: THREE.Vector3; yaw: number } {
  const dist = DISTRICT_MAP[id];
  const [cx, cz] = dist.center;
  // Place player 7 units inward toward central harbor bay so the camera sits over open promenade facing the district buildings
  const dirToCenter = new THREE.Vector2(-cx, -cz).normalize();
  const sx = cx + dirToCenter.x * 7.5;
  const sz = cz + dirToCenter.y * 7.5;
  const yaw = Math.atan2(dirToCenter.x, dirToCenter.y);
  return { pos: new THREE.Vector3(sx, getTerrainHeight(sx, sz), sz), yaw };
}

export const OverworldCanvas: React.FC<OverworldCanvasProps> = ({
  initialDistrict,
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

  const initialSpawn = getPromenadeSpawnForDistrict(initialDistrict);
  const playerTargetRef = useRef<THREE.Vector3 | null>(null);
  const playerPosRef = useRef<THREE.Vector3>(initialSpawn.pos);
  const yawOverrideRef = useRef<number | null>(initialSpawn.yaw);
  const currentDistrictRef = useRef<DistrictId>(initialDistrict);
  const scannerWaveRef = useRef<{ active: boolean; radius: number }>({ active: false, radius: 0 });

  // Handle Fast Travel Teleport (tab-local avatar movement)
  useEffect(() => {
    if (!teleportDistrictSignal) return;
    const spawn = getPromenadeSpawnForDistrict(teleportDistrictSignal.id);
    playerPosRef.current.copy(spawn.pos);
    yawOverrideRef.current = spawn.yaw;
    playerTargetRef.current = null;
    currentDistrictRef.current = teleportDistrictSignal.id;
    containerRef.current?.setAttribute('data-avatar-district', teleportDistrictSignal.id);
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
    scene.fog = new THREE.FogExp2(0x0c192c, 0.0055);

    const camera = new THREE.PerspectiveCamera(
      50,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.2,
      320
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const disposeIBL = applyStudioIBL(renderer, scene);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(container.clientWidth, container.clientHeight),
      0.24,
      0.42,
      0.88
    );
    composer.addPass(bloom);

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x1e293b, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    sunLight.position.set(42, 58, 30);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 155;
    sunLight.shadow.camera.left = -64;
    sunLight.shadow.camera.right = 64;
    sunLight.shadow.camera.top = 64;
    sunLight.shadow.camera.bottom = -64;
    scene.add(sunLight);

    const world = buildVeridiaWorld();
    scene.add(world.root);

    // Articulated Explorer Avatar
    const explorer = buildArticulatedCharacter({
      coatColor: 0xf8fafc,
      accentColor: 0x38bdf8,
      hatType: 'visor',
      withBackpack: true,
    });
    const haloRing = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.78, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = 0.08;
    explorer.group.add(haloRing);
    scene.add(explorer.group);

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
    let yaw = initialSpawn.yaw;
    let pitch = 0.48;
    let camDist = 15.5;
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
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.005, 0.22, 1.12);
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
      camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.015, 7.5, 32);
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
    let lastDistrict: DistrictId = currentDistrictRef.current;
    container.setAttribute('data-avatar-district', lastDistrict);

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (pausedRef.current) return;
      elapsed += dt;

      if (yawOverrideRef.current !== null) {
        yaw = yawOverrideRef.current;
        yawOverrideRef.current = null;
        camera.position.set(
          playerPosRef.current.x + Math.sin(yaw) * Math.cos(pitch) * camDist,
          playerPosRef.current.y + 1.6 + Math.sin(pitch) * camDist,
          playerPosRef.current.z + Math.cos(yaw) * Math.cos(pitch) * camDist
        );
      }

      // Time-of-Day atmosphere
      const tod = timeOfDayRef.current;
      if (tod === 'day') {
        world.skyUniforms.uTopColor.value.setHex(0x0c2d57);
        world.skyUniforms.uHorizonColor.value.setHex(0x38bdf8);
        (scene.fog as THREE.FogExp2).color.setHex(0x163859);
        sunLight.color.setHex(0xfffbeb);
        sunLight.intensity = 1.55;
        hemiLight.intensity = 0.9;
        world.waterUniforms.uSunColor.value.setHex(0xbae6fd);
      } else if (tod === 'sunset') {
        world.skyUniforms.uTopColor.value.setHex(0x1e1b4b);
        world.skyUniforms.uHorizonColor.value.setHex(0xf97316);
        (scene.fog as THREE.FogExp2).color.setHex(0x3b1d3d);
        sunLight.color.setHex(0xfb923c);
        sunLight.intensity = 1.35;
        hemiLight.intensity = 0.68;
        world.waterUniforms.uSunColor.value.setHex(0xfdba74);
      } else {
        world.skyUniforms.uTopColor.value.setHex(0x030712);
        world.skyUniforms.uHorizonColor.value.setHex(0x1e1b4b);
        (scene.fog as THREE.FogExp2).color.setHex(0x050914);
        sunLight.color.setHex(0x818cf8);
        sunLight.intensity = 0.7;
        hemiLight.intensity = 0.5;
        world.waterUniforms.uSunColor.value.setHex(0x6366f1);
      }

      // WASD / Arrow movement + click-to-move
      const sprint = keys.has('shift');
      const moveSpeed = 13.5 * (sprint ? 1.65 : 1.0);
      const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const moveDir = new THREE.Vector3();
      if (keys.has('w') || keys.has('arrowup')) moveDir.add(forward);
      if (keys.has('s') || keys.has('arrowdown')) moveDir.sub(forward);
      if (keys.has('d') || keys.has('arrowright')) moveDir.add(right);
      if (keys.has('a') || keys.has('arrowleft')) moveDir.sub(right);

      let isMoving = false;
      if (moveDir.lengthSq() > 0.01) {
        isMoving = true;
        playerTargetRef.current = null;
        moveDir.normalize().multiplyScalar(moveSpeed * dt);
        const nx = THREE.MathUtils.clamp(playerPosRef.current.x + moveDir.x, -56, 56);
        const nz = THREE.MathUtils.clamp(playerPosRef.current.z + moveDir.z, -56, 56);
        if (Math.hypot(nx, nz) > 16.2) {
          playerPosRef.current.set(nx, getTerrainHeight(nx, nz), nz);
        }
        explorer.group.rotation.y = Math.atan2(moveDir.x, moveDir.z);
      } else if (playerTargetRef.current) {
        const diff = new THREE.Vector3().subVectors(playerTargetRef.current, playerPosRef.current);
        diff.y = 0;
        if (diff.length() < 0.6) {
          playerTargetRef.current = null;
        } else {
          isMoving = true;
          diff.normalize().multiplyScalar(moveSpeed * dt);
          const nx = playerPosRef.current.x + diff.x;
          const nz = playerPosRef.current.z + diff.z;
          if (Math.hypot(nx, nz) > 16.2) {
            playerPosRef.current.set(nx, getTerrainHeight(nx, nz), nz);
          }
          explorer.group.rotation.y = Math.atan2(diff.x, diff.z);
        }
      }

      explorer.group.position.copy(playerPosRef.current);
      animateCharacter(explorer, elapsed, isMoving, sprint);

      // Camera smooth follow with ground-height floor clamp
      const camTarget = new THREE.Vector3(
        playerPosRef.current.x,
        playerPosRef.current.y + 1.5,
        playerPosRef.current.z
      );
      const desiredPos = new THREE.Vector3(
        camTarget.x + Math.sin(yaw) * Math.cos(pitch) * camDist,
        camTarget.y + Math.sin(pitch) * camDist,
        camTarget.z + Math.cos(yaw) * Math.cos(pitch) * camDist
      );
      const minCamY = getTerrainHeight(desiredPos.x, desiredPos.z) + 1.8;
      if (desiredPos.y < minCamY) desiredPos.y = minCamY;
      camera.position.lerp(desiredPos, 0.16);
      camera.lookAt(camTarget);

      world.animateWorld(elapsed, tod === 'night');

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

      // Beacons animation + nearest detection
      const { completedModules: cm, completedSyntheses: cs, discoveredLandmarks: dl } = completedRef.current;
      let nearest: BeaconHandle | null = null;
      let nearestDist = 4.8;

      for (const b of world.beacons) {
        b.coreMesh.rotation.y = elapsed * 1.4;
        b.outerRing.rotation.y = -elapsed * 1.1;
        b.outerRing.rotation.x = Math.sin(elapsed * 0.9 + b.worldPos.x) * 0.45;
        b.coreMesh.position.y = (b.kind === 'synthesis' ? 1.72 : 1.48) + Math.sin(elapsed * 2.5 + b.worldPos.x) * 0.12;
        const done =
          b.kind === 'module'
            ? cm.includes(b.id)
            : b.kind === 'synthesis'
            ? cs.includes(b.id)
            : dl.includes(b.id);
        const mat = b.coreMesh.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = done ? 0.5 : 1.45;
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
        currentDistrictRef.current = closestDist;
        container.setAttribute('data-avatar-district', closestDist);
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
      disposeIBL();
      disposeObjectTree(scene);
      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-avatar-district={initialDistrict}
      className="fixed inset-0 w-full h-full cursor-grab active:cursor-grabbing"
    />
  );
};
