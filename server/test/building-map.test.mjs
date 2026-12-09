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
  scenePoint,
  sceneRoute,
  searchMapLocations,
  validateBuildingMap,
} from '../../shared/building-map.mjs';
import {
  GUEST_RESERVE_ROOMS,
  HOTEL_FLOORS,
  HOTEL_TOTAL_ROOMS,
  MAX_GUEST_ROOMS,
  roomNumbersForFloor,
  roomRangeLabel,
  roomsOnFloor,
} from '../../shared/hotel-layout.mjs';
import { CORES, LEVELS, levelByNumber } from '../../shared/hotel-architecture.mjs';

test('the building map is structurally consistent with the architecture', () => {
  assert.deepEqual(validateBuildingMap(), []);
  assert.equal(MAP_FLOOR_COUNT, LEVELS.length);
  assert.equal(mapFloors().length, LEVELS.length);
  assert.deepEqual(
    mapFloors().map((floor) => floor.level),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  );
  for (const level of LEVELS) {
    const floor = mapFloor(level.number);
    assert.ok(floor, `floor ${level.number} exists`);
    assert.equal(floor.level, level.number);
    assert.ok(floor.spaces.length > 0, `floor ${level.number} has rooms`);
    assert.ok(floor.plates.length > 0, `floor ${level.number} has a plate`);
    assert.equal(floor.id, `${MAP_BUILDING_ID}/floor:${level.number}`);
    assert.equal(floor.name, levelByNumber(level.number).name);
  }
});

test('all suites are on the correct floor with a corridor door', () => {
  const suites = mapSuites();
  assert.equal(suites.length, HOTEL_TOTAL_ROOMS);
  const seen = new Set();
  for (const suite of suites) {
    assert.equal(suite.level, Number(suite.number[0]), `suite ${suite.number} floor`);
    assert.ok(HOTEL_FLOORS.includes(suite.level));
    assert.ok(roomNumbersForFloor(suite.level).includes(suite.number), `suite ${suite.number} is real`);
    assert.ok(suite.door, `suite ${suite.number} has a door`);
    assert.equal(suite.door.floor, suite.level);
    assert.ok(!seen.has(suite.number), `suite ${suite.number} is unique`);
    seen.add(suite.number);
  }
  assert.equal(seen.size, HOTEL_TOTAL_ROOMS);
  assert.equal(mapSuite('301').level, 3);
  assert.equal(mapSuite('508').level, 5);
  assert.equal(mapSuite('710').level, 7);
  assert.equal(mapSuite('811').level, 8);
  assert.equal(mapSuite('711'), null, 'level 7 traded suite 711 for the housekeeping store');
  assert.equal(mapSuites().filter((suite) => suite.level === 7).length, roomsOnFloor(7));
});

test('floors expose the same room names as the level directory', () => {
  const lobby = mapFloor(1);
  for (const name of [
    'Front Desk & Reception',
    'Grand Central Atrium',
    'Atrium Restrooms',
    'Fashion Wing',
    'Dining Wing',
    'Entertainment Wing',
    'Lifestyle Wing',
  ]) {
    assert.ok(lobby.spaces.some((space) => space.name === name), `lobby has ${name}`);
  }
  const roof = mapFloor(10);
  assert.ok(roof.spaces.some((space) => /Sky Pool/.test(space.name)));
  const gallery = mapFloor(5);
  assert.ok(gallery.spaces.some((space) => space.spaceId === 'suite-508'));
  assert.equal(gallery.spaces.filter((space) => space.kind === 'suite').length, roomsOnFloor(5));
  assert.equal(
    mapFloor(7).spaces.filter((space) => space.kind === 'suite').length,
    roomsOnFloor(7)
  );
  const marketplace = mapFloor(0);
  for (const name of ['Marketplace Promenade', 'Fashion Row Concourse', 'Beauty Row Concourse']) {
    assert.ok(
      marketplace.spaces.some((space) => space.name === name),
      `the marketplace map has ${name}`
    );
  }
  assert.equal(marketplace.spaces.filter((space) => space.kind === 'suite').length, 0);
});

test('the approved lifts connect the correct floors', () => {
  const bankA = mapFloor(1).cores.find((core) => core.coreId === 'lift-bank-a');
  const bankB = mapFloor(1).cores.find((core) => core.coreId === 'lift-bank-b');
  assert.deepEqual(bankA.serves.slice().sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(bankB.serves.slice().sort((a, b) => a - b), [2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(mapFloor(1).cores.filter((core) => core.kind === 'stair').length, 0, 'Floor 1 has no stairs');
  assert.ok(
    mapFloor(0).cores.some((core) => core.coreId === 'lift-atrium-north'),
    'the marketplace is served by the atrium lift'
  );
  for (const level of HOTEL_FLOORS) {
    for (const coreId of ['lift-bank-a', 'lift-bank-b']) {
      const core = mapFloor(level).cores.find((entry) => entry.coreId === coreId);
      assert.ok(core, `level ${level} maps ${coreId}`);
      assert.ok(core.serves.includes(level), `${coreId} serves level ${level}`);
    }
  }
  assert.ok(mapFloor(10).cores.some((core) => core.coreId === 'lift-bank-a'));
  const lobbyToRoof = planMapRouteBetween(1, 'grand-atrium', 'floor:10');
  assert.equal(lobbyToRoof.ok, true, lobbyToRoof.reason ?? '');
  assert.ok(lobbyToRoof.usesElevator);
  assert.ok(lobbyToRoof.pointsByLevel[10]?.length > 0);
  for (const level of LEVELS) {
    if (level.number === 1) continue;
    const route = planMapRouteBetween(1, 'grand-atrium', `floor:${level.number}`);
    assert.equal(route.ok, true, `level ${level.number} is reachable: ${route.reason ?? ''}`);
  }
});

test('a marketplace route records its destination floor', () => {
  const down = planMapRouteBetween(1, 'grand-atrium', `floor:0`);
  assert.equal(down.ok, true, down.reason ?? '');
  assert.ok(down.usesElevator);
  assert.ok(down.pointsByLevel[0]?.length > 0, 'the B1 leg of the route has points');

  const up = planMapRouteBetween(0, 'market-promenade', `floor:1`);
  assert.equal(up.ok, true, up.reason ?? '');
  assert.ok(up.pointsByLevel[1]?.length > 0);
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

test('the lift graph is a continuous chain from the Lower Level to the Roof', () => {
  const graph = mapNavigationGraph();
  assert.equal(graph.length, graph.filter((entry) => entry.node).length);
  const bankA = graph.find((entry) => entry.key === 'core:1:lift-bank-a');
  assert.ok(bankA, 'the Floor 1 bank A node exists');
  for (const level of [0, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    assert.ok(
      bankA.neighbours.some((edge) => edge.to === `core:${level}:lift-bank-a` && edge.vertical),
      `bank A connects Floor 1 to level ${level}`
    );
  }
  // The Lower Level has no stairs: it joins the building by lift only.
  assert.equal(
    graph.some((entry) => entry.key.startsWith('stair:0') || entry.key === 'core:0:stair-west'),
    false,
    'the Lower Level has no stair node'
  );
  assert.ok(graph.some((entry) => entry.key === 'core:2:lift-atrium-north'), 'L2 has a lift node');
  // The Roof is Bank A only, so no stair node or stair edge reaches it.
  assert.ok(!graph.some((entry) => entry.key === 'stair:10'), 'no stair node for the Roof');
  assert.ok(
    !graph.some((entry) => entry.neighbours?.some((edge) => edge.to === 'stair:10')),
    'no stair edge reaches the Roof'
  );
  assert.ok(
    graph.some((entry) => entry.key === 'core:0:lift-atrium-north'),
    'the Lower Level joins the lift chain at Bank A'
  );
  assert.ok(
    graph.some((entry) => entry.key.startsWith('walk:0:')),
    'the marketplace has walkable nodes'
  );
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
  const marketplace = mapSceneForLocation('marketplace', { floor: 0 });
  assert.equal(marketplace.level, 0);
  assert.ok(marketplace.spaces.length > 0);
  for (const space of marketplace.spaces) {
    assert.ok(mapFloor(0).spaces.some((entry) => entry.id === space.id), `${space.id} shared`);
  }
  assert.deepEqual(marketplace.offset, { x: 0, z: 0 });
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
  const wing = mapSceneForLocation('fashion-wing', { floor: 1 });
  assert.equal(wing.kind, 'interior');
  assert.deepEqual(wing.offset, { x: 0, z: 0 });
  assert.deepEqual(scenePoint(wing, { x: -46, z: 4 }), { x: -46, z: 4 });
  assert.deepEqual(sceneLocalPoint(wing, { x: -46, z: 4 }), { x: -46, z: 4 });
  assert.deepEqual(wing.bounds, { x: -62, z: -18, w: 44, d: 36 });
  assert.ok(wing.spaces.length > 0);
  assert.ok(wing.spaces.every((space) => space.spaceId.startsWith('fashion-') || space.spaceId === 'fashion-wing'));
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
  expect('Dining', 1, /Dining/);
  expect('Casino', 2, /Casino|Gaming/);
  expect('Rooftop pool', 10, /Pool/);
  expect('Elevators', 1, /Lift/);
  expect('Atelier', 1, /Atelier/);
  expect('Marketplace', 0, /Marketplace/);
  expect('Suite 710', 7, /Suite 710/);
  expect('Suite 811', 8, /Suite 811/);
  assert.equal(searchMapLocations('Suite 711').length, 0, 'housekeeping replaced suite 711');
  assert.equal(searchMapLocations('zzzz-none').length, 0);
});

test('same-floor routes stay on walkable spaces', () => {
  const route = planMapRouteBetween(1, 'grand-atrium', `${MAP_BUILDING_ID}/floor:1/space:reception`);
  assert.equal(route.ok, true, route.reason ?? '');
  assert.ok(route.pointsByLevel[1].length >= 2);
  const routeRoof = planMapRouteBetween(10, 'roof-arrival', `${MAP_BUILDING_ID}/floor:10/space:roof-pool`);
  assert.equal(routeRoof.ok, true, routeRoof.reason ?? '');
});

test('private suites are denied without permission and reachable with it', () => {
  const denied = planMapRouteBetween(3, 'residential-loop-3', `${MAP_BUILDING_ID}/suite:301`, {});
  assert.equal(denied.ok, false);
  assert.equal(denied.reason, 'private');
  assert.equal(denied.level, 3);
  assert.match(denied.message ?? '', /private residence/i);

  const allowed = planMapRouteBetween(3, 'residential-loop-3', `${MAP_BUILDING_ID}/suite:301`, {
    suiteNumber: '301',
  });
  assert.equal(allowed.ok, true, allowed.reason ?? '');
  assert.ok(allowed.steps.some((step) => /Suite 301/.test(step.label)));

  const guestRoom = GUEST_RESERVE_ROOMS.find((number) => number.startsWith('4'));
  assert.ok(guestRoom, 'level 4 has a designated guest room');
  const guest = planMapRouteBetween(4, 'residential-loop-4', `${MAP_BUILDING_ID}/suite:${guestRoom}`, {
    guestRoomNumber: guestRoom,
  });
  assert.equal(guest.ok, true, guest.reason ?? '');
  assert.equal(GUEST_RESERVE_ROOMS.length, MAX_GUEST_ROOMS);
  // A guest allocation does not open a different resident's suite.
  const other = GUEST_RESERVE_ROOMS.find((number) => number.startsWith('3'));
  assert.ok(other);
  const refused = planMapRouteBetween(4, 'residential-loop-4', `${MAP_BUILDING_ID}/suite:${other}`, {
    guestRoomNumber: guestRoom,
  });
  assert.notEqual(refused.ok, true, 'a guest permission only opens their own room');
});

test('staff-only service rooms are denied to residents', () => {
  const route = planMapRouteBetween(
    7,
    'residential-loop-7',
    `${MAP_BUILDING_ID}/floor:7/space:service-west-7`,
    {}
  );
  assert.equal(route.ok, false);
  assert.equal(route.reason, 'staff_only');
  const staff = planMapRouteBetween(
    7,
    'residential-loop-7',
    `${MAP_BUILDING_ID}/floor:7/space:service-west-7`,
    { staff: true }
  );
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
  assert.equal(route.ok, true, route.reason ?? '');
  assert.ok(route.pointsByLevel[8].length >= 3);
  const original = route.pointsByLevel[8].slice();
  const clipped = sceneRoute(route, suite, { x: 1, z: 2 });
  assert.deepEqual(clipped.pointsByLevel[8], [
    { x: 1, z: 2 },
    { x: -7, z: 5 },
  ]);
  assert.equal(clipped.pointsByLevel[1].length > 0, true, 'other floors keep their route');
  assert.deepEqual(route.pointsByLevel[8], original, 'the original route is untouched');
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
  assert.equal(mapFloor(0).name, levelByNumber(0).name);
});
