import test from 'node:test';
import assert from 'node:assert/strict';
import { findInteriorPath } from '../../shared/interior-pathfinding.mjs';
import { mkdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Physical doorway collision, two independent walkers.
 *
 * The client keeps collision honest locally: the hallway/lobby builders and
 * the suite walkability function are the same code the render loop calls, and
 * each player is an independent body with its own radius. The authority owns
 * door state, so this test drives the shared door records (setState) and then
 * moves two bodies step by step against the real geometry.
 *
 * The builders create 2D canvas textures, which need a tiny DOM shim in node.
 * Everything else is the shipping TypeScript, bundled once by esbuild.
 */

const ROOT = process.cwd();
const TMP = path.join(ROOT, '.tmp', `door-collision-bundle-${process.pid}`);
mkdirSync(path.join(ROOT, '.tmp'), { recursive: true });

function installCanvasShim() {
  const makeCtx = () =>
    new Proxy(
      { canvas: { width: 256, height: 256 } },
      {
        get(target, prop) {
          if (prop in target) return target[prop];
          if (prop === 'measureText') return () => ({ width: 12 });
          if (
            prop === 'createLinearGradient' ||
            prop === 'createRadialGradient' ||
            prop === 'createPattern'
          ) {
            return () => ({ addColorStop() {} });
          }
          if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
          return () => {};
        },
        set() {
          return true;
        },
      }
    );
  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') {
        return { width: 256, height: 256, getContext: () => makeCtx() };
      }
      return {};
    },
  };
  globalThis.window = {
    devicePixelRatio: 1,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.self = globalThis;
}

let api;

test.before(async () => {
  installCanvasShim();
  const { build } = await import('esbuild');
  const entry = path.join(TMP, 'entry.ts');
  const outfile = path.join(TMP, 'bundle.mjs');
  mkdirSync(TMP, { recursive: true });
  const source = [
    `export { buildHotelHallway, buildHotelLobby } from ${JSON.stringify(
      path.join(ROOT, 'src/game/hotelBuilder.ts')
    )};`,
    `export { isWorldPosWalkable } from ${JSON.stringify(
      path.join(ROOT, 'src/game/gridMath.ts')
    )};`,
    `export { doorsBlockPoint } from ${JSON.stringify(path.join(ROOT, 'src/game/doorRig.ts'))};`,
  ].join('\n');
  const { writeFileSync } = await import('node:fs');
  writeFileSync(entry, source);
  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    external: ['three'],
    logLevel: 'silent',
  });
  api = await import(pathToFileURL(outfile).href);
});

test.after(() => {
  rmSync(TMP, { recursive: true, force: true });
});

/** A body walking in a straight line, asking the client's walkability each step. */
function walk(start, direction, distance, isWalkable, step = 0.025) {
  let { x, z } = start;
  let travelled = 0;
  while (travelled < distance) {
    const nx = x + direction.x * step;
    const nz = z + direction.z * step;
    if (!isWalkable(nx, nz)) {
      return { x, z, travelled, blocked: true };
    }
    x = nx;
    z = nz;
    travelled += step;
  }
  return { x, z, travelled, blocked: false };
}

function hallwayOnFloor(floor, unlockedRooms = []) {
  const hallway = api.buildHotelHallway(4);
  hallway.setFloorState(floor, new Set(unlockedRooms), [], 'Walker', '201', floor, 4);
  return hallway;
}

test('two independent players are stopped by a closed suite door and pass when it opens', () => {
  const hallway = hallwayOnFloor(2, ['201']);
  const slot = hallway.doors.find((door) => door.roomNumber === '201');
  assert.ok(slot, 'suite 201 has a physical door');
  const entryId = 'suite-entry:201';
  slot.doorRig.setId(entryId);

  const north = slot.side === 'north';
  assert.equal(north, true, 'suite 201 is on the north corridor wall');
  const start = { x: slot.x, z: -3.0 };
  const into = { x: 0, z: -1 };

  // Closed: both bodies stay on the corridor side of the threshold.
  slot.doorRig.setState(false, false, true);
  const closed = [walk(start, into, 2.4, (x, z) => hallway.isWalkable(x, z)), walk(start, into, 2.4, (x, z) => hallway.isWalkable(x, z))];
  for (const [index, result] of closed.entries()) {
    assert.equal(result.blocked, true, `player ${index + 1} was stopped`);
    assert.ok(result.z > -3.7, `player ${index + 1} stayed outside the closed leaf (z=${result.z.toFixed(3)})`);
  }

  // Lock and close: still solid for both.
  slot.doorRig.setState(false, true, true);
  for (const [index] of closed.entries()) {
    const result = walk(start, into, 2.4, (x, z) => hallway.isWalkable(x, z));
    assert.equal(result.blocked, true, `player ${index + 1} was stopped by the locked leaf`);
    assert.ok(result.z > -3.7, `player ${index + 1} could not cross the locked door`);
  }

  // Open: the same two bodies walk through the doorway.
  slot.doorRig.setState(true, false, true);
  const opened = [walk(start, into, 2.4, (x, z) => hallway.isWalkable(x, z)), walk(start, into, 2.4, (x, z) => hallway.isWalkable(x, z))];
  for (const [index, result] of opened.entries()) {
    // The far side of the doorway is the suite wall, so the body may stop
    // there; crossing the threshold is what the open leaf permits.
    assert.ok(result.z < -4.0, `player ${index + 1} crossed the threshold (z=${result.z.toFixed(3)})`);
  }

  // Closing it again restores collision without a reload.
  slot.doorRig.setState(false, false, true);
  const reclosed = walk(start, into, 2.4, (x, z) => hallway.isWalkable(x, z));
  assert.equal(reclosed.blocked, true);
  assert.ok(reclosed.z > -3.7, 'the closed leaf is solid again after reopening');
});

test('closed leaves block the whole opening; an open leaf only clears its own doorway', () => {
  const hallway = hallwayOnFloor(2);
  const slot = hallway.doors.find((door) => door.roomNumber === '203');
  assert.ok(slot);
  const rigs = hallway.interactiveDoors;

  // The door plane is the corridor wall; offset points along it are wall, not doorway.
  slot.doorRig.setState(false, false, true);
  const offsetX = slot.x + 1.1;
  assert.equal(
    api.doorsBlockPoint(rigs, offsetX, -4.2, 0.28),
    false,
    'a point beyond the leaf width is not the leaf'
  );
  assert.equal(
    api.doorsBlockPoint(rigs, slot.x, -4.2, 0.28),
    true,
    'the closed leaf blocks its own threshold'
  );

  slot.doorRig.setState(true, false, true);
  assert.equal(
    api.doorsBlockPoint(rigs, slot.x, -4.2, 0.28),
    false,
    'the open leaf clears its threshold'
  );
});

test('rotated south and end doors use their world rotation for collision', () => {
  const hallway = hallwayOnFloor(2);
  const south = hallway.doors.find((door) => door.side === 'south');
  const end = hallway.doors.find((door) => door.side === 'end');
  assert.ok(south && end, 'floor has south and end doors');

  south.doorRig.setState(false, false, true);
  assert.equal(
    api.doorsBlockPoint([south.doorRig], south.x, 4.2, 0.28),
    true,
    'south leaf blocks across its rotated plane, not in world X'
  );
  assert.equal(
    api.doorsBlockPoint([south.doorRig], south.x + 1.4, 4.2, 0.28),
    false,
    'points along the south wall beyond the leaf stay open'
  );
  south.doorRig.setState(true, false, true);
  assert.equal(api.doorsBlockPoint([south.doorRig], south.x, 4.2, 0.28), false);

  end.doorRig.setState(false, false, true);
  assert.equal(
    api.doorsBlockPoint([end.doorRig], 11.96, 0, 0.28),
    true,
    'end leaf blocks along the east end wall'
  );
  end.doorRig.setState(true, false, true);
  assert.equal(api.doorsBlockPoint([end.doorRig], 11.96, 0, 0.28), false);
});

test('suite entry and bathroom doors collide in the suite with two bodies', () => {
  const items = [];
  const suiteDoor = { x: -6.2, z: 5.0 };
  const into = { x: -1, z: 0 };
  const suiteWalk = (open, bathOpen) => (x, z) =>
    api.isWorldPosWalkable(x, z, items, 0.25, open, bathOpen);

  const closed = [walk(suiteDoor, into, 1.6, suiteWalk(false, true)), walk(suiteDoor, into, 1.6, suiteWalk(false, true))];
  for (const result of closed) {
    assert.equal(result.blocked, true);
    assert.ok(result.x > -6.85, `blocked inside the suite (x=${result.x.toFixed(3)})`);
  }
  const open = [walk(suiteDoor, into, 1.6, suiteWalk(true, true)), walk(suiteDoor, into, 1.6, suiteWalk(true, true))];
  for (const result of open) {
    assert.ok(result.x < -6.9, `crossed an open suite entry (x=${result.x.toFixed(3)})`);
  }

  const bathStart = { x: 5.05, z: -2.3 };
  const bathInto = { x: 0, z: -1 };
  const bathWalk = (bathOpen) => (x, z) => api.isWorldPosWalkable(x, z, items, 0.25, true, bathOpen);
  const bathClosed = [walk(bathStart, bathInto, 2.0, bathWalk(false)), walk(bathStart, bathInto, 2.0, bathWalk(false))];
  for (const result of bathClosed) {
    assert.equal(result.blocked, true);
    assert.ok(result.z > -2.95, `bathroom leaf held both players out (z=${result.z.toFixed(3)})`);
  }
  const bathOpen = [walk(bathStart, bathInto, 2.0, bathWalk(true)), walk(bathStart, bathInto, 2.0, bathWalk(true))];
  for (const result of bathOpen) {
    assert.ok(result.z < -3.4, `both players entered the bathroom (z=${result.z.toFixed(3)})`);
  }
});

test('the lobby restroom door is solid closed and passable open', () => {
  const lobby = api.buildHotelLobby(4);
  const door = lobby.interactiveDoors.find((rig) => rig.id === 'lobby:restrooms');
  assert.ok(door, 'the lobby restroom has a physical door');
  // The restroom is the north-east corner room (x 19.15-23.55, z 12.9-15.55)
  // with its leaf on the west wall at x=19.14. Stand on the clear lounge
  // run-up at x=18.0, z=14.225 and walk east through the threshold.
  const start = { x: 18.0, z: 14.225 };
  const east = { x: 1, z: 0 };

  door.setState(false, false, true);
  const closed = [walk(start, east, 2.0, (x, z) => lobby.isWalkable(x, z)), walk(start, east, 2.0, (x, z) => lobby.isWalkable(x, z))];
  for (const result of closed) {
    assert.equal(result.blocked, true);
    assert.ok(result.x < 19.0, `restroom leaf held both players out (x=${result.x.toFixed(3)})`);
  }

  door.setState(true, false, true);
  const opened = [walk(start, east, 2.0, (x, z) => lobby.isWalkable(x, z)), walk(start, east, 2.0, (x, z) => lobby.isWalkable(x, z))];
  for (const result of opened) {
    assert.ok(result.x > 19.5, `both players entered the open restroom (x=${result.x.toFixed(3)})`);
  }
});

test('every one of the elevator-floor suite doors is solid while closed', () => {
  for (const floor of [2, 3, 4, 5, 6, 7]) {
    const hallway = hallwayOnFloor(floor);
    for (const slot of hallway.doors) {
      if (slot.kind !== 'suite') continue;
      slot.doorRig.setState(false, false, true);
      const probe =
        slot.side === 'north'
          ? { x: slot.x, z: -4.2 }
          : slot.side === 'south'
            ? { x: slot.x, z: 4.2 }
            : { x: 11.96, z: 0 };
      assert.equal(
        api.doorsBlockPoint([slot.doorRig], probe.x, probe.z, 0.28),
        true,
        `floor ${floor} ${slot.roomNumber} closed leaf blocks its threshold`
      );
    }
  }
});


function assertRouteStaysWalkable(start, path, isWalkable, label) {
  assert.ok(path.length > 0, `${label}: route exists`);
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
      assert.equal(moved, true, `${label}: runtime axis movement can follow every waypoint`);
    }
    assert.ok(guard < 1200, `${label}: waypoint reached`);
    current = { ...target };
  }
}

test('lobby door approaches route around furniture to every amenity and restroom', () => {
  const lobby = api.buildHotelLobby(4);
  const start = { x: 0, z: 0 };
  for (const rig of lobby.interactiveDoors) {
    rig.setState(false, false, true);
    const path = findInteriorPath(
      start,
      { x: rig.interaction.x, z: rig.interaction.z },
      (x, z) => lobby.isWalkable(x, z)
    );
    assertRouteStaysWalkable(start, path, lobby.isWalkable, rig.id);
    const end = path.at(-1);
    assert.ok(
      Math.hypot(end.x - rig.interaction.x, end.z - rig.interaction.z) <= 2.4,
      `${rig.id}: route ends beside its interaction point`
    );
  }
});

test('hallway door approaches route from the elevator to every suite door', () => {
  const hallway = hallwayOnFloor(2, ['201']);
  const start = { x: -11.3, z: 0 };
  for (const slot of hallway.doors) {
    slot.doorRig.setState(false, false, true);
    const target = slot.doorRig.interaction;
    const path = findInteriorPath(
      start,
      { x: target.x, z: target.z },
      (x, z) => hallway.isWalkable(x, z)
    );
    assertRouteStaysWalkable(start, path, hallway.isWalkable, slot.doorId);
  }
});


test('lobby entrance and elevator approaches use their real builder-owned coordinates', () => {
  const lobby = api.buildHotelLobby(4);
  const start = { x: 0, z: 0 };
  for (const [label, target] of [
    ['main entrance', lobby.streetDoorPos],
    ['lobby elevator bank', lobby.elevatorPos],
  ]) {
    const path = findInteriorPath(start, target, (x, z) => lobby.isWalkable(x, z));
    assertRouteStaysWalkable(start, path, lobby.isWalkable, label);
    const end = path.at(-1);
    assert.ok(Math.hypot(end.x - target.x, end.z - target.z) <= 2.4, `${label}: arrives at the real approach point`);
  }
});

test('hallway elevator approach is reachable through hallway collision', () => {
  const hallway = hallwayOnFloor(2);
  const start = { x: 0, z: 0 };
  const target = hallway.elevatorPos;
  const path = findInteriorPath(start, target, (x, z) => hallway.isWalkable(x, z));
  assertRouteStaysWalkable(start, path, hallway.isWalkable, 'hallway elevator');
});
