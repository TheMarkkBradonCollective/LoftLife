import * as THREE from 'three';
import { CITY_LAYOUT, worldToU } from './cityLayout';
import type { AvatarRig } from './avatar';
import type { EmoteType, LightingMood } from './types';

/**
 * The public outdoor world.
 *
 * The previous city map — terrain, roads, buildings, destinations, props and
 * placements — has been removed. This module now builds an empty ground
 * surface with the sky dome and the one functional transition that the game
 * still needs outdoors: the entrance that returns the player to their suite.
 *
 * The removed map is archived under `archive/map-data-2026-12-10/`.
 */

export interface WorldObstacle {
  type: 'circle' | 'box';
  x: number;
  z: number;
  r?: number;
  hw?: number;
  hd?: number;
}

export interface WorldSeatTarget {
  id: string;
  label: string;
  mesh: THREE.Group;
  seatPos: { x: number; y: number; z: number };
  approachPos: { x: number; z: number };
  facingYaw: number;
}

export interface WorldNpc {
  id: string;
  name: string;
  greeting: string;
  rig: AvatarRig;
  x: number;
  z: number;
  yaw: number;
  waypoints: { x: number; z: number }[];
  wpIndex: number;
  waitTimer: number;
  idleEmote: EmoteType;
  greetTimer: number;
}

export interface CityCameraBox {
  u0: number;
  u1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
}

export interface VenueInteractionPoint {
  id: string;
  venueId?: string;
  x: number;
  z: number;
  radius: number;
  label: string;
  kind: 'shop_furniture' | 'atm' | 'inspect';
  atmId?: string;
  hint?: string;
}

export interface MainWorldHandles {
  worldGroup: THREE.Group;
  groundRaycastPlane: THREE.Mesh;
  loftPortalGroup: THREE.Group;
  intercomGroup: THREE.Group;
  loftDoorLeftPivot: THREE.Group;
  loftDoorRightPivot: THREE.Group;
  loftDoorEntryPos: { x: number; z: number };
  loftDoorThresholdPos: { x: number; z: number };
  djDeckGroup: THREE.Group;
  seats: WorldSeatTarget[];
  npcs: WorldNpc[];
  /** Counters, racks and desks in the public destinations. */
  venueInteractions: VenueInteractionPoint[];
  /** Building shell boxes for every public destination (u/z space). */
  venueFootprints: CityCameraBox[];
  obstacles: WorldObstacle[];
  cameraOccluders: CityCameraBox[];
  updateWorld: (
    elapsed: number,
    delta: number,
    playerX: number,
    playerZ: number,
    mood: LightingMood
  ) => void;
  setVenueWallCutaway: (
    id: string,
    cut: { north: boolean; south: boolean; east: boolean; west: boolean }
  ) => void;
  togglePartyMode: () => boolean;
  setMainDoorUnlocked: (unlocked: boolean) => void;
  isMainDoorUnlocked: () => boolean;
}

function createSkyDome(): {
  mesh: THREE.Mesh;
  setMood: (mood: LightingMood) => void;
} {
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x5b9bd5) },
    uHorizonColor: { value: new THREE.Color(0xdbeafe) },
    uSunColor: { value: new THREE.Color(0xfff7dc) },
    uSunDir: { value: new THREE.Vector3(-0.45, 0.55, 0.65).normalize() },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));
        float haze = smoothstep(0.0, 0.22, 1.0 - h);
        col = mix(col, uHorizonColor, haze * 0.35);
        float sunAmt = max(dot(normalize(vWorldDir), uSunDir), 0.0);
        col += uSunColor * pow(sunAmt, 24.0) * 0.45;
        col += uSunColor * smoothstep(0.996, 0.9992, sunAmt) * 0.95;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 28, 18), skyMat);

  function setMood(mood: LightingMood) {
    if (mood === 'morning') {
      uniforms.uTopColor.value.set(0x4b89cc);
      uniforms.uHorizonColor.value.set(0xd7e7f5);
      uniforms.uSunColor.value.set(0xfff6d8);
      uniforms.uSunDir.value.set(-0.48, 0.52, 0.62).normalize();
    } else if (mood === 'golden') {
      uniforms.uTopColor.value.set(0x3a4870);
      uniforms.uHorizonColor.value.set(0xf5a97f);
      uniforms.uSunColor.value.set(0xffd082);
      uniforms.uSunDir.value.set(-0.72, 0.18, 0.55).normalize();
    } else {
      uniforms.uTopColor.value.set(0x070b18);
      uniforms.uHorizonColor.value.set(0x162038);
      uniforms.uSunColor.value.set(0xcbd5e1);
      uniforms.uSunDir.value.set(0.35, 0.48, -0.6).normalize();
    }
  }

  return { mesh, setMood };
}

/** A small, walk-through entrance back to the player suite. */
function createSuiteEntrance(): {
  group: THREE.Group;
  intercomGroup: THREE.Group;
  leftPivot: THREE.Group;
  rightPivot: THREE.Group;
  ledMaterial: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  group.userData.isLoftPortal = true;

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e242c,
    roughness: 0.35,
    metalness: 0.55,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd8d2c6,
    roughness: 0.8,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff2ff,
    roughness: 0.05,
    metalness: 0.12,
    transmission: 0.6,
    transparent: true,
    opacity: 0.82,
    thickness: 0.08,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd8b45a,
    roughness: 0.22,
    metalness: 0.88,
  });

  for (const px of [-1.62, 1.62]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.0, 0.5), stoneMat);
    post.position.set(px, 1.5, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.66, 0.34, 0.6), stoneMat);
  lintel.position.set(0, 3.12, 0);
  lintel.castShadow = true;
  group.add(lintel);

  const leftPivot = new THREE.Group();
  leftPivot.position.set(-0.98, 0, 0.12);
  const leftFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.55, 0.08), frameMat);
  leftFrame.position.set(0.48, 1.275, 0);
  leftPivot.add(leftFrame);
  const leftGlass = new THREE.Mesh(new THREE.BoxGeometry(0.74, 2.1, 0.1), glassMat);
  leftGlass.position.set(0.48, 1.3, 0);
  leftPivot.add(leftGlass);
  const leftHandle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.12), brassMat);
  leftHandle.position.set(0.84, 1.12, 0.05);
  leftPivot.add(leftHandle);
  group.add(leftPivot);

  const rightPivot = new THREE.Group();
  rightPivot.position.set(0.98, 0, 0.12);
  const rightFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.55, 0.08), frameMat);
  rightFrame.position.set(-0.48, 1.275, 0);
  rightPivot.add(rightFrame);
  const rightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.74, 2.1, 0.1), glassMat);
  rightGlass.position.set(-0.48, 1.3, 0);
  rightPivot.add(rightGlass);
  const rightHandle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.12), brassMat);
  rightHandle.position.set(-0.84, 1.12, 0.05);
  rightPivot.add(rightHandle);
  group.add(rightPivot);

  const intercomGroup = new THREE.Group();
  intercomGroup.position.set(1.48, 0, 0.72);
  intercomGroup.userData.isHotelIntercom = true;
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.18, 0.18), frameMat);
  post.position.y = 0.59;
  post.castShadow = true;
  intercomGroup.add(post);
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.24, 0.03),
    new THREE.MeshStandardMaterial({
      color: 0x39ff14,
      emissive: 0x39ff14,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    })
  );
  screen.position.set(0, 1.0, 0.095);
  intercomGroup.add(screen);
  const ledMaterial = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.04), ledMaterial);
  led.position.set(0, 1.15, 0.095);
  intercomGroup.add(led);
  group.add(intercomGroup);

  const threshold = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.02, 1.1),
    new THREE.MeshStandardMaterial({
      color: 0x39ff14,
      emissive: 0x39ff14,
      emissiveIntensity: 0.18,
      roughness: 0.6,
    })
  );
  threshold.position.set(0, 0.012, 0.55);
  threshold.receiveShadow = true;
  group.add(threshold);

  return { group, intercomGroup, leftPivot, rightPivot, ledMaterial };
}

export function buildMainWorld(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  _crowdQuality: 'high' | 'medium' | 'low' = isSoftwareGl ? 'low' : 'high'
): MainWorldHandles {
  void maxAnisotropy;
  void isSoftwareGl;

  const worldGroup = new THREE.Group();
  worldGroup.name = 'empty-world';

  const obstacles: WorldObstacle[] = [];
  const seats: WorldSeatTarget[] = [];
  const npcs: WorldNpc[] = [];
  const cameraOccluders: CityCameraBox[] = [];

  // 1. Sky.
  const skyDome = createSkyDome();
  worldGroup.add(skyDome.mesh);

  // 2. One flat, neutral ground surface. Nothing is placed on it.
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x9a9b92,
    roughness: 1,
    metalness: 0,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  worldGroup.add(ground);

  // Invisible raycast plane used for click-to-walk on the open surface.
  const groundRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundRaycastPlane.rotation.x = -Math.PI / 2;
  groundRaycastPlane.position.set(0, 0.02, 0);
  worldGroup.add(groundRaycastPlane);

  // 3. The suite entrance is the only outdoor transition point that remains.
  const { group: loftPortalGroup, intercomGroup, leftPivot, rightPivot, ledMaterial } =
    createSuiteEntrance();
  const door = CITY_LAYOUT.loftDoorPos;
  loftPortalGroup.position.set(door.x, 0, door.z);
  // The entrance faces north; local +z points at -z world.
  loftPortalGroup.rotation.y = Math.PI;
  worldGroup.add(loftPortalGroup);

  obstacles.push({ type: 'box', x: door.x - 1.62, z: door.z, hw: 0.24, hd: 0.28 });
  obstacles.push({ type: 'box', x: door.x + 1.62, z: door.z, hw: 0.24, hd: 0.28 });
  obstacles.push({ type: 'box', x: door.x + 1.48, z: door.z - 0.72, hw: 0.14, hd: 0.12 });

  // The DJ interaction target is kept as an empty, unreachable group so the
  // existing interaction code never fires in the empty world.
  const djDeckGroup = new THREE.Group();
  djDeckGroup.position.set(1_000_000, 0, 1_000_000);
  djDeckGroup.userData.isDjDeck = true;
  worldGroup.add(djDeckGroup);

  let partyMode = false;
  function togglePartyMode() {
    partyMode = !partyMode;
    return partyMode;
  }

  let mainDoorUnlocked = false;
  function setMainDoorUnlocked(unlocked: boolean) {
    mainDoorUnlocked = unlocked;
    const hex = unlocked ? 0x39ff14 : 0xf59e0b;
    ledMaterial.color.setHex(hex);
    ledMaterial.emissive.setHex(hex);
  }
  function isMainDoorUnlocked() {
    return mainDoorUnlocked;
  }

  const loftDoorEntryPos = { x: door.x, z: door.z - 2.2 };
  const loftDoorThresholdPos = { x: door.x, z: door.z + 0.18 };

  function updateWorld(
    elapsed: number,
    delta: number,
    playerX: number,
    playerZ: number,
    mood: LightingMood
  ) {
    void elapsed;
    skyDome.setMood(mood);

    // Swing the suite doors open while they are unlocked and the player is close.
    const doorDist = Math.hypot(playerX - door.x, playerZ - door.z);
    const targetDoorAngle = mainDoorUnlocked && doorDist < 2.8 ? 1.25 : 0;
    const dk = 1 - Math.exp(-9 * delta);
    leftPivot.rotation.y = THREE.MathUtils.lerp(leftPivot.rotation.y, -targetDoorAngle, dk);
    rightPivot.rotation.y = THREE.MathUtils.lerp(rightPivot.rotation.y, targetDoorAngle, dk);
  }

  return {
    worldGroup,
    groundRaycastPlane,
    loftPortalGroup,
    intercomGroup,
    loftDoorLeftPivot: leftPivot,
    loftDoorRightPivot: rightPivot,
    loftDoorEntryPos,
    loftDoorThresholdPos,
    djDeckGroup,
    seats,
    npcs,
    venueInteractions: [],
    venueFootprints: [],
    obstacles,
    cameraOccluders,
    updateWorld,
    setVenueWallCutaway: () => {},
    togglePartyMode,
    setMainDoorUnlocked,
    isMainDoorUnlocked,
  };
}

/**
 * Analytical spring-arm ray-vs-AABB occlusion test in slanted (U, Y, Z) city space.
 * Empty in the deleted map, but kept for the camera contract when map content returns.
 */
export function resolveCityCameraScale(
  tx: number,
  ty: number,
  tz: number,
  cx: number,
  cy: number,
  cz: number,
  occluders: CityCameraBox[]
): number {
  const tu = worldToU(tx, tz);
  const cu = worldToU(cx, cz);
  const du = cu - tu;
  const dy = cy - ty;
  const dz = cz - tz;

  const minRayU = Math.min(tu, cu) - 0.5;
  const maxRayU = Math.max(tu, cu) + 0.5;
  const minRayZ = Math.min(tz, cz) - 0.5;
  const maxRayZ = Math.max(tz, cz) + 0.5;
  const pad = 0.36;

  let bestT = 1.0;

  for (let i = 0; i < occluders.length; i++) {
    const b = occluders[i];
    if (b.u1 + pad < minRayU || b.u0 - pad > maxRayU || b.z1 + pad < minRayZ || b.z0 - pad > maxRayZ) {
      continue;
    }

    let tMin = 0;
    let tMax = bestT;

    const uMinB = b.u0 - pad;
    const uMaxB = b.u1 + pad;
    if (Math.abs(du) < 1e-6) {
      if (tu < uMinB || tu > uMaxB) continue;
    } else {
      let t1 = (uMinB - tu) / du;
      let t2 = (uMaxB - tu) / du;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    const zMinB = b.z0 - pad;
    const zMaxB = b.z1 + pad;
    if (Math.abs(dz) < 1e-6) {
      if (tz < zMinB || tz > zMaxB) continue;
    } else {
      let t1 = (zMinB - tz) / dz;
      let t2 = (zMaxB - tz) / dz;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    const yMinB = b.y0 - pad;
    const yMaxB = b.y1 + pad;
    if (Math.abs(dy) < 1e-6) {
      if (ty < yMinB || ty > yMaxB) continue;
    } else {
      let t1 = (yMinB - ty) / dy;
      let t2 = (yMaxB - ty) / dy;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (tMin > 0.02 && tMin < bestT) {
      bestT = tMin;
    }
  }

  return Math.max(0.22, bestT);
}

/** Walkable check for the empty surface: the whole map bounds, minus solid props. */
export function isMainWorldPosWalkable(
  x: number,
  z: number,
  obstacles: WorldObstacle[],
  radius = 0.28,
  mainDoorOpen = true
): boolean {
  const u = worldToU(x, z);
  const { bounds, loftDoorPos } = CITY_LAYOUT;

  if (u < bounds.uMin || u > bounds.uMax || z < bounds.zMin || z > bounds.zMax) {
    return false;
  }

  if (
    !mainDoorOpen &&
    z < loftDoorPos.z + 0.55 &&
    z > loftDoorPos.z - 2.6 &&
    Math.abs(x - loftDoorPos.x) < 1.25
  ) {
    return false;
  }

  for (const ob of obstacles) {
    if (ob.type === 'circle' && ob.r !== undefined) {
      if (Math.hypot(x - ob.x, z - ob.z) < ob.r + radius) return false;
    } else if (ob.type === 'box' && ob.hw !== undefined && ob.hd !== undefined) {
      if (Math.abs(x - ob.x) < ob.hw + radius && Math.abs(z - ob.z) < ob.hd + radius) {
        return false;
      }
    }
  }

  return true;
}

/** The empty surface is one flat plate at y = 0. */
export function getCityGroundY(_x: number, _z: number): number {
  return 0;
}
