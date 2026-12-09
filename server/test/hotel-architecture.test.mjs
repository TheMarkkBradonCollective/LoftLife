/**
 * The architectural package, the room directory and the game must agree.
 *
 * These checks are the acceptance gate for the ten-level Meridian: every
 * drawing is generated from shared/resort-architecture.mjs, the map viewer reads
 * the same module, and the game's galleries, doors and suites must line up with
 * it. A floor that exists in a drawing but not in the game (or the reverse)
 * fails here rather than shipping.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BUILDING_BOUNDS,
  BUILDING_HEIGHT,
  CORES,
  ESCALATORS,
  LEVELS,
  LEVEL_BASEMENT,
  LEVEL_COUNT,
  LEVEL_ENTERTAINMENT,
  LEVEL_LOBBY,
  LEVEL_RESIDENTIAL_FIRST,
  LEVEL_RESIDENTIAL_LAST,
  LEVEL_ROOFTOP,
  SUITE_SIZE,
  SUITE_TYPES,
  allSuiteNumbers,
  buildingSummary,
  coreAlignment,
  directoryForLevel,
  drawingIdForLevel,
  escalatorsForLevel,
  gallerySpaces,
  levelArea,
  levelBounds,
  levelByNumber,
  levelPlates,
  roomPlanFor,
  roomSchedule,
  suiteNumbersOnLevel,
  validateArchitecture,
} from '../../shared/hotel-architecture.mjs';
import {
  GUEST_RESERVE_ROOMS,
  HOTEL_FLOORS,
  HOTEL_TOTAL_ROOMS,
  MAX_GUEST_ROOMS,
  ROOM_SLOTS_PER_FLOOR,
  elevatorStops,
  guestElevatorStops,
  hotelRoomSlots,
  roomNumbersForFloor,
  roomsOnFloor,
} from '../../shared/hotel-layout.mjs';
import {
  HALLWAY_DOOR_WALL_Z,
  RESIDENTIAL_DOOR_SLOTS,
  hallwayDoorStandPoint,
  hallwaySlotForRoom,
} from '../../shared/hotel-door-geometry.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');

const ANY_PLATE = (plates) => (x, z) =>
  plates.some(
    (plate) =>
      x >= plate.x - 0.01 &&
      x <= plate.x + plate.w + 0.01 &&
      z >= plate.z - 0.01 &&
      z <= plate.z + plate.d + 0.01
  );

const rectRight = (rect) => rect.x + rect.w;
const rectBottom = (rect) => rect.z + rect.d;

const sharesEdge = (a, b, tolerance = 0.06) => {
  const overlapX = Math.min(rectRight(a), rectRight(b)) - Math.max(a.x, b.x);
  const overlapZ = Math.min(rectBottom(a), rectBottom(b)) - Math.max(a.z, b.z);
  if (overlapX > tolerance && Math.abs(a.z - rectBottom(b)) <= tolerance) return true;
  if (overlapX > tolerance && Math.abs(rectBottom(a) - b.z) <= tolerance) return true;
  if (overlapZ > tolerance && Math.abs(a.x - rectRight(b)) <= tolerance) return true;
  if (overlapZ > tolerance && Math.abs(rectRight(a) - b.x) <= tolerance) return true;
  return false;
};

test('the canonical architecture is internally consistent', () => {
  assert.deepEqual(validateArchitecture(), []);
  assert.equal(LEVELS.length, LEVEL_COUNT);
  assert.equal(LEVEL_COUNT, 10);
  assert.deepEqual(
    LEVELS.map((level) => level.number),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
  );
  for (const level of LEVELS) {
    assert.ok(level.spaces.length > 0, `level ${level.number} has spaces`);
    assert.ok(level.plates.length > 0, `level ${level.number} has plates`);
    for (const plate of levelPlates(level)) {
      assert.ok(plate.w > 0 && plate.d > 0, `level ${level.number} has a real plate`);
    }
    const inside = ANY_PLATE(levelPlates(level));
    for (const space of level.spaces) {
      const cx = space.rect.x + space.rect.w / 2;
      const cz = space.rect.z + space.rect.d / 2;
      assert.ok(inside(cx, cz), `level ${level.number} ${space.id} sits on its plates`);
    }
  }
  assert.equal(levelByNumber(LEVEL_BASEMENT).label, 'B1');
  assert.equal(levelByNumber(LEVEL_BASEMENT).use, 'retail');
  assert.equal(levelByNumber(LEVEL_LOBBY).use, 'public');
  assert.equal(levelByNumber(LEVEL_ENTERTAINMENT).use, 'entertainment');
  assert.equal(levelByNumber(LEVEL_ROOFTOP).use, 'recreation');
  for (let floor = LEVEL_RESIDENTIAL_FIRST; floor <= LEVEL_RESIDENTIAL_LAST; floor += 1) {
    assert.equal(levelByNumber(floor).use, 'residential');
  }
});

test('the building is enormous, non-square and steps back as it rises', () => {
  const summary = buildingSummary();
  assert.equal(summary.levels, 10);
  assert.equal(summary.suites, HOTEL_TOTAL_ROOMS);
  assert.equal(summary.guestRooms, MAX_GUEST_ROOMS);
  assert.equal(summary.residentialFloors, HOTEL_FLOORS.length);
  assert.equal(BUILDING_BOUNDS.w, 212);
  assert.equal(BUILDING_BOUNDS.d, 144);
  assert.notEqual(BUILDING_BOUNDS.w, BUILDING_BOUNDS.d, 'the footprint is not square');
  assert.ok(BUILDING_HEIGHT >= 45, 'the building rises high enough for nine upper levels');

  const basement = levelArea(levelByNumber(LEVEL_BASEMENT));
  const lobby = levelArea(levelByNumber(LEVEL_LOBBY));
  const casino = levelArea(levelByNumber(LEVEL_ENTERTAINMENT));
  const rooftop = levelArea(levelByNumber(LEVEL_ROOFTOP));
  assert.ok(basement >= 15000, `the marketplace plate is substantial (${basement} m2)`);
  assert.ok(basement > lobby && lobby > casino, 'the podium steps back with height');
  assert.ok(casino > 12000, `the entertainment floor keeps a full plate (${casino} m2)`);
  assert.ok(rooftop > 8000, `the rooftop deck is a destination (${rooftop} m2)`);
  assert.ok(levelByNumber(LEVEL_BASEMENT).plates.length >= 5, 'the basement is multi-wing');
  assert.ok(levelByNumber(LEVEL_LOBBY).plates.length >= 6, 'the lobby is multi-wing');
  assert.ok(levelByNumber(LEVEL_ENTERTAINMENT).plates.length >= 3, 'the casino is multi-wing');
});

test('vertical cores align and every core fits every level it serves', () => {
  const there = coreAlignment();
  assert.ok(there.length >= 10, 'the building has several vertical cores');
  for (const core of there) {
    for (const levelNumber of core.serves) {
      const plates = levelPlates(levelByNumber(levelNumber));
      const inside = ANY_PLATE(plates);
      assert.ok(inside(core.x, core.z), `${core.id} north-west corner on level ${levelNumber}`);
      assert.ok(
        inside(core.x + core.w, core.z + core.d),
        `${core.id} south-east corner on level ${levelNumber}`
      );
    }
  }
  // Public lift banks at the atrium, one per residential wing, and a service lift.
  assert.deepEqual(CORES['lift-atrium-north'].serves, [0, 1, 2, 9]);
  assert.deepEqual(CORES['lift-atrium-south'].serves, [0, 1, 2]);
  // The plus-shaped L2 is served by the two atrium banks only.
  for (const id of ['lift-west', 'lift-east']) {
    assert.deepEqual(CORES[id].serves, [0, 1, 3, 4, 5, 6, 7, 8]);
  }
  assert.deepEqual(CORES['lift-rear'].serves, [0, 1, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(CORES['lift-service'].serves, [0, 1]);

  // Stairs: three full-height escape stairs (skipping lift-only L2), plus the
  // short atrium stair.
  for (const id of ['stair-west', 'stair-east', 'stair-rear']) {
    assert.deepEqual(CORES[id].serves, [0, 1, 3, 4, 5, 6, 7, 8, 9]);
  }
  assert.deepEqual(CORES['stair-atrium'].serves, [0, 1]);
  for (const core of Object.values(CORES)) {
    if (core.kind === 'stair') assert.ok(!core.serves.includes(2), `${core.id} must not reach L2`);
  }

  // Every level is served by at least one lift that also serves the lobby.
  for (const level of LEVELS) {
    const lifts = Object.values(CORES).filter(
      (core) => core.kind === 'elevator' && core.serves.includes(level.number)
    );
    assert.ok(lifts.length > 0, `level ${level.number} has a lift`);
    if (level.number !== 1) {
      assert.ok(
        lifts.some((core) => core.serves.includes(1)),
        `level ${level.number} is reachable from the lobby by lift`
      );
    }
  }
});

test('two escalators link the marketplace to the lobby', () => {
  const escalators = Object.values(ESCALATORS);
  assert.equal(escalators.length, 2);
  for (const escalator of escalators) {
    assert.equal(escalator.from, LEVEL_BASEMENT);
    assert.equal(escalator.to, LEVEL_LOBBY);
    assert.ok(escalatorsForLevel(LEVEL_BASEMENT).some((entry) => entry.id === escalator.id));
    assert.ok(escalatorsForLevel(LEVEL_LOBBY).some((entry) => entry.id === escalator.id));
    const below = ANY_PLATE(levelPlates(levelByNumber(LEVEL_BASEMENT)));
    const above = ANY_PLATE(levelPlates(levelByNumber(LEVEL_LOBBY)));
    assert.ok(below(escalator.downLanding.x, escalator.downLanding.z), `${escalator.id} lands on B1`);
    assert.ok(above(escalator.upLanding.x, escalator.upLanding.z), `${escalator.id} lands in the lobby`);
  }
});

test('the elevator serves every level from the marketplace to the rooftop', () => {
  const stops = elevatorStops();
  const ids = stops.map((stop) => stop.id);
  assert.deepEqual(ids, [9, 8, 7, 6, 5, 4, 3, 2, 'L', 'B1']);
  assert.equal(new Set(ids).size, 10, 'ten distinct stops');
  for (let level = 2; level <= 9; level += 1) {
    assert.ok(ids.includes(level), `level ${level} is a stop`);
  }
  assert.ok(ids.includes('L'));
  assert.ok(ids.includes('B1'));
  // A guest sees the lobby, the marketplace, the casino level and the
  // residential floor that holds the suite they were allocated.
  assert.deepEqual(guestElevatorStops('311').map((stop) => stop.id), [3, 2, 'L', 'B1']);
  assert.deepEqual(guestElevatorStops('811').map((stop) => stop.id), [8, 2, 'L', 'B1']);
});

test('the marketplace is a full underground shopping level', () => {
  const level = levelByNumber(LEVEL_BASEMENT);
  const ids = new Set(level.spaces.map((space) => space.id));
  for (const id of [
    'market-promenade',
    'market-cross-west',
    'market-cross-east',
    'home-promenade',
    'market-metro-hall',
    // Fashion Row
    'fashion-atelier',
    'fashion-denim',
    'fashion-footwear',
    'fashion-accessories',
    'fashion-tailoring',
    'fashion-preview',
    'fashion-boutique-a',
    'fashion-boutique-b',
    // Beauty Row
    'beauty-salon',
    'beauty-barber',
    'beauty-makeup',
    'beauty-studio',
    'beauty-retail',
    'beauty-waiting',
    // Home & Living
    'market-home-furniture',
    'market-home-living',
    'market-home-showroom',
    'market-home-lighting',
    // Food, convenience entertainment and back of house
    'market-food-hall',
    'market-kitchen',
    'market-convenience',
    'market-arcade',
    'market-restrooms',
    'market-storage',
    'market-staff',
    'market-maintenance',
    'market-loading',
  ]) {
    assert.ok(ids.has(id), `the marketplace has ${id}`);
  }
  const suites = level.spaces.filter((space) => space.kind === 'suite');
  assert.equal(suites.length, 0, 'the basement carries no residential suites');
  assert.equal(directoryForLevel(LEVEL_BASEMENT).suites, 0);
  assert.ok(
    level.spaces.filter((space) => space.kind === 'amenity').length >= 20,
    'the marketplace holds a real tenancy mix'
  );
});

test('Level 1 is a non-square composite of public plates', () => {
  const lobby = levelByNumber(LEVEL_LOBBY);
  assert.ok(lobby.plates.length >= 6, 'level 1 is composed of several plates');
  const ids = new Set(lobby.spaces.map((space) => space.id));
  for (const id of [
    'arrival-porch',
    'arrival-hall',
    'atrium-hall',
    'lift-lobby',
    'reception',
    'concierge',
    'lobby-lounge',
    'lobby-bar',
    'information',
    'guest-services',
    'lobby-restrooms',
    'retail-hall',
    'retail-showroom',
    'retail-boutique',
    'dining-hall',
    'grand-restaurant',
    'food-hall',
    'cafe',
    'dining-terrace',
    'kitchen-hot',
    'rear-concourse',
    'security',
    'management',
    'back-of-house',
    'spa-lobby',
    'spa-treatment',
    'spa-lounge',
  ]) {
    assert.ok(ids.has(id), `lobby has ${id}`);
  }
  const publicPlates = new Set(lobby.plates.map((plate) => `${plate.x},${plate.z}`));
  assert.ok(publicPlates.size >= 6, 'the plates are at distinct positions, not one box');
});

test('Level 2 is the approved plus footprint with four destination wings', () => {
  const level = levelByNumber(LEVEL_ENTERTAINMENT);
  assert.equal(level.plates.length, 5, 'the plus is the centre plus four arms');
  const bounds = levelBounds(level);
  assert.equal(bounds.w, 124, 'the plus is 124 m east-west');
  assert.equal(bounds.d, 124, 'the plus is 124 m north-south');
  assert.equal(level.height, 12, 'L2 is 12.0 m floor-to-floor');
  assert.equal(level.clear, 10.2, 'L2 has 10.2 m clear');
  assert.ok(level.height > levelByNumber(LEVEL_LOBBY).height, 'L2 is taller than L1');

  const ids = new Set(level.spaces.map((space) => space.id));
  for (const id of [
    'casino-entry',
    'theatre',
    'theatre-foyer',
    'nightclub',
    'club-lounge',
    'vip-lounge',
    'gaming-hall',
    'casino-promenade',
    'high-limit',
    'private-room-1',
    'private-room-2',
    'cashier',
    'cannabis-lounge',
    'cannabis-salon',
    'cannabis-entry',
    'arcade-hall',
    'music-venue',
    'ent-event-space',
    'ent-bar',
  ]) {
    assert.ok(ids.has(id), `entertainment level has ${id}`);
  }

  const byId = (id) => level.spaces.find((space) => space.id === id).rect;
  assert.ok(byId('theatre').z + byId('theatre').d <= 0, 'the Theatre is the north arm');
  assert.ok(byId('nightclub').z >= 0, 'the Nightclub is the south arm');
  assert.ok(byId('gaming-hall').x + byId('gaming-hall').w <= 0, 'the Casino is the west wing');
  assert.ok(byId('cannabis-lounge').x >= 0, 'the Cannabis Lounge is the east wing');
  assert.deepEqual(level.cores.sort(), ['lift-atrium-north', 'lift-atrium-south']);
  assert.equal(level.plates.reduce((sum, plate) => sum + plate.w * plate.d, 0), levelArea(level));
});

test('the rooftop is a full resort deck: pool, cabanas, bar, changing and restrooms', () => {
  const level = levelByNumber(LEVEL_ROOFTOP);
  const pool = level.spaces.find((space) => space.id === 'roof-pool');
  assert.ok(pool);
  assert.equal(pool.rect.w, 36);
  assert.equal(pool.rect.d, 20);
  assert.ok(pool.rect.w * pool.rect.d >= 600, 'the pool is a real destination');
  const ids = new Set(level.spaces.map((space) => space.id));
  for (const id of [
    'roof-arrival',
    'roof-pool',
    'roof-deck-west',
    'roof-deck-east',
    'roof-cabanas',
    'roof-bar',
    'roof-changing',
    'roof-restrooms',
    'roof-maintenance',
    'roof-garden',
    'roof-sky-lounge',
    'roof-viewing-terrace',
    'roof-dining',
    'roof-social-lounge',
    'roof-event-deck',
  ]) {
    assert.ok(ids.has(id), `rooftop has ${id}`);
  }
});

test('every residential level has its own suite gallery and numbered rooms', () => {
  for (const floor of HOTEL_FLOORS) {
    const spaces = gallerySpaces(floor);
    const spine = spaces.find((space) => space.id === `gallery-${floor}-spine`);
    assert.ok(spine, `level ${floor} has its gallery spine`);
    assert.ok(spine.rect.w >= 170, `level ${floor} spine spans the wings`);
    assert.equal(spine.rect.d, 8.4, `level ${floor} gallery keeps a real corridor width`);
    const rear = spaces.find((space) => space.id === `gallery-${floor}-rear`);
    assert.ok(rear, `level ${floor} has its rear gallery`);
    const suites = spaces.filter((space) => space.kind === 'suite');
    assert.equal(suites.length, roomsOnFloor(floor), `level ${floor} suite entries`);
    assert.equal(directoryForLevel(floor).suites, roomsOnFloor(floor));
    const numbers = new Set(suiteNumbersOnLevel(floor));
    assert.equal(numbers.size, roomsOnFloor(floor));
    for (const suite of suites) {
      const number = suite.id.replace('suite-', '');
      assert.ok(numbers.has(number), `level ${floor} suite ${number} is in the layout`);
      assert.ok(roomNumbersForFloor(floor).includes(number));
      assert.equal(suite.door.width, 0.96);
    }
  }
  assert.equal(roomsOnFloor(LEVEL_RESIDENTIAL_FIRST), ROOM_SLOTS_PER_FLOOR);
  assert.equal(
    roomsOnFloor(7),
    ROOM_SLOTS_PER_FLOOR - 1,
    'Level 7 trades one suite for the housekeeping store'
  );
});

test('suite door markers match the corridor geometry the game builds', () => {
  const wings = new Set();
  for (const floor of HOTEL_FLOORS) {
    const gallery = gallerySpaces(floor);
    const corridors = gallery.filter((space) => space.kind === 'circulation');
    for (const space of gallery) {
      if (space.kind !== 'suite') continue;
      const number = space.id.replace('suite-', '');
      const slot = hallwaySlotForRoom(number);
      assert.ok(slot, `suite ${number} has a physical slot`);
      assert.equal(slot.floor, floor);
      wings.add(slot.wing);
      if (slot.side === 'end') {
        // The last central suite sits in the gallery end wall, which the
        // drawing calls the east wall.
        assert.equal(space.door.wall, 'east', `suite ${number} end wall`);
      } else {
        assert.equal(space.door.wall, slot.side, `suite ${number} door wall`);
      }
      if (slot.side === 'north' || slot.side === 'south') {
        assert.equal(Math.abs(slot.z), HALLWAY_DOOR_WALL_Z, `suite ${number} sits on the gallery wall`);
        assert.ok(Math.abs(space.door.at - slot.x) < 1e-6, `suite ${number} door centre`);
      } else if (slot.side === 'west' || slot.side === 'east') {
        assert.ok(Math.abs(space.door.at - slot.z) < 1e-6, `suite ${number} door centre`);
      } else {
        assert.equal(slot.side, 'end');
        assert.equal(slot.z, 0);
        assert.equal(slot.x, 11.96);
      }
      // The corridor-side standing point is derived from the slot, never hardcoded.
      const stand = hallwayDoorStandPoint(slot);
      assert.ok(stand, `suite ${number} has a corridor standing point`);
      assert.ok(
        corridors.some(
          (corridor) =>
            stand.x >= corridor.rect.x - 0.01 &&
            stand.x <= corridor.rect.x + corridor.rect.w + 0.01 &&
            stand.z >= corridor.rect.z - 0.01 &&
            stand.z <= corridor.rect.z + corridor.rect.d + 0.01
        ),
        `suite ${number} is approached from a real gallery`
      );
      // Every suite entry meets its gallery: the vestibule either abuts the
      // corridor or is cut through the corridor wall.
      const meetsGallery = corridors.some((corridor) => {
        if (sharesEdge(space.rect, corridor.rect)) return true;
        const b = corridor.rect;
        const overlapX = Math.min(rectRight(space.rect), rectRight(b)) - Math.max(space.rect.x, b.x);
        const overlapZ = Math.min(rectBottom(space.rect), rectBottom(b)) - Math.max(space.rect.z, b.z);
        return overlapX > 0.5 && overlapZ > 0.5;
      });
      assert.ok(meetsGallery, `suite ${number} opens off its gallery`);
    }
  }
  assert.deepEqual([...wings].sort(), ['central', 'east', 'rear', 'west']);
  assert.equal(RESIDENTIAL_DOOR_SLOTS.length, ROOM_SLOTS_PER_FLOOR);
});

test('every suite has its own 14 m x 14 m plan with bathroom, closet and entry', () => {
  const numbers = allSuiteNumbers();
  assert.equal(numbers.length, HOTEL_TOTAL_ROOMS);
  assert.deepEqual(
    numbers,
    hotelRoomSlots().map((slot) => slot.number)
  );
  const typeIds = new Set(Object.keys(SUITE_TYPES));
  for (const number of numbers) {
    const plan = roomPlanFor(number);
    assert.ok(plan, `suite ${number} has a plan`);
    assert.equal(plan.width, SUITE_SIZE);
    assert.equal(plan.depth, SUITE_SIZE);
    assert.equal(plan.area, SUITE_SIZE * SUITE_SIZE);
    assert.equal(plan.entry.wall, 'west');
    assert.equal(plan.bathroomDoor.wall, 'north');
    assert.ok(typeIds.has(plan.type.id), `suite ${number} has a real suite type`);
    const bathroom = plan.zones.find((zone) => zone.id === 'bathroom');
    assert.ok(bathroom.rect.w >= 3.4 && bathroom.rect.d >= 3.4);
    for (const zoneId of ['entry', 'bathroom', 'sleeping', 'living', 'window']) {
      assert.ok(plan.zones.some((zone) => zone.id === zoneId), `suite ${number} has ${zoneId}`);
    }
    assert.ok(plan.fixtures.some((fixture) => fixture.kind === 'wc'));
    assert.ok(plan.fixtures.some((fixture) => fixture.id === 'wardrobe'));
    assert.ok(plan.fixtures.some((fixture) => fixture.id === 'bed'));
  }
  assert.equal(new Set(numbers).size, numbers.length);
});

test('the room schedule and the directory agree with the game layout', () => {
  const rows = roomSchedule();
  assert.equal(rows.length, HOTEL_TOTAL_ROOMS);
  const counts = rows.reduce((tally, row) => {
    tally[row.status] = (tally[row.status] ?? 0) + 1;
    return tally;
  }, {});
  assert.equal(counts['Guest room'], MAX_GUEST_ROOMS);
  assert.ok(counts['Resident suite'] > 0);
  assert.equal(
    (counts['Resident suite'] ?? 0) + (counts['Guest room'] ?? 0) + (counts['Signature suite'] ?? 0),
    HOTEL_TOTAL_ROOMS
  );
  const guestNumbers = new Set(GUEST_RESERVE_ROOMS);
  for (const row of rows) {
    assert.ok(HOTEL_FLOORS.includes(row.floor));
    assert.ok(roomNumbersForFloor(row.floor).includes(row.number));
    assert.ok(directoryForLevel(row.floor).spaces.some((space) => space.id === `suite-${row.number}`));
    if (row.status === 'Guest room') assert.ok(guestNumbers.has(row.number), `${row.number} is a guest room`);
    assert.equal(row.width, SUITE_SIZE);
    assert.equal(row.depth, SUITE_SIZE);
  }
  const directory = directoryForLevel(LEVEL_ROOFTOP);
  assert.ok(directory.spaces.some((space) => space.id === 'roof-pool'));
  assert.equal(directory.suites, 0);
});

test('each residential level has its own adjoining programme', () => {
  const signatures = new Set();
  for (const floor of HOTEL_FLOORS) {
    const level = levelByNumber(floor);
    assert.ok(level.plates.length >= 4, `level ${floor} has galleries plus its annex`);
    assert.ok(level.annex, `level ${floor} names its annex`);
    assert.ok(level.annex.spaces.length > 0, `level ${floor} annex has rooms`);
    signatures.add(level.spaces.map((space) => space.name).join('|'));
    for (const coreId of ['lift-west', 'lift-east', 'lift-rear', 'stair-west', 'stair-east', 'stair-rear']) {
      assert.ok(level.cores.includes(coreId), `level ${floor} is served by ${coreId}`);
    }
  }
  assert.equal(signatures.size, HOTEL_FLOORS.length, 'no two residential floors repeat');
});

test('the level rooms never overlap another room', () => {
  for (const level of LEVELS) {
    const rooms = level.spaces.filter(
      (space) => space.kind === 'amenity' || space.kind === 'service'
    );
    for (let i = 0; i < rooms.length; i += 1) {
      for (let j = i + 1; j < rooms.length; j += 1) {
        const a = rooms[i].rect;
        const b = rooms[j].rect;
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const overlapZ = Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z);
        assert.ok(
          overlapX <= 0.01 || overlapZ <= 0.01,
          `level ${level.number}: ${rooms[i].id} overlaps ${rooms[j].id}`
        );
      }
    }
  }
});

test('the architectural drawing set covers all ten levels and all suites', () => {
  const dir = path.join(root, 'docs/architecture');
  const sheets = fs.readdirSync(dir).filter((name) => name.endsWith('.svg'));
  assert.ok(sheets.some((name) => /overview\.svg$/.test(name)), 'overview drawing');
  assert.ok(sheets.some((name) => /directory\.svg$/.test(name)), 'room schedule drawing');
  for (const level of LEVELS) {
    const file = path.join(dir, `${drawingIdForLevel(level.number)}.svg`);
    assert.ok(fs.existsSync(file), `level ${level.number} drawing (${path.basename(file)})`);
    const svg = fs.readFileSync(file, 'utf8');
    assert.ok(
      svg.includes(level.label) || svg.includes(String(level.number)),
      `level ${level.number} drawing names its level`
    );
    assert.match(svg, /SCALE 1:250/);
  }
  for (const number of allSuiteNumbers()) {
    const file = path.join(dir, 'rooms', `A-${number}.svg`);
    assert.ok(fs.existsSync(file), `suite ${number} drawing`);
    const svg = fs.readFileSync(file, 'utf8');
    assert.ok(svg.includes(`SUITE ${number}`), `suite ${number} title`);
    assert.match(svg, /SCALE 1:50/);
  }
  const roomFiles = fs.readdirSync(path.join(dir, 'rooms')).filter((name) => name.endsWith('.svg'));
  assert.equal(roomFiles.length, HOTEL_TOTAL_ROOMS);
});
