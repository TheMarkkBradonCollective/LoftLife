import type * as THREE from 'three';
import type { ActiveResident } from '../types';
import type { AvatarRig } from '../avatar';
import type { DoorRig } from '../doorRig';
import type { WallCutState } from '../wallCutaway';

/** Shared handle contracts for the Meridian interiors. */

export interface HotelSeat {
  id: string;
  label: string;
  mesh: THREE.Group;
  seatPos: { x: number; y: number; z: number };
  approachPos: { x: number; z: number };
  facingYaw: number;
}

export interface HotelNpc {
  id: string;
  name: string;
  greeting: string;
  rig: AvatarRig;
  x: number;
  z: number;
  yaw: number;
  greetTimer: number;
}

export interface HotelLobbyHandles {
  lobbyGroup: THREE.Group;
  groundRaycastPlane: THREE.Mesh;
  elevatorGroup: THREE.Group;
  streetDoorGroup: THREE.Group;
  elevLeftDoor: THREE.Mesh;
  elevRightDoor: THREE.Mesh;
  streetDoorLeftPivot: THREE.Group;
  streetDoorRightPivot: THREE.Group;
  elevatorPos: { x: number; z: number };
  streetDoorPos: { x: number; z: number };
  seats: HotelSeat[];
  npcs: HotelNpc[];
  interactiveDoors: DoorRig[];
  ceilings: THREE.Object3D[];
  updateLobby: (elapsed: number, delta: number, px: number, pz: number) => void;
  isWalkable: (x: number, z: number, radius?: number) => boolean;
  setWallCutaway: (hidden: WallCutState) => void;
}

export interface HallwayDoorSlot {
  index: number;
  x: number;
  z: number;
  roomNumber: string;
  side: 'north' | 'south' | 'end';
  kind: 'suite' | 'housekeeping';
  resident: ActiveResident | null;
  isPlayerSuite: boolean;
  unlocked: boolean;
  doorId: string;
  doorGroup: THREE.Group;
  doorPivot: THREE.Group;
  doorRig: DoorRig;
  ledMat: THREE.MeshStandardMaterial;
  plaqueMat: THREE.MeshStandardMaterial;
  plaqueTex: THREE.CanvasTexture;
}

export interface HotelHallwayHandles {
  hallwayGroup: THREE.Group;
  groundRaycastPlane: THREE.Mesh;
  elevatorGroup: THREE.Group;
  elevLeftDoor: THREE.Mesh;
  elevRightDoor: THREE.Mesh;
  elevatorPos: { x: number; z: number };
  doors: HallwayDoorSlot[];
  interactiveDoors: DoorRig[];
  ceilings: THREE.Object3D[];
  setDoorStates: (states: Record<string, { open: boolean; locked: boolean }>) => void;
  setFloorState: (
    floor: number,
    unlockedRooms: Set<string>,
    residents: ActiveResident[],
    playerName: string,
    playerSuiteNumber: string,
    playerSuiteFloor: number,
    maxAnisotropy: number
  ) => void;
  updateHallway: (elapsed: number, delta: number, px: number, pz: number) => void;
  isWalkable: (x: number, z: number, radius?: number) => boolean;
  setWallCutaway: (hidden: WallCutState) => void;
}

export interface RooftopSeat {
  id: string;
  label: string;
  seatPos: { x: number; y: number; z: number };
  approachPos: { x: number; z: number };
  facingYaw: number;
}

export interface RooftopAnchor {
  id: string;
  label: string;
  hint: string;
  x: number;
  z: number;
  range?: number;
  /** A real serving point: using it restores hunger (meal) or thirst (drink). */
  serves?: 'meal' | 'drink' | 'both';
}

export interface RooftopHandles {
  group: THREE.Group;
  groundRaycastPlane: THREE.Mesh;
  elevatorGroup: THREE.Group;
  elevatorPos: { x: number; z: number };
  seats: RooftopSeat[];
  anchors: RooftopAnchor[];
  ceilings: THREE.Object3D[];
  update: (elapsed: number, delta: number, px: number, pz: number) => void;
  isWalkable: (x: number, z: number, radius?: number) => boolean;
  setWallCutaway: (hidden: WallCutState) => void;
}
