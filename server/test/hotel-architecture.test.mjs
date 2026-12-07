/**
 * The architectural package, the room directory and the game must agree.
 *
 * These checks are the acceptance gate for the nine-level building: every
 * drawing is generated from shared/hotel-architecture.mjs, the map viewer reads
 * the same module, and the game's corridor, doors and suites must line up with
 * it. A floor that exists in a drawing but not in the game (or the reverse)
 * fails here rather than shipping.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CORES,
  LEVELS,
  LEVEL_COUNT,
  LEVEL_ENTERTAINMENT,
  LEVEL_LOBBY,
  LEVEL_RESIDENTIAL_FIRST,
  LEVEL_RESIDENTIAL_LAST,
  LEVEL_ROOFTOP,
  SUITE_SIZE,
  allSuiteNumbers,
  buildingSummary,
  coreAlignment,
  directoryForLevel,
  gallerySpaces,
  levelByNumber,
  roomPlanFor,
  roomSchedule,
  validateArchitecture,
} from '../../shared/hotel-architecture.mjs';
import {
  HOTEL_FLOORS,
  HOTEL_TOTAL_ROOMS,
  elevatorStops,
  guestElevatorStops,
  hotelRoomSlots,
  roomNumbersForFloor,
  roomsOnFloor,
} from '../../shared/hotel-layout.mjs';
import {
  HALLWAY_DOOR_WALL_Z,
  HALLWAY_DOOR_X,
  HALLWAY_HALF_X,
  HALLWAY_HALF_Z,
  hallwaySlotForRoom,
} from '../../shared/hotel-door-geometry.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');

test('the canonical architecture is internally consistent', () => {
  assert.deepEqual(validateArchitecture(), []);
  assert.equal(LEVELS.length, LEVEL_COUNT);
  assert.equal(LEVEL_COUNT, 9);
  for (let number = 1; number <= 9; number += 1) {
    const level = levelByNumber(number);
    assert.ok(level, `level ${number} exists`);
    assert.ok(level.spaces.length > 0, `level ${number} has spaces`);
    assert.ok(level.plate.w > 0 && level.plate.d > 0);
  }
  assert.equal(levelByNumber(LEVEL_LOBBY).use, 'public');
  assert.equal(levelByNumber(LEVEL_ENTERTAINMENT).use, 'entertainment');
  assert.equal(levelByNumber(LEVEL_ROOFTOP).use, 'recreation');
  for (let floor = LEVEL_RESIDENTIAL_FIRST; floor <= LEVEL_RESIDENTIAL_LAST; floor += 1) {
    assert.equal(levelByNumber(floor).use, 'residential');
  }
});

test('vertical cores align and every core fits every level it serves', () => {
  const summary = buildingSummary();
  assert.equal(summary.levels, 9);
  assert.equal(summary.suites, 65);
  for (const core of coreAlignment()) {
    for (const levelNumber of core.serves) {
      const plate = levelByNumber(levelNumber).plate;
      assert.ok(core.x >= plate.x, `${core.id} west edge on level ${levelNumber}`);
      assert.ok(core.z >= plate.z, `${core.id} north edge on level ${levelNumber}`);
      assert.ok(core.x + core.w <= plate.x + plate.w, `${core.id} east edge on level ${levelNumber}`);
      assert.ok(core.z + core.d <= plate.z + plate.d, `${core.id} south edge on level ${levelNumber}`);
    }
  }
  // The public lift reaches the lobby, the casino and the rooftop.
  assert.deepEqual(CORES['elevator-main'].serves, [1, 2, 9]);
  // The gallery lift reaches every residential level.
  assert.deepEqual(CORES['elevator-gallery'].serves, HOTEL_FLOORS);
});

test('the elevator serves every level from the lobby to the rooftop', () => {
  const stops = elevatorStops();
  const ids = stops.map((stop) => stop.id);
  assert.deepEqual(ids, [9, 8, 7, 6, 5, 4, 3, 2, 'L']);
  assert.equal(new Set(ids).size, 9, 'nine distinct stops');
  for (let level = 2; level <= 9; level += 1) {
    assert.ok(ids.includes(level), `level ${level} is a stop`);
  }
  assert.ok(ids.includes('L'));
  // A guest sees the lobby, the casino level and the residential floor that
  // holds the suite they were allocated, not a fixed guest floor.
  assert.deepEqual(guestElevatorStops('311').map((stop) => stop.id), [3, 2, 'L']);
  assert.deepEqual(guestElevatorStops('811').map((stop) => stop.id), [8, 2, 'L']);
});

test('every residential level has its own suite gallery and numbered rooms', () => {
  for (const floor of HOTEL_FLOORS) {
    const spaces = gallerySpaces(floor);
    const corridor = spaces.find((space) => space.kind === 'circulation' && space.rect.w === 24);
    assert.ok(corridor, `level ${floor} has the 24 m gallery`);
    assert.equal(corridor.rect.w, HALLWAY_HALF_X * 2);
    assert.equal(corridor.rect.d, HALLWAY_HALF_Z * 2);
    const suites = spaces.filter((space) => space.kind === 'suite');
    assert.equal(suites.length, roomsOnFloor(floor), `level ${floor} suite entries`);
    assert.equal(directoryForLevel(floor).suites, roomsOnFloor(floor));
    for (const suite of suites) {
      const number = suite.id.replace('suite-', '');
      assert.ok(roomNumbersForFloor(floor).includes(number));
      assert.equal(suite.door.width, 0.96);
    }
  }
});

test('suite door markers match the corridor geometry the game builds', () => {
  for (const floor of HOTEL_FLOORS) {
    for (const space of gallerySpaces(floor)) {
      if (space.kind !== 'suite') continue;
      const number = space.id.replace('suite-', '');
      const slot = hallwaySlotForRoom(number);
      assert.ok(slot, `suite ${number} has a physical slot`);
      assert.equal(slot.floor, floor);
      if (slot.side === 'end') {
        assert.equal(slot.z, 0);
      } else {
        assert.equal(slot.z, slot.side === 'north' ? -HALLWAY_DOOR_WALL_Z : HALLWAY_DOOR_WALL_Z);
        assert.ok(HALLWAY_DOOR_X.includes(slot.x), `suite ${number} uses a real door centre`);
      }
      assert.equal(space.door.width, 0.96);
    }
  }
});

test('every suite has its own 14 m x 14 m plan with bathroom, closet and entry', () => {
  const numbers = allSuiteNumbers();
  assert.equal(numbers.length, 65);
  assert.equal(HOTEL_TOTAL_ROOMS, 65);
  assert.deepEqual(
    numbers,
    hotelRoomSlots().map((slot) => slot.number)
  );
  for (const number of numbers) {
    const plan = roomPlanFor(number);
    assert.ok(plan, `suite ${number} has a plan`);
    assert.equal(plan.width, SUITE_SIZE);
    assert.equal(plan.depth, SUITE_SIZE);
    assert.equal(plan.area, SUITE_SIZE * SUITE_SIZE);
    assert.equal(plan.entry.wall, 'west');
    assert.equal(plan.bathroomDoor.wall, 'north');
    const bathroom = plan.zones.find((zone) => zone.id === 'bathroom');
    assert.ok(bathroom.rect.w >= 3.4 && bathroom.rect.d >= 3.4);
    assert.ok(plan.fixtures.some((fixture) => fixture.kind === 'wc'));
    assert.ok(plan.fixtures.some((fixture) => fixture.id === 'wardrobe'));
    assert.ok(plan.fixtures.some((fixture) => fixture.id === 'bed'));
  }
  assert.equal(new Set(numbers).size, numbers.length);
});

test('the room schedule and the directory agree with the game layout', () => {
  const rows = roomSchedule();
  assert.equal(rows.length, 65);
  assert.equal(rows.filter((row) => row.status === 'Resident suite').length, 64);
  assert.equal(rows.filter((row) => row.status === 'Signature suite').length, 1);
  for (const row of rows) {
    assert.ok(HOTEL_FLOORS.includes(row.floor));
    assert.ok(roomNumbersForFloor(row.floor).includes(row.number));
    assert.ok(directoryForLevel(row.floor).spaces.some((space) => space.id === `suite-${row.number}`));
  }
  const directory = directoryForLevel(LEVEL_ROOFTOP);
  assert.ok(directory.spaces.some((space) => space.id === 'roof-pool'));
});

test('the lobby carries the resort amenities and the four east amenity doors', () => {
  const lobby = levelByNumber(LEVEL_LOBBY);
  const ids = lobby.spaces.map((space) => space.id);
  for (const id of [
    'lobby-entrance',
    'lobby-reception',
    'lobby-atrium',
    'lobby-lounge-north',
    'lobby-restrooms',
    'lobby-elevator-bank',
    'lobby-casino-door',
    'lobby-food-court-door',
    'lobby-boutique-door',
    'lobby-offices-door',
  ]) {
    assert.ok(ids.includes(id), `lobby has ${id}`);
  }
});

test('the entertainment level has distinct gaming, VIP, lounge and service zones', () => {
  const level = levelByNumber(LEVEL_ENTERTAINMENT);
  const ids = level.spaces.map((space) => space.id);
  for (const id of [
    'casino-slots',
    'casino-tables',
    'casino-poker',
    'casino-high-limit',
    'casino-vip-suites',
    'casino-cascade',
    'casino-restrooms',
    'casino-storage',
    'casino-elevator',
  ]) {
    assert.ok(ids.includes(id), `entertainment level has ${id}`);
  }
});

test('the rooftop is a full resort deck: pool, cabanas, bar, changing and restrooms', () => {
  const level = levelByNumber(LEVEL_ROOFTOP);
  const pool = level.spaces.find((space) => space.id === 'roof-pool');
  assert.ok(pool);
  assert.equal(pool.rect.w, 22);
  assert.equal(pool.rect.d, 14);
  const ids = level.spaces.map((space) => space.id);
  for (const id of [
    'roof-cabanas',
    'roof-bar',
    'roof-changing',
    'roof-restrooms',
    'roof-maintenance',
    'roof-arrival',
    'roof-landscape',
  ]) {
    assert.ok(ids.includes(id), `rooftop has ${id}`);
  }
});

test('the architectural drawing set covers all nine levels and all 65 suites', () => {
  const dir = path.join(root, 'docs/architecture');
  assert.ok(fs.existsSync(path.join(dir, 'A-00-overview.svg')), 'overview drawing');
  assert.ok(fs.existsSync(path.join(dir, 'A-10-directory.svg')), 'room schedule drawing');
  for (let level = 1; level <= 9; level += 1) {
    const file = path.join(dir, `A-${String(level).padStart(2, '0')}.svg`);
    assert.ok(fs.existsSync(file), `level ${level} drawing`);
    const svg = fs.readFileSync(file, 'utf8');
    assert.match(svg, new RegExp(`LEVEL ${level}`));
    assert.match(svg, /SCALE 1:200/);
  }
  for (const number of allSuiteNumbers()) {
    const file = path.join(dir, 'rooms', `A-${number}.svg`);
    assert.ok(fs.existsSync(file), `suite ${number} drawing`);
    const svg = fs.readFileSync(file, 'utf8');
    assert.match(svg, new RegExp(`SUITE ${number}`));
    assert.match(svg, /SCALE 1:50/);
  }
  const roomFiles = fs.readdirSync(path.join(dir, 'rooms')).filter((name) => name.endsWith('.svg'));
  assert.equal(roomFiles.length, 65);
});
