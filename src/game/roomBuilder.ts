import * as THREE from 'three';
import { ROOM_WIDTH, ROOM_DEPTH, PLAYER_SUITE_NUMBER, WALL_STYLES } from './catalog';
import { createDoorRig, type DoorRig } from './doorRig';
import { createFloorTexture } from './textures';
import type { FloorStyleId, LightingMood, WallStyleId } from './types';
import { suiteDoorId } from '../../shared/doors.mjs';
const FOUNDATION_DOOR_WIDTH = 0.9;
const FOUNDATION_DOOR_HEIGHT = 2.1;

export const SUITE_DOOR_Z = ROOM_DEPTH / 2;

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

/** The FRIENDR starting room: a bare 8 × 10 shell with one centered south door. */
export function buildRoomArchitecture(
  initialFloor: FloorStyleId,
  initialWall: WallStyleId,
  maxAnisotropy: number
): RoomEnvironmentHandles {
  const roomGroup = new THREE.Group();
  roomGroup.name = 'friendr-foundation-room';
  const halfX = ROOM_WIDTH / 2;
  const halfZ = ROOM_DEPTH / 2;
  const wallHeight = 3.45;
  const wallThick = 0.2;

  const floorTopMat = new THREE.MeshStandardMaterial({
    map: createFloorTexture(initialFloor, maxAnisotropy),
    roughness: 0.78,
    metalness: 0,
  });
  const floorTopMesh = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_WIDTH, ROOM_DEPTH), floorTopMat);
  floorTopMesh.rotation.x = -Math.PI / 2;
  floorTopMesh.receiveShadow = true;
  roomGroup.add(floorTopMesh);

  const floorRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM_WIDTH, ROOM_DEPTH),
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

  addWall('north', ROOM_WIDTH + wallThick, wallThick, 0, -halfZ - wallThick / 2);
  addWall('west', wallThick, ROOM_DEPTH, -halfX - wallThick / 2, 0);
  addWall('east', wallThick, ROOM_DEPTH, halfX + wallThick / 2, 0);
  // South wall is split around the centered 0.90m doorway.
  const doorWidth = FOUNDATION_DOOR_WIDTH;
  addWall('south', (ROOM_WIDTH - doorWidth) / 2, wallThick, -(ROOM_WIDTH + doorWidth) / 4, halfZ + wallThick / 2);
  addWall('south', (ROOM_WIDTH - doorWidth) / 2, wallThick, (ROOM_WIDTH + doorWidth) / 4, halfZ + wallThick / 2);
  const southHeader = new THREE.Mesh(new THREE.BoxGeometry(doorWidth, wallHeight - FOUNDATION_DOOR_HEIGHT, wallThick), wallMat);
  southHeader.position.set(0, FOUNDATION_DOOR_HEIGHT + (wallHeight - FOUNDATION_DOOR_HEIGHT) / 2, halfZ + wallThick / 2);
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
  const northWallRaycastPlane = raycastPlane(ROOM_WIDTH, wallHeight, 0, wallHeight / 2, -halfZ + 0.01, 0);
  const southWallRaycastPlane = raycastPlane(ROOM_WIDTH, wallHeight, 0, wallHeight / 2, halfZ - 0.01, Math.PI);
  const eastWallRaycastPlane = raycastPlane(ROOM_DEPTH, wallHeight, halfX - 0.01, wallHeight / 2, 0, -Math.PI / 2);
  const westWallRaycastPlane = raycastPlane(ROOM_DEPTH, wallHeight, -halfX + 0.01, wallHeight / 2, 0, Math.PI / 2);

  const exitDoorGroup = new THREE.Group();
  exitDoorGroup.position.set(0, 0, halfZ + 0.01);
  exitDoorGroup.userData.isExitDoor = true;
  const entryDoorRig = createDoorRig({
    id: suiteDoorId(PLAYER_SUITE_NUMBER),
    style: 'suite',
    width: doorWidth,
    height: FOUNDATION_DOOR_HEIGHT,
    hinge: 'left',
    swing: -1,
    frameColor: 0x262932,
    leafColor: 0x5c3a24,
    keypad: false,
  });
  entryDoorRig.setInteractionPoint(0, halfZ - 0.85, 3.2);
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
    new THREE.PlaneGeometry(ROOM_WIDTH, ROOM_DEPTH),
    new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.9, side: THREE.DoubleSide })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = wallHeight;
  roomGroup.add(ceiling);

  const gridOverlay = new THREE.Group();
  gridOverlay.visible = false;
  const gridMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 });
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= ROOM_WIDTH; i += 1) {
    const x = -halfX + i;
    points.push(new THREE.Vector3(x, 0.012, -halfZ), new THREE.Vector3(x, 0.012, halfZ));
  }
  for (let i = 0; i <= ROOM_DEPTH; i += 1) {
    const z = -halfZ + i;
    points.push(new THREE.Vector3(-halfX, 0.012, z), new THREE.Vector3(halfX, 0.012, z));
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
