/** Types for canonical hotel doorway geometry (shared/hotel-door-geometry.mjs). */

export interface HallwayDoorSlotGeometry {
  index: number;
  side: 'north' | 'south' | 'east' | 'west';
  x: number;
  z: number;
  floor: number;
}

export const HALLWAY_HALF_X: number;
export const HALLWAY_HALF_Z: number;
export const HALLWAY_DOOR_X: readonly number[];
export const HALLWAY_DOOR_WALL_Z: number;
export const HALLWAY_END_DOOR_X: number;
export const HALLWAY_DOOR_RECESS: number;
export const SUITE_GRID_SIZE: number;
export const SUITE_HALF: number;
export const SUITE_DOOR_Z: number;
export const SUITE_DOOR_WALL_X: number;
export const SUITE_DOOR_WIDTH: number;
export const SUITE_DOOR_HALF_OPENING: number;
export const LOBBY_HALF_X: number;
export const LOBBY_HALF_Z: number;
export const LOBBY_AMENITY_DOOR_X: number;
export const LOBBY_RESTROOM_DOOR_X: number;
export const LOBBY_RESTROOM_DOOR_Z: number;
export const LOBBY_EAST_DOOR_Z: Readonly<Record<string, number>>;

export function lobbyEastDoorZ(id: string): number | null;

export function hallwaySlotForRoom(roomNumber: string): HallwayDoorSlotGeometry | null;
export function hallwayDoorStandPoint(
  slot: { side: string; x: number; z: number } | null
): { x: number; z: number } | null;
export function lobbyDoorStandPoint(z: number): { x: number; z: number };
export function restroomStandPoint(z: number): { x: number; z: number };
export function suiteDoorRoomStandPoint(): { x: number; z: number };
export function doorLeafCenter(
  doorId: string,
  slot?: { x: number; z: number } | null
): { x: number; z: number } | null;
