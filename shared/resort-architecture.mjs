/**
 * LoftLife Meridian — canonical architecture of the ten-level city resort.
 *
 * One building, not a campus. The massing is a composite of offset and angled
 * plates rather than a box: a 212 m wide podium of seven connected wings, four
 * residential galleries rising through it on Levels 3-8, and the Roof on top as
 * its own level. Basement Level B1 is the largest floor in the building and
 * holds the Marketplace.
 *
 *   B1  Marketplace — central promenade, Fashion Row, Beauty Row, Home & Living
 *       food hall, arcade, metro concourse and loading dock
 *   1   Grand Lobby — arrival hall, atrium, reception, retail and dining halls
 *   2   Casino & Entertainment — gaming hall, arcade, nightclub, VIP salons
 *   3-8 Residential — four linked galleries per floor, 47 suites (46 on L7)
 *   R   Roof — one square 124 x 124 m plate: pool, bar and large lounge as one
 *       shared destination, with decks, cabanas, garden, terrace and service
 *       rooms. Bank A (the main L1 lift) is the only way up.
 *
 * Coordinates are level-local metres: +X east, +Z south. A rectangle is
 * `{ x, z, w, d }` with x/z at the north-west corner. `plates` is the union of
 * floor slabs for a level; `spaces` are the rooms, corridors and cores on it.
 * Every consumer — the 3D construction, the architectural drawings, the
 * building directory, the map and the acceptance tests — reads this module, so
 * a plan can never show a room the building does not have.
 *
 * Suite numbering is preserved: 301-311, 401-411 ... 801-811 keep their exact
 * numbers and doors. The expansion is additive — unit 12 upwards on every
 * floor, in three new galleries — which is why existing ownership records,
 * guest records and door ids keep working.
 */

import {
  BASEMENT_FLOOR,
  GUEST_RESERVE_ROOMS,
  HOTEL_FLOORS,
  HOUSEKEEPING_FLOOR,
  LOBBY_FLOOR,
  PLAYER_SUITE_NUMBER,
  ROOM_SLOTS_PER_FLOOR,
  SKY_RESIDENCE_FLOOR,
  roomNumberForSlot,
  roomRangeLabel,
  roomsOnFloor,
} from './hotel-layout.mjs';
import {
  LL_AREA,
  LL_FOOTPRINT,
  LL_HEIGHT,
  LL_PLATES,
  LL_SPACES,
  validateLowerLevel,
} from './lower-level-marketplace.mjs';
import {
  FLOOR1_LIFT_BANKS,
  FLOOR1_PLATES,
  FLOOR1_SPACES,
  validateFloor1,
} from './meridian-floor1.mjs';
import {
  RESIDENTIAL_AMENITY,
  RESIDENTIAL_CORE,
  RESIDENTIAL_FLOOR_BOUNDS,
  RESIDENTIAL_FLOORS,
  RESIDENTIAL_LIGHTING,
  RESIDENTIAL_LOOP,
  RESIDENTIAL_SUITE_NAMES,
  RESIDENTIAL_SUITE_TYPES,
  residentialFloorPlans,
  residentialSuiteMeta,
  residentialSuites,
  residentialSpaces,
  suiteStandPoint,
  suiteEntryPoint,
} from './meridian-residential.mjs';

export const LEVEL_BASEMENT = BASEMENT_FLOOR;
export const LEVEL_LOBBY = 1;
export const LEVEL_ENTERTAINMENT = 2;
export const LEVEL_RESIDENTIAL_FIRST = 3;
export const LEVEL_RESIDENTIAL_LAST = 9;
export const LEVEL_ROOFTOP = 10;
/** The Roof's official designation. It is the top level, above the residences. */
export const LEVEL_ROOF = LEVEL_ROOFTOP;
export const ROOF_DESIGNATION = 'R';
export const LEVEL_COUNT = 11;

export const BUILDING_NAME = 'LoftLife Meridian';
export const BUILDING_TAGLINE = 'City Resort, Marketplace & Residences';

/** Structural storey height, metres. */
export const FLOOR_TO_FLOOR = 4.05;
export const BASEMENT_HEIGHT = 5.0;
export const LOBBY_HEIGHT = 9.6;
/** L2 is taller than L1: 12.0 m floor-to-floor with 10.2 m clear (approved). */
export const ENTERTAINMENT_HEIGHT = 12.0;
export const ENTERTAINMENT_CLEAR = 10.2;
export const SUITE_SIZE = 14;
export const SUITE_HEIGHT = 3.6;
export const ROOFTOP_HEIGHT = 5.4;
/** The Roof is one square plate, 124.0 m east-west by 124.0 m north-south. */
export const ROOF_SIZE = 124;

/** Overall envelope, metres. */
export const BUILDING_BOUNDS = Object.freeze({ x: -106, z: -72, w: 212, d: 144 });
export const BUILDING_HEIGHT = BASEMENT_HEIGHT + LOBBY_HEIGHT + ENTERTAINMENT_HEIGHT + SUITE_HEIGHT * 7 + ROOFTOP_HEIGHT;

/** The standard residential footprint: a 124 x 124 m square. */
export const RESIDENTIAL_BOUNDS = RESIDENTIAL_FLOOR_BOUNDS;
export { RESIDENTIAL_AMENITY, RESIDENTIAL_CORE, RESIDENTIAL_FLOOR_BOUNDS, RESIDENTIAL_LOOP };

/**
 * The approved city parcel (G1). Chosen by the parcel-fit study in
 * scripts/meridian-parcel-study.mjs; shared/meridian-parcel.mjs places the
 * envelope on it and every exterior, map and arrival coordinate derives from
 * that placement.
 */
export const MERIDIAN_PARCEL_ID = 'precinct-S-Z-26-30';

/** Residential Atrium Gallery spine (shared with shared/hotel-door-geometry.mjs). */
export const GALLERY = Object.freeze({ x: -12, z: -4.2, w: 24, d: 8.4 });

/** @param {number} x @param {number} z @param {number} w @param {number} d */
function rect(x, z, w, d) {
  return { x, z, w, d };
}

/** @param {{x:number,z:number,w:number,d:number}} plate */
function area(plate) {
  return plate.w * plate.d;
}

/**
 * Fixed vertical cores. Each core is declared once and aligns through every
 * level it serves; `validateArchitecture()` fails if a shaft leaves a plate.
 *
 * Five public/service banks and four stairs replace the single lift of the old
 * building. Residential galleries are served by the west, east and rear banks;
 * the atrium pair serves the public floors and the roof.
 */
export const CORES = Object.freeze({
  'lift-atrium-north': {
    id: 'lift-atrium-north',
    name: 'Atrium North Lift Bank',
    kind: 'elevator',
    bank: 'public',
    x: -10,
    z: -24,
    w: 8,
    d: 3,
    serves: [0, 1, 2],
  },
  'lift-atrium-south': {
    id: 'lift-atrium-south',
    name: 'Atrium South Lift Bank',
    kind: 'elevator',
    bank: 'public',
    x: 2,
    z: 21,
    w: 8,
    d: 3,
    serves: [0, 1, 2],
  },
  'lift-west': {
    id: 'lift-west',
    name: 'Fashion Wing Lift Bank',
    kind: 'elevator',
    bank: 'legacy-west',
    x: -84,
    z: -4.2,
    w: 8,
    d: 3,
    // The retired wing banks open on L1 only. Every level change above L1 is a
    // lift ride on Banks A or B.
    // Retired: the approved plan has no stairs and no wing lift banks. The
    // shaft stays as static geometry for the exterior massing only.
    serves: [],
    retired: true,
  },
  'lift-east': {
    id: 'lift-east',
    name: 'Dining Wing Lift Bank',
    kind: 'elevator',
    bank: 'legacy-east',
    x: 76,
    z: -4.2,
    w: 8,
    d: 3,
    // Retired: the approved plan has no stairs and no wing lift banks. The
    // shaft stays as static geometry for the exterior massing only.
    serves: [],
    retired: true,
  },
  'lift-rear': {
    id: 'lift-rear',
    name: 'Garden Wing Lift Bank',
    kind: 'elevator',
    bank: 'legacy-rear',
    x: -33.8,
    z: -44,
    w: 7.2,
    d: 3.6,
    // Retired: the approved plan has no stairs and no wing lift banks. The
    // shaft stays as static geometry for the exterior massing only.
    serves: [],
    retired: true,
  },
  'lift-service': {
    id: 'lift-service',
    name: 'Service Lift',
    kind: 'elevator',
    bank: 'service',
    x: 30,
    z: -50,
    w: 4,
    d: 4,
    // The service lift is a staff shuttle between the Lower Level and L2. It
    // does not open on the plus-shaped lobby.
    serves: [0, 2],
  },
  // The approved Floor 1 atrium banks. Each is four cars of ten people. Bank A
  // is the back-side bank behind the front desk and runs Lower Level to Roof;
  // Bank B is the front-side bank and serves L2 to L9. The bank doors sit clear
  // of the north and south wing mouths, so a body can walk in from either wing.
  'lift-bank-a': {
    id: 'lift-bank-a',
    name: 'Grand Atrium Lift Bank A',
    kind: 'elevator',
    bank: 'residential-core-a',
    x: -17.2,
    z: -17.4,
    w: 11.2,
    d: 2.6,
    serves: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    cars: 4,
    capacity: 10,
  },
  'lift-bank-b': {
    id: 'lift-bank-b',
    name: 'Grand Atrium Lift Bank B',
    kind: 'elevator',
    bank: 'residential-core-b',
    x: 6,
    z: 14.8,
    w: 11.2,
    d: 2.6,
    serves: [2, 3, 4, 5, 6, 7, 8, 9],
    cars: 4,
    capacity: 10,
    // The shaft passes through Floor 1 without opening there.
    passThrough: true,
  },
  'stair-west': {
    id: 'stair-west',
    name: 'Fashion Wing Stair',
    kind: 'stair',
    x: -88,
    z: 1.2,
    w: 4,
    d: 3,
    // No stairs above the entertainment floor, and the Lower Level is
    // lift-only. The wing stairs exist as static cores on L1.
    // Retired: the approved plan has no stairs and no wing lift banks. The
    // shaft stays as static geometry for the exterior massing only.
    serves: [],
    retired: true,
  },
  'stair-east': {
    id: 'stair-east',
    name: 'Dining Wing Stair',
    kind: 'stair',
    x: 84,
    z: 1.2,
    w: 4,
    d: 3,
    // Retired: the approved plan has no stairs and no wing lift banks. The
    // shaft stays as static geometry for the exterior massing only.
    serves: [],
    retired: true,
  },
  'stair-rear': {
    id: 'stair-rear',
    name: 'Garden Wing Stair',
    kind: 'stair',
    x: -33.8,
    z: -40,
    w: 3.8,
    d: 4,
    // Retired: the approved plan has no stairs and no wing lift banks. The
    // shaft stays as static geometry for the exterior massing only.
    serves: [],
    retired: true,
  },
  'stair-atrium': {
    id: 'stair-atrium',
    name: 'Grand Atrium Stair',
    kind: 'stair',
    x: 24,
    z: -26,
    w: 4,
    d: 4,
    // Retired: the approved plan has no stairs and no wing lift banks. The
    // shaft stays as static geometry for the exterior massing only.
    serves: [],
    retired: true,
  },
});

/**
 * No escalators. The approved building has none: lifts are the only vertical
 * transport on every level, and the old B1 ↔ L1 escalator pair is removed.
 * The export stays so existing consumers do not break.
 */
export const ESCALATORS = Object.freeze({});

/* ───────────────── Lower Level · Marketplace ─────────────────────────── */

/**
 * The Lower Level is planned in `shared/lower-level-marketplace.mjs`: one
 * 124.0 m × 124.0 m square, the shared lift bank at the centre, the Metro
 * concourse on the south edge and the destination rows facing four public
 * halls. This module re-exports that plan so the 3D builders, the map, the
 * directory and the tests all read the same rectangles.
 */
export { LL_AREA, LL_FOOTPRINT, LL_PLATES, LL_SPACES };

/* ───────────────────────────── L1 · Grand Lobby ───────────────────────── */

// Plates overlap by 1 m at every seam. A body has a radius, so plates that
// merely touch leave a band no player can cross; the overlap is what makes the
// seven wings one walkable floor.
const LOBBY_PLATES = [
  rect(-36, -28, 72, 56),
  rect(-30, 26, 60, 28),
  rect(-92, -28, 58, 64),
  rect(34, -28, 58, 64),
  rect(-48, -58, 96, 32),
  rect(-106, -12, 16, 36),
  rect(90, -12, 16, 36),
];

const LOBBY_SPACES = [
  { id: 'arrival-porch', name: 'Covered Arrival Porch', kind: 'circulation', rect: rect(-12, 44, 24, 10), door: { wall: 'south', at: 0, width: 8 }, note: 'Porte-cochère on Meridian Boulevard' },
  { id: 'arrival-hall', name: 'Grand Arrival Hall', kind: 'circulation', rect: rect(-20, 14, 40, 30), note: '9.6 m double height' },
  { id: 'atrium-hall', name: 'Meridian Atrium', kind: 'circulation', rect: rect(-20, -16, 40, 30), note: 'Triple-height atrium through Levels 1-2, skylit' },
  { id: 'lift-lobby', name: 'Atrium Lift Lobby', kind: 'circulation', rect: rect(-12, -24, 24, 8) },
  // Reception and concierge sit in the arrival hall, not against the atrium's
  // west wall: the Fashion Hall door and its approach need that wall clear.
  { id: 'reception', name: 'Reception & Check-out', kind: 'amenity', rect: rect(-20, 18, 10, 8), door: { wall: 'east', at: 22, width: 3 } },
  { id: 'concierge', name: 'Concierge & Journey Desk', kind: 'amenity', rect: rect(10, 18, 10, 8), door: { wall: 'west', at: 22, width: 3 } },
  { id: 'lobby-lounge', name: 'Meridian Lounge', kind: 'amenity', rect: rect(22, 10, 12, 8), door: { wall: 'west', at: 14, width: 3 } },
  { id: 'lobby-bar', name: 'Lobby Bar & Coffee', kind: 'amenity', rect: rect(22, -16, 12, 8), door: { wall: 'west', at: -12, width: 3 } },
  { id: 'information', name: 'Directory & Guest Services', kind: 'amenity', rect: rect(-28, 32, 10, 10) },
  { id: 'guest-services', name: 'Guest Services Desk', kind: 'amenity', rect: rect(-28, 44, 10, 8) },
  { id: 'family-room', name: 'Family & Quiet Room', kind: 'amenity', rect: rect(14, 44, 12, 8) },
  { id: 'lobby-restrooms', name: 'Lobby Restrooms', kind: 'service', rect: rect(18, 32, 10, 10), door: { wall: 'west', at: 37, width: 1 } },
  { id: 'luggage', name: 'Luggage & Porters', kind: 'service', rect: rect(-28, 20, 8, 8) },
];

const RETAIL_SPACES = [
  { id: 'retail-hall', name: 'Fashion Hall', kind: 'circulation', rect: rect(-88, -6, 52, 12), door: { wall: 'east', at: 0, width: 4 } },
  { id: 'retail-cross', name: 'Fashion Cross Gallery', kind: 'circulation', rect: rect(-56, -24, 12, 60) },
  { id: 'retail-showroom', name: 'Main Clothing Showroom', kind: 'amenity', rect: rect(-88, -26, 30, 18) },
  { id: 'retail-shoes', name: 'Shoe Salon', kind: 'amenity', rect: rect(-56, -26, 12, 18) },
  { id: 'retail-accessories', name: 'Accessories Hall', kind: 'amenity', rect: rect(-42, -26, 6, 18) },
  { id: 'retail-boutique', name: 'Loft Boutique', kind: 'amenity', rect: rect(-88, 8, 16, 18) },
  { id: 'retail-gifts', name: 'Gift Atelier', kind: 'amenity', rect: rect(-70, 8, 14, 18) },
  { id: 'retail-specialty', name: 'Specialty Shops', kind: 'amenity', rect: rect(-56, 8, 12, 18) },
  { id: 'retail-display', name: 'Display Gallery', kind: 'amenity', rect: rect(-42, 8, 6, 18) },
  { id: 'retail-stock', name: 'Retail Stockroom', kind: 'service', rect: rect(-88, 28, 14, 8) },
  { id: 'retail-staff', name: 'Retail Staff Room', kind: 'service', rect: rect(-72, 28, 12, 8) },
  { id: 'retail-restrooms', name: 'Retail Restrooms', kind: 'service', rect: rect(-58, 28, 10, 8) },
  { id: 'retail-prow', name: 'Prow Showcase', kind: 'amenity', rect: rect(-104, -10, 10, 32) },
];

const DINING_SPACES = [
  { id: 'dining-hall', name: 'Dining Hall', kind: 'circulation', rect: rect(36, -6, 52, 12), door: { wall: 'west', at: 0, width: 4 } },
  { id: 'dining-cross', name: 'Dining Cross Gallery', kind: 'circulation', rect: rect(70, -24, 12, 60) },
  { id: 'grand-restaurant', name: 'Meridian Grand Restaurant', kind: 'amenity', rect: rect(42, -26, 28, 18) },
  { id: 'dining-lounge', name: 'Dining Lounge', kind: 'amenity', rect: rect(70, -26, 12, 18) },
  { id: 'cafe', name: 'Atrium Café', kind: 'amenity', rect: rect(82, -26, 10, 18) },
  { id: 'food-hall', name: 'Food Hall', kind: 'amenity', rect: rect(42, 8, 28, 18) },
  { id: 'dining-bar', name: 'Dining Bar', kind: 'amenity', rect: rect(70, 8, 12, 18) },
  { id: 'dining-terrace', name: 'Terrace Dining', kind: 'amenity', rect: rect(82, 8, 10, 18) },
  { id: 'kitchen-hot', name: 'Hot Kitchen', kind: 'service', rect: rect(42, 28, 18, 8) },
  { id: 'kitchen-cold', name: 'Cold Kitchen & Bakery', kind: 'service', rect: rect(62, 28, 18, 8) },
  { id: 'dining-storage', name: 'Dining Storage', kind: 'service', rect: rect(82, 28, 10, 8) },
  { id: 'dining-prow', name: 'Prow Dining Room', kind: 'amenity', rect: rect(94, -10, 10, 32) },
];

const SERVICE_SPACES = [
  { id: 'rear-concourse', name: 'Service Concourse', kind: 'circulation', rect: rect(-6, -36, 50, 8) },
  { id: 'security', name: 'Security & Lost Property', kind: 'service', rect: rect(2, -56, 18, 13) },
  { id: 'management', name: 'Management Offices', kind: 'service', rect: rect(22, -56, 26, 13) },
  { id: 'staff-facilities', name: 'Staff Facilities & Break Room', kind: 'service', rect: rect(-6, -42, 18, 8) },
  { id: 'operations', name: 'Building Operations', kind: 'service', rect: rect(-20, -56, 20, 13) },
  { id: 'maintenance-access', name: 'Maintenance Access', kind: 'service', rect: rect(34, -34, 14, 6) },
  { id: 'back-of-house', name: 'Back of House Corridor', kind: 'circulation', rect: rect(-6, -28, 50, 8) },
  { id: 'gathering-hall', name: 'Assembly & Event Hall', kind: 'amenity', rect: rect(14, -42, 18, 8) },
  { id: 'rear-restrooms', name: 'Rear Public Restrooms', kind: 'service', rect: rect(-20, -42, 12, 6) },
  { id: 'storage-rear', name: 'Building Storage', kind: 'service', rect: rect(32, -42, 16, 8) },
  { id: 'spa-lobby', name: 'Spa & Wellness Lobby', kind: 'circulation', rect: rect(-46, -40, 14, 12) },
  { id: 'spa-treatment', name: 'Spa Treatment Rooms', kind: 'amenity', rect: rect(-46, -56, 14, 13) },
  { id: 'spa-lounge', name: 'Spa Relaxation Lounge', kind: 'amenity', rect: rect(-32, -44, 10, 10) },
  { id: 'spa-locker-men', name: "Men's Locker Room", kind: 'service', rect: rect(-32, -56, 10, 6) },
  { id: 'spa-locker-women', name: "Women's Locker Room", kind: 'service', rect: rect(-32, -50, 10, 6) },
];

/* ───────────────────────────── L2 · Entertainment ─────────────────────── */

/*
 * L2 · Entertainment — the approved plus footprint.
 *
 * Bounding box 124 x 124 m: a 72 m wide north-south arm and a 72 m deep
 * east-west arm cross in the centre. The centre is the Entertainment Lobby
 * (arrival, gathering and shared circulation). The four arms hold the approved
 * destinations: Theatre north, Nightclub south, Casino west, Cannabis Lounge
 * east. Each destination is its own networked shell, entered through a real
 * portal from the lobby or from its wing concourse.
 *
 * The plates overlap by 1 m at every seam so a body can cross without a gap.
 */
const ENTERTAINMENT_PLATES = [
  rect(-36, -36, 72, 72), // centre · Entertainment Lobby
  rect(-36, -62, 72, 27), // north arm · Theatre
  rect(-36, 35, 72, 27), // south arm · Nightclub
  rect(-62, -36, 27, 72), // west wing · Casino
  rect(35, -36, 27, 72), // east wing · Cannabis Lounge
];

const ENTERTAINMENT_SPACES = [
  // ── Centre · Entertainment Lobby (arrival and shared circulation) ──
  {
    id: 'casino-entry',
    name: 'Entertainment Lobby',
    kind: 'circulation',
    rect: rect(-36, -36, 72, 72),
    note: 'L2 arrival: gathering space, both lift banks and access to all four wings',
  },
  { id: 'arcade-hall', name: 'Arcade & Competition Hall', kind: 'amenity', rect: rect(-36, -36, 14, 24), door: { wall: 'east', at: -24, width: 2.6 } },
  { id: 'music-venue', name: 'Live Music Venue', kind: 'amenity', rect: rect(22, -36, 14, 24), door: { wall: 'west', at: -24, width: 2.6 } },
  { id: 'ent-event-space', name: 'Event Space', kind: 'amenity', rect: rect(-36, 12, 14, 24), door: { wall: 'north', at: -29, width: 2.6 } },
  { id: 'ent-bar', name: 'Social Bar', kind: 'amenity', rect: rect(22, 12, 14, 24), door: { wall: 'north', at: 29, width: 2.6 } },

  // ── North arm · Theatre ──
  { id: 'theatre-foyer', name: 'Theatre Foyer', kind: 'circulation', rect: rect(-36, -42, 58, 7) },
  { id: 'theatre-restrooms', name: 'Theatre Restrooms', kind: 'service', rect: rect(22, -42, 14, 6), door: { wall: 'south', at: 29, width: 1 } },
  { id: 'theatre', name: 'Meridian Theatre', kind: 'amenity', rect: rect(-36, -62, 58, 20), note: 'Stage, stalls and balcony; 600 seats' },
  { id: 'theatre-backstage', name: 'Theatre Backstage & Dressing', kind: 'service', rect: rect(22, -62, 14, 20), door: { wall: 'west', at: -52, width: 1.4 } },

  // ── South arm · Nightclub ──
  { id: 'club-entry', name: 'Nightclub Entrance', kind: 'circulation', rect: rect(-36, 35, 72, 7) },
  { id: 'nightclub', name: 'Meridian Nightclub', kind: 'amenity', rect: rect(-36, 42, 44, 20), note: 'Dance floor, DJ stage and social gathering areas' },
  { id: 'club-lounge', name: 'Nightclub Lounge', kind: 'amenity', rect: rect(8, 42, 18, 20) },
  { id: 'vip-lounge', name: 'VIP Lounge', kind: 'amenity', rect: rect(26, 42, 10, 20) },

  // ── West wing · Casino (free virtual chips only, no wagering) ──
  { id: 'casino-promenade', name: 'Casino Promenade', kind: 'circulation', rect: rect(-42, -36, 6, 60) },
  { id: 'gaming-hall', name: 'Gaming Hall', kind: 'amenity', rect: rect(-62, -6, 20, 42), note: 'Free-chip virtual entertainment only; no cash in or out' },
  { id: 'high-limit', name: 'High-Limit Salon', kind: 'amenity', rect: rect(-62, -20, 20, 14), note: 'Free-chip virtual tables' },
  { id: 'private-room-1', name: 'Private Gaming Salon 1', kind: 'amenity', rect: rect(-62, -36, 20, 8) },
  { id: 'private-room-2', name: 'Private Gaming Salon 2', kind: 'amenity', rect: rect(-62, -28, 20, 8) },
  { id: 'cashier', name: 'Chip Cashier', kind: 'service', rect: rect(-42, 24, 6, 12), note: 'Free entertainment chips only; no cash gaming' },

  // ── East wing · Cannabis Lounge ──
  { id: 'cannabis-entry', name: 'Cannabis Lounge Promenade', kind: 'circulation', rect: rect(36, -36, 6, 60) },
  { id: 'cannabis-lounge', name: 'Cannabis Lounge', kind: 'amenity', rect: rect(42, -6, 20, 42) },
  { id: 'cannabis-salon', name: 'Cannabis Social Lounge', kind: 'amenity', rect: rect(42, -24, 20, 18) },
  { id: 'cannabis-private-1', name: 'Cannabis Gathering Room 1', kind: 'amenity', rect: rect(42, -36, 20, 6) },
  { id: 'cannabis-private-2', name: 'Cannabis Gathering Room 2', kind: 'amenity', rect: rect(42, -30, 20, 6) },
  { id: 'cannabis-service', name: 'Cannabis Lounge Store', kind: 'service', rect: rect(36, 24, 6, 12) },
];

/* ─────────────────────── residential floors · 3-8 ─────────────────────── */

/**
 * Shared shapes of a residential level. The approved plan is one 124 x 124 m
 * square plate; the loop and core rectangles come from the residential plan.
 * The old gallery keys remain as aliases for the exterior massing code.
 */
export const RESIDENTIAL_PLATES = Object.freeze({
  plate: RESIDENTIAL_FLOOR_BOUNDS,
  loop: RESIDENTIAL_LOOP,
  core: RESIDENTIAL_CORE.block,
  // Legacy aliases: the 124 m square supersedes the four long galleries.
  spine: RESIDENTIAL_LOOP.outer,
  rear: RESIDENTIAL_LOOP.outer,
  annex: RESIDENTIAL_CORE.block,
  rearAnnex: RESIDENTIAL_CORE.block,
});

/**
 * Per-floor residents' amenities. The names and features come from the
 * canonical residential plan; the shell ids are level-scoped by the registry.
 */
export const RESIDENTIAL_ANNEXES = Object.freeze(
  Object.fromEntries(
    RESIDENTIAL_FLOORS.map((floor) => {
      const amenity = RESIDENTIAL_AMENITY[floor];
      return [floor, { id: amenity.id, name: amenity.name, spaces: [], note: amenity.note }];
    })
  )
);

/**
 * Every residential plan space, including suites and the loop.
 * @param {number} floor
 */
export function gallerySpaces(floor) {
  return residentialSpaces(Number(floor));
}

/** The seven approved residential floor plans. */
export const RESIDENTIAL_PLANS = Object.freeze(residentialFloorPlans());

/** Suite meta from the residential plan; used by the suite plan and drawings. */
export { residentialSuiteMeta, suiteEntryPoint, suiteStandPoint };

/* ───────────────────────────── R · The Roof ───────────────────────────── */

/**
 * The Roof is one level and one shared destination. Its single square plate
 * holds the pool, the bar and the large lounge as one continuous open area, so
 * a player at the pool, at the bar and in the lounge is in the same room and
 * the same networked shell. The bar sits back to back with Bank A, the main L1
 * lift, and those lift doors are the only way up or down: Bank B stops at the
 * residences and the building has no stairs.
 *
 * The named rectangles below are zones of that one room. They give the map, the
 * directory and the geometry a place name for each part of the deck. Only the
 * four enclosed service rooms are separate shells; every zone carries
 * `subZone: true` so the registry does not fence a player out of the pool deck.
 */
const ROOF_PLATE = rect(-ROOF_SIZE / 2, -ROOF_SIZE / 2, ROOF_SIZE, ROOF_SIZE);
const ROOFTOP_PLATES = [ROOF_PLATE];

const ROOFTOP_SPACES = [
  {
    id: 'roof',
    name: 'Roof · Pool, Bar & Lounge',
    kind: 'outdoor',
    rect: ROOF_PLATE,
    note: '124 m × 124 m shared rooftop: pool, bar, lounge, decks, cabanas and garden',
  },
  // Bank A arrival court, round the lift doors.
  { id: 'roof-arrival', name: 'Lift Arrival', kind: 'circulation', rect: rect(-16, -21, 30, 13), subZone: true },
  // The bar, back to back with Bank A and beside the pool.
  { id: 'roof-bar', name: 'Rooftop Bar', kind: 'amenity', rect: rect(-16, -36, 24, 11), subZone: true },
  // Pool and the deck ring around it.
  { id: 'roof-pool', name: 'Meridian Sky Pool', kind: 'outdoor', rect: rect(16, -47, 36, 20), note: '36 m × 20 m, 1.4 m deep', subZone: true },
  { id: 'roof-deck-north', name: 'North Pool Deck', kind: 'outdoor', rect: rect(16, -53, 36, 6), subZone: true },
  { id: 'roof-deck-south', name: 'South Pool Deck', kind: 'outdoor', rect: rect(16, -27, 36, 6), subZone: true },
  { id: 'roof-deck-west', name: 'West Pool Deck', kind: 'outdoor', rect: rect(10, -47, 6, 20), subZone: true },
  { id: 'roof-deck-east', name: 'East Pool Deck', kind: 'outdoor', rect: rect(52, -47, 6, 20), subZone: true },
  { id: 'roof-cabanas', name: 'Private Cabanas', kind: 'outdoor', rect: rect(16, -21, 36, 8), subZone: true },
  // The large rooftop lounge, one open room with the pool and the bar.
  { id: 'roof-social-lounge', name: 'Rooftop Lounge', kind: 'amenity', rect: rect(-58, -34, 42, 34), subZone: true },
  { id: 'roof-sky-lounge', name: 'Sky Lounge', kind: 'amenity', rect: rect(-58, 0, 42, 18), subZone: true },
  { id: 'roof-viewing-terrace', name: 'Viewing Terrace', kind: 'outdoor', rect: rect(-58, 20, 26, 20), subZone: true },
  { id: 'roof-garden', name: 'Sky Garden', kind: 'outdoor', rect: rect(-28, 20, 42, 20), subZone: true },
  { id: 'roof-dining', name: 'Rooftop Dining', kind: 'amenity', rect: rect(36, -21, 22, 18), subZone: true },
  { id: 'roof-event-deck', name: 'Event Deck', kind: 'outdoor', rect: rect(36, -1, 22, 24), subZone: true },
  // Enclosed service rooms: the only walled, separately networked spaces up here.
  { id: 'roof-changing', name: 'Changing Rooms', kind: 'amenity', rect: rect(-58, 44, 10, 8), door: { wall: 'south', at: -53, width: 1.1 } },
  { id: 'roof-restrooms', name: 'Rooftop Restrooms', kind: 'service', rect: rect(-46, 44, 10, 8), door: { wall: 'south', at: -41, width: 1.1 } },
  { id: 'roof-plant', name: 'Roof Plant & Maintenance', kind: 'service', rect: rect(16, 40, 20, 14), door: { wall: 'south', at: 26, width: 1.2 } },
  { id: 'roof-maintenance', name: 'Rooftop Service Store', kind: 'service', rect: rect(40, 30, 14, 10), door: { wall: 'south', at: 47, width: 1.1 } },
];

/* ───────────────────────────── assembly ───────────────────────────── */

/**
 * @typedef {{
 *   id: string, name: string, kind: 'amenity'|'circulation'|'service'|'suite'|'outdoor'|'core'|'void',
 *   rect: {x:number,z:number,w:number,d:number},
 *   door?: { wall: 'north'|'south'|'east'|'west', at: number, width: number },
 *   to?: string, note?: string
 * }} BuildingSpace
 */

/** @type {{number:number,label:string,name:string,use:string,plate:object,plates:object[],height:number,clear?:number,spaces:BuildingSpace[],cores:string[],escalators?:string[]}[]} */
export const LEVELS = [
  {
    number: 0,
    label: 'LL',
    name: 'Lower Level Marketplace',
    use: 'retail',
    plate: LL_FOOTPRINT,
    plates: LL_PLATES,
    height: LL_HEIGHT,
    spaces: LL_SPACES,
    cores: ['lift-atrium-north', 'lift-atrium-south', 'lift-service'],
  },
  {
    number: 1,
    label: 'L1',
    name: 'Grand Atrium, Fashion, Dining, Entertainment & Lifestyle',
    use: 'public',
    // The approved plus footprint: a 36 x 36 m atrium at the crossing and four
    // equal 44 x 36 m wings. The plates live in shared/meridian-floor1.mjs.
    plate: rect(-18, -18, 36, 36),
    plates: FLOOR1_PLATES,
    height: LOBBY_HEIGHT,
    spaces: FLOOR1_SPACES,
    // Lifts only. The approved plan has no stairs or escalators on L1.
    cores: ['lift-bank-a', 'lift-bank-b'],
  },
  {
    number: 2,
    label: 'L2',
    name: 'Entertainment: Theatre, Nightclub, Casino & Cannabis Lounge',
    use: 'entertainment',
    plate: rect(-36, -36, 72, 72),
    plates: ENTERTAINMENT_PLATES,
    height: ENTERTAINMENT_HEIGHT,
    // Floor 2 is taller than L1 and has no atrium void: the 72 x 72 m centre
    // is the Entertainment Lobby. Both lift banks reach this floor.
    clear: ENTERTAINMENT_CLEAR,
    spaces: ENTERTAINMENT_SPACES,
    cores: [
      'lift-atrium-north',
      'lift-atrium-south',
      'lift-bank-a',
      'lift-bank-b',
    ],
  },
  ...RESIDENTIAL_PLANS.map((plan) => ({
    number: plan.floor,
    label: plan.label,
    name: plan.name,
    use: 'residential',
    plate: plan.plate,
    plates: [plan.plate],
    height: plan.height,
    spaces: plan.spaces,
    annex: { id: plan.amenity.id, name: plan.amenity.name, note: plan.amenity.note },
    lighting: plan.lighting,
    suiteTypes: plan.suiteTypes,
    loop: plan.loop,
    coreBlock: plan.core.block,
    cores: ['lift-bank-a', 'lift-bank-b'],
  })),
  {
    number: 10,
    label: ROOF_DESIGNATION,
    code: ROOF_DESIGNATION,
    name: 'Roof · Pool, Bar & Lounge',
    use: 'recreation',
    plate: ROOF_PLATE,
    plates: ROOFTOP_PLATES,
    height: ROOFTOP_HEIGHT,
    spaces: ROOFTOP_SPACES,
    // Bank A only: the main L1 bank runs the full height, Lower Level to Roof.
    cores: ['lift-bank-a'],
  },
];

/** @param {number} number */
export function levelByNumber(number) {
  return LEVELS.find((level) => level.number === Number(number)) ?? null;
}

export function residentialLevels() {
  return LEVELS.filter((level) => level.use === 'residential');
}

/** Suite numbers on one floor, in door order. */
export function suiteNumbersOnLevel(floor) {
  return gallerySpaces(Number(floor))
    .filter((space) => space.kind === 'suite')
    .map((space) => space.id.replace('suite-', ''));
}

export function allSuiteNumbers() {
  return HOTEL_FLOORS.flatMap((floor) => suiteNumbersOnLevel(floor));
}

/** The seven residential plans, for the drawings and the delivery report. */
export function residentialPlans() {
  return RESIDENTIAL_PLANS;
}

export function coreAlignment() {
  return Object.values(CORES).map((core) => ({
    ...core,
    centre: { x: core.x + core.w / 2, z: core.z + core.d / 2 },
  }));
}

/** Lift banks serving a level, grouped, for the lift-lobby signage. */
export function liftBanksForLevel(number) {
  return coreAlignment().filter(
    (core) => core.kind === 'elevator' && core.serves.includes(Number(number))
  );
}

/** Escalators that touch a level. */
export function escalatorsForLevel(number) {
  const n = Number(number);
  return Object.values(ESCALATORS).filter((esc) => esc.from === n || esc.to === n);
}

/** Every slab that belongs to a level. */
export function levelPlates(level) {
  return Array.isArray(level?.plates) && level.plates.length > 0 ? level.plates : [level.plate];
}

/** Every room on a level. */
export function levelSpaces(level) {
  return Array.isArray(level?.spaces) ? level.spaces : [];
}

/** Annex wings are no longer separate portal interiors; kept for compatibility. */
export function levelWings() {
  return [];
}

/** Union bounds of a level's plates. */
export function levelBounds(level) {
  const plates = levelPlates(level);
  const x0 = Math.min(...plates.map((p) => p.x));
  const z0 = Math.min(...plates.map((p) => p.z));
  const x1 = Math.max(...plates.map((p) => p.x + p.w));
  const z1 = Math.max(...plates.map((p) => p.z + p.d));
  return { x: x0, z: z0, w: x1 - x0, d: z1 - z0 };
}

/** Total gross area of a level. */
export function levelArea(level) {
  return levelPlates(level).reduce((sum, plate) => sum + area(plate), 0);
}

/** Point-in-plate test used by validation. */
function insidePlate(plate, r) {
  return (
    r.x >= plate.x - 0.01 &&
    r.z >= plate.z - 0.01 &&
    r.x + r.w <= plate.x + plate.w + 0.01 &&
    r.z + r.d <= plate.z + plate.d + 0.01
  );
}

/** Is any part of the rectangle outside every plate? */
function insideAnyPlate(plates, r) {
  return plates.some((plate) => insidePlate(plate, r));
}

/**
 * Coverage test for spaces that legitimately span two adjoining plates (a
 * promenade crossing a wing boundary, for example). Samples the rectangle on a
 * 2 m grid and requires every sample to land on some slab.
 */
function coveredByPlates(plates, r) {
  if (insideAnyPlate(plates, r)) return true;
  const step = 2;
  const nx = Math.max(1, Math.ceil(r.w / step));
  const nz = Math.max(1, Math.ceil(r.d / step));
  for (let i = 0; i <= nx; i += 1) {
    for (let j = 0; j <= nz; j += 1) {
      const x = r.x + (r.w * i) / nx;
      const z = r.z + (r.d * j) / nz;
      const onSlab = plates.some(
        (plate) => x >= plate.x - 0.05 && x <= plate.x + plate.w + 0.05 && z >= plate.z - 0.05 && z <= plate.z + plate.d + 0.05
      );
      if (!onSlab) return false;
    }
  }
  return true;
}

/* ───────────────────────────── suites ───────────────────────────── */

/** Shared suite shell: bathroom, wardrobe, entry and core furniture. */
export const SUITE_FIXTURES = Object.freeze([
  { id: 'bed', name: 'King bed', kind: 'bed', rect: rect(-4.9, -6.9, 2.0, 2.2) },
  { id: 'nightstand-w', name: 'Nightstand', kind: 'case', rect: rect(-5.6, -6.9, 0.6, 0.55) },
  { id: 'nightstand-e', name: 'Nightstand', kind: 'case', rect: rect(-2.8, -6.9, 0.6, 0.55) },
  { id: 'sofa', name: 'Sofa', kind: 'sofa', rect: rect(-6.6, 0.4, 0.9, 2.2) },
  { id: 'coffee-table', name: 'Coffee table', kind: 'table', rect: rect(-5.1, 0.8, 1.2, 0.7) },
  { id: 'tv-console', name: 'Media console', kind: 'case', rect: rect(-1.2, 0.5, 1.8, 0.5) },
  { id: 'desk', name: 'Writing desk', kind: 'desk', rect: rect(-1.0, 6.2, 2.0, 0.7) },
  { id: 'desk-chair', name: 'Desk chair', kind: 'chair', rect: rect(-0.9, 5.2, 0.6, 0.6) },
  { id: 'dining', name: 'Dining table', kind: 'table', rect: rect(1.4, 2.2, 1.6, 1.0) },
  { id: 'wardrobe', name: 'Built-in wardrobe', kind: 'case', rect: rect(6.18, 0.07, 0.82, 2.15) },
  { id: 'bath-toilet', name: 'WC', kind: 'wc', rect: rect(3.75, -6.55, 0.5, 0.62) },
  { id: 'bath-vanity', name: 'Vanity', kind: 'case', rect: rect(4.6, -3.65, 1.7, 0.48) },
  { id: 'bath-shower', name: 'Shower', kind: 'shower', rect: rect(5.95, -6.4, 0.9, 0.9) },
]);

export const SUITE_ZONES = Object.freeze([
  { id: 'entry', name: 'Entry', rect: rect(-7, 4.0, 1.8, 3.0) },
  { id: 'bathroom', name: 'Bathroom', rect: rect(3.25, -6.72, 3.6, 3.57) },
  { id: 'sleeping', name: 'Sleeping area', rect: rect(-5.8, -7, 4.4, 4.2) },
  { id: 'living', name: 'Living area', rect: rect(-6.8, -1.8, 5.6, 5.6) },
  { id: 'work', name: 'Work & dining', rect: rect(0.2, 1.0, 5.8, 5.8) },
  { id: 'window', name: 'Window wall', rect: rect(-7, 6.7, 14, 0.3) },
]);

/**
 * The six residential suite characters. Every suite keeps the tested 14 × 14 m
 * shell and door domain; the gallery it opens from decides its type.
 */
export const SUITE_TYPES = Object.freeze({
  'garden-deluxe': {
    id: 'garden-deluxe',
    name: 'Garden Deluxe',
    palette: 'linen-oak',
    layout: 'classic',
    note: 'Bed against the north wall, lounge facing the window wall.',
  },
  'atrium-grand': {
    id: 'atrium-grand',
    name: 'Atrium Grand',
    palette: 'sage-walnut',
    layout: 'lounge-first',
    note: 'Living room opens off the entry; sleeping zone behind a slatted screen.',
  },
  'corner-signature': {
    id: 'corner-signature',
    name: 'Corner Signature',
    palette: 'brass-ivory',
    layout: 'corner',
    note: 'Corner glazing, dining table by the window, desk in the east bay.',
  },
  'terrace-suite': {
    id: 'terrace-suite',
    name: 'Terrace Suite',
    palette: 'terracotta-oak',
    layout: 'terrace',
    note: 'Low bed, daybed by the glazing, terrace-side dining.',
  },
  'loft-studio': {
    id: 'loft-studio',
    name: 'Loft Studio',
    palette: 'charcoal-brass',
    layout: 'studio',
    note: 'Open studio with a raised sleeping platform and a long work bench.',
  },
  'sky-penthouse': {
    id: 'sky-penthouse',
    name: 'Sky Penthouse',
    palette: 'stone-bronze',
    layout: 'penthouse',
    note: 'Separate dining, lounge and reading nook with the widest glazing.',
  },
});

/**
 * Suite type for a door slot. The wing decides the family, the slot rotates
 * the arrangement, so the west, east and rear galleries read differently.
 * @param {number} slot
 */
export function suiteTypeForSlot(slot, floor = 4) {
  const index = Number(slot);
  const level = Number(floor);
  const family = RESIDENTIAL_SUITE_TYPES[level]?.[index < 28 ? 'outer' : 'inner'] ?? 'loft-studio';
  return SUITE_TYPES[family] ?? SUITE_TYPES['loft-studio'];
}

/**
 * Furnished plan for one numbered suite. Coordinates are suite-local metres.
 * @param {string} roomNumber
 */
export function roomPlanFor(roomNumber) {
  const number = String(roomNumber ?? '');
  const meta = residentialSuiteMeta(number);
  if (!meta) return null;
  const base = SUITE_TYPES[meta.family] ?? SUITE_TYPES['loft-studio'];
  return {
    number,
    floor: meta.floor,
    slot: meta.slot,
    wing: meta.wing,
    side: meta.door.wall,
    type: base,
    width: SUITE_SIZE,
    depth: SUITE_SIZE,
    area: SUITE_SIZE * SUITE_SIZE,
    ceiling: SUITE_HEIGHT,
    entry: { wall: meta.door.wall, at: SUITE_SIZE / 2, width: 0.96 },
    bathroomDoor: { wall: 'north', at: 5.05, width: 0.92 },
    zones: SUITE_ZONES,
    fixtures: SUITE_FIXTURES,
    lighting: meta.lighting,
    services: [
      'Private bathroom',
      'Built-in wardrobe',
      'Climate control',
      'Blackout drapery',
      'Full-height window wall',
    ],
  };
}

export function roomSchedule() {
  const rows = [];
  for (const floor of HOTEL_FLOORS) {
    for (let slot = 0; slot < ROOM_SLOTS_PER_FLOOR; slot += 1) {
      const number = roomNumberForSlot(floor, slot);
      if (!number) continue;
      const plan = roomPlanFor(number);
      if (!plan) continue;
      const guest = GUEST_RESERVE_ROOMS.includes(number);
      rows.push({
        number,
        floor,
        slot,
        wing: plan.wing,
        side: plan.side,
        type: plan.type.name,
        area: plan.area,
        width: plan.width,
        depth: plan.depth,
        status: guest
          ? 'Guest room'
          : number === PLAYER_SUITE_NUMBER
            ? 'Signature suite'
            : 'Resident suite',
      });
    }
  }
  return rows;
}

/* ───────────────────────────── directory / summary ───────────────────── */

export function directoryForLevel(number) {
  const level = levelByNumber(number);
  if (!level) return null;
  const groupOrder = ['amenity', 'suite', 'service', 'circulation', 'core', 'outdoor', 'void'];
  const spaces = [...levelSpaces(level)].sort(
    (a, b) => groupOrder.indexOf(a.kind) - groupOrder.indexOf(b.kind)
  );
  return {
    level: level.number,
    label: level.label,
    name: level.name,
    use: level.use,
    area: levelArea(level),
    plate: level.plate,
    plates: levelPlates(level),
    bounds: levelBounds(level),
    wings: [],
    height: level.height,
    suites: roomsOnFloor(level.number),
    spaces,
    liftBanks: liftBanksForLevel(level.number),
    escalators: escalatorsForLevel(level.number),
  };
}

export function buildingSummary() {
  return {
    name: BUILDING_NAME,
    tagline: BUILDING_TAGLINE,
    levels: LEVEL_COUNT,
    floorToFloor: FLOOR_TO_FLOOR,
    height: BUILDING_HEIGHT,
    bounds: BUILDING_BOUNDS,
    suites: allSuiteNumbers().length,
    guestRooms: GUEST_RESERVE_ROOMS.length,
    residentialFloors: HOTEL_FLOORS.length,
    columns: '9 m grid, 0.6 m composite columns',
    cores: coreAlignment(),
    liftBanks: Object.values(CORES).filter((core) => core.kind === 'elevator').length,
    stairs: Object.values(CORES).filter((core) => core.kind === 'stair').length,
    escalators: Object.keys(ESCALATORS).length,
    floorsByUse: LEVELS.map((level) => ({ level: level.number, use: level.use, area: levelArea(level) })),
  };
}

/** Rectangle overlap with a tolerance, for the plan checks. */
function overlaps(a, b) {
  return (
    a.x + a.w > b.x + 0.05 &&
    b.x + b.w > a.x + 0.05 &&
    a.z + a.d > b.z + 0.05 &&
    b.z + b.d > a.z + 0.05
  );
}

/**
 * Structural acceptance gate. An empty array means the building is coherent.
 * @returns {string[]}
 */
export function validateArchitecture() {
  const problems = [];
  if (LEVELS.length !== LEVEL_COUNT) problems.push(`expected ${LEVEL_COUNT} levels, found ${LEVELS.length}`);
  for (let number = 0; number <= LEVEL_COUNT - 1; number += 1) {
    if (!levelByNumber(number)) problems.push(`level ${number} is missing`);
  }

  // L1 and L2 must be a composition, not a box: each has at least three plates
  // and does not fill its bounding rectangle. The Lower Level is the approved
  // 124 × 124 m square (§11.0) and is checked by validateLowerLevel().
  for (const number of [1, 2]) {
    const level = levelByNumber(number);
    const plates = levelPlates(level);
    if (plates.length < 3) problems.push(`level ${number} must be a composite of at least three plates`);
    const bounds = levelBounds(level);
    const covered = levelArea(level);
    if (covered >= bounds.w * bounds.d * 0.9) {
      problems.push(`level ${number} fills its bounding box; it is a box, not a composition`);
    }
    // L1 is the approved plus footprint (about 7,776 m2 of plates). The old
    // 10,000 m2 stepped-podium minimum belongs to the superseded plan.
    const minimum = number === LEVEL_LOBBY ? 7600 : 10000;
    if (covered < minimum) problems.push(`level ${number} is too small to be the Meridian podium`);
  }

  // Footprints must change with elevation. The Lower Level is the full square
  // and the approved plus-shaped lobby is larger than the casino level above it.
  const ll = levelArea(levelByNumber(0));
  const l1 = levelArea(levelByNumber(1));
  const l2 = levelArea(levelByNumber(2));
  if (ll !== LL_AREA) problems.push(`the Lower Level must be ${LL_AREA} m² (124 × 124 m)`);
  // The approved plan narrows as it rises: the 124 m square, then the 72 m
  // entertainment cross, then the plus-shaped lobby.
  if (!(ll > l2) || !(l2 > l1)) problems.push('each plate must be smaller than the one below it');
  problems.push(...validateLowerLevel());
  problems.push(...validateFloor1());

  for (const level of LEVELS) {
    const plates = levelPlates(level);
    const seen = new Set();
    for (const space of levelSpaces(level)) {
      const r = space.rect;
      if (seen.has(space.id)) problems.push(`${space.id}: duplicate space id`);
      seen.add(space.id);
      if (r.w <= 0 || r.d <= 0) problems.push(`${space.id}: empty rectangle`);
      if (space.kind !== 'suite' && !coveredByPlates(plates, r)) {
        problems.push(`${space.id}: outside the level ${level.number} plates`);
      }
      if (space.door) {
        const d = space.door;
        const horizontal = d.wall === 'north' || d.wall === 'south';
        const span = horizontal ? r.x : r.z;
        const extent = horizontal ? r.w : r.d;
        if (d.at < span - 0.01 || d.at > span + extent + 0.01) {
          problems.push(`${space.id}: door is not on its own wall`);
        }
      }
    }
    for (const id of level.cores) {
      const core = CORES[id];
      if (!core) {
        problems.push(`level ${level.number}: unknown core ${id}`);
        continue;
      }
      if (!core.serves.includes(level.number) && !core.passThrough) {
        problems.push(`${id}: does not serve level ${level.number}`);
      }
      const box = rect(core.x, core.z, core.w, core.d);
      if (!insideAnyPlate(plates, box)) {
        problems.push(`${id}: outside the level ${level.number} plates`);
      }
    }
    for (const id of level.escalators ?? []) {
      const esc = ESCALATORS[id];
      if (!esc) {
        problems.push(`level ${level.number}: unknown escalator ${id}`);
        continue;
      }
      if (esc.from !== level.number && esc.to !== level.number) {
        problems.push(`${id}: does not touch level ${level.number}`);
      }
      if (!insideAnyPlate(plates, rect(esc.x, esc.z, esc.w, esc.d))) {
        problems.push(`${id}: escalator outside the level ${level.number} plates`);
      }
    }
    // Rooms may not overlap each other. Circulation, cores, voids and outdoor
    // decks are layers by design and are exempt.
    const rooms = levelSpaces(level).filter(
      (space) => space.kind !== 'circulation' && space.kind !== 'core' && space.kind !== 'void' && space.kind !== 'outdoor' && space.kind !== 'suite'
    );
    for (let i = 0; i < rooms.length; i += 1) {
      for (let j = i + 1; j < rooms.length; j += 1) {
        if (overlaps(rooms[i].rect, rooms[j].rect)) {
          problems.push(`${rooms[i].id} overlaps ${rooms[j].id} on level ${level.number}`);
        }
      }
    }
  }

  // Every core must be inside every plate of every level it serves.
  for (const core of Object.values(CORES)) {
    for (const number of core.serves) {
      const level = levelByNumber(number);
      if (!level) {
        problems.push(`${core.id}: serves missing level ${number}`);
        continue;
      }
      if (!insideAnyPlate(levelPlates(level), rect(core.x, core.z, core.w, core.d))) {
        problems.push(`${core.id}: outside the level ${number} plates`);
      }
    }
  }

  const numbers = allSuiteNumbers();
  if (new Set(numbers).size !== numbers.length) problems.push('duplicate suite numbers');
  const expectedSuites = HOTEL_FLOORS.reduce((sum, floor) => sum + roomsOnFloor(floor), 0);
  if (numbers.length !== expectedSuites) {
    problems.push(`expected ${expectedSuites} suites, found ${numbers.length}`);
  }
  if (numbers.length < 200) problems.push('residential capacity is below the expansion target');
  for (const number of numbers) {
    if (!roomPlanFor(number)) problems.push(`suite ${number} has no plan`);
  }
  for (const guestRoom of GUEST_RESERVE_ROOMS) {
    if (!numbers.includes(guestRoom)) problems.push(`guest room ${guestRoom} does not exist`);
  }

  // Residential floors must not share a layout.
  const signatures = new Set();
  for (const level of residentialLevels()) {
    signatures.add(level.spaces.map((space) => space.id).join('|'));
  }
  if (signatures.size !== residentialLevels().length) {
    problems.push('residential levels repeat the same layout');
  }

  // Each residential level is the approved 124 x 124 m square with one loop,
  // one central core and its own amenity. No stairs exist above L2.
  for (const floor of HOTEL_FLOORS) {
    const level = levelByNumber(floor);
    const spaces = gallerySpaces(floor);
    const plate = levelPlates(level)[0];
    if (levelPlates(level).length !== 1 || plate.w !== 124 || plate.d !== 124) {
      problems.push(`level ${floor}: residential plate must be the 124 x 124 m square`);
    }
    if (!spaces.some((space) => space.id === `residential-loop-${floor}`)) {
      problems.push(`level ${floor}: missing the continuous residential loop`);
    }
    const loop = spaces.find((space) => space.id === `residential-loop-${floor}`);
    if (loop && (!Array.isArray(loop.parts) || loop.parts.length < 4)) {
      problems.push(`level ${floor}: loop is not a continuous rectangle`);
    }
    const suites = spaces.filter((space) => space.kind === 'suite').length;
    if (suites !== roomsOnFloor(floor)) {
      problems.push(`level ${floor}: expected ${roomsOnFloor(floor)} suites, found ${suites}`);
    }
    const amenity = RESIDENTIAL_AMENITY[floor];
    if (!spaces.some((space) => space.id === `${amenity.id}-${floor}`)) {
      problems.push(`level ${floor}: missing amenity ${amenity.name}`);
    }
    if (level.cores.some((id) => CORES[id]?.kind === 'stair')) {
      problems.push(`level ${floor}: stairs are not allowed on a residential floor`);
    }
    if (!level.cores.includes('lift-bank-a') || !level.cores.includes('lift-bank-b')) {
      problems.push(`level ${floor}: the central lift banks do not serve the floor`);
    }
    if (!spaces.some((space) => space.id === `residents-lounge-${floor}`)) {
      problems.push(`level ${floor}: missing residents lounge`);
    }
    for (const service of ['service-west', 'service-east', 'ice-vending']) {
      if (!spaces.some((space) => space.id === `${service}-${floor}`)) {
        problems.push(`level ${floor}: missing ${service}`);
      }
    }
  }
  const skyFloor = levelByNumber(SKY_RESIDENCE_FLOOR);
  if (!skyFloor || skyFloor.name.includes('Club Lounge')) {
    problems.push('Level 9 must follow the Sky Residences master-plan designation');
  }

  // Vertical circulation. The approved plan removes every stair and escalator
  // from the public floors: L1 is lifts only, and the two atrium banks are four
  // cars of ten people each. Bank A reaches the Roof; Bank B stops at L9.
  const wingCores = ['lift-west', 'lift-east', 'lift-rear', 'stair-west', 'stair-east', 'stair-rear', 'stair-atrium'];
  for (const core of Object.values(CORES)) {
    if (core.kind === 'elevator' && ['lift-bank-a', 'lift-bank-b'].includes(core.id)) continue;
    if (core.kind !== 'elevator' && core.kind !== 'stair') continue;
    if (core.serves.some((level) => level >= LEVEL_RESIDENTIAL_FIRST)) {
      problems.push(`${core.id} must not serve a residential floor`);
    }
    if (wingCores.includes(core.id) && core.serves.some((level) => level >= LEVEL_ENTERTAINMENT)) {
      problems.push(`${core.id} must not serve L2 or above`);
    }
  }
  const bankA = CORES['lift-bank-a'];
  const bankB = CORES['lift-bank-b'];
  if (!bankA || !bankA.serves.includes(LEVEL_BASEMENT) || !bankA.serves.includes(LEVEL_ROOFTOP)) {
    problems.push('Bank A must reach the Lower Level through the Roof');
  }
  if (bankB && bankB.serves.includes(LEVEL_ROOFTOP)) {
    problems.push('Bank B must not reach the Roof');
  }
  const lobbyCores = levelByNumber(LEVEL_LOBBY).cores;
  if (lobbyCores.some((id) => CORES[id].kind !== 'elevator')) {
    problems.push('Floor 1 must use lifts only');
  }
  for (const id of lobbyCores) {
    if (CORES[id].cars !== 4) problems.push(`${id}: the approved Floor 1 bank has four cars`);
    if (CORES[id].capacity !== 10) problems.push(`${id}: each lift carries ten people`);
  }
  for (const floor of HOTEL_FLOORS) {
    if (!Object.values(CORES).some((core) => core.kind === 'elevator' && core.serves.includes(floor))) {
      problems.push(`no lift serves residential floor ${floor}`);
    }
  }
  if (!Object.values(CORES).some((core) => core.kind === 'elevator' && core.serves.includes(LEVEL_ROOFTOP))) {
    problems.push('no lift reaches the Roof');
  }
  if (!Object.values(CORES).some((core) => core.kind === 'elevator' && core.serves.includes(LEVEL_BASEMENT))) {
    problems.push('no lift reaches the marketplace');
  }
  for (const esc of Object.values(ESCALATORS)) {
    if (!(esc.from === LEVEL_BASEMENT && esc.to === LEVEL_LOBBY)) {
      problems.push(`${esc.id} must connect the marketplace to the lobby`);
    }
  }
  const floor1 = validateFloor1();
  for (const problem of floor1) problems.push(`Floor 1: ${problem}`);

  // The Roof is one square plate with the pool, bar and large lounge on it.
  const roof = levelByNumber(LEVEL_ROOFTOP);
  const roofPlate = levelPlates(roof)[0];
  if (!roofPlate || roofPlate.w !== ROOF_SIZE || roofPlate.d !== ROOF_SIZE) {
    problems.push(`the roof plate must be ${ROOF_SIZE} x ${ROOF_SIZE} m`);
  }
  const pool = roof.spaces.find((space) => space.id === 'roof-pool');
  if (!pool) problems.push('rooftop has no pool');
  else if (pool.rect.w < 30 || pool.rect.d < 16) problems.push('rooftop pool is too small to be a resort pool');
  for (const required of ['roof', 'roof-bar', 'roof-social-lounge', 'roof-cabanas', 'roof-garden', 'roof-deck-north', 'roof-deck-south']) {
    if (!roof.spaces.some((space) => space.id === required)) problems.push(`rooftop is missing ${required}`);
  }
  // Bank A only: no other lift may stop at the Roof.
  for (const core of Object.values(CORES)) {
    if (core.kind !== 'elevator' || !core.serves.includes(LEVEL_ROOFTOP)) continue;
    if (core.id !== 'lift-bank-a') problems.push(`${core.id} must not serve the roof: Bank A only`);
  }

  // The marketplace must have its three retail wings and a food hall.
  const market = levelByNumber(LEVEL_BASEMENT);
  for (const required of [
    'market-promenade',
    'market-lift-lobby',
    'market-food-hall',
    'fashion-atelier',
    'beauty-salon',
    'market-home-furniture',
    'market-metro-hall',
  ]) {
    if (!market.spaces.some((space) => space.id === required)) problems.push(`marketplace is missing ${required}`);
  }
  if (levelArea(market) !== LL_AREA) problems.push('the marketplace is not the approved 124 × 124 m square');

  // L2 · the approved plus footprint and its four destination wings.
  const entertainment = levelByNumber(LEVEL_ENTERTAINMENT);
  const entBounds = levelBounds(entertainment);
  if (entBounds.w !== 124 || entBounds.d !== 124) {
    problems.push(`L2 plus footprint must be 124 x 124 m (found ${entBounds.w} x ${entBounds.d})`);
  }
  if (entertainment.plates.length !== 5) problems.push('L2 plus must be made of five plates');
  if (!(entertainment.height > levelByNumber(LEVEL_LOBBY).height)) {
    problems.push('L2 must be taller than L1');
  }
  if (entertainment.clear !== ENTERTAINMENT_CLEAR || entertainment.height !== ENTERTAINMENT_HEIGHT) {
    problems.push('L2 must be 12.0 m floor-to-floor with 10.2 m clear');
  }
  const entSpaces = new Map(entertainment.spaces.map((space) => [space.id, space]));
  for (const id of [
    'theatre',
    'nightclub',
    'gaming-hall',
    'cannabis-lounge',
    'arcade-hall',
    'music-venue',
    'ent-event-space',
    'ent-bar',
    'vip-lounge',
    'high-limit',
    'private-room-1',
    'private-room-2',
  ]) {
    if (!entSpaces.has(id)) problems.push(`L2 is missing approved destination ${id}`);
  }
  const wingOf = (id) => entSpaces.get(id)?.rect;
  const theatre = wingOf('theatre');
  const nightclub = wingOf('nightclub');
  const casino = wingOf('gaming-hall');
  const cannabis = wingOf('cannabis-lounge');
  if (theatre && theatre.z + theatre.d > 0) problems.push('the Theatre must sit in the north arm of L2');
  if (nightclub && nightclub.z < 0) problems.push('the Nightclub must sit in the south arm of L2');
  if (casino && casino.x + casino.w > 0) problems.push('the Casino must sit in the west wing of L2');
  if (cannabis && cannabis.x < 0) problems.push('the Cannabis Lounge must sit in the east wing of L2');
  for (const core of Object.values(CORES)) {
    if (core.kind === 'stair' && core.serves.includes(LEVEL_ENTERTAINMENT)) {
      problems.push(`${core.id} reaches L2, but L2 is lift-only`);
    }
  }

  return problems;
}

export function drawingIdForLevel(number) {
  const n = Number(number);
  if (n === LEVEL_BASEMENT) return 'A-00';
  return `A-${String(n).padStart(2, '0')}`;
}

export function drawingIdForRoom(roomNumber) {
  return `A-${String(roomNumber)}`;
}

/** Convenience: the lobby plate rectangle. */
export const LEVEL_ONE_PLATES = levelPlates(LEVELS[1]);
export const LEVEL_TWO_PLATES = levelPlates(LEVELS[2]);
export const LEVEL_BASEMENT_PLATES = levelPlates(LEVELS[0]);
export const LEVEL_NINE_PLATES = levelPlates(LEVELS[9]);
/** Legacy aliases. */
export const LEVEL_LOBBY_PLATE = LEVEL_ONE_PLATES;
export const LOBBY_FLOOR_NUMBER = LOBBY_FLOOR;
export const LOBBY_LEVEL_NUMBER = LEVEL_LOBBY;
