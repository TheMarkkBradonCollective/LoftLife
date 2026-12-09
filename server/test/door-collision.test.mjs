import test from 'node:test';
import assert from 'node:assert/strict';
import { findInteriorPath } from '../../shared/interior-pathfinding.mjs';
import { resolveDoorApproach } from '../../shared/door-interaction.mjs';
import { doorLeafCenter } from '../../shared/hotel-door-geometry.mjs';
import { doorInteractionPoints } from '../../shared/doors.mjs';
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
    `export { buildMeridianGallery, buildMeridianLobby } from ${JSON.stringify(
      path.join(ROOT, 'src/game/resort/resortBuilding.ts')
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
  const hallway = api.buildMeridianGallery();
  hallway.setFloorState(floor, new Set(unlockedRooms), [], 'Walker', '301', floor, 4);
  return hallway;
}

/**
 * A walkable point inside the gallery a door belongs to. The residential floor
 * is four galleries (central, west, east, rear), each with its own corridor.
 */
function wingStart(slot) {
  if (slot.side === 'west' || slot.side === 'east') return { x: -30, z: -20 };
  if (slot.x < -40) return { x: -64, z: 0 };
  if (slot.x > 40) return { x: 64, z: 0 };
  return { x: -9.2, z: 0 };
}

/** A point on the leaf's own plane, at the centre of the door. */
function leafProbe(slot) {
  return { x: slot.x, z: slot.z };
}

test('two independent players are stopped by a closed suite door and pass when it opens', () => {
  const hallway = hallwayOnFloor(3, ['301']);
  const slot = hallway.doors.find((door) => door.roomNumber === '301');
  assert.ok(slot, 'suite 301 has a physical door');
  assert.equal(slot.side, 'north', 'suite 301 is on the north wall of the central gallery');
  assert.equal(slot.z, -4.2, 'its leaf sits in the corridor wall');

  const start = { x: slot.x, z: -2.0 };
  const into = { x: 0, z: -1 };
  const isWalkable = (x, z) => hallway.isWalkable(x, z);

  // Closed: both bodies are stopped at the corridor edge, short of the leaf.
  slot.doorRig.setState(false, false, true);
  for (const index of [0, 1]) {
    const result = walk(start, into, 2.4, isWalkable);
    assert.equal(result.blocked, true, `player ${index + 1} was stopped`);
    assert.ok(result.z > slot.z, `player ${index + 1} stayed outside the closed leaf (z=${result.z.toFixed(3)})`);
    assert.equal(
      api.doorsBlockPoint([slot.doorRig], slot.x, slot.z, 0.28),
      true,
      `player ${index + 1}: the closed leaf is solid`
    );
  }

  // Locked and closed: still solid for both.
  slot.doorRig.setState(false, true, true);
  for (const index of [0, 1]) {
    const result = walk(start, into, 2.4, isWalkable);
    assert.equal(result.blocked, true, `player ${index + 1} was stopped by the locked leaf`);
  }

  // Open: the leaf clears its threshold. A residential suite is its own room
  // scene, so crossing it is a door transition, not a walkable hole in the
  // corridor slab; both players reach the approach and can use the leaf.
  slot.doorRig.setState(true, false, true);
  assert.equal(
    api.doorsBlockPoint([slot.doorRig], slot.x, slot.z, 0.28),
    false,
    'the open leaf no longer blocks the threshold'
  );
  for (const index of [0, 1]) {
    const approach = resolveDoorApproach({
      doorId: slot.doorId,
      player: start,
      isWalkable,
      center: { x: slot.x, z: slot.z },
      range: 3.2,
    });
    assert.ok(approach, `player ${index + 1}: an open-door approach exists`);
    assert.equal(isWalkable(approach.x, approach.z), true, `player ${index + 1}: stands on the corridor side`);
  }

  // Closing it again restores collision without a reload.
  slot.doorRig.setState(false, false, true);
  assert.equal(api.doorsBlockPoint([slot.doorRig], slot.x, slot.z, 0.28), true, 'the leaf is solid again');
});

test('closed leaves block the whole opening; an open leaf only clears its own doorway', () => {
  const hallway = hallwayOnFloor(3);
  const slot = hallway.doors.find((door) => door.roomNumber === '303');
  assert.ok(slot);
  const rigs = hallway.interactiveDoors;

  // The door plane is the corridor wall; offset points along it are wall, not doorway.
  slot.doorRig.setState(false, false, true);
  const offsetX = slot.x + 1.1;
  assert.equal(
    api.doorsBlockPoint(rigs, offsetX, slot.z, 0.28),
    false,
    'a point beyond the leaf width is not the leaf'
  );
  assert.equal(
    api.doorsBlockPoint(rigs, slot.x, slot.z, 0.28),
    true,
    'the closed leaf blocks its own threshold'
  );

  slot.doorRig.setState(true, false, true);
  assert.equal(
    api.doorsBlockPoint(rigs, slot.x, slot.z, 0.28),
    false,
    'the open leaf clears its threshold'
  );
});

test('rotated south and end doors use their world rotation for collision', () => {
  const hallway = hallwayOnFloor(3);
  const south = hallway.doors.find((door) => door.side === 'south');
  const end = hallway.doors.find((door) => door.side === 'end');
  assert.ok(south && end, 'floor has south and end doors');

  south.doorRig.setState(false, false, true);
  assert.equal(
    api.doorsBlockPoint([south.doorRig], south.x, south.z, 0.28),
    true,
    'south leaf blocks across its rotated plane, not in world X'
  );
  assert.equal(
    api.doorsBlockPoint([south.doorRig], south.x + 1.4, south.z, 0.28),
    false,
    'points along the south wall beyond the leaf stay open'
  );
  south.doorRig.setState(true, false, true);
  assert.equal(api.doorsBlockPoint([south.doorRig], south.x, south.z, 0.28), false);

  end.doorRig.setState(false, false, true);
  assert.equal(
    api.doorsBlockPoint([end.doorRig], end.x, end.z, 0.28),
    true,
    'end leaf blocks along the east end wall'
  );
  end.doorRig.setState(true, false, true);
  assert.equal(api.doorsBlockPoint([end.doorRig], end.x, end.z, 0.28), false);

  // The rear gallery doors are rotated the other way: a west leaf blocks in X.
  const west = hallway.doors.find((door) => door.side === 'west');
  assert.ok(west, 'the rear gallery has west doors');
  west.doorRig.setState(false, false, true);
  assert.equal(api.doorsBlockPoint([west.doorRig], west.x, west.z, 0.28), true);
  assert.equal(api.doorsBlockPoint([west.doorRig], west.x, west.z + 1.4, 0.28), false);
  west.doorRig.setState(true, false, true);
  assert.equal(api.doorsBlockPoint([west.doorRig], west.x, west.z, 0.28), false);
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
  const lobby = api.buildMeridianLobby();
  const door = lobby.interactiveDoors.find((rig) => rig.id === 'lobby:restrooms');
  assert.ok(door, 'the lobby restroom has a physical door');
  const leaf = doorLeafCenter('lobby:restrooms');
  assert.ok(leaf, 'the restroom leaf has a shared centre');
  // The approved atrium restroom occupies x 7.5..15.5, z 5..10 and its leaf is
  // cut into the east wall at x=15.5. The atrium run-up is east of it.
  const start = { x: 17.9, z: 7.5 };
  const west = { x: -1, z: 0 };
  const isWalkable = (x, z) => lobby.isWalkable(x, z);
  const run = 3.2;

  door.setState(false, false, true);
  for (const index of [0, 1]) {
    const result = walk(start, west, run, isWalkable);
    assert.equal(result.blocked, true, `player ${index + 1} was stopped`);
    assert.ok(result.x > leaf.x, `restroom leaf held player ${index + 1} in the atrium (x=${result.x.toFixed(3)})`);
  }

  door.setState(true, false, true);
  for (const index of [0, 1]) {
    const result = walk(start, west, run, isWalkable);
    assert.ok(result.x < leaf.x - 0.4, `player ${index + 1} entered the open restroom (x=${result.x.toFixed(3)})`);
  }
});

test('every one of the elevator-floor suite doors is solid while closed', () => {
  for (const floor of [3, 4, 5, 6, 7, 8]) {
    const hallway = hallwayOnFloor(floor);
    assert.equal(hallway.doors.length, 47, `floor ${floor}: 47 door slots`);
    for (const slot of hallway.doors) {
      if (slot.kind !== 'suite') continue;
      slot.doorRig.setState(false, false, true);
      const probe = leafProbe(slot);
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
  const lobby = api.buildMeridianLobby();
  assert.equal(lobby.interactiveDoors.length, 25, 'the restroom and 24 destinations; wing mouths are open portals');
  for (const id of ['lobby:fashion', 'lobby:dining', 'lobby:entertainment', 'lobby:lifestyle']) {
    assert.equal(lobby.interactiveDoors.some((rig) => rig.id === id), false, `${id}: no door rig in an open wing mouth`);
  }
  const start = { x: 0, z: 11 };
  for (const rig of lobby.interactiveDoors) {
    const leaf = doorLeafCenter(rig.id);
    assert.ok(leaf, `${rig.id}: shared leaf centre exists`);
    rig.setState(false, false, true);
    const shared = doorInteractionPoints(rig.id)?.[0];
    assert.ok(shared, `${rig.id}: shared approach exists`);
    const approach = resolveDoorApproach({
      doorId: rig.id,
      player: shared,
      isWalkable: (x, z) => lobby.isWalkable(x, z),
      center: leaf,
      range: 3.0,
    }) ?? shared;
    assert.ok(approach, `${rig.id}: an approach exists`);
    assert.ok(Math.hypot(approach.x - leaf.x, approach.z - leaf.z) < 3.6, `${rig.id}: approach stays at the threshold`);
    const path = findInteriorPath(
      start,
      { x: approach.x, z: approach.z },
      (x, z) => lobby.isWalkable(x, z)
    );
    assertRouteStaysWalkable(
      start,
      path,
      lobby.isWalkable,
      `${rig.id} approach (${approach.x.toFixed(2)},${approach.z.toFixed(2)}) from leaf (${leaf.x},${leaf.z})`
    );
    const end = path.at(-1);
    assert.ok(
      Math.hypot(end.x - approach.x, end.z - approach.z) <= 2.4,
      `${rig.id}: route ends beside its approach`
    );
  }
});

test('hallway door approaches route from the gallery core to every suite door', () => {
  const hallway = hallwayOnFloor(3, ['301']);
  const isWalkable = (x, z) => hallway.isWalkable(x, z);
  for (const slot of hallway.doors) {
    const start = wingStart(slot);
    slot.doorRig.setState(false, false, true);
    const approach = resolveDoorApproach({
      doorId: slot.doorId,
      player: start,
      isWalkable,
      center: { x: slot.x, z: slot.z },
      range: 3.2,
    });
    assert.ok(approach, `${slot.doorId}: an approach exists`);
    const path = findInteriorPath(start, { x: approach.x, z: approach.z }, isWalkable);
    assertRouteStaysWalkable(start, path, isWalkable, slot.doorId);
  }
});


test('lobby entrance and elevator approaches use their real builder-owned coordinates', () => {
  const lobby = api.buildMeridianLobby();
  const start = { x: 0, z: 20 };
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
  const hallway = hallwayOnFloor(3);
  const start = { x: -9.2, z: 0 };
  const target = hallway.elevatorPos;
  const path = findInteriorPath(start, target, (x, z) => hallway.isWalkable(x, z));
  assertRouteStaysWalkable(start, path, hallway.isWalkable, 'hallway elevator');
});
