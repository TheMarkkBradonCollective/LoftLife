import type * as THREE from 'three';
import type { ActiveResident } from '../types';
import type { AvatarRig } from '../avatar';
import type { DoorRig } from '../doorRig';
import type { WallCutState } from '../wallCutaway';

/** Shared handle contracts for the Meridian interiors. */

/**
 * One lift bank: a real modelled shaft with doors that open as the player
 * approaches. The building has five banks, so the renderer loops over them
 * instead of assuming a single elevator per interior.
 */
export interface ElevatorBank {
  id: string;
  group: THREE.Group;
  doors: THREE.Mesh[];
  pos: { x: number; z: number };
}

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

/**
 * One independently loadable shell geometry unit, as the builder returns it.
 * The renderer never rebuilds a whole floor to change one room.
 */
/**
 * Live bridge between the design studio UI and the renderer.
 *
 * The renderer frames the chosen room, applies the draft design to that one
 * shell unit, highlights the selected piece, and reports a drag back. It never
 * changes the player's network location: the studio is a camera and a draft,
 * not a second world.
 */
export interface DesignStudioBridge {
  active: boolean;
  /** Shell being edited. */
  shellId: string;
  /** Draft design record applied to the room while editing. */
  design: unknown;
  /** Bumped on every draft change so the renderer reapplies it. */
  revision: number;
  selectedUid: string | null;
  /** Pick a placed piece in the 3D view (null clears). */
  onPick?: (uid: string | null) => void;
  /** Commit a drag: plan coordinates inside the room volume. */
  onMove?: (uid: string, x: number, z: number) => void;
}

export interface ShellGeometryUnitHandle {
  id: string;
  /** Shell ids that draw this one geometry unit (cabanas share a block). */
  shellIds?: string[];
  group: THREE.Group;
  attached: boolean;
  alwaysLoaded: boolean;
  design?: unknown;
  build: (design?: unknown) => void;
  attach: () => void;
  detach: () => void;
  dispose: () => void;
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
  /** Every public lift bank in the lobby. */
  elevators: ElevatorBank[];
  streetDoorPos: { x: number; z: number };
  seats: HotelSeat[];
  /** Plan-driven desks, shops and cafés: each is a range-gated E prompt. */
  anchors: { id: string; label: string; hint: string; x: number; z: number; range?: number; serves?: 'meal' | 'drink' | 'both'; opens?: 'clothing' | 'furniture' }[];
  npcs: HotelNpc[];
  interactiveDoors: DoorRig[];
  ceilings: THREE.Object3D[];
  /** Per-room geometry units; the renderer loads and unloads them by focus. */
  shells?: Map<string, ShellGeometryUnitHandle>;
  updateLobby: (elapsed: number, delta: number, px: number, pz: number) => void;
  isWalkable: (x: number, z: number, radius?: number) => boolean;
  setWallCutaway: (hidden: WallCutState) => void;
}

export interface HallwayDoorSlot {
  index: number;
  x: number;
  z: number;
  roomNumber: string;
  side: 'north' | 'south' | 'west' | 'east' | 'end';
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
  /** West, east and rear residential lift banks. */
  elevators: ElevatorBank[];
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
  /** A real shop: using it opens the catalogue for that department. */
  opens?: 'clothing' | 'furniture';
}

export interface RooftopHandles {
  group: THREE.Group;
  groundRaycastPlane: THREE.Mesh;
  elevatorGroup: THREE.Group;
  elevatorPos: { x: number; z: number };
  elevators: ElevatorBank[];
  seats: RooftopSeat[];
  anchors: RooftopAnchor[];
  ceilings: THREE.Object3D[];
  shells?: Map<string, ShellGeometryUnitHandle>;
  update: (elapsed: number, delta: number, px: number, pz: number) => void;
  isWalkable: (x: number, z: number, radius?: number) => boolean;
  setWallCutaway: (hidden: WallCutState) => void;
}
