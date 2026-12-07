import test from 'node:test';
import assert from 'node:assert/strict';
import { stairDestination, stairPointsAt } from '../../shared/stairs.mjs';
import { levelByNumber } from '../../shared/hotel-architecture.mjs';

test('the stair chain reaches every level from the lobby to the rooftop', () => {
  let location = 'lobby';
  let floor = 1;
  const visited = [floor];
  for (let step = 0; step < 8; step += 1) {
    const next = stairDestination(location, floor, 'up');
    assert.ok(next, `an up flight exists from ${location} level ${floor}`);
    location = next.location;
    floor = next.floor;
    visited.push(floor);
  }
  assert.equal(location, 'rooftop');
  assert.deepEqual(visited, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('the stair chain returns from the rooftop to the lobby', () => {
  let location = 'rooftop';
  let floor = 9;
  const visited = [floor];
  for (let step = 0; step < 8; step += 1) {
    const next = stairDestination(location, floor, 'down');
    assert.ok(next, `a down flight exists from ${location} level ${floor}`);
    location = next.location;
    floor = next.floor;
    visited.push(floor);
  }
  assert.equal(location, 'lobby');
  assert.deepEqual(visited, [9, 8, 7, 6, 5, 4, 3, 2, 1]);
});

test('every stair landing sits inside the plate of the level it belongs to', () => {
  const plates = {
    lobby: levelByNumber(1).plate,
    casino: levelByNumber(2).plate,
    hallway: levelByNumber(4).plate,
    rooftop: levelByNumber(9).plate,
  };
  for (const [location, points] of Object.entries({
    lobby: stairPointsAt('lobby'),
    casino: stairPointsAt('casino'),
    hallway: stairPointsAt('hallway'),
    rooftop: stairPointsAt('rooftop'),
  })) {
    assert.ok(points.length > 0, `${location} has a stair landing`);
    const plate = plates[location];
    for (const point of points) {
      assert.ok(
        point.x > plate.x + 0.5 &&
          point.x < plate.x + plate.w - 0.5 &&
          point.z > plate.z + 0.5 &&
          point.z < plate.z + plate.d - 0.5,
        `${location} landing ${point.x},${point.z} is inside its plate`
      );
    }
  }
});

test('closed stair directions return null instead of a wrong destination', () => {
  assert.equal(stairDestination('lobby', 1, 'down'), null);
  assert.equal(stairDestination('rooftop', 9, 'up'), null);
  assert.equal(stairDestination('resort-wing', 1, 'up'), null);
});
