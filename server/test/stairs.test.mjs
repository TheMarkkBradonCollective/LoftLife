import test from 'node:test';
import assert from 'node:assert/strict';
import { stairDestination, stairPointsAt } from '../../shared/stairs.mjs';
import { levelByNumber, levelPlates, levelSpaces } from '../../shared/hotel-architecture.mjs';

test('the stair chain reaches Level 8 from the lobby, and stops there', () => {
  let location = 'lobby';
  let floor = 1;
  const visited = [floor];
  for (let step = 0; step < 7; step += 1) {
    const next = stairDestination(location, floor, 'up');
    assert.ok(next, `an up flight exists from ${location} level ${floor}`);
    location = next.location;
    floor = next.floor;
    visited.push(floor);
  }
  assert.equal(location, 'hallway');
  assert.deepEqual(visited, [1, 2, 3, 4, 5, 6, 7, 8]);
  // The Roof is Bank A only: the residential stair has no top flight.
  assert.equal(stairDestination('hallway', 8, 'up'), null);
});

test('the stair chain returns from Level 8 to the lobby', () => {
  let location = 'hallway';
  let floor = 8;
  const visited = [floor];
  for (let step = 0; step < 7; step += 1) {
    const next = stairDestination(location, floor, 'down');
    assert.ok(next, `a down flight exists from ${location} level ${floor}`);
    location = next.location;
    floor = next.floor;
    visited.push(floor);
  }
  assert.equal(location, 'lobby');
  assert.deepEqual(visited, [8, 7, 6, 5, 4, 3, 2, 1]);
});

test('the marketplace is one flight below the lobby and back up again', () => {
  assert.deepEqual(stairDestination('lobby', 1, 'down'), {
    location: 'marketplace',
    floor: 0,
    label: 'The Marketplace (B1)',
  });
  assert.deepEqual(stairDestination('marketplace', 0, 'up'), {
    location: 'lobby',
    floor: 1,
    label: 'Grand Lobby',
  });
  // The basement is the bottom of the chain: there is nothing below it.
  assert.equal(stairDestination('marketplace', 0, 'down'), null);
  // The marketplace has no direct stair to the casino; the lobby is the node.
  assert.equal(stairDestination('marketplace', 0, 'up').location, 'lobby');
});

test('every stair landing sits inside a plate of the level it belongs to', () => {
  const levels = {
    marketplace: levelByNumber(0),
    lobby: levelByNumber(1),
    casino: levelByNumber(2),
    hallway: levelByNumber(4),
  };
  for (const [location, level] of Object.entries(levels)) {
    const points = stairPointsAt(location);
    assert.ok(points.length > 0, `${location} has a stair landing`);
    const plates = levelPlates(level);
    assert.ok(plates.length > 0, `${location} level has plates`);
    for (const point of points) {
      const onPlate = plates.some(
        (plate) =>
          point.x >= plate.x - 0.01 &&
          point.x <= plate.x + plate.w + 0.01 &&
          point.z >= plate.z - 0.01 &&
          point.z <= plate.z + plate.d + 0.01
      );
      assert.ok(
        onPlate,
        `${location} landing ${point.x},${point.z} is inside a plate of level ${level.label}`
      );
    }
  }
});

test('a residential stair landing is inside the gallery it opens onto', () => {
  const level = levelByNumber(5);
  const galleries = levelSpaces(level).filter((space) => space.kind === 'circulation');
  for (const point of stairPointsAt('hallway')) {
    assert.ok(
      galleries.some(
        (gallery) =>
          point.x >= gallery.rect.x &&
          point.x <= gallery.rect.x + gallery.rect.w &&
          point.z >= gallery.rect.z &&
          point.z <= gallery.rect.z + gallery.rect.d
      ),
      `hallway landing ${point.x},${point.z} opens onto a gallery, not into a suite`
    );
  }
});

test('closed stair directions return null instead of a wrong destination', () => {
  assert.equal(stairDestination('resort-wing', 1, 'up'), null);
  assert.equal(stairDestination('lobby', 1, 'sideways'), null);
  // The Roof is Bank A only: no stair landing and no stair destination.
  assert.deepEqual(stairPointsAt('rooftop'), []);
  assert.equal(stairDestination('rooftop', 9, 'down'), null);
  assert.equal(stairDestination('hallway', 3, 'down').location, 'casino');
  assert.equal(stairDestination('casino', 2, 'down').location, 'lobby');
});
