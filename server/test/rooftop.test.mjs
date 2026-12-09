/**
 * Assignment 5 — the Roof (R).
 *
 * The Roof is its own level above the Residences: one 124 m × 124 m square
 * plate, reached by Bank A only, with the pool, the bar and the large lounge in
 * one shared room and one shared multiplayer shell. These tests gate that
 * contract against the master plan, the shell registry, the building map and
 * the directory.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BUILDING_BOUNDS,
  CORES,
  LEVEL_ROOF,
  LEVEL_ROOFTOP,
  ROOF_DESIGNATION,
  ROOF_SIZE,
  directoryForLevel,
  levelByNumber,
  levelPlates,
  levelSpaces,
  liftBanksForLevel,
  validateArchitecture,
} from '../../shared/resort-architecture.mjs';
import {
  SHELLS,
  arrivalShellForLevel,
  routeBetween,
  shellAt,
  shellById,
  shellsForLevel,
  validateShellRegistry,
} from '../../shared/meridian-shells.mjs';
import { MAP_BUILDING_ID, mapFloor, planMapRouteBetween } from '../../shared/building-map.mjs';
import { elevatorStops, guestElevatorStops } from '../../shared/hotel-layout.mjs';
import { levelFromTag, levelTag } from '../../shared/meridian-shells.mjs';
import { stairDestination, stairPointsAt } from '../../shared/stairs.mjs';

const ROOF = levelByNumber(LEVEL_ROOFTOP);
const roofSpace = (id) => levelSpaces(ROOF).find((space) => space.id === id);
const inside = (rect, x, z) =>
  x >= rect.x && x <= rect.x + rect.w && z >= rect.z && z <= rect.z + rect.d;

test('the Roof is level R: one 124 m × 124 m square plate above the Residences', () => {
  assert.equal(LEVEL_ROOF, LEVEL_ROOFTOP);
  assert.equal(ROOF_DESIGNATION, 'R');
  assert.equal(ROOF.label, 'R');
  assert.equal(ROOF.code, 'R');
  assert.equal(ROOF.use, 'recreation');
  assert.equal(levelPlates(ROOF).length, 1, 'the roof is one plate, not a campus');
  const plate = levelPlates(ROOF)[0];
  assert.equal(plate.w, ROOF_SIZE);
  assert.equal(plate.d, ROOF_SIZE);
  assert.equal(plate.w * plate.d, ROOF_SIZE * ROOF_SIZE);
  // The plate stays inside the approved envelope.
  assert.ok(plate.x >= BUILDING_BOUNDS.x && plate.x + plate.w <= BUILDING_BOUNDS.x + BUILDING_BOUNDS.w);
  assert.ok(plate.z >= BUILDING_BOUNDS.z && plate.z + plate.d <= BUILDING_BOUNDS.z + BUILDING_BOUNDS.d);
  // Every roof zone sits on the plate.
  for (const space of levelSpaces(ROOF)) {
    const cx = space.rect.x + space.rect.w / 2;
    const cz = space.rect.z + space.rect.d / 2;
    assert.ok(inside(plate, cx, cz), `${space.id} is on the roof plate`);
  }
});

test('the roof programme: pool, bar, large lounge, decks, cabanas and garden', () => {
  const pool = roofSpace('roof-pool');
  assert.ok(pool, 'the roof has a pool');
  assert.equal(pool.rect.w, 36);
  assert.equal(pool.rect.d, 20);
  for (const id of [
    'roof',
    'roof-arrival',
    'roof-bar',
    'roof-pool',
    'roof-deck-north',
    'roof-deck-south',
    'roof-deck-west',
    'roof-deck-east',
    'roof-cabanas',
    'roof-social-lounge',
    'roof-sky-lounge',
    'roof-viewing-terrace',
    'roof-garden',
    'roof-dining',
    'roof-event-deck',
    'roof-changing',
    'roof-restrooms',
    'roof-plant',
    'roof-maintenance',
  ]) {
    assert.ok(roofSpace(id), `the roof has ${id}`);
  }
  // The bar fronts the Bank A arrival lobby, so a guest steps off the lift and
  // into it.
  const bar = roofSpace('roof-bar');
  const lobby = roofSpace('roof-arrival');
  const gap = Math.max(
    0,
    bar.rect.z - (lobby.rect.z + lobby.rect.d),
    lobby.rect.z - (bar.rect.z + bar.rect.d)
  );
  assert.ok(gap <= 6, `the bar fronts the Bank A arrival lobby (gap ${gap} m)`);
  // The large lounge is one big room on the same plate.
  const lounge = roofSpace('roof-social-lounge');
  assert.ok(lounge.rect.w * lounge.rect.d >= 1200, 'the rooftop lounge is large');
  assert.deepEqual(validateArchitecture(), []);
});

test('Bank A is the only way to the Roof: no other lift, no stair', () => {
  const lifts = liftBanksForLevel(LEVEL_ROOFTOP);
  assert.deepEqual(
    lifts.map((core) => core.id),
    ['lift-bank-a']
  );
  for (const core of Object.values(CORES)) {
    if (core.kind === 'elevator' && core.serves.includes(LEVEL_ROOFTOP)) {
      assert.equal(core.id, 'lift-bank-a', `${core.id} must not stop at the Roof`);
    }
    if (core.kind === 'stair') {
      assert.ok(!core.serves.includes(LEVEL_ROOFTOP), `${core.id} must not reach the Roof`);
    }
  }
  // The plan's roof core list agrees with the lift service.
  assert.deepEqual(ROOF.cores, ['lift-bank-a']);
  // The elevator panel shows the Roof at the top with the R designation.
  const stops = elevatorStops();
  assert.equal(stops[0].id, LEVEL_ROOFTOP);
  assert.match(stops[0].label, /Roof \(R\)/);
});

test('the Roof is one shared shell: pool, bar and lounge are the same scene', () => {
  const roofShells = shellsForLevel(LEVEL_ROOFTOP);
  const shared = shellById('meridian.r.roof');
  assert.ok(shared, 'the shared roof shell exists');
  assert.equal(shared.name, 'Roof · Pool, Bar & Lounge');
  assert.equal(shared.capacity, 140);
  assert.equal(shared.access.mode, 'public');
  assert.equal(shared.label, 'R');
  // The four enclosed service rooms are their own shells.
  const service = roofShells.filter((shell) => shell.id !== shared.id);
  assert.equal(service.length, 4);
  // Each service room is walled, with its own door and its own scene.
  for (const shell of service) {
    assert.ok(shell.door, `${shell.id} has a door`);
    assert.ok(['amenity', 'service'].includes(shell.kind), `${shell.id} is an enclosed room`);
  }
  assert.equal(roofShells.length, 5);
  // Any deck position resolves to the one shared shell.
  for (const [x, z] of [
    [34, -37],
    [0, -40],
    [-37, -17],
    [-37, 9],
    [-45, 30],
  ]) {
    assert.equal(shellAt(LEVEL_ROOFTOP, x, z).id, shared.id, `${x},${z} is the roof shell`);
  }
  // A player in the pool zone and a player at the bar are in one scene.
  assert.equal(shellAt(LEVEL_ROOFTOP, 34, -37).id, shellAt(LEVEL_ROOFTOP, 0, -40).id);
  assert.deepEqual(validateShellRegistry(), []);
});

test('the Roof is reachable, mapped and in the directory', () => {
  const arrival = arrivalShellForLevel(LEVEL_ROOFTOP);
  assert.equal(arrival.id, 'meridian.r.roof');
  // Bank A route from the lobby to the roof.
  assert.ok(routeBetween('meridian.l1.grand-atrium', 'meridian.r.roof'));
  // Every shell in the building still reaches the roof.
  for (const shell of SHELLS) {
    assert.ok(routeBetween(shell.id, arrival.id), `${shell.id} reaches the Roof`);
  }
  const floor = mapFloor(LEVEL_ROOFTOP);
  assert.ok(floor.spaces.some((space) => /Sky Pool/.test(space.name)));
  assert.ok(floor.spaces.some((space) => /Rooftop Bar/.test(space.name)));
  const route = planMapRouteBetween(
    LEVEL_ROOFTOP,
    'roof-arrival',
    `${MAP_BUILDING_ID}/floor:10/space:roof-pool`
  );
  assert.ok(route.ok, `the roof map routes to the pool (${route.reason})`);
  const directory = directoryForLevel(LEVEL_ROOFTOP);
  assert.equal(directory.suites, 0);
  assert.ok(directory.spaces.some((space) => space.id === 'roof-bar'));
  assert.ok(directory.spaces.some((space) => space.id === 'roof-social-lounge'));
});

test('the Roof is R on the wire, the lift panel and the lift banks', () => {
  // The shell tag is the canonical designation, never the raw storey number.
  assert.equal(levelTag(LEVEL_ROOFTOP), 'r');
  assert.equal(levelFromTag('r'), LEVEL_ROOFTOP);
  assert.equal(levelTag(9), 'l9');
  assert.equal(levelFromTag('l9'), 9, 'L9 is a residential floor, not the Roof');
  assert.equal(levelFromTag('l10'), null, 'the Roof is R, not L10');
  assert.ok(
    shellsForLevel(LEVEL_ROOFTOP).every((shell) => shell.id.startsWith('meridian.r.')),
    'every roof shell id uses the r tag'
  );
  // The lift panel offers the Roof to guests as the shared destination.
  const stops = elevatorStops();
  assert.equal(stops[0].id, LEVEL_ROOFTOP);
  assert.equal(stops[0].label, 'Roof (R)');
  assert.ok(guestElevatorStops('311').some((stop) => stop.id === LEVEL_ROOFTOP));
  // Bank A only: no stair landing and no stair flight reaches the Roof.
  assert.deepEqual(stairPointsAt('rooftop'), []);
  assert.equal(stairDestination('hallway', 8, 'up'), null);
  assert.equal(stairDestination('rooftop', LEVEL_ROOFTOP, 'down'), null);
});
