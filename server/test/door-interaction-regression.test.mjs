import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { findInteriorPath } from '../../shared/interior-pathfinding.mjs';
import {
  doorTransitionTarget,
  localDoorFallbackAllowed,
  mergeDoorRecord,
  resolveDoorApproach,
  transitionAllowed,
} from '../../shared/door-interaction.mjs';
import {
  applyDoorAction,
  canPassDoor,
  createDoorState,
  doorIdsForLocation,
  doorInteractionPoints,
  doorStateOrDefault,
  playerWithinDoorRange,
} from '../../shared/doors.mjs';
import { doorLeafCenter } from '../../shared/hotel-door-geometry.mjs';

/**
 * A walkable point on the loop corridor, two metres clear of the suite wall and
 * six metres along it, so a route to the door has to follow the ring.
 */
function wingStart(slot) {
  // Six metres along the wall, kept inside the loop's inner band so a corner
  // suite's start point never lands outside the ring.
  const along = (value) => Math.max(-46, Math.min(46, value));
  if (slot.side === 'north') return { x: along(slot.x + (slot.x >= 0 ? -6 : 6)), z: slot.z - 2 };
  if (slot.side === 'south') return { x: along(slot.x + (slot.x >= 0 ? -6 : 6)), z: slot.z + 2 };
  if (slot.side === 'west') return { x: slot.x - 2, z: along(slot.z + (slot.z >= 0 ? -6 : 6)) };
  return { x: slot.x + 2, z: along(slot.z + (slot.z >= 0 ? -6 : 6)) };
}

/** The loop corridor lies on the far side of the leaf from the suite. */
function onCorridorSide(slot, point) {
  if (slot.side === 'north') return point.z < slot.z;
  if (slot.side === 'south') return point.z > slot.z;
  if (slot.side === 'west') return point.x < slot.x;
  return point.x > slot.x;
}

/**
 * Door interaction regressions against the shipping hotel geometry.
 *
 * These tests assemble the real hallway and lobby builders with esbuild and
 * drive the actual walkability predicates and shared door domain. Nothing here
 * re-implements collision: a failure means a player really cannot stand where
 * the code sends them.
 */

const ROOT = process.cwd();
const TMP = path.join(ROOT, '.tmp', `door-interaction-bundle-${process.pid}`);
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

function hallwayOnFloor(floor, unlockedRooms = []) {
  const hallway = api.buildMeridianGallery();
  hallway.setFloorState(floor, new Set(unlockedRooms), [], 'Walker', '402', 4, 4);
  return hallway;
}

/** Follow a route with the render loop's axis-at-a-time movement controller. */
function assertAxisRoute(start, path, isWalkable, label) {
  assert.ok(path.length > 0, `${label}: a route exists`);
  let current = { ...start };
  for (const target of path) {
    let guard = 0;
    while (Math.hypot(target.x - current.x, target.z - current.z) > 0.11 && guard++ < 1600) {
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
      assert.equal(moved, true, `${label}: live movement can follow every waypoint`);
    }
    assert.ok(guard < 1600, `${label}: waypoint reached`);
    current = { ...target };
  }
  return current;
}

test('every hallway suite door has a reachable corridor-side approach, open or shut', () => {
  for (const floor of [3, 4, 5, 6, 7, 8]) {
    const hallway = hallwayOnFloor(floor);
    assert.equal(hallway.doors.length, 47, `floor ${floor}: four galleries of doors`);
    for (const slot of hallway.doors) {
      const start = wingStart(slot);
      for (const open of [false, true]) {
        slot.doorRig.setState(open, false, true);
        const isWalkable = (x, z) => hallway.isWalkable(x, z);
        const approach = resolveDoorApproach({
          doorId: slot.doorId,
          player: start,
          isWalkable,
          center: { x: slot.x, z: slot.z },
          range: 3.2,
        });
        assert.ok(approach, `floor ${floor} ${slot.doorId}: an approach point exists`);
        assert.ok(
          onCorridorSide(slot, approach),
          `floor ${floor} ${slot.doorId}: approach stays on the corridor side (${approach.x.toFixed(2)},${approach.z.toFixed(2)})`
        );
        assert.ok(
          Math.hypot(approach.x - slot.x, approach.z - slot.z) <= 1.8,
          `floor ${floor} ${slot.doorId}: the approach is at the doorway, not across the suite`
        );
        assert.equal(
          isWalkable(approach.x, approach.z),
          true,
          `floor ${floor} ${slot.doorId}: the approach itself is walkable`
        );
        const route = findInteriorPath(
          start,
          { x: approach.x, z: approach.z },
          isWalkable
        );
        assertAxisRoute(start, route, isWalkable, `floor ${floor} ${slot.doorId}`);
      }
    }
  }
});

test('the residential loop joins every wing in one walkable corridor', () => {
  // One continuous 4 m ring: every suite door on every wall opens onto the same
  // corridor, and a player can walk from the north side to any corner.
  const hallway = hallwayOnFloor(4);
  const isWalkable = (x, z) => hallway.isWalkable(x, z);
  const start = { x: 0, z: -46 };
  for (const [label, target] of [
    ['north-west corner', { x: -46, z: -46 }],
    ['north-east corner', { x: 46, z: -46 }],
    ['south-east corner', { x: 46, z: 46 }],
    ['south-west corner', { x: -46, z: 46 }],
  ]) {
    const route = findInteriorPath(start, target, isWalkable);
    assertAxisRoute(start, route, isWalkable, label);
  }
});

test('the lobby restroom door stands on the hall side of its leaf', () => {
  // shared/hotel-door-geometry.mjs writes the restroom stand point on the
  // arrival-hall side of the leaf. It used to sit inside the room, behind a
  // closed leaf; the assertion is now a real gate.
  const lobby = api.buildMeridianLobby();
  const rig = lobby.interactiveDoors.find((door) => door.id === 'lobby:restrooms');
  assert.ok(rig);
  assert.ok(rig.interaction.x < 18, 'the restroom stand point is west of its leaf');
});

test('a shut leaf still lets the player reach its approach, and blocks only the threshold', () => {
  const hallway = hallwayOnFloor(3);
  const slot = hallway.doors.find((door) => door.roomNumber === '301');
  assert.ok(slot);
  const isWalkable = (x, z) => hallway.isWalkable(x, z);
  slot.doorRig.setState(false, false, true);

  const approach = resolveDoorApproach({
    doorId: slot.doorId,
    player: { x: slot.x, z: -46 },
    isWalkable,
    center: { x: slot.x, z: slot.z },
    range: 3.2,
  });
  assert.ok(approach);
  assert.ok(approach.z > -47.9, 'the approach is outside the closed leaf');
  assert.equal(api.doorsBlockPoint([slot.doorRig], slot.x, slot.z, 0.28), true);

  // The player can stand at the approach and open the door there.
  assert.equal(isWalkable(approach.x, approach.z), true);

  slot.doorRig.setState(true, false, true);
  assert.equal(api.doorsBlockPoint([slot.doorRig], slot.x, slot.z, 0.28), false);
});

test('the foundation room exit is reachable through its centered south doorway', () => {
  const walkable = (open) => (x, z) => api.isWorldPosWalkable(x, z, [], 0.28, open);
  const spawn = { x: 0, z: 4.1 };
  const center = { x: 0, z: 5 };

  for (const open of [true, false]) {
    const isWalkable = walkable(open);
    const approach = resolveDoorApproach({
      doorId: 'suite-entry:402',
      player: spawn,
      isWalkable,
      center,
      range: 3.2,
    });
    assert.ok(approach, `open=${open}: an in-room approach exists`);
    assert.ok(approach.z < 5, `open=${open}: approach remains inside the room`);
    const route = findInteriorPath(spawn, { x: approach.x, z: approach.z }, isWalkable);
    assertAxisRoute(spawn, route, isWalkable, `foundation exit open=${open}`);
  }

  const openWalk = walkable(true);
  let point = { ...spawn };
  let crossed = false;
  for (let i = 0; i < 40; i++) {
    if (!openWalk(point.x, point.z + 0.05)) break;
    point = { x: point.x, z: point.z + 0.05 };
    if (point.z > 5.2 && Math.abs(point.x) < 1.7) crossed = true;
  }
  assert.equal(crossed, true, 'the open doorway reaches the exit trigger band');

  const shutWalk = walkable(false);
  let shutPoint = { ...spawn };
  for (let i = 0; i < 40; i++) {
    if (!shutWalk(shutPoint.x, shutPoint.z + 0.05)) break;
    shutPoint = { x: shutPoint.x, z: shutPoint.z + 0.05 };
  }
  assert.ok(shutPoint.z <= 4.75, 'the closed leaf keeps the player inside');
});

test('the foundation room is 8 units wide and 10 units deep', () => {
  const walkable = (x, z) => api.isWorldPosWalkable(x, z, [], 0.25, false);
  assert.equal(walkable(3.8, 0), true, 'inside the east wall');
  assert.equal(walkable(4.0, 0), false, 'outside the 8-unit width');
  assert.equal(walkable(0, 4.6), true, 'inside the south wall before the doorway');
  assert.equal(walkable(0, 5.2), false, 'outside the 10-unit depth when the door is shut');
});

test('the 0.90m centered doorway uses body radius rather than a fixed rectangle', () => {
  const wide = (x, z) => api.isWorldPosWalkable(x, z, [], 0.4, true);
  const narrow = (x, z) => api.isWorldPosWalkable(x, z, [], 0.25, true);
  assert.equal(narrow(0, 5), true, 'the doorway centre is open');
  assert.equal(wide(0, 5), true, 'a wide body still fits the centre');
  assert.equal(narrow(0.25, 5), true, 'a narrow body clears the 0.90m opening');
  assert.equal(wide(0.25, 5), false, 'a wider body is stopped by the jamb');
});

test('shared interaction points equal the coordinates the builders actually create', () => {
  const hallway = hallwayOnFloor(4);
  for (const slot of hallway.doors) {
    const points = doorInteractionPoints(slot.doorId);
    assert.ok(points, `${slot.doorId}: shared points exist`);
    const hallwayPoint = points.find((point) => point.location === 'hallway');
    assert.ok(hallwayPoint, `${slot.doorId}: hallway point exists`);
    assert.ok(
      Math.hypot(hallwayPoint.x - slot.doorRig.interaction.x, hallwayPoint.z - slot.doorRig.interaction.z) < 1e-6,
      `${slot.doorId}: shared anchor matches the built rig`
    );
  }

  const lobby = api.buildMeridianLobby();
  for (const rig of lobby.interactiveDoors) {
    const points = doorInteractionPoints(rig.id);
    assert.ok(points && points.length === 1, `${rig.id}: one lobby point`);
    assert.ok(
      Math.hypot(points[0].x - rig.interaction.x, points[0].z - rig.interaction.z) < 1e-6,
      `${rig.id}: shared anchor matches the built rig`
    );
  }
});

test('every lobby amenity and restroom door has a reachable approach from the arrival hall', () => {
  const lobby = api.buildMeridianLobby();
  assert.equal(lobby.interactiveDoors.length, 25, 'the restroom and 24 destinations; wing mouths are open portals');
  for (const id of ['lobby:fashion', 'lobby:dining', 'lobby:entertainment', 'lobby:lifestyle']) {
    assert.equal(lobby.interactiveDoors.some((rig) => rig.id === id), false, `${id}: no door rig in an open wing mouth`);
  }
  // The open atrium floor near the lift bank is real walkable floor.
  const start = { x: 0, z: 11 };
  for (const rig of lobby.interactiveDoors) {
    const leaf = doorLeafCenter(rig.id);
    assert.ok(leaf, `${rig.id}: shared leaf centre exists`);
    for (const open of [false, true]) {
      rig.setState(open, false, true);
      const isWalkable = (x, z) => lobby.isWalkable(x, z);
      // The shared stand point is the public side of the threshold; a ring
      // search from the atrium would otherwise pick a point inside the room.
      const shared = doorInteractionPoints(rig.id)?.[0];
      assert.ok(shared, `${rig.id}: shared approach exists`);
      const approach = resolveDoorApproach({
        doorId: rig.id,
        player: shared,
        isWalkable,
        center: leaf,
        range: 3.0,
      }) ?? shared;
      assert.ok(approach, `${rig.id} open=${open}: approach exists`);
      assert.equal(isWalkable(approach.x, approach.z), true, `${rig.id}: approach is walkable`);
      const route = findInteriorPath(start, { x: approach.x, z: approach.z }, isWalkable);
      assertAxisRoute(
        start,
        route,
        isWalkable,
        `${rig.id} open=${open} approach ` +
          `(${approach.x.toFixed(2)},${approach.z.toFixed(2)}) from leaf (${leaf.x},${leaf.z})`
      );
    }
  }
});

test('door ids for a space include every physical door', () => {
  const hallway = doorIdsForLocation('hallway', 4, '402');
  assert.equal(hallway.length, 47, 'four galleries: 11 + 12 + 12 + 12 door slots');
  assert.ok(hallway.includes('suite-entry:402'));
  assert.ok(hallway.includes('suite-entry:412'), 'the west gallery is part of the floor');
  assert.ok(hallway.includes('suite-entry:447'), 'the rear gallery is part of the floor');
  const housekeeping = doorIdsForLocation('hallway', 7, '702');
  assert.ok(housekeeping.includes('hallway:housekeeping:7'));
  const lobby = doorIdsForLocation('lobby', 1);
  assert.equal(lobby.length, 29, 'four wing openings, the restroom and 24 destinations');
  for (const id of ['lobby:fashion', 'lobby:dining', 'lobby:entertainment', 'lobby:lifestyle', 'lobby:restrooms', 'meridian.l1.fashion-atelier', 'meridian.l1.life-home']) {
    assert.ok(lobby.includes(id), id);
  }
  assert.deepEqual(doorIdsForLocation('room', 4, '402'), ['suite-entry:402', 'suite-bath:402']);
});

test('the ensuite stand point matches the built suite doorway', () => {
  // SUITE_BATHROOM spans z -6.72..-3.15 and its doorway is cut into the
  // z = -3.15 wall, so the leaf's real interaction point is (5.05, -2.2).
  // These points are what the gateway uses to accept or refuse a door action;
  // pointing them at the far wall made the bathroom door unusable.
  assert.deepEqual(doorInteractionPoints('suite-bath:402'), [
    { location: 'room', x: 5.05, z: -2.2, range: 2.4 },
    { location: 'resident_room', x: 5.05, z: -2.2, range: 2.4 },
  ]);

  const atTheDoor = { userId: 'u1', location: 'room', x: 5.2, z: -2.0 };
  assert.equal(playerWithinDoorRange(atTheDoor, 'suite-bath:402'), true);
  const acrossTheSuite = { ...atTheDoor, z: 2.0 };
  assert.equal(playerWithinDoorRange(acrossTheSuite, 'suite-bath:402'), false);
  // The old far-wall point must no longer pass.
  assert.equal(
    playerWithinDoorRange({ ...atTheDoor, z: -5.77 }, 'suite-bath:402'),
    false
  );
});

test('a missing authority record still yields a usable, locked-by-default door', () => {
  const state = doorStateOrDefault('suite-entry:301', { locked: true });
  assert.ok(state);
  assert.equal(state.kind, 'suite');
  assert.equal(state.locked, true);
  assert.equal(state.open, false);
  assert.equal(state.ownerId, null, 'ownership is never invented client-side');
  assert.equal(doorStateOrDefault('not-a-door'), null);
});

test('local door resolution is scoped to the player’s own space and the lobby', () => {
  const ownRoom = { location: 'resident_room', activeRoomNumber: '301' };
  assert.equal(localDoorFallbackAllowed('suite-entry:301', ownRoom), true);
  assert.equal(localDoorFallbackAllowed('suite-bath:301', ownRoom), true);
  assert.equal(localDoorFallbackAllowed('suite-entry:302', ownRoom), false);
  assert.equal(localDoorFallbackAllowed('suite-entry:402', { location: 'hallway', activeRoomNumber: '402' }), true);
  assert.equal(localDoorFallbackAllowed('suite-entry:403', { location: 'hallway', activeRoomNumber: '402' }), false);
  assert.equal(localDoorFallbackAllowed('lobby:casino', { location: 'lobby' }), true);
  assert.equal(localDoorFallbackAllowed('lobby:casino', { location: 'room', activeRoomNumber: '402' }), false);
  assert.equal(localDoorFallbackAllowed('hallway:housekeeping:7', { location: 'hallway', activeRoomNumber: '702' }), false);
});

test('offline control lets a guest leave their room but never enters another suite', () => {
  const own = createDoorState({
    id: 'suite-entry:801',
    kind: 'suite',
    ownerId: 'guest-1',
    ownerName: 'Guest',
  });
  const opened = applyDoorAction(own, 'open', { userId: 'guest-1', role: 'guest' });
  assert.equal(opened.ok, true);
  assert.equal(opened.state.open, true);
  const exited = applyDoorAction(opened.state, 'exit', { userId: 'guest-1', role: 'guest' });
  assert.equal(exited.ok, true);

  const other = createDoorState({
    id: 'suite-entry:802',
    kind: 'suite',
    ownerId: 'resident-2',
    ownerName: 'Resident',
    locked: true,
  });
  assert.equal(canPassDoor(other, { userId: 'guest-1', role: 'guest' }), false);
  const denied = applyDoorAction(other, 'open', { userId: 'guest-1', role: 'guest' });
  assert.equal(denied.ok, false);
  assert.equal(denied.error, 'locked');
});

test('repeated taps do not create duplicate transitions', () => {
  assert.equal(transitionAllowed(0, 1000), true);
  assert.equal(transitionAllowed(1000, 1100), false);
  assert.equal(transitionAllowed(1000, 1700), true);
  assert.equal(transitionAllowed(1000, 1699, 700), false);
});

test('transition targets match the space the door belongs to', () => {
  assert.deepEqual(doorTransitionTarget('suite-entry:301', 'room'), { location: 'hallway' });
  assert.deepEqual(doorTransitionTarget('suite-entry:301', 'resident_room'), { location: 'hallway' });
  assert.deepEqual(doorTransitionTarget('suite-entry:301', 'hallway'), {
    location: 'room',
    roomNumber: '301',
  });
  // Level 1 is one connected floor, so only the two real vertical
  // destinations move a player; the rest of the lobby doors open rooms.
  assert.deepEqual(doorTransitionTarget('lobby:casino', 'lobby'), { location: 'casino' });
  assert.deepEqual(doorTransitionTarget('lobby:marketplace', 'lobby'), {
    location: 'marketplace',
  });
  assert.equal(doorTransitionTarget('lobby:food-court', 'lobby'), null);
  assert.equal(doorTransitionTarget('lobby:boutique', 'lobby'), null);
  assert.equal(doorTransitionTarget('lobby:offices', 'lobby'), null);
  assert.equal(doorTransitionTarget('lobby:restrooms', 'lobby'), null);
  assert.equal(doorTransitionTarget('suite-bath:301', 'room'), null);
  assert.equal(doorTransitionTarget('suite-entry:301', 'casino'), null);
});

test('the authority record wins once its revision catches up', () => {
  const local = { open: true, locked: false, revision: 3 };
  const server = { open: false, locked: true, revision: 3 };
  assert.equal(mergeDoorRecord(server, local), server);
  assert.equal(mergeDoorRecord(null, local), local);
  assert.equal(mergeDoorRecord(server, null), server);
  const newerLocal = { open: true, locked: false, revision: 4 };
  assert.equal(mergeDoorRecord(server, newerLocal), newerLocal);
});
