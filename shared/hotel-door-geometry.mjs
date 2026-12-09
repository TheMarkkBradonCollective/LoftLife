/**
 * Canonical physical geometry for every Meridian doorway.
 *
 * This is the single source of truth for door centres and the standing points
 * used for prompts, server range checks and regression tests. The client
 * builders import these numbers instead of keeping their own copies, so a
 * corridor that moves takes its door interaction zones with it.
 *
 * Coordinates are world metres, floor-local (the client groups each interior at
 * the origin). The residential plan has four galleries, so suite doors are
 * grouped into wings rather than one corridor:
 *
 *   central  Atrium Gallery   xx01-xx11   (the original, unchanged geometry)
 *   west     Fashion Gallery  xx12-xx23
 *   east     Dining Gallery   xx24-xx35
 *   rear     Garden Gallery   xx36-xx47
 */

import { FLOOR1_DESTINATIONS } from './meridian-floor1.mjs';

/* ───────────────────── central Atrium Gallery (unchanged) ───────────────── */

export const HALLWAY_HALF_X = 12;
export const HALLWAY_HALF_Z = 4.2;
/** Five central suite door centres on each gallery wall (north first). */
export const HALLWAY_DOOR_X = Object.freeze([-9.2, -4.6, 0, 4.6, 9.2]);
/** The gallery wall plane; the leaf sits here on both sides. */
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

/* ─────────────────────── four-gallery residential plan ─────────────────── */

/**
 * The residential galleries. Each entry is deliberately plain data: the 3D
 * builder, the plan renderer and the map all walk the same table.
 *
 * `slots` is the door-slot count in numbering order, which is what keeps
 * room numbers stable while the plan grew from 11 to 47 suites per floor.
 */
export const RESIDENTIAL_GALLERIES = Object.freeze({
  central: {
    id: 'central',
    name: 'Atrium Gallery',
    slots: 11,
    // Nine-door spine plus the east end room.
    setback: 0,
  },
  west: {
    id: 'west',
    name: 'Fashion Gallery',
    slots: 12,
    doorX: Object.freeze([-84.6, -76.6, -68.6, -60.6, -52.6, -44.6]),
    wallZ: 4.2,
  },
  east: {
    id: 'east',
    name: 'Dining Gallery',
    slots: 12,
    doorX: Object.freeze([44.6, 52.6, 60.6, 68.6, 76.6, 84.6]),
    wallZ: 4.2,
  },
  rear: {
    id: 'rear',
    name: 'Garden Gallery',
    slots: 12,
    wallXWest: -34,
    wallXEast: -25.6,
    doorZ: Object.freeze([-9, -14, -19, -24, -29, -34]),
  },
});

/**
 * Every suite door slot on a residential floor, in room-number order.
 * Slot index 0..46; `side` is the wall the door leaf sits in.
 *
 * @returns {{index:number, wing:'central'|'west'|'east'|'rear', side:'north'|'south'|'east'|'west'|'end', x:number, z:number}[]}
 */
export function residentialDoorSlots() {
  /** @type {{index:number, wing:'central'|'west'|'east'|'rear', side:'north'|'south'|'east'|'west'|'end', x:number, z:number}[]} */
  const slots = [];
  // Central: five north, five south, one east end room.
  for (let i = 0; i < 5; i += 1) {
    slots.push({ index: i, wing: 'central', side: 'north', x: HALLWAY_DOOR_X[i], z: -HALLWAY_DOOR_WALL_Z });
  }
  for (let i = 0; i < 5; i += 1) {
    slots.push({ index: i + 5, wing: 'central', side: 'south', x: HALLWAY_DOOR_X[i], z: HALLWAY_DOOR_WALL_Z });
  }
  slots.push({ index: 10, wing: 'central', side: 'end', x: HALLWAY_END_DOOR_X, z: 0 });

  // West gallery: six north, six south.
  RESIDENTIAL_GALLERIES.west.doorX.forEach((x, i) => {
    slots.push({ index: 11 + i, wing: 'west', side: 'north', x, z: -RESIDENTIAL_GALLERIES.west.wallZ });
  });
  RESIDENTIAL_GALLERIES.west.doorX.forEach((x, i) => {
    slots.push({ index: 17 + i, wing: 'west', side: 'south', x, z: RESIDENTIAL_GALLERIES.west.wallZ });
  });

  // East gallery: six north, six south.
  RESIDENTIAL_GALLERIES.east.doorX.forEach((x, i) => {
    slots.push({ index: 23 + i, wing: 'east', side: 'north', x, z: -RESIDENTIAL_GALLERIES.east.wallZ });
  });
  RESIDENTIAL_GALLERIES.east.doorX.forEach((x, i) => {
    slots.push({ index: 29 + i, wing: 'east', side: 'south', x, z: RESIDENTIAL_GALLERIES.east.wallZ });
  });

  // Rear gallery: six west-wall rooms, six east-wall rooms.
  RESIDENTIAL_GALLERIES.rear.doorZ.forEach((z, i) => {
    slots.push({ index: 35 + i, wing: 'rear', side: 'west', x: RESIDENTIAL_GALLERIES.rear.wallXWest, z });
  });
  RESIDENTIAL_GALLERIES.rear.doorZ.forEach((z, i) => {
    slots.push({ index: 41 + i, wing: 'rear', side: 'east', x: RESIDENTIAL_GALLERIES.rear.wallXEast, z });
  });

  return slots;
}

export const RESIDENTIAL_DOOR_SLOTS = Object.freeze(residentialDoorSlots());


/**
 * The housekeeping store on Level 7 reuses door slot 9 (the 710 position) so
 * the store door and the missing suite share one wall, one leaf and one
 * approach sampled from the same corridor geometry.
 */
export const HOUSEKEEPING_SLOT_INDEX = 10;

export function housekeepingDoorSlot() {
  return RESIDENTIAL_DOOR_SLOTS[HOUSEKEEPING_SLOT_INDEX] ?? null;
}

/**
 * Physical slot for a room number's door unit.
 * @param {string} roomNumber e.g. "402", "336" or "447"
 */
export function hallwaySlotForRoom(roomNumber) {
  const room = String(roomNumber ?? '').trim();
  if (!/^\d{3}$/.test(room)) return null;
  const floor = Number(room[0]);
  const unit = Number(room.slice(1));
  if (!Number.isInteger(unit) || unit < 1 || unit > RESIDENTIAL_DOOR_SLOTS.length) return null;
  const index = unit - 1;
  if (floor === 7 && index === 10) return null;
  const slot = RESIDENTIAL_DOOR_SLOTS[index];
  return { ...slot, floor };
}

/**
 * Where a player stands to use a residential gallery door: inside the gallery,
 * clear of the leaf and the wall recess. Derived from the slot, never
 * hardcoded per room number.
 * @param {{ side: string, x: number, z: number } | null} slot
 */
export function hallwayDoorStandPoint(slot) {
  if (!slot) return null;
  if (slot.side === 'end') return { x: HALLWAY_END_DOOR_X - 1.0, z: 0 };
  if (slot.side === 'north') return { x: slot.x, z: -(HALLWAY_DOOR_WALL_Z - 1.2) };
  if (slot.side === 'south') return { x: slot.x, z: HALLWAY_DOOR_WALL_Z - 1.2 };
  // Rear gallery doors sit in the gallery's side walls.
  if (slot.side === 'west') return { x: slot.x + 1.2, z: slot.z };
  return { x: slot.x - 1.2, z: slot.z };
}

/* ───────────────────────────── lobby doors ───────────────────────────── */

/**
 * Level 1 amenity leaves. The rebuilt lobby is a single connected hall, so its
 * internal doors sit on the hall's four faces and the escalator vestibule:
 *
 *   id                     x      z     side    destination
 *   lobby:boutique        -36     -6    west    Fashion Hall (west wing)
 *   lobby:resort-wing     -36     12    west    Spa Pavilion (west prow)
 *   lobby:restrooms        36     12    east    Public restrooms
 *   lobby:food-court       36     -6    east    Meridian Dining Hall (east wing)
 *   lobby:casino           -6    -28    north   Gaming Hall stair vestibule (L2)
 *   lobby:offices           6    -28    north   Back of house (rear wing)
 *   lobby:marketplace     -12     28    south   Marketplace escalator (B1)
 */
/*
 * Each entry is the leaf centre plus the point a player stands on to use it.
 * `side` names the wall the leaf sits in, and `stand` is written out rather
 * than derived, because the public side of a wall differs per door (the
 * restrooms open west into the arrival hall, the Fashion Hall opens east into
 * the atrium). Deriving it from `side` alone put the restroom stand point
 * inside the room, behind a closed leaf.
 */
/**
 * Leaf and standing point for every Floor 1 destination entrance. The lobby
 * builder, the door domains and the tests read the same numbers.
 */
const FLOOR1_DESTINATION_DOORS = Object.fromEntries(
  FLOOR1_DESTINATIONS.map((destination) => {
    const r = destination.rect;
    const door = destination.door;
    const horizontal = door.wall === 'north' || door.wall === 'south';
    const x = horizontal ? door.at : door.wall === 'west' ? r.x : r.x + r.w;
    const z = horizontal ? (door.wall === 'north' ? r.z : r.z + r.d) : door.at;
    // The named wall is the side of the room the leaf sits in, so the public
    // side of the threshold is the opposite direction.
    const stand = {
      x: x + (door.wall === 'west' ? -2.4 : door.wall === 'east' ? 2.4 : 0),
      z: z + (door.wall === 'north' ? -2.4 : door.wall === 'south' ? 2.4 : 0),
    };
    return [`meridian.l1.${destination.id}`, { x, z, side: door.wall, stand }];
  })
);

export const LOBBY_DOOR_GEOMETRY = Object.freeze({
  // Approved Floor 1: four broad wing openings and the atrium restroom.
  'lobby:fashion': { x: -17.9, z: -6, side: 'west', stand: { x: -15.7, z: -6 } },
  'lobby:dining': { x: 17.9, z: -6, side: 'east', stand: { x: 15.7, z: -6 } },
  'lobby:entertainment': { x: -6, z: -17.9, side: 'north', stand: { x: -6, z: -15.7 } },
  'lobby:lifestyle': { x: 8, z: 17.9, side: 'south', stand: { x: 8, z: 15.7 } },
  'lobby:restrooms': { x: 15.5, z: 7.5, side: 'east', stand: { x: 17.9, z: 7.5 } },
  // Every wall-fronted destination is addressed by its own shell id.
  ...FLOOR1_DESTINATION_DOORS,
});

/** Legacy compatibility: the id -> z table the old code indexed. */
export const LOBBY_EAST_DOOR_Z = Object.freeze(
  Object.fromEntries(
    Object.entries(LOBBY_DOOR_GEOMETRY)
      .filter(([, door]) => door.side === 'east')
      .map(([id, door]) => [id, door.z])
  )
);

/** Public restroom leaf plane and centre (kept for existing callers). */
export const LOBBY_RESTROOM_DOOR_X = 36;
export const LOBBY_RESTROOM_DOOR_Z = 12;

/** Centre z of an east-wall amenity leaf, or null for any other door. */
export function lobbyEastDoorZ(id) {
  return LOBBY_EAST_DOOR_Z[String(id)] ?? null;
}

/** Standing point in front of a lobby amenity leaf, on the hall side. */
export function lobbyDoorStandPoint(id) {
  const door = LOBBY_DOOR_GEOMETRY[String(id)];
  if (!door) return null;
  return { x: door.stand.x, z: door.stand.z };
}

/** Standing point for the public restroom leaf, on the lobby side. */
export function restroomStandPoint() {
  return lobbyDoorStandPoint('lobby:restrooms');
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
    // is cut into the z = -3.15 wall (see SUITE_BATHROOM in bathroomLayout.ts).
    return { x: 5.05, z: -3.15 };
  }
  if (id.startsWith('hallway:housekeeping:')) {
    const slot = housekeepingDoorSlot();
    return slot ? { x: slot.x, z: slot.z } : null;
  }
  const lobbyDoor = LOBBY_DOOR_GEOMETRY[id];
  if (lobbyDoor) return { x: lobbyDoor.x, z: lobbyDoor.z };
  return null;
}
