import test from 'node:test';
import assert from 'node:assert/strict';
import { CITY_LANDMARKS } from '../../shared/city-landmarks.mjs';
import { findClearHotelSpawn, isHotelDoorBlocked } from '../../shared/safe-spawn.mjs';

test('the hotel door frame is not a spawn point and the forecourt is', () => {
  const door = CITY_LANDMARKS.hotel;
  assert.equal(isHotelDoorBlocked(door.x, door.z), true);
  assert.equal(isHotelDoorBlocked(door.x + 1.2, door.z - 1.4), true);
  assert.equal(isHotelDoorBlocked(door.arrival.x, door.arrival.z), false);
});

test('a pose inside the door is moved onto open ground', () => {
  const door = CITY_LANDMARKS.hotel;
  const clear = findClearHotelSpawn(door.x + 0.4, door.z);
  assert.equal(isHotelDoorBlocked(clear.x, clear.z), false);
  assert.ok(Math.hypot(clear.x - door.x, clear.z - door.z) > 0.8);
});
