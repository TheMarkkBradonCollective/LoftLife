/**
 * Acceptance tests for the building map and navigation model.
 *
 * Every floor, room, suite, lift and stair in the map comes from the canonical
 * architecture. These checks fail if the map drifts from the building, if a
 * route crosses a private door, or if search points at the wrong floor.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAP_BUILDING_ID,
  MAP_FLOOR_COUNT,
  mapFloor,
  mapFloors,
  mapFriendsForScene,
  mapNavigationGraph,
  mapSceneForLocation,
  mapSuite,
  mapSuites,
  planMapRoute,
  planMapRouteBetween,
  sceneLocalPoint,
  sceneRoute,
  scenePoint,
  searchMapLocations,
  validateBuildingMap,
} from '../../shared/building-map.mjs';
import { HOTEL_FLOORS, roomRangeLabel } from '../../shared/hotel-layout.mjs';
import { CORES, LEVELS } from '../../shared/hotel-architecture.mjs';

test('the building map is structurally consistent with the architecture', () => {
  assert.deepEqual(validateBuildingMap(), []);
  assert.equal(MAP_FLOOR_COUNT, 9);
  assert.equal(mapFloors().length, 9);
  for (let level = 1; level <= 9; level += 1) {
    const floor = mapFloor(level);
    assert.ok(floor, `floor ${level} exists`);
    assert.equal(floor.level, level);
    assert.ok(floor.spaces.length > 0, `floor ${level} has rooms`);
    assert.ok(floor.plates.length > 0, `floor ${level} has a plate`);
    assert.equal(floor.id, `${MAP_BUILDING_ID}/floor:${level}`);
  }
});

test('all 65 suites are on the correct floor with a corridor door', () => {
  const suites = mapSuites();
  assert.equal(suites.length, 65);
  const seen = new Set();
  for (const suite of suites) {
    assert.match(suite.number, /^[3-8](0[1-9]|1[01])$/);
    assert.equal(suite.level, Number(suite.number[0]), `suite ${suite.number} floor`);
    assert.ok(HOTEL_FLOORS.includes(suite.level));
    assert.ok(suite.door, `suite ${suite.number} has a door`);
    assert.equal(suite.door.floor, suite.level);
    assert.ok(!seen.has(suite.number), `suite ${suite.number} is unique`);
    seen.add(suite.number);
  }
  assert.equal(mapSuite('301').level, 3);
  assert.equal(mapSuite('508').level, 5);
  assert.equal(mapSuite('710').level, 7);
  assert.equal(mapSuite('811').level, 8);
  assert.equal(mapSuite('711'), null, 'level 7 has no suite 711');
});

test('floors expose the same room names as the level directory', () => {
  const lobby = mapFloor(1);
  for (const name of ['Reception & Check-in', 'Arrival Hall & Atrium', 'Arrival Lift Lobby', 'Lobby Restrooms']) {
    assert.ok(lobby.spaces.some((space) => space.name === name), `lobby has ${name}`);
  }
  const roof = mapFloor(9);
  assert.ok(roof.spaces.some((space) => /Sky Pool/.test(space.name)));
  const gallery = mapFloor(5);
  assert.ok(gallery.spaces.some((space) => space.spaceId === 'suite-508'));
  assert.equal(gallery.spaces.filter((space) => space.kind === 'suite').length, 11);
  assert.equal(mapFloor(7).spaces.filter((space) => space.kind === 'suite').length, 10);
});

test('lifts and stairs connect the correct floors', () => {
  const main = mapFloor(1).cores.find((core) => core.coreId === 'lift-arrival');
  assert.deepEqual(main.serves.sort((a, b) => a - b), [1, 2, 9]);
  for (const level of HOTEL_FLOORS) {
    const gallery = mapFloor(level).cores.find((core) => core.coreId === 'lift-gallery');
    assert.deepEqual(gallery.serves.sort((a, b) => a - b), [...HOTEL_FLOORS]);
  }
  const lobbyToRoof = planMapRouteBetween(1, 'arrival-hall', 'floor:9');
  assert.equal(lobbyToRoof.ok, true, lobbyToRoof.reason ?? '');
  assert.ok(lobbyToRoof.usesElevator || lobbyToRoof.usesStairs);
  assert.ok(lobbyToRoof.pointsByLevel[9]?.length > 0);
});

test('every architecture space and core appears on its floor at the same rectangle', () => {
  for (const level of LEVELS) {
    const floor = mapFloor(level.number);
    for (const space of level.spaces) {
      const mapped = floor.spaces.find((entry) => entry.spaceId === space.id);
      assert.ok(mapped, `Level ${level.number} maps ${space.id}`);
      assert.deepEqual(
        { x: mapped.rect.x, z: mapped.rect.z, w: mapped.rect.w, d: mapped.rect.d },
        { x: space.rect.x, z: space.rect.z, w: space.rect.w, d: space.rect.d },
        `Level ${level.number} ${space.id} keeps its real rectangle`
      );
    }
    for (const coreId of level.cores) {
      const core = CORES[coreId];
      const mapped = floor.cores.find((entry) => entry.coreId === coreId);
      assert.ok(core, `architecture core ${coreId} exists`);
      assert.ok(mapped, `Level ${level.number} maps ${coreId}`);
      assert.deepEqual(
        { x: mapped.rect.x, z: mapped.rect.z, w: mapped.rect.w, d: mapped.rect.d },
        { x: core.x, z: core.z, w: core.w, d: core.d },
        `Level ${level.number} ${coreId} keeps the real shaft`
      );
    }
  }
});

test('the stair graph is a continuous chain from the lobby to the roof', () => {
  const graph = mapNavigationGraph();
  assert.equal(graph.length, graph.filter((entry) => entry.node).length);
  for (let level = 1; level < 9; level += 1) {
    const stair = graph.find((entry) => entry.key === `stair:${level}`);
    assert.ok(stair, `stair node ${level} exists`);
    assert.ok(
      stair.neighbours.some((edge) => edge.to === `stair:${level + 1}` && edge.vertical),
      `stairs connect ${level} to ${level + 1}`
    );
  }
});

test('the minimap scene and the full floor map read the same spaces', () => {
  for (const level of HOTEL_FLOORS) {
    const floor = mapFloor(level);
    const hallway = mapSceneForLocation('hallway', { floor: level });
    assert.equal(hallway.level, level);
    assert.equal(hallway.id, floor.id.replace(`/floor:${level}`, `/floor:${level}/scene:hallway`));
    for (const space of hallway.spaces) {
      assert.ok(floor.spaces.some((entry) => entry.id === space.id), `${space.id} shared`);
    }
    assert.deepEqual(hallway.offset, { x: 0, z: 0 });
  }
});

test('friend markers never expose a private suite to another resident', () => {
  const scene = mapFloor(6);
  const players = [
    { id: 'a', handle: 'Ari', location: 'hallway', floor: 6, x: 1, z: 2, yaw: 0 },
    { id: 'b', handle: 'Bea', location: 'room', floor: 6, room: '608', x: 0, z: 0, yaw: 0, destination: 'suite:301' },
  ];
  const stranger = mapFriendsForScene(scene, players, { viewerSuite: '609' });
  assert.deepEqual(stranger.map((friend) => friend.handle), ['Ari']);
  // A hallway friend is visible on the floor, but the suite position is not.
  assert.equal(stranger.some((friend) => friend.handle === 'Bea'), false);
  const suiteScene = mapSceneForLocation('room', { floor: 6, room: '608' });
  const roommate = mapFriendsForScene(suiteScene, players, { viewerSuite: '608' });
  assert.deepEqual(roommate.map((friend) => friend.handle), ['Bea']);
  assert.equal(roommate[0].sharedDestination, 'suite:301');
});

test('coordinate conversion follows each interior, including suites and wings', () => {
  const lobby = mapSceneForLocation('lobby', { floor: 1 });
  assert.deepEqual(scenePoint(lobby, { x: 3, z: -2 }), { x: 3, z: -2 });
  const hallway = mapSceneForLocation('hallway', { floor: 5 });
  assert.deepEqual(scenePoint(hallway, { x: -4, z: 1 }), { x: -4, z: 1 });
  const suite = mapSceneForLocation('room', { floor: 5, room: '508' });
  assert.equal(suite.kind, 'suite');
  assert.deepEqual(scenePoint(suite, { x: 1.5, z: -2 }), { x: 1.5, z: -2 });
  assert.deepEqual(sceneLocalPoint(suite, { x: 1.5, z: -2 }), { x: 1.5, z: -2 });
  // Every Meridian interior is modelled in building coordinates on its plate,
  // so the spa pavilion needs no offset and its plan is the real room bounds.
  const wing = mapSceneForLocation('resort-wing', { floor: 1 });
  assert.equal(wing.kind, 'interior');
  assert.deepEqual(wing.offset, { x: 0, z: 0 });
  assert.deepEqual(scenePoint(wing, { x: -46, z: 4 }), { x: -46, z: 4 });
  assert.deepEqual(sceneLocalPoint(wing, { x: -46, z: 4 }), { x: -46, z: 4 });
  assert.deepEqual(wing.bounds, { x: -50, z: -6, w: 16, d: 24 });
  assert.ok(wing.spaces.every((space) => space.spaceId.startsWith('spa-')));
});

test('search finds every floor type and identifies the right level', () => {
  const expect = (query, level, name) => {
    const results = searchMapLocations(query);
    assert.ok(results.length > 0, `${query} returns results`);
    const hit = results.find((result) => level === undefined || result.level === level);
    assert.ok(hit, `${query} includes level ${level}`);
    if (name) assert.match(hit.name, name);
    return hit;
  };
  expect('Suite 301', 3, /Suite 301/);
  expect('Suite 508', 5, /Suite 508/);
  expect('508', 5, /Suite 508/);
  expect('Reception', 1, /Reception/);
  expect('Cafeteria', 1, /Cafeteria|Food/);
  expect('Casino', 2, /Casino|Gaming/);
  expect('Rooftop pool', 9, /Pool/);
  expect('Elevators', 1, /Lift/);
  expect('Shops', 1, /Boutique|Gift|Clothing/);
  expect('Suite 811', 8, /Suite 811/);
  assert.equal(searchMapLocations('zzzz-none').length, 0);
});

test('same-floor routes stay on walkable spaces', () => {
  const route = planMapRouteBetween(1, 'arrival-hall', `${MAP_BUILDING_ID}/floor:1/space:reception`);
  assert.equal(route.ok, true, route.reason ?? '');
  assert.ok(route.pointsByLevel[1].length >= 2);
  const routeRoof = planMapRouteBetween(9, 'roof-arrival', `${MAP_BUILDING_ID}/floor:9/space:roof-pool`);
  assert.equal(routeRoof.ok, true, routeRoof.reason ?? '');
});

test('private suites are denied without permission and reachable with it', () => {
  const denied = planMapRouteBetween(3, 'gallery-3-corridor', `${MAP_BUILDING_ID}/suite:301`, {});
  assert.equal(denied.ok, false);
  assert.equal(denied.reason, 'private');
  assert.equal(denied.level, 3);
  assert.match(denied.message ?? '', /private residence/i);

  const allowed = planMapRouteBetween(3, 'gallery-3-corridor', `${MAP_BUILDING_ID}/suite:301`, {
    suiteNumber: '301',
  });
  assert.equal(allowed.ok, true, allowed.reason ?? '');
  assert.ok(allowed.steps.some((step) => /Suite 301/.test(step.label)));

  const guest = planMapRouteBetween(4, 'gallery-4-corridor', `${MAP_BUILDING_ID}/suite:402`, {
    guestRoomNumber: '402',
  });
  assert.equal(guest.ok, true, guest.reason ?? '');
});

test('staff-only service rooms are denied to residents', () => {
  const route = planMapRouteBetween(7, 'gallery-7-corridor', `${MAP_BUILDING_ID}/floor:7/space:gallery-7-housekeeping`, {});
  assert.equal(route.ok, false);
  assert.equal(route.reason, 'staff_only');
  const staff = planMapRouteBetween(7, 'gallery-7-corridor', `${MAP_BUILDING_ID}/floor:7/space:gallery-7-housekeeping`, {
    staff: true,
  });
  assert.equal(staff.ok, true, staff.reason ?? '');
});

test('a live route from the hallway to another floor uses a vertical core', () => {
  const route = planMapRoute({
    from: {
      location: 'hallway',
      floor: 4,
      room: null,
      pose: { x: 0, z: 0 },
    },
    targetId: 'floor:9',
    permissions: { suiteNumber: '402' },
  });
  assert.equal(route.ok, true, route.reason ?? '');
  assert.ok(route.usesElevator || route.usesStairs);
  assert.ok(route.pointsByLevel[9]?.length > 0);
  assert.ok(route.steps.some((step) => step.kind === 'elevator' || step.kind === 'stair'));
});

test('a route leaving a suite is clipped to the suite door on the suite plan', () => {
  const suite = mapSceneForLocation('room', { floor: 8, room: '811' });
  assert.deepEqual(suite.door, { x: -7, z: 5 });
  const route = planMapRoute({
    from: { location: 'room', floor: 8, room: '811', pose: { x: 1, z: 2 } },
    targetId: 'building:meridian/floor:1/space:reception',
    permissions: { suiteNumber: '811', allowedSuites: ['811'] },
  });
  const clipped = sceneRoute(route, suite, { x: 1, z: 2 });
  assert.deepEqual(clipped.pointsByLevel[8], [
    { x: 1, z: 2 },
    { x: -7, z: 5 },
  ]);
  assert.equal(clipped.pointsByLevel[1].length > 0, true, 'other floors keep their route');
  assert.equal(route.pointsByLevel[8].length, 3, 'the original route is untouched');
});

test('a route to the player suite starts from the real suite scene', () => {
  const route = planMapRoute({
    from: {
      location: 'room',
      floor: 4,
      room: '402',
      pose: { x: 1, z: 2 },
    },
    targetId: 'floor:1',
    permissions: { suiteNumber: '402' },
  });
  assert.equal(route.ok, true, route.reason ?? '');
  assert.equal(route.pointsByLevel[4]?.[0]?.x, 1);
  assert.equal(route.pointsByLevel[4]?.[0]?.z, 2);
});

test('every floor name and suite range stays in sync with the hotel layout', () => {
  for (const level of HOTEL_FLOORS) {
    const floor = mapFloor(level);
    assert.match(floor.name, new RegExp(roomRangeLabel(level).replace(/[–—]/g, '.')));
  }
});
