/**
 * Canonical LoftLife Meridian room layout.
 *
 * Ten levels: the Marketplace (B1), the Grand Lobby (1), the casino and
 * entertainment floor (2), six residential levels (3-8) and the rooftop resort
 * (9).
 *
 * A residential level is no longer a single 24 m gallery. It holds four linked
 * suite galleries, one behind each face of the plan:
 *
 *   central  the original Atrium Gallery, 24 m long (numbers xx01-xx11)
 *   west     Fashion Row residential gallery  (xx12-xx23)
 *   east     Dining Row residential gallery   (xx24-xx35)
 *   rear     Garden Row residential gallery   (xx36-xx47)
 *
 * That is 47 door slots per floor. Level 7's central end slot is the
 * housekeeping room, so a standard floor carries 47 suites and Level 7 carries
 * 46: **281 suites in total**. The first eleven numbers on every floor are
 * unchanged (301-311, 401-411, ...), so every previously allocated suite keeps
 * both its number and its floor.
 *
 * Guest accommodation is a *designated* reserve rather than a scramble for
 * whatever is unowned: the rear gallery on Levels 3 and 4 (336-347 and
 * 436-447, 24 keys) is held for short-stay guests, and resident allocation
 * never touches it. `MAX_GUEST_ROOMS` is therefore 24 concurrent stays.
 */

export const HOTEL_LOBBY_FLOOR = 1;
export const LOBBY_FLOOR = 1;
export const ENTERTAINMENT_FLOOR = 2;
export const CASINO_FLOOR = 2;
export const BASEMENT_FLOOR = 0;
export const ROOFTOP_FLOOR = 9;
export const HOTEL_TOP_FLOOR = 8;
export const HOTEL_FLOOR_COUNT = 10;

/** Up to 24 short-stay guests can be in the building at once. */
export const GUEST_RESERVE_ROOMS = Object.freeze([
  '336', '337', '338', '339', '340', '341', '342', '343', '344', '345', '346', '347',
  '436', '437', '438', '439', '440', '441', '442', '443', '444', '445', '446', '447',
]);
export const MAX_GUEST_ROOMS = GUEST_RESERVE_ROOMS.length;
/** Legacy name kept for callers that count guest capacity. */
export const GUEST_ROOM_COUNT = MAX_GUEST_ROOMS;
const GUEST_RESERVE = new Set(GUEST_RESERVE_ROOMS);

/** Residential levels, low to high. All of them hold resident suites. */
export const HOTEL_FLOORS = [3, 4, 5, 6, 7, 8];

/** Every level, low to high. */
export const BUILDING_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Five north + five south + one end suite in the central gallery. */
export const ROOMS_PER_STANDARD_FLOOR = 47;
/** Level 7 has no central end suite; it is the housekeeping room. */
export const HOUSEKEEPING_FLOOR = 7;
export const HOUSEKEEPING_ROOM = 'HOUSEKEEPING';

export const PLAYER_SUITE_FLOOR = 4;
export const PLAYER_SUITE_NUMBER = '402';

/** Door slots per residential floor: 11 central + 12 west + 12 east + 12 rear. */
export const ROOM_SLOTS_PER_FLOOR = 47;
export const CENTRAL_SLOTS = 11;
export const NORTH_SLOTS = 5;
export const SOUTH_SLOTS = 5;
export const END_SLOT = 10;
export const WING_SLOTS = 12;

/**
 * Number of enterable suites on a floor.
 * @param {number} floor
 * @returns {number}
 */
export function roomsOnFloor(floor) {
  const n = Number(floor);
  if (!HOTEL_FLOORS.includes(n)) return 0;
  return n === HOUSEKEEPING_FLOOR ? ROOMS_PER_STANDARD_FLOOR - 1 : ROOMS_PER_STANDARD_FLOOR;
}

/**
 * Room number for a door slot, or null when the slot is the Level 7
 * housekeeping room.
 * @param {number} floor
 * @param {number} slot 0..46
 * @returns {string|null}
 */
export function roomNumberForSlot(floor, slot) {
  const n = Number(floor);
  const index = Number(slot);
  if (!HOTEL_FLOORS.includes(n) || !Number.isInteger(index) || index < 0 || index > ROOM_SLOTS_PER_FLOOR - 1) {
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
 * "401 – 447" style range used by plaques and the elevator panel.
 * @param {number} floor
 */
export function roomRangeLabel(floor) {
  const count = roomsOnFloor(floor);
  if (!count) return 'No suites';
  const first = `${floor}01`;
  const last = `${floor}${String(count === ROOMS_PER_STANDARD_FLOOR ? count : count + 1).padStart(2, '0')}`;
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

/** @param {number} floor */
export function isBasementFloor(floor) {
  return Number(floor) === BASEMENT_FLOOR;
}

export const HOTEL_TOTAL_ROOMS = HOTEL_FLOORS.reduce(
  (sum, floor) => sum + roomsOnFloor(floor),
  0
);

/** Suites held for guest stays are never offered to a resident. */
export function isGuestReserveRoom(roomNumber) {
  return GUEST_RESERVE.has(String(roomNumber));
}

/**
 * Every enterable suite in plan order: levels 3-8, central then west then east
 * then rear gallery. Level 7's central end slot is housekeeping and is skipped.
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
 * Resident allocation order. Suite 402 is the signature suite the starter room
 * and existing tests assume, so it is handed out first; every other resident
 * suite follows in plan order with the guest reserve omitted.
 */
export function hotelRoomAllocationOrder() {
  const slots = hotelRoomSlots().filter((slot) => !GUEST_RESERVE.has(slot.number));
  const signature = slots.find((slot) => slot.number === PLAYER_SUITE_NUMBER);
  if (!signature) return slots;
  return [signature, ...slots.filter((slot) => slot.number !== PLAYER_SUITE_NUMBER)];
}

/**
 * Suite for a 1-based allocation index, or null beyond capacity.
 * @param {number} index
 */
export function roomForAllocationIndex(index) {
  const slots = hotelRoomAllocationOrder();
  const position = Math.floor(Number(index));
  if (!Number.isFinite(position) || position < 1) return slots[0];
  return slots[position - 1] ?? null;
}

/**
 * First resident suite in allocation order that nobody holds, or null when
 * every resident suite is taken.
 * @param {Iterable<string>} usedNumbers
 */
export function firstFreeRoomNumber(usedNumbers) {
  const used = new Set(usedNumbers);
  return hotelRoomAllocationOrder().find((slot) => !used.has(slot.number)) ?? null;
}

/**
 * The designated guest wing, in stay order: Level 4 rear gallery first (quieter
 * and closer to the pool), then Level 3. Guests always receive one of these
 * rooms, so a guest can never be placed in a resident's gallery.
 * @returns {{floor:number, slot:number, number:string}[]}
 */
export function guestRoomAllocationOrder() {
  const slots = hotelRoomSlots();
  const order = [];
  for (const floor of [4, 3]) {
    for (const unit of [47, 46, 45, 44, 43, 42, 41, 40, 39, 38, 37, 36]) {
      const number = `${floor}${String(unit).padStart(2, '0')}`;
      const match = slots.find((entry) => entry.number === number);
      if (match) order.push(match);
    }
  }
  return order;
}

/**
 * First free designated guest room, or null when all guest stays are taken.
 * @param {Iterable<string>} usedNumbers
 */
export function firstFreeGuestRoom(usedNumbers) {
  const used = new Set(usedNumbers);
  return guestRoomAllocationOrder().find((slot) => !used.has(slot.number)) ?? null;
}

/** What lives on a level, for the directory and the elevator. */
export function levelPurpose(floor) {
  const n = Number(floor);
  if (n === BASEMENT_FLOOR) return 'Marketplace · Fashion, beauty & home';
  if (n === LOBBY_FLOOR) return 'Grand lobby, retail & dining';
  if (n === ENTERTAINMENT_FLOOR) return 'Casino, nightlife & entertainment';
  if (n === ROOFTOP_FLOOR) return 'Roof · Pool, bar & lounge';
  if (n === HOUSEKEEPING_FLOOR) return `Resident suites ${roomRangeLabel(n)} · Housekeeping`;
  if (HOTEL_FLOORS.includes(n)) return `Resident suites ${roomRangeLabel(n)}`;
  return 'No public access';
}

/**
 * Elevator stop list, highest first: rooftop, residential floors, the
 * entertainment floor, the lobby and the basement marketplace.
 */
export function elevatorStops() {
  const stops = [];
  stops.push({
    id: ROOFTOP_FLOOR,
    label: 'Roof (R)',
    description: 'Pool · Bar · Lounge · Cabanas · Sky garden',
  });
  for (const floor of [...HOTEL_FLOORS].reverse()) {
    stops.push({
      id: floor,
      label: `Floor ${floor}`,
      description:
        floor === HOUSEKEEPING_FLOOR
          ? `Suites ${roomRangeLabel(floor)} · Four residential wings`
          : `Resident suites ${roomRangeLabel(floor)} · Four galleries`,
    });
  }
  stops.push({
    id: ENTERTAINMENT_FLOOR,
    label: 'Casino & Entertainment (2)',
    description: 'Gaming floor · Arcade · Nightclub · VIP salons',
  });
  stops.push({
    id: 'L',
    label: 'Grand Lobby (1)',
    description: 'Arrival hall · Reception · Retail · Dining',
  });
  stops.push({
    id: 'B1',
    label: 'Marketplace (B1)',
    description: 'Fashion Row · Beauty Row · Home & Living · Food court',
  });
  return stops;
}

/**
 * Floors a short-stay guest may reach: the lobby, the marketplace, the
 * entertainment level and the residential floor holding their guest room.
 * @param {string|null|undefined} guestRoomNumber
 */
export function guestElevatorStops(guestRoomNumber) {
  const guestFloor = floorForRoom(guestRoomNumber ?? '');
  return elevatorStops().filter(
    (stop) =>
      stop.id === 'L' ||
      stop.id === 'B1' ||
      stop.id === ENTERTAINMENT_FLOOR ||
      stop.id === ROOFTOP_FLOOR ||
      stop.id === guestFloor
  );
}
