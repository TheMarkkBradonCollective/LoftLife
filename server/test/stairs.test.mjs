import test from 'node:test';
import assert from 'node:assert/strict';
import { STAIR_POINTS, stairDestination, stairPointsAt } from '../../shared/stairs.mjs';
import { CORES, LEVEL_ROOFTOP } from '../../shared/resort-architecture.mjs';

test('the approved plan has no stairs: no landing and no flight', () => {
  for (const location of Object.keys(STAIR_POINTS)) {
    assert.deepEqual(stairPointsAt(location), [], `${location} has no stair landing`);
  }
  for (const location of ['lobby', 'marketplace', 'casino', 'hallway', 'rooftop', 'resort-wing']) {
    for (const floor of [0, 1, 2, 3, 4, 8, 9, LEVEL_ROOFTOP]) {
      assert.equal(stairDestination(location, floor, 'up'), null, `${location} ${floor} up`);
      assert.equal(stairDestination(location, floor, 'down'), null, `${location} ${floor} down`);
    }
  }
});

test('every stair core is retired and serves no level', () => {
  const stairs = Object.values(CORES).filter((core) => core.kind === 'stair');
  assert.ok(stairs.length > 0, 'the building keeps its static stair cores');
  for (const stair of stairs) {
    assert.deepEqual(stair.serves, [], `${stair.id} must not serve a level`);
    assert.equal(stair.retired, true, `${stair.id} is retired`);
  }
});

test('the Roof is reached by Bank A only, never by a stair', () => {
  const bankA = CORES['lift-bank-a'];
  assert.ok(bankA.serves.includes(LEVEL_ROOFTOP), 'Bank A reaches the Roof');
  for (const core of Object.values(CORES)) {
    if (core.id === 'lift-bank-a') continue;
    assert.equal(core.serves.includes(LEVEL_ROOFTOP), false, `${core.id} must not reach the Roof`);
  }
  assert.deepEqual(stairPointsAt('rooftop'), []);

  assert.deepEqual(stairDestination('lobby', 1, 'sideways'), null);
  assert.deepEqual(stairDestination('resort-wing', 1, 'up'), null);
});
