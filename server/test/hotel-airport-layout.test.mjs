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

test('FRIENDR has 140 residential lofts across seven identical floors',()=>{
  assert.equal(HOTEL_FLOOR_COUNT,11);
  assert.equal(HOTEL_TOTAL_ROOMS,140);
  assert.equal(ROOM_SLOTS_PER_FLOOR,20);
  assert.equal(hotelRoomSlots().length,140);
  assert.equal(new Set(hotelRoomSlots().map(slot=>slot.number)).size,140);
  assert.deepEqual(HOTEL_FLOORS,[3,4,5,6,7,8,9]);
  for(const floor of HOTEL_FLOORS) assert.equal(roomsOnFloor(floor),20);
  assert.equal(roomForAllocationIndex(1).number,'301');
  assert.equal(roomForAllocationIndex(140).number,'920');
  assert.equal(roomForAllocationIndex(141),null);
  assert.equal(firstFreeRoomNumber([]).number,'301');
  assert.equal(firstFreeRoomNumber(['301']).number,'302');
  assert.equal(firstFreeRoomNumber(hotelRoomSlots().map(slot=>slot.number)),null);
  assert.equal(MAX_GUEST_ROOMS,140);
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
