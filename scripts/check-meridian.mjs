/**
 * Meridian structure gate.
 *
 * Guards the structure every later workstream depends on: ten levels inside the
 * approved envelope, one plan per suite, a lift bank serving every level, a
 * physical door slot for every suite, and a stand point for every lobby door.
 *
 * This is the first half of M1.3 in docs/MASTER-ROADMAP.md. The envelope
 * equality against the *city parcel* (M1.2) is deliberately not asserted here
 * yet: G1 is approved but the parcel has not been executed, so asserting it
 * would only fail. It is added when the parcel lands.
 *
 * Run with `npm run check:meridian`; it is part of `npm run verify`.
 */
import {
  BUILDING_BOUNDS,
  CORES,
  ESCALATORS,
  LEVEL_COUNT,
  LEVELS,
  allSuiteNumbers,
  levelBounds,
  levelByNumber,
  levelPlates,
  levelSpaces,
  liftBanksForLevel,
  roomPlanFor,
  suiteNumbersOnLevel,
} from '../shared/resort-architecture.mjs';
import {
  LOBBY_DOOR_GEOMETRY,
  RESIDENTIAL_DOOR_SLOTS,
  hallwaySlotForRoom,
} from '../shared/hotel-door-geometry.mjs';
import { HOTEL_FLOORS, HOTEL_FLOOR_COUNT, MAX_GUEST_ROOMS } from '../shared/hotel-layout.mjs';

const problems = [];
const note = (message) => problems.push(message);

const insideEnvelope = (rect) =>
  rect.x >= BUILDING_BOUNDS.x - 0.5 &&
  rect.z >= BUILDING_BOUNDS.z - 0.5 &&
  rect.x + rect.w <= BUILDING_BOUNDS.x + BUILDING_BOUNDS.w + 0.5 &&
  rect.z + rect.d <= BUILDING_BOUNDS.z + BUILDING_BOUNDS.d + 0.5;

/* ── levels ─────────────────────────────────────────────────────────────── */

if (LEVELS.length !== LEVEL_COUNT) {
  note(`expected ${LEVEL_COUNT} levels, found ${LEVELS.length}`);
}
for (let number = 0; number < LEVEL_COUNT; number += 1) {
  if (!levelByNumber(number)) note(`level ${number} is missing from LEVELS`);
}

for (const level of LEVELS) {
  const plates = levelPlates(level);
  if (plates.length === 0) note(`level ${level.number}: has no plate`);

  const bounds = levelBounds(level);
  if (!insideEnvelope(bounds)) {
    note(
      `level ${level.number}: bounds ${bounds.w}×${bounds.d} at (${bounds.x},${bounds.z}) ` +
        `leave the ${BUILDING_BOUNDS.w}×${BUILDING_BOUNDS.d} envelope`
    );
  }

  for (const plate of plates) {
    if (!(plate.w > 0 && plate.d > 0)) note(`level ${level.number}: a plate has no area`);
    if (!insideEnvelope(plate)) {
      note(`level ${level.number}: plate at (${plate.x},${plate.z}) leaves the envelope`);
    }
  }

  for (const coreId of level.cores ?? []) {
    if (!CORES[coreId]) note(`level ${level.number}: names unknown core ${coreId}`);
  }

  const lifts = liftBanksForLevel(level.number);
  if (lifts.length === 0) note(`level ${level.number}: no lift bank serves this level`);

  const seen = new Set();
  for (const space of levelSpaces(level)) {
    if (!space?.id) note(`level ${level.number}: a space has no id`);
    if (seen.has(space?.id)) note(`level ${level.number}: duplicate space id ${space.id}`);
    seen.add(space?.id);
  }
}

/* ── cores and escalators ───────────────────────────────────────────────── */

for (const core of Object.values(CORES)) {
  if (!Array.isArray(core.serves) || core.serves.length === 0) {
    note(`core ${core.id}: serves no level`);
  }
  for (const served of core.serves ?? []) {
    if (!levelByNumber(served)) note(`core ${core.id}: serves missing level ${served}`);
  }
  if (!insideEnvelope({ x: core.x, z: core.z, w: core.w, d: core.d })) {
    note(`core ${core.id}: sits outside the building envelope`);
  }
}

for (const escalator of Object.values(ESCALATORS)) {
  if (!levelByNumber(escalator.from) || !levelByNumber(escalator.to)) {
    note(`escalator ${escalator.id}: connects a missing level`);
  }
  if (!escalator.upLanding || !escalator.downLanding) {
    note(`escalator ${escalator.id}: is missing a landing pair`);
  }
}

/* ── suites ─────────────────────────────────────────────────────────────── */

const suites = allSuiteNumbers();
const expectedSuites = HOTEL_FLOORS.length * RESIDENTIAL_DOOR_SLOTS.length - 1; // 710 is the housekeeping store
if (suites.length !== expectedSuites) {
  note(`expected ${expectedSuites} suites, found ${suites.length}`);
}
if (new Set(suites).size !== suites.length) {
  note('a suite number is allocated twice');
}

for (const floor of HOTEL_FLOORS) {
  const onFloor = suiteNumbersOnLevel(floor);
  const expected = floor === 7 ? RESIDENTIAL_DOOR_SLOTS.length - 1 : RESIDENTIAL_DOOR_SLOTS.length;
  if (onFloor.length !== expected) {
    note(`floor ${floor}: ${onFloor.length} suites planned, expected ${expected}`);
  }
}

for (const number of suites) {
  const plan = roomPlanFor(number);
  if (!plan) {
    note(`suite ${number}: has no plan`);
    continue;
  }
  if (!(plan.width > 0 && plan.depth > 0 && plan.ceiling > 0)) {
    note(`suite ${number}: plan has no usable dimensions`);
  }
  if (!plan.entry?.wall || !plan.bathroomDoor?.wall) {
    note(`suite ${number}: plan is missing an entry or bathroom door`);
  }
  if (!Array.isArray(plan.zones) || plan.zones.length < 6) {
    note(`suite ${number}: plan is missing a zone`);
  }
  if (!Array.isArray(plan.fixtures) || plan.fixtures.length < 10) {
    note(`suite ${number}: plan is missing fixtures`);
  }

  const slot = hallwaySlotForRoom(number);
  if (!slot) note(`suite ${number}: has no physical door slot`);
}

/* ── doors ──────────────────────────────────────────────────────────────── */

if (RESIDENTIAL_DOOR_SLOTS.length !== 47) {
  note(`expected 47 residential door slots, found ${RESIDENTIAL_DOOR_SLOTS.length}`);
}
for (const slot of RESIDENTIAL_DOOR_SLOTS) {
  if (!Number.isInteger(slot.index)) note(`door slot ${slot.index}: has no index`);
  const room = `${HOTEL_FLOORS[0]}${String(slot.index + 1).padStart(2, '0')}`;
  const resolved = hallwaySlotForRoom(room);
  if (!resolved || resolved.index !== slot.index) {
    note(`door slot ${slot.index}: does not resolve from room ${room}`);
  }
}

const lobbyDoors = Object.entries(LOBBY_DOOR_GEOMETRY);
if (lobbyDoors.length !== 7) {
  note(`expected 7 lobby doors, found ${lobbyDoors.length}`);
}
for (const [id, door] of lobbyDoors) {
  if (!door.stand) {
    note(`lobby door ${id}: has no stand point`);
    continue;
  }
  if (door.stand.x === door.x && door.stand.z === door.z) {
    note(`lobby door ${id}: stand point sits on the leaf`);
  }
  if (!insideEnvelope({ x: door.stand.x, z: door.stand.z, w: 0, d: 0 })) {
    note(`lobby door ${id}: stand point is outside the building`);
  }
}
const restrooms = LOBBY_DOOR_GEOMETRY['lobby:restrooms'];
if (restrooms && !(restrooms.stand.x < restrooms.x)) {
  note('lobby restroom stand point is on the room side of its leaf');
}

/* ── report ─────────────────────────────────────────────────────────────── */

if (problems.length) {
  console.error(`Meridian structure gate failed (${problems.length}):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

const liftBanks = Object.values(CORES).filter((core) => core.kind === 'elevator').length;
console.log(
  `Meridian structure gate passed: ${LEVEL_COUNT} levels, ${suites.length} suites, ` +
    `${RESIDENTIAL_DOOR_SLOTS.length} door slots per residential floor, ${liftBanks} lift banks, ` +
    `${lobbyDoors.length} lobby doors, ${HOTEL_FLOOR_COUNT} floors, ${MAX_GUEST_ROOMS} guest rooms.`
);
