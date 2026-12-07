/** Types for the shared door interaction domain (shared/door-interaction.mjs). */

export interface DoorPoint {
  x: number;
  z: number;
}

export interface DoorStandContext {
  roomNumber?: string | null;
  activeRoomNumber?: string | null;
  location?: string;
}

export interface DoorApproachInput {
  doorId: string;
  player: DoorPoint;
  isWalkable: (x: number, z: number) => boolean;
  center?: DoorPoint | null;
  radius?: number;
  range?: number;
}

export interface DoorApproach extends DoorPoint {
  distance: number;
}

export const CHARACTER_RADIUS: number;
export const APPROACH_RING: { readonly min: number; readonly preferred: number; readonly max: number };

export function doorStandPoint(
  doorId: string,
  location: string,
  context?: { roomNumber?: string }
): DoorPoint | null;

export function resolveDoorApproach(input: DoorApproachInput): DoorApproach | null;

export function doorTransitionTarget(
  doorId: string,
  location: string
): { location: string; roomNumber?: string } | null;

export function localDoorFallbackAllowed(
  doorId: string,
  context: { location: string; roomNumber?: string | null; activeRoomNumber?: string | null }
): boolean;

export function mergeDoorRecord<T extends { revision?: number }>(
  server: T | null | undefined,
  local: T | null | undefined
): T | null;

export function transitionAllowed(lastAt: number, now: number, windowMs?: number): boolean;
