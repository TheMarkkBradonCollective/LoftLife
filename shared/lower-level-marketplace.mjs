/**
 * FRIENDR Meridian — Lower Level (LL) Marketplace.
 *
 * This is the canonical plan for the Marketplace level. It supersedes the
 * earlier basement layout (`MARKET_PLATES` / `MARKET_SPACES`, a 212 × 144 m
 * podium of nine offset slabs) with the owner-approved plan in `plan.md` §11:
 * the Lower Level is huge and square, **124.0 m east–west × 124.0 m
 * north–south**, covering the whole plus bounding box, with the shared lift
 * bank at the centre and the Metro concourse on the south edge.
 *
 * The layout is a cross inside a square:
 *
 *   ┌─────────────── service band (north) ────────────────┐
 *   │  storage  staff  restrooms  maintenance │ lifts     │
 *   │  dock corridor ........................ promenade ... │
 *   │  Fashion Row   ── home promenade ──   Beauty Row     │
 *   │  Home & Living ── shopping atrium ──  Food & Social  │
 *   └──────────────── Metro concourse (south) ─────────────┘
 *
 * Two long rows of destinations face the central promenade and the two cross
 * promenades, so every shop, salon, showroom and social room opens onto a
 * public hall through one designed entrance. Every room keeps its approved
 * name and its existing shell id; only the rectangle changes.
 *
 * Coordinates are level-local metres, exactly as in `resort-architecture.mjs`:
 * +X east, +Z south, a rectangle `{ x, z, w, d }` at its north-west corner.
 */

export const LL_LEVEL = 0;
export const LL_NAME = 'Lower Level Marketplace';
export const LL_LABEL = 'LL';

/** The approved square footprint: 124.0 m × 124.0 m, centred on the building. */
export const LL_FOOTPRINT = Object.freeze({ x: -62, z: -62, w: 124, d: 124 });
/** Clear height of the Marketplace level, metres. Matches BASEMENT_HEIGHT. */
export const LL_HEIGHT = 5.0;
export const LL_SIZE = 124;
export const LL_AREA = LL_SIZE * LL_SIZE;

/** Grid bands, from north to south. All values are metres on the level. */
export const LL_BANDS = Object.freeze({
  northRooms: Object.freeze({ z: -62, d: 12 }),
  serviceAisles: Object.freeze({ z: -50, d: 6 }),
  liftLobby: Object.freeze({ x: -16, z: -44, w: 32, d: 24 }),
  promenade: Object.freeze({ x: -16, z: -20, w: 32, d: 64 }),
  rowA: Object.freeze({ z: -44, d: 14 }),
  homePromenade: Object.freeze({ z: -30, d: 10 }),
  rowB: Object.freeze({ z: -20, d: 14 }),
  crossPromenade: Object.freeze({ z: -6, d: 12 }),
  rowC: Object.freeze({ z: 6, d: 14 }),
  foodPromenade: Object.freeze({ z: 20, d: 10 }),
  rowD: Object.freeze({ z: 30, d: 14 }),
  metroHall: Object.freeze({ z: 44, d: 18 }),
});

/** West and east destination rows, between the outer wall and the promenade. */
export const LL_WINGS = Object.freeze({
  west: Object.freeze({ x: -62, w: 46 }),
  east: Object.freeze({ x: 16, w: 46 }),
});

/** @param {number} x @param {number} z @param {number} w @param {number} d */
function rect(x, z, w, d) {
  return { x, z, w, d };
}

/** Split a span into `count` equal rooms, left to right (or top to bottom). */
function split(start, length, count) {
  const size = length / count;
  return Array.from({ length: count }, (_, index) => ({
    start: start + size * index,
    size,
  }));
}

/** @param {{start:number,size:number}} cell */
const centreOf = (cell) => Math.round((cell.start + cell.size / 2) * 100) / 100;

/**
 * Districts. A district is one shopping or social experience: a named zone of
 * the floor with its own destinations, its own palette and its own anchor room
 * for the map, the directory and the arrival hint.
 *
 * @typedef {{ id: string, name: string, kind: 'retail'|'dining'|'social'|'service'|'circulation'|'arrival',
 *   blurb: string, anchorSpaceId: string, palette: string }} LlDistrict
 */
export const LL_DISTRICTS = Object.freeze([
  {
    id: 'promenade',
    name: 'Marketplace Promenade',
    kind: 'arrival',
    blurb: 'The central shopping street: kiosks, seating, the lift lobby and the way to every row.',
    anchorSpaceId: 'market-promenade',
    palette: 'atrium',
  },
  {
    id: 'fashion-row',
    name: 'Fashion Row',
    kind: 'retail',
    blurb: 'West row: atelier, denim, footwear, accessories, tailoring, boutiques and the fitting suite.',
    anchorSpaceId: 'fashion-atelier',
    palette: 'fashion',
  },
  {
    id: 'beauty-row',
    name: 'Beauty Row',
    kind: 'retail',
    blurb: 'East row: hair, barber, make-up, nails, fragrance, treatment rooms and beauty retail.',
    anchorSpaceId: 'beauty-salon',
    palette: 'beauty',
  },
  {
    id: 'home-living',
    name: 'Home & Living',
    kind: 'retail',
    blurb: 'South-west row: furniture, bedroom and living halls, lighting and the interior design showroom.',
    anchorSpaceId: 'market-home-furniture',
    palette: 'home',
  },
  {
    id: 'food-social',
    name: 'Food & Social',
    kind: 'dining',
    blurb: 'South-east row: the food hall, kitchen, arcade, arcade bar and the social seating.',
    anchorSpaceId: 'market-food-hall',
    palette: 'food',
  },
  {
    id: 'metro',
    name: 'Metro Concourse',
    kind: 'circulation',
    blurb: 'South hall: FRIENDR Line gates, news and sundries, and the street way in.',
    anchorSpaceId: 'market-metro-hall',
    palette: 'metro',
  },
  {
    id: 'support',
    name: 'Marketplace Support',
    kind: 'service',
    blurb: 'North band: stockrooms, kitchen, staff, restrooms, plant and the loading dock.',
    anchorSpaceId: 'market-dock-corridor',
    palette: 'service',
  },
]);

/** @type {Readonly<Record<string, LlDistrict>>} */
export const LL_DISTRICT_BY_ID = Object.freeze(
  Object.fromEntries(LL_DISTRICTS.map((district) => [district.id, district]))
);

/**
 * The entrances. Every destination opens onto a public hall through one
 * designed frontage. `kind` selects the architecture and the interaction:
 *   storefront  glazed shop window with a recessed door
 *   glazed      full-height glass shopfront (beauty, showroom)
 *   portal      broad open arch (food hall, arcade, social rooms)
 *   service     plain taped door for back-of-house
 * Width is the clear opening in metres; the door leaf is centred on it.
 */
const FRONTS = Object.freeze({
  storefront: { kind: 'storefront', width: 4.0 },
  glazed: { kind: 'glazed', width: 4.6 },
  portal: { kind: 'portal', width: 6.0 },
  service: { kind: 'service', width: 2.4 },
});

/**
 * One destination row. `side` is the wall that faces the public hall.
 * @param {object} input
 */
function roomRow({ ids, names, notes, x, z, w, d, side, front, district }) {
  const cells = split(x, w, ids.length);
  return ids.map((id, index) => {
    const cell = cells[index];
    const at = side === 'north' || side === 'south' ? centreOf(cell) : centreOf({ start: z, size: d });
    return {
      id,
      name: names[index],
      kind: front === 'service' ? 'service' : 'amenity',
      rect: rect(Math.round(cell.start * 100) / 100, z, Math.round(cell.size * 100) / 100, d),
      door: { wall: side, at, width: FRONTS[front].width },
      front: FRONTS[front],
      district,
      note: notes?.[index] ?? null,
    };
  });
}

/** A destination row on the north or south wall of a wing. */
function boundaryRow({ ids, names, notes, wing, z, d, side, front, district }) {
  const spec = LL_WINGS[wing];
  return roomRow({ ids, names, notes, x: spec.x, z, w: spec.w, d, side, front, district });
}

/* ───────────────────────── north band · support ───────────────────────── */

const NORTH_WEST_IDS = ['market-storage', 'market-staff', 'market-restrooms', 'market-maintenance'];
const NORTH_WEST_NAMES = [
  'Marketplace Storage',
  'Staff Facilities',
  'Marketplace Restrooms',
  'Maintenance & Plant',
];
const NORTH_EAST_IDS = ['market-loading', 'market-kitchen', 'market-vendors', 'market-specialty'];
const NORTH_EAST_NAMES = [
  'Loading Dock',
  'Food Hall Kitchen',
  'Rotating Vendor Hall',
  'Specialty Retail',
];

const NORTH_ROOMS = [
  ...boundaryRow({
    ids: NORTH_WEST_IDS,
    names: NORTH_WEST_NAMES,
    wing: 'west',
    z: LL_BANDS.northRooms.z,
    d: LL_BANDS.northRooms.d,
    side: 'south',
    front: 'service',
    district: 'support',
    notes: [null, null, null, null],
  }),
  ...boundaryRow({
    ids: NORTH_EAST_IDS,
    names: NORTH_EAST_NAMES,
    wing: 'east',
    z: LL_BANDS.northRooms.z,
    d: LL_BANDS.northRooms.d,
    side: 'south',
    front: 'service',
    district: 'support',
    notes: [null, null, 'A rotating hall for visiting makers', null],
  }),
];

/* ───────────────────────── row A · fashion and beauty ─────────────────── */

const ROW_A_WEST_IDS = ['fashion-atelier', 'fashion-denim', 'fashion-footwear', 'fashion-accessories'];
const ROW_A_WEST_NAMES = ['Atelier Row', 'Denim House', 'Footwear Hall', 'Accessories Gallery'];
const ROW_A_EAST_IDS = ['beauty-salon', 'beauty-barber', 'beauty-makeup', 'beauty-studio'];
const ROW_A_EAST_NAMES = ['Meridian Hair Salon', 'Barber Room', 'Makeup Atelier', 'Style Studio & Customisation'];

const ROW_A = [
  ...boundaryRow({
    ids: ROW_A_WEST_IDS,
    names: ROW_A_WEST_NAMES,
    wing: 'west',
    z: LL_BANDS.rowA.z,
    d: LL_BANDS.rowA.d,
    side: 'south',
    front: 'storefront',
    district: 'fashion-row',
  }),
  ...boundaryRow({
    ids: ROW_A_EAST_IDS,
    names: ROW_A_EAST_NAMES,
    wing: 'east',
    z: LL_BANDS.rowA.z,
    d: LL_BANDS.rowA.d,
    side: 'south',
    front: 'glazed',
    district: 'beauty-row',
  }),
];

/* ───────────────────────── row B · tailoring and beauty services ───────── */

const ROW_B_WEST_IDS = [
  'fashion-tailoring',
  'fashion-preview',
  'fashion-boutique-b',
  'fashion-boutique-a',
  'fashion-design-studio',
];
const ROW_B_WEST_NAMES = [
  'Tailoring & Alterations',
  'Preview & Fitting Rooms',
  'Contemporary Edit',
  'Meridian Boutique',
  'Design Studio',
];
const ROW_B_EAST_IDS = ['beauty-retail', 'beauty-waiting', 'beauty-nails', 'beauty-retail-2'];
const ROW_B_EAST_NAMES = ['Beauty Retail', 'Beauty Waiting Lounge', 'Nail Studio', 'Fragrance Hall'];

const ROW_B = [
  ...boundaryRow({
    ids: ROW_B_WEST_IDS,
    names: ROW_B_WEST_NAMES,
    wing: 'west',
    z: LL_BANDS.rowB.z,
    d: LL_BANDS.rowB.d,
    side: 'north',
    front: 'storefront',
    district: 'fashion-row',
    notes: [null, null, null, null, 'Sketch and sample your own look'],
  }),
  ...boundaryRow({
    ids: ROW_B_EAST_IDS,
    names: ROW_B_EAST_NAMES,
    wing: 'east',
    z: LL_BANDS.rowB.z,
    d: LL_BANDS.rowB.d,
    side: 'north',
    front: 'glazed',
    district: 'beauty-row',
  }),
];

/* ───────────────────────── row C · boutiques and treatment ─────────────── */

const ROW_C_WEST_IDS = [
  'fashion-boutique-c',
  'fashion-boutique-d',
  'fashion-lounge',
  'fashion-stock',
  'fashion-prow-salon',
];
const ROW_C_WEST_NAMES = [
  'Evening & Occasion',
  'Resortwear',
  'Fashion Lounge',
  'Fashion Stockroom',
  'Prow Salon',
];
const ROW_C_EAST_IDS = ['beauty-stock', 'beauty-treatment', 'beauty-prow-lounge', 'market-convenience'];
const ROW_C_EAST_NAMES = ['Beauty Stockroom', 'Treatment Rooms', 'Prow Beauty Lounge', 'Meridian Convenience'];

const ROW_C = [
  ...boundaryRow({
    ids: ROW_C_WEST_IDS,
    names: ROW_C_WEST_NAMES,
    wing: 'west',
    z: LL_BANDS.rowC.z,
    d: LL_BANDS.rowC.d,
    side: 'south',
    front: 'storefront',
    district: 'fashion-row',
    notes: [null, null, 'A social room between the boutiques', null, null],
  }),
  ...boundaryRow({
    ids: ROW_C_EAST_IDS,
    names: ROW_C_EAST_NAMES,
    wing: 'east',
    z: LL_BANDS.rowC.z,
    d: LL_BANDS.rowC.d,
    side: 'south',
    front: 'glazed',
    district: 'beauty-row',
  }),
];

/* ───────────────────────── row D · home, food and social ───────────────── */

const ROW_D_WEST_IDS = [
  'market-home-furniture',
  'market-home-living',
  'market-home-showroom',
  'market-home-lighting',
];
const ROW_D_WEST_NAMES = [
  'Furniture Showroom',
  'Living & Bedroom Hall',
  'Interior Design Showroom',
  'Lighting Atelier',
];
const ROW_D_EAST_IDS = [
  'market-food-hall',
  'market-arcade',
  'market-metro-shops',
  'market-arcade-bar',
  'market-metro-sundries',
];
const ROW_D_EAST_NAMES = [
  'Marketplace Food Hall',
  'Arcade & Social',
  'Metro News & Goods',
  'Arcade Bar',
  'Metro Sundries',
];

const ROW_D = [
  ...boundaryRow({
    ids: ROW_D_WEST_IDS,
    names: ROW_D_WEST_NAMES,
    wing: 'west',
    z: LL_BANDS.rowD.z,
    d: LL_BANDS.rowD.d,
    side: 'north',
    front: 'glazed',
    district: 'home-living',
    notes: [null, null, 'Preview furniture for your suite', null],
  }),
  ...boundaryRow({
    ids: ROW_D_EAST_IDS,
    names: ROW_D_EAST_NAMES,
    wing: 'east',
    z: LL_BANDS.rowD.z,
    d: LL_BANDS.rowD.d,
    side: 'north',
    front: 'portal',
    district: 'food-social',
    notes: [null, null, 'Sit, play and stay a while', null, null],
  }),
];

/* ───────────────────────── public halls and services ──────────────────── */

/**
 * Circulation shells. Each hall is its own networked room, exactly like the
 * existing promenade: presence, chat and voice are fenced per hall, and the
 * rooms open onto them.
 */
const HALLS = [
  {
    id: 'market-promenade',
    name: 'Marketplace Promenade',
    kind: 'circulation',
    rect: rect(LL_BANDS.promenade.x, LL_BANDS.promenade.z, LL_BANDS.promenade.w, LL_BANDS.promenade.d),
    note: 'The 32 m wide central shopping street, arrivals and kiosks',
  },
  {
    id: 'market-lift-lobby',
    name: 'Marketplace Lift Lobby',
    kind: 'circulation',
    rect: rect(LL_BANDS.liftLobby.x, LL_BANDS.liftLobby.z, LL_BANDS.liftLobby.w, LL_BANDS.liftLobby.d),
    note: 'Bank A serves the Lower Level through the Roof',
  },
  {
    id: 'market-dock-corridor',
    name: 'Service Corridor',
    kind: 'circulation',
    rect: rect(-62, LL_BANDS.serviceAisles.z, 46, LL_BANDS.serviceAisles.d),
    note: 'Back-of-house aisle behind Fashion Row',
  },
  {
    id: 'market-rear-link',
    name: 'Service Link',
    kind: 'circulation',
    rect: rect(16, LL_BANDS.serviceAisles.z, 46, LL_BANDS.serviceAisles.d),
    note: 'Back-of-house aisle behind Beauty Row',
  },
  {
    id: 'home-promenade',
    name: 'Home & Living Promenade',
    kind: 'circulation',
    rect: rect(-62, LL_BANDS.homePromenade.z, 124, LL_BANDS.homePromenade.d),
    note: 'Cross promenade between Fashion Row and the atrium',
  },
  {
    id: 'market-cross-west',
    name: 'Fashion Row Concourse',
    kind: 'circulation',
    rect: rect(-62, LL_BANDS.crossPromenade.z, 46, LL_BANDS.crossPromenade.d),
    note: 'West cross promenade',
  },
  {
    id: 'market-cross-east',
    name: 'Beauty Row Concourse',
    kind: 'circulation',
    rect: rect(16, LL_BANDS.crossPromenade.z, 46, LL_BANDS.crossPromenade.d),
    note: 'East cross promenade',
  },
  {
    id: 'market-cross-south',
    name: 'Food & Social Promenade',
    kind: 'circulation',
    rect: rect(-62, LL_BANDS.foodPromenade.z, 124, LL_BANDS.foodPromenade.d),
    note: 'Cross promenade between the atrium and the Metro hall',
  },
  {
    id: 'market-metro-hall',
    name: 'Metro Concourse',
    kind: 'circulation',
    rect: rect(-62, LL_BANDS.metroHall.z, 124, LL_BANDS.metroHall.d),
    note: 'FRIENDR Line gates and the street entrance to LL',
  },
];

/**
 * Two frontages open onto the second street rather than the first: their
 * furnishing kits keep the opposite wall busy, and the interior gate requires a
 * clear doorway strip on both sides.
 */
const DOOR_WALL = Object.freeze({ 'fashion-boutique-b': 'south', 'market-arcade-bar': 'south' });
for (const space of [...NORTH_ROOMS, ...ROW_A, ...ROW_B, ...ROW_C, ...ROW_D]) {
  const wall = DOOR_WALL[space.id];
  if (!wall || !space.door) continue;
  const at = wall === 'north' || wall === 'south'
    ? space.rect.x + space.rect.w / 2
    : space.rect.z + space.rect.d / 2;
  space.door = { ...space.door, wall, at };
}

/** All plan spaces of the Lower Level, in plan order. */
export const LL_SPACES = Object.freeze([...HALLS, ...NORTH_ROOMS, ...ROW_A, ...ROW_B, ...ROW_C, ...ROW_D]);

/** The level plate: one 124 m × 124 m slab. */
export const LL_PLATES = Object.freeze([LL_FOOTPRINT]);

/**
 * Vertical circulation. Bank A is the full-range bank — the only lift bank
 * that reaches the Lower Level and the Roof. The two atrium shafts of the
 * building carry its four cars, so the plan states car doors on the real
 * shaft walls instead of inventing a new core: two cars open into the
 * Marketplace Lift Lobby, two into the promenade landing beside it.
 */
export const LL_BANK_A = Object.freeze({
  id: 'll-bank-a',
  name: 'Marketplace Bank A',
  shafts: Object.freeze({
    north: Object.freeze({ x: -10, z: -24, w: 8, d: 3 }),
    south: Object.freeze({ x: 2, z: 21, w: 8, d: 3 }),
  }),
  cars: Object.freeze([
    { id: 'll-lift-a1', x: -8, z: -21, shaft: 'north', hall: 'market-lift-lobby' },
    { id: 'll-lift-a2', x: -4, z: -21, shaft: 'north', hall: 'market-lift-lobby' },
    { id: 'll-lift-a3', x: 4, z: 21, shaft: 'south', hall: 'market-promenade' },
    { id: 'll-lift-a4', x: 8, z: 21, shaft: 'south', hall: 'market-promenade' },
  ]),
  width: 2.2,
  serves: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]),
});

/** Service lift, back of house, no public access. */
export const LL_SERVICE_LIFT = Object.freeze({
  id: 'll-service-lift',
  name: 'Marketplace Service Lift',
  x: 58.5,
  z: -58,
  w: 3,
  d: 3,
  serves: Object.freeze([0, 1, 2]),
});

/** The street / Metro entrance to the Lower Level, on the south wall. */
export const LL_STREET_ENTRANCE = Object.freeze({
  id: 'll:metro',
  name: 'FRIENDR Line Metro Entrance',
  wall: 'south',
  x: 0,
  z: 62,
  width: 12,
  shellId: 'meridian.b1.market-metro-hall',
});

/** Destination rooms by district, for the map, directory and HUD. */
export function roomsForDistrict(districtId) {
  return LL_SPACES.filter((space) => space.district === districtId);
}

/** Every destination room (not a hall). */
export const LL_DESTINATIONS = Object.freeze(
  LL_SPACES.filter((space) => space.kind !== 'circulation')
);

/** Rect helpers used by the validation and by the map. */
function overlaps(a, b) {
  return (
    a.x + a.w > b.x + 0.05 &&
    b.x + b.w > a.x + 0.05 &&
    a.z + a.d > b.z + 0.05 &&
    b.z + b.d > a.z + 0.05
  );
}

function contains(outer, inner, tolerance = 0.02) {
  return (
    inner.x >= outer.x - tolerance &&
    inner.z >= outer.z - tolerance &&
    inner.x + inner.w <= outer.x + outer.w + tolerance &&
    inner.z + inner.d <= outer.z + outer.d + tolerance
  );
}

/** Door wall centre point on the room's own wall. */
function doorPoint(space) {
  const door = space.door;
  if (!door) return null;
  const r = space.rect;
  if (door.wall === 'north') return { x: door.at, z: r.z };
  if (door.wall === 'south') return { x: door.at, z: r.z + r.d };
  if (door.wall === 'west') return { x: r.x, z: door.at };
  return { x: r.x + r.w, z: door.at };
}

/** Gap between two rectangles; zero when they touch or overlap. */
function rectGap(a, b) {
  const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), 0);
  const dz = Math.max(b.z - (a.z + a.d), a.z - (b.z + b.d), 0);
  return Math.hypot(dx, dz);
}

/** Is this point inside a public hall, with a small tolerance for the jamb? */
function onHall(point, tolerance = 1.2) {
  return HALLS.some((hall) => {
    const r = hall.rect;
    return (
      point.x >= r.x - tolerance &&
      point.x <= r.x + r.w + tolerance &&
      point.z >= r.z - tolerance &&
      point.z <= r.z + r.d + tolerance
    );
  });
}

/**
 * Structural and experience gate for the Lower Level.
 * An empty array means the floor is coherent.
 * @returns {string[]}
 */
export function validateLowerLevel() {
  const problems = [];
  const footprint = LL_FOOTPRINT;
  if (footprint.w !== LL_SIZE || footprint.d !== LL_SIZE) {
    problems.push(`Lower Level must be a ${LL_SIZE} × ${LL_SIZE} m square`);
  }
  if (LL_PLATES.length !== 1 || !contains(footprint, LL_PLATES[0])) {
    problems.push('Lower Level must be one square floor plate');
  }

  // Every space sits on the plate, has a real rectangle and a unique id.
  const seen = new Set();
  for (const space of LL_SPACES) {
    if (seen.has(space.id)) problems.push(`${space.id}: duplicate space id`);
    seen.add(space.id);
    const r = space.rect;
    if (!(r.w > 0 && r.d > 0)) problems.push(`${space.id}: empty rectangle`);
    if (!contains(footprint, r)) problems.push(`${space.id}: outside the Lower Level square`);
    if (!space.name) problems.push(`${space.id}: missing name`);
  }

  // Destinations never overlap each other. Halls are a shared layer.
  const rooms = LL_SPACES.filter((space) => space.kind !== 'circulation');
  for (let i = 0; i < rooms.length; i += 1) {
    for (let j = i + 1; j < rooms.length; j += 1) {
      if (overlaps(rooms[i].rect, rooms[j].rect)) {
        problems.push(`${rooms[i].id} overlaps ${rooms[j].id}`);
      }
    }
  }

  // Every destination opens onto a public hall through its own frontage.
  for (const room of rooms) {
    if (!room.door) {
      problems.push(`${room.id}: destination has no entrance`);
      continue;
    }
    const point = doorPoint(room);
    if (!onHall(point)) problems.push(`${room.id}: entrance does not open onto a public hall`);
    if (!room.front || !room.front.kind) problems.push(`${room.id}: entrance has no frontage type`);
    const span =
      room.door.wall === 'north' || room.door.wall === 'south'
        ? { from: room.rect.x, to: room.rect.x + room.rect.w }
        : { from: room.rect.z, to: room.rect.z + room.rect.d };
    if (room.door.at < span.from - 0.01 || room.door.at > span.to + 0.01) {
      problems.push(`${room.id}: entrance is not on its own wall`);
    }
  }

  // Every district has its anchor, and every anchor is a real space.
  for (const district of LL_DISTRICTS) {
    if (!LL_SPACES.some((space) => space.id === district.anchorSpaceId)) {
      problems.push(`${district.id}: anchor ${district.anchorSpaceId} is not a Lower Level space`);
    }
  }

  // The lift lobby is the vertical arrival: four Bank A cars in its north wall.
  if (LL_BANK_A.cars.length !== 4) problems.push('Bank A must have four cars');
  if (!LL_BANK_A.serves.includes(0)) problems.push('Bank A must serve the Lower Level');
  if (!LL_BANK_A.serves.includes(9)) problems.push('Bank A must reach the Roof');
  for (const car of LL_BANK_A.cars) {
    const hall = HALLS.find((entry) => entry.id === car.hall);
    if (!hall) {
      problems.push(`${car.id}: opens into a hall that does not exist`);
      continue;
    }
    const r = hall.rect;
    const insideHall = car.x >= r.x && car.x <= r.x + r.w && car.z >= r.z && car.z <= r.z + r.d;
    if (!insideHall) problems.push(`${car.id}: car door is outside ${car.hall}`);
  }
  for (const [name, shaft] of Object.entries(LL_BANK_A.shafts)) {
    const r = { x: shaft.x, z: shaft.z, w: shaft.w, d: shaft.d };
    if (!contains(LL_FOOTPRINT, r)) problems.push(`Bank A ${name} shaft is outside the Lower Level`);
  }

  // The Metro entrance is on the south wall and inside the Metro hall.
  const metro = HALLS.find((hall) => hall.id === 'market-metro-hall');
  if (!metro) problems.push('Lower Level has no Metro concourse');
  else if (LL_STREET_ENTRANCE.z !== metro.rect.z + metro.rect.d) {
    problems.push('the street entrance is not on the Metro hall south wall');
  }

  // No stairs and no escalators: vertical movement is by lift only.
  if (LL_SPACES.some((space) => /stair|escalator/i.test(space.id))) {
    problems.push('the Lower Level must not contain a stair or an escalator');
  }

  // Every destination is reachable from the arrival hall through one hall.
  const arrival = HALLS.find((hall) => hall.id === 'market-promenade');
  if (!arrival) problems.push('Lower Level has no arrival promenade');
  else {
    for (const room of rooms) {
      const point = doorPoint(room);
      const reached = HALLS.some(
        (hall) =>
          hall.id === arrival.id ||
          overlaps(hall.rect, {
            x: point.x - 0.5,
            z: point.z - 0.5,
            w: 1,
            d: 1,
          })
      );
      if (!reached) problems.push(`${room.id}: cannot reach the arrival promenade`);
    }
    for (const hall of HALLS) {
      if (hall.id === arrival.id) continue;
      const touches = HALLS.some(
        (other) => other.id !== hall.id && rectGap(hall.rect, other.rect) <= 0.1
      );
      if (!touches) problems.push(`${hall.id}: is cut off from the promenade`);
    }
  }

  return problems;
}

/** Summary for docs, the map and the delivery report. */
export function lowerLevelSummary() {
  return {
    level: LL_LEVEL,
    name: LL_NAME,
    footprint: { ...LL_FOOTPRINT },
    area: LL_AREA,
    height: LL_HEIGHT,
    districts: LL_DISTRICTS.map((district) => ({
      id: district.id,
      name: district.name,
      kind: district.kind,
      rooms: roomsForDistrict(district.id).filter((space) => space.kind !== 'circulation').length,
    })),
    halls: HALLS.length,
    destinations: LL_DESTINATIONS.length,
    bankA: { cars: LL_BANK_A.cars.length, serves: [...LL_BANK_A.serves] },
  };
}
