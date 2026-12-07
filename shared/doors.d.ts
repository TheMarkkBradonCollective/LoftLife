/** Types for the shared universal door domain (shared/doors.mjs). */

export type DoorAction = 'open' | 'close' | 'lock' | 'unlock' | 'enter' | 'exit';
export type DoorKind = 'suite' | 'bathroom' | 'amenity' | 'housekeeping';

export interface DoorActor {
  userId?: string | null;
  role?: string | null;
}

export interface DoorState {
  id: string;
  kind: DoorKind;
  label: string;
  ownerId: string | null;
  ownerName: string | null;
  granted: string[];
  public: boolean;
  lockable: boolean;
  range: number;
  locked: boolean;
  open: boolean;
  revision: number;
  updatedAt: number;
}

export interface DoorDefinition {
  id: string;
  kind: DoorKind;
  label: string;
  range: number;
  lockable: boolean;
  public: boolean;
  defaultLocked: boolean;
}

export interface DoorAvailability {
  action: DoorAction;
  allowed: boolean;
  reason?: string;
}

export type DoorResult =
  | { ok: true; state: DoorState; action: DoorAction }
  | { ok: false; error: string; message: string };

export const DOOR_ACTIONS: readonly DoorAction[];
export const DOOR_STAFF_ROLES: readonly string[];
export const DOOR_KINDS: Record<DoorKind, { range: number; lockable: boolean; defaultLocked: boolean; public: boolean }>;
export const LOBBY_DOORS: readonly {
  id: string;
  label: string;
  kind: 'amenity';
  side: 'east';
  z: number;
}[];
export const LOBBY_DOOR_IDS: readonly string[];

export function suiteDoorId(roomNumber: string): string;
export function bathroomDoorId(scope: string): string;
export function housekeepingDoorId(floor: number): string;
export function doorKindForId(id: string): DoorKind | null;
export function doorDefinitionForId(id: string, extra?: Record<string, unknown>): DoorDefinition | null;
export function createDoorState(input: Partial<DoorState> & { id: string }): DoorState;
export function sanitizeDoorRequest(raw: unknown): { doorId: string; action: DoorAction } | null;
export function sanitizeDoorState(raw: unknown): DoorState | null;
export function isDoorStaff(actor: DoorActor | null | undefined): boolean;
export function canManageDoor(state: DoorState, actor: DoorActor | null | undefined): boolean;
export function canPassDoor(state: DoorState, actor: DoorActor | null | undefined): boolean;
export function doorActionAvailability(state: DoorState, actor: DoorActor | null | undefined): DoorAvailability[];
export function doorActionsFor(state: DoorState, actor: DoorActor | null | undefined): DoorAction[];
export function applyDoorAction(
  current: DoorState,
  action: string,
  actor: DoorActor | null | undefined,
  at?: number
): DoorResult;
export function doorDistance(point: { x: number; z: number }, origin: { x: number; z: number }): number;
export interface DoorInteractionPoint {
  location: string;
  x: number;
  z: number;
  range: number;
}
export function doorInteractionPoints(doorId: string): DoorInteractionPoint[] | null;
export function doorIdsForLocation(location: string, floor: number, roomNumber?: string): string[];
export function doorStateOrDefault(
  doorId: string,
  overrides?: { locked?: boolean }
): DoorState | null;
export function playerWithinDoorRange(
  player: { x?: number; z?: number; location?: string } | null | undefined,
  doorId: string
): boolean;
export function nearestDoor<T extends { id: string; x: number; z: number; range?: number }>(
  point: { x: number; z: number },
  doors: T[]
): { door: T; distance: number } | null;
export function doorSyncPayload(state: DoorState): DoorState;
