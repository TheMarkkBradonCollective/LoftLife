/**
 * Meridian structure gate.
 *
 * Guards the structure every later workstream depends on: ten levels inside the
 * approved envelope, one plan per suite, a lift bank serving every level, a
 * physical door slot for every suite, and a stand point for every lobby door.
 *
 * This is M1.3 in docs/MASTER-ROADMAP.md, including the M1.2 envelope
 * equality: the city parcel (shared/meridian-parcel.mjs) must hold the plan's
 * envelope at exactly its size, and the parcel study must still choose it.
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
import { LOBBY_DOOR_GEOMETRY } from '../shared/hotel-door-geometry.mjs';
import { FLOOR1_DESTINATIONS } from '../shared/meridian-floor1.mjs';
import { HOTEL_FLOORS, HOTEL_TOTAL_ROOMS, MAX_GUEST_ROOMS, roomsOnFloor } from '../shared/hotel-layout.mjs';
import { BUILDING_HEIGHT, MERIDIAN_PARCEL_ID } from '../shared/resort-architecture.mjs';
import { MERIDIAN_SITE, buildingRectToWorld, parcelStudy } from '../shared/meridian-parcel.mjs';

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
  // Retired cores stay as exterior massing and change no level.
  if (core.retired) continue;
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
const expectedSuites = HOTEL_TOTAL_ROOMS;
if (suites.length !== expectedSuites) {
  note(`expected ${expectedSuites} suites, found ${suites.length}`);
}
if (new Set(suites).size !== suites.length) {
  note('a suite number is allocated twice');
}

for (const floor of HOTEL_FLOORS) {
  const onFloor = suiteNumbersOnLevel(floor);
  const expected = roomsOnFloor(floor);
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
}

/* ── doors and the residential loop ─────────────────────────────────────── */

for (const floor of HOTEL_FLOORS) {
  const level = levelByNumber(floor);
  const spaces = levelSpaces(level);
  const loop = spaces.find((space) => space.id === `residential-loop-${floor}`);
  if (!loop) {
    note(`level ${floor}: has no residential loop`);
    continue;
  }
  if (!Array.isArray(loop.parts) || loop.parts.length < 4) {
    note(`level ${floor}: the residential loop is not continuous`);
  }
  for (const suite of spaces.filter((space) => space.kind === 'suite')) {
    if (!suite.door) note(`suite ${suite.id}: has no physical door`);
    if (suite.rect.w !== 14 || suite.rect.d !== 14) {
      note(`suite ${suite.id}: is ${suite.rect.w}×${suite.rect.d} m, expected 14×14 m`);
    }
  }
  for (const part of loop.parts ?? []) {
    if (!insideEnvelope(part)) note(`level ${floor}: a loop part leaves the building envelope`);
  }
}

const lobbyDoors = Object.entries(LOBBY_DOOR_GEOMETRY);
// Four wing mouths and the atrium restroom have leaves; every one of the 24
// approved destinations adds its own.
const expectedLobbyDoors = FLOOR1_DESTINATIONS.length + 5;
if (lobbyDoors.length !== expectedLobbyDoors) {
  note(`expected ${expectedLobbyDoors} lobby doors, found ${lobbyDoors.length}`);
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
if (restrooms) {
  const corridorSide =
    restrooms.side === 'east'
      ? restrooms.stand.x > restrooms.x
      : restrooms.side === 'west'
        ? restrooms.stand.x < restrooms.x
        : restrooms.side === 'south'
          ? restrooms.stand.z > restrooms.z
          : restrooms.stand.z < restrooms.z;
  if (!corridorSide) note('lobby restroom stand point is on the room side of its leaf');
}

/* ── envelope equality (M1.2) ───────────────────────────────────────────── */
// The city exterior stands on the approved parcel at exactly the plan's size:
// the world envelope must equal BUILDING_BOUNDS within 0.5 m, every plate must
// map inside it, and the parcel must still be the study's choice.

{
  const env = MERIDIAN_SITE.envelope;
  if (MERIDIAN_SITE.id !== MERIDIAN_PARCEL_ID) note(`city parcel ${MERIDIAN_SITE.id} is not ${MERIDIAN_PARCEL_ID}`);
  if (Math.abs(env.w - BUILDING_BOUNDS.w) > 0.5 || Math.abs(env.d - BUILDING_BOUNDS.d) > 0.5) {
    note(`city envelope ${env.w} × ${env.d} m differs from the plan's ${BUILDING_BOUNDS.w} × ${BUILDING_BOUNDS.d} m`);
  }
  if (Math.abs(MERIDIAN_SITE.height - BUILDING_HEIGHT) > 0.5) note('city envelope height differs from the plan');
  const planInWorld = buildingRectToWorld(BUILDING_BOUNDS);
  for (const key of ['x', 'z', 'w', 'd']) {
    if (Math.abs(planInWorld[key] - env[key]) > 0.5) note(`plan envelope maps to a different city envelope (${key})`);
  }
  for (const level of LEVELS) {
    for (const plate of levelPlates(level)) {
      const w = buildingRectToWorld(plate);
      if (w.x < env.x - 0.01 || w.z < env.z - 0.01 || w.x + w.w > env.x + env.w + 0.01 || w.z + w.d > env.z + env.d + 0.01) {
        note(`level ${level.number} plate leaves the city envelope`);
      }
    }
  }
  const best = parcelStudy()[0];
  if (!best || best.id !== MERIDIAN_PARCEL_ID) note(`parcel study prefers ${best?.id}, not ${MERIDIAN_PARCEL_ID}`);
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
    `seven residential loops, ${liftBanks} lift banks, ` +
    `${lobbyDoors.length} lobby doors, ${HOTEL_FLOORS.length} residential floors, ${MAX_GUEST_ROOMS} guest rooms.`
);
