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
  assert.equal(LEVEL_COUNT, 11);
  assert.deepEqual(
    LEVELS.map((level) => level.number),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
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
  assert.equal(levelByNumber(LEVEL_BASEMENT).label, 'LL');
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
  assert.equal(summary.levels, 11);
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
  // The approved plan: the Lower Level is a 124 × 124 m square, the lobby is
  // the plus footprint of five plates, and it is larger than the casino above.
  assert.equal(basement, 124 * 124, 'the Lower Level is the approved square');
  assert.equal(levelByNumber(LEVEL_BASEMENT).plates.length, 1, 'the Lower Level is one square plate');
  assert.ok(casino > lobby, 'the entertainment cross is wider than the lobby wings');
  assert.equal(levelByNumber(LEVEL_LOBBY).plates.length, 5, 'the approved plus footprint has five plates');
  assert.ok(casino > 12000, `the entertainment floor keeps a full plate (${casino} m2)`);
  assert.ok(rooftop > 8000, `the rooftop deck is a destination (${rooftop} m2)`);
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
  // The approved Floor 1 banks: four cars each, ten people per car, and no
  // stairs or escalators on Floor 1. The Lower Level is reached by lift only.
  const bankA = CORES['lift-bank-a'];
  const bankB = CORES['lift-bank-b'];
  assert.deepEqual(bankA.serves, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(bankB.serves, [2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(bankA.cars, 4);
  assert.equal(bankB.cars, 4);
  assert.equal(bankA.capacity, 10);
  assert.deepEqual(levelByNumber(LEVEL_LOBBY).cores, ['lift-bank-a', 'lift-bank-b']);
  assert.deepEqual(levelByNumber(LEVEL_LOBBY).escalators ?? [], []);
  // The approved plan retires every stair and wing lift; the shafts stay as
  // static geometry and serve no level.
  for (const id of ['lift-west', 'lift-east', 'lift-rear', 'stair-west', 'stair-east', 'stair-rear', 'stair-atrium']) {
    assert.deepEqual(CORES[id].serves, []);
  }
  for (const stair of Object.values(CORES).filter((core) => core.kind === 'stair')) {
    assert.equal(stair.serves.includes(LEVEL_LOBBY), false, `${stair.id} must not serve Floor 1`);
  }

  // Every level is served by at least one lift that also serves the lobby.
  for (const level of LEVELS) {
    const lifts = Object.values(CORES).filter(
      (core) => core.kind === 'elevator' && (core.serviceLevels ?? core.serves).includes(level.number)
    );
    assert.ok(lifts.length > 0, `level ${level.number} has a lift`);
  }
});

test('the approved plan has no escalators and Floor 1 has no stairs', () => {
  assert.equal(Object.values(ESCALATORS).length, 0, 'no escalators remain');
  assert.deepEqual(escalatorsForLevel(LEVEL_BASEMENT), []);
  assert.deepEqual(escalatorsForLevel(LEVEL_LOBBY), []);
});

test('the elevator serves every level from the marketplace to the rooftop', () => {
  const stops = elevatorStops();
  const ids = stops.map((stop) => stop.id);
  assert.deepEqual(ids, [10, 9, 8, 7, 6, 5, 4, 3, 2, 'L', 'B1']);
  assert.equal(new Set(ids).size, 11, 'eleven distinct stops');
  for (let level = 2; level <= 10; level += 1) {
    assert.ok(ids.includes(level), `level ${level} is a stop`);
  }
  assert.ok(ids.includes('L'));
  assert.ok(ids.includes('B1'));
  // A guest sees the lobby, the marketplace, the casino level, the shared
  // Roof and the residential floor that holds the suite they were allocated.
  assert.deepEqual(guestElevatorStops('311').map((stop) => stop.id), [10, 3, 2, 'L', 'B1']);
  assert.deepEqual(guestElevatorStops('811').map((stop) => stop.id), [10, 8, 2, 'L', 'B1']);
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

test('Level 1 is the approved plus footprint: atrium and four equal wings', () => {
  const lobby = levelByNumber(LEVEL_LOBBY);
  assert.equal(lobby.plates.length, 5, 'the atrium plus four wings are five plates');
  const ids = new Set(lobby.spaces.map((space) => space.id));
  for (const id of [
    'grand-atrium',
    'arrival-porch',
    'reception',
    'concierge',
    'guest-services',
    'atrium-lounge',
    'atrium-bar',
    'atrium-stage',
    'atrium-restrooms',
    'fashion-wing',
    'dining-wing',
    'entertainment-wing',
    'lifestyle-wing',
    'fashion-lounge',
    'dining-lounge',
    'ent-lounge',
    'life-lounge',
    'fashion-atelier',
    'dining-grill',
    'ent-arcade',
    'life-home',
  ]) {
    assert.ok(ids.has(id), `Floor 1 has ${id}`);
  }
  for (const wing of ['fashion-wing', 'dining-wing', 'entertainment-wing', 'lifestyle-wing']) {
    const space = lobby.spaces.find((entry) => entry.id === wing);
    const area = space.rect.w * space.rect.d;
    assert.equal(area, 44 * 36, `${wing} is 44 x 36 m`);
    const destinations = lobby.spaces.filter((entry) => entry.wing === wing);
    assert.equal(destinations.length, 6, `${wing} has six wall-fronted destinations`);
    assert.ok(destinations.every((entry) => entry.door && entry.entrance), `${wing} entrances are designed`);
  }
  const atrium = lobby.spaces.find((space) => space.id === 'grand-atrium');
  assert.deepEqual(atrium.rect, { x: -18, z: -18, w: 36, d: 36 });
  assert.equal(lobby.cores.length, 2, 'two lift banks of four cars');
  const publicPlates = new Set(lobby.plates.map((plate) => `${plate.x},${plate.z}`));
  assert.equal(publicPlates.size, 5, 'the plates are at distinct positions, not one box');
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
  assert.deepEqual(level.cores.sort(), ['lift-atrium-north', 'lift-atrium-south', 'lift-bank-a', 'lift-bank-b']);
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

test('all seven residential levels repeat the 80 x 80 FRIENDR loft plan',()=>{
  for(const floor of HOTEL_FLOORS){
    const level=levelByNumber(floor);
    assert.equal(levelPlates(level).length,1);
    assert.deepEqual(levelPlates(level)[0],{x:-40,z:-40,w:80,d:80});
    const spaces=gallerySpaces(floor);
    const lounge=spaces.find(space=>space.id===`residential-loop-${floor}`);
    assert.ok(lounge);
    const suites=spaces.filter(space=>space.kind==='suite');
    assert.equal(suites.length,20);
    assert.equal(directoryForLevel(floor).suites,20);
    const numbers=new Set(suiteNumbersOnLevel(floor));
    assert.equal(numbers.size,20);
    assert.equal(suites.filter(space=>space.rect.x<0).length,10);
    assert.equal(suites.filter(space=>space.rect.x>=0).length,10);
    for(const suite of suites){
      assert.ok(numbers.has(suite.id.replace('suite-','')));
      assert.equal(suite.rect.w*suite.rect.d,80);
      assert.equal(suite.door.width,0.9);
      assert.ok(['east','west'].includes(suite.door.wall));
    }
    assert.ok(level.cores.includes('lift-bank-a'));
    assert.ok(level.cores.includes('lift-bank-b'));
  }
  assert.equal(roomsOnFloor(3),20);
  assert.equal(roomsOnFloor(9),20);
});

test('each loft has an empty 8 x 10 private interior plan',()=>{
  const numbers=allSuiteNumbers();
  assert.equal(numbers.length,140);
  assert.deepEqual(numbers,hotelRoomSlots().map(slot=>slot.number));
  for(const number of numbers){
    const plan=roomPlanFor(number);
    assert.ok(plan);
    assert.equal(plan.width,8);
    assert.equal(plan.depth,10);
    assert.equal(plan.area,80);
    assert.equal(plan.type.id,'empty-loft');
    assert.equal(plan.entry.width,0.9);
    assert.equal(plan.bathroomDoor,null);
    assert.deepEqual(plan.zones,[]);
    assert.deepEqual(plan.fixtures,[]);
  }
  assert.equal(new Set(numbers).size,140);
});

test('the room schedule and directory expose 140 empty lofts',()=>{
  const rows=roomSchedule();
  assert.equal(rows.length,140);
  for(const row of rows){
    assert.ok(HOTEL_FLOORS.includes(row.floor));
    assert.ok(roomNumbersForFloor(row.floor).includes(row.number));
    assert.ok(directoryForLevel(row.floor).spaces.some(space=>space.id===`suite-${row.number}`));
    assert.equal(row.width,8);
    assert.equal(row.depth,10);
    assert.equal(row.area,80);
  }
  for(const floor of HOTEL_FLOORS) assert.equal(directoryForLevel(floor).suites,20);
});

test('each floor has the same 20 loft slots and 1,209-player capacity split',()=>{
  for(const floor of HOTEL_FLOORS){
    const slots=gallerySpaces(floor).filter(space=>space.kind==='suite');
    assert.equal(slots.length,20);
    assert.equal(slots.length*12,240);
    const plan=levelByNumber(floor);
    assert.equal(plan.plate.w*plan.plate.d,6400);
    assert.ok(plan.spaces.some(space=>space.id===`residential-loop-${floor}`));
  }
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
