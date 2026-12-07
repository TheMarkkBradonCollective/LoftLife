import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOTEL_FLOORS,
  HOTEL_TOTAL_ROOMS,
  GUEST_ROOM_COUNT,
  HOUSEKEEPING_FLOOR,
  MAX_GUEST_ROOMS,
  PLAYER_SUITE_NUMBER,
  roomNumberForSlot,
  roomNumbersForFloor,
  roomRangeLabel,
  roomsOnFloor,
  hotelRoomAllocationOrder,
  firstFreeRoomNumber,
  guestRoomAllocationOrder,
  firstFreeGuestRoom,
} from '../../shared/hotel-layout.mjs';

test('hotel has nine levels and all 65 suites can be resident homes', () => {
  assert.equal(HOTEL_FLOORS.length, 6, 'six residential levels between the casino and the rooftop');
  assert.equal(HOTEL_TOTAL_ROOMS, 65);
  assert.equal(GUEST_ROOM_COUNT, 11);
  assert.equal(MAX_GUEST_ROOMS, 11);
  assert.equal(hotelRoomAllocationOrder().length, 65);
  assert.equal(firstFreeRoomNumber([]).number, '402');
  assert.equal(firstFreeRoomNumber(['402']).number, '301');
  assert.equal(firstFreeRoomNumber(hotelRoomAllocationOrder().map((slot) => slot.number)), null);
  assert.equal(HOTEL_FLOORS.reduce((sum, floor) => sum + roomsOnFloor(floor), 0), 65);
});

test('guest suites are borrowed across every residential floor, never one floor', () => {
  const order = guestRoomAllocationOrder();
  assert.equal(order.length, 65, 'every unowned suite can host a guest');
  const firstEleven = order.slice(0, MAX_GUEST_ROOMS);
  assert.equal(new Set(firstEleven.map((slot) => slot.number)).size, MAX_GUEST_ROOMS);
  assert.equal(new Set(firstEleven.map((slot) => slot.floor)).size, 6, 'all six residential floors are used');
  assert.equal(firstFreeGuestRoom([]).number, order[0].number);
  assert.equal(firstFreeGuestRoom([order[0].number]).number, order[1].number);
  assert.equal(firstFreeGuestRoom(order.map((slot) => slot.number)), null);
  // A room owned by a resident is skipped exactly like a live guest room.
  assert.notEqual(firstFreeGuestRoom([order[0].number]).number, order[0].number);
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
