import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  HardHat,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { SeverityIndicator } from '../SeverityText';
import type {
  HazardAlert,
  RestrictedZone,
  Site,
  WorkerRecord,
} from '../../types/siteguard';

export interface SiteTwin3DProps {
  site: Site | null;
  zones: RestrictedZone[];
  workers: WorkerRecord[];
  alerts: HazardAlert[];
  heightClass?: string;
  onSelectCamera?: (cameraId: string) => void;
  onSelectAlert?: (alert: HazardAlert) => void;
}

interface InspectTarget {
  kind: 'worker' | 'camera' | 'zone' | 'equipment' | 'alert';
  title: string;
  subtitle: string;
  severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  metrics: Array<{ label: string; value: string }>;
  alert?: HazardAlert;
}

type CameraPreset = 'isometric' | 'top' | 'crane' | 'structure';

const CAMERA_PRESETS: Record<
  CameraPreset,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  isometric: { label: 'Isometric', pos: [17, 13.5, 17], target: [0, 1.2, 0] },
  top: { label: 'Top Blueprint', pos: [0.01, 25, 0.01], target: [0, 0, 0] },
  crane: { label: 'Crane Sector', pos: [-11, 9.5, 11], target: [-4.8, 3.2, -3.5] },
  structure: { label: 'Steel Frame', pos: [12, 8.5, -10], target: [3.2, 2.5, -1.2] },
};

const CAMERA_NODES = [
  { id: 'CAM-01', label: 'CAM-01 · North Deck', x: -7.5, z: -6.5, yaw: Math.PI * 0.25 },
  { id: 'CAM-02', label: 'CAM-02 · Scaffolding', x: 7.5, z: -6.0, yaw: -Math.PI * 0.72 },
  { id: 'CAM-03', label: 'CAM-03 · Crane Yard', x: -7.2, z: 6.8, yaw: Math.PI * 0.78 },
  { id: 'CAM-04', label: 'CAM-04 · South Gate', x: 7.2, z: 6.5, yaw: -Math.PI * 0.28 },
];

// Reusable pre-allocated vectors outside animation loop
const _pointer = new THREE.Vector2();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

// Module-cached software-WebGL probe (never triggers WEBGL_lose_context)
let cachedSoftwareGl: boolean | null = null;
function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2', {
      failIfMajorPerformanceCaveat: false,
    }) as WebGL2RenderingContext | null;
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

function clearGroupAndDispose(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
        const renderable = obj as THREE.Mesh | THREE.Line;
        renderable.geometry?.dispose();
        const mat = renderable.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose();
      }
    });
  }
}

function createBlueprintGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#12161E';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(217, 243, 240, 0.07)';
  ctx.lineWidth = 1;
  const step = 32;
  for (let i = 0; i <= 1024; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Major sector grid
  ctx.strokeStyle = 'rgba(200, 255, 69, 0.12)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 1024; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Haul road markings
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.fillRect(420, 0, 184, 1024);

  ctx.strokeStyle = 'rgba(200, 255, 69, 0.24)';
  ctx.setLineDash([18, 14]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(512, 0);
  ctx.lineTo(512, 1024);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildTowerCraneGroup(
  registerHitbox: (mesh: THREE.Object3D, info: InspectTarget) => void,
): THREE.Group {
  const group = new THREE.Group();
  const steelDark = new THREE.MeshStandardMaterial({
    color: 0x262b36,
    roughness: 0.45,
    metalness: 0.72,
  });
  const craneYellow = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.38,
    metalness: 0.35,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x3b404c,
    roughness: 0.88,
    metalness: 0.05,
  });
  const cabGlass = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.65,
  });

  // 1. Concrete Ballast Base
  const pad = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 2.2), concreteMat);
  pad.position.y = 0.175;
  pad.castShadow = true;
  pad.receiveShadow = true;
  group.add(pad);

  // 2. Mast Column Core
  const mastHeight = 7.4;
  const mastCore = new THREE.Mesh(new THREE.BoxGeometry(0.68, mastHeight, 0.68), craneYellow);
  mastCore.position.y = 0.35 + mastHeight / 2;
  mastCore.castShadow = true;
  group.add(mastCore);

  // 3. Slewing Ring & Turntable
  const slew = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.35, 16), steelDark);
  slew.position.y = 0.35 + mastHeight + 0.175;
  group.add(slew);

  // 4. Operator Cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.85), cabGlass);
  cab.position.set(0.75, 0.35 + mastHeight + 0.7, 0.5);
  cab.castShadow = true;
  group.add(cab);

  // 5. Apex Peak
  const apex = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 4), craneYellow);
  apex.position.y = 0.35 + mastHeight + 1.1;
  apex.rotation.y = Math.PI / 4;
  group.add(apex);

  // 6. Main Boom Jib
  const boom = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.42, 0.45), craneYellow);
  boom.position.set(2.4, 0.35 + mastHeight + 0.55, 0);
  boom.castShadow = true;
  group.add(boom);

  // 7. Counter-Jib + Counterweights
  const counterJib = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.36, 0.44), steelDark);
  counterJib.position.set(-1.6, 0.35 + mastHeight + 0.52, 0);
  group.add(counterJib);

  const ballast = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 0.9), concreteMat);
  ballast.position.set(-2.5, 0.35 + mastHeight + 0.55, 0);
  ballast.castShadow = true;
  group.add(ballast);

  // 8. Trolley + Hoist Cable + Hook Block
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.25, 0.56), steelDark);
  trolley.position.set(4.1, 0.35 + mastHeight + 0.28, 0);
  group.add(trolley);

  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.8, 8), steelDark);
  cable.position.set(4.1, 0.35 + mastHeight - 1.65, 0);
  group.add(cable);

  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.24), craneYellow);
  hook.position.set(4.1, 0.35 + mastHeight - 3.6, 0);
  group.add(hook);

  // Invisible simplified hitbox for raycasting
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 8.6, 3.2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.y = 4.3;
  hitMesh.layers.set(1);
  group.add(hitMesh);
  registerHitbox(hitMesh, {
    kind: 'equipment',
    title: 'Tower Crane · TC-01',
    subtitle: 'West Material Hoist Sector',
    severity: 'HIGH',
    metrics: [
      { label: 'Jib Reach', value: '38 m' },
      { label: 'Hook Clearance', value: '4.2 m' },
      { label: 'Zone Link', value: 'Swing Perimeter' },
    ],
  });

  return group;
}

function buildSteelBuildingGroup(): THREE.Group {
  const group = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x2c323d,
    roughness: 0.85,
    metalness: 0.08,
  });
  const slabEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    roughness: 0.65,
    metalness: 0.15,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.32,
    metalness: 0.78,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xc8ff45,
    roughness: 0.4,
    metalness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.35, 5.4), concreteMat);
  base.position.y = 0.175;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);

  const deckHeights = [0.35, 2.25, 4.15];
  deckHeights.forEach((y, idx) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.22, 5.0), slabEdgeMat);
    slab.position.y = y + 0.11;
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    if (idx > 0) {
      const railFront = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.08, 0.08), railMat);
      railFront.position.set(0, y + 0.75, 2.46);
      group.add(railFront);
      const railSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 4.9), railMat);
      railSide.position.set(-3.16, y + 0.75, 0);
      group.add(railSide);
    }
  });

  const colX = [-2.95, -0.98, 0.98, 2.95];
  const colZ = [-2.25, 0, 2.25];
  const colGeo = new THREE.BoxGeometry(0.22, 5.4, 0.22);
  for (const x of colX) {
    for (const z of colZ) {
      const col = new THREE.Mesh(colGeo, steelMat);
      col.position.set(x, 0.35 + 2.7, z);
      col.castShadow = true;
      group.add(col);
    }
  }

  const core = new THREE.Mesh(new THREE.BoxGeometry(1.7, 5.8, 1.7), concreteMat);
  core.position.set(0.95, 2.9, -0.6);
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  return group;
}

function buildExcavatorGroup(
  registerHitbox: (mesh: THREE.Object3D, info: InspectTarget) => void,
): THREE.Group {
  const group = new THREE.Group();
  const trackMat = new THREE.MeshStandardMaterial({
    color: 0x181b22,
    roughness: 0.85,
    metalness: 0.2,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.38,
    metalness: 0.35,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.75,
  });
  const cabGlass = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.1,
    metalness: 0.25,
    transparent: true,
    opacity: 0.7,
  });

  [-0.7, 0.7].forEach((z) => {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.42, 0.42), trackMat);
    tread.position.set(0, 0.21, z);
    tread.castShadow = true;
    group.add(tread);
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.26, 1.1), steelMat);
  chassis.position.y = 0.45;
  group.add(chassis);

  const house = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.78, 1.45), bodyMat);
  house.position.set(-0.2, 0.95, 0);
  house.castShadow = true;
  group.add(house);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.82, 0.7), cabGlass);
  cab.position.set(0.25, 1.12, 0.36);
  group.add(cab);

  const boom = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.26, 0.24), bodyMat);
  boom.position.set(1.25, 1.55, -0.15);
  boom.rotation.z = 0.48;
  boom.castShadow = true;
  group.add(boom);

  const stick = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 0.2), bodyMat);
  stick.position.set(2.35, 1.45, -0.15);
  stick.rotation.z = -0.75;
  stick.castShadow = true;
  group.add(stick);

  const bucket = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.56), steelMat);
  bucket.position.set(2.85, 0.65, -0.15);
  bucket.castShadow = true;
  group.add(bucket);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 2.2, 2.0),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.set(0.8, 1.1, 0);
  hitMesh.layers.set(1);
  group.add(hitMesh);
  registerHitbox(hitMesh, {
    kind: 'equipment',
    title: 'Hydraulic Excavator · EX-04',
    subtitle: 'Excavation Trench Sector',
    severity: 'MEDIUM',
    metrics: [
      { label: 'Swing Radius', value: '6.5 m' },
      { label: 'Engine State', value: 'Active Cycle' },
      { label: 'Proximity Guard', value: 'Enabled' },
    ],
  });

  return group;
}

function buildCameraNodeGroup(
  cam: (typeof CAMERA_NODES)[number],
  registerHitbox: (mesh: THREE.Object3D, info: InspectTarget) => void,
): { group: THREE.Group; fovCone: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(cam.x, 0, cam.z);

  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.75,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.28,
    metalness: 0.3,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xc8ff45,
    emissive: 0xc8ff45,
    emissiveIntensity: 0.6,
    roughness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.16, 12), poleMat);
  base.position.y = 0.08;
  group.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.6, 10), poleMat);
  pole.position.y = 1.8;
  pole.castShadow = true;
  group.add(pole);

  const head = new THREE.Group();
  head.position.set(0, 3.55, 0);
  head.rotation.y = cam.yaw;

  const casing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.56), bodyMat);
  head.add(casing);

  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 12), lensMat);
  lens.rotation.x = Math.PI / 2;
  lens.position.z = 0.3;
  head.add(lens);
  group.add(head);

  const fovMat = new THREE.MeshBasicMaterial({
    color: 0x5eead4,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const fovCone = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 6.2, 24, 1, -0.42, 0.84),
    fovMat,
  );
  fovCone.rotation.x = -Math.PI / 2;
  fovCone.rotation.z = cam.yaw - Math.PI / 2;
  fovCone.position.y = 0.04;
  group.add(fovCone);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 3.9, 0.9),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.y = 1.95;
  hitMesh.layers.set(1);
  group.add(hitMesh);

  registerHitbox(hitMesh, {
    kind: 'camera',
    title: cam.label,
    subtitle: 'Fixed Site Vision Feed',
    metrics: [
      { label: 'Mount Height', value: '3.6 m' },
      { label: 'FOV Span', value: '82 deg' },
      { label: 'Action', value: 'Click to open Vision Studio' },
    ],
  });

  return { group, fovCone };
}

function buildWorkerGroup(
  worker: WorkerRecord,
  pos: [number, number],
  registerHitbox: (mesh: THREE.Object3D, info: InspectTarget) => void,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(pos[0], 0, pos[1]);

  const isCompliant = worker.compliance_status === 'compliant';
  const isCritical = worker.zone_intrusion || (!worker.has_helmet && !worker.has_vest);
  const ringColor = isCritical ? 0xff4f5e : isCompliant ? 0x5eead4 : 0xf59e0b;

  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
  });
  const torsoMat = new THREE.MeshStandardMaterial({
    color: worker.has_vest ? 0xc8ff45 : 0x475569,
    roughness: 0.52,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd6b094,
    roughness: 0.65,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.3,
    metalness: 0.1,
  });

  [-0.1, 0.1].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.68, 10), pantsMat);
    leg.position.set(x, 0.34, 0);
    leg.castShadow = true;
    group.add(leg);
  });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), torsoMat);
  torso.position.y = 0.96;
  torso.castShadow = true;
  group.add(torso);

  [-0.27, 0.27].forEach((x) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.5, 8), torsoMat);
    arm.position.set(x, 0.95, 0);
    arm.castShadow = true;
    group.add(arm);
  });

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 14), skinMat);
  head.position.y = 1.42;
  head.castShadow = true;
  group.add(head);

  if (worker.has_helmet) {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      helmetMat,
    );
    dome.position.y = 1.45;
    group.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.025, 14), helmetMat);
    brim.position.set(0, 1.45, 0.03);
    group.add(brim);
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.5, 24),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);

  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 1.8, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.y = 0.9;
  hitMesh.layers.set(1);
  group.add(hitMesh);

  registerHitbox(hitMesh, {
    kind: 'worker',
    title: worker.tracking_id,
    subtitle: isCompliant ? 'PPE Verified' : 'Compliance Deviation',
    severity: isCritical ? 'CRITICAL' : isCompliant ? 'LOW' : 'HIGH',
    metrics: [
      { label: 'Helmet', value: worker.has_helmet ? 'Detected' : 'Missing' },
      { label: 'Safety Vest', value: worker.has_vest ? 'Detected' : 'Missing' },
      { label: 'Confidence', value: `${Math.round(worker.confidence * 100)}%` },
      {
        label: 'Zone Intrusion',
        value: worker.zone_intrusion ? 'Yes' : 'Clear',
      },
    ],
  });

  return group;
}

/**
 * Interactive 2D Isometric Blueprint Canvas fallback used only when WebGL is blocked
 * or unavailable in the user's browser environment.
 */
function BlueprintFallbackCanvas({
  preset,
  zones,
  workers,
  alerts,
  workerPositions,
  showZones,
  showCameras,
  showWorkers,
  onHoverTitle,
  onInspect,
}: {
  preset: CameraPreset;
  zones: RestrictedZone[];
  workers: WorkerRecord[];
  alerts: HazardAlert[];
  workerPositions: Array<[number, number]>;
  showZones: boolean;
  showCameras: boolean;
  showWorkers: boolean;
  onHoverTitle: (title: string | null) => void;
  onInspect: (target: InspectTarget) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitSpotsRef = useRef<Array<{ x: number; y: number; r: number; target: InspectTarget }>>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      const parent = canvas.parentElement;
      const w = parent?.clientWidth || 800;
      const h = parent?.clientHeight || 520;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Background
      ctx.fillStyle = '#0B0D11';
      ctx.fillRect(0, 0, w, h);

      const scale = Math.min(w / 24, h / 20);
      const cx = w / 2;
      const cy = h / 2 + 12;

      const project = (wx: number, wy: number, wz: number): [number, number] => {
        if (preset === 'top') {
          return [cx + wx * scale * 1.05, cy + wz * scale * 1.05];
        }
        const angle = preset === 'crane' ? 0.55 : preset === 'structure' ? -0.85 : 0.72;
        const rx = wx * Math.cos(angle) - wz * Math.sin(angle);
        const rz = wx * Math.sin(angle) + wz * Math.cos(angle);
        return [cx + rx * scale * 0.96, cy + rz * scale * 0.52 - wy * scale * 0.85];
      };

      // Blueprint grid
      ctx.strokeStyle = 'rgba(217, 243, 240, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = -10; gx <= 10; gx += 2) {
        const [x1, y1] = project(gx, 0, -8.5);
        const [x2, y2] = project(gx, 0, 8.5);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      for (let gz = -8; gz <= 8; gz += 2) {
        const [x1, y1] = project(-10, 0, gz);
        const [x2, y2] = project(10, 0, gz);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Platform border
      const corners = [
        project(-10, 0, -8.5),
        project(10, 0, -8.5),
        project(10, 0, 8.5),
        project(-10, 0, 8.5),
      ];
      ctx.strokeStyle = 'rgba(200, 255, 69, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      corners.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.stroke();

      const spots: Array<{ x: number; y: number; r: number; target: InspectTarget }> = [];

      // Restricted zones
      if (showZones) {
        zones.forEach((z) => {
          if (z.polygon_coordinates.length < 3) return;
          const isCrit = z.severity === 'CRITICAL';
          ctx.fillStyle = isCrit ? 'rgba(255, 79, 94, 0.16)' : 'rgba(245, 158, 11, 0.16)';
          ctx.strokeStyle = isCrit ? '#FF4F5E' : '#F59E0B';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          let avgX = 0;
          let avgY = 0;
          z.polygon_coordinates.forEach((pt, idx) => {
            const [px, py] = project((pt.x - 0.5) * 18, 0.05, (pt.y - 0.5) * 16);
            avgX += px;
            avgY += py;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          avgX /= z.polygon_coordinates.length;
          avgY /= z.polygon_coordinates.length;
          spots.push({
            x: avgX,
            y: avgY,
            r: 22,
            target: {
              kind: 'zone',
              title: z.zone_name,
              subtitle: 'Restricted Exclusion Polygon',
              severity: z.severity,
              metrics: [
                { label: 'Vertices', value: String(z.polygon_coordinates.length) },
                { label: 'Risk Tier', value: z.severity },
                { label: 'Rule', value: 'Ground-contact ray test' },
              ],
            },
          });
        });
      }

      // Steel Building footprint + isometric decks
      [0.35, 2.25, 4.15].forEach((deckY, idx) => {
        const bCorners = [
          project(0.2, deckY, -4.1),
          project(6.6, deckY, -4.1),
          project(6.6, deckY, 0.9),
          project(0.2, deckY, 0.9),
        ];
        ctx.fillStyle = idx === 2 ? 'rgba(59, 66, 82, 0.55)' : 'rgba(44, 50, 61, 0.45)';
        ctx.strokeStyle = idx > 0 ? 'rgba(200, 255, 69, 0.55)' : 'rgba(148, 163, 184, 0.4)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        bCorners.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });

      // Tower Crane TC-01
      const [crBaseX, crBaseY] = project(-5.2, 0, -3.4);
      const [crTopX, crTopY] = project(-5.2, 7.8, -3.4);
      const [crTipX, crTipY] = project(0.8, 7.8, -3.4);
      const [crTailX, crTailY] = project(-7.6, 7.8, -3.4);
      ctx.strokeStyle = '#EAB308';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(crBaseX, crBaseY);
      ctx.lineTo(crTopX, crTopY);
      ctx.moveTo(crTailX, crTailY);
      ctx.lineTo(crTipX, crTipY);
      ctx.stroke();
      spots.push({
        x: crTopX,
        y: crTopY,
        r: 20,
        target: {
          kind: 'equipment',
          title: 'Tower Crane · TC-01',
          subtitle: 'West Material Hoist Sector',
          severity: 'HIGH',
          metrics: [
            { label: 'Jib Reach', value: '38 m' },
            { label: 'Hook Clearance', value: '4.2 m' },
            { label: 'Zone Link', value: 'Swing Perimeter' },
          ],
        },
      });

      // Excavator EX-04
      const [exX, exY] = project(-3.4, 0.8, 3.8);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(exX - 12, exY - 8, 24, 14);
      spots.push({
        x: exX,
        y: exY,
        r: 18,
        target: {
          kind: 'equipment',
          title: 'Hydraulic Excavator · EX-04',
          subtitle: 'Excavation Trench Sector',
          severity: 'MEDIUM',
          metrics: [
            { label: 'Swing Radius', value: '6.5 m' },
            { label: 'Engine State', value: 'Active Cycle' },
            { label: 'Proximity Guard', value: 'Enabled' },
          ],
        },
      });

      // Camera Towers
      if (showCameras) {
        CAMERA_NODES.forEach((cam) => {
          const [cxp, cyp] = project(cam.x, 3.5, cam.z);
          const [bpx, bpy] = project(cam.x, 0, cam.z);
          ctx.strokeStyle = 'rgba(94, 234, 212, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(bpx, bpy);
          ctx.lineTo(cxp, cyp);
          ctx.stroke();

          ctx.fillStyle = '#C8FF45';
          ctx.beginPath();
          ctx.arc(cxp, cyp, 5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#D9F3F0';
          ctx.font = '10px monospace';
          ctx.fillText(cam.id, cxp + 8, cyp + 3);

          spots.push({
            x: cxp,
            y: cyp,
            r: 14,
            target: {
              kind: 'camera',
              title: cam.label,
              subtitle: 'Fixed Site Vision Feed',
              metrics: [
                { label: 'Mount Height', value: '3.6 m' },
                { label: 'FOV Span', value: '82 deg' },
                { label: 'Action', value: 'Click to open Vision Studio' },
              ],
            },
          });
        });
      }

      // Workers
      if (showWorkers) {
        workers.forEach((worker, idx) => {
          const pos = workerPositions[idx] || [0, 0];
          const [wx, wy] = project(pos[0], 0.8, pos[1]);
          const isCompliant = worker.compliance_status === 'compliant';
          const isCrit = worker.zone_intrusion || (!worker.has_helmet && !worker.has_vest);
          const color = isCrit ? '#FF4F5E' : isCompliant ? '#5EEAD4' : '#F59E0B';

          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(wx, wy + 8, 10, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = worker.has_vest ? '#C8FF45' : '#64748B';
          ctx.beginPath();
          ctx.arc(wx, wy, 5.5, 0, Math.PI * 2);
          ctx.fill();

          spots.push({
            x: wx,
            y: wy,
            r: 14,
            target: {
              kind: 'worker',
              title: worker.tracking_id,
              subtitle: isCompliant ? 'PPE Verified' : 'Compliance Deviation',
              severity: isCrit ? 'CRITICAL' : isCompliant ? 'LOW' : 'HIGH',
              metrics: [
                { label: 'Helmet', value: worker.has_helmet ? 'Detected' : 'Missing' },
                { label: 'Safety Vest', value: worker.has_vest ? 'Detected' : 'Missing' },
                { label: 'Confidence', value: `${Math.round(worker.confidence * 100)}%` },
                { label: 'Zone Intrusion', value: worker.zone_intrusion ? 'Yes' : 'Clear' },
              ],
            },
          });
        });

        // Alert markers
        alerts.slice(0, 8).forEach((al, idx) => {
          const ax = ((idx % 4) - 1.5) * 3.1 - 1.0;
          const az = (Math.floor(idx / 4) - 0.5) * 3.6;
          const [px, py] = project(ax, 2.3, az);
          const color = al.severity === 'CRITICAL' ? '#FF4F5E' : '#F59E0B';

          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(px, py - 7);
          ctx.lineTo(px + 6, py);
          ctx.lineTo(px, py + 7);
          ctx.lineTo(px - 6, py);
          ctx.closePath();
          ctx.fill();

          spots.push({
            x: px,
            y: py,
            r: 14,
            target: {
              kind: 'alert',
              title: al.category.replace(/_/g, ' '),
              subtitle: `${al.camera_source} · ${al.timestamp.toFixed(1)}s`,
              severity: al.severity,
              alert: al,
              metrics: [
                { label: 'Alert ID', value: al.id },
                { label: 'Confidence', value: `${Math.round(al.confidence * 100)}%` },
                { label: 'Status', value: al.status },
              ],
            },
          });
        });
      }

      hitSpotsRef.current = spots;
    };

    draw();
    window.addEventListener('resize', draw);
    return () => window.removeEventListener('resize', draw);
  }, [preset, zones, workers, alerts, workerPositions, showZones, showCameras, showWorkers]);

  const findHit = (clientX: number, clientY: number): InspectTarget | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    for (let i = hitSpotsRef.current.length - 1; i >= 0; i--) {
      const s = hitSpotsRef.current[i];
      if (Math.hypot(px - s.x, py - s.y) <= s.r) return s.target;
    }
    return null;
  };

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block cursor-pointer"
      onPointerMove={(e) => {
        const hit = findHit(e.clientX, e.clientY);
        onHoverTitle(hit ? hit.title : null);
      }}
      onClick={(e) => {
        const hit = findHit(e.clientX, e.clientY);
        if (hit) onInspect(hit);
      }}
    />
  );
}

export function SiteTwin3D({
  site,
  zones,
  workers,
  alerts,
  heightClass = 'h-[500px] lg:h-[580px]',
  onSelectCamera,
  onSelectAlert,
}: SiteTwin3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [preset, setPreset] = useState<CameraPreset>('isometric');
  const [showZones, setShowZones] = useState(true);
  const [showCameras, setShowCameras] = useState(true);
  const [showWorkers, setShowWorkers] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [use2DFallback, setUse2DFallback] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [hoveredTitle, setHoveredTitle] = useState<string | null>(null);
  const [inspected, setInspected] = useState<InspectTarget | null>(null);

  const requestRenderRef = useRef<() => void>(() => {});
  const presetTargetRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    look: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS.isometric.pos),
    look: new THREE.Vector3(...CAMERA_PRESETS.isometric.target),
  });

  const sceneRefs = useRef<{
    zones?: THREE.Group;
    cameras?: THREE.Group;
    workers?: THREE.Group;
    staticHitboxes: THREE.Object3D[];
    dynamicHitboxes: THREE.Object3D[];
    hitboxInfo: Map<THREE.Object3D, InspectTarget>;
  }>({
    staticHitboxes: [],
    dynamicHitboxes: [],
    hitboxInfo: new Map(),
  });

  const callbacksRef = useRef({ onSelectCamera, onSelectAlert });
  callbacksRef.current = { onSelectCamera, onSelectAlert };

  // Deterministic 3D coordinates derived from real zones/workers/alerts
  const workerPositions = useMemo(() => {
    const pts: Array<[number, number]> = [];
    const zoneCenter =
      zones[0] && zones[0].polygon_coordinates.length > 0
        ? zones[0].polygon_coordinates.reduce(
            (acc, p) => ({
              x: acc.x + (p.x - 0.5) * 18,
              z: acc.z + (p.y - 0.5) * 16,
            }),
            { x: 0, z: 0 },
          )
        : { x: -3.2, z: -2.0 };
    if (zones[0]?.polygon_coordinates.length) {
      zoneCenter.x /= zones[0].polygon_coordinates.length;
      zoneCenter.z /= zones[0].polygon_coordinates.length;
    }

    workers.forEach((w, idx) => {
      if (w.zone_intrusion) {
        pts.push([zoneCenter.x + (idx % 2 === 0 ? 0.5 : -0.5), zoneCenter.z]);
      } else {
        const angle = (idx / Math.max(1, workers.length)) * Math.PI * 1.6 + 0.4;
        const r = 3.2 + (idx % 3) * 1.45;
        pts.push([
          THREE.MathUtils.clamp(Math.cos(angle) * r + 1.8, -8, 8),
          THREE.MathUtils.clamp(Math.sin(angle) * r, -7, 7),
        ]);
      }
    });
    return pts;
  }, [workers, zones]);

  // Mount Three.js WebGLRenderer strictly ONCE per component mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    // Pre-acquire WebGL2 context directly so blocked/unsupported environments never emit Three.js errors
    const canvas = document.createElement('canvas');
    let preGl: WebGL2RenderingContext | null = null;
    try {
      preGl = canvas.getContext('webgl2', {
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false,
      }) as WebGL2RenderingContext | null;
    } catch {
      preGl = null;
    }

    if (!preGl) {
      setUse2DFallback(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        context: preGl,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setUse2DFallback(true);
      return;
    }

    setUse2DFallback(false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = container.clientWidth || 800;
    const initH = container.clientHeight || 520;
    renderer.setSize(initW, initH);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0d11);
    scene.fog = new THREE.Fog(0x0b0d11, 28, 66);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 120);
    camera.position.set(...CAMERA_PRESETS.isometric.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minPolarAngle = 0.12;
    controls.minDistance = 8;
    controls.maxDistance = 38;
    controls.target.set(...CAMERA_PRESETS.isometric.target);

    // 3-point lighting + HemisphereLight
    const hemi = new THREE.HemisphereLight(0xd9f3f0, 0x161922, 0.62);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.85);
    keyLight.position.set(16, 22, 12);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 16;
    keyLight.shadow.camera.bottom = -16;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.75);
    rimLight.position.set(-14, 10, -16);
    scene.add(rimLight);

    // Ground slab + blueprint grid texture
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const groundTex = createBlueprintGroundTexture(maxAniso);
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.88,
      metalness: 0.08,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(54, 54), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Site platform plinth
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(20, 0.18, 17),
      new THREE.MeshStandardMaterial({ color: 0x161a23, roughness: 0.75, metalness: 0.15 }),
    );
    plinth.position.y = -0.08;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const hitboxInfo = new Map<THREE.Object3D, InspectTarget>();
    const staticHitboxes: THREE.Object3D[] = [];
    const registerStaticHitbox = (mesh: THREE.Object3D, info: InspectTarget) => {
      staticHitboxes.push(mesh);
      hitboxInfo.set(mesh, info);
    };

    // Structural buildings & equipment
    const steelBuilding = buildSteelBuildingGroup();
    steelBuilding.position.set(3.4, 0, -1.6);
    scene.add(steelBuilding);

    const crane = buildTowerCraneGroup(registerStaticHitbox);
    crane.position.set(-5.2, 0, -3.4);
    scene.add(crane);

    const excavator = buildExcavatorGroup(registerStaticHitbox);
    excavator.position.set(-3.4, 0, 3.8);
    excavator.rotation.y = 0.42;
    scene.add(excavator);

    // Layers
    const zonesLayer = new THREE.Group();
    const camerasLayer = new THREE.Group();
    const workersLayer = new THREE.Group();
    scene.add(zonesLayer, camerasLayer, workersLayer);

    CAMERA_NODES.forEach((cam) => {
      const { group } = buildCameraNodeGroup(cam, registerStaticHitbox);
      camerasLayer.add(group);
    });

    sceneRefs.current = {
      zones: zonesLayer,
      cameras: camerasLayer,
      workers: workersLayer,
      staticHitboxes,
      dynamicHitboxes: [],
      hitboxInfo,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let contextLost = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastClock = performance.now();

    function afterDraw(cb: () => void) {
      if (disposed || contextLost) {
        cb();
        return;
      }
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || gl.isContextLost()) {
        cb();
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed || contextLost || gl.isContextLost()) {
          gl.deleteSync(sync);
          cb();
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed || contextLost) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed || contextLost) {
          renderBusy = false;
          return;
        }
        const dt = Math.min(0.1, (now - lastClock) / 1000);
        lastClock = now;
        renderDirty = false;

        let needsMore = false;
        if (presetTargetRef.current.active) {
          const lambda = 7.5;
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            presetTargetRef.current.pos.x,
            lambda,
            dt,
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            presetTargetRef.current.pos.y,
            lambda,
            dt,
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            presetTargetRef.current.pos.z,
            lambda,
            dt,
          );
          controls.target.x = THREE.MathUtils.damp(
            controls.target.x,
            presetTargetRef.current.look.x,
            lambda,
            dt,
          );
          controls.target.y = THREE.MathUtils.damp(
            controls.target.y,
            presetTargetRef.current.look.y,
            lambda,
            dt,
          );
          controls.target.z = THREE.MathUtils.damp(
            controls.target.z,
            presetTargetRef.current.look.z,
            lambda,
            dt,
          );
          const dist =
            camera.position.distanceTo(presetTargetRef.current.pos) +
            controls.target.distanceTo(presetTargetRef.current.look);
          if (dist < 0.05) {
            presetTargetRef.current.active = false;
          } else {
            needsMore = true;
          }
        }

        const didControlMove = controls.update();
        if (didControlMove || needsMore) renderDirty = true;

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed && !contextLost) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;
    requestRender();

    const onControlStart = () => {
      presetTargetRef.current.active = false;
    };
    const onControlChange = () => requestRender();
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Raycasting on layer 1
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    let lastMove = 0;

    const pickHit = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, camera);
      const targets = [
        ...sceneRefs.current.staticHitboxes,
        ...sceneRefs.current.dynamicHitboxes,
      ];
      const hits = raycaster.intersectObjects(targets, false);
      return hits.length > 0 ? sceneRefs.current.hitboxInfo.get(hits[0].object) ?? null : null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMove < 50) return;
      lastMove = now;
      const hit = pickHit(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      setHoveredTitle(hit ? hit.title : null);
    };

    const onClick = (e: MouseEvent) => {
      const hit = pickHit(e.clientX, e.clientY);
      if (hit) {
        setInspected(hit);
        if (hit.kind === 'alert' && hit.alert) {
          callbacksRef.current.onSelectAlert?.(hit.alert);
        }
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('click', onClick);

    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    resizeObserver?.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      setUse2DFallback(true);
    };
    const onContextRestored = () => {
      contextLost = false;
      setUse2DFallback(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    return () => {
      disposed = true;
      requestRenderRef.current = () => {};
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('click', onClick);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      groundTex.dispose();
      envTarget.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
          const m = obj as THREE.Mesh | THREE.Line;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      renderer.dispose();
    };
  }, [retryNonce]);

  // Update dynamic zones, workers, and alert beacons without recreating WebGLRenderer
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.zones || !refs.workers) return;

    // Clear prior dynamic hitboxes from registry
    refs.dynamicHitboxes.forEach((hb) => refs.hitboxInfo.delete(hb));
    refs.dynamicHitboxes = [];

    clearGroupAndDispose(refs.zones);
    clearGroupAndDispose(refs.workers);

    const registerDynamicHitbox = (mesh: THREE.Object3D, info: InspectTarget) => {
      refs.dynamicHitboxes.push(mesh);
      refs.hitboxInfo.set(mesh, info);
    };

    // Restricted zones from backend polygon coordinates
    zones.forEach((z) => {
      if (z.polygon_coordinates.length < 3) return;
      const shape = new THREE.Shape();
      z.polygon_coordinates.forEach((pt, idx) => {
        const wx = (pt.x - 0.5) * 18;
        const wz = (pt.y - 0.5) * 16;
        if (idx === 0) shape.moveTo(wx, -wz);
        else shape.lineTo(wx, -wz);
      });
      shape.closePath();

      const isCrit = z.severity === 'CRITICAL';
      const zoneColor = isCrit ? 0xff4f5e : 0xf59e0b;
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);

      const fillMat = new THREE.MeshBasicMaterial({
        color: zoneColor,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const polyMesh = new THREE.Mesh(geo, fillMat);
      polyMesh.position.y = 0.03;
      refs.zones!.add(polyMesh);

      const linePts = z.polygon_coordinates.map(
        (pt) => new THREE.Vector3((pt.x - 0.5) * 18, 0.07, (pt.y - 0.5) * 16),
      );
      if (linePts.length > 0) linePts.push(linePts[0].clone());
      const border = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(linePts),
        new THREE.LineBasicMaterial({ color: zoneColor }),
      );
      refs.zones!.add(border);

      const cx =
        z.polygon_coordinates.reduce((acc, p) => acc + (p.x - 0.5) * 18, 0) /
        z.polygon_coordinates.length;
      const cz =
        z.polygon_coordinates.reduce((acc, p) => acc + (p.y - 0.5) * 16, 0) /
        z.polygon_coordinates.length;
      const zHit = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.1, 0.6, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      zHit.position.set(cx, 0.3, cz);
      zHit.layers.set(1);
      refs.zones!.add(zHit);
      registerDynamicHitbox(zHit, {
        kind: 'zone',
        title: z.zone_name,
        subtitle: 'Restricted Exclusion Polygon',
        severity: z.severity,
        metrics: [
          { label: 'Vertices', value: String(z.polygon_coordinates.length) },
          { label: 'Risk Tier', value: z.severity },
          { label: 'Rule', value: 'Ground-contact ray test' },
        ],
      });
    });

    // Workers from backend records
    workers.forEach((w, idx) => {
      const pos = workerPositions[idx] || [0, 0];
      const wg = buildWorkerGroup(w, pos, registerDynamicHitbox);
      refs.workers!.add(wg);
    });

    // Alert hazard beacons
    alerts.slice(0, 8).forEach((al, idx) => {
      const isCrit = al.severity === 'CRITICAL';
      const beaconColor = isCrit ? 0xff4f5e : 0xf59e0b;
      const wx = ((idx % 4) - 1.5) * 3.1 - 1.0;
      const wz = (Math.floor(idx / 4) - 0.5) * 3.6;

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 2.3, 8),
        new THREE.MeshBasicMaterial({ color: beaconColor }),
      );
      stem.position.set(wx, 1.15, wz);
      refs.workers!.add(stem);

      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshStandardMaterial({
          color: beaconColor,
          emissive: beaconColor,
          emissiveIntensity: 0.7,
          roughness: 0.2,
        }),
      );
      diamond.position.set(wx, 2.45, wz);
      refs.workers!.add(diamond);

      const aHit = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 2.8, 0.8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      aHit.position.set(wx, 1.4, wz);
      aHit.layers.set(1);
      refs.workers!.add(aHit);
      registerDynamicHitbox(aHit, {
        kind: 'alert',
        title: al.category.replace(/_/g, ' '),
        subtitle: `${al.camera_source} · ${al.timestamp.toFixed(1)}s`,
        severity: al.severity,
        alert: al,
        metrics: [
          { label: 'Alert ID', value: al.id },
          { label: 'Confidence', value: `${Math.round(al.confidence * 100)}%` },
          { label: 'Status', value: al.status },
        ],
      });
    });

    requestRenderRef.current();
  }, [zones, workers, alerts, workerPositions, retryNonce]);

  // Sync layer visibility toggles
  useEffect(() => {
    const refs = sceneRefs.current;
    if (refs.zones) refs.zones.visible = showZones;
    if (refs.cameras) refs.cameras.visible = showCameras;
    if (refs.workers) refs.workers.visible = showWorkers;
    requestRenderRef.current();
  }, [showZones, showCameras, showWorkers]);

  const handleSelectPreset = (next: CameraPreset) => {
    setPreset(next);
    const cfg = CAMERA_PRESETS[next];
    _targetPos.set(...cfg.pos);
    _targetLook.set(...cfg.target);
    presetTargetRef.current.pos.copy(_targetPos);
    presetTargetRef.current.look.copy(_targetLook);
    presetTargetRef.current.active = true;
    requestRenderRef.current();
  };

  return (
    <div
      className={`relative spatial-surface overflow-hidden select-none ${heightClass}`}
      aria-label="Interactive 3D construction site digital twin"
    >
      {/* Dedicated WebGL Mount Container (never contains React HUD children) */}
      <div
        ref={mountRef}
        className={`w-full h-full ${use2DFallback ? 'hidden' : 'block'}`}
      />

      {/* Interactive 2D Isometric Blueprint Canvas Fallback when WebGL is blocked/unavailable */}
      {use2DFallback && (
        <div className="w-full h-full relative">
          <BlueprintFallbackCanvas
            preset={preset}
            zones={zones}
            workers={workers}
            alerts={alerts}
            workerPositions={workerPositions}
            showZones={showZones}
            showCameras={showCameras}
            showWorkers={showWorkers}
            onHoverTitle={setHoveredTitle}
            onInspect={(hit) => {
              setInspected(hit);
              if (hit.kind === 'alert' && hit.alert) {
                callbacksRef.current.onSelectAlert?.(hit.alert);
              }
            }}
          />
          <button
            type="button"
            onClick={() => {
              setUse2DFallback(false);
              setRetryNonce((n) => n + 1);
            }}
            className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#11141B]/95 border border-white/15 text-[11px] font-medium text-[#D9F3F0] hover:text-white transition-colors"
          >
            <RotateCcw className="h-3 w-3 text-[#C8FF45]" />
            Retry 3D WebGL
          </button>
        </div>
      )}

      {/* Top-Left Minimal Spec Badge */}
      <div className="absolute top-4 left-4 z-10 pointer-events-none max-w-xs">
        <div className="bg-[#11141B]/90 border border-white/10 rounded-[14px] px-3.5 py-2.5 space-y-0.5">
          <div className="flex items-center gap-2 text-[11px] font-mono text-[#C8FF45]">
            <span>{use2DFallback ? 'SPATIAL BLUEPRINT' : '3D DIGITAL TWIN'}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#D9F3F0] tabular-nums">{workers.length} TRACKS</span>
          </div>
          <p className="font-display text-sm font-semibold text-white truncate">
            {site?.site_name ?? 'North Tower Structural Zone'}
          </p>
          <p className="text-[11px] text-slate-400 truncate">
            {hoveredTitle
              ? `Inspect: ${hoveredTitle}`
              : use2DFallback
                ? 'Interactive Blueprint · Click any object'
                : 'Drag to orbit · Scroll to zoom · Click any object'}
          </p>
        </div>
      </div>

      {/* Top-Right Compact Inspector Card */}
      {inspected && (
        <div className="absolute top-4 right-4 z-20 w-64 bg-[#11141B]/95 border border-white/15 rounded-[14px] p-3.5 space-y-2.5 shadow-xl">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#C8FF45]">
                {inspected.kind}
              </p>
              <h4 className="font-display text-sm font-semibold text-white truncate">
                {inspected.title}
              </h4>
              <p className="text-[11px] text-slate-400 truncate">{inspected.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setInspected(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              aria-label="Close object inspector"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {inspected.severity && <SeverityIndicator level={inspected.severity} />}

          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10">
            {inspected.metrics.map((m) => (
              <div key={m.label}>
                <p className="text-[10px] text-slate-400">{m.label}</p>
                <p className="font-mono text-xs text-white font-medium tabular-nums truncate">
                  {m.value}
                </p>
              </div>
            ))}
          </div>

          {inspected.kind === 'camera' && onSelectCamera && (
            <button
              type="button"
              onClick={() => onSelectCamera(inspected.title)}
              className="w-full py-1.5 px-3 rounded-[10px] bg-[#C8FF45] hover:bg-[#d7ff70] text-[#0B0D11] text-xs font-semibold transition-colors"
            >
              Open Camera in Vision Studio
            </button>
          )}
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero Center Occlusion) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[94vw]">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-[10px] bg-[#11141B]/95 border border-white/12 text-[11px] font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-[#C8FF45]" />
              Show Controls
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5 text-[#C8FF45]" />
              Hide Controls
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="bg-[#11141B]/95 border border-white/12 rounded-[14px] px-3 py-2 flex flex-wrap items-center justify-center gap-2 shadow-2xl">
            <div className="flex items-center gap-1 pr-2 border-r border-white/10">
              {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectPreset(key)}
                  className={`px-2.5 py-1.5 rounded-[10px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    preset === key
                      ? 'bg-[#C8FF45] text-[#0B0D11] font-semibold'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {CAMERA_PRESETS[key].label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowZones((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  showZones
                    ? 'bg-[#FF4F5E]/15 border-[#FF4F5E]/40 text-[#FF4F5E]'
                    : 'border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Zones ({zones.length})
              </button>
              <button
                type="button"
                onClick={() => setShowCameras((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  showCameras
                    ? 'bg-[#D9F3F0]/15 border-[#D9F3F0]/35 text-[#D9F3F0]'
                    : 'border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                Cameras
              </button>
              <button
                type="button"
                onClick={() => setShowWorkers((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  showWorkers
                    ? 'bg-[#C8FF45]/15 border-[#C8FF45]/40 text-[#C8FF45]'
                    : 'border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <HardHat className="h-3.5 w-3.5" />
                Workers ({workers.length})
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
