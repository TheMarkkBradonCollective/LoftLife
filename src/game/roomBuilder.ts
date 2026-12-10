import * as THREE from 'three';
import { GRID_SIZE, PLAYER_SUITE_NUMBER, WALL_STYLES } from './catalog';
import { createDoorRig, type DoorRig } from './doorRig';
import { createFloorTexture } from './textures';
import type { FloorStyleId, LightingMood, WallStyleId } from './types';
import { suiteDoorId } from '../../shared/doors.mjs';
import { SUITE_DOOR_WIDTH } from '../../shared/hotel-door-geometry.mjs';

export const SUITE_DOOR_Z = GRID_SIZE / 2;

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
  entryDoorRig: DoorRig;
  bathroomDoor: DoorRig;
  interactiveDoors: DoorRig[];
  ceilings: THREE.Object3D[];
  windowSkyMat: THREE.MeshBasicMaterial;
  windowSunMat: THREE.MeshBasicMaterial;
  updateSurfaces: (floor: FloorStyleId, wall: WallStyleId, maxAnisotropy: number) => void;
  updateMoodBackdrop: (mood: LightingMood) => void;
  setGridVisible: (visible: boolean) => void;
  setWallCutaway: (hidden: { north: boolean; south: boolean; east: boolean; west: boolean }) => void;
  setDoorUnlocked: (unlocked: boolean) => void;
  setRoomBadge: (suiteNumber: string, maxAnisotropy: number) => void;
}

/** The FRIENDR starting room: a bare 10 × 10 shell with one centered south door. */
export function buildRoomArchitecture(
  initialFloor: FloorStyleId,
  initialWall: WallStyleId,
  maxAnisotropy: number
): RoomEnvironmentHandles {
  const roomGroup = new THREE.Group();
  roomGroup.name = 'friendr-foundation-room';
  const half = GRID_SIZE / 2;
  const wallHeight = 3.45;
  const wallThick = 0.2;

  const floorTopMat = new THREE.MeshStandardMaterial({
    map: createFloorTexture(initialFloor, maxAnisotropy),
    roughness: 0.78,
    metalness: 0,
  });
  const floorTopMesh = new THREE.Mesh(new THREE.PlaneGeometry(GRID_SIZE, GRID_SIZE), floorTopMat);
  floorTopMesh.rotation.x = -Math.PI / 2;
  floorTopMesh.receiveShadow = true;
  roomGroup.add(floorTopMesh);

  const floorRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID_SIZE, GRID_SIZE),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  floorRaycastPlane.rotation.x = -Math.PI / 2;
  floorRaycastPlane.position.y = 0.006;
  roomGroup.add(floorRaycastPlane);

  const wallMat = new THREE.MeshStandardMaterial({
    color: WALL_STYLES.find((wall) => wall.id === initialWall)?.color ?? '#f1ece2',
    roughness: 0.88,
    metalness: 0,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe6e0d5, roughness: 0.8 });
  const wallGroups: Record<'north' | 'south' | 'east' | 'west', THREE.Group> = {
    north: new THREE.Group(), south: new THREE.Group(), east: new THREE.Group(), west: new THREE.Group(),
  };
  for (const group of Object.values(wallGroups)) roomGroup.add(group);

  const addWall = (side: keyof typeof wallGroups, width: number, depth: number, x: number, z: number) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(width, wallHeight, depth), wallMat);
    wall.position.set(x, wallHeight / 2, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    wallGroups[side].add(wall);
    const baseboard = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.05, width - 0.08), 0.12, Math.max(0.05, depth - 0.08)),
      trimMat
    );
    baseboard.position.set(0, -wallHeight / 2 + 0.06, 0);
    wall.add(baseboard);
  };

  addWall('north', GRID_SIZE + wallThick, wallThick, 0, -half - wallThick / 2);
  addWall('west', wallThick, GRID_SIZE, -half - wallThick / 2, 0);
  addWall('east', wallThick, GRID_SIZE, half + wallThick / 2, 0);
  // South wall is split around the centered 2-unit doorway.
  const doorWidth = SUITE_DOOR_WIDTH;
  addWall('south', (GRID_SIZE - doorWidth) / 2, wallThick, -(GRID_SIZE + doorWidth) / 4, half + wallThick / 2);
  addWall('south', (GRID_SIZE - doorWidth) / 2, wallThick, (GRID_SIZE + doorWidth) / 4, half + wallThick / 2);
  const southHeader = new THREE.Mesh(new THREE.BoxGeometry(doorWidth, wallHeight - 2.28, wallThick), wallMat);
  southHeader.position.set(0, 2.28 + (wallHeight - 2.28) / 2, half + wallThick / 2);
  southHeader.castShadow = true;
  roomGroup.add(southHeader);
  wallGroups.south.add(southHeader);

  const raycastPlane = (width: number, height: number, x: number, y: number, z: number, rotationY: number) => {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ visible: false }));
    plane.position.set(x, y, z);
    plane.rotation.y = rotationY;
    roomGroup.add(plane);
    return plane;
  };
  const northWallRaycastPlane = raycastPlane(GRID_SIZE, wallHeight, 0, wallHeight / 2, -half + 0.01, 0);
  const southWallRaycastPlane = raycastPlane(GRID_SIZE, wallHeight, 0, wallHeight / 2, half - 0.01, Math.PI);
  const eastWallRaycastPlane = raycastPlane(GRID_SIZE, wallHeight, half - 0.01, wallHeight / 2, 0, -Math.PI / 2);
  const westWallRaycastPlane = raycastPlane(GRID_SIZE, wallHeight, -half + 0.01, wallHeight / 2, 0, Math.PI / 2);

  const exitDoorGroup = new THREE.Group();
  exitDoorGroup.position.set(0, 0, half + 0.01);
  exitDoorGroup.userData.isExitDoor = true;
  const entryDoorRig = createDoorRig({
    id: suiteDoorId(PLAYER_SUITE_NUMBER),
    style: 'suite',
    width: doorWidth,
    height: 2.28,
    hinge: 'left',
    swing: -1,
    frameColor: 0x262932,
    leafColor: 0x5c3a24,
    keypad: false,
  });
  entryDoorRig.setInteractionPoint(0, half - 0.85, 3.2);
  exitDoorGroup.add(entryDoorRig.group);
  roomGroup.add(exitDoorGroup);

  // Retained as an invisible compatibility handle; the foundation has no bathroom.
  const bathroomDoor = createDoorRig({
    id: 'foundation-room-no-bathroom',
    style: 'bathroom',
    width: 0.01,
    height: 0.01,
    interactive: false,
  });
  bathroomDoor.group.visible = false;

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID_SIZE, GRID_SIZE),
    new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.9, side: THREE.DoubleSide })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = wallHeight;
  roomGroup.add(ceiling);

  const gridOverlay = new THREE.Group();
  gridOverlay.visible = false;
  const gridMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 });
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= GRID_SIZE; i += 1) {
    const p = -half + i;
    points.push(new THREE.Vector3(p, 0.012, -half), new THREE.Vector3(p, 0.012, half));
    points.push(new THREE.Vector3(-half, 0.012, p), new THREE.Vector3(half, 0.012, p));
  }
  gridOverlay.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), gridMat));
  roomGroup.add(gridOverlay);

  const windowSkyMat = new THREE.MeshBasicMaterial({ color: 0xbfe2ff });
  const windowSunMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });
  const setWallCutaway = (hidden: { north: boolean; south: boolean; east: boolean; west: boolean }) => {
    for (const side of Object.keys(wallGroups) as (keyof typeof wallGroups)[]) {
      wallGroups[side].visible = !hidden[side];
    }
  };
  let floorTexture: THREE.CanvasTexture | null = floorTopMat.map as THREE.CanvasTexture;
  const updateSurfaces = (floor: FloorStyleId, wall: WallStyleId, anisotropy: number) => {
    const next = createFloorTexture(floor, anisotropy);
    floorTopMat.map = next;
    floorTopMat.needsUpdate = true;
    floorTexture?.dispose();
    floorTexture = next;
    const style = WALL_STYLES.find((entry) => entry.id === wall);
    if (style) wallMat.color.set(style.color);
  };
  const updateMoodBackdrop = (_mood: LightingMood) => {};
  const setDoorUnlocked = (_unlocked: boolean) => {};
  const setRoomBadge = (_suiteNumber: string, _anisotropy: number) => {};
  return {
    roomGroup, floorTopMesh, floorRaycastPlane,
    northWallRaycastPlane, southWallRaycastPlane, eastWallRaycastPlane, westWallRaycastPlane,
    gridOverlay, exitDoorGroup, doorLeafPivot: entryDoorRig.leafPivot,
    entryDoorRig, bathroomDoor, interactiveDoors: [entryDoorRig], ceilings: [ceiling],
    windowSkyMat, windowSunMat, updateSurfaces, updateMoodBackdrop,
    setGridVisible: (visible) => { gridOverlay.visible = visible; },
    setWallCutaway, setDoorUnlocked, setRoomBadge,
  };
}
