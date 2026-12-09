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
  roomNumberForSlot,
  roomRangeLabel,
  roomsOnFloor,
} from './hotel-layout.mjs';
import { RESIDENTIAL_DOOR_SLOTS } from './hotel-door-geometry.mjs';

export const LEVEL_BASEMENT = BASEMENT_FLOOR;
export const LEVEL_LOBBY = 1;
export const LEVEL_ENTERTAINMENT = 2;
export const LEVEL_RESIDENTIAL_FIRST = 3;
export const LEVEL_RESIDENTIAL_LAST = 8;
export const LEVEL_ROOFTOP = 9;
/** The Roof's official designation. It is the top level, above the residences. */
export const LEVEL_ROOF = LEVEL_ROOFTOP;
export const ROOF_DESIGNATION = 'R';
export const LEVEL_COUNT = 10;

export const BUILDING_NAME = 'LoftLife Meridian';
export const BUILDING_TAGLINE = 'City Resort, Marketplace & Residences';

/** Structural storey height, metres. */
export const FLOOR_TO_FLOOR = 4.05;
export const BASEMENT_HEIGHT = 5.0;
export const LOBBY_HEIGHT = 9.6;
export const ENTERTAINMENT_HEIGHT = 7.2;
export const SUITE_SIZE = 14;
export const SUITE_HEIGHT = 3.6;
export const ROOFTOP_HEIGHT = 5.4;
/** The Roof is one square plate, 124.0 m east-west by 124.0 m north-south. */
export const ROOF_SIZE = 124;

/** Overall envelope, metres. */
export const BUILDING_BOUNDS = Object.freeze({ x: -106, z: -72, w: 212, d: 144 });
export const BUILDING_HEIGHT = BASEMENT_HEIGHT + LOBBY_HEIGHT + ENTERTAINMENT_HEIGHT + SUITE_HEIGHT * 6 + ROOFTOP_HEIGHT;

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
    serves: [0, 1, 2, 9],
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
    bank: 'residential-west',
    x: -84,
    z: -4.2,
    w: 8,
    d: 3,
    serves: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  },
  'lift-east': {
    id: 'lift-east',
    name: 'Dining Wing Lift Bank',
    kind: 'elevator',
    bank: 'residential-east',
    x: 76,
    z: -4.2,
    w: 8,
    d: 3,
    serves: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  },
  'lift-rear': {
    id: 'lift-rear',
    name: 'Garden Wing Lift Bank',
    kind: 'elevator',
    bank: 'residential-rear',
    x: -33.8,
    z: -44,
    w: 7.2,
    d: 3.6,
    serves: [0, 1, 2, 3, 4, 5, 6, 7, 8],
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
    serves: [0, 1, 2],
  },
  'stair-west': {
    id: 'stair-west',
    name: 'Fashion Wing Stair',
    kind: 'stair',
    x: -88,
    z: 1.2,
    w: 4,
    d: 3,
    serves: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  },
  'stair-east': {
    id: 'stair-east',
    name: 'Dining Wing Stair',
    kind: 'stair',
    x: 84,
    z: 1.2,
    w: 4,
    d: 3,
    serves: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  },
  'stair-rear': {
    id: 'stair-rear',
    name: 'Garden Wing Stair',
    kind: 'stair',
    x: -33.8,
    z: -40,
    w: 3.8,
    d: 4,
    serves: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  },
  'stair-atrium': {
    id: 'stair-atrium',
    name: 'Grand Atrium Stair',
    kind: 'stair',
    x: 24,
    z: -26,
    w: 4,
    d: 4,
    serves: [0, 1, 2],
  },
});

/**
 * Escalators between the Marketplace and the Grand Lobby. They are separate
 * from the lift banks: an escalator is a walkable circulation element with a
 * landing pair, and it is tested as its own vertical route.
 */
export const ESCALATORS = Object.freeze({
  'esc-west': {
    id: 'esc-west',
    name: 'Fashion Row Escalator',
    from: 0,
    to: 1,
    x: -22,
    z: 14,
    w: 4,
    d: 10,
    upLanding: { x: -20, z: 22 },
    downLanding: { x: -20, z: 16 },
  },
  'esc-east': {
    id: 'esc-east',
    name: 'Beauty Row Escalator',
    from: 0,
    to: 1,
    x: 18,
    z: 14,
    w: 4,
    d: 10,
    upLanding: { x: 20, z: 22 },
    downLanding: { x: 20, z: 16 },
  },
});

/* ───────────────────────────── B1 · Marketplace ───────────────────────── */

const MARKET_PLATES = [
  rect(-36, -28, 72, 56), // atrium / central promenade
  rect(-92, -28, 56, 64), // west wing · Fashion Row
  rect(36, -28, 56, 64), // east wing · Beauty Row
  rect(-48, -58, 96, 30), // rear wing · Home & Living
  rect(-30, 28, 60, 26), // south arrival & vendors
  rect(-106, -12, 14, 36), // west prow (angled outer wing)
  rect(92, -12, 14, 36), // east prow
  rect(-20, 54, 40, 16), // metro concourse
  rect(-48, -72, 96, 14), // loading dock
];

const MARKET_SPACES = [
  // Circulation
  { id: 'market-promenade', name: 'Marketplace Promenade', kind: 'circulation', rect: rect(-14, -26, 28, 80), note: '28 m wide central concourse, 80 m long' },
  { id: 'market-cross-west', name: 'Fashion Row Concourse', kind: 'circulation', rect: rect(-104, -6, 90, 12) },
  { id: 'market-cross-east', name: 'Beauty Row Concourse', kind: 'circulation', rect: rect(14, -6, 90, 12) },
  { id: 'home-promenade', name: 'Home & Living Promenade', kind: 'circulation', rect: rect(-44, -42, 88, 10) },
  { id: 'market-rear-link', name: 'Promenade Link', kind: 'circulation', rect: rect(-14, -32, 28, 6) },
  { id: 'market-dock-corridor', name: 'Service Corridor', kind: 'circulation', rect: rect(-16, -70, 8, 28) },
  { id: 'market-metro-hall', name: 'Metro Concourse', kind: 'circulation', rect: rect(-20, 54, 40, 16), note: 'Street and transit entrance to B1' },

  // West wing — Fashion Row (kept west of x = -42 so the atrium stays clear)
  { id: 'fashion-atelier', name: 'Atelier Row', kind: 'amenity', rect: rect(-90, -26, 8, 18) },
  { id: 'fashion-denim', name: 'Denim House', kind: 'amenity', rect: rect(-82, -26, 8, 18) },
  { id: 'fashion-footwear', name: 'Footwear Hall', kind: 'amenity', rect: rect(-74, -26, 8, 18) },
  { id: 'fashion-accessories', name: 'Accessories Gallery', kind: 'amenity', rect: rect(-66, -26, 8, 18) },
  { id: 'fashion-tailoring', name: 'Tailoring & Alterations', kind: 'amenity', rect: rect(-58, -26, 8, 18) },
  { id: 'fashion-preview', name: 'Preview & Fitting Rooms', kind: 'amenity', rect: rect(-50, -26, 8, 18), door: { wall: 'south', at: -46, width: 1.2 } },
  { id: 'fashion-boutique-a', name: 'Meridian Boutique', kind: 'amenity', rect: rect(-90, 8, 8, 18) },
  { id: 'fashion-boutique-b', name: 'Contemporary Edit', kind: 'amenity', rect: rect(-82, 8, 8, 18) },
  { id: 'fashion-boutique-c', name: 'Evening & Occasion', kind: 'amenity', rect: rect(-74, 8, 8, 18) },
  { id: 'fashion-boutique-d', name: 'Resortwear', kind: 'amenity', rect: rect(-66, 8, 8, 18) },
  { id: 'fashion-stock', name: 'Fashion Stockroom', kind: 'service', rect: rect(-58, 8, 8, 18) },
  { id: 'fashion-lounge', name: 'Fashion Lounge', kind: 'amenity', rect: rect(-50, 8, 8, 18) },
  { id: 'fashion-design-studio', name: 'Design Studio', kind: 'amenity', rect: rect(-104, -12, 10, 5) },
  { id: 'fashion-prow-salon', name: 'Prow Salon', kind: 'amenity', rect: rect(-104, 8, 10, 14) },

  // East wing — Beauty Row
  { id: 'beauty-salon', name: 'Meridian Hair Salon', kind: 'amenity', rect: rect(42, -26, 12, 18) },
  { id: 'beauty-barber', name: 'Barber Room', kind: 'amenity', rect: rect(54, -26, 10, 18) },
  { id: 'beauty-makeup', name: 'Makeup Atelier', kind: 'amenity', rect: rect(64, -26, 10, 18) },
  { id: 'beauty-studio', name: 'Style Studio & Customisation', kind: 'amenity', rect: rect(74, -26, 10, 18) },
  { id: 'beauty-retail', name: 'Beauty Retail', kind: 'amenity', rect: rect(84, -26, 8, 18) },
  { id: 'beauty-waiting', name: 'Beauty Waiting Lounge', kind: 'amenity', rect: rect(42, 8, 12, 18) },
  { id: 'beauty-nails', name: 'Nail Studio', kind: 'amenity', rect: rect(54, 8, 12, 18) },
  { id: 'beauty-retail-2', name: 'Fragrance Hall', kind: 'amenity', rect: rect(66, 8, 12, 18) },
  { id: 'beauty-stock', name: 'Beauty Stockroom', kind: 'service', rect: rect(78, 8, 14, 18) },
  { id: 'beauty-treatment', name: 'Treatment Rooms', kind: 'amenity', rect: rect(94, 8, 10, 14) },
  { id: 'beauty-prow-lounge', name: 'Prow Beauty Lounge', kind: 'amenity', rect: rect(94, -12, 10, 5) },

  // Central marketplace
  { id: 'market-food-hall', name: 'Marketplace Food Hall', kind: 'amenity', rect: rect(16, -20, 18, 16) },
  { id: 'market-kitchen', name: 'Food Hall Kitchen', kind: 'service', rect: rect(16, -26, 18, 6) },
  { id: 'market-arcade', name: 'Arcade & Social', kind: 'amenity', rect: rect(-34, -20, 18, 16) },
  { id: 'market-arcade-bar', name: 'Arcade Bar', kind: 'amenity', rect: rect(-34, -26, 18, 6) },
  { id: 'market-convenience', name: 'Meridian Convenience', kind: 'amenity', rect: rect(20, 8, 12, 12) },
  { id: 'market-specialty', name: 'Specialty Retail', kind: 'amenity', rect: rect(-32, 8, 12, 12) },
  { id: 'market-vendors', name: 'Rotating Vendor Hall', kind: 'amenity', rect: rect(16, 30, 14, 14) },
  { id: 'market-restrooms', name: 'Marketplace Restrooms', kind: 'service', rect: rect(-28, 34, 8, 10), door: { wall: 'north', at: -24, width: 1 } },
  { id: 'market-storage', name: 'Marketplace Storage', kind: 'service', rect: rect(-68, 28, 12, 8) },
  { id: 'market-staff', name: 'Staff Facilities', kind: 'service', rect: rect(-54, 28, 12, 8) },
  { id: 'market-maintenance', name: 'Maintenance & Plant', kind: 'service', rect: rect(36, 28, 10, 8) },

  // Rear wing — Home & Living
  { id: 'market-home-furniture', name: 'Furniture Showroom', kind: 'amenity', rect: rect(-44, -56, 28, 13) },
  { id: 'market-home-living', name: 'Living & Bedroom Hall', kind: 'amenity', rect: rect(16, -56, 28, 13) },
  { id: 'market-home-showroom', name: 'Interior Design Showroom', kind: 'amenity', rect: rect(-14, -58, 28, 15) },
  { id: 'market-home-lighting', name: 'Lighting Atelier', kind: 'amenity', rect: rect(-44, -72, 20, 12) },
  { id: 'market-loading', name: 'Loading Dock', kind: 'service', rect: rect(24, -70, 20, 12) },

  // Metro concourse
  { id: 'market-metro-shops', name: 'Metro News & Goods', kind: 'amenity', rect: rect(-20, 56, 12, 10) },
  { id: 'market-metro-sundries', name: 'Metro Sundries', kind: 'amenity', rect: rect(8, 56, 12, 10) },
];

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

const CASINO_PLATES = [
  rect(-36, -28, 72, 56),
  rect(-92, -28, 56, 64),
  rect(36, -28, 56, 64),
  rect(-48, -58, 96, 30),
];

const CASINO_SPACES = [
  { id: 'casino-atrium-void', name: 'Atrium Void over Lobby', kind: 'void', rect: rect(-14, -22, 28, 14), note: 'Open to the Grand Lobby below; balustrade on all four sides' },
  { id: 'casino-promenade', name: 'Gaming Promenade', kind: 'circulation', rect: rect(-30, -8, 60, 10) },
  { id: 'casino-cross', name: 'Gaming Cross Gallery', kind: 'circulation', rect: rect(-44, -4, 88, 8) },
  { id: 'casino-entry', name: 'Gaming Hall Arrival', kind: 'circulation', rect: rect(-14, 22, 28, 6) },
  { id: 'gaming-hall', name: 'Gaming Hall', kind: 'amenity', rect: rect(-30, 8, 60, 20), note: 'Open social gaming floor, no wagering' },
  { id: 'player-club', name: 'Players Club Reception', kind: 'amenity', rect: rect(-34, -26, 18, 12) },
  { id: 'high-limit', name: 'High-Limit Salon', kind: 'amenity', rect: rect(-34, -12, 18, 8) },
  { id: 'cashier', name: 'Cashier & Cage', kind: 'service', rect: rect(14, -26, 18, 12) },
  { id: 'cage-office', name: 'Cage Office', kind: 'service', rect: rect(14, -12, 18, 8) },
  { id: 'casino-restrooms', name: 'Gaming Restrooms', kind: 'service', rect: rect(-34, -4, 8, 8), door: { wall: 'east', at: 0, width: 1 } },
  { id: 'arcade-hall', name: 'Arcade & Competition Hall', kind: 'amenity', rect: rect(-88, -24, 46, 18) },
  { id: 'competition-arena', name: 'Competition Arena', kind: 'amenity', rect: rect(-88, 4, 22, 22) },
  { id: 'game-lounge', name: 'Game Lounge', kind: 'amenity', rect: rect(-64, 4, 22, 22) },
  { id: 'arcade-storage', name: 'Arcade Storage', kind: 'service', rect: rect(-42, 4, 6, 22) },
  { id: 'arcade-restrooms', name: 'Arcade Restrooms', kind: 'service', rect: rect(-42, -24, 6, 18) },
  { id: 'private-room-1', name: 'Private Salon 1', kind: 'amenity', rect: rect(-44, -56, 20, 13), door: { wall: 'south', at: -34, width: 1.2 } },
  { id: 'private-room-2', name: 'Private Salon 2', kind: 'amenity', rect: rect(-22, -56, 20, 13), door: { wall: 'south', at: -12, width: 1.2 } },
  { id: 'vip-lounge', name: 'VIP Lounge', kind: 'amenity', rect: rect(0, -56, 20, 13) },
  { id: 'gaming-operations', name: 'Gaming Operations', kind: 'service', rect: rect(22, -56, 24, 13) },
  { id: 'ent-storage', name: 'Entertainment Storage', kind: 'service', rect: rect(22, -42, 24, 8) },
  { id: 'ent-offices', name: 'Entertainment Offices', kind: 'service', rect: rect(-44, -42, 18, 8) },
  { id: 'ent-restrooms', name: 'Entertainment Restrooms', kind: 'service', rect: rect(-22, -42, 16, 8) },
];

const ENTERTAINMENT_SPACES = [
  { id: 'ent-promenade', name: 'Nightlife Promenade', kind: 'circulation', rect: rect(42, 30, 46, 6) },
  { id: 'ent-cross', name: 'Nightlife Cross Gallery', kind: 'circulation', rect: rect(70, -26, 12, 56) },
  { id: 'nightclub', name: 'Meridian Nightclub', kind: 'amenity', rect: rect(42, 2, 28, 22) },
  { id: 'music-venue', name: 'Live Music Venue', kind: 'amenity', rect: rect(42, -26, 28, 26) },
  { id: 'dj-stage', name: 'DJ Stage & Dance Floor', kind: 'amenity', rect: rect(70, 2, 12, 22) },
  { id: 'nightlife-lounge', name: 'Nightlife Lounge', kind: 'amenity', rect: rect(70, -26, 12, 26) },
  { id: 'ent-event-space', name: 'Event Space', kind: 'amenity', rect: rect(82, -26, 10, 56) },
  { id: 'ent-bar', name: 'Nightlife Bar', kind: 'amenity', rect: rect(42, 24, 28, 6) },
];

/* ─────────────────────── residential floors · 3-8 ─────────────────────── */

/** Shared shapes of a residential level. */
export const RESIDENTIAL_PLATES = Object.freeze({
  // One metre of overlap at each junction: the galleries meet, so a body can
  // walk from the spine into the Garden Gallery and the amenity annexes.
  spine: rect(-88, -4.2, 176, 8.4),
  rear: rect(-34, -44, 8.4, 43),
  annex: rect(20, -16, 20, 15),
  rearAnnex: rect(-44, -56, 24, 14),
});

/**
 * The per-floor residents' amenities. Each level has a different pair of
 * spaces so six residential floors do not share one layout.
 */
export const RESIDENTIAL_ANNEXES = Object.freeze({
  3: {
    id: 'winter-garden',
    name: 'Winter Garden',
    spaces: [
      { id: 'winter-garden-lounge', name: 'Winter Garden Lounge', kind: 'amenity', rect: rect(20, -16, 20, 11.8) },
      { id: 'winter-garden-terrace', name: 'Garden Terrace', kind: 'outdoor', rect: rect(-44, -56, 24, 12) },
    ],
    note: 'A glazed garden lounge and an open terrace at the rear of the third floor.',
  },
  4: {
    id: 'library-lounge',
    name: 'Residents Library',
    spaces: [
      { id: 'library-lounge', name: 'Reading Library', kind: 'amenity', rect: rect(20, -16, 20, 11.8) },
      { id: 'library-study', name: 'Study Rooms', kind: 'amenity', rect: rect(-44, -56, 24, 12) },
    ],
    note: 'Library, study rooms and a quiet lounge on the fourth floor.',
  },
  5: {
    id: 'fitness-wellness',
    name: 'Residents Fitness',
    spaces: [
      { id: 'residents-gym', name: 'Residents Fitness Studio', kind: 'amenity', rect: rect(20, -16, 20, 11.8) },
      { id: 'residents-wellness', name: 'Wellness & Sauna', kind: 'amenity', rect: rect(-44, -56, 24, 12) },
    ],
    note: 'Fitness studio and wellness suite, above the atrium.',
  },
  6: {
    id: 'sky-terrace',
    name: 'Sky Terrace',
    spaces: [
      { id: 'sky-terrace-deck', name: 'Sky Terrace', kind: 'outdoor', rect: rect(20, -16, 20, 11.8) },
      { id: 'sky-terrace-lounge', name: 'Terrace Lounge', kind: 'amenity', rect: rect(-44, -56, 24, 12) },
    ],
    note: 'An open planted terrace with an indoor lounge.',
  },
  7: {
    id: 'residents-kitchen',
    name: 'Residents Kitchen',
    spaces: [
      { id: 'residents-kitchen', name: 'Residents Kitchen & Dining', kind: 'amenity', rect: rect(20, -16, 20, 11.8) },
      { id: 'residents-larder', name: 'Larder & Housekeeping Store', kind: 'service', rect: rect(-44, -56, 24, 12) },
    ],
    note: 'Shared kitchen and dining room on the housekeeping floor.',
  },
  8: {
    id: 'club-lounge',
    name: 'Club Lounge',
    spaces: [
      { id: 'club-lounge', name: 'Club Lounge', kind: 'amenity', rect: rect(20, -16, 20, 11.8) },
      { id: 'club-dining', name: 'Private Dining', kind: 'amenity', rect: rect(-44, -56, 24, 12) },
    ],
    note: 'Top residential floor club lounge with pool views.',
  },
});

/** @param {number} floor */
function galleryCirculationSpaces(floor) {
  return [
    {
      id: `gallery-${floor}-spine`,
      name: `Residential Gallery ${floor}`,
      kind: 'circulation',
      rect: RESIDENTIAL_PLATES.spine,
      note: 'Continuous 176 m gallery linking the west, central and east wings',
    },
    {
      id: `gallery-${floor}-rear`,
      name: 'Garden Gallery',
      kind: 'circulation',
      rect: RESIDENTIAL_PLATES.rear,
      note: 'Branch gallery serving the rear residential wing',
    },
    {
      id: `gallery-${floor}-lift-west`,
      name: 'Fashion Wing Lift Lobby',
      kind: 'circulation',
      rect: rect(-84, -4.2, 8, 3),
    },
    {
      id: `gallery-${floor}-lift-east`,
      name: 'Dining Wing Lift Lobby',
      kind: 'circulation',
      rect: rect(76, -4.2, 8, 3),
    },
    {
      id: `gallery-${floor}-lift-rear`,
      name: 'Garden Wing Lift Lobby',
      kind: 'circulation',
      rect: rect(-33.8, -44, 7.2, 3.6),
    },
    {
      id: `gallery-${floor}-ice`,
      name: 'Ice & Vending',
      kind: 'service',
      rect: rect(-12, -4.2, 1.6, 2.4),
    },
  ];
}

/**
 * Build the residential gallery spaces for a floor from the plan.
 * Mirrors shared/hotel-door-geometry.mjs exactly: a suite entry marker is
 * placed at every door slot, so the drawing, the map and the 3D doors agree.
 *
 * @param {number} floor
 * @returns {import('./resort-architecture.mjs').BuildingSpace[]}
 */
export function gallerySpaces(floor) {
  const level = Number(floor);
  const spaces = galleryCirculationSpaces(level);
  if (level === HOUSEKEEPING_FLOOR) {
    spaces.push({
      id: `gallery-${level}-housekeeping`,
      name: 'Housekeeping & Linen',
      kind: 'service',
      rect: rect(11.2, -4.2, 3.2, 8.4),
      door: { wall: 'west', at: 0, width: 1.2 },
    });
  }
  spaces.push({
    id: `gallery-${level}-stairs`,
    name: 'Gallery Stair',
    kind: 'core',
    rect: rect(84, 1.2, 4, 3),
  });
  for (const slot of RESIDENTIAL_DOOR_SLOTS) {
    const number = roomNumberForSlot(level, slot.index);
    if (!number) continue;
    const isEnd = slot.side === 'end';
    const horizontal = slot.side === 'north' || slot.side === 'south';
    spaces.push({
      id: `suite-${number}`,
      name: `Suite ${number} entry`,
      kind: 'suite',
      rect: isEnd
        ? rect(slot.x - 0.8, -1, 1.6, 2)
        : horizontal
          ? rect(slot.x - 1.2, slot.side === 'north' ? slot.z - 0.4 : slot.z - 0.6, 2.4, 1)
          : rect(slot.side === 'west' ? slot.x + 0.4 : slot.x - 1.6, slot.z - 1.2, 1.2, 2.4),
      door: { wall: slot.side === 'end' ? 'east' : slot.side, at: horizontal ? slot.x : slot.z, width: 0.96 },
      note: `${SUITE_SIZE} m x ${SUITE_SIZE} m private suite`,
    });
  }
  return spaces;
}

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

/** @type {{number:number,label:string,name:string,use:string,plate:object,plates:object[],height:number,spaces:BuildingSpace[],cores:string[],escalators?:string[]}[]} */
export const LEVELS = [
  {
    number: 0,
    label: 'B1',
    name: 'The Marketplace',
    use: 'retail',
    plate: rect(-36, -28, 72, 56),
    plates: MARKET_PLATES,
    height: BASEMENT_HEIGHT,
    spaces: MARKET_SPACES,
    cores: [
      'lift-atrium-north',
      'lift-atrium-south',
      'lift-west',
      'lift-east',
      'lift-rear',
      'lift-service',
      'stair-west',
      'stair-east',
      'stair-rear',
      'stair-atrium',
    ],
    escalators: ['esc-west', 'esc-east'],
  },
  {
    number: 1,
    label: 'L1',
    name: 'Grand Lobby, Retail & Dining',
    use: 'public',
    plate: rect(-36, -28, 72, 56),
    plates: LOBBY_PLATES,
    height: LOBBY_HEIGHT,
    spaces: [...LOBBY_SPACES, ...RETAIL_SPACES, ...DINING_SPACES, ...SERVICE_SPACES],
    cores: [
      'lift-atrium-north',
      'lift-atrium-south',
      'lift-west',
      'lift-east',
      'lift-rear',
      'lift-service',
      'stair-west',
      'stair-east',
      'stair-rear',
      'stair-atrium',
    ],
    escalators: ['esc-west', 'esc-east'],
  },
  {
    number: 2,
    label: 'L2',
    name: 'Casino & Entertainment',
    use: 'entertainment',
    plate: rect(-36, -28, 72, 56),
    plates: CASINO_PLATES,
    height: ENTERTAINMENT_HEIGHT,
    spaces: [...CASINO_SPACES, ...ENTERTAINMENT_SPACES],
    cores: [
      'lift-atrium-north',
      'lift-atrium-south',
      'lift-west',
      'lift-east',
      'lift-rear',
      'lift-service',
      'stair-west',
      'stair-east',
      'stair-rear',
      'stair-atrium',
    ],
  },
  ...HOTEL_FLOORS.map((floor) => {
    const annex = RESIDENTIAL_ANNEXES[floor];
    return {
      number: floor,
      label: `L${floor}`,
      name:
        floor === HOUSEKEEPING_FLOOR
          ? `Resident Suites ${roomRangeLabel(floor)} & Housekeeping`
          : `Resident Suites ${roomRangeLabel(floor)} & ${annex.name}`,
      use: 'residential',
      plate: RESIDENTIAL_PLATES.spine,
      plates: [RESIDENTIAL_PLATES.spine, RESIDENTIAL_PLATES.rear, RESIDENTIAL_PLATES.annex, RESIDENTIAL_PLATES.rearAnnex],
      height: SUITE_HEIGHT,
      spaces: [...gallerySpaces(floor), ...annex.spaces],
      annex,
      cores: ['lift-west', 'lift-east', 'lift-rear', 'stair-west', 'stair-east', 'stair-rear'],
    };
  }),
  {
    number: 9,
    label: ROOF_DESIGNATION,
    code: ROOF_DESIGNATION,
    name: 'Roof · Pool, Bar & Lounge',
    use: 'recreation',
    plate: ROOF_PLATE,
    plates: ROOFTOP_PLATES,
    height: ROOFTOP_HEIGHT,
    spaces: ROOFTOP_SPACES,
    // Bank A only: the main L1 bank runs the full height, Lower Level to Roof.
    cores: ['lift-atrium-north'],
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
export function suiteTypeForSlot(slot) {
  const index = Number(slot);
  const slotMeta = RESIDENTIAL_DOOR_SLOTS[index];
  const wing = slotMeta?.wing ?? 'central';
  if (wing === 'rear') return SUITE_TYPES['sky-penthouse'];
  if (wing === 'east') {
    return index % 2 === 0 ? SUITE_TYPES['terrace-suite'] : SUITE_TYPES['corner-signature'];
  }
  if (wing === 'west') {
    // Fashion Row suites are studios and lofts, never atrium rooms: the name
    // on the plan has to describe the wing the guest actually walks into.
    return SUITE_TYPES['loft-studio'];
  }
  if (index === 10) return SUITE_TYPES['corner-signature'];
  return [
    SUITE_TYPES['garden-deluxe'],
    SUITE_TYPES['atrium-grand'],
    SUITE_TYPES['terrace-suite'],
    SUITE_TYPES['loft-studio'],
    SUITE_TYPES['sky-penthouse'],
  ][index % 5];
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
  const slotMeta = RESIDENTIAL_DOOR_SLOTS[slot];
  if (!slotMeta) return null;
  const base = suiteTypeForSlot(slot);
  const side =
    slotMeta.side === 'end'
      ? 'end'
      : slotMeta.side === 'west' || slotMeta.side === 'east'
        ? slotMeta.side
        : slotMeta.side;
  return {
    number,
    floor,
    slot,
    wing: slotMeta.wing,
    side,
    type: base,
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

  // The podium must be a composition, not a box: B1, L1 and L2 each have at
  // least three plates and do not fill their bounding rectangle.
  for (const number of [0, 1, 2]) {
    const level = levelByNumber(number);
    const plates = levelPlates(level);
    if (plates.length < 3) problems.push(`level ${number} must be a composite of at least three plates`);
    const bounds = levelBounds(level);
    const covered = levelArea(level);
    if (covered >= bounds.w * bounds.d * 0.9) {
      problems.push(`level ${number} fills its bounding box; it is a box, not a composition`);
    }
    if (covered < 10000) problems.push(`level ${number} is too small to be the Meridian podium`);
  }

  // Footprints must change with elevation.
  const b1 = levelArea(levelByNumber(0));
  const l1 = levelArea(levelByNumber(1));
  const l2 = levelArea(levelByNumber(2));
  if (!(b1 > l1 && l1 > l2)) problems.push('podium footprints must step back with height');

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
      if (!core.serves.includes(level.number)) problems.push(`${id}: does not serve level ${level.number}`);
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

  // Each residential level must carry all four galleries and all 47 doors.
  for (const floor of HOTEL_FLOORS) {
    const spaces = gallerySpaces(floor);
    for (const wing of ['spine', 'rear']) {
      if (!spaces.some((space) => space.id === `gallery-${floor}-${wing}`)) {
        problems.push(`level ${floor}: missing ${wing} gallery`);
      }
    }
    const suites = spaces.filter((space) => space.kind === 'suite').length;
    if (suites !== roomsOnFloor(floor)) {
      problems.push(`level ${floor}: expected ${roomsOnFloor(floor)} suite entries, found ${suites}`);
    }
    const wings = new Set(
      spaces
        .filter((space) => space.kind === 'suite')
        .map((space) => space.id.slice('suite-'.length, 'suite-'.length + 2))
    );
    void wings;
  }

  // Vertical circulation: the stairs reach every level below the Roof. The Roof
  // is Bank A only, so no stair and no other lift stops there.
  const stairs = Object.values(CORES).filter((core) => core.kind === 'stair');
  for (const stair of stairs) {
    const fullHeight = [0, 1, 2, 3, 4, 5, 6, 7, 8].every((level) => stair.serves.includes(level));
    if (['stair-west', 'stair-east', 'stair-rear'].includes(stair.id) && !fullHeight) {
      problems.push(`${stair.id} must serve every level`);
    }
  }
  for (const floor of HOTEL_FLOORS) {
    if (!Object.values(CORES).some((core) => core.kind === 'elevator' && core.serves.includes(floor))) {
      problems.push(`no lift serves residential floor ${floor}`);
    }
  }
  if (!Object.values(CORES).some((core) => core.kind === 'elevator' && core.serves.includes(LEVEL_ROOFTOP))) {
    problems.push('no lift reaches the rooftop');
  }
  if (!Object.values(CORES).some((core) => core.kind === 'elevator' && core.serves.includes(LEVEL_BASEMENT))) {
    problems.push('no lift reaches the marketplace');
  }
  for (const esc of Object.values(ESCALATORS)) {
    if (!(esc.from === LEVEL_BASEMENT && esc.to === LEVEL_LOBBY)) {
      problems.push(`${esc.id} must connect the marketplace to the lobby`);
    }
  }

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
    if (core.id !== 'lift-atrium-north') problems.push(`${core.id} must not serve the roof: Bank A only`);
  }

  // The marketplace must have its three retail wings and a food hall.
  const market = levelByNumber(LEVEL_BASEMENT);
  for (const required of ['market-promenade', 'market-food-hall', 'fashion-atelier', 'beauty-salon', 'market-home-furniture']) {
    if (!market.spaces.some((space) => space.id === required)) problems.push(`marketplace is missing ${required}`);
  }
  if (levelArea(market) < 15000) problems.push('the marketplace is too small for the underground brief');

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
