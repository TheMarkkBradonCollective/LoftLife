import assert from 'node:assert/strict';
import test from 'node:test';
import { LOCAL_CHAT_RANGES, isSameScene, normalizedFloor, sameLocationBucket } from '../../shared/presence.mjs';

test('presence: the same city scene is shared and transit stays in the city', () => {
  assert.equal(isSameScene({ location: 'world', floor: 1 }, { location: 'world', floor: 1 }), true);
  assert.equal(isSameScene({ location: 'world' }, { location: 'world', floor: 1 }), true);
  assert.equal(isSameScene({ location: 'world', floor: 1 }, { location: 'transit', floor: 1 }), true);
  assert.equal(isSameScene({ location: 'transit', floor: 1 }, { location: 'lobby', floor: 1 }), false);
});

test('presence: different building floors are different scenes even when local coordinates repeat', () => {
  assert.equal(
    isSameScene({ location: 'hallway', floor: 5 }, { location: 'hallway', floor: 5 }),
    true
  );
  assert.equal(
    isSameScene({ location: 'hallway', floor: 5 }, { location: 'hallway', floor: 6 }),
    false
  );
  assert.equal(
    isSameScene({ location: 'resident_room', floor: 3, room: '301' }, { location: 'resident_room', floor: 5, room: '501' }),
    false
  );
});

test('presence: suites only share a scene with the same numbered room', () => {
  assert.equal(
    isSameScene({ location: 'room', floor: 5, room: '501' }, { location: 'room', floor: 5, room: '501' }),
    true
  );
  assert.equal(
    isSameScene({ location: 'room', floor: 5, room: '501' }, { location: 'room', floor: 5, room: '502' }),
    false
  );
  assert.equal(
    isSameScene({ location: 'room', floor: 5, room: null }, { location: 'room', floor: 5, room: null }),
    false
  );
  assert.equal(
    isSameScene({ location: 'room', floor: 5, room: '501' }, { location: 'hallway', floor: 5 }),
    false
  );
});

test('presence: floors clamp to the ten-level building and default to the lobby', () => {
  assert.equal(normalizedFloor(undefined), 1);
  // B1 is a real floor below the lobby; the marketplace must not be merged
  // into L1 presence or miss its shell.
  assert.equal(normalizedFloor(0), 0);
  assert.equal(normalizedFloor(-3), 0);
  assert.equal(normalizedFloor('7'), 7);
  assert.equal(normalizedFloor(42), 9);
  assert.deepEqual(LOCAL_CHAT_RANGES, { whisper: 4, say: 14, shout: 35 });
});


test('presence: unnumbered foundation-room occupants share one capacity bucket', () => {
  assert.equal(
    sameLocationBucket({ location: 'room', floor: 1, room: null }, { location: 'room', floor: 1, room: null }),
    true
  );
  assert.equal(
    sameLocationBucket({ location: 'room', floor: 1, room: null }, { location: 'room', floor: 2, room: null }),
    false
  );
  assert.equal(
    sameLocationBucket({ location: 'room', floor: 1, room: '101' }, { location: 'room', floor: 1, room: '102' }),
    false
  );
  assert.equal(
    sameLocationBucket({ location: 'room', floor: 1, shell: 'a' }, { location: 'room', floor: 1, shell: 'b' }),
    false
  );
});
