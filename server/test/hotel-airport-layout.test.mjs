import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOTEL_FLOOR_COUNT,
  HOTEL_TOTAL_ROOMS,
  MAX_GUEST_ROOMS,
  ROOM_SLOTS_PER_FLOOR,
  firstFreeRoomNumber,
  hotelRoomSlots,
  isGuestReserveRoom,
  roomForAllocationIndex,
  roomsOnFloor,
  HOTEL_FLOORS,
} from '../../shared/hotel-layout.mjs';
import { doorbellAvailability } from '../../shared/doorbell-rules.mjs';
import {
  AIRPORT_BOUNDS,
  AIRPORT_GATE_COUNT,
  AIRPORT_GATES,
  seatRunFootprint,
  AIRPORT_SPACES,
  CHECK_IN_COUNTER_COUNT,
} from '../../shared/airport-layout.mjs';

test('hotel is eleven levels with forty-seven door slots and 305 suites', () => {
  assert.equal(HOTEL_FLOOR_COUNT, 11);
  assert.equal(HOTEL_TOTAL_ROOMS, 305);
  assert.equal(ROOM_SLOTS_PER_FLOOR, 47);
  assert.equal(hotelRoomSlots().length, HOTEL_TOTAL_ROOMS);
  assert.equal(new Set(hotelRoomSlots().map((slot) => slot.number)).size, HOTEL_TOTAL_ROOMS);
  assert.equal(
    HOTEL_FLOORS.reduce((sum, floor) => sum + roomsOnFloor(floor), 0),
    HOTEL_TOTAL_ROOMS
  );
});

test('registered accounts can own any of the 305 suites, including the Sky Penthouses', () => {
  assert.equal(roomForAllocationIndex(1).number, '402');
  assert.equal(roomForAllocationIndex(2).number, '301');
  assert.equal(roomForAllocationIndex(3).number, '302');
  const last = roomForAllocationIndex(HOTEL_TOTAL_ROOMS - MAX_GUEST_ROOMS);
  assert.equal(last.floor, 9);
  assert.equal(last.number, '924');
  assert.equal(roomForAllocationIndex(HOTEL_TOTAL_ROOMS - MAX_GUEST_ROOMS + 1), null);
  assert.equal(firstFreeRoomNumber([]).number, '402');
  assert.equal(firstFreeRoomNumber(['402']).number, '301');
  assert.equal(firstFreeRoomNumber(['402', '301', '302']).number, '303');
  // The reserve is never offered to a resident, so the first free room after
  // 435 is 448 — there is no 448, so allocation moves to Level 5.
  assert.equal(
    firstFreeRoomNumber(
      hotelRoomSlots()
        .map((slot) => slot.number)
        .filter((number) => !number.startsWith('5') && !number.startsWith('6') && !number.startsWith('7') && !number.startsWith('8'))
    ).number,
    '501',
    'the Level 3/4 guest reserve is skipped for residents'
  );
  assert.equal(
    firstFreeRoomNumber(
      hotelRoomSlots()
        .map((slot) => slot.number)
        .filter((number) => !number.startsWith('8'))
    ).number,
    '801',
    'Level 8 suites remain available to residents instead of being reserved for guests'
  );
  assert.equal(
    firstFreeRoomNumber(hotelRoomSlots().map((slot) => slot.number)),
    null
  );
  assert.ok(hotelRoomSlots().every((slot) => !isGuestReserveRoom(slot.number) || slot.floor === 3 || slot.floor === 4));
});

test('doorbell permission requires the owner online and physically inside the room', () => {
  const suite = { owner_id: 'owner_1' };
  const base = { suite, requesterId: 'visitor_1' };
  assert.equal(doorbellAvailability({ ...base, ownerOnline: false }).reason, 'offline');
  assert.equal(
    doorbellAvailability({ ...base, ownerOnline: true, ownerLocation: 'room' }).ok,
    true
  );
  for (const location of ['world', 'lobby', 'hallway', 'airport']) {
    assert.equal(
      doorbellAvailability({ ...base, ownerOnline: true, ownerLocation: location }).reason,
      'not_in_room'
    );
  }
  assert.equal(
    doorbellAvailability({ suite: { owner_id: 'visitor_1' }, requesterId: 'visitor_1', ownerOnline: true, ownerLocation: 'room' }).reason,
    'own_room'
  );
  assert.equal(
    doorbellAvailability({ ...base, requesterIsGuest: true, ownerOnline: true, ownerLocation: 'room' }).reason,
    'guest'
  );
});

test('airport terminal has four spaces, twelve gates and fifteen counters', () => {
  assert.equal(Object.keys(AIRPORT_SPACES).length, 4);
  assert.equal(AIRPORT_GATE_COUNT, 12);
  assert.equal(CHECK_IN_COUNTER_COUNT, 15);
  const width = AIRPORT_BOUNDS.maxX - AIRPORT_BOUNDS.minX;
  const depth = AIRPORT_BOUNDS.maxZ - AIRPORT_BOUNDS.minZ;
  assert.equal(width, 112);
  assert.equal(depth, 76);
  for (const gate of AIRPORT_GATES) {
    assert.ok(gate.x > AIRPORT_BOUNDS.minX && gate.x < AIRPORT_BOUNDS.maxX);
    assert.ok(gate.z > AIRPORT_BOUNDS.minZ && gate.z < AIRPORT_BOUNDS.maxZ);
  }
});

test('gate seating footprints block the cushion and the walkway in front stays open', () => {
  for (const gate of AIRPORT_GATES) {
    const count = gate.wide ? 9 : 7;
    const seat = seatRunFootprint(gate.x, gate.z + 6.4, count, 'north');
    const radius = 0.28;
    const blocked = (x, z) =>
      Math.abs(x - seat.x) < seat.hw + radius && Math.abs(z - seat.z) < seat.hd + radius;
    assert.equal(blocked(gate.x, gate.z + 6.4), true);
    assert.equal(blocked(gate.x, gate.z + 6.4 + 1.6), false);
    assert.ok(seat.hw > (count * 0.72) / 2);
  }
  const hall = seatRunFootprint(-6, 16, 9, 'south');
  assert.ok(hall.hw > 3);
  assert.ok(hall.hd >= 0.7);
});
