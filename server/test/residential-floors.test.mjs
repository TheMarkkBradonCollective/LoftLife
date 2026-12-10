/**
 * Floors 3–9 acceptance tests.
 *
 * Seven residential floors on one 124 × 124 m plate: a central lift core, a
 * continuous public loop, suites around it, one approved amenity per floor,
 * and a private multiplayer shell for every suite. Suite numbering and the
 * 14 × 14 m room plan are preserved, and a saved redesign survives a reload.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.LOFTLIFE_DATA_DIR = mkdtempSync(path.join(os.tmpdir(), 'loftlife-residential-floors-'));

import {
  HOTEL_FLOORS,
  approvedSuiteNumbers,
  roomNumbersForFloor,
  skyPenthouseNumbers,
} from '../../shared/hotel-layout.mjs';
import {
  BUILDING_BOUNDS,
  CORES,
  RESIDENTIAL_ANNEXES,
  allSuiteNumbers,
  levelByNumber,
  levelPlates,
  levelSpaces,
  liftBanksForLevel,
  roomPlanFor,
  suiteEntryPoint,
  suiteNumbersOnLevel,
  suiteStandPoint,
} from '../../shared/resort-architecture.mjs';
import {
  arrivalShellForLevel,
  routeBetween,
  shellAt,
  shellById,
  shellCanEnter,
  shellForDoor,
  suiteShellForRoom,
} from '../../shared/meridian-shells.mjs';
const { db } = await import('../../server/db.mjs');
const { getShellDesign, publishShellDesign } = await import('../../server/meridianDesigns.mjs');

const LOOP = (floor) => `meridian.l${floor}.residential-loop-${floor}`;

test('floors 3–9 are seven 124 m square plates with a central core', () => {
  assert.deepEqual(HOTEL_FLOORS, [3, 4, 5, 6, 7, 8, 9]);
  for (const floor of HOTEL_FLOORS) {
    const level = levelByNumber(floor);
    const plates = levelPlates(level);
    assert.equal(plates.length, 1, `level ${floor} is one plate`);
    assert.deepEqual(plates[0], { x: -62, z: -62, w: 124, d: 124 }, `level ${floor} footprint`);
    assert.ok(plates[0].x >= BUILDING_BOUNDS.x && plates[0].z >= BUILDING_BOUNDS.z);
    const core = CORES['lift-bank-a'];
    assert.ok(core, 'Bank A exists');
    assert.ok(core.x >= plates[0].x && core.x + core.w <= plates[0].x + plates[0].w, `level ${floor} core fits`);
    assert.ok(core.z >= plates[0].z && core.z + core.d <= plates[0].z + plates[0].d);
    assert.ok(level.cores.includes('lift-bank-a'));
    assert.ok(level.cores.includes('lift-bank-b'));
    assert.ok(liftBanksForLevel(floor).length >= 2, `level ${floor} has two lift banks`);
  }
});

test('the public loop is continuous on every floor and the core is not a room', () => {
  for (const floor of HOTEL_FLOORS) {
    const loop = shellById(LOOP(floor));
    assert.ok(loop, `level ${floor} loop shell`);
    assert.ok(loop.parts.length >= 4, `level ${floor} loop is made of linked parts`);
    // Walk the centre line of all four sides; every sample is inside the loop.
    const samples = [];
    for (let t = -46; t <= 46; t += 2) {
      samples.push([t, -46], [t, 46], [-46, t], [46, t]);
    }
    for (const [x, z] of samples) {
      assert.equal(shellAt(floor, x, z)?.id, loop.id, `level ${floor} loop is continuous at ${x},${z}`);
    }
    assert.equal(levelByNumber(floor).spaces.some((space) => space.kind === 'suite' && space.rect.x <= 0 && space.rect.x + space.rect.w >= 0 && space.rect.z <= 0 && space.rect.z + space.rect.d >= 0), false, `level ${floor} core is not a suite`);
  }
});

test('suite inventory preserves 281 approved suites and adds 24 Sky Penthouses', () => {
  assert.equal(approvedSuiteNumbers().length, 281);
  assert.equal(skyPenthouseNumbers().length, 24);
  assert.equal(allSuiteNumbers().length, 305);
  assert.equal(new Set(allSuiteNumbers()).size, 305, 'no suite number is allocated twice');

  for (const floor of [3, 4, 5, 6, 7, 8]) {
    const expected = floor === 7 ? 46 : 47;
    const numbers = suiteNumbersOnLevel(floor);
    assert.equal(numbers.length, expected, `level ${floor} suites`);
    assert.deepEqual(numbers, roomNumbersForFloor(floor));
  }
  for (const number of roomNumbersForFloor(9)) {
    assert.ok(skyPenthouseNumbers().includes(number), `${number} is a Sky Penthouse`);
  }
  assert.equal(roomNumbersForFloor(9).length, 24);
});

test('every suite is a 14 × 14 m room with an entry and a loop stand point', () => {
  for (const floor of HOTEL_FLOORS) {
    const loop = shellById(LOOP(floor));
    for (const number of suiteNumbersOnLevel(floor)) {
      const plan = roomPlanFor(number);
      assert.equal(plan.width, 14, `suite ${number} width`);
      assert.equal(plan.depth, 14, `suite ${number} depth`);

      const shell = suiteShellForRoom(number);
      assert.ok(shell, `suite ${number} shell`);
      assert.equal(shell.rect.w, 14);
      assert.equal(shell.rect.d, 14);
      assert.equal(shell.level, floor);

      const entry = suiteEntryPoint(number);
      const stand = suiteStandPoint(number);
      assert.equal(shellAt(floor, entry.x, entry.z)?.id, shell.id, `suite ${number} entry is inside the suite`);
      assert.equal(shellAt(floor, stand.x, stand.z)?.id, loop.id, `suite ${number} opens onto the loop`);
      assert.ok(shell.exits.some((exit) => exit.to === loop.id || exit.to === loop.id), `suite ${number} returns to the loop`);
    }
  }
});

test('each floor has its approved amenity, lounge and services', () => {
  const expected = {
    3: 'winter-garden',
    4: 'reading-library',
    5: 'residents-fitness',
    6: 'sky-terrace',
    7: 'residents-kitchen',
    8: 'club-lounge',
    9: 'sky-lounge',
  };
  for (const floor of HOTEL_FLOORS) {
    const level = levelByNumber(floor);
    assert.equal(level.annex.id, expected[floor], `level ${floor} designation`);
    assert.ok(level.spaces.some((space) => space.id === `${expected[floor]}-${floor}`));
    assert.ok(level.spaces.some((space) => space.id === `residents-lounge-${floor}`));
    assert.ok(level.spaces.some((space) => space.id === `service-west-${floor}`));
    assert.ok(level.spaces.some((space) => space.id === `service-east-${floor}`));
    assert.ok(RESIDENTIAL_ANNEXES[floor]);
  }
  // Level 9 is the Sky Residences, not a copy of Level 8.
  assert.ok(levelByNumber(9).spaces.some((space) => space.id === 'sky-lounge-9'));
  assert.ok(!levelByNumber(9).spaces.some((space) => space.id === 'club-lounge-9'));
});

test('suite doors resolve to their own shell and back to the loop', () => {
  for (const floor of HOTEL_FLOORS) {
    for (const number of suiteNumbersOnLevel(floor)) {
      const resolved = shellForDoor(`suite-entry:${number}`);
      assert.equal(resolved.shell.id, `meridian.l${floor}.suite-${number}`);
      assert.equal(resolved.from.id, LOOP(floor));
      assert.equal(shellForDoor(`suite-entry:${number}`).shell.roomNumber, number);
    }
  }
  assert.equal(shellForDoor('suite-entry:9999'), null);
});

test('suite access is owner-only and every floor routes to its lift arrival', () => {
  const owner = { userId: 'u-suite-301', role: 'player', suiteNumber: '301' };
  const resident = { userId: 'u-suite-302', role: 'player', suiteNumber: '302' };
  const staff = { userId: 'u-staff', role: 'staff' };
  const suite = shellById('meridian.l3.suite-301');
  assert.equal(shellCanEnter(suite, owner), true);
  assert.equal(shellCanEnter(suite, resident), false);
  assert.equal(shellCanEnter(suite, staff), true);

  for (const floor of HOTEL_FLOORS) {
    const arrival = arrivalShellForLevel(floor);
    assert.ok(arrival, `level ${floor} arrival`);
    assert.ok(routeBetween(arrival.id, LOOP(floor)), `level ${floor} arrival reaches the loop`);
    for (const number of suiteNumbersOnLevel(floor)) {
      const route = routeBetween(arrival.id, suiteShellForRoom(number).id);
      assert.ok(route && route.length >= 2, `${number} is reachable from the lift`);
    }
  }
});

test('a saved suite redesign persists and does not touch its neighbour', () => {
  db.prepare(
    `INSERT INTO users (id, handle, email, password_hash, role, created_at)
     VALUES (?, ?, ?, 'x', 'staff', ?)`
  ).run('u_floor_staff', 'floor_staff', 'floor_staff@example.test', Date.now());
  const staff = { id: 'u_floor_staff', role: 'staff' };

  for (const floor of HOTEL_FLOORS) {
    const [number, neighbour] = suiteNumbersOnLevel(floor);
    const shellId = suiteShellForRoom(number).id;
    const neighbourBefore = getShellDesign(suiteShellForRoom(neighbour).id);
    const before = getShellDesign(shellId);
    const published = publishShellDesign(shellId, {
      materials: { floor: 'veined_marble', wall: 'ink' },
      lighting: { mood: 'night', lux: 90 },
      furniture: ['king_bed', 'reading_chair'],
      features: ['ensuite', 'window_wall'],
    }, staff, { expectedRevision: before.revision });
    assert.equal(published.revision, before.revision + 1, `suite ${number} redesign saves`);

    const reloaded = getShellDesign(shellId);
    assert.equal(reloaded.revision, published.revision, `suite ${number} redesign persists`);
    assert.equal(reloaded.materials.floor, 'veined_marble');
    assert.equal(reloaded.materials.wall, 'ink');
    assert.equal(reloaded.lighting.mood, 'night');
    assert.equal(reloaded.lighting.lux, 90);
    assert.deepEqual(reloaded.furniture, published.furniture);
    assert.ok(reloaded.furniture.includes('king_bed'));
    assert.deepEqual(getShellDesign(suiteShellForRoom(neighbour).id), neighbourBefore, `suite ${neighbour} unchanged`);
  }
});
