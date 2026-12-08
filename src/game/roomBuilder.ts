import * as THREE from 'three';
import { GRID_SIZE, PLAYER_SUITE_NUMBER, WALL_STYLES } from './catalog';
import { SUITE_BATHROOM } from './bathroomLayout';
import { SUITE_CLOSET } from './suiteFixtures';
import { bathroomGroup } from './bathroomMeshes';
import { createDoorRig, type DoorRig } from './doorRig';
import { buildInteriorCeiling } from './interiorOcclusion';
import { buildSuiteStyleSets } from './suiteStyles';
import { bathroomDoorId, suiteDoorId } from '../../shared/doors.mjs';
import { createFloorTexture } from './textures';
import type { FloorStyleId, LightingMood, WallStyleId } from './types';

export { SUITE_DOOR_Z } from '../../shared/hotel-door-geometry.mjs';
import { roomPlanFor } from '../../shared/resort-architecture.mjs';
import { SUITE_DOOR_Z } from '../../shared/hotel-door-geometry.mjs'; // West wall doorway center Z (opening 4.5..5.5)

export interface RoomEnvironmentHandles {
  roomGroup: THREE.Group;
  floorTopMesh: THREE.Mesh;
  floorRaycastPlane: THREE.Mesh;
  northWallRaycastPlane: THREE.Mesh;
  southWallRaycastPlane: THREE.Mesh;
  eastWallRaycastPlane: THREE.Mesh;
  westWallRaycastPlane: THREE.Mesh;
  gridOverlay: THREE.Group;
  exitDoorGroup: THREE.Group;
  doorLeafPivot: THREE.Group;
  /** Universal physical doors inside the suite (entry + bathroom). */
  entryDoorRig: DoorRig;
  bathroomDoor: DoorRig;
  interactiveDoors: DoorRig[];
  /** Real ceiling geometry, faded by the interior occlusion system. */
  ceilings: THREE.Object3D[];
  windowSkyMat: THREE.MeshBasicMaterial;
  windowSunMat: THREE.MeshBasicMaterial;
  updateSurfaces: (floor: FloorStyleId, wall: WallStyleId, maxAnisotropy: number) => void;
  updateMoodBackdrop: (mood: LightingMood) => void;
  setGridVisible: (visible: boolean) => void;
  setWallCutaway: (hidden: {
    north: boolean;
    south: boolean;
    east: boolean;
    west: boolean;
  }) => void;
  setDoorUnlocked: (unlocked: boolean) => void;
  setRoomBadge: (suiteNumber: string, maxAnisotropy: number) => void;
}

/**
 * Suite characters from the plan (SUITE_TYPES in resort-architecture.mjs).
 * The player's own floor and wall finishes stay theirs; the palette sets the
 * built joinery — skirting and trim, window frames and wardrobe fronts — so a
 * Garden Deluxe, a Loft Studio and a Sky Penthouse read differently.
 */
const SUITE_PALETTES: Record<string, { trim: number; frame: number; joinery: number; wood: number; accent: string }> = {
  'linen-oak': { trim: 0xefe6d6, frame: 0x8a6a46, joinery: 0xd9c4a0, wood: 0x9a7650, accent: '#d9c4a0' },
  'sage-walnut': { trim: 0xc9d3bf, frame: 0x4f3727, joinery: 0x8fa287, wood: 0x5a3e2b, accent: '#a9c29a' },
  'brass-ivory': { trim: 0xf6f0e2, frame: 0xb08d4a, joinery: 0xefe4c8, wood: 0x8c6b3f, accent: '#d8b45a' },
  'terracotta-oak': { trim: 0xe7c9ad, frame: 0x8f5a3a, joinery: 0xc98a62, wood: 0x9a6b44, accent: '#d9825a' },
  'charcoal-brass': { trim: 0x3b3e44, frame: 0xb08d4a, joinery: 0x2e3136, wood: 0x3a2f27, accent: '#d4af5a' },
  'stone-bronze': { trim: 0xd8d0c4, frame: 0x6e5235, joinery: 0xbfb4a3, wood: 0x6b4f33, accent: '#b8895a' },
};

/** The plan's suite type for a suite number, or null for non-hotel rooms. */
export function suiteStyleFor(suiteNumber: string): { id: string; name: string; palette: string } | null {
  const plan = roomPlanFor(suiteNumber) as { type?: { id: string; name: string; palette: string } } | null;
  return plan?.type ?? null;
}

function createSuitePlaqueTexture(suiteNumber: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c120f';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#39ff14';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 116);
  ctx.fillStyle = '#39ff14';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUITE', 128, 44);
  ctx.fillStyle = '#f2fff5';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(suiteNumber, 128, 96);
  const style = suiteStyleFor(suiteNumber);
  if (style) {
    ctx.fillStyle = SUITE_PALETTES[style.palette]?.accent ?? '#e7c98f';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(style.name.toUpperCase(), 128, 118);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildRoomArchitecture(
  initialFloor: FloorStyleId,
  initialWall: WallStyleId,
  maxAnisotropy: number
): RoomEnvironmentHandles {
  const roomGroup = new THREE.Group();
  const half = GRID_SIZE / 2; // 7m

  // Architectural outer hotel penthouse slab
  const slabGeo = new THREE.BoxGeometry(GRID_SIZE + 0.54, 0.42, GRID_SIZE + 0.54);
  const slabMat = new THREE.MeshStandardMaterial({
    color: 0x22252e,
    roughness: 0.72,
    metalness: 0.08,
  });
  const slab = new THREE.Mesh(slabGeo, slabMat);
  slab.position.set(-0.12, -0.215, -0.12);
  slab.receiveShadow = true;
  roomGroup.add(slab);

  // Subtle floor top surface (14 x 14 at y = 0)
  const floorTopMat = new THREE.MeshStandardMaterial({
    map: createFloorTexture(initialFloor, maxAnisotropy),
    roughness: initialFloor === 'boucle_carpet' ? 0.92 : 0.48,
    metalness: 0.04,
  });
  const floorTopMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID_SIZE, GRID_SIZE),
    floorTopMat
  );
  floorTopMesh.rotation.x = -Math.PI / 2;
  floorTopMesh.position.y = 0.0;
  floorTopMesh.receiveShadow = true;
  roomGroup.add(floorTopMesh);

  // Invisible raycast planes for floor & walls
  const floorRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID_SIZE, GRID_SIZE),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  floorRaycastPlane.rotation.x = -Math.PI / 2;
  floorRaycastPlane.position.y = 0.005;
  roomGroup.add(floorRaycastPlane);

  const wallMat = new THREE.MeshStandardMaterial({
    color: WALL_STYLES.find((w) => w.id === initialWall)?.color ?? '#f1ece2',
    roughness: 0.88,
    metalness: 0.02,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xe6e0d5,
    roughness: 0.55,
    metalness: 0.04,
  });

  const windowFrameMat = new THREE.MeshStandardMaterial({
    color: 0x23262e,
    roughness: 0.35,
    metalness: 0.65,
  });

  const wallHeight = 3.45;
  const suiteStyleSets = buildSuiteStyleSets(wallHeight);
  const wallThick = 0.24;

  // Cutaway buckets, one per wall. A 360° orbit hides whichever walls sit
  // between the camera and the room; meshes are registered explicitly (rather
  // than guessed from bounds) so window skylines, the entry door and the
  // balcony view never disappear with a wall.
  const northOccluders: THREE.Object3D[] = [];
  const southOccluders: THREE.Object3D[] = [];
  const eastOccluders: THREE.Object3D[] = [];
  const westOccluders: THREE.Object3D[] = [];

  // --- North Wall (z = -7.12) ---
  const northWall = new THREE.Mesh(
    new THREE.BoxGeometry(GRID_SIZE + wallThick * 2, wallHeight, wallThick),
    wallMat
  );
  northWall.position.set(-wallThick / 2, wallHeight / 2, -half - wallThick / 2);
  northWall.castShadow = true;
  northWall.receiveShadow = true;
  roomGroup.add(northWall);
  northOccluders.push(northWall);

  const northBaseboard = new THREE.Mesh(
    new THREE.BoxGeometry(GRID_SIZE, 0.16, 0.03),
    trimMat
  );
  northBaseboard.position.set(0, 0.08, -half + 0.015);
  northBaseboard.receiveShadow = true;
  roomGroup.add(northBaseboard);
  northOccluders.push(northBaseboard);

  const northWallRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID_SIZE, wallHeight),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  northWallRaycastPlane.position.set(0, wallHeight / 2, -half + 0.01);
  roomGroup.add(northWallRaycastPlane);

  // --- West Wall (x = -7.12) with Meridian Panoramic Window (z: -4..+3) & Suite Door (z: 4.5..5.5) ---
  // 1. North solid pier (z: -7 to -4, length 3.0)
  const westPierNorth = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick, wallHeight, 3.0),
    wallMat
  );
  westPierNorth.position.set(-half - wallThick / 2, wallHeight / 2, -5.5);
  westPierNorth.castShadow = true;
  westPierNorth.receiveShadow = true;
  roomGroup.add(westPierNorth);
  westOccluders.push(westPierNorth);

  // 2. Pier between window & suite door (z: 3.0 to 4.5, length 1.5)
  const westPierDoorNorth = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick, wallHeight, 1.5),
    wallMat
  );
  westPierDoorNorth.position.set(-half - wallThick / 2, wallHeight / 2, 3.75);
  westPierDoorNorth.castShadow = true;
  westPierDoorNorth.receiveShadow = true;
  roomGroup.add(westPierDoorNorth);
  westOccluders.push(westPierDoorNorth);

  // 3. South pier beside suite door (z: 5.5 to 7.0, length 1.5)
  const westPierDoorSouth = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick, wallHeight, 1.5),
    wallMat
  );
  westPierDoorSouth.position.set(-half - wallThick / 2, wallHeight / 2, 6.25);
  westPierDoorSouth.castShadow = true;
  westPierDoorSouth.receiveShadow = true;
  roomGroup.add(westPierDoorSouth);
  westOccluders.push(westPierDoorSouth);

  // 4. Header above suite door (y: 2.28..3.45, z: 4.5..5.5)
  const westDoorHeader = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick, wallHeight - 2.28, 1.0),
    wallMat
  );
  westDoorHeader.position.set(
    -half - wallThick / 2,
    2.28 + (wallHeight - 2.28) / 2,
    SUITE_DOOR_Z
  );
  westDoorHeader.castShadow = true;
  westDoorHeader.receiveShadow = true;
  roomGroup.add(westDoorHeader);
  westOccluders.push(westDoorHeader);

  // 5. Under-window sill wall (z: -4 to +3, length 7.0, height 0.7)
  const westBottom = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick, 0.7, 7.0),
    wallMat
  );
  westBottom.position.set(-half - wallThick / 2, 0.35, -0.5);
  westBottom.castShadow = true;
  westBottom.receiveShadow = true;
  roomGroup.add(westBottom);
  westOccluders.push(westBottom);

  // 6. Above-window header (z: -4 to +3, length 7.0, y: 2.85..3.45)
  const westTop = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick, 0.6, 7.0),
    wallMat
  );
  westTop.position.set(-half - wallThick / 2, 3.15, -0.5);
  westTop.castShadow = true;
  westTop.receiveShadow = true;
  roomGroup.add(westTop);
  westOccluders.push(westTop);

  // West baseboard (split cleanly around door opening)
  const westBaseboardNorth = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.16, 11.5),
    trimMat
  );
  westBaseboardNorth.position.set(-half + 0.015, 0.08, -1.25);
  roomGroup.add(westBaseboardNorth);
  westOccluders.push(westBaseboardNorth);

  const westBaseboardSouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.16, 1.5),
    trimMat
  );
  westBaseboardSouth.position.set(-half + 0.015, 0.08, 6.25);
  roomGroup.add(westBaseboardSouth);
  westOccluders.push(westBaseboardSouth);

  // Panoramic Window Sill & Mullions
  const sill = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 7.08), trimMat);
  sill.position.set(-half - 0.06, 0.71, -0.5);
  sill.receiveShadow = true;
  roomGroup.add(sill);
  westOccluders.push(sill);

  for (const mz of [-4.0, -2.25, -0.5, 1.25, 3.0]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 0.06), windowFrameMat);
    post.position.set(-half - 0.1, 1.78, mz);
    roomGroup.add(post);
    westOccluders.push(post);
  }
  for (const my of [0.74, 2.83]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 7.06), windowFrameMat);
    rail.position.set(-half - 0.1, my, -0.5);
    roomGroup.add(rail);
    westOccluders.push(rail);
  }

  const glassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(7.0, 2.1),
    new THREE.MeshPhysicalMaterial({
      color: 0xdff2ff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  glassPane.rotation.y = Math.PI / 2;
  glassPane.position.set(-half - 0.1, 1.78, -0.5);
  glassPane.userData.loftWindow = 'out';
  roomGroup.add(glassPane);
  westOccluders.push(glassPane);

  // Exterior 3D Sky & Textured City Skyline outside hotel window
  const windowSkyMat = new THREE.MeshBasicMaterial({ color: 0xbfe2ff });
  const skyPanel = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 6.2), windowSkyMat);
  skyPanel.rotation.y = Math.PI / 2;
  skyPanel.position.set(-half - 5.2, 2.3, -0.5);
  skyPanel.userData.loftBackdrop = true;
  roomGroup.add(skyPanel);

  const windowSunMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });
  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 24), windowSunMat);
  sunDisc.rotation.y = Math.PI / 2;
  sunDisc.position.set(-half - 4.9, 3.1, -2.5);
  sunDisc.userData.loftBackdrop = true;
  roomGroup.add(sunDisc);
  // The skyline is part of the wall's dressing: it must cut away with the wall,
  // otherwise it sits between an outside camera and the room.
  const westExterior: THREE.Object3D[] = [skyPanel, sunDisc];

  const cityMat = new THREE.MeshStandardMaterial({
    color: 0x6f849c,
    roughness: 0.65,
    emissive: new THREE.Color(0xffdfa6),
    emissiveIntensity: 0.15,
  });
  for (let b = 0; b < 9; b++) {
    const bh = 1.6 + ((b * 37) % 5) * 0.65;
    const bw = 0.85 + (b % 3) * 0.25;
    const bd = 0.9 + ((b * 13) % 3) * 0.35;
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(bd, bh, bw), cityMat);
    bldg.position.set(-half - 2.1 - (b % 3) * 1.05, bh / 2 - 0.1, -4.4 + b * 0.98);
    bldg.userData.loftBackdrop = true;
    roomGroup.add(bldg);
    westExterior.push(bldg);
  }
  westOccluders.push(...westExterior);

  const westWallRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID_SIZE, wallHeight),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  westWallRaycastPlane.rotation.y = Math.PI / 2;
  westWallRaycastPlane.position.set(-half + 0.01, wallHeight / 2, 0);
  roomGroup.add(westWallRaycastPlane);

  // --- South Wall (z = +7.12) with a panoramic window (x: -4..+3) ---
  // Mirrors the west glazing so the enclosed suite has daylight from two
  // sides. Piers keep both corners closed; the window and its skyline are
  // separate meshes so cutaways never leave a floating view.
  const southPierWest = new THREE.Mesh(
    new THREE.BoxGeometry(3.24, wallHeight, wallThick),
    wallMat
  );
  southPierWest.position.set(-5.62, wallHeight / 2, half + wallThick / 2);
  southPierWest.castShadow = true;
  southPierWest.receiveShadow = true;
  roomGroup.add(southPierWest);
  southOccluders.push(southPierWest);

  const southPierEast = new THREE.Mesh(
    new THREE.BoxGeometry(4.24, wallHeight, wallThick),
    wallMat
  );
  southPierEast.position.set(5.12, wallHeight / 2, half + wallThick / 2);
  southPierEast.castShadow = true;
  southPierEast.receiveShadow = true;
  roomGroup.add(southPierEast);
  southOccluders.push(southPierEast);

  const southBottom = new THREE.Mesh(
    new THREE.BoxGeometry(7.0, 0.7, wallThick),
    wallMat
  );
  southBottom.position.set(-0.5, 0.35, half + wallThick / 2);
  southBottom.castShadow = true;
  southBottom.receiveShadow = true;
  roomGroup.add(southBottom);
  southOccluders.push(southBottom);

  const southTop = new THREE.Mesh(
    new THREE.BoxGeometry(7.0, 0.6, wallThick),
    wallMat
  );
  southTop.position.set(-0.5, 3.15, half + wallThick / 2);
  southTop.castShadow = true;
  southTop.receiveShadow = true;
  roomGroup.add(southTop);
  southOccluders.push(southTop);

  const southBaseboardWest = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.16, 0.03), trimMat);
  southBaseboardWest.position.set(-5.5, 0.08, half - 0.015);
  southBaseboardWest.receiveShadow = true;
  roomGroup.add(southBaseboardWest);
  southOccluders.push(southBaseboardWest);

  const southBaseboardEast = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.16, 0.03), trimMat);
  southBaseboardEast.position.set(5.0, 0.08, half - 0.015);
  southBaseboardEast.receiveShadow = true;
  roomGroup.add(southBaseboardEast);
  southOccluders.push(southBaseboardEast);

  const southSill = new THREE.Mesh(new THREE.BoxGeometry(7.08, 0.05, 0.32), trimMat);
  southSill.position.set(-0.5, 0.71, half + 0.06);
  southSill.receiveShadow = true;
  roomGroup.add(southSill);
  southOccluders.push(southSill);

  for (const mx of [-4.0, -2.25, -0.5, 1.25, 3.0]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.15, 0.08), windowFrameMat);
    post.position.set(mx, 1.78, half + 0.1);
    roomGroup.add(post);
    southOccluders.push(post);
  }
  for (const my of [0.74, 2.83]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(7.06, 0.06, 0.08), windowFrameMat);
    rail.position.set(-0.5, my, half + 0.1);
    roomGroup.add(rail);
    southOccluders.push(rail);
  }

  const southGlassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(7.0, 2.1),
    new THREE.MeshPhysicalMaterial({
      color: 0xdff2ff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  southGlassPane.rotation.y = Math.PI;
  southGlassPane.position.set(-0.5, 1.78, half + 0.1);
  southGlassPane.userData.loftWindow = 'out';
  roomGroup.add(southGlassPane);
  southOccluders.push(southGlassPane);

  const southWallRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID_SIZE, wallHeight),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  southWallRaycastPlane.rotation.y = Math.PI;
  southWallRaycastPlane.position.set(0, wallHeight / 2, half - 0.01);
  roomGroup.add(southWallRaycastPlane);

  // South exterior skyline (shares the mood-driven sky/sun/city materials).
  const southSkyPanel = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 6.2), windowSkyMat);
  southSkyPanel.rotation.y = Math.PI;
  southSkyPanel.position.set(-0.5, 2.3, half + 5.2);
  roomGroup.add(southSkyPanel);

  const southSunDisc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 24), windowSunMat);
  southSunDisc.rotation.y = Math.PI;
  southSunDisc.position.set(1.8, 3.1, half + 4.9);
  roomGroup.add(southSunDisc);
  const southExterior: THREE.Object3D[] = [southSkyPanel, southSunDisc];

  for (let b = 0; b < 9; b++) {
    const bh = 1.6 + ((b * 29) % 5) * 0.7;
    const bw = 0.85 + (b % 3) * 0.25;
    const bd = 0.9 + ((b * 11) % 3) * 0.35;
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), cityMat);
    bldg.position.set(-5.6 + b * 1.3, bh / 2 - 0.1, half + 2.1 + (b % 3) * 1.05);
    roomGroup.add(bldg);
    southExterior.push(bldg);
  }
  southOccluders.push(...southExterior);

  // --- East Wall (x = +7.12), solid for furniture and artwork ---
  const eastWall = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick, wallHeight, GRID_SIZE + wallThick * 2),
    wallMat
  );
  eastWall.position.set(half + wallThick / 2, wallHeight / 2, -wallThick / 2);
  eastWall.castShadow = true;
  eastWall.receiveShadow = true;
  roomGroup.add(eastWall);
  eastOccluders.push(eastWall);

  const eastBaseboard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, GRID_SIZE), trimMat);
  eastBaseboard.position.set(half - 0.015, 0.08, 0);
  eastBaseboard.receiveShadow = true;
  roomGroup.add(eastBaseboard);
  eastOccluders.push(eastBaseboard);

  const eastWallRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID_SIZE, wallHeight),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  eastWallRaycastPlane.rotation.y = -Math.PI / 2;
  eastWallRaycastPlane.position.set(half - 0.01, wallHeight / 2, 0);
  roomGroup.add(eastWallRaycastPlane);


  // --- Hotel Suite Entry Door & Keycard Lock (West wall at z = 5.0) ---
  const exitDoorGroup = new THREE.Group();
  exitDoorGroup.position.set(-half + 0.02, 0, SUITE_DOOR_Z);
  exitDoorGroup.userData.isExitDoor = true;

  const doorFrameMat = new THREE.MeshStandardMaterial({
    color: 0x262932,
    roughness: 0.4,
    metalness: 0.45,
  });
  const doorWoodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a24,
    roughness: 0.42,
    metalness: 0.06,
  });
  const doorBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd8b45a,
    roughness: 0.25,
    metalness: 0.88,
  });

  // Universal physical suite door. The wall runs along Z, so the rig is
  // rotated: local +X maps to world +Z and the hinge sits on the north jamb.
  const entryDoorRig = createDoorRig({
    id: suiteDoorId(PLAYER_SUITE_NUMBER),
    style: 'suite',
    width: 0.96,
    height: 2.26,
    hinge: 'left',
    swing: -1,
    frameColor: 0x262932,
    leafColor: 0x5c3a24,
    keypad: false,
  });
  entryDoorRig.group.rotation.y = -Math.PI / 2;
  exitDoorGroup.add(entryDoorRig.group);
  const doorLeafPivot = entryDoorRig.leafPivot;

  // Suite Number Brass Plaque beside Door
  let plaqueTex = createSuitePlaqueTexture(PLAYER_SUITE_NUMBER);
  plaqueTex.anisotropy = maxAnisotropy;
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: plaqueTex,
    roughness: 0.35,
    metalness: 0.35,
  });
  const plaqueMesh = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.44), plaqueMat);
  plaqueMesh.position.set(0.03, 1.65, -0.78);
  exitDoorGroup.add(plaqueMesh);

  // Wall-mounted Keycard Pad & Status LED next to handle (z = +0.68)
  const readerBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.2, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.3, metalness: 0.75 })
  );
  readerBody.position.set(0.03, 1.15, 0.68);
  exitDoorGroup.add(readerBody);

  const keycardLedMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const readerLed = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.075), keycardLedMat);
  readerLed.position.set(0.035, 1.21, 0.68);
  exitDoorGroup.add(readerLed);

  // Subtle Hotel Entry Runner Mat inside door
  const doormat = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.02, 1.1),
    new THREE.MeshStandardMaterial({
      color: 0x7c2d2d,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  doormat.position.set(0.48, 0.012, 0);
  doormat.receiveShadow = true;
  exitDoorGroup.add(doormat);

  // Lit threshold strip: marks the exit even when the west wall is cut away.
  const thresholdMat = new THREE.MeshStandardMaterial({ color: 0xd8b45a, emissive: 0xf59e0b, emissiveIntensity: 0.9, roughness: 0.4 });
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, 1.0), thresholdMat);
  threshold.position.set(0.55, 0.008, 0);
  exitDoorGroup.add(threshold);
  roomGroup.add(exitDoorGroup);
  // Keep the exit visible when the west wall is cut away (VD2/VD7).

  // Top Coping Cap along cutaway walls
  const capMat = new THREE.MeshStandardMaterial({ color: 0x22252e, roughness: 0.65 });
  const northCap = new THREE.Mesh(
    new THREE.BoxGeometry(GRID_SIZE + wallThick + 0.04, 0.06, wallThick + 0.04),
    capMat
  );
  northCap.position.set(-wallThick / 2, wallHeight + 0.03, -half - wallThick / 2);
  roomGroup.add(northCap);
  northOccluders.push(northCap);

  const westCap = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick + 0.04, 0.06, GRID_SIZE + wallThick + 0.04),
    capMat
  );
  westCap.position.set(-half - wallThick / 2, wallHeight + 0.03, -wallThick / 2);
  roomGroup.add(westCap);
  westOccluders.push(westCap);

  const southCap = new THREE.Mesh(
    new THREE.BoxGeometry(GRID_SIZE + wallThick + 0.04, 0.06, wallThick + 0.04),
    capMat
  );
  southCap.position.set(-wallThick / 2, wallHeight + 0.03, half + wallThick / 2);
  roomGroup.add(southCap);
  southOccluders.push(southCap);

  const eastCap = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick + 0.04, 0.06, GRID_SIZE + wallThick + 0.04),
    capMat
  );
  eastCap.position.set(half + wallThick / 2, wallHeight + 0.03, -wallThick / 2);
  roomGroup.add(eastCap);
  eastOccluders.push(eastCap);

  // --- Edit Mode Architectural Floor Grid (1m primary + 0.5m sub-grid) ---
  const gridOverlay = new THREE.Group();
  gridOverlay.visible = false;

  const lineMat = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const subLineMat = new THREE.LineBasicMaterial({
    color: 0x39ff14,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const pts: THREE.Vector3[] = [];
  const subPts: THREE.Vector3[] = [];
  for (let i = 0; i <= GRID_SIZE * 2; i++) {
    const p = -half + i * 0.5;
    const target = i % 2 === 0 ? pts : subPts;
    target.push(new THREE.Vector3(p, 0.014, -half));
    target.push(new THREE.Vector3(p, 0.014, half));
    target.push(new THREE.Vector3(-half, 0.014, p));
    target.push(new THREE.Vector3(half, 0.014, p));
  }
  gridOverlay.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
  gridOverlay.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(subPts), subLineMat));
  roomGroup.add(gridOverlay);

  // --- Rotating cutaway -------------------------------------------------------
  // `setWallCutaway` toggles the buckets registered above. The invisible
  // raycast planes are never in them: edit-mode placement keeps working even
  // while a wall is hidden.
  const cutaway = { north: false, south: false, east: false, west: false };
  const occluderBuckets: Record<keyof typeof cutaway, THREE.Object3D[]> = {
    north: northOccluders,
    south: southOccluders,
    east: eastOccluders,
    west: westOccluders,
  };
  function setWallCutaway(hidden: {
    north: boolean;
    south: boolean;
    east: boolean;
    west: boolean;
  }) {
    for (const side of Object.keys(cutaway) as (keyof typeof cutaway)[]) {
      const hide = hidden[side] === true;
      if (hide === cutaway[side]) continue;
      cutaway[side] = hide;
      for (const object of occluderBuckets[side]) object.visible = !hide;
    }
  }

  let currentFloorTex: THREE.CanvasTexture | null = floorTopMat.map as THREE.CanvasTexture;

  function updateSurfaces(floor: FloorStyleId, wall: WallStyleId, anisotropy: number) {
    const nextTex = createFloorTexture(floor, anisotropy);
    floorTopMat.map = nextTex;
    floorTopMat.roughness = floor === 'boucle_carpet' ? 0.94 : floor === 'concrete' ? 0.35 : 0.48;
    floorTopMat.needsUpdate = true;
    if (currentFloorTex) currentFloorTex.dispose();
    currentFloorTex = nextTex;

    const wallEntry = WALL_STYLES.find((w) => w.id === wall);
    if (wallEntry) {
      wallMat.color.set(wallEntry.color);
    }
  }

  function updateMoodBackdrop(mood: LightingMood) {
    if (mood === 'morning') {
      windowSkyMat.color.set(0xbfe2ff);
      windowSunMat.color.set(0xfff5d6);
      cityMat.color.set(0x7c93ad);
      cityMat.emissiveIntensity = 0.08;
    } else if (mood === 'golden') {
      windowSkyMat.color.set(0xf5a67e);
      windowSunMat.color.set(0xffdf85);
      cityMat.color.set(0x6d526b);
      cityMat.emissiveIntensity = 0.28;
    } else {
      windowSkyMat.color.set(0x11172a);
      windowSunMat.color.set(0xe2e8f0);
      cityMat.color.set(0x222c46);
      cityMat.emissiveIntensity = 0.52;
    }
  }

  function setGridVisible(visible: boolean) {
    gridOverlay.visible = visible;
  }

  function setDoorUnlocked(unlocked: boolean) {
    const hex = unlocked ? 0x39ff14 : 0xf59e0b;
    keycardLedMat.color.setHex(hex);
    keycardLedMat.emissive.setHex(hex);
  }

  function setRoomBadge(suiteNumber: string, anisotropy: number) {
    const nextTex = createSuitePlaqueTexture(suiteNumber);
    nextTex.anisotropy = anisotropy;
    plaqueMat.map = nextTex;
    plaqueMat.needsUpdate = true;
    if (plaqueTex) plaqueTex.dispose();
    plaqueTex = nextTex;
    const style = suiteStyleFor(suiteNumber);
    const palette = style ? SUITE_PALETTES[style.palette] : undefined;
    trimMat.color.setHex(palette?.trim ?? 0xe6e0d5);
    windowFrameMat.color.setHex(palette?.frame ?? 0x23262e);
    fixtureTrim.color.setHex(palette?.joinery ?? 0xc7a879);
    fixtureWood.color.setHex(palette?.wood ?? 0x76543a);
    roomGroup.userData.suiteStyle = style?.id ?? null;
    suiteStyleSets.apply(style?.id ?? null);
  }

  // Built-in personal-room fixtures: wardrobe and bathroom vanity/mirror.
  const fixtureWood = new THREE.MeshStandardMaterial({ color: 0x76543a, roughness: 0.48 });
  const fixtureTrim = new THREE.MeshStandardMaterial({ color: 0xc7a879, roughness: 0.34, metalness: 0.18 });
  const fixtureHandle = new THREE.MeshStandardMaterial({ color: 0xd4af5a, roughness: 0.24, metalness: 0.86 });
  const closet = new THREE.Group();
  closet.position.set(SUITE_CLOSET.x, 0, SUITE_CLOSET.z);
  closet.rotation.y = SUITE_CLOSET.yaw;
  const closetBody = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.25, 0.82), fixtureWood);
  closetBody.position.y = 1.125; closet.add(closetBody);
  const closetDoors = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.12, 0.06), fixtureTrim);
  closetDoors.position.set(0, 1.12, -0.44); closet.add(closetDoors);
  for (const x of [-0.48, 0.48]) {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 8), fixtureHandle);
    handle.position.set(x, 1.12, -0.49); closet.add(handle);
  }
  roomGroup.add(closet);
  // Enclosed bathroom: toilet, vanity, shower, towel and a door. The old
  // sink-only vanity used to sit in this corner.
  const suiteBath = bathroomGroup(SUITE_BATHROOM);
  suiteBath.userData.zoneId = 'city/hotel/suite/bath';
  suiteBath.userData.zone = {
    id: 'city/hotel/suite/bath',
    parent: 'city/hotel/suite',
    ...SUITE_BATHROOM.bounds,
    ceiling: SUITE_BATHROOM.ceiling,
  };
  roomGroup.add(suiteBath);

  // The bathroom doorway gets a real hinged, lockable door. The plan no longer
  // parks a decorative leaf beside the opening.
  const bathroomDoor = createDoorRig({
    id: bathroomDoorId(PLAYER_SUITE_NUMBER),
    style: 'bathroom',
    width: 0.9,
    height: 2.02,
    hinge: 'left',
    swing: -1,
    frameColor: 0xd6cec1,
    leafColor: 0xece6dc,
    label: 'Bathroom',
  });
  bathroomDoor.group.position.set(
    SUITE_BATHROOM.door.x,
    0,
    SUITE_BATHROOM.door.z
  );
  bathroomDoor.setInteractionPoint(
    SUITE_BATHROOM.door.x,
    SUITE_BATHROOM.door.z + 0.95,
    2.4
  );
  bathroomDoor.setState(false, false, true);
  suiteBath.add(bathroomDoor.group);

  // A real ceiling completes the interior. It fades only while the ISO camera
  // looks down through it, never permanently.
  const roomCeiling = buildInteriorCeiling({
    width: GRID_SIZE - 0.3,
    depth: GRID_SIZE - 0.3,
    height: wallHeight - 0.03,
    lights: 4,
    color: 0xefe8dc,
  });
  roomGroup.add(roomCeiling);
  // The suite type's own architecture (feature wall, ceiling, curtains, rug).
  roomGroup.add(suiteStyleSets.ground, suiteStyleSets.upper);

  return {
    roomGroup,
    floorTopMesh,
    floorRaycastPlane,
    northWallRaycastPlane,
    southWallRaycastPlane,
    eastWallRaycastPlane,
    westWallRaycastPlane,
    gridOverlay,
    exitDoorGroup,
    doorLeafPivot,
    entryDoorRig,
    bathroomDoor,
    interactiveDoors: [entryDoorRig, bathroomDoor],
    ceilings: [roomCeiling, suiteStyleSets.upper],
    windowSkyMat,
    windowSunMat,
    updateSurfaces,
    updateMoodBackdrop,
    setGridVisible,
    setWallCutaway,
    setDoorUnlocked,
    setRoomBadge,
  };
}
