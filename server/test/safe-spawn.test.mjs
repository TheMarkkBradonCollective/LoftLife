import test from 'node:test';
import assert from 'node:assert/strict';
import { findClearHotelSpawn, isHotelDoorBlocked } from '../../shared/safe-spawn.mjs';

test('the empty world has no door geometry to block a spawn', () => {
  assert.equal(isHotelDoorBlocked(0, 0), false);
  assert.equal(isHotelDoorBlocked(12.5, -8.2), false);
  assert.equal(isHotelDoorBlocked(Number.NaN, 0), true);
});

test('a finite pose is kept as the spawn point', () => {
  const clear = findClearHotelSpawn(3.4, -2.1);
  assert.deepEqual(clear, { x: 3.4, z: -2.1 });
});
