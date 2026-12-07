/**
 * Canonical physical geometry for every hotel doorway.
 *
 * This is the single source of truth for door centres and the standing points
 * used for prompts, server range checks and regression tests. The client
 * builders import these numbers instead of keeping their own copies, so a
 * corridor that moves takes its door interaction zones with it.
 *
 * Coordinates are world metres, floor-local (the client groups each interior at
 * the origin).
 */

export const HALLWAY_HALF_X = 12;
export const HALLWAY_HALF_Z = 4.2;
/** Five suite door centres on each corridor wall (north first, then south). */
export const HALLWAY_DOOR_X = Object.freeze([-9.2, -4.6, 0, 4.6, 9.2]);
/** The corridor wall plane; the leaf sits here on both sides. */
export const HALLWAY_DOOR_WALL_Z = 4.2;
/** East end suite / housekeeping door. */
export const HALLWAY_END_DOOR_X = 11.96;
/** Depth of the corridor-side doorway recess used by collision. */
export const HALLWAY_DOOR_RECESS = 1.2;

export const SUITE_GRID_SIZE = 14;
export const SUITE_HALF = SUITE_GRID_SIZE / 2;
/** West wall doorway centre Z and the wall plane X. */
export const SUITE_DOOR_Z = 5.0;
export const SUITE_DOOR_WALL_X = -SUITE_HALF;
export const SUITE_DOOR_WIDTH = 0.96;
/** Clear opening either side of the doorway centre, in metres. */
export const SUITE_DOOR_HALF_OPENING = 0.5;

export const LOBBY_HALF_X = 24;
export const LOBBY_HALF_Z = 16;
/** East-wall amenity leaf plane. */
export const LOBBY_AMENITY_DOOR_X = LOBBY_HALF_X - 0.1;
/** Public restroom leaf plane (its west wall). */
export const LOBBY_RESTROOM_DOOR_X = LOBBY_HALF_X - 4.86;
/** Public restroom leaf centre z (the room is centred on it). */
export const LOBBY_RESTROOM_DOOR_Z = 14.225;

/**
 * East-wall amenity leaves: door id -> centre z, north to south. The lobby
 * builder, the door domain and this geometry all read the same table, so a
 * doorway can never be drawn in one place and be interactable in another.
 */
export const LOBBY_EAST_DOOR_Z = Object.freeze({
  'lobby:casino': -11,
  'lobby:food-court': -2,
  'lobby:boutique': 6,
  'lobby:offices': 11.6,
  'lobby:resort-wing': 1.8,
});

/**
 * Centre z of an east-wall amenity leaf, or null for any other door.
 * @param {string} id
 * @returns {number|null}
 */
export function lobbyEastDoorZ(id) {
  return LOBBY_EAST_DOOR_Z[String(id)] ?? null;
}

/** Room number for a corridor slot (0..10). Mirrors shared/hotel-layout.mjs. */
function slotSide(index) {
  if (index === 10) return 'end';
  return index < 5 ? 'north' : 'south';
}

/**
 * Physical slot for a room number's last two digits.
 * @param {string} roomNumber e.g. "402" or "411"
 */
export function hallwaySlotForRoom(roomNumber) {
  const room = String(roomNumber ?? '').trim();
  if (!/^\d{3}$/.test(room)) return null;
  const unit = Number(room.slice(1));
  if (!Number.isInteger(unit) || unit < 1 || unit > 11) return null;
  const index = unit - 1;
  const side = slotSide(index);
  if (side === 'end') {
    return { index, side, x: HALLWAY_END_DOOR_X, z: 0, floor: Number(room[0]) };
  }
  const x = HALLWAY_DOOR_X[index < 5 ? index : index - 5];
  return {
    index,
    side,
    x,
    z: side === 'north' ? -HALLWAY_DOOR_WALL_Z : HALLWAY_DOOR_WALL_Z,
    floor: Number(room[0]),
  };
}

/**
 * Where a player stands to use a hallway suite door: inside the corridor, clear
 * of the leaf and the wall recess. Derived from the slot, never hardcoded per
 * room number.
 * @param {{ side: string, x: number, z: number } | null} slot
 */
export function hallwayDoorStandPoint(slot) {
  if (!slot) return null;
  if (slot.side === 'end') return { x: HALLWAY_END_DOOR_X - 1.0, z: 0 };
  return { x: slot.x, z: slot.side === 'north' ? -(HALLWAY_DOOR_WALL_Z - 1.2) : HALLWAY_DOOR_WALL_Z - 1.2 };
}

/** Parlour/lounge side standing point for a lobby amenity door. */
export function lobbyDoorStandPoint(z) {
  return { x: LOBBY_AMENITY_DOOR_X - 0.6, z: Number(z) };
}

/** Standing point for the public restroom leaf, on the lounge side. */
export function restroomStandPoint(z) {
  return { x: LOBBY_RESTROOM_DOOR_X - 0.7, z: Number(z) };
}

/** Suite-side standing point for the west entry door, inside the room. */
export function suiteDoorRoomStandPoint() {
  return { x: SUITE_DOOR_WALL_X + 0.85, z: SUITE_DOOR_Z };
}

/**
 * World centre of a door leaf, used by collision-aware approach sampling.
 * @param {string} doorId
 * @param {{ x: number, z: number } | null} [slot]
 */
export function doorLeafCenter(doorId, slot = null) {
  const id = String(doorId ?? '');
  if (id.startsWith('suite-entry:')) {
    if (slot) return { x: slot.x, z: slot.z };
    const room = id.slice('suite-entry:'.length);
    const resolved = hallwaySlotForRoom(room);
    return resolved ? { x: resolved.x, z: resolved.z } : null;
  }
  if (id.startsWith('suite-bath:')) {
    // Suite bathroom doorway: the ensuite spans z -6.72..-3.15 and its doorway
    // is cut into the z = -3.15 wall (see SUITE_BATHROOM in bathroomLayout.ts,
    // which `roomBuilder` uses to place the real leaf). This used to point at
    // the far wall, so the gateway rejected every in-range bathroom door action.
    return { x: 5.05, z: -3.15 };
  }
  if (id.startsWith('hallway:housekeeping:')) {
    return { x: HALLWAY_END_DOOR_X, z: 0 };
  }
  if (id === 'lobby:restrooms') {
    return { x: LOBBY_RESTROOM_DOOR_X, z: LOBBY_RESTROOM_DOOR_Z };
  }
  const amenityZ = lobbyEastDoorZ(id);
  if (amenityZ !== null) return { x: LOBBY_AMENITY_DOOR_X, z: amenityZ };
  return null;
}
