import test from 'node:test';
import assert from 'node:assert/strict';
import { findInteriorPath } from '../../shared/interior-pathfinding.mjs';

function followsPath(start, path, isWalkable) {
  let current = { ...start };
  for (const target of path) {
    let guard = 0;
    while (Math.hypot(target.x - current.x, target.z - current.z) > 0.11 && guard++ < 1200) {
      const dx = target.x - current.x;
      const dz = target.z - current.z;
      const distance = Math.hypot(dx, dz);
      const step = Math.min(0.1, distance);
      const nextX = current.x + (dx / distance) * step;
      const nextZ = current.z + (dz / distance) * step;
      let moved = false;
      if (isWalkable(nextX, current.z)) {
        current.x = nextX;
        moved = true;
      }
      if (isWalkable(current.x, nextZ)) {
        current.z = nextZ;
        moved = true;
      }
      assert.equal(moved, true, 'the live axis-based movement can follow the route');
    }
    assert.ok(guard < 1200, 'the route reaches each waypoint');
    current = { ...target };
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
