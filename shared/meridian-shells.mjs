/**
 * FRIENDR Meridian — independent networked location shells.
 *
 * Every independently enterable space in the building is one shell: a shop, a
 * restaurant, a lounge, a gaming salon, a corridor, a lift lobby, a gallery, a
 * residential suite, a roof deck, a cabana, a pool. A shell is a *networked
 * location inside the one city instance*, not a separate server: the gateway
 * keeps one player registry per instance and fences presence by `shell`, the
 * same way it already fences suites by room number.
 *
 * The shells are derived from `shared/resort-architecture.mjs`, never authored
 * twice. That module stays the master floor plan: building envelope, level
 * plates, room rectangles, cores, shared walls and vertical alignment. This
 * module adds the layer the building was missing:
 *
 *   id          a stable, unique location id (`meridian.l4.suite-402`)
 *   capacity    a per-shell player limit, configurable below
 *   access      who may enter (public / residents / guest / staff / owner)
 *   transitions the shells this shell connects to, plus its vertical links
 *   scripts     the gameplay logic the shell may run
 *   design      the independent room-design key (see meridian-room-design.mjs)
 *
 * A shell never changes the plan. A room can be redesigned, replaced or
 * expanded inside its own rectangle; the rectangle, its level, its shared walls
 * and its neighbours come from the master plan and are validated here.
 *
 * Coordinates are level-local metres, exactly as in the architecture module:
 * +X east, +Z south, rectangle `{ x, z, w, d }` at the north-west corner.
 */

import {
  CORES,
  LEVEL_ENTERTAINMENT,
  LEVEL_LOBBY,
  LEVEL_RESIDENTIAL_FIRST,
  LEVEL_RESIDENTIAL_LAST,
  LEVEL_ROOFTOP,
  LEVEL_BASEMENT,
  ROOF_DESIGNATION,
  LEVELS,
  levelByNumber,
  levelPlates,
  roomPlanFor,
} from './resort-architecture.mjs';
import { HOTEL_FLOORS, floorForRoom } from './hotel-layout.mjs';
import { FLOOR1_LIFTS } from './meridian-floor1.mjs';

export const SHELL_PREFIX = 'meridian';
export const MAX_SHELL_ID_LENGTH = 64;
export const MAX_SHELL_CAPACITY = 1209;
export const MIN_SHELL_CAPACITY = 2;

/**
 * @typedef {{ to: string, via: 'door'|'concourse'|'gallery'|'lift'|'stair'|'escalator', vertical: boolean }} ShellExit
 * @typedef {{
 *   id: string, key: string, name: string, level: number, floor: number, label: string,
 *   kind: string, category: string, role: string, spaceId: string, parentSpaceId: string,
 *   roomNumber: string|null, private: boolean, access: { mode: string, private: boolean },
 *   capacity: number, rect: { x: number, z: number, w: number, d: number },
 *   centre: { x: number, z: number }, area: number, note: string|null,
 *   door: object|null, designKey: string, scripts: string[], interactions: string[],
 *   geometrySpaceId: string, exits: ShellExit[], open: boolean
 * }} ShellRecord
 */

/** Level tag used in shell ids. `0` (the marketplace) is `b1`, the roof is `r`. */
export function levelTag(level) {
  const n = Number(level);
  if (n === LEVEL_BASEMENT) return 'b1';
  if (n === LEVEL_ROOFTOP) return ROOF_DESIGNATION.toLowerCase();
  return `l${n}`;
}

/** @param {number} level */
export function levelFromTag(tag) {
  const value = String(tag ?? '').toLowerCase();
  if (value === 'b1') return LEVEL_BASEMENT;
  if (value === ROOF_DESIGNATION.toLowerCase() || value === 'roof') return LEVEL_ROOFTOP;
  const match = /^l([1-9])$/.exec(value);
  return match ? Number(match[1]) : null;
}

/** Public label: B1, L1..L9, Roof. */
export function levelLabel(level) {
  const n = Number(level);
  if (n === LEVEL_BASEMENT) return 'LL';
  if (n === LEVEL_ROOFTOP) return ROOF_DESIGNATION;
  return `L${n}`;
}

/**
 * What a shell is for. The category selects the default capacity, the script
 * set and the design palette; it is not a security boundary.
 */
export const SHELL_CATEGORIES = Object.freeze([
  'circulation',
  'retail',
  'dining',
  'nightlife',
  'gaming',
  'arcade',
  'event',
  'wellness',
  'pool',
  'outdoor',
  'lounge',
  'service',
  'residential',
  'elevator',
]);

/** How a shell is entered. */
export const SHELL_ACCESS_MODES = Object.freeze(['public', 'residents', 'guest', 'staff', 'owner']);

/**
 * Base capacity per category. The final capacity is the smaller of this and
 * what the room's own floor area can hold at roughly one person per 1.8 m²,
 * then clamped. Overrides below win for a named shell.
 */
export const SHELL_CAPACITY_BASE = Object.freeze({
  circulation: 60,
  retail: 30,
  dining: 40,
  nightlife: 100,
  gaming: 80,
  arcade: 50,
  event: 120,
  wellness: 24,
  pool: 80,
  outdoor: 60,
  lounge: 36,
  service: 10,
  residential: 12,
  elevator: 10,
});

/** Named per-shell capacity overrides. This is the capacity configuration. */
export const SHELL_CAPACITY_OVERRIDES = Object.freeze({
  'meridian.b1.market-promenade': 90,
  'meridian.b1.market-metro-hall': 60,
  'meridian.b1.market-arcade': 60,
  // The approved Floor 1: one atrium and four equal wings, 131 people on the level.
  'meridian.l1.grand-atrium': 131,
  'meridian.l1.fashion-wing': 60,
  'meridian.l1.dining-wing': 60,
  'meridian.l1.entertainment-wing': 60,
  'meridian.l1.lifestyle-wing': 60,
  'meridian.l2.gaming-hall': 100,
  'meridian.l2.nightclub': 120,
  'meridian.l2.theatre': 160,
  'meridian.l2.cannabis-lounge': 90,
  'meridian.l2.music-venue': 80,
  'meridian.l2.ent-event-space': 120,
  'meridian.l2.arcade-hall': 80,
  'meridian.l2.high-limit': 60,
  'meridian.l2.ent-bar': 60,
  'meridian.l2.club-lounge': 50,
  'meridian.l2.vip-lounge': 40,
  // The Roof is one shared shell, so its capacity is the whole deck's.
  'meridian.r.roof': 140,
  'meridian.l3.residential-loop-3': 969,
  'meridian.l4.residential-loop-4': 969,
  'meridian.l5.residential-loop-5': 969,
  'meridian.l6.residential-loop-6': 969,
  'meridian.l7.residential-loop-7': 969,
  'meridian.l8.residential-loop-8': 969,
  'meridian.l9.residential-loop-9': 969,
});

/** Space ids that are circulation even though their slug mentions a room. */
const CIRCULATION_IDS = new Set([
  'market-promenade',
  'market-cross-west',
  'market-cross-east',
  'home-promenade',
  'market-rear-link',
  'market-dock-corridor',
  'market-metro-hall',
  'arrival-porch',
  'arrival-hall',
  'atrium-hall',
  'lift-lobby',
  'retail-hall',
  'retail-cross',
  'dining-hall',
  'dining-cross',
  'rear-concourse',
  'back-of-house',
  'spa-lobby',
  'casino-promenade',
  'casino-entry',
  'theatre-foyer',
  'club-entry',
  'cannabis-entry',
  'roof-arrival',
]);

const CATEGORY_RULES = Object.freeze([
  [/nightclub|dj-stage|music-venue|nightlife|ent-bar|social-bar/, 'nightlife'],
  [/gaming|casino|high-limit|private-room|private-gaming|cashier|cage/, 'gaming'],
  [/arcade|competition-arena|game-lounge/, 'arcade'],
  [/theatre|stage|backstage/, 'event'],
  [/vip-lounge|club-lounge|cannabis|lounge/, 'lounge'],
  [/event|gathering-hall|assembly/, 'event'],
  [/pool|cabana|sun-deck|changing|pool-deck/, 'pool'],
  [/spa|wellness|gym|sauna|treatment|relaxation/, 'wellness'],
  [/food|dining|restaurant|cafe|kitchen|bar|lounge|club-dining/, 'dining'],
  [/library|study|winter-garden|club-lounge|larder|residents-kitchen/, 'lounge'],
  [/garden|terrace|viewing|deck/, 'outdoor'],
  [
    /reception|concierge|guest-services|information|luggage|security|management|operations|staff|storage|maintenance|restroom|locker|housekeeping|office|plant|dock|service/,
    'service',
  ],
  [
    /retail|fashion|beauty|market|boutique|shop|showroom|atelier|salon|barber|makeup|nail|fragrance|convenience|vendor|metro-news|sundries|gift|preview|tailoring|footwear|accessories|denim/,
    'retail',
  ],
  [/lift|promenade|concourse|gallery|corridor|arrival|porch|atrium|spine|stairs/, 'circulation'],
]);

const SCRIPT_LIBRARY = Object.freeze({
  circulation: {
    scripts: Object.freeze(['circulation.navigate']),
    interactions: Object.freeze(['walk', 'use-lift', 'use-stair']),
  },
  retail: {
    scripts: Object.freeze(['shop.catalog', 'shop.purchase', 'shop.fitting']),
    interactions: Object.freeze(['browse', 'purchase', 'try-on']),
  },
  dining: {
    scripts: Object.freeze(['dining.menu', 'dining.seat', 'dining.serve']),
    interactions: Object.freeze(['view-menu', 'sit', 'order']),
  },
  nightlife: {
    scripts: Object.freeze(['nightlife.entry', 'nightlife.dance', 'nightlife.dj']),
    interactions: Object.freeze(['dance', 'request-track', 'sit']),
  },
  gaming: {
    scripts: Object.freeze(['gaming.table', 'gaming.players-club', 'gaming.high-limit']),
    interactions: Object.freeze(['join-table', 'sit', 'view-rules']),
  },
  arcade: {
    scripts: Object.freeze(['arcade.cabinet', 'arcade.match', 'arcade.scoreboard']),
    interactions: Object.freeze(['play', 'watch', 'join-match']),
  },
  event: {
    scripts: Object.freeze(['event.schedule', 'event.join', 'event.host']),
    interactions: Object.freeze(['view-schedule', 'join', 'host']),
  },
  wellness: {
    scripts: Object.freeze(['spa.treatment', 'spa.relax', 'fitness.session']),
    interactions: Object.freeze(['book', 'relax', 'exercise']),
  },
  pool: {
    scripts: Object.freeze(['pool.swim', 'pool.cabana', 'pool.bar']),
    interactions: Object.freeze(['swim', 'reserve-cabana', 'order']),
  },
  outdoor: {
    scripts: Object.freeze(['outdoor.rest', 'outdoor.view']),
    interactions: Object.freeze(['sit', 'enjoy-view']),
  },
  lounge: {
    scripts: Object.freeze(['lounge.seat', 'lounge.social']),
    interactions: Object.freeze(['sit', 'chat']),
  },
  service: {
    scripts: Object.freeze(['service.request']),
    interactions: Object.freeze(['request']),
  },
  residential: {
    scripts: Object.freeze(['suite.ownership', 'suite.furniture', 'suite.doorbell']),
    interactions: Object.freeze(['enter', 'customize', 'lock']),
  },
});

/** Named script assignments where the category default is too coarse. */
const SCRIPT_OVERRIDES = Object.freeze({
  'meridian.l1.reception': {
    scripts: Object.freeze(['frontdesk.check-in', 'frontdesk.keys', 'frontdesk.reservations']),
    interactions: Object.freeze(['check-in', 'collect-key', 'view-reservation']),
  },
  'meridian.l1.concierge': {
    scripts: Object.freeze(['concierge.journeys', 'concierge.bookings']),
    interactions: Object.freeze(['ask-concierge', 'book', 'plan-journey']),
  },
  'meridian.l1.information': {
    scripts: Object.freeze(['frontdesk.directory']),
    interactions: Object.freeze(['view-directory']),
  },
  'meridian.l1.guest-services': {
    scripts: Object.freeze(['frontdesk.services']),
    interactions: Object.freeze(['request-service']),
  },
  'meridian.l1.lobby-bar': {
    scripts: Object.freeze(['dining.menu', 'dining.seat', 'bar.serve']),
    interactions: Object.freeze(['view-menu', 'sit', 'order']),
  },
  'meridian.b1.market-arcade': {
    scripts: Object.freeze(['arcade.cabinet', 'arcade.match', 'arcade.scoreboard']),
    interactions: Object.freeze(['play', 'watch', 'join-match']),
  },
});

/** @param {number} value @param {number} min @param {number} max */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** @param {string} value */
function slug(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/** @param {{x:number,z:number,w:number,d:number}} a @param {{x:number,z:number,w:number,d:number}} b */
function rectGap(a, b) {
  const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), 0);
  const dz = Math.max(b.z - (a.z + a.d), a.z - (b.z + b.d), 0);
  return Math.hypot(dx, dz);
}

/** @param {{x:number,z:number,w:number,d:number}} a @param {{x:number,z:number,w:number,d:number}} b */
function rectOverlap(a, b) {
  return (
    a.x + a.w > b.x + 0.05 &&
    b.x + b.w > a.x + 0.05 &&
    a.z + a.d > b.z + 0.05 &&
    b.z + b.d > a.z + 0.05
  );
}

/** @param {{x:number,z:number,w:number,d:number}} outer @param {{x:number,z:number,w:number,d:number}} inner @param {number} [tolerance] */
function rectContains(outer, inner, tolerance = 0.02) {
  return (
    inner.x >= outer.x - tolerance &&
    inner.z >= outer.z - tolerance &&
    inner.x + inner.w <= outer.x + outer.w + tolerance &&
    inner.z + inner.d <= outer.z + outer.d + tolerance
  );
}

/**
 * A room may span two adjoining slabs (a promenade crossing a wing seam). The
 * architecture module samples the same way; a shell must sit on real floor even
 * when no single plate contains all of it.
 * @param {Array<{x:number,z:number,w:number,d:number}>} plates
 * @param {{x:number,z:number,w:number,d:number}} rect
 */
function coveredByPlates(plates, rect) {
  if (plates.some((plate) => rectContains(plate, rect))) return true;
  const step = 2;
  const nx = Math.max(1, Math.ceil(rect.w / step));
  const nz = Math.max(1, Math.ceil(rect.d / step));
  for (let i = 0; i <= nx; i += 1) {
    for (let j = 0; j <= nz; j += 1) {
      const x = rect.x + (rect.w * i) / nx;
      const z = rect.z + (rect.d * j) / nz;
      const onSlab = plates.some(
        (plate) =>
          x >= plate.x - 0.05 &&
          x <= plate.x + plate.w + 0.05 &&
          z >= plate.z - 0.05 &&
          z <= plate.z + plate.d + 0.05
      );
      if (!onSlab) return false;
    }
  }
  return true;
}

/** @param {{x:number,z:number,w:number,d:number}} rect */
function rectCentre(rect) {
  return { x: rect.x + rect.w / 2, z: rect.z + rect.d / 2 };
}

/**
 * Category for a plan space. Suites are residential; the rest is read from the
 * stable space id so a renamed label never changes a shell's rules.
 * @param {{ id: string, kind: string }} space
 * @param {number} level
 */
export function categoryForSpace(space, level) {
  if (space.kind === 'suite') return 'residential';
  if (space.kind === 'outdoor') return /pool|cabana|sun-deck|changing/.test(space.id) ? 'pool' : 'outdoor';
  if (space.kind === 'service') return 'service';
  if (CIRCULATION_IDS.has(space.id) || /gallery-\d+-(spine|rear|lift|stairs)/.test(space.id)) {
    return 'circulation';
  }
  if (space.kind === 'circulation') return 'circulation';
  const id = space.id;
  for (const [pattern, category] of CATEGORY_RULES) {
    if (pattern.test(id)) return category;
  }
  if (level === LEVEL_BASEMENT || level === LEVEL_LOBBY) return 'retail';
  return 'lounge';
}

/** Spaces whose plan kind is circulation but which are staff-only. */
const STAFF_ONLY_SPACES = new Set([
  'back-of-house',
  'rear-concourse',
  'market-dock-corridor',
  'market-maintenance',
  'theatre-backstage',
  'cannabis-service',
]);

/**
 * Marketplace Support rooms are listed in plan.md §11 as destinations of the
 * Lower Level, so a visitor may walk in and look around. The service lift and
 * the plant rooms elsewhere stay staff-only.
 */
const MARKETPLACE_SUPPORT_SPACES = new Set([
  'market-storage',
  'market-staff',
  'market-restrooms',
  'market-maintenance',
  'market-loading',
  'market-kitchen',
  'market-vendors',
  'market-specialty',
]);

/** Default access for a category, refined per space below. */
function accessForSpace(space, level, category) {
  if (MARKETPLACE_SUPPORT_SPACES.has(space.id)) return { mode: 'public', private: false };
  // A plan space may declare its own access (the approved Floor 1 desks and
  // restrooms are public even though their category is service).
  if (space.access === 'public') return { mode: 'public', private: false };
  if (STAFF_ONLY_SPACES.has(space.id)) return { mode: 'staff', private: true };
  if (space.kind === 'suite') return { mode: 'owner', private: true };
  if (category === 'service' || space.kind === 'service') {
    return { mode: 'staff', private: true };
  }
  if (level >= LEVEL_RESIDENTIAL_FIRST && level <= LEVEL_RESIDENTIAL_LAST) {
    // A residential gallery or amenity is for residents, and for a guest who
    // is staying on that floor. Suites stay owner-only above.
    if (category === 'circulation') return { mode: 'residents', private: false };
    return { mode: 'residents', private: false };
  }
  return { mode: 'public', private: false };
}

/** @param {string} category @param {number} area @param {string} shellId */
function capacityFor(category, area, shellId) {
  const override = SHELL_CAPACITY_OVERRIDES[shellId];
  if (Number.isFinite(override)) return clamp(Math.floor(override), MIN_SHELL_CAPACITY, MAX_SHELL_CAPACITY);
  const base = SHELL_CAPACITY_BASE[category] ?? 24;
  const byArea = Math.max(MIN_SHELL_CAPACITY, Math.floor(area / 1.8));
  return clamp(Math.min(base, byArea), MIN_SHELL_CAPACITY, MAX_SHELL_CAPACITY);
}

/** Arrival shell for a level: the room a lift or the street lets you into. */
const ARRIVAL_SPACE = Object.freeze({
  0: 'market-promenade',
  1: 'grand-atrium',
  2: 'casino-entry',
  10: 'roof',
});

/**
 * Build one shell record. Exported for the tests; normal callers use SHELLS.
 * @param {{ space: object, level: number, rect: object, id: string, parentSpaceId?: string, geometrySpaceId?: string, suffix?: string }} input
 * @returns {ShellRecord}
 */
function makeShell({ space, level, rect, id, parentSpaceId, geometrySpaceId, suffix }) {
  const category = categoryForSpace(space, level);
  const name = suffix ? `${space.name} ${suffix}` : space.name;
  const area = Math.max(1, rect.w * rect.d);
  const effectiveArea = space.kind === 'suite' ? 8 * 10 : area;
  const access = accessForSpace(space, level, category);
  const script = SCRIPT_OVERRIDES[id] ?? SCRIPT_LIBRARY[category] ?? SCRIPT_LIBRARY.lounge;
  const roomNumber = space.kind === 'suite' ? String(space.id).replace(/^suite-/, '') : null;
  return {
    id,
    key: id.slice(SHELL_PREFIX.length + 1),
    name,
    level,
    floor: level,
    label: levelLabel(level),
    kind: space.kind,
    category,
    role: roomNumber ? 'suite' : space.kind === 'circulation' ? 'circulation' : 'room',
    spaceId: space.id,
    parentSpaceId: parentSpaceId ?? space.id,
    // A ring-shaped circulation shell (the residential loop) carries its
    // rectangle parts and its hole, so a point test never falls in the core.
    parts: Array.isArray(space.parts) ? space.parts.map((part) => ({ ...part })) : null,
    hole: space.hole ? { ...space.hole } : null,
    // Floor 1 destinations record the wing they open onto, for navigation.
    wing: space.wing ?? null,
    entrance: space.entrance ?? null,
    /**
     * An open plan area: a lounge, desk or stage standing on the hall floor,
     * with no walls or door of its own. It keeps its own identity, capacity
     * and occupancy, but it must not hide the hall around it.
     */
    open: space.open === true,
    // The plan space whose geometry this shell draws. Four cabanas share the
    // one cabana block, so they share one geometry unit.
    geometrySpaceId: geometrySpaceId ?? space.id,
    roomNumber,
    roomId: space.roomId ?? null,
    private: access.private,
    access,
    capacity: capacityFor(category, effectiveArea, id),
    rect: { ...rect },
    centre: rectCentre(rect),
    area: Math.round(area * 10) / 10,
    note: space.note ?? null,
    door: space.door ?? null,
    front: space.front ?? null,
    /** Filled after every shell exists: the designed entrance or entrances. */
    doors: [],
    designKey: id.replace(/^meridian\./, ''),
    scripts: [...script.scripts],
    interactions: [...script.interactions],
    /** Filled after every shell exists, so exits can name their targets. */
    exits: [],
  };
}

/** @type {ShellRecord[]} */
const rawShells = [];

for (const level of LEVELS) {
  for (const space of level.spaces ?? []) {
    if (space.kind === 'void' || space.kind === 'core') continue;
    // A zone of the one shared Roof room is not a shell of its own: the pool,
    // the bar and the lounge must keep every roof player in one scene.
    if (space.subZone) continue;
    if (space.kind === 'suite') {
      const id = `${SHELL_PREFIX}.${levelTag(level.number)}.${slug(space.id)}`;
      rawShells.push(makeShell({ space, level: level.number, rect: space.rect, id }));
      continue;
    }
    if (space.id === 'roof-cabanas') {
      // The plan has one cabana block. Split it into four private cabanas that
      // tile the block exactly, so each has its own network location without
      // moving or resizing the master-plan space.
      const bays = 4;
      const bayWidth = space.rect.w / bays;
      for (let index = 0; index < bays; index += 1) {
        const rect = {
          x: space.rect.x + bayWidth * index,
          z: space.rect.z,
          w: bayWidth,
          d: space.rect.d,
        };
        const id = `${SHELL_PREFIX}.${levelTag(level.number)}.${slug(space.id)}-${index + 1}`;
        rawShells.push(
          makeShell({
            space: { ...space, name: 'Private Cabana' },
            level: level.number,
            rect,
            id,
            parentSpaceId: space.id,
            geometrySpaceId: space.id,
            suffix: `#${index + 1}`,
          })
        );
      }
      continue;
    }
    const id = `${SHELL_PREFIX}.${levelTag(level.number)}.${slug(space.id)}`;
    rawShells.push(makeShell({ space, level: level.number, rect: space.rect, id }));
  }
}

/* ─────────────────────────── lift cab shells ─────────────────────────── */

// Each approved lift car is one shared room of the registry: one instance per
// car, ten passengers, entered through its door in the core wall. The cab has
// no floor rectangle of its own (it moves), so it is marked `vertical` and is
// excluded from the per-level point lookup. Its exits are the arrival shell of
// every level the bank serves.
for (const lift of FLOOR1_LIFTS) {
  const core = CORES[lift.bankId];
  const rect = core ? { x: core.x, z: core.z, w: core.w, d: core.d } : { x: 0, z: 0, w: 2.8, d: 2.8 };
  const bankName = lift.bank === 'a' ? 'Lift Bank A' : 'Lift Bank B';
  const id = `${SHELL_PREFIX}.lift.${lift.bankId.replace('lift-bank-', 'bank-')}-${lift.index}`;
  rawShells.push({
    id,
    key: id.slice(SHELL_PREFIX.length + 1),
    name: `${bankName} · Car ${lift.index}`,
    level: Math.min(...lift.levels),
    floor: Math.min(...lift.levels),
    label: 'Lift',
    kind: 'elevator',
    category: 'elevator',
    role: 'elevator',
    spaceId: id.slice(SHELL_PREFIX.length + 1),
    parentSpaceId: id.slice(SHELL_PREFIX.length + 1),
    parts: null,
    hole: null,
    wing: null,
    entrance: null,
    open: false,
    geometrySpaceId: id.slice(SHELL_PREFIX.length + 1),
    roomNumber: null,
    private: false,
    access: { mode: 'public', private: false },
    capacity: lift.capacity,
    rect,
    centre: rectCentre(rect),
    area: Math.round(rect.w * rect.d * 10) / 10,
    note: 'Shared lift car; ten passengers; the panel is inside the cab',
    door: null,
    front: null,
    doors: [],
    designKey: id.replace(/^meridian\./, ''),
    scripts: ['circulation.navigate', 'elevator.ride'],
    interactions: ['elevator.call', 'elevator.press', 'elevator.exit'],
    exits: [],
    vertical: true,
    levels: [...lift.levels],
  });
}

/** All shells, plan order (level, then space order, then cabana bay, then lifts). */
export const SHELLS = Object.freeze(rawShells);

const BY_ID = new Map(SHELLS.map((shell) => [shell.id, shell]));

/* * @param {string} id
 * @returns {ShellRecord|null}
 */
export function shellById(id) {
  return BY_ID.get(String(id ?? '')) ?? null;
}

/** @param {string} id */
export function hasShell(id) {
  return BY_ID.has(String(id ?? ''));
}

/**
 * Canonical shell id for a plan space. Geometry, the registry and the tests all
 * use this one function, so an id is never written twice.
 * @param {string} spaceId
 * @param {number} level
 */
export function shellIdForSpace(spaceId, level) {
  return `${SHELL_PREFIX}.${levelTag(level)}.${slug(spaceId)}`;
}

/**
 * The geometry unit a shell draws. Most shells are their own unit; the four
 * cabanas share the cabana block, so loading one loads the block and unloading
 * the last cabana unloads it.
 * @param {string} shellId
 */
export function geometryIdForShell(shellId) {
  const shell = shellById(shellId);
  if (!shell) return String(shellId ?? '');
  // A split plan space (the four cabanas) has an id that is not the canonical
  // id of its plan space; all its parts draw one shared geometry block.
  const canonical = shellIdForSpace(shell.spaceId, shell.level);
  if (shell.id !== canonical) return shellIdForSpace(shell.geometrySpaceId ?? shell.spaceId, shell.level);
  return shell.id;
}

/** @param {number} level */
export function shellsForLevel(level) {
  // A lift cab has no fixed floor; it is reached through its door, not by a
  // point lookup on a level.
  return SHELLS.filter((shell) => !shell.vertical && shell.level === Number(level));
}

/** @param {string} category */
export function shellsForCategory(category) {
  return SHELLS.filter((shell) => shell.category === category);
}

/** Suites of one residential floor. */
export function suiteShellsForFloor(floor) {
  return shellsForLevel(floor).filter((shell) => shell.roomNumber);
}

/** @param {string} roomNumber @returns {ShellRecord|null} */
export function suiteShellForRoom(roomNumber) {
  const number = String(roomNumber ?? '').trim();
  if (!/^\d{3}$/.test(number)) return null;
  const shell = shellById(`${SHELL_PREFIX}.${levelTag(floorForRoom(number))}.suite-${number}`);
  return shell && shell.roomNumber === number ? shell : null;
}

/**
 * Arrival shell of a level, used for lift, stair and street arrivals and as the
 * fallback whenever a claimed shell cannot be resolved.
 * @param {number} level
 * @returns {ShellRecord|null}
 */
export function arrivalShellForLevel(level) {
  const n = Number(level);
  if (n >= LEVEL_RESIDENTIAL_FIRST && n <= LEVEL_RESIDENTIAL_LAST) {
    return shellById(`${SHELL_PREFIX}.${levelTag(n)}.residential-loop-${n}`);
  }
  const spaceId = ARRIVAL_SPACE[n];
  return spaceId ? shellById(`${SHELL_PREFIX}.${levelTag(n)}.${slug(spaceId)}`) ?? null : null;
}

/* ───────────────────────────── transitions ───────────────────────────── */

const CORES_BY_ID = CORES;

/** Circulation shells of a level, in plan order. */
function circulationShells(level) {
  return shellsForLevel(level).filter(
    (shell) => shell.category === 'circulation' && shell.role === 'circulation'
  );
}

/** Nearest circulation shell for a room, and the measured gap. */
function nearestCirculation(shell) {
  let best = null;
  let bestGap = Infinity;
  for (const candidate of circulationShells(shell.level)) {
    if (candidate.id === shell.id) continue;
    const gap = rectGap(shell.rect, candidate.rect);
    if (gap < bestGap) {
      best = candidate;
      bestGap = gap;
    }
  }
  return best ? { shell: best, gap: bestGap } : null;
}

/** @param {string} shellId */
function exitsFor(shell) {
  /** @type {{ to: string, via: 'door'|'concourse'|'gallery'|'lift'|'stair'|'escalator', vertical: boolean }[]} */
  const exits = [];
  // A lift cab is a moving room: its exits are the arrival shells of the
  // levels its bank serves, and nothing else.
  if (shell.vertical) {
    for (const level of shell.levels ?? []) {
      const arrival = arrivalShellForLevel(level);
      if (arrival) exits.push({ to: arrival.id, via: 'lift', vertical: true });
    }
    return exits;
  }
  const add = (to, via, vertical = false) => {
    if (!to || to === shell.id) return;
    if (!BY_ID.has(to)) return;
    if (exits.some((entry) => entry.to === to)) return;
    exits.push({ to, via, vertical });
  };

  if (shell.roomNumber) {
    const loopId = `${SHELL_PREFIX}.${levelTag(shell.level)}.residential-loop-${shell.level}`;
    add(loopId, 'door');
    // The suite door is the only physical exit; the loop carries the building.
    return exits;
  }

  // The Roof is one open room, so it is its own arrival: Bank A lands here and
  // every roof player stays in this shell. Its lifts are the only vertical link.
  if (shell.level === LEVEL_ROOFTOP && shell.spaceId === 'roof') {
    for (const destination of LEVELS.map((entry) => entry.number)) {
      if (destination === LEVEL_ROOFTOP) continue;
      const arrival = arrivalShellForLevel(destination);
      if (arrival) add(arrival.id, 'lift', true);
    }
    return exits;
  }

  if (shell.category === 'circulation') {
    const level = shell.level;
    for (const candidate of circulationShells(level)) {
      if (candidate.id === shell.id) continue;
      const gap = rectGap(shell.rect, candidate.rect);
      if (gap <= 16 || rectOverlap(shell.rect, candidate.rect)) add(candidate.id, 'concourse');
    }
    // A lift lobby or gallery within reach of a core carries that core's stops.
    for (const core of Object.values(CORES_BY_ID)) {
      if (!core.serves.includes(level)) continue;
      const coreRect = { x: core.x, z: core.z, w: core.w, d: core.d };
      if (rectGap(shell.rect, coreRect) > 2.5 && !rectOverlap(shell.rect, coreRect)) continue;
      for (const destination of core.serves) {
        if (destination === level) continue;
        const arrival = arrivalShellForLevel(destination);
        if (arrival) add(arrival.id, core.kind === 'stair' ? 'stair' : 'lift', true);
      }
    }
    // The Lower Level is joined to the lobby by the full-range lift bank only:
    // the approved design has no stairs and no escalators.
    // The arrival room is the interchange: a lift or stair bank lands here and
    // its panel selects any floor of the building, including floors served by
    // two banks in sequence. Every other circulation shell reaches the arrival
    // directly, so the vertical graph is complete and a plan change cannot
    // strand a level.
    if (arrivalShellForLevel(level)?.id === shell.id) {
      for (const destination of LEVELS.map((entry) => entry.number)) {
        if (destination === level) continue;
        const arrival = arrivalShellForLevel(destination);
        if (arrival) add(arrival.id, 'lift', true);
      }
    }
    return exits;
  }

  const nearest = nearestCirculation(shell);
  if (nearest) add(nearest.shell.id, 'door');
  // A room always keeps a way back to its level's arrival, so a plan change can
  // never strand a player behind a room that has no corridor in reach.
  add(arrivalShellForLevel(shell.level)?.id, 'concourse');
  return exits;
}

for (const shell of SHELLS) {
  shell.exits = exitsFor(shell);
}

const BY_ID_AFTER_EXITS = new Map(SHELLS.map((shell) => [shell.id, shell]));
BY_ID.clear();
for (const [id, shell] of BY_ID_AFTER_EXITS) BY_ID.set(id, shell);

/* ───────────────────────────── entrances ───────────────────────────── */

/**
 * Yaw convention for a spawn point: 0 faces +Z (south), PI faces north,
 * +PI/2 faces east and -PI/2 faces west. Every spawn in this module uses it.
 */
export const SPAWN_YAW = Object.freeze({ south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 });

/** Distance from the door leaf to the spawn point, metres. */
export const DOOR_SPAWN_OFFSET = 1.4;

/**
 * Where a door's two spawn points sit. `inside` is in the room, `outside` in
 * the hall the door opens onto. Both are derived from the door's own wall, so
 * a plan change moves the spawn with the door.
 *
 * @param {{x:number,z:number,w:number,d:number}} rect
 * @param {{wall:string, at:number, width:number}} door
 */
function spawnsForDoor(rect, door) {
  const offset = DOOR_SPAWN_OFFSET;
  if (door.wall === 'north') {
    return {
      inside: { x: door.at, z: rect.z + offset, yaw: SPAWN_YAW.south },
      outside: { x: door.at, z: rect.z - offset, yaw: SPAWN_YAW.north },
    };
  }
  if (door.wall === 'south') {
    return {
      inside: { x: door.at, z: rect.z + rect.d - offset, yaw: SPAWN_YAW.north },
      outside: { x: door.at, z: rect.z + rect.d + offset, yaw: SPAWN_YAW.south },
    };
  }
  if (door.wall === 'west') {
    return {
      inside: { x: rect.x + offset, z: door.at, yaw: SPAWN_YAW.east },
      outside: { x: rect.x - offset, z: door.at, yaw: SPAWN_YAW.west },
    };
  }
  return {
    inside: { x: rect.x + rect.w - offset, z: door.at, yaw: SPAWN_YAW.west },
    outside: { x: rect.x + rect.w + offset, z: door.at, yaw: SPAWN_YAW.east },
  };
}

/** The public hall a point belongs to, smallest hall first. */
function hallAt(level, point) {
  let best = null;
  for (const shell of shellsForLevel(level)) {
    if (shell.category !== 'circulation') continue;
    const r = shell.rect;
    if (point.x < r.x || point.z < r.z || point.x > r.x + r.w || point.z > r.z + r.d) continue;
    if (!best || shell.area < best.area) best = shell;
  }
  return best;
}

/**
 * Build the designed entrances of a shell from its plan door. A hall with no
 * door is open: it is entered through its opening, not through a leaf.
 * @param {object} shell
 */
function doorsFor(shell) {
  const level = levelByNumber(shell.level);
  const space = level?.spaces?.find((entry) => entry.id === shell.spaceId);
  if (!space?.door) return [];
  const spawns = spawnsForDoor(shell.rect, space.door);
  const from = hallAt(shell.level, spawns.outside);
  return [
    {
      doorId: `${shell.id}#0`,
      shellId: shell.id,
      fromShell: from?.id ?? arrivalShellForLevel(shell.level)?.id ?? null,
      wall: space.door.wall,
      at: space.door.at,
      width: space.door.width,
      kind: space.front?.kind ?? 'door',
      inside: spawns.inside,
      outside: spawns.outside,
    },
  ];
}

for (const shell of SHELLS) {
  shell.doors = doorsFor(shell);
}

const DOOR_BY_ID = new Map();
for (const shell of SHELLS) {
  for (const door of shell.doors) DOOR_BY_ID.set(door.doorId, door);
}

/** The entrances of a shell, in plan order. */
/** @param {string} shellId */
export function shellDoors(shellId) {
  return shellById(shellId)?.doors ?? [];
}

/** One entrance record by id. */
/** @param {string} doorId */
export function shellDoor(doorId) {
  return DOOR_BY_ID.get(String(doorId ?? '')) ?? null;
}

/** Every entrance on a level, for the client's interactive doors. */
/** @param {number} level */
export function doorsForLevel(level) {
  const doors = [];
  for (const shell of shellsForLevel(level)) {
    for (const door of shell.doors) doors.push(door);
  }
  return doors;
}

/**
 * Spawn point just inside a room's own door.
 * @param {string} shellId
 * @param {string|null} [doorId]
 */
export function entrySpawnFor(shellId, doorId) {
  const shell = shellById(shellId);
  if (!shell) return null;
  const door = doorId ? DOOR_BY_ID.get(String(doorId)) : shell.doors[0];
  return door ? { ...door.inside } : null;
}

/**
 * Spawn point just outside the door the player used, back in the room they
 * came from. This is why a refused or a remembered exit never dumps a player
 * at a default point.
 * @param {string} doorId
 */
export function exitSpawnFor(doorId) {
  const door = DOOR_BY_ID.get(String(doorId));
  if (!door) return null;
  return { shellId: door.fromShell, spawn: { ...door.outside }, doorId: door.doorId };
}

/**
 * One authoritative door transition, shared by the Node gateway, the
 * Cloudflare Durable Object and the tests. It never throws and never moves a
 * player into a shell that refused them.
 *
 * Rules:
 *   - a door id must name a real entrance of the requested shell;
 *   - access and capacity are resolved by `resolveShellEntry`;
 *   - a shell with no door (an open hall) is entered without a spawn point;
 *   - the spawn is the door's own inside point, never a default.
 *
 * @param {{
 *   shellId: string,
 *   doorId?: string|null,
 *   actor?: ShellActor|null,
 *   players?: Array<object>,
 *   userId?: string|null,
 *   connId?: string|null,
 * }} input
 */
export function resolveDoorTransition(input) {
  const shell = shellById(input?.shellId);
  if (!shell) return { ok: false, code: 'shell_not_found', message: 'That room is not part of Meridian.' };
  const doorId = input?.doorId ? String(input.doorId) : null;
  let door = null;
  if (doorId) {
    door = DOOR_BY_ID.get(doorId) ?? null;
    if (!door || door.shellId !== shell.id) {
      return {
        ok: false,
        code: 'door_not_found',
        message: 'That entrance is not part of this room.',
        shell,
      };
    }
  }
  const entry = resolveShellEntry({
    shellId: shell.id,
    actor: input.actor ?? null,
    players: input.players ?? [],
    userId: input.userId ?? null,
    connId: input.connId ?? null,
  });
  if (!entry.ok) return { ...entry, door };
  return {
    ...entry,
    door,
    doorId: door?.doorId ?? null,
    fromShell: door?.fromShell ?? null,
    spawn: door ? { ...door.inside } : null,
  };
}

/** Reverse exit index: a door or concourse works in both directions. */
const INCOMING = new Map();
for (const shell of SHELLS) {
  for (const exit of shell.exits) {
    if (!INCOMING.has(exit.to)) INCOMING.set(exit.to, []);
    INCOMING.get(exit.to).push(shell.id);
  }
}

/**
 * Does shell A connect directly to shell B? True when B is an exit of A or A is
 * an exit of B (connections are two-way).
 * @param {string} fromId
 * @param {string} toId
 */
export function shellsConnected(fromId, toId) {
  const from = shellById(fromId);
  const to = shellById(toId);
  if (!from || !to) return false;
  if (from.id === to.id) return true;
  return (
    from.exits.some((exit) => exit.to === to.id) ||
    to.exits.some((exit) => exit.to === from.id)
  );
}

/** Named doors that open directly into a Meridian venue shell. */
export const DOOR_SHELLS = Object.freeze({
  'lobby:casino': 'meridian.l2.casino-entry',
  'lobby:marketplace': 'meridian.b1.market-metro-hall',
  'lobby:restrooms': 'meridian.l1.atrium-restrooms',
  // The four approved Floor 1 wing openings.
  'lobby:fashion': 'meridian.l1.fashion-wing',
  'lobby:dining': 'meridian.l1.dining-wing',
  'lobby:entertainment': 'meridian.l1.entertainment-wing',
  'lobby:lifestyle': 'meridian.l1.lifestyle-wing',
});

/**
 * Resolve the shell (and its gallery) for a door id.
 * Suite doors open into the suite shell; lobby portals open into their venue.
 * @param {string} doorId
 * @returns {{ shell: ShellRecord, from: ShellRecord|null } | null}
 */
export function shellForDoor(doorId) {
  const id = String(doorId ?? '');
  if (id.startsWith('suite-entry:')) {
    const room = id.slice('suite-entry:'.length);
    const shell = suiteShellForRoom(room);
    if (!shell) return null;
    const loop = shellById(`${SHELL_PREFIX}.${levelTag(shell.level)}.residential-loop-${shell.level}`);
    return { shell, from: loop ?? null };
  }
  // Any Floor 1 destination entrance is addressed by its own shell id. The
  // player returns through the same entrance, into the wing it opens onto.
  if (id.startsWith(`${SHELL_PREFIX}.`)) {
    const shell = shellById(id);
    if (!shell || shell.level !== LEVEL_LOBBY) return null;
    const from = shell.wing
      ? shellById(`${SHELL_PREFIX}.${levelTag(shell.level)}.${slug(shell.wing)}`)
      : arrivalShellForLevel(shell.level);
    return { shell, from: from ?? arrivalShellForLevel(shell.level) };
  }
  const target = DOOR_SHELLS[id];
  if (!target) return null;
  const shell = shellById(target);
  return shell ? { shell, from: null } : null;
}

/* ───────────────────────────── access & capacity ───────────────────────────── */

const STAFF_ROLES = new Set(['admin', 'founder', 'moderator', 'staff']);

/**
 * @typedef {{
 *   userId?: string|null,
 *   role?: string|null,
 *   isGuest?: boolean,
 *   suiteNumber?: string|null,
 *   guestRoomNumber?: string|null,
 *   visitingRooms?: Iterable<string>,
 * }} ShellActor
 */

/** @param {ShellActor|null|undefined} actor */
export function isShellStaff(actor) {
  return Boolean(actor && STAFF_ROLES.has(String(actor.role ?? '').toLowerCase()));
}

/**
 * May this actor enter this shell? Permissions are enforced by the authority;
 * the client may call this to hide a door it could not use.
 *
 * @param {{ access: { mode: string }, level?: number, roomNumber?: string|null, floor?: number }} shell
 * @param {ShellActor|null|undefined} actor
 */
export function shellCanEnter(shell, actor) {
  if (!shell) return false;
  if (isShellStaff(actor)) return true;
  const mode = String(shell.access?.mode ?? 'public');
  const suiteNumber = String(actor?.suiteNumber ?? '');
  if (mode === 'public') return true;
  if (mode === 'staff') return false;
  if (mode === 'owner') {
    const room = String(shell.roomNumber ?? '');
    if (!room) return false;
    if (suiteNumber && suiteNumber === room) return true;
    for (const visiting of actor?.visitingRooms ?? []) {
      if (String(visiting) === room) return true;
    }
    return false;
  }
  if (mode === 'residents') {
    if (!actor?.isGuest) return Boolean(actor?.userId);
    const guestRoom = String(actor?.guestRoomNumber ?? '');
    return Boolean(guestRoom) && floorForRoom(guestRoom) === Number(shell.level);
  }
  if (mode === 'guest') {
    return Boolean(actor?.isGuest);
  }
  return false;
}

/**
 * One authoritative entry decision, shared by the Node gateway, the Cloudflare
 * Durable Object and the tests. Never throws.
 *
 * @param {{
 *   shellId: string,
 *   actor?: ShellActor|null,
 *   players?: Array<{ shell?: string|null, userId?: string|null, connId?: string|null }>,
 *   userId?: string|null,
 *   connId?: string|null,
 * }} input
 * @returns {{ ok: boolean, shell: object|null, code?: string, message?: string, count: number, capacity: number }}
 */
export function resolveShellEntry(input) {
  const shell = shellById(input?.shellId);
  if (!shell) {
    return {
      ok: false,
      shell: null,
      code: 'shell_not_found',
      message: 'That room is not part of Meridian.',
      count: 0,
      capacity: 0,
    };
  }
  const players = Array.isArray(input.players) ? input.players : [];
  const count = shellOccupants(players, shell.id);
  const inside = isInsideShell(players, shell.id, input.userId, input.connId);
  // A player leaving a room returns to the hall they came from, even when that
  // hall is back-of-house: the door they used is the only way out, so its
  // access rule must not trap them.
  const returning = input?.returning === true;
  if (!returning && !shellCanEnter(shell, input.actor)) {
    return {
      ok: false,
      shell,
      code: 'shell_forbidden',
      message: 'You do not have access to that room.',
      count,
      capacity: shell.capacity,
    };
  }
  if (!inside && count >= shell.capacity) {
    return {
      ok: false,
      shell,
      code: 'shell_full',
      message: `${shell.name} is full. Try again shortly.`,
      count,
      capacity: shell.capacity,
    };
  }
  return { ok: true, shell, count: inside ? count : count + 1, capacity: shell.capacity };
}

/** @param {Array<{shell?: string|null}>} players @param {string} shellId */
export function shellOccupants(players, shellId) {
  const id = String(shellId ?? '');
  if (!id) return 0;
  const seen = new Set();
  let anonymous = 0;
  for (const player of players ?? []) {
    if (!player || String(player.shell ?? '') !== id) continue;
    const key = player.userId ?? player.connId ?? '';
    if (!key) {
      anonymous += 1;
      continue;
    }
    seen.add(String(key));
  }
  return seen.size + anonymous;
}

/** @param {Array<{shell?: string|null, userId?: string|null, connId?: string|null}>} players */
function isInsideShell(players, shellId, userId, connId) {
  const id = String(shellId ?? '');
  for (const player of players ?? []) {
    if (!player || String(player.shell ?? '') !== id) continue;
    if (connId && player.connId === connId) return true;
    if (userId && player.userId === userId) return true;
  }
  return false;
}

/**
 * Occupied shells only: `{ 'meridian.l1.arrival-hall': 4 }`. Presence endpoints
 * and the shell directory use this so a room never reports a stale count.
 * @param {Array<{shell?: string|null}>} players
 */
export function shellOccupancy(players) {
  /** @type {Record<string, number>} */
  const counts = {};
  const seen = new Map();
  for (const player of players ?? []) {
    const id = String(player?.shell ?? '');
    if (!id) continue;
    if (!seen.has(id)) seen.set(id, new Set());
    const bucket = seen.get(id);
    const key = player.userId ?? player.connId ?? `anon:${counts[id] ?? 0}:${seen.size}`;
    bucket.add(String(key));
    counts[id] = bucket.size;
  }
  return counts;
}

/* ───────────────────────────── spatial lookup ───────────────────────────── */

/**
 * Does this shell sit on real building floor? Suites are the exception: the
 * plan draws their door marker on the gallery wall and the tested 14 × 14 m
 * suite plan is the room behind it (see roomPlanFor). A suite is valid when
 * that plan exists; every other shell must be covered by its level plates.
 * @param {object} shell
 */
export function shellSitsOnPlan(shell) {
  if (!shell) return false;
  if (shell.roomNumber) return Boolean(roomPlanFor(shell.roomNumber));
  const level = levelByNumber(shell.level);
  return level ? coveredByPlates(levelPlates(level), shell.rect) : false;
}

/**
 * The shell a point sits in on a level. The smallest containing shell wins, so
 * a shop inside the arrival hall reads as the shop. A player already inside a
 * shell keeps it while they are within `slack` of its edge (door threshold
 * hysteresis), so walking through a doorway does not flicker presence.
 *
 * @param {number} level
 * @param {number} x
 * @param {number} z
 * @param {{ current?: string|null, slack?: number }} [options]
 * @returns {ShellRecord|null}
 */
/** Point-in-rectangle test with an optional threshold slack. */
function rectHasPoint(rect, x, z, slack = 0) {
  return (
    x >= rect.x - slack &&
    z >= rect.z - slack &&
    x <= rect.x + rect.w + slack &&
    z <= rect.z + rect.d + slack
  );
}

/**
 * Containment for any shell shape. A ring shell (the residential loop) owns its
 * corridor parts and not the central hole.
 */
export function shellContains(shell, x, z, slack = 0) {
  if (!shell) return false;
  if (Array.isArray(shell.parts) && shell.parts.length > 0) {
    return shell.parts.some((part) => rectHasPoint(part, x, z, slack));
  }
  return rectHasPoint(shell.rect, x, z, slack);
}

export function shellAt(level, x, z, options = {}) {
  const px = Number(x);
  const pz = Number(z);
  if (!Number.isFinite(px) || !Number.isFinite(pz)) return arrivalShellForLevel(level);
  const slack = Number.isFinite(options.slack) ? Math.max(0, Number(options.slack)) : 0.35;
  const current = options.current ? shellById(options.current) : null;
  if (current && current.level === Number(level) && shellContains(current, px, pz, slack)) {
    return current;
  }
  let best = null;
  for (const shell of shellsForLevel(level)) {
    if (!shellContains(shell, px, pz, 0)) continue;
    if (!best || shell.area < best.area) best = shell;
  }
  return best ?? arrivalShellForLevel(level);
}

/**
 * The level a player's current scene represents. Kept next to the shells so
 * the client, the gateway and the tests cannot disagree about B1.
 * @param {string} location
 * @param {{ hallwayFloor?: number, suiteFloor?: number, guestFloor?: number }} [context]
 */
export function levelForLocation(location, context = {}) {
  const value = String(location ?? '');
  if (value === 'marketplace') return LEVEL_BASEMENT;
  if (value === 'lobby' || value === 'food_court' || value === 'boutique' || value === 'offices' || value === 'restrooms' || value === 'resort-wing') {
    return LEVEL_LOBBY;
  }
  if (value === 'casino' || value === 'entertainment-wing') return LEVEL_ENTERTAINMENT;
  if (value === 'rooftop') return LEVEL_ROOFTOP;
  if (value === 'hallway') return Number(context.hallwayFloor ?? LEVEL_RESIDENTIAL_FIRST);
  if (value === 'room' || value === 'resident_room') {
    return Number(context.suiteFloor ?? context.guestFloor ?? LEVEL_RESIDENTIAL_FIRST);
  }
  return LEVEL_LOBBY;
}

/** Shell ids that share a wall with this shell on the same level. */
export function shellNeighbours(shellId) {
  const shell = shellById(shellId);
  if (!shell) return [];
  return shellsForLevel(shell.level).filter(
    (candidate) => candidate.id !== shell.id && rectOverlap(shell.rect, candidate.rect)
  );
}

/* ───────────────────────────── master plan ───────────────────────────── */

/**
 * The master architectural floor plan, summarised for consumers that only need
 * the envelope and the level stack. The rectangles themselves stay in
 * `shared/resort-architecture.mjs`.
 */
export const MASTER_PLAN = Object.freeze({
  name: 'FRIENDR Meridian',
  envelope: Object.freeze({ x: -106, z: -72, w: 212, d: 144 }),
  levels: Object.freeze(
    LEVELS.map((level) => ({
      number: level.number,
      label: levelLabel(level.number),
      name: level.name,
      use: level.use,
      height: level.height,
      plates: Object.freeze(levelPlates(level)),
      shells: shellsForLevel(level.number).length,
      arrival: arrivalShellForLevel(level.number)?.id ?? null,
    }))
  ),
  cores: Object.freeze(
    Object.values(CORES).map((core) => ({
      id: core.id,
      name: core.name,
      kind: core.kind,
      serves: Object.freeze([...core.serves]),
      rect: Object.freeze({ x: core.x, z: core.z, w: core.w, d: core.d }),
    }))
  ),
});



/** Per-level counts, for the directory and the delivery report. */
export function shellSummary() {
  const byLevel = {};
  const byCategory = {};
  let capacity = 0;
  for (const shell of SHELLS) {
    byLevel[shell.label] = (byLevel[shell.label] ?? 0) + 1;
    byCategory[shell.category] = (byCategory[shell.category] ?? 0) + 1;
    capacity += shell.capacity;
  }
  return {
    building: MASTER_PLAN.name,
    shells: SHELLS.length,
    lifts: SHELLS.filter((shell) => shell.vertical).length,
    suites: SHELLS.filter((shell) => shell.roomNumber).length,
    byLevel,
    byCategory,
    totalCapacity: capacity,
  };
}

/* ───────────────────────────── validation ───────────────────────────── */

const SHELL_ID_RE = /^meridian\.(b1|r|l[1-9]|lift)\.[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Acceptance gate for the shell layer. An empty list means every enterable
 * plan space has exactly one shell, every shell sits inside the master plan,
 * every shell has a route to its level's arrival and no shell can be entered
 * by accident.
 *
 * @returns {string[]}
 */
export function validateShellRegistry() {
  const problems = [];
  const seen = new Set();

  for (const shell of SHELLS) {
    if (seen.has(shell.id)) problems.push(`${shell.id}: duplicate shell id`);
    seen.add(shell.id);
    if (shell.id.length > MAX_SHELL_ID_LENGTH) problems.push(`${shell.id}: id is too long`);
    if (!SHELL_ID_RE.test(shell.id)) problems.push(`${shell.id}: malformed shell id`);
    if (!Number.isInteger(shell.capacity) || shell.capacity < MIN_SHELL_CAPACITY || shell.capacity > MAX_SHELL_CAPACITY) {
      problems.push(`${shell.id}: capacity ${shell.capacity} is outside the allowed range`);
    }
    if (!SHELL_CATEGORIES.includes(shell.category)) problems.push(`${shell.id}: unknown category ${shell.category}`);
    if (!SHELL_ACCESS_MODES.includes(shell.access.mode)) problems.push(`${shell.id}: unknown access mode`);
    if (shell.vertical) {
      if (!Array.isArray(shell.levels) || shell.levels.length < 2) {
        problems.push(`${shell.id}: a lift cab needs at least two served levels`);
      }
      if (shell.capacity !== 10) problems.push(`${shell.id}: a lift cab holds ten passengers`);
      if (shell.access.mode !== 'public') problems.push(`${shell.id}: a lift cab is public`);
      if (shell.exits.length !== (shell.levels?.length ?? 0)) {
        problems.push(`${shell.id}: a lift cab needs one exit per served level`);
      }
      continue;
    }
    const level = levelByNumber(shell.level);
    if (!level) {
      problems.push(`${shell.id}: unknown level ${shell.level}`);
      continue;
    }
    const plates = levelPlates(level);
    // A suite's plan rect is its door marker on the gallery wall, so the plate
    // test belongs to the tested 14 × 14 suite plan, not to that marker.
    if (!shell.roomNumber && !coveredByPlates(plates, shell.rect)) {
      problems.push(`${shell.id}: outside the level ${shell.level} floor plates`);
    }
    if (!shellSitsOnPlan(shell)) problems.push(`${shell.id}: is not on a real floor`);
    if (shell.exits.length === 0) problems.push(`${shell.id}: no exit`);
    for (const exit of shell.exits) {
      const target = shellById(exit.to);
      if (!target) problems.push(`${shell.id}: exit to missing shell ${exit.to}`);
      else if (!shellsConnected(shell.id, target.id)) problems.push(`${shell.id}: one-way exit to ${exit.to}`);
    }
    if (shell.private && shell.access.mode === 'public') {
      problems.push(`${shell.id}: private shell is public`);
    }
    if (shell.roomNumber && shell.level !== floorForRoom(shell.roomNumber)) {
      problems.push(`${shell.id}: suite ${shell.roomNumber} is on the wrong level`);
    }
  }

  // Every enterable plan space must be represented by at least one shell.
  for (const level of LEVELS) {
    for (const space of level.spaces ?? []) {
      if (space.kind === 'void' || space.kind === 'core') continue;
      // A zone of the one shared Roof room is covered by that room's shell.
      if (space.subZone) continue;
      const covered = SHELLS.some(
        (shell) => shell.level === level.number && shell.parentSpaceId === space.id
      );
      if (!covered) problems.push(`${space.id}: enterable space has no shell`);
    }
    const arrival = arrivalShellForLevel(level.number);
    if (!arrival) problems.push(`level ${level.number}: no arrival shell`);
    else if (arrival.level !== level.number) problems.push(`level ${level.number}: arrival is on another level`);
  }

  // Every shell must reach every level's arrival through exits.
  const arrivalIds = new Set(
    LEVELS.map((level) => arrivalShellForLevel(level.number)?.id).filter(Boolean)
  );
  for (const shell of SHELLS) {
    for (const target of arrivalIds) {
      if (!routeBetween(shell.id, target)) {
        problems.push(`${shell.id}: cannot reach ${target}`);
        break;
      }
    }
  }

  // Residential suites: 281 shells, all unique, all owner-only.
  const suites = SHELLS.filter((shell) => shell.roomNumber);
  const expectedSuites = HOTEL_FLOORS.reduce((sum, floor) => {
    return sum + shellsForLevel(floor).filter((shell) => shell.roomNumber).length;
  }, 0);
  if (suites.length !== expectedSuites) problems.push('suite shells do not match the suite count');
  if (suites.length < 200) problems.push('suite shell coverage is below the building');
  for (const shell of suites) {
    if (shell.access.mode !== 'owner' || !shell.private) problems.push(`${shell.id}: suite is not owner-only`);
  }

  // Capacity configuration must only name real shells.
  for (const id of Object.keys(SHELL_CAPACITY_OVERRIDES)) {
    if (!hasShell(id)) problems.push(`capacity override names missing shell ${id}`);
  }

  return problems;
}

/**
 * Breadth-first route over exits (doors, concourses, lifts, stairs, escalators).
 * @param {string} fromId
 * @param {string} toId
 * @returns {string[]|null} the shell ids in order, or null when unreachable
 */
export function routeBetween(fromId, toId) {
  const start = shellById(fromId);
  const goal = shellById(toId);
  if (!start || !goal) return null;
  if (start.id === goal.id) return [start.id];
  const queue = [[start.id]];
  const visited = new Set([start.id]);
  while (queue.length) {
    const path = queue.shift();
    const current = shellById(path[path.length - 1]);
    if (!current) continue;
    const neighbours = [...current.exits.map((exit) => exit.to), ...(INCOMING.get(current.id) ?? [])];
    for (const neighbour of neighbours) {
      if (visited.has(neighbour)) continue;
      const next = [...path, neighbour];
      if (neighbour === goal.id) return next;
      visited.add(neighbour);
      queue.push(next);
    }
  }
  return null;
}

/**
 * Public projection of a shell for the client directory. No ownership or
 * private geometry leaks: a suite publishes its number and level only.
 * @param {object} shell
 * @param {{ occupancy?: number, actor?: ShellActor|null }} [options]
 */
export function shellView(shell, options = {}) {
  if (!shell) return null;
  const count = Number.isFinite(options.occupancy) ? Number(options.occupancy) : 0;
  return {
    id: shell.id,
    name: shell.name,
    label: shell.label,
    level: shell.level,
    vertical: shell.vertical === true,
    levels: shell.levels ? [...shell.levels] : null,
    category: shell.category,
    role: shell.role,
    capacity: shell.capacity,
    occupancy: count,
    access: shell.access.mode,
    private: shell.private,
    roomNumber: shell.roomNumber,
    roomId: shell.roomId ?? null,
    scripts: [...shell.scripts],
    interactions: [...shell.interactions],
    doors: shell.doors.map((door) => ({
      doorId: door.doorId,
      wall: door.wall,
      width: door.width,
      kind: door.kind,
      fromShell: door.fromShell,
    })),
    exits: shell.exits.map((exit) => ({ to: exit.to, via: exit.via, vertical: exit.vertical })),
  };
}

/** Every shell as a public view. Used by the directory and the tests. */
export function shellDirectory(options = {}) {
  const occupancy = options.occupancy ?? {};
  return SHELLS.map((shell) =>
    shellView(shell, { occupancy: occupancy[shell.id] ?? 0, actor: options.actor ?? null })
  );
}
