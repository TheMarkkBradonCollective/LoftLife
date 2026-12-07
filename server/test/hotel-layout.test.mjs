import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOTEL_FLOORS,
  HOTEL_TOTAL_ROOMS,
  GUEST_FLOOR,
  GUEST_ROOM_COUNT,
  REGISTERED_ROOM_COUNT,
  HOUSEKEEPING_FLOOR,
  PLAYER_SUITE_NUMBER,
  roomNumberForSlot,
  roomNumbersForFloor,
  roomRangeLabel,
  roomsOnFloor,
  hotelRoomAllocationOrder,
  firstFreeRoomNumber,
} from '../../shared/hotel-layout.mjs';

test('hotel has nine levels, 11 guest rooms and 54 resident suites', () => {
  assert.equal(HOTEL_FLOORS.length, 6, 'six residential levels between the casino and the rooftop');
  assert.equal(HOTEL_TOTAL_ROOMS, 65);
  assert.equal(GUEST_FLOOR, 8);
  assert.equal(GUEST_ROOM_COUNT, 11);
  assert.equal(REGISTERED_ROOM_COUNT, 54);
  assert.equal(hotelRoomAllocationOrder().length, 54);
  assert.ok(hotelRoomAllocationOrder().every((slot) => slot.floor !== GUEST_FLOOR));
  assert.equal(firstFreeRoomNumber([]).number, '402');
  assert.equal(firstFreeRoomNumber(['402']).number, '301');
  assert.equal(firstFreeRoomNumber(hotelRoomAllocationOrder().map((slot) => slot.number)), null);
  assert.equal(HOTEL_FLOORS.reduce((sum, floor) => sum + roomsOnFloor(floor), 0), 65);
});

test('standard levels have eleven rooms and Level 7 has ten', () => {
  for (const floor of HOTEL_FLOORS) {
    assert.equal(roomsOnFloor(floor), floor === HOUSEKEEPING_FLOOR ? 10 : 11);
    assert.equal(roomNumbersForFloor(floor).length, floor === HOUSEKEEPING_FLOOR ? 10 : 11);
  }
});

test('existing suite 402 keeps its number and floor', () => {
  assert.equal(roomNumberForSlot(4, 1), PLAYER_SUITE_NUMBER);
  assert.ok(roomNumbersForFloor(4).includes(PLAYER_SUITE_NUMBER));
});

test('Level 7 end slot is housekeeping, not a suite', () => {
  assert.equal(roomNumberForSlot(HOUSEKEEPING_FLOOR, 10), null);
  assert.equal(roomRangeLabel(HOUSEKEEPING_FLOOR), '701 – 710');
  assert.equal(roomRangeLabel(4), '401 – 411');
});
