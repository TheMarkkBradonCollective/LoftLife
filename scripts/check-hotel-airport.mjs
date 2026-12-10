/**
 * Programmatic hotel + airport invariants.
 *
 * `npm run check:hotel` prints the floor-by-floor suite table and fails when the
 * Meridian stops matching its own layout module: eleven levels, seven
 * residential floors, 47 suites per standard floor (46 on housekeeping, 24 Sky
 * Penthouses on L9), 305 suites, a 24-room guest reserve, and the preserved
 * 301–311 … 801–811 numbers.
 *
 * Every expectation below is derived from `shared/hotel-layout.mjs`; this file
 * must never restate a second capacity contract by hand.
 */
import assert from 'node:assert/strict';
import {
  BASEMENT_FLOOR,
  BUILDING_LEVELS,
  END_SLOT,
  ENTERTAINMENT_FLOOR,
  GUEST_RESERVE_ROOMS,
  HOTEL_FLOORS,
  HOTEL_FLOOR_COUNT,
  HOTEL_LOBBY_FLOOR,
  HOTEL_TOP_FLOOR,
  HOTEL_TOTAL_ROOMS,
  HOUSEKEEPING_FLOOR,
  MAX_GUEST_ROOMS,
  PLAYER_SUITE_NUMBER,
  ROOMS_PER_STANDARD_FLOOR,
  ROOFTOP_FLOOR,
  ROOM_SLOTS_PER_FLOOR,
  firstFreeGuestRoom,
  firstFreeRoomNumber,
  guestRoomAllocationOrder,
  hotelRoomAllocationOrder,
  hotelRoomSlots,
  isGuestReserveRoom,
  roomForAllocationIndex,
  roomNumberForSlot,
  roomNumbersForFloor,
  roomsOnFloor,
} from '../shared/hotel-layout.mjs';
import {
  AIRPORT_ARRIVAL_SPAWN,
  AIRPORT_BOUNDS,
  AIRPORT_CAROUSEL_COUNT,
  AIRPORT_GATE_COUNT,
  AIRPORT_GATES,
  AIRPORT_SPACES,
  BAGGAGE_CAROUSELS,
  CHECK_IN_COUNTER_COUNT,
  CHECK_IN_ISLANDS,
  CHECK_IN_SELF_SERVICE,
  SECURITY_LANES,
} from '../shared/airport-layout.mjs';
import { doorbellAvailability } from '../shared/doorbell-rules.mjs';

const failures = [];
function check(label, fn) {
  try {
    fn();
    console.log(`  ok  ${label}`);
  } catch (error) {
    failures.push(`${label}: ${error.message}`);
    console.error(`  FAIL ${label}: ${error.message}`);
  }
}

function roomRangeLabelSafe(floor) {
  const rooms = roomNumbersForFloor(floor);
  return rooms.length ? `${rooms[0]} – ${rooms[rooms.length - 1]}` : 'none';
}

console.log('LoftLife Meridian');
console.log(`  levels: ${HOTEL_FLOOR_COUNT} (B1 = ${BASEMENT_FLOOR}, lobby = ${HOTEL_LOBBY_FLOOR})`);
for (const floor of [HOTEL_LOBBY_FLOOR, ...HOTEL_FLOORS]) {
  if (floor === HOTEL_LOBBY_FLOOR) {
    console.log(`  level ${floor}: main lobby (reception, concierge, lounges, café, elevators)`);
    continue;
  }
  console.log(
    `  level ${floor}: ${roomsOnFloor(floor)} resident suites · ${roomRangeLabelSafe(floor)}` +
      (floor === HOUSEKEEPING_FLOOR ? ' · central end = housekeeping' : '')
  );
}
console.log(`  total enterable suites: ${HOTEL_TOTAL_ROOMS}`);

check('the building has the planned eleven-level programme', () => {
  assert.equal(BUILDING_LEVELS.length, HOTEL_FLOOR_COUNT);
  assert.deepEqual(BUILDING_LEVELS, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(BUILDING_LEVELS[0], BASEMENT_FLOOR);
  assert.equal(HOTEL_LOBBY_FLOOR, 1);
  assert.equal(ENTERTAINMENT_FLOOR, 2);
  assert.equal(ROOFTOP_FLOOR, 10);
  assert.equal(HOTEL_TOP_FLOOR, HOTEL_FLOORS[HOTEL_FLOORS.length - 1]);
  assert.equal(HOTEL_FLOORS.length, HOTEL_FLOOR_COUNT - 4);
  for (let index = 1; index < HOTEL_FLOORS.length; index++) {
    assert.equal(HOTEL_FLOORS[index], HOTEL_FLOORS[index - 1] + 1, 'residential levels are contiguous');
  }
});

check('every residential floor carries the planned door slots', () => {
  for (const floor of HOTEL_FLOORS) {
    const rooms = roomNumbersForFloor(floor);
    assert.equal(rooms.length, roomsOnFloor(floor));
    const expected = floor === 9 ? 24 : floor === HOUSEKEEPING_FLOOR ? ROOMS_PER_STANDARD_FLOOR - 1 : ROOMS_PER_STANDARD_FLOOR;
    assert.equal(roomsOnFloor(floor), expected, `level ${floor} suite count`);
    if (floor === 9) {
      assert.equal(roomNumberForSlot(floor, 23), '924');
      assert.equal(roomNumberForSlot(floor, 24), null);
      continue;
    }
    assert.equal(roomNumberForSlot(floor, END_SLOT) === null, floor === HOUSEKEEPING_FLOOR);
    if (floor !== HOUSEKEEPING_FLOOR) {
      assert.ok(roomNumberForSlot(floor, ROOM_SLOTS_PER_FLOOR - 1), 'the last rear slot is a suite');
    }
  }
});

check('all suite numbers are unique, floor-prefixed and preserve the original ranges', () => {
  const slots = hotelRoomSlots();
  assert.equal(slots.length, HOTEL_TOTAL_ROOMS);
  assert.equal(new Set(slots.map((slot) => slot.number)).size, HOTEL_TOTAL_ROOMS);
  for (const slot of slots) {
    assert.equal(Number(slot.number.slice(0, 1)), slot.floor);
    assert.match(slot.number, /^[3-9]\d{2}$/);
  }
  for (const floor of HOTEL_FLOORS) {
    const rooms = roomNumbersForFloor(floor);
    // The first eleven numbers on every floor are the ones already allocated.
    const preserved = floor === HOUSEKEEPING_FLOOR ? 10 : 11;
    for (let index = 0; index < preserved; index++) {
      assert.equal(rooms[index], `${floor}${String(index + 1).padStart(2, '0')}`);
    }
  }
  // Level 7's central end slot is the housekeeping room, so 711 is not a suite.
  assert.equal(roomNumbersForFloor(HOUSEKEEPING_FLOOR).includes('711'), false);
  assert.ok(roomNumbersForFloor(HOUSEKEEPING_FLOOR).includes('710'));
  assert.ok(roomNumbersForFloor(HOUSEKEEPING_FLOOR).includes('712'));
});

check('resident allocation reserves the guest wing and hands out the signature suite first', () => {
  const order = hotelRoomAllocationOrder();
  assert.equal(order.length, HOTEL_TOTAL_ROOMS - MAX_GUEST_ROOMS);
  assert.equal(new Set(order.map((slot) => slot.number)).size, order.length);
  assert.equal(order[0].number, PLAYER_SUITE_NUMBER);
  for (const slot of order) assert.equal(isGuestReserveRoom(slot.number), false);
  assert.equal(roomForAllocationIndex(1).number, PLAYER_SUITE_NUMBER);
  assert.equal(roomForAllocationIndex(order.length + 1), null);
  assert.equal(firstFreeRoomNumber([]).number, PLAYER_SUITE_NUMBER);
  assert.equal(firstFreeRoomNumber([PLAYER_SUITE_NUMBER]).number, order[1].number);
});

check('the guest reserve is a fixed set of designated rooms', () => {
  assert.equal(GUEST_RESERVE_ROOMS.length, MAX_GUEST_ROOMS);
  assert.equal(guestRoomAllocationOrder().length, MAX_GUEST_ROOMS);
  for (const room of GUEST_RESERVE_ROOMS) {
    assert.equal(isGuestReserveRoom(room), true);
    assert.ok(roomNumbersForFloor(Number(room.slice(0, 1))).includes(room));
  }
  const first = guestRoomAllocationOrder()[0];
  assert.equal(firstFreeGuestRoom([]).number, first.number);
  assert.equal(firstFreeGuestRoom([first.number]).number, guestRoomAllocationOrder()[1].number);
});

check('suite 402 remains a floor-4 suite', () => {
  assert.ok(roomNumbersForFloor(4).includes('402'));
  assert.equal(roomForAllocationIndex(1).number, '402');
});

check('doorbell refuses absent owners and accepts only owners inside their room', () => {
  const suite = { owner_id: 'owner' };
  const base = { suite, requesterId: 'visitor' };
  assert.equal(doorbellAvailability({ ...base, ownerOnline: false }).ok, false);
  assert.equal(doorbellAvailability({ ...base, ownerOnline: true, ownerLocation: 'lobby' }).reason, 'not_in_room');
  assert.equal(doorbellAvailability({ ...base, ownerOnline: true, ownerLocation: 'world' }).ok, false);
  assert.equal(doorbellAvailability({ ...base, ownerOnline: true, ownerLocation: 'room' }).ok, true);
  assert.equal(doorbellAvailability({ suite: { owner_id: 'visitor' }, requesterId: 'visitor', ownerOnline: true, ownerLocation: 'room' }).reason, 'own_room');
  assert.equal(doorbellAvailability({ ...base, requesterIsGuest: true, ownerOnline: true, ownerLocation: 'room' }).reason, 'guest');
  assert.equal(doorbellAvailability({ ...base, suite: null, ownerOnline: true, ownerLocation: 'room' }).reason, 'not_found');
});

console.log('\nTheCity International Airport');
check('terminal is a large four-space building', () => {
  const width = AIRPORT_BOUNDS.maxX - AIRPORT_BOUNDS.minX;
  const depth = AIRPORT_BOUNDS.maxZ - AIRPORT_BOUNDS.minZ;
  assert.equal(width, 112);
  assert.equal(depth, 76);
  assert.equal(Object.keys(AIRPORT_SPACES).length, 4);
  assert.ok(AIRPORT_SPACES.departures.z1 > AIRPORT_SPACES.departures.z0);
  assert.ok(AIRPORT_SPACES.arrivals.x1 > AIRPORT_SPACES.arrivals.x0);
});

check('two concourses with 12 gates inside the pier', () => {
  assert.equal(AIRPORT_GATE_COUNT, 12);
  assert.equal(AIRPORT_GATES.filter((gate) => gate.concourse === 'A').length, 6);
  assert.equal(AIRPORT_GATES.filter((gate) => gate.concourse === 'B').length, 6);
  for (const gate of AIRPORT_GATES) {
    assert.ok(gate.x > AIRPORT_BOUNDS.minX && gate.x < AIRPORT_BOUNDS.maxX);
    assert.ok(gate.z > AIRPORT_BOUNDS.minZ && gate.z < AIRPORT_BOUNDS.maxZ);
  }
});

check('check-in, security and baggage capacity', () => {
  assert.equal(CHECK_IN_ISLANDS.length, 3);
  assert.equal(CHECK_IN_COUNTER_COUNT, 15);
  assert.ok(CHECK_IN_SELF_SERVICE >= 4);
  assert.ok(SECURITY_LANES.length >= 6);
  assert.equal(AIRPORT_CAROUSEL_COUNT, 3);
  assert.equal(BAGGAGE_CAROUSELS.length, 3);
});

check('arrivals spawn sits inside the terminal', () => {
  assert.ok(AIRPORT_ARRIVAL_SPAWN.z < AIRPORT_BOUNDS.maxZ);
  assert.ok(AIRPORT_ARRIVAL_SPAWN.z > AIRPORT_BOUNDS.minZ);
  assert.ok(Math.abs(AIRPORT_ARRIVAL_SPAWN.x) < AIRPORT_BOUNDS.maxX);
});

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('\nAll hotel and airport checks passed.');
