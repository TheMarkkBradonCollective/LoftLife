/**
 * LoftLife Meridian — canonical architecture of the new city resort.
 *
 * This module replaces the previous nine-level building outright. It is the
 * single source of truth for the design: the 3D construction, the architectural
 * drawings, the in-game building directory and the acceptance tests all read
 * these rectangles, so a plan can never show a room the building does not have.
 *
 * The building is a composite, deliberately non-rectangular massing:
 *
 *   Level 1  Arrival Hall + Retail Arcade + Garden Terrace + Spa Pavilion
 *   Level 2  Gaming Hall + Sky Bar + Entertainment Hall + VIP Salons
 *   Level 3  Gallery + Winter Garden        Level 6  Gallery + South Terrace
 *   Level 4  Gallery + Sky Lounge           Level 7  Gallery + Housekeeping
 *   Level 5  Gallery + Atrium Void          Level 8  Gallery + Pool-View Lounge
 *   Level 9  Pool Deck + West Garden
 *
 * Coordinates are level-local metres: +X east, +Z south. A rectangle is
 * `{ x, z, w, d }` with x/z at the north-west corner. Every level has one or
 * more `plates`; the union of the plates is the built footprint, which is what
 * makes Levels 1 and 2 L-shaped rather than square boxes.
 *
 * Suite numbering is preserved exactly (301–311, 401–411, 501–511, 601–611,
 * 701–710, 801–811 = 65 suites) because room ownership records depend on it.
 * The residential gallery spine keeps its tested door geometry so the door
 * domain, ownership and guest allocation continue to work.
 */

import {
  HOUSEKEEPING_FLOOR,
  HOTEL_FLOORS,
  LOBBY_FLOOR,
  PLAYER_SUITE_NUMBER,
  ROOM_SLOTS_PER_FLOOR,
  roomNumberForSlot,
  roomRangeLabel,
  roomsOnFloor,
} from './hotel-layout.mjs';

export const LEVEL_LOBBY = 1;
export const LEVEL_ENTERTAINMENT = 2;
export const LEVEL_RESIDENTIAL_FIRST = 3;
export const LEVEL_RESIDENTIAL_LAST = 8;
export const LEVEL_ROOFTOP = 9;
export const LEVEL_COUNT = 9;

export const BUILDING_NAME = 'LoftLife Meridian';
export const BUILDING_TAGLINE = 'Contemporary City Resort';

/** Structural storey height, metres. */
export const FLOOR_TO_FLOOR = 3.9;
export const LOBBY_HEIGHT = 7.2;
export const SUITE_SIZE = 14;
export const SUITE_HEIGHT = 3.42;

/** Residential gallery spine (shared with shared/hotel-door-geometry.mjs). */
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
 * Fixed vertical cores. Each core aligns through every level it serves; the
 * validation below fails the build if a shaft leaves a plate.
 */
export const CORES = Object.freeze({
  'lift-arrival': {
    id: 'lift-arrival',
    name: 'Arrival Lift Bank',
    kind: 'elevator',
    x: -8,
    z: -14,
    w: 8,
    d: 3,
    serves: [1, 2, 9],
  },
  'lift-gallery': {
    id: 'lift-gallery',
    name: 'Resident Lift',
    kind: 'elevator',
    x: -11.8,
    z: -1,
    w: 2,
    d: 2,
    serves: [3, 4, 5, 6, 7, 8],
  },
  'stair-atrium': {
    id: 'stair-atrium',
    name: 'Atrium Scenic Stair',
    kind: 'stair',
    x: -22,
    z: -14,
    w: 3,
    d: 2.5,
    serves: [1, 2, 9],
  },
  'stair-terrace': {
    id: 'stair-terrace',
    name: 'Terrace Emergency Stair',
    kind: 'stair',
    x: -1,
    z: -8,
    w: 3,
    d: 3,
    serves: [1, 2, 9],
  },
  'stair-gallery': {
    id: 'stair-gallery',
    name: 'Gallery East Stair',
    kind: 'stair',
    x: 10.6,
    z: 1.6,
    w: 2.2,
    d: 2.2,
    serves: [3, 4, 5, 6, 7, 8],
  },
});

/* ───────────────────────────── Level 1 ───────────────────────────── */

/** @type {import('./resort-architecture.mjs').BuildingSpace[]} */
const ARRIVAL_SPACES = [
  { id: 'arrival-porch', name: 'Arrival Porch', kind: 'circulation', rect: rect(-14, 15, 8, 3), door: { wall: 'south', at: -10, width: 5 }, note: 'Meridian Boulevard doors' },
  { id: 'arrival-hall', name: 'Arrival Hall & Atrium', kind: 'circulation', rect: rect(-16, -6, 18, 13), note: 'Double-height void, 7.2 m' },
  { id: 'reception', name: 'Reception & Check-in', kind: 'amenity', rect: rect(-28, -6, 9, 14) },
  { id: 'concierge', name: 'Concierge & Journey Desk', kind: 'amenity', rect: rect(-28, 9, 9, 6) },
  { id: 'lobby-lounge', name: 'Meridian Lounge', kind: 'amenity', rect: rect(-16, 8, 10, 6) },
  { id: 'lobby-bar', name: 'Lobby Bar & Coffee', kind: 'amenity', rect: rect(-4, 8, 6, 6) },
  { id: 'lobby-restrooms', name: 'Lobby Restrooms', kind: 'service', rect: rect(-34, -6, 4, 8), door: { wall: 'south', at: -32, width: 1 } },
  { id: 'security', name: 'Security & Lost Property', kind: 'service', rect: rect(-28, -14, 8, 5) },
  { id: 'back-of-house', name: 'Back of House Offices', kind: 'service', rect: rect(-18, -17, 8, 4), door: { wall: 'east', at: -15, width: 1.6 }, to: 'offices' },
  { id: 'lift-lobby', name: 'Arrival Lift Lobby', kind: 'circulation', rect: rect(-9, -14, 10, 4) },
  { id: 'arcade-entry', name: 'Retail Arcade Entrance', kind: 'circulation', rect: rect(2, 0, 4, 4), door: { wall: 'east', at: 2, width: 3 }, note: 'Opens to the retail arcade' },
  { id: 'cafeteria-entry', name: 'Garden Terrace Entrance', kind: 'circulation', rect: rect(-4, 15, 4, 3), door: { wall: 'south', at: -2, width: 3 }, to: 'food_court' },
  { id: 'spa-entry', name: 'Spa Pavilion Entrance', kind: 'circulation', rect: rect(-34, 2, 3, 4), door: { wall: 'west', at: 4, width: 2.4 }, to: 'resort-wing' },
];

const RETAIL_SPACES = [
  { id: 'arcade-spine', name: 'Retail Arcade', kind: 'circulation', rect: rect(14, -16, 6, 20) },
  { id: 'shop-boutique', name: 'The Loft Boutique', kind: 'amenity', rect: rect(20, -16, 9, 7) },
  { id: 'shop-gifts', name: 'Gift Atelier', kind: 'amenity', rect: rect(20, -8, 9, 7) },
  { id: 'shop-provisions', name: 'Provisions & Sundries', kind: 'amenity', rect: rect(20, 0, 9, 4) },
  { id: 'shop-jeweller', name: 'Meridian Jeweller', kind: 'amenity', rect: rect(7, -16, 6, 7) },
  { id: 'shop-florist', name: 'Petal & Stem Florist', kind: 'amenity', rect: rect(7, -8, 6, 7) },
];

const TERRACE_SPACES = [
  { id: 'cafeteria-hall', name: 'Garden Terrace Cafeteria', kind: 'amenity', rect: rect(-4, 20, 20, 16) },
  { id: 'kitchen-hot', name: 'Hot Kitchen', kind: 'service', rect: rect(16, 28, 12, 8) },
  { id: 'kitchen-cold', name: 'Cold Kitchen & Bakery', kind: 'service', rect: rect(16, 20, 12, 7) },
];

const SPA_SPACES = [
  { id: 'spa-lobby', name: 'Spa & Wellness Lobby', kind: 'circulation', rect: rect(-50, 2, 6, 14) },
  { id: 'spa-treatment', name: 'Treatment Rooms', kind: 'amenity', rect: rect(-44, 7, 10, 11) },
  { id: 'spa-fitness', name: 'Fitness Studio', kind: 'amenity', rect: rect(-44, -6, 10, 12) },
  { id: 'spa-locker-men', name: "Men's Locker Room", kind: 'service', rect: rect(-50, -6, 6, 4) },
  { id: 'spa-locker-women', name: "Women's Locker Room", kind: 'service', rect: rect(-50, -2, 6, 4) },
];

/* ───────────────────────────── Level 2 ───────────────────────────── */

const CASINO_SPACES = [
  { id: 'casino-entry', name: 'Gaming Hall Entrance', kind: 'circulation', rect: rect(-5, 9, 6, 3), door: { wall: 'south', at: -2, width: 3.6 } },
  { id: 'casino-reception', name: 'Players Club Reception', kind: 'amenity', rect: rect(-35, 0, 10, 8) },
  { id: 'casino-floor', name: 'Gaming Hall', kind: 'amenity', rect: rect(-24, -9, 22, 17) },
  { id: 'casino-slot-bank', name: 'Slot & Social Gaming Bank', kind: 'amenity', rect: rect(-35, -17, 10, 8) },
  { id: 'casino-cashier', name: 'Cashier & Cage', kind: 'service', rect: rect(-35, -8, 10, 5) },
  { id: 'casino-high-limit', name: 'High-Limit Salon', kind: 'amenity', rect: rect(-15, -17, 5, 7) },
  { id: 'casino-poker', name: 'Poker Salon', kind: 'amenity', rect: rect(19, -10, 10, 12) },
  { id: 'casino-restrooms', name: 'Gaming Restrooms', kind: 'service', rect: rect(4, -17, 6, 6), door: { wall: 'east', at: -14, width: 1 } },
  { id: 'sky-bar', name: 'Meridian Sky Bar', kind: 'amenity', rect: rect(4, -10, 14, 12) },
  { id: 'sky-bar-kitchen', name: 'Sky Bar Service Kitchen', kind: 'service', rect: rect(4, 3, 14, 8) },
  { id: 'vip-lounge', name: 'VIP Owner Salons', kind: 'amenity', rect: rect(19, 3, 10, 8) },
  { id: 'casino-lift-lobby', name: 'Arrival Lift Lobby', kind: 'circulation', rect: rect(-9, -14, 10, 4) },
];

const ENTERTAINMENT_SPACES = [
  { id: 'ent-entry', name: 'Entertainment Hall Promenade', kind: 'circulation', rect: rect(-20, 12, 50, 3) },
  { id: 'ent-arcade', name: 'Arcade & Rhythm Bar', kind: 'amenity', rect: rect(-20, 15, 14, 15) },
  { id: 'ent-theatre', name: 'Meridian Theatre', kind: 'amenity', rect: rect(-5, 15, 14, 17) },
  { id: 'ent-bowling', name: 'Bowling Lanes', kind: 'amenity', rect: rect(10, 15, 14, 13) },
  { id: 'ent-stage', name: 'Live Stage & DJ Booth', kind: 'amenity', rect: rect(24, 15, 6, 19) },
  { id: 'ent-restrooms', name: 'Entertainment Restrooms', kind: 'service', rect: rect(10, 28, 8, 6) },
];

/* ───────────────────────── Residential floor extras ───────────────────── */

/**
 * Each residential level has the same tested gallery spine and eleven doors,
 * but its own adjoining programme, so no two floors share a layout. Level 7's
 * east-end door is housekeeping, which is why it holds ten suites.
 */
export const RESIDENTIAL_ANNEXES = Object.freeze({
  3: {
    id: 'winter-garden',
    name: 'Winter Garden',
    plate: rect(-30, -8, 15.6, 14),
    spaces: [
      { id: 'winter-garden-lounge', name: 'Winter Garden Lounge', kind: 'amenity', rect: rect(-30, -8, 15.6, 14) },
    ],
    door: { wall: 'east', at: 0, width: 3.2 },
    note: 'A glazed, plant-filled lounge closing the west end of the gallery.',
  },
  4: {
    id: 'sky-lounge',
    name: 'Sky Lounge',
    plate: rect(14.4, -8, 15.6, 14),
    spaces: [
      { id: 'sky-lounge-room', name: 'Resident Sky Lounge', kind: 'amenity', rect: rect(14.4, -8, 15.6, 14) },
    ],
    door: { wall: 'west', at: 0, width: 3.2 },
    note: 'A reading and games sky lounge off the gallery east end.',
  },
  5: {
    id: 'atrium-void',
    name: 'Atrium Void & Reading Gallery',
    plate: rect(-8, -18, 16, 12.6),
    spaces: [
      { id: 'atrium-reading', name: 'Atrium Reading Gallery', kind: 'amenity', rect: rect(-8, -18, 16, 12.6) },
    ],
    door: { wall: 'south', at: 0, width: 3.2 },
    note: 'Open to the arrival hall below; the building’s internal void.',
  },
  6: {
    id: 'south-terrace',
    name: 'South Terrace',
    plate: rect(-12, 5.4, 24, 8.6),
    spaces: [
      { id: 'south-terrace-deck', name: 'Resident Terrace', kind: 'outdoor', rect: rect(-12, 5.4, 24, 5.4) },
      { id: 'south-terrace-lounge', name: 'Terrace Lounge', kind: 'amenity', rect: rect(-12, 10.8, 24, 3.2) },
    ],
    door: { wall: 'north', at: 0, width: 3.6 },
    note: 'A planted terrace across the south face of the gallery.',
  },
  7: {
    id: 'housekeeping',
    name: 'Housekeeping & Linen',
    plate: rect(14.4, -4.2, 9.6, 8.4),
    spaces: [
      { id: 'housekeeping-room', name: 'Housekeeping & Linen', kind: 'service', rect: rect(14.4, -4.2, 9.6, 8.4), door: { wall: 'west', at: 0, width: 1.2 } },
    ],
    door: { wall: 'west', at: 0, width: 1.2 },
    note: 'Service end room; the level’s eleventh door is staff-only.',
  },
  8: {
    id: 'pool-view',
    name: 'Pool-View Lounge',
    plate: rect(-29, -4.2, 14.6, 8.4),
    spaces: [
      { id: 'pool-view-lounge', name: 'Pool-View Lounge', kind: 'amenity', rect: rect(-29, -4.2, 14.6, 8.4) },
    ],
    door: { wall: 'east', at: 0, width: 3 },
    note: 'The top residential floor opens onto a lounge facing the roof pool.',
  },
});

/* ───────────────────────────── Level 9 ───────────────────────────── */

const ROOFTOP_SPACES = [
  { id: 'roof-arrival', name: 'Lift & Stair Arrival', kind: 'circulation', rect: rect(-9, -14, 10, 4) },
  { id: 'roof-pool', name: 'Meridian Sky Pool', kind: 'outdoor', rect: rect(-12, -8, 24, 16), note: '1.4 m deep, 24 m × 16 m' },
  { id: 'roof-deck-north', name: 'North Pool Deck', kind: 'outdoor', rect: rect(-12, -12.5, 24, 4.5) },
  { id: 'roof-deck-south', name: 'South Pool Deck', kind: 'outdoor', rect: rect(-12, 8, 24, 4) },
  { id: 'roof-deck-west', name: 'West Sun Deck', kind: 'outdoor', rect: rect(-19, -12.5, 7, 22) },
  { id: 'roof-deck-east', name: 'East Sun Deck', kind: 'outdoor', rect: rect(12, -12.5, 3, 22) },
  { id: 'roof-cabanas', name: 'Private Cabanas', kind: 'outdoor', rect: rect(-19, 10, 14, 4) },
  { id: 'roof-bar', name: 'Skyline Pool Bar', kind: 'amenity', rect: rect(15, -13, 7, 9) },
  { id: 'roof-bar-kitchen', name: 'Pool Bar Service', kind: 'service', rect: rect(15, -4, 7, 5) },
  { id: 'roof-changing', name: 'Changing Rooms', kind: 'amenity', rect: rect(-19, -5, 5, 5), door: { wall: 'east', at: -2.5, width: 0.95 } },
  { id: 'roof-restrooms', name: 'Rooftop Restrooms', kind: 'service', rect: rect(-19, 1, 5, 5), door: { wall: 'east', at: 3.5, width: 0.95 } },
  { id: 'roof-maintenance', name: 'Roof Plant & Maintenance', kind: 'service', rect: rect(15, 2, 7, 6) },
  { id: 'roof-garden', name: 'Sky Garden', kind: 'outdoor', rect: rect(-38, 4, 9, 6) },
];

/* ───────────────────────────── assembly ───────────────────────────── */

/**
 * @typedef {{
 *   id: string, name: string, kind: 'amenity'|'circulation'|'service'|'suite'|'outdoor'|'core',
 *   rect: {x:number,z:number,w:number,d:number},
 *   door?: { wall: 'north'|'south'|'east'|'west', at: number, width: number },
 *   to?: string, note?: string
 * }} BuildingSpace
 */

/**
 * Build the suite-gallery spaces for a residential level from the plan.
 * Mirrors shared/hotel-door-geometry.mjs exactly.
 * @param {number} floor
 * @returns {BuildingSpace[]}
 */
export function gallerySpaces(floor) {
  const spaces = [
    {
      id: `gallery-${floor}-corridor`,
      name: `Resident Gallery ${floor}`,
      kind: 'circulation',
      rect: rect(GALLERY.x, GALLERY.z, GALLERY.w, GALLERY.d),
      note: 'Double-loaded suite gallery',
    },
    {
      id: `gallery-${floor}-elevator`,
      name: 'Resident Lift',
      kind: 'core',
      rect: rect(-11.8, -1, 2, 2),
    },
    {
      id: `gallery-${floor}-elevator-lobby`,
      name: 'Lift Lobby',
      kind: 'circulation',
      rect: rect(-10.6, -3.2, 4.2, 6.4),
    },
    {
      id: `gallery-${floor}-ice`,
      name: 'Ice & Vending',
      kind: 'service',
      rect: rect(-12, -4.2, 1.2, 2),
    },
  ];
  if (floor === HOUSEKEEPING_FLOOR) {
    spaces.push({
      id: `gallery-${floor}-housekeeping`,
      name: 'Housekeeping & Linen',
      kind: 'service',
      rect: rect(11.2, -4.2, 3.2, 8.4),
      door: { wall: 'west', at: 0, width: 1.2 },
    });
  } else {
    spaces.push({
      id: `gallery-${floor}-linen`,
      name: 'Linen & Service',
      kind: 'service',
      rect: rect(11.2, 2, 2.2, 2),
    });
  }
  spaces.push({
    id: `gallery-${floor}-stairs`,
    name: 'Gallery Stair',
    kind: 'core',
    rect: rect(10.6, 1.6, 2.2, 2.2),
  });
  for (let slot = 0; slot < ROOM_SLOTS_PER_FLOOR; slot += 1) {
    const number = roomNumberForSlot(floor, slot);
    if (!number) continue;
    const side = slot === 10 ? 'end' : slot < 5 ? 'north' : 'south';
    const x = side === 'end' ? 11.4 : [-9.2, -4.6, 0, 4.6, 9.2][slot < 5 ? slot : slot - 5];
    const z = side === 'north' ? -4.2 : side === 'south' ? 4.2 : 0;
    spaces.push({
      id: `suite-${number}`,
      name: `Suite ${number} entry`,
      kind: 'suite',
      rect: rect(
        side === 'end' ? x : x - 1.2,
        side === 'end' ? z - 1 : side === 'north' ? z - 1 : z,
        side === 'end' ? 1.6 : 2.4,
        side === 'end' ? 2 : 1
      ),
      door: { wall: side === 'end' ? 'east' : side, at: side === 'end' ? 0 : x, width: 0.96 },
      note: `${SUITE_SIZE} m x ${SUITE_SIZE} m private suite`,
    });
  }
  return spaces;
}

/**
 * @typedef {{
 *   number: number, name: string, use: string,
 *   plate: {x:number,z:number,w:number,d:number},
 *   plates: {x:number,z:number,w:number,d:number}[],
 *   height: number,
 *   spaces: BuildingSpace[],
 *   cores: string[]
 * }} BuildingLevel
 */

/** @type {BuildingLevel[]} */
export const LEVELS = [
  {
    number: 1,
    name: 'Arrival Hall & Public Amenities',
    use: 'public',
    plate: rect(-34, -18, 40, 36),
    plates: [
      rect(-34, -18, 40, 36),
      rect(6, -18, 24, 24),
      rect(-6, 18, 36, 20),
      rect(-50, -6, 16, 24),
    ],
    height: LOBBY_HEIGHT,
    spaces: [...ARRIVAL_SPACES, ...RETAIL_SPACES, ...TERRACE_SPACES, ...SPA_SPACES],
    cores: ['lift-arrival', 'stair-atrium', 'stair-terrace'],
  },
  {
    number: 2,
    name: 'Gaming Hall & Entertainment',
    use: 'entertainment',
    plate: rect(-36, -18, 38, 30),
    plates: [
      rect(-36, -18, 38, 30),
      rect(2, -18, 28, 30),
      rect(-20, 12, 50, 22),
    ],
    height: 5.6,
    spaces: [...CASINO_SPACES, ...ENTERTAINMENT_SPACES],
    cores: ['lift-arrival', 'stair-atrium', 'stair-terrace'],
  },
  ...HOTEL_FLOORS.map((floor) => {
    const annex = RESIDENTIAL_ANNEXES[floor];
    return {
      number: floor,
      name:
        floor === HOUSEKEEPING_FLOOR
          ? `Resident Suites ${roomRangeLabel(floor)} & Housekeeping`
          : `Resident Suites ${roomRangeLabel(floor)} & ${annex.name}`,
      use: 'residential',
      plate: rect(-14.4, -5.4, 28.8, 10.8),
      plates: [rect(-14.4, -5.4, 28.8, 10.8), annex.plate],
      height: SUITE_HEIGHT,
      spaces: [...gallerySpaces(floor), ...annex.spaces],
      annex,
      cores: ['lift-gallery', 'stair-gallery'],
    };
  }),
  {
    number: 9,
    name: 'Sky Pool & Rooftop Resort',
    use: 'recreation',
    plate: rect(-22, -15, 44, 30),
    plates: [rect(-22, -15, 44, 30), rect(-38, -6, 16, 16)],
    height: 4.6,
    spaces: ROOFTOP_SPACES,
    cores: ['lift-arrival', 'stair-atrium', 'stair-terrace'],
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

export function coreAlignment() {
  return Object.values(CORES).map((core) => ({
    ...core,
    centre: { x: core.x + core.w / 2, z: core.z + core.d / 2 },
  }));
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
 * Six residential suite characters, assigned by floor and slot so a floor is
 * not a repeated template. Every suite is the same 14 m x 14 m shell (the
 * tested room geometry and door domain), with its own furniture arrangement.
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

/** @param {number} slot */
export function suiteTypeForSlot(slot) {
  if (slot === 10) return SUITE_TYPES['corner-signature'];
  const ring = [0, 1, 2, 3, 4][slot % 5];
  return [
    SUITE_TYPES['garden-deluxe'],
    SUITE_TYPES['atrium-grand'],
    SUITE_TYPES['terrace-suite'],
    SUITE_TYPES['loft-studio'],
    SUITE_TYPES['sky-penthouse'],
  ][ring];
}

/**
 * Furnished plan for one numbered suite. Coordinates are suite-local metres.
 * @param {string} roomNumber
 */
export function roomPlanFor(roomNumber) {
  const number = String(roomNumber ?? '');
  const match = /^(\d)(\d{2})$/.exec(number);
  if (!match) return null;
  const floor = Number(match[1]);
  const slot = Number(match[2]) - 1;
  if (!HOTEL_FLOORS.includes(floor) || slot < 0 || slot >= ROOM_SLOTS_PER_FLOOR) return null;
  if (roomNumberForSlot(floor, slot) !== number) return null;
  const base = suiteTypeForSlot(slot);
  const style = floor >= 8 ? SUITE_TYPES['sky-penthouse'] : floor === 7 && slot === 10 ? base : base;
  const side = slot === 10 ? 'end' : slot < 5 ? 'north' : 'south';
  return {
    number,
    floor,
    slot,
    side,
    type: style,
    width: SUITE_SIZE,
    depth: SUITE_SIZE,
    area: SUITE_SIZE * SUITE_SIZE,
    ceiling: SUITE_HEIGHT,
    entry: { wall: 'west', at: 5.0, width: 0.96 },
    bathroomDoor: { wall: 'north', at: 5.05, width: 0.92 },
    zones: SUITE_ZONES,
    fixtures: SUITE_FIXTURES,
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
      rows.push({
        number,
        floor,
        slot,
        side: plan.side,
        type: plan.type.name,
        area: plan.area,
        width: plan.width,
        depth: plan.depth,
        status: number === PLAYER_SUITE_NUMBER ? 'Signature suite' : 'Resident suite',
      });
    }
  }
  return rows;
}

/* ───────────────────────────── directory / summary ───────────────────── */

export function directoryForLevel(number) {
  const level = levelByNumber(number);
  if (!level) return null;
  const groupOrder = ['amenity', 'suite', 'service', 'circulation', 'core', 'outdoor'];
  const spaces = [...levelSpaces(level)].sort(
    (a, b) => groupOrder.indexOf(a.kind) - groupOrder.indexOf(b.kind)
  );
  return {
    level: level.number,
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
  };
}

export function buildingSummary() {
  return {
    name: BUILDING_NAME,
    tagline: BUILDING_TAGLINE,
    levels: LEVEL_COUNT,
    floorToFloor: FLOOR_TO_FLOOR,
    height: LOBBY_HEIGHT + FLOOR_TO_FLOOR * (LEVEL_COUNT - 1),
    suites: allSuiteNumbers().length,
    residentialFloors: HOTEL_FLOORS.length,
    columns: '9 m grid, 0.55 m composite columns',
    cores: coreAlignment(),
  };
}

/**
 * Structural acceptance gate. Empty array means the building is coherent.
 * @returns {string[]}
 */
export function validateArchitecture() {
  const problems = [];
  if (LEVELS.length !== LEVEL_COUNT) problems.push(`expected ${LEVEL_COUNT} levels, found ${LEVELS.length}`);
  for (let number = 1; number <= LEVEL_COUNT; number += 1) {
    if (!levelByNumber(number)) problems.push(`level ${number} is missing`);
  }

  // Levels 1 and 2 must be genuinely non-rectangular composites.
  for (const number of [1, 2]) {
    const level = levelByNumber(number);
    if (!level || levelPlates(level).length < 3) {
      problems.push(`level ${number} must be a composite of at least three plates`);
    }
    const bounds = levelBounds(level);
    const covered = levelPlates(level).reduce((sum, plate) => sum + area(plate), 0);
    if (covered >= bounds.w * bounds.d * 0.94) {
      problems.push(`level ${number} fills its bounding box; it is a box, not a composition`);
    }
  }

  for (const level of LEVELS) {
    const plates = levelPlates(level);
    const seen = new Set();
    for (const space of levelSpaces(level)) {
      const r = space.rect;
      if (seen.has(space.id)) problems.push(`${space.id}: duplicate space id`);
      seen.add(space.id);
      if (r.w <= 0 || r.d <= 0) problems.push(`${space.id}: empty rectangle`);
      if (!plates.some((plate) => insidePlate(plate, r))) {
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
      if (!core.serves.includes(level.number)) problems.push(`${id}: does not serve level ${level.number}`);
      const box = rect(core.x, core.z, core.w, core.d);
      if (!plates.some((plate) => insidePlate(plate, box))) {
        problems.push(`${id}: outside the level ${level.number} plates`);
      }
    }
    for (const space of levelSpaces(level)) {
      if (space.kind === 'suite' || space.kind === 'core') continue;
      for (const other of levelSpaces(level)) {
        if (other.id <= space.id) continue;
        if (other.kind === 'core' && space.kind !== 'core') {
          // cores overlap circulation by design
        }
        if (other.kind === 'circulation' || space.kind === 'circulation') continue;
        if (other.kind === 'core' || space.kind === 'core') continue;
        if (other.kind === 'outdoor' || space.kind === 'outdoor') continue;
        const a = space.rect;
        const b = other.rect;
        const overlap =
          a.x + a.w > b.x + 0.05 &&
          b.x + b.w > a.x + 0.05 &&
          a.z + a.d > b.z + 0.05 &&
          b.z + b.d > a.z + 0.05;
        if (overlap) problems.push(`${space.id} overlaps ${other.id}`);
      }
    }
  }

  const numbers = allSuiteNumbers();
  if (new Set(numbers).size !== numbers.length) problems.push('duplicate suite numbers');
  if (numbers.length !== 65) problems.push(`expected 65 suites, found ${numbers.length}`);
  for (const number of numbers) {
    const plan = roomPlanFor(number);
    if (!plan) problems.push(`suite ${number} has no plan`);
  }
  const expected = {
    3: 11,
    4: 11,
    5: 11,
    6: 11,
    7: 10,
    8: 11,
  };
  for (const [floor, count] of Object.entries(expected)) {
    const found = suiteNumbersOnLevel(Number(floor)).length;
    if (found !== count) problems.push(`level ${floor}: expected ${count} suites, found ${found}`);
  }

  // Residential floors must not be identical layouts.
  const signatures = new Set();
  for (const level of residentialLevels()) {
    signatures.add(level.spaces.map((space) => space.id).join('|'));
  }
  if (signatures.size !== residentialLevels().length) {
    problems.push('residential levels repeat the same layout');
  }

  const lift = CORES['lift-arrival'];
  if (!lift.serves.includes(LEVEL_LOBBY) || !lift.serves.includes(LEVEL_ROOFTOP)) {
    problems.push('arrival lift does not serve levels 1 and 9');
  }
  for (const floor of HOTEL_FLOORS) {
    if (!CORES['lift-gallery'].serves.includes(floor)) {
      problems.push(`resident lift does not serve floor ${floor}`);
    }
  }

  // The rooftop must have a real pool and a deck ring around it.
  const roof = levelByNumber(LEVEL_ROOFTOP);
  const pool = roof.spaces.find((space) => space.id === 'roof-pool');
  if (!pool) problems.push('rooftop has no pool');
  else if (pool.rect.w < 20 || pool.rect.d < 12) problems.push('rooftop pool is too small to be a resort pool');
  return problems;
}

export function drawingIdForLevel(number) {
  return `A-${String(number).padStart(2, '0')}`;
}

export function drawingIdForRoom(roomNumber) {
  return `A-${String(roomNumber)}`;
}

/** Convenience: the lobby plate rectangle. */
export const LEVEL_ONE_PLATES = levelPlates(LEVELS[0]);
export const LEVEL_TWO_PLATES = levelPlates(LEVELS[1]);
export const LEVEL_NINE_PLATES = levelPlates(LEVELS[8]);
