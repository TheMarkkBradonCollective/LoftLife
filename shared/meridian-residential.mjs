/**
 * LoftLife Meridian — residential floors 3-9.
 *
 * One canonical plan for the seven residential levels. Every floor is a
 * 124.0 x 124.0 m square on the approved master footprint:
 *
 *   - one continuous rectangular public loop, 4.0 m wide;
 *   - the central lift core, Bank A and Bank B back to back;
 *   - suites outside and inside the loop, all 14.0 x 14.0 m;
 *   - an amenity hall north of the core and a residents' lounge south of it;
 *   - housekeeping, plant and ice/vending services;
 *   - corner terraces on the loop.
 *
 * Level 9 is the approved Sky Residences penthouse collection: 24 larger-key
 * penthouses (901-924) around the same loop, a Sky Lounge and four corner
 * terraces. It is not a copy of Level 8.
 *
 * Suite numbers come from shared/hotel-layout.mjs. The approved 281 numbers on
 * Levels 3-8 are unchanged; Level 9 adds the 24 penthouses.
 *
 * Coordinates are floor-local metres: +X east, +Z south, rectangle x/z at the
 * north-west corner. The 3D builder, the plan drawings, the directory and the
 * shell registry all read this module.
 */

import {
  HOUSEKEEPING_FLOOR,
  SKY_RESIDENCE_FLOOR,
  roomNumberForSlot,
  roomRangeLabel,
} from './hotel-layout.mjs';

export const RESIDENTIAL_FLOORS = Object.freeze([3, 4, 5, 6, 7, 8, 9]);
export const RESIDENTIAL_FIRST = 3;
export const RESIDENTIAL_LAST = 9;
export const RESIDENTIAL_FLOOR_SIZE = 124;
export const RESIDENTIAL_FLOOR_BOUNDS = Object.freeze({
  x: -62,
  z: -62,
  w: RESIDENTIAL_FLOOR_SIZE,
  d: RESIDENTIAL_FLOOR_SIZE,
});
export const SUITE_MODULE = 14;
export const LOOP_WIDTH = 4;
/** The loop ring: 96 m square outside, 88 m square inside. */
export const RESIDENTIAL_LOOP = Object.freeze({
  outer: Object.freeze({ x: -48, z: -48, w: 96, d: 96 }),
  inner: Object.freeze({ x: -44, z: -44, w: 88, d: 88 }),
  width: LOOP_WIDTH,
});

/** The central core block. Both banks stand back to back on the centre line. */
export const RESIDENTIAL_CORE = Object.freeze({
  block: Object.freeze({ x: -16, z: -16, w: 32, d: 32 }),
  banks: Object.freeze([
    Object.freeze({
      id: 'lift-bank-a',
      name: 'Residential Lift Bank A',
      x: -16,
      z: -16,
      w: 32,
      d: 12,
      cars: 4,
      opens: 'north',
      serves: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
    }),
    Object.freeze({
      id: 'lift-bank-b',
      name: 'Residential Lift Bank B',
      x: -16,
      z: 4,
      w: 32,
      d: 12,
      cars: 4,
      opens: 'south',
      serves: Object.freeze([2, 3, 4, 5, 6, 7, 8, 9]),
    }),
  ]),
});

/** Amenity, lounge and service rooms shared by all seven floors. */
export const RESIDENTIAL_AMENITY = Object.freeze({
  3: {
    id: 'winter-garden',
    name: 'Winter Garden',
    kind: 'amenity',
    note: 'A glazed garden room with mature planting and quiet seating.',
    features: ['planting_beds', 'garden_seating', 'glass_roof'],
  },
  4: {
    id: 'reading-library',
    name: 'Reading Library',
    kind: 'amenity',
    note: 'Book walls, reading tables and a silent study bay.',
    features: ['book_walls', 'reading_tables', 'study_bay'],
  },
  5: {
    id: 'residents-fitness',
    name: 'Residents Fitness',
    kind: 'amenity',
    note: 'Cardio and strength studio with a mirrored training wall.',
    features: ['cardio_row', 'strength_rig', 'mirror_wall'],
  },
  6: {
    id: 'sky-terrace',
    name: 'Sky Terrace',
    kind: 'outdoor',
    note: 'An open planted terrace above the tower shoulder.',
    features: ['open_sky', 'planters', 'daybeds'],
  },
  7: {
    id: 'residents-kitchen',
    name: 'Residents Kitchen',
    kind: 'amenity',
    note: 'Shared kitchen, long dining table and a residents pantry.',
    features: ['kitchen_island', 'dining_table', 'pantry'],
  },
  8: {
    id: 'club-lounge',
    name: 'Club Lounge',
    kind: 'amenity',
    note: 'The residents club: bar, fireside lounge and meeting nooks.',
    features: ['club_bar', 'fireside_lounge', 'meeting_nook'],
  },
  9: {
    id: 'sky-lounge',
    name: 'Sky Lounge',
    kind: 'amenity',
    note: 'The Sky Residences lounge: panorama glazing, bar and quiet booths.',
    features: ['panorama_glazing', 'sky_bar', 'quiet_booths'],
  },
});

/** Lighting for each floor. Lux and colour temperature are renderer inputs. */
export const RESIDENTIAL_LIGHTING = Object.freeze({
  3: { mood: 'morning', lux: 340, colorTemp: 4300, accent: 'sage' },
  4: { mood: 'afternoon', lux: 300, colorTemp: 3600, accent: 'amber' },
  5: { mood: 'day', lux: 520, colorTemp: 5000, accent: 'steel' },
  6: { mood: 'golden', lux: 700, colorTemp: 4200, accent: 'terracotta' },
  7: { mood: 'evening', lux: 280, colorTemp: 3000, accent: 'brass' },
  8: { mood: 'evening', lux: 220, colorTemp: 2700, accent: 'bronze' },
  9: { mood: 'sunset', lux: 260, colorTemp: 3200, accent: 'champagne' },
});

/** Suite families per floor. Outer suites face the city; inner suites face the core. */
export const RESIDENTIAL_SUITE_TYPES = Object.freeze({
  3: { outer: 'garden-deluxe', inner: 'loft-studio' },
  4: { outer: 'atrium-grand', inner: 'corner-signature' },
  5: { outer: 'terrace-suite', inner: 'loft-studio' },
  6: { outer: 'terrace-suite', inner: 'garden-deluxe' },
  7: { outer: 'loft-studio', inner: 'atrium-grand' },
  8: { outer: 'corner-signature', inner: 'sky-penthouse' },
  9: { outer: 'sky-penthouse', inner: 'sky-penthouse' },
});

/** Suite names used by the inventory and the plan drawings. */
export const RESIDENTIAL_SUITE_NAMES = Object.freeze({
  'garden-deluxe': 'Garden Deluxe',
  'atrium-grand': 'Atrium Grand',
  'corner-signature': 'Corner Signature',
  'terrace-suite': 'Terrace Suite',
  'loft-studio': 'Loft Studio',
  'sky-penthouse': 'Sky Penthouse',
});

/* ───────────────────────────── suite positions ──────────────────────────── */

/** @param {number} x @param {number} z @param {number} w @param {number} d */
function rect(x, z, w, d) {
  return { x, z, w, d };
}

/**
 * A 14 x 14 m suite and the wall its front door sits in.
 * `at` is the door centre on the wall's own axis.
 */
function suiteAt(x, z, wall, at) {
  return {
    rect: rect(x, z, SUITE_MODULE, SUITE_MODULE),
    door: { wall, at, width: 0.96 },
  };
}

/** Seven suites per side of Level 9's perimeter, in six-suite groups. */
function skySuitePositions() {
  const positions = [];
  // Six keys per side, leaving a 14 x 14 m corner terrace at each corner.
  for (const x of [-48, -34, -20, -6, 8, 22]) positions.push(suiteAt(x, -62, 'south', x + 7)); // north
  for (const z of [-34, -20, -6, 8, 22, 34]) positions.push(suiteAt(48, z, 'west', z + 7)); // east
  for (const x of [-34, -20, -6, 8, 22, 34]) positions.push(suiteAt(x, 48, 'north', x + 7)); // south
  for (const z of [-34, -20, -6, 8, 22, 34]) positions.push(suiteAt(-62, z, 'east', z + 7)); // west
  return positions;
}

/**
 * The 47 standard-floor suite positions, in room-number order:
 * outer north 8, outer east 6, outer south 8, outer west 6,
 * inner north 6, inner south 6, inner east 3, inner west 4.
 */
function standardSuitePositions() {
  const positions = [];
  // Outer north, 8 keys; the east end of the row is a 12 m terrace gap.
  for (const x of [-62, -48, -34, -20, -6, 8, 22, 36]) {
    positions.push(suiteAt(x, -62, 'south', x + 7));
  }
  // Outer east, 6 keys.
  for (const z of [-48, -34, -20, -6, 8, 22]) {
    positions.push(suiteAt(48, z, 'west', z + 7));
  }
  // Outer south, 8 keys.
  for (const x of [-62, -48, -34, -20, -6, 8, 22, 36]) {
    positions.push(suiteAt(x, 48, 'north', x + 7));
  }
  // Outer west, 6 keys. It starts at -44 so the north-west corner link can
  // reach suite 301 without crossing another suite.
  for (const z of [-44, -30, -16, -2, 12, 26]) {
    positions.push(suiteAt(-62, z, 'east', z + 7));
  }
  // Inner north, 6 keys with a 4 m lift link between the third and fourth.
  for (const x of [-44, -30, -16, 2, 16, 30]) {
    positions.push(suiteAt(x, -44, 'north', x + 7));
  }
  // Inner south, 6 keys with the matching 4 m link.
  for (const x of [-44, -30, -16, 2, 16, 30]) {
    positions.push(suiteAt(x, 30, 'south', x + 7));
  }
  // Inner east, 3 keys; the south end is the lounge link.
  for (const z of [-30, -16, 2]) {
    positions.push(suiteAt(30, z, 'east', z + 7));
  }
  // Inner west, 4 keys with a central 4 m service link.
  for (const z of [-30, -16, 2, 16]) {
    positions.push(suiteAt(-44, z, 'west', z + 7));
  }
  return positions;
}

const STANDARD_POSITIONS = standardSuitePositions();
const SKY_POSITIONS = skySuitePositions();

/**
 * Every suite and housekeeping door on a floor, in room-number order.
 * A housekeeping slot returns `kind: 'housekeeping'` instead of a suite.
 * @param {number} floor
 */
export function residentialKeySlots(floor) {
  const level = Number(floor);
  if (!RESIDENTIAL_FLOORS.includes(level)) return [];
  const positions = level === SKY_RESIDENCE_FLOOR ? SKY_POSITIONS : STANDARD_POSITIONS;
  /** @type {any[]} */
  const slots = [];
  positions.forEach((position, slot) => {
    const number = roomNumberForSlot(level, slot);
    if (!number) {
      if (level === HOUSEKEEPING_FLOOR) {
        slots.push({
          slot,
          kind: 'housekeeping',
          number: null,
          rect: position.rect,
          door: position.door,
          side: position.door.wall,
          wing: slot < 28 ? 'outer' : 'inner',
        });
      }
      return;
    }
    slots.push({
      slot,
      kind: 'suite',
      number,
      rect: position.rect,
      door: position.door,
      side: position.door.wall,
      wing: slot < 28 ? 'outer' : 'inner',
    });
  });
  return slots;
}

/** @param {number} floor */
export function residentialSuites(floor) {
  return residentialKeySlots(floor).filter((entry) => entry.kind === 'suite');
}

/** @param {string} roomNumber */
export function residentialSuiteFor(roomNumber) {
  const number = String(roomNumber ?? '');
  const match = /^(\d)(\d{2})$/.exec(number);
  if (!match) return null;
  return residentialSuites(Number(match[1])).find((entry) => entry.number === number) ?? null;
}

/**
 * Meta for one suite, including the family, type and door wall. Consumed by
 * roomPlanFor(), the shell registry and the floor renderer.
 * @param {string} roomNumber
 */
export function residentialSuiteMeta(roomNumber) {
  const suite = residentialSuiteFor(roomNumber);
  if (!suite) return null;
  const floor = Number(String(roomNumber)[0]);
  const family = RESIDENTIAL_SUITE_TYPES[floor]?.[suite.wing] ?? 'loft-studio';
  return {
    ...suite,
    floor,
    family,
    typeName: RESIDENTIAL_SUITE_NAMES[family] ?? 'Resident Suite',
    size: { width: SUITE_MODULE, depth: SUITE_MODULE, area: SUITE_MODULE * SUITE_MODULE },
    lighting: RESIDENTIAL_LIGHTING[floor],
  };
}

/* ───────────────────────────── floor spaces ────────────────────────────── */

function amenitySpace(floor) {
  const amenity = RESIDENTIAL_AMENITY[floor];
  return {
    id: `${amenity.id}-${floor}`,
    name: amenity.name,
    kind: amenity.kind,
    rect: rect(-30, -30, 60, 14),
    door: { wall: 'north', at: 0, width: 4 },
    note: amenity.note,
    features: amenity.features,
  };
}

function loopSpace(floor) {
  return {
    id: `residential-loop-${floor}`,
    name: 'Residential Loop',
    kind: 'circulation',
    rect: { ...RESIDENTIAL_LOOP.outer },
    hole: { ...RESIDENTIAL_LOOP.inner },
    parts: [
      rect(-48, -48, 96, 4), // north
      rect(-48, 44, 96, 4), // south
      rect(44, -44, 4, 88), // east
      rect(-48, -44, 4, 88), // west
      rect(-2, -44, 4, 14), // north link to the amenity
      rect(-2, 30, 4, 14), // south link to the lounge
      rect(-44, -2, 14, 4), // west link to housekeeping services
      rect(30, 16, 14, 14), // south-east link to the lounge
      rect(-62, -48, 14, 4), // north-west corner link to suite 301
      rect(-62, 44, 14, 4), // south-west corner link to the last south suite
    ],
    note: 'Continuous rectangular loop around the central core with four room links',
  };
}

function residentialServiceSpaces(floor) {
  /** @type {any[]} */
  const spaces = [
    {
      id: `residents-lounge-${floor}`,
      name: 'Residents Lounge',
      kind: 'amenity',
      rect: rect(-28, 16, 58, 14),
      door: { wall: 'south', at: 0, width: 4 },
      note: 'Lounge and chill space around the lift core',
      features: ['sofa_groups', 'long_table', 'library_shelf'],
    },
    {
      id: `service-west-${floor}`,
      name: 'Housekeeping & Linen',
      kind: 'service',
      rect: rect(-30, -16, 14, 32),
      door: { wall: 'west', at: 0, width: 2 },
      note: 'Linen, cleaning and resident service store',
    },
    {
      id: `service-east-${floor}`,
      name: 'Building Service & Plant',
      kind: 'service',
      rect: rect(16, -16, 14, 32),
      door: { wall: 'south', at: 23, width: 2 },
      note: 'Plant, maintenance and service access',
    },
    {
      id: `ice-vending-${floor}`,
      name: 'Ice & Vending',
      kind: 'service',
      rect: rect(-30, 16, 2, 2),
      door: { wall: 'east', at: 17, width: 1 },
      note: 'Resident ice and vending niche',
    },
  ];
  return spaces;
}

function terraceSpaces(floor) {
  if (floor === SKY_RESIDENCE_FLOOR) {
    return [
      { id: `terrace-ne-${floor}`, name: 'Sky Terrace North East', kind: 'outdoor', rect: rect(48, -62, 14, 14), note: 'Corner terrace with panorama seating' },
      { id: `terrace-se-${floor}`, name: 'Sky Terrace South East', kind: 'outdoor', rect: rect(48, 48, 14, 14), note: 'Corner terrace with panorama seating' },
      { id: `terrace-sw-${floor}`, name: 'Sky Terrace South West', kind: 'outdoor', rect: rect(-62, 48, 14, 14), note: 'Corner terrace with panorama seating' },
      { id: `terrace-nw-${floor}`, name: 'Sky Terrace North West', kind: 'outdoor', rect: rect(-62, -62, 14, 14), note: 'Corner terrace with panorama seating' },
    ];
  }
  return [
    { id: `terrace-ne-${floor}`, name: 'Sky Nook North East', kind: 'outdoor', rect: rect(50, -62, 12, 14), note: 'Open nook off the loop' },
    { id: `terrace-se-${floor}`, name: 'Sky Nook South East', kind: 'outdoor', rect: rect(50, 48, 12, 14), note: 'Open nook off the loop' },
  ];
}

function housekeepingSpace(floor) {
  const entry = residentialKeySlots(floor).find((slot) => slot.kind === 'housekeeping');
  if (!entry) return null;
  return {
    id: `housekeeping-${floor}`,
    name: 'Housekeeping & Linen Store',
    kind: 'service',
    rect: entry.rect,
    door: entry.door,
    note: 'The Level 7 housekeeping store, replacing suite 711',
  };
}

/**
 * Every plan space on a residential floor. Suites carry their approved number
 * as `suite-<number>`; the plan renderer and the shell registry both read it.
 * @param {number} floor
 */
export function residentialSpaces(floor) {
  const level = Number(floor);
  if (!RESIDENTIAL_FLOORS.includes(level)) return [];
  /** @type {any[]} */
  const spaces = [loopSpace(level)];
  for (const suite of residentialSuites(level)) {
    spaces.push({
      id: `suite-${suite.number}`,
      name: `Suite ${suite.number}`,
      kind: 'suite',
      rect: suite.rect,
      door: suite.door,
      note: `${RESIDENTIAL_SUITE_NAMES[RESIDENTIAL_SUITE_TYPES[level]?.[suite.wing]] ?? 'Resident Suite'} · 14.0 x 14.0 m`,
    });
  }
  const housekeeping = housekeepingSpace(level);
  if (housekeeping) spaces.push(housekeeping);
  spaces.push(amenitySpace(level));
  spaces.push(...residentialServiceSpaces(level));
  spaces.push(...terraceSpaces(level));
  return spaces;
}

/**
 * Full plan for one floor, including derived suite counts and lighting.
 * @param {number} floor
 */
export function residentialFloorPlan(floor) {
  const level = Number(floor);
  if (!RESIDENTIAL_FLOORS.includes(level)) return null;
  return {
    floor: level,
    label: `L${level}`,
    name:
      level === SKY_RESIDENCE_FLOOR
        ? `Sky Residences · Penthouses ${roomRangeLabel(level)} & Sky Lounge`
        : level === HOUSEKEEPING_FLOOR
          ? `Resident Suites ${roomRangeLabel(level)} & Residents Kitchen`
          : `Resident Suites ${roomRangeLabel(level)} & ${RESIDENTIAL_AMENITY[level].name}`,
    use: 'residential',
    bounds: { ...RESIDENTIAL_FLOOR_BOUNDS },
    plate: { ...RESIDENTIAL_FLOOR_BOUNDS },
    height: 3.6,
    core: RESIDENTIAL_CORE,
    loop: RESIDENTIAL_LOOP,
    amenity: RESIDENTIAL_AMENITY[level],
    lighting: RESIDENTIAL_LIGHTING[level],
    suiteTypes: RESIDENTIAL_SUITE_TYPES[level],
    suites: residentialSuites(level),
    spaces: residentialSpaces(level),
    counts: {
      suites: residentialSuites(level).length,
      spaces: residentialSpaces(level).length,
      doors: residentialKeySlots(level).length,
    },
  };
}

/** All seven plans, low to high. */
export function residentialFloorPlans() {
  return RESIDENTIAL_FLOORS.map((floor) => residentialFloorPlan(floor));
}

/** Every residential suite number, in plan order. */
export function allResidentialSuiteNumbers() {
  return RESIDENTIAL_FLOORS.flatMap((floor) => residentialSuites(floor).map((suite) => suite.number));
}

/** Which floors a suite number belongs to. */
export function floorForSuiteNumber(roomNumber) {
  const floor = Number(String(roomNumber ?? '')[0]);
  return RESIDENTIAL_FLOORS.includes(floor) ? floor : null;
}

/** Suite entrance point just inside the door, floor-local. */
export function suiteEntryPoint(roomNumber) {
  const suite = residentialSuiteFor(roomNumber);
  if (!suite) return null;
  const r = suite.rect;
  const door = suite.door;
  switch (door.wall) {
    case 'north':
      return { x: door.at, z: r.z + 1.2, yaw: Math.PI };
    case 'south':
      return { x: door.at, z: r.z + r.d - 1.2, yaw: 0 };
    case 'west':
      return { x: r.x + 1.2, z: door.at, yaw: Math.PI / 2 };
    default:
      return { x: r.x + r.w - 1.2, z: door.at, yaw: -Math.PI / 2 };
  }
}

/** Point just outside a suite door, on the loop side, floor-local. */
export function suiteStandPoint(roomNumber) {
  const suite = residentialSuiteFor(roomNumber);
  if (!suite) return null;
  const r = suite.rect;
  const door = suite.door;
  switch (door.wall) {
    case 'north':
      return { x: door.at, z: r.z - 1.2 };
    case 'south':
      return { x: door.at, z: r.z + r.d + 1.2 };
    case 'west':
      return { x: r.x - 1.2, z: door.at };
    default:
      return { x: r.x + r.w + 1.2, z: door.at };
  }
}
