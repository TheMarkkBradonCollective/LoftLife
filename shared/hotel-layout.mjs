/**
 * Canonical LoftLife Grand Resort room layout.
 *
 * Nine levels: the Grand Lobby (1), the casino/entertainment floor (2), six
 * residential levels (3-8) and the rooftop pool (9).
 *
 * Residential floors carry eleven door slots: five north, five south and one
 * east-end room. Level 7's end slot is the housekeeping room, so the building
 * holds exactly 65 suites. Every one of them can be owned by a resident; guest
 * stays borrow suites that no resident owns, spread across levels 3-8, so no
 * floor is reserved for guests. The client, the map, the elevator panel and the
 * tests all read these rules from here so the numbers cannot drift.
 *
 * Room numbers keep the existing scheme: floor + two-digit suite number. Every
 * suite already owned by an account therefore keeps both its number and its
 * floor; the lobby moved from being "floor 1" to a named lobby, the casino
 * became level 2, and new floors opened above.
 */

export const HOTEL_LOBBY_FLOOR = 1;
export const LOBBY_FLOOR = 1;
export const ENTERTAINMENT_FLOOR = 2;
export const CASINO_FLOOR = 2;
export const ROOFTOP_FLOOR = 9;
export const HOTEL_TOP_FLOOR = 8;
export const HOTEL_FLOOR_COUNT = 9;

/** Up to eleven short-stay guests can be in the building at once. */
export const MAX_GUEST_ROOMS = 11;
/** Legacy name kept for callers that count guest capacity. */
export const GUEST_ROOM_COUNT = MAX_GUEST_ROOMS;
/** Residential levels, low to high. All of them hold resident suites. */
export const HOTEL_FLOORS = [3, 4, 5, 6, 7, 8];

/** Every level, low to high. */
export const BUILDING_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Five north + five south + one east-end suite. */
export const ROOMS_PER_STANDARD_FLOOR = 11;
/** Level 7 has no east-end suite; it is the housekeeping room. */
export const HOUSEKEEPING_FLOOR = 7;
export const HOUSEKEEPING_ROOM = 'HOUSEKEEPING';

export const PLAYER_SUITE_FLOOR = 4;
export const PLAYER_SUITE_NUMBER = '402';

/** Five north doors, five south doors, one east-end door, in that order. */
export const ROOM_SLOTS_PER_FLOOR = 11;
export const NORTH_SLOTS = 5;
export const SOUTH_SLOTS = 5;
export const END_SLOT = 10;

/**
 * Number of enterable suites on a floor.
 * @param {number} floor
 * @returns {number}
 */
export function roomsOnFloor(floor) {
  const n = Number(floor);
  if (!HOTEL_FLOORS.includes(n)) return 0;
  return n === HOUSEKEEPING_FLOOR ? 10 : ROOMS_PER_STANDARD_FLOOR;
}

/**
 * Room number for a corridor slot, or null when the slot is the level-7
 * housekeeping room.
 * @param {number} floor
 * @param {number} slot 0..10
 * @returns {string|null}
 */
export function roomNumberForSlot(floor, slot) {
  const n = Number(floor);
  const index = Number(slot);
  if (!HOTEL_FLOORS.includes(n) || !Number.isInteger(index) || index < 0 || index > END_SLOT) {
    return null;
  }
  if (n === HOUSEKEEPING_FLOOR && index === END_SLOT) return null;
  return `${n}${String(index + 1).padStart(2, '0')}`;
}

/** @param {number} floor */
export function roomNumbersForFloor(floor) {
  /** @type {string[]} */
  const rooms = [];
  for (let slot = 0; slot < ROOM_SLOTS_PER_FLOOR; slot++) {
    const room = roomNumberForSlot(floor, slot);
    if (room) rooms.push(room);
  }
  return rooms;
}

/**
 * "401 – 411" style range used by plaques and the elevator panel.
 * @param {number} floor
 */
export function roomRangeLabel(floor) {
  const count = roomsOnFloor(floor);
  if (!count) return 'No suites';
  const first = `${floor}01`;
  const last = `${floor}${String(count).padStart(2, '0')}`;
  return `${first} – ${last}`;
}

/** @param {string|number|null|undefined} roomNumber */
export function floorForRoom(roomNumber) {
  const n = Number(String(roomNumber).slice(0, 1));
  return HOTEL_FLOORS.includes(n) ? n : 0;
}

/** @param {number} floor */
export function isHousekeepingFloor(floor) {
  return Number(floor) === HOUSEKEEPING_FLOOR;
}

/** @param {number} floor */
export function isRooftopFloor(floor) {
  return Number(floor) === ROOFTOP_FLOOR;
}

/** @param {number} floor */
export function isEntertainmentFloor(floor) {
  return Number(floor) === ENTERTAINMENT_FLOOR;
}

/** @param {number} floor */
export function isLobbyFloor(floor) {
  return Number(floor) === LOBBY_FLOOR;
}

export const HOTEL_TOTAL_ROOMS = HOTEL_FLOORS.reduce(
  (sum, floor) => sum + roomsOnFloor(floor),
  0
);

/**
 * Every enterable suite in allocation order: levels 3-8, north then south,
 * then the east-end room. Level 7's end slot is housekeeping and is skipped,
 * which is what makes the total exactly 65.
 * @returns {{floor:number, slot:number, number:string}[]}
 */
export function hotelRoomSlots() {
  /** @type {{floor:number, slot:number, number:string}[]} */
  const slots = [];
  for (const floor of HOTEL_FLOORS) {
    for (let slot = 0; slot < ROOM_SLOTS_PER_FLOOR; slot++) {
      const number = roomNumberForSlot(floor, slot);
      if (number) slots.push({ floor, slot, number });
    }
  }
  return slots;
}

/**
 * Allocation order. Suite 402 is the signature suite the starter room and the
 * existing tests assume, so it is handed out first; every other suite follows
 * in hotel order. This keeps the first account on Level 4 while guaranteeing
 * that no two accounts ever receive the same room.
 */
export function hotelRoomAllocationOrder() {
  const slots = hotelRoomSlots();
  const signature = slots.find((slot) => slot.number === PLAYER_SUITE_NUMBER);
  if (!signature) return slots;
  return [signature, ...slots.filter((slot) => slot.number !== PLAYER_SUITE_NUMBER)];
}

/**
 * Suite for a 1-based allocation index (1..65), or null beyond capacity.
 * @param {number} index
 */
export function roomForAllocationIndex(index) {
  const slots = hotelRoomAllocationOrder();
  const position = Math.floor(Number(index));
  if (!Number.isFinite(position) || position < 1) return slots[0];
  return slots[position - 1] ?? null;
}

/**
 * First unowned suite in allocation order, or null when all are taken.
 * @param {Iterable<string>} usedNumbers
 */
export function firstFreeRoomNumber(usedNumbers) {
  const used = new Set(usedNumbers);
  return hotelRoomAllocationOrder().find((slot) => !used.has(slot.number)) ?? null;
}

/**
 * Guest allocation order, spread one suite per floor at a time from the east
 * end of each residential level. Guests therefore borrow ordinary unowned
 * suites on any residential floor instead of a designated guest level.
 * @returns {{floor:number, slot:number, number:string}[]}
 */
export function guestRoomAllocationOrder() {
  const slots = hotelRoomSlots();
  /** @type {{floor:number, slot:number, number:string}[]} */
  const order = [];
  for (let slot = ROOM_SLOTS_PER_FLOOR - 1; slot >= 0; slot--) {
    for (const floor of [...HOTEL_FLOORS].reverse()) {
      const match = slots.find((entry) => entry.floor === floor && entry.slot === slot);
      if (match) order.push(match);
    }
  }
  return order;
}

/**
 * First unowned suite for a short-stay guest, or null when the building is
 * full. `usedNumbers` must include both resident suites and active guest rooms.
 * @param {Iterable<string>} usedNumbers
 */
export function firstFreeGuestRoom(usedNumbers) {
  const used = new Set(usedNumbers);
  return guestRoomAllocationOrder().find((slot) => !used.has(slot.number)) ?? null;
}

/** What lives on a level, for the directory and the elevator. */
export function levelPurpose(floor) {
  const n = Number(floor);
  if (n === LOBBY_FLOOR) return 'Lobby & resort amenities';
  if (n === ENTERTAINMENT_FLOOR) return 'Casino, dining & entertainment';
  if (n === ROOFTOP_FLOOR) return 'Rooftop pool & recreation';
  if (n === HOUSEKEEPING_FLOOR) return `Resident suites ${roomRangeLabel(n)} · Housekeeping`;
  if (HOTEL_FLOORS.includes(n)) return `Resident suites ${roomRangeLabel(n)}`;
  return 'No public access';
}

/**
 * Elevator stop list, highest floor first, then the entertainment level and
 * the lobby. The elevator serves levels 1-9.
 */
export function elevatorStops() {
  const stops = [];
  stops.push({
    id: ROOFTOP_FLOOR,
    label: 'Rooftop Pool (9)',
    description: 'Resort pool · Cabanas · Poolside bar',
  });
  for (const floor of [...HOTEL_FLOORS].reverse()) {
    stops.push({
      id: floor,
      label: `Floor ${floor}`,
      description:
        floor === HOUSEKEEPING_FLOOR
          ? `Suites ${roomRangeLabel(floor)} · Housekeeping`
          : `Resident suites ${roomRangeLabel(floor)}`,
    });
  }
  stops.push({
    id: ENTERTAINMENT_FLOOR,
    label: 'Casino & Entertainment (2)',
    description: 'Gaming floor · Poker · VIP rooms · Sky lounge',
  });
  stops.push({
    id: 'L',
    label: 'Grand Lobby (1)',
    description: 'Reception · Concierge · Main Street',
  });
  return stops;
}

/**
 * Floors a short-stay guest may reach: the lobby, the casino level and the
 * residential floor that holds the suite they were allocated.
 * @param {string|null|undefined} guestRoomNumber
 */
export function guestElevatorStops(guestRoomNumber) {
  const guestFloor = floorForRoom(guestRoomNumber ?? '');
  return elevatorStops().filter(
    (stop) => stop.id === 'L' || stop.id === ENTERTAINMENT_FLOOR || stop.id === guestFloor
  );
}
