import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOTEL_FLOORS,
  HOTEL_TOTAL_ROOMS,
  GUEST_ROOM_COUNT,
  GUEST_RESERVE_ROOMS,
  HOUSEKEEPING_FLOOR,
  MAX_GUEST_ROOMS,
  PLAYER_SUITE_NUMBER,
  ROOM_SLOTS_PER_FLOOR,
  isGuestReserveRoom,
  roomNumberForSlot,
  roomNumbersForFloor,
  roomRangeLabel,
  roomsOnFloor,
  hotelRoomAllocationOrder,
  firstFreeRoomNumber,
  guestRoomAllocationOrder,
  firstFreeGuestRoom,
} from '../../shared/hotel-layout.mjs';

test('hotel has eleven levels and all 305 suites can be resident homes', () => {
  assert.equal(HOTEL_FLOORS.length, 7, 'seven residential levels between the casino and the Roof');
  assert.equal(HOTEL_TOTAL_ROOMS, 305);
  assert.equal(GUEST_ROOM_COUNT, 24);
  assert.equal(MAX_GUEST_ROOMS, 24);
  assert.equal(GUEST_RESERVE_ROOMS.length, 24);
  // Residents never receive a designated guest room.
  assert.equal(hotelRoomAllocationOrder().length, HOTEL_TOTAL_ROOMS - MAX_GUEST_ROOMS);
  assert.ok(hotelRoomAllocationOrder().every((slot) => !isGuestReserveRoom(slot.number)));
  assert.equal(firstFreeRoomNumber([]).number, '402');
  assert.equal(firstFreeRoomNumber(['402']).number, '301');
  assert.equal(firstFreeRoomNumber(hotelRoomAllocationOrder().map((slot) => slot.number)), null);
  assert.equal(HOTEL_FLOORS.reduce((sum, floor) => sum + roomsOnFloor(floor), 0), HOTEL_TOTAL_ROOMS);
  // Standard floors hold 47 suites around the loop; L7 trades one for
  // housekeeping and L9 is the 24-key Sky Residences collection.
  for (const floor of HOTEL_FLOORS) {
    assert.ok(roomsOnFloor(floor) >= 24, `floor ${floor} holds a full suite ring`);
    assert.ok(roomsOnFloor(floor) <= ROOM_SLOTS_PER_FLOOR);
  }
});

test('guest suites are the designated Garden Row reserve across Levels 4 and 3', () => {
  const order = guestRoomAllocationOrder();
  assert.equal(order.length, MAX_GUEST_ROOMS, 'the reserve is exactly the guest capacity');
  assert.deepEqual(
    [...new Set(order.map((slot) => slot.number))].sort(),
    [...GUEST_RESERVE_ROOMS].sort()
  );
  assert.ok(order.every((slot) => isGuestReserveRoom(slot.number)));
  assert.equal(new Set(order.map((slot) => slot.number)).size, MAX_GUEST_ROOMS);
  assert.deepEqual([...new Set(order.map((slot) => slot.floor))].sort(), [3, 4]);
  assert.equal(order[0].number, '447', 'Level 4 Garden Row, closest to the pool, is handed out first');
  assert.equal(firstFreeGuestRoom([]).number, order[0].number);
  assert.equal(firstFreeGuestRoom([order[0].number]).number, order[1].number);
  assert.equal(firstFreeGuestRoom(order.map((slot) => slot.number)), null);
  // A room occupied by a resident is skipped exactly like a live guest room.
  assert.notEqual(firstFreeGuestRoom([order[0].number]).number, order[0].number);
  // The reserve never overlaps the resident allocation order.
  const residentNumbers = new Set(hotelRoomAllocationOrder().map((slot) => slot.number));
  assert.ok(order.every((slot) => !residentNumbers.has(slot.number)));
});

test('standard levels have forty-seven rooms, Level 7 forty-six and Level 9 twenty-four', () => {
  for (const floor of HOTEL_FLOORS) {
    const expected = floor === 9 ? 24 : floor === HOUSEKEEPING_FLOOR ? 46 : 47;
    assert.equal(roomsOnFloor(floor), expected, `level ${floor} suite count`);
    assert.equal(roomNumbersForFloor(floor).length, expected);
    assert.equal(roomNumbersForFloor(floor)[0], `${floor}01`);
  }
});

test('existing suite 402 keeps its number and floor', () => {
  assert.equal(roomNumberForSlot(4, 1), PLAYER_SUITE_NUMBER);
  assert.ok(roomNumbersForFloor(4).includes(PLAYER_SUITE_NUMBER));
  // Every original 301-311 style number survives on its original floor. The
  // single exception is 711: the Level 7 central end slot is the housekeeping
  // store, exactly as the previous ten-suite arrangement used it.
  for (let floor = 3; floor <= 8; floor += 1) {
    for (let unit = 1; unit <= 11; unit += 1) {
      const number = `${floor}${String(unit).padStart(2, '0')}`;
      if (number === '711') continue;
      assert.ok(roomNumbersForFloor(floor).includes(number), `${number} still exists`);
    }
  }
  assert.equal(roomNumberForSlot(7, 10), null, 'the Level 7 end slot is housekeeping');
  assert.equal(roomNumberForSlot(7, 9), '710');
});

test('Level 7 end slot is housekeeping, not a suite', () => {
  assert.equal(roomNumberForSlot(HOUSEKEEPING_FLOOR, 10), null);
  assert.equal(roomRangeLabel(HOUSEKEEPING_FLOOR), '701 – 747');
  assert.ok(!roomNumbersForFloor(HOUSEKEEPING_FLOOR).includes('711'));
  assert.ok(roomNumbersForFloor(HOUSEKEEPING_FLOOR).includes('712'));
  assert.equal(roomRangeLabel(4), '401 – 447');
});
