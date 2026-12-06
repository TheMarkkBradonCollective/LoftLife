import test from 'node:test';
import assert from 'node:assert/strict';
import { findInteriorPath } from '../../shared/interior-pathfinding.mjs';

function followsPath(start, path, isWalkable) {
  let current = start;
  for (const next of path) {
    const distance = Math.hypot(next.x - current.x, next.z - current.z);
    const steps = Math.max(1, Math.ceil(distance / 0.1));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      assert.equal(
        isWalkable(current.x + (next.x - current.x) * t, current.z + (next.z - current.z) * t),
        true,
        'every segment of the route stays walkable'
      );
    }
    current = next;
  }
}

test('routes around a furniture wall instead of walking straight into it', () => {
  const blocked = (x, z) => x >= 3.8 && x <= 5.2 && z >= 1 && z <= 8.8;
  const walkable = (x, z) => x >= 0.3 && x <= 9.7 && z >= 0.3 && z <= 9.7 && !blocked(x, z);
  const start = { x: 2, z: 5 };
  const goal = { x: 8, z: 5 };
  const path = findInteriorPath(start, goal, walkable);
  assert.ok(path.length > 1, 'the obstacle forces a multi-waypoint route');
  followsPath(start, path, walkable);
  const end = path.at(-1);
  assert.ok(Math.hypot(end.x - goal.x, end.z - goal.z) <= 0.4);
});

test('snaps a blocked door interaction point to the nearest safe standing cell', () => {
  const walkable = (x, z) => x >= 0 && x <= 10 && z >= 0 && z <= 10 && !(x >= 7.4 && x <= 8.6 && z >= 4.2 && z <= 5.8);
  const start = { x: 2, z: 5 };
  const blockedDoorPoint = { x: 8, z: 5 };
  const path = findInteriorPath(start, blockedDoorPoint, walkable);
  assert.ok(path.length > 0);
  followsPath(start, path, walkable);
  const end = path.at(-1);
  assert.ok(Math.hypot(end.x - blockedDoorPoint.x, end.z - blockedDoorPoint.z) <= 2.4);
});

test('returns no route when the door is completely unreachable', () => {
  const walkable = (x, z) => x >= 0 && x <= 10 && z >= 0 && z <= 10 && x < 4.8;
  const path = findInteriorPath({ x: 2, z: 5 }, { x: 8, z: 5 }, walkable, { snapRadius: 1.2 });
  assert.deepEqual(path, []);
});

test('returns an empty path when already at the interaction point', () => {
  assert.deepEqual(
    findInteriorPath({ x: 2, z: 2 }, { x: 2, z: 2 }, () => true),
    []
  );
});
