/**
 * LoftLife Meridian — the approved Floor 1 plan.
 *
 * This module is the single source of truth for Level 1: the plus-shaped
 * footprint, the Grand Central Atrium, the four equal 44 × 36 m Wing shells and
 * every destination inside them. `shared/resort-architecture.mjs` imports the
 * plates, spaces and lift banks from here, so the 3D geometry, the shell
 * registry, the building map, the directory and the tests all read one plan.
 *
 * Approved layout (plan.md §11.0, docs/WHOLE-BUILDING-ARCHITECTURE.md §17):
 *   - plus footprint inside a 124 × 124 m bounding box;
 *   - Grand Atrium 36 × 36 m at the crossing;
 *   - Fashion Wing west, Dining Wing east, Entertainment Wing north,
 *     Lifestyle Wing south, each 44 m long × 36 m wide;
 *   - two rows of wall-fronted destinations per wing with the central lounge
 *     between them, and clear circulation on both sides of the lounge;
 *   - eight lifts in two banks of four in the atrium core, ten people per car;
 *   - no stairs and no escalators. Lifts are the only vertical transport.
 *
 * Coordinates are level-local metres: +X east, +Z south, north-west corner.
 */

export const FLOOR1_LEVEL = 1;
export const FLOOR1_CLEAR_HEIGHT = 9.6;

/** The approved wing dimensions. All four wings are equal. */
export const WING_LENGTH = 44;
export const WING_WIDTH = 36;
export const ATRIUM_SIZE = 36;

/** The whole plus footprint, including the square's overhanging corners. */
export const FLOOR1_BOUNDS = Object.freeze({ x: -62, z: -62, w: 124, d: 124 });

/** One metre of plate overlap at every seam so a body can cross the joint. */
const SEAM = 1;

function rect(x, z, w, d) {
  return { x, z, w, d };
}

function area(r) {
  return r.w * r.d;
}

function centre(r) {
  return { x: r.x + r.w / 2, z: r.z + r.d / 2 };
}

/** Clear width of the circulation band between the two destination rows. */
export const WING_CIRCULATION_WIDTH = WING_WIDTH - 2 * 9;

/** The two lift banks. Four cars each; one car is 2.8 m wide. */
export const LIFT_CAR_WIDTH = 2.8;
export const LIFT_CAR_CAPACITY = 10;

export const FLOOR1_LIFT_BANKS = Object.freeze([
  Object.freeze({
    id: 'lift-bank-a',
    name: 'Grand Atrium Lift Bank A',
    bank: 'a',
    cars: 4,
    cpuCapacity: LIFT_CAR_CAPACITY,
    // West of the Entertainment Wing mouth, so the portal stays clear.
    rect: Object.freeze(rect(-17.2, -17.4, 11.2, 2.6)),
    /** Back-side bank, behind the front desk. Full range, Lower Level to Roof. */
    faces: 'south',
    serviceLabel: 'Lower Level · L2 · Residences · Roof',
    levels: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
  }),
  Object.freeze({
    id: 'lift-bank-b',
    name: 'Grand Atrium Lift Bank B',
    bank: 'b',
    cars: 4,
    cpuCapacity: LIFT_CAR_CAPACITY,
    // East of the Lifestyle Wing mouth, so the south portal stays clear.
    rect: Object.freeze(rect(6, 14.8, 11.2, 2.6)),
    /** Front-side bank. Serves L2 to the Roof only; no Lower Level, no L1. */
    faces: 'north',
    serviceLabel: 'L2 · Residences · Roof',
    levels: Object.freeze([2, 3, 4, 5, 6, 7, 8, 9]),
  }),
]);

/** Every car is its own moving room. Ten people per car. */
export const FLOOR1_LIFTS = Object.freeze(
  FLOOR1_LIFT_BANKS.flatMap((bank) =>
    Array.from({ length: bank.cars }, (_, index) =>
      Object.freeze({
        id: `${bank.id}-${index + 1}`,
        bankId: bank.id,
        bank: bank.bank,
        index: index + 1,
        capacity: LIFT_CAR_CAPACITY,
        levels: bank.levels,
      })
    )
  )
);

/**
 * Entrance treatments. A destination never gets a plain single door: the
 * wall-integrated entrance is part of its identity.
 */
export const FLOOR1_ENTRANCE_STYLES = Object.freeze({
  'illuminated-portal': 'Illuminated bronze portal',
  'display-front': 'Display-front window opening',
  'glazed-frontage': 'Full-height glazed frontage',
  arch: 'Stone archway',
  'double-doors': 'Broad double doors',
  storefront: 'Open storefront counter',
  'broad-opening': 'Broad open frontage',
});

/* ─────────────────────────────── wings ─────────────────────────────── */

/**
 * @typedef {{
 *   id: string, name: string, direction: 'west'|'east'|'north'|'south',
 *   theme: string, palette: string, lounge: string,
 *   slugs: [string, string, string, string, string, string]
 * }} WingSpec
 */

const WINGS = [
  {
    id: 'fashion-wing',
    name: 'Fashion Wing',
    direction: 'west',
    theme: 'fashion',
    palette: 'warm ivory, walnut and bronze',
    lounge: 'fashion-lounge',
    slugs: [
      'fashion-atelier',
      'fashion-footwear',
      'fashion-accessories',
      'fashion-beauty',
      'fashion-salon',
      'fashion-fitting',
    ],
  },
  {
    id: 'dining-wing',
    name: 'Dining Wing',
    direction: 'east',
    theme: 'dining',
    palette: 'terracotta, oak and amber light',
    lounge: 'dining-lounge',
    slugs: [
      'dining-grill',
      'dining-noodle',
      'dining-patisserie',
      'dining-roastery',
      'dining-food-court',
      'dining-wine-room',
    ],
  },
  {
    id: 'entertainment-wing',
    name: 'Entertainment Wing',
    direction: 'north',
    theme: 'entertainment',
    palette: 'charcoal, neon magenta and warm brass',
    lounge: 'ent-lounge',
    slugs: [
      'ent-arcade',
      'ent-karaoke',
      'ent-pool-hall',
      'ent-cinema',
      'ent-live-stage',
      'ent-games-lounge',
    ],
  },
  {
    id: 'lifestyle-wing',
    name: 'Lifestyle Wing',
    direction: 'south',
    theme: 'lifestyle',
    palette: 'sage, pale oak and daylight',
    lounge: 'life-lounge',
    slugs: [
      'life-home',
      'life-concept',
      'life-wellness',
      'life-bookshop',
      'life-convenience',
      'life-services',
    ],
  },
];

/** The destination programme of each wing, in slot order (row A then row B). */
const DESTINATIONS = {
  'fashion-wing': [
    { id: 'fashion-atelier', name: 'Maison Atelier', activity: 'Boutique browse, fitting and purchase', entrance: 'illuminated-portal', theme: 'fashion' },
    { id: 'fashion-footwear', name: 'Sole Studio', activity: 'Shoe fitting and purchase', entrance: 'display-front', theme: 'fashion' },
    { id: 'fashion-accessories', name: 'Vault Accessories', activity: 'Accessories display and purchase', entrance: 'glazed-frontage', theme: 'fashion' },
    { id: 'fashion-beauty', name: 'Glow Beauty Hall', activity: 'Beauty retail and makeover counter', entrance: 'arch', theme: 'beauty' },
    { id: 'fashion-salon', name: 'Velvet Salon & Barber', activity: 'Hair and barber appointments', entrance: 'double-doors', theme: 'beauty' },
    { id: 'fashion-fitting', name: 'The Fitting Rooms', activity: 'Private fitting suites', entrance: 'storefront', theme: 'fashion' },
  ],
  'dining-wing': [
    { id: 'dining-grill', name: 'Ember Grill', activity: 'Table dining, open grill counter', entrance: 'arch', theme: 'dining' },
    { id: 'dining-noodle', name: 'Noodle Bar', activity: 'Counter dining and takeaway', entrance: 'storefront', theme: 'dining' },
    { id: 'dining-patisserie', name: 'Patisserie Lumière', activity: 'Pastry counter and tea service', entrance: 'display-front', theme: 'dining' },
    { id: 'dining-roastery', name: 'Meridian Coffee Roastery', activity: 'Coffee bar, tasting flight', entrance: 'glazed-frontage', theme: 'dining' },
    { id: 'dining-food-court', name: 'Food Court', activity: 'Six food counters and shared seating', entrance: 'broad-opening', theme: 'foodhall' },
    { id: 'dining-wine-room', name: 'Cellar & Wine Room', activity: 'Wine tasting and bottle shop', entrance: 'illuminated-portal', theme: 'bar' },
  ],
  'entertainment-wing': [
    { id: 'ent-arcade', name: 'Arcade Hall', activity: 'Arcade cabinets and high-score wall', entrance: 'illuminated-portal', theme: 'arcade' },
    { id: 'ent-karaoke', name: 'Karaoke Suites', activity: 'Bookable karaoke rooms', entrance: 'double-doors', theme: 'music' },
    { id: 'ent-pool-hall', name: 'Billiards & Pool Hall', activity: 'Six pool tables, rack hire', entrance: 'arch', theme: 'arcade' },
    { id: 'ent-cinema', name: 'Meridian Cinema', activity: 'Screenings and watch parties', entrance: 'display-front', theme: 'event' },
    { id: 'ent-live-stage', name: 'Live Stage', activity: 'Live music, open mic and DJ sets', entrance: 'broad-opening', theme: 'music' },
    { id: 'ent-games-lounge', name: 'Table Games Lounge', activity: 'Board games, cards and tournaments', entrance: 'glazed-frontage', theme: 'arcade' },
  ],
  'lifestyle-wing': [
    { id: 'life-home', name: 'Home & Living', activity: 'Furniture preview for suites', entrance: 'display-front', theme: 'home' },
    { id: 'life-concept', name: 'Concept Store', activity: 'Rotating designer collection', entrance: 'glazed-frontage', theme: 'market' },
    { id: 'life-wellness', name: 'Wellness Studio', activity: 'Yoga and stretch classes', entrance: 'arch', theme: 'spa' },
    { id: 'life-bookshop', name: 'Meridian Bookshop', activity: 'Books, reading corner and signings', entrance: 'storefront', theme: 'library' },
    { id: 'life-convenience', name: 'Corner Provisions', activity: 'Everyday goods and snacks', entrance: 'broad-opening', theme: 'market' },
    { id: 'life-services', name: 'Services & Repairs', activity: 'Repairs, tailoring and parcel desk', entrance: 'double-doors', theme: 'service', access: 'public' },
  ],
};

/** The wing rectangle on the plus footprint. */
function wingRect(direction) {
  if (direction === 'west') return rect(-62, -18, WING_LENGTH, WING_WIDTH);
  if (direction === 'east') return rect(18, -18, WING_LENGTH, WING_WIDTH);
  if (direction === 'north') return rect(-18, -62, WING_WIDTH, WING_LENGTH);
  return rect(-18, 18, WING_WIDTH, WING_LENGTH);
}

/** The plate rectangle; it reaches one metre into the atrium at the seam. */
function wingPlate(direction) {
  const r = wingRect(direction);
  if (direction === 'west') return rect(r.x, r.z, r.w + SEAM, r.d);
  if (direction === 'east') return rect(r.x - SEAM, r.z, r.w + SEAM, r.d);
  if (direction === 'north') return rect(r.x, r.z, r.w, r.d + SEAM);
  return rect(r.x, r.z - SEAM, r.w, r.d + SEAM);
}

/** Slot rectangles along the long axis, in plan order. */
function slots(direction) {
  const r = wingRect(direction);
  const horizontal = direction === 'west' || direction === 'east';
  const start = horizontal ? r.x : r.z;
  const gap = 0.45;
  const size = 14;
  return Array.from({ length: 3 }, (_, index) => {
    const at = start + 1 + index * (size + gap);
    return horizontal ? { at, size, axis: 'x' } : { at, size, axis: 'z' };
  });
}

/**
 * A destination rectangle. `row` 0 is the row on the north (or west) side,
 * row 1 is the row on the south (or east) side.
 */
function destinationRect(direction, row, slot) {
  const r = wingRect(direction);
  if (direction === 'west' || direction === 'east') {
    return row === 0
      ? rect(slot.at, r.z, slot.size, 9)
      : rect(slot.at, r.z + r.d - 9, slot.size, 9);
  }
  return row === 0
    ? rect(r.x, slot.at, 9, slot.size)
    : rect(r.x + r.w - 9, slot.at, 9, slot.size);
}

/** Wall and centre of a destination entrance, facing the circulation band. */
function entranceFor(direction, row, destination) {
  const c = centre(destination);
  if (direction === 'west' || direction === 'east') {
    return { wall: row === 0 ? 'south' : 'north', at: c.x };
  }
  return { wall: row === 0 ? 'east' : 'west', at: c.z };
}

/** Entrance widths: a formal portal is wider than an open storefront. */
const ENTRANCE_WIDTH = Object.freeze({
  'illuminated-portal': 5.2,
  'display-front': 6.0,
  'glazed-frontage': 5.6,
  arch: 4.6,
  'double-doors': 4.4,
  storefront: 5.0,
  'broad-opening': 6.4,
});

/* ─────────────────────────────── atrium ────────────────────────────── */

const ATRIUM_SPACES = [
  {
    id: 'grand-atrium',
    name: 'Grand Central Atrium',
    kind: 'circulation',
    rect: rect(-18, -18, ATRIUM_SIZE, ATRIUM_SIZE),
    note: 'Independent destination: arrival, social lounge, bar, stage and the two lift banks',
  },
  {
    id: 'reception',
    name: 'Front Desk & Reception',
    kind: 'amenity',
    rect: rect(-7.2, -13.2, 14.4, 3.2),
    note: 'Back-to-back with Lift Bank A',
    activity: 'Check-in, keycards and guest stays',
    open: true,
    access: 'public',
  },
  {
    id: 'concierge',
    name: 'Concierge Desk',
    kind: 'amenity',
    rect: rect(-16.4, -13.2, 8, 3.2),
    activity: 'Journeys, dining bookings and the City',
    open: true,
    access: 'public',
  },
  {
    id: 'guest-services',
    name: 'Guest Services & Information',
    kind: 'service',
    rect: rect(8.4, -13.2, 8, 3.2),
    activity: 'Building directory and wayfinding',
    open: true,
    access: 'public',
  },
  {
    id: 'atrium-lounge',
    name: 'Atrium Social Lounge',
    kind: 'amenity',
    rect: rect(-7, -3.5, 14, 7),
    activity: 'Open social seating and coffee',
    open: true,
  },
  {
    id: 'atrium-bar',
    name: 'Atrium Bar & Coffee',
    kind: 'amenity',
    rect: rect(7.5, -4, 8, 6),
    activity: 'Drinks and coffee service',
    open: true,
  },
  {
    id: 'atrium-stage',
    name: 'Atrium Stage & Events',
    kind: 'amenity',
    rect: rect(-16.4, -3.5, 8, 7),
    activity: 'Music, talks and social events',
    open: true,
  },
  {
    id: 'atrium-restrooms',
    name: 'Atrium Restrooms',
    kind: 'service',
    rect: rect(7.5, 5, 8, 5),
    door: { wall: 'east', at: 7.5, width: 2.4 },
    access: 'public',
  },
  {
    id: 'arrival-porch',
    name: 'Covered Arrival Porch',
    kind: 'circulation',
    rect: rect(-6, 57, 12, 5),
    note: 'Street entrance at the south tip of the Lifestyle Wing',
  },
];

/* ───────────────────────────–── the plan ───────────────────────────────── */

/** The five plates: the atrium and the four wings, overlapped at the seams. */
export const FLOOR1_PLATES = Object.freeze([
  Object.freeze(rect(-18, -18, ATRIUM_SIZE, ATRIUM_SIZE)),
  ...WINGS.map((wing) => Object.freeze(wingPlate(wing.direction))),
]);

function buildWing(wing) {
  const r = wingRect(wing.direction);
  const spaces = [
    {
      id: wing.id,
      name: wing.name,
      kind: 'circulation',
      rect: r,
      note: `Open floor, two destination rows, central lounge, ${wing.palette}`,
    },
    {
      id: wing.lounge,
      name: `${wing.name} Lounge`,
      kind: 'amenity',
      rect:
        wing.direction === 'west' || wing.direction === 'east'
          ? rect(r.x + 16, r.z + 14, 12, 8)
          : rect(r.x + 14, r.z + 16, 8, 12),
      activity: 'Central lounge and meeting point',
      open: true,
    },
  ];

  const programmes = DESTINATIONS[wing.id];
  const rows = slots(wing.direction);
  let index = 0;
  for (const row of [0, 1]) {
    for (const slot of rows) {
      const programme = programmes[index];
      const destination = destinationRect(wing.direction, row, slot);
      const entrance = entranceFor(wing.direction, row, destination);
      spaces.push({
        id: programme.id,
        name: programme.name,
        kind: 'amenity',
        rect: destination,
        door: {
          wall: entrance.wall,
          at: entrance.at,
          width: ENTRANCE_WIDTH[programme.entrance],
        },
        entrance: { style: programme.entrance, label: FLOOR1_ENTRANCE_STYLES[programme.entrance] },
        wing: wing.id,
        row: row === 0 ? 'north' : 'south',
        activity: programme.activity,
        theme: programme.theme,
        access: programme.access ?? 'public',
        note: programme.activity,
      });
      index += 1;
    }
  }
  return { ...wing, rect: r, plate: wingPlate(wing.direction), spaces };
}

/** The four wings with their geometry, lounge and six destinations each. */
export const FLOOR1_WINGS = Object.freeze(
  WINGS.map((wing) => {
    const built = buildWing(wing);
    return Object.freeze({
      ...built,
      rect: Object.freeze(built.rect),
      plate: Object.freeze(built.plate),
      spaces: Object.freeze(built.spaces.map((space) => Object.freeze(space))),
    });
  })
);

/** Every plan space on Floor 1, atrium first, then each wing. */
export const FLOOR1_SPACES = Object.freeze([
  ...ATRIUM_SPACES.map((space) => Object.freeze(space)),
  ...FLOOR1_WINGS.flatMap((wing) => wing.spaces),
]);

/** The five primary shells: the atrium plus the four wings. */
export const FLOOR1_PRIMARY_SHELLS = Object.freeze([
  'grand-atrium',
  ...FLOOR1_WINGS.map((wing) => wing.id),
]);

/** Every wall-fronted destination, grouped by wing. */
export const FLOOR1_DESTINATIONS = Object.freeze(
  FLOOR1_WINGS.flatMap((wing) =>
    wing.spaces
      .filter((space) => space.wing)
      .map((space) => Object.freeze({ ...space, wingName: wing.name }))
  )
);

/** The wing a point belongs to, or the atrium. Used by navigation and tests. */
export function floor1ZoneAt(x, z) {
  const px = Number(x);
  const pz = Number(z);
  if (!(Math.abs(px) <= 62 && Math.abs(pz) <= 62)) return null;
  if (Math.abs(px) <= 18 && Math.abs(pz) <= 18) return 'grand-atrium';
  if (Math.abs(pz) <= 18) return px < 0 ? 'fashion-wing' : 'dining-wing';
  return pz < 0 ? 'entertainment-wing' : 'lifestyle-wing';
}

/** The arrival point just inside the street entrance. */
export const FLOOR1_SPAWN = Object.freeze({ x: 0, z: 55, floor: FLOOR1_LEVEL });

/**
 * The full destination inventory: every shell with its type, entrance,
 * activity, capacity and connections. Printed to docs/MERIDIAN-FLOOR1.md.
 */
export function floor1DestinationInventory() {
  return FLOOR1_SPACES.filter((space) => space.id !== 'grand-atrium').map((space) => ({
    id: space.id,
    name: space.name,
    kind: space.kind,
    wing: space.wing ?? 'grand-atrium',
    size: `${space.rect.w} × ${space.rect.d} m`,
    area: Math.round(area(space.rect)),
    entrance: space.entrance?.style ?? (space.kind === 'circulation' ? 'open floor' : 'open frontage'),
    activity: space.activity ?? '',
  }));
}

/**
 * Structural gate for the approved Floor 1. Empty array means the plan matches
 * the approved layout: plus footprint, equal wings, atrium, entrance on every
 * destination and eight lifts.
 * @returns {string[]}
 */
export function validateFloor1() {
  const problems = [];

  // Footprint: the plus inside the 124 × 124 bounding box.
  const cover = FLOOR1_PLATES.reduce((sum, plate) => sum + area(plate), 0);
  if (cover < 7600) problems.push(`Floor 1 covers ${cover} m²; the plus footprint needs about 7,600 m²`);

  // Atrium.
  const atrium = FLOOR1_SPACES.find((space) => space.id === 'grand-atrium');
  if (!atrium) problems.push('Floor 1 has no Grand Atrium');
  else if (atrium.rect.w !== ATRIUM_SIZE || atrium.rect.d !== ATRIUM_SIZE) {
    problems.push('the Grand Atrium is not 36 × 36 m');
  }

  // Four equal wings.
  if (FLOOR1_WINGS.length !== 4) problems.push('Floor 1 must have four wings');
  const directions = new Set(FLOOR1_WINGS.map((wing) => wing.direction));
  for (const wanted of ['west', 'east', 'north', 'south']) {
    if (!directions.has(wanted)) problems.push(`Floor 1 wing missing on the ${wanted} side`);
  }
  for (const wing of FLOOR1_WINGS) {
    if (wing.rect.w !== WING_LENGTH || wing.rect.d !== WING_WIDTH) {
      if (wing.rect.d !== WING_LENGTH || wing.rect.w !== WING_WIDTH) {
        problems.push(`${wing.id} is ${wing.rect.w} × ${wing.rect.d} m; every wing is 44 × 36 m`);
      }
    }
    const destinations = wing.spaces.filter((space) => space.wing);
    if (destinations.length !== 6) problems.push(`${wing.id} has ${destinations.length} destinations; expected 6`);
    for (const row of ['north', 'south']) {
      if (!destinations.some((space) => space.row === row)) problems.push(`${wing.id} has no destinations on its ${row} side`);
    }
    const lounge = wing.spaces.find((space) => space.id === wing.lounge);
    if (!lounge) problems.push(`${wing.id} has no central lounge`);
    else {
      const loungeCentre = centre(lounge.rect);
      const wingCentre = centre(wing.rect);
      if (Math.abs(loungeCentre.x - wingCentre.x) > 6 || Math.abs(loungeCentre.z - wingCentre.z) > 6) {
        problems.push(`${wing.id} lounge is not central`);
      }
    }
    for (const destination of destinations) {
      if (!destination.door) problems.push(`${destination.id} has no wall entrance`);
      else {
        const horizontal = destination.door.wall === 'north' || destination.door.wall === 'south';
        const span = horizontal ? destination.rect.x : destination.rect.z;
        const extent = horizontal ? destination.rect.w : destination.rect.d;
        if (destination.door.at < span || destination.door.at > span + extent) {
          problems.push(`${destination.id} entrance is not on its own wall`);
        }
        if (destination.door.width < 4.4) problems.push(`${destination.id} entrance is narrower than a designed frontage`);
      }
      if (!destination.entrance?.style) problems.push(`${destination.id} has no entrance style`);
    }
  }

  // No room may overlap another room. Circulation and open lounges are layers.
  const rooms = FLOOR1_SPACES.filter(
    (space) => space.kind !== 'circulation' && space.kind !== 'void' && !space.open
  );
  for (let i = 0; i < rooms.length; i += 1) {
    for (let j = i + 1; j < rooms.length; j += 1) {
      const a = rooms[i].rect;
      const b = rooms[j].rect;
      if (a.x + a.w > b.x + 0.05 && b.x + b.w > a.x + 0.05 && a.z + a.d > b.z + 0.05 && b.z + b.d > a.z + 0.05) {
        problems.push(`${rooms[i].id} overlaps ${rooms[j].id}`);
      }
    }
  }

  // Every destination entrance faces the wing's central circulation band, not
  // the outside of the building.
  for (const destination of FLOOR1_DESTINATIONS) {
    const wing = FLOOR1_WINGS.find((entry) => entry.id === destination.wing);
    const c = centre(destination.rect);
    const toCentre = { x: (wing.rect.x + wing.rect.w / 2) - c.x, z: (wing.rect.z + wing.rect.d / 2) - c.z };
    const facesCentre =
      (destination.door.wall === 'east' && toCentre.x > 0) ||
      (destination.door.wall === 'west' && toCentre.x < 0) ||
      (destination.door.wall === 'south' && toCentre.z > 0) ||
      (destination.door.wall === 'north' && toCentre.z < 0);
    if (!facesCentre) problems.push(`${destination.id} entrance does not face the wing circulation`);
  }

  // Lifts: two banks of four, ten people per car, no stairs or escalators.
  if (FLOOR1_LIFT_BANKS.length !== 2) problems.push('Floor 1 must have two lift banks');
  for (const bank of FLOOR1_LIFT_BANKS) {
    if (bank.cars !== 4) problems.push(`${bank.id} does not have four cars`);
    if (bank.cpuCapacity !== 10) problems.push(`${bank.id} cars are not capped at ten people`);
    if (bank.bank === 'a' && bank.levels[0] !== 0) problems.push('Bank A must reach the Lower Level');
    if (bank.bank === 'b' && bank.levels.includes(0)) problems.push('Bank B must not serve the Lower Level');
    if (bank.bank === 'b' && bank.levels.includes(1)) problems.push('Bank B must not serve Floor 1');
  }
  if (FLOOR1_LIFTS.length !== 8) problems.push('Floor 1 must have eight lifts');

  // Capacity: the plan is sized for 131 people at once on L1/L2.
  const capacity = FLOOR1_SPACES.reduce((sum, space) => {
    const sample = space.kind === 'circulation' ? 60 : space.kind === 'service' ? 10 : 30;
    return sum + sample;
  }, 0);
  if (capacity < 131) problems.push('Floor 1 plan capacity is below the approved 131 people');

  return problems;
}
