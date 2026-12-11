/**
 * Canonical FRIENDR building map and navigation model.
 *
 * This module is the single source of truth for every in-game map surface:
 * the full building map, the HUD minimap, location search, floor switching and
 * route guidance.
 *
 * Nothing here invents a floor plan. Every room rectangle, door, lift, stair and
 * suite comes from `hotel-architecture.mjs`, which is the same data the 3D
 * builders and the architectural drawings use. Navigation is a graph over
 * those real rectangles, so a route can only move between rooms that share a
 * wall opening, a documented door or a vertical core.
 *
 * Coordinate systems
 * ------------------
 * The Meridian interiors are modelled in building coordinates on their level
 * plate, so a live pose maps to the plan with no translation:
 *   lobby              level 1 plate   (arrival hall, reception, lobby bar)
 *   casino             level 2 plate   (gaming hall, sky bar, poker salon)
 *   food_court         level 1 plate   (garden terrace cafeteria + kitchens)
 *   boutique           level 1 plate   (retail arcade and shops)
 *   offices            level 1 plate   (security, back of house)
 *   restrooms          level 1 plate   (lobby restrooms)
 *   resort-wing        level 1 plate   (spa and wellness pavilion)
 *   entertainment-wing level 2 plate   (theatre, arcade, bowling, stage)
 *   rooftop            level 9 plate   (pool, bar, lounge, decks, cabanas)
 *   hallway            level 3-9       (80 x 80 open lounge and loft doors)
 *   suite              8 x 10 units (private empty loft shell)
 *
 * `scenePoint(scene, pose)` converts the live player coordinates into the
 * coordinates of whichever plan is on screen. There is no simulated position:
 * the HUD and full map both call it with the real pose.
 */

import {
  CORES,
  LEVELS,
  LEVEL_COUNT,
  allSuiteNumbers,
  levelByNumber,
  levelBounds,
  levelPlates,
  levelSpaces,
  roomPlanFor,
  suiteNumbersOnLevel,
} from './resort-architecture.mjs';
import {
  HOTEL_FLOORS,
  LOBBY_FLOOR,
  ROOFTOP_FLOOR,
  floorForRoom,
  levelPurpose,
  roomRangeLabel,
  roomsOnFloor,
} from './hotel-layout.mjs';
import { STAIR_POINTS, stairDestination } from './stairs.mjs';

export const MAP_BUILDING_ID = 'building:meridian';
export const MAP_BUILDING_NAME = 'FRIENDR Meridian';
export const MAP_FLOOR_COUNT = LEVEL_COUNT;

/** Access classes a map space can carry. */
export const MAP_ACCESS = Object.freeze({
  public: 'public',
  private: 'private',
  staff: 'staff',
});

/** Short, stable labels for the floor rail. */
const FLOOR_SHORT = Object.freeze({
  1: 'Arrival',
  2: 'Gaming',
  3: 'Lofts 301–320',
  4: 'Lofts 401–420',
  5: 'Lofts 501–520',
  6: 'Lofts 601–620',
  7: 'Lofts 701–720',
  8: 'Lofts 801–820',
  9: 'Lofts 901–920',
});

/**
 * Where every playable interior sits in the Meridian.
 *
 * All Meridian interiors are modelled in building coordinates on their own
 * level plate, so a live pose needs no translation: the offset is always zero.
 * `rooms` narrows the drawing to the spaces that interior actually contains;
 * `kind: 'floor'` draws the whole storey for the main public plates.
 */
const LOCATION_SCENES = Object.freeze({
  lobby: { level: 1, kind: 'floor', label: 'Grand Atrium & Four Wings', anchorSpaceId: 'grand-atrium' },
  'fashion-wing': {
    level: 1,
    kind: 'interior',
    label: 'Fashion Wing',
    anchorSpaceId: 'fashion-wing',
    rooms: ['fashion-wing', 'fashion-lounge', 'fashion-atelier', 'fashion-footwear', 'fashion-accessories', 'fashion-beauty', 'fashion-salon', 'fashion-fitting'],
  },
  'dining-wing': {
    level: 1,
    kind: 'interior',
    label: 'Dining Wing',
    anchorSpaceId: 'dining-wing',
    rooms: ['dining-wing', 'dining-lounge', 'dining-grill', 'dining-noodle', 'dining-patisserie', 'dining-roastery', 'dining-food-court', 'dining-wine-room'],
  },
  'lifestyle-wing': {
    level: 1,
    kind: 'interior',
    label: 'Lifestyle Wing',
    anchorSpaceId: 'lifestyle-wing',
    rooms: ['lifestyle-wing', 'life-lounge', 'life-home', 'life-concept', 'life-wellness', 'life-bookshop', 'life-convenience', 'life-services'],
  },
  'l1-entertainment-wing': {
    level: 1,
    kind: 'interior',
    label: 'Entertainment Wing',
    anchorSpaceId: 'entertainment-wing',
    rooms: ['entertainment-wing', 'ent-lounge', 'ent-arcade', 'ent-karaoke', 'ent-pool-hall', 'ent-cinema', 'ent-live-stage', 'ent-games-lounge'],
  },
  marketplace: {
    level: 0,
    kind: 'floor',
    label: 'The Marketplace (B1)',
    anchorSpaceId: 'market-promenade',
  },
  casino: { level: 2, kind: 'floor', label: 'Casino & Entertainment', anchorSpaceId: 'casino-entry' },
  rooftop: { level: 10, kind: 'floor', label: 'Roof · Pool, Bar & Lounge', anchorSpaceId: 'roof' },
  // Legacy location aliases now point at the approved Floor 1 wings.
  'resort-wing': {
    level: 1,
    kind: 'interior',
    label: 'Lifestyle Wing',
    anchorSpaceId: 'lifestyle-wing',
    rooms: ['lifestyle-wing', 'life-lounge', 'life-home', 'life-concept', 'life-wellness', 'life-bookshop', 'life-convenience', 'life-services'],
  },
  'entertainment-wing': {
    level: 2,
    kind: 'interior',
    label: 'Nightclub & Live Music',
    anchorSpaceId: 'club-entry',
    rooms: ['club-entry', 'nightclub', 'club-lounge', 'vip-lounge', 'music-venue', 'ent-event-space', 'ent-bar'],
  },
  food_court: {
    level: 1,
    kind: 'interior',
    label: 'Dining Wing',
    anchorSpaceId: 'dining-wing',
    rooms: ['dining-wing', 'dining-lounge', 'dining-grill', 'dining-noodle', 'dining-patisserie', 'dining-roastery', 'dining-food-court', 'dining-wine-room'],
  },
  boutique: {
    level: 1,
    kind: 'interior',
    label: 'Fashion Wing',
    anchorSpaceId: 'fashion-wing',
    rooms: ['fashion-wing', 'fashion-lounge', 'fashion-atelier', 'fashion-footwear', 'fashion-accessories', 'fashion-beauty', 'fashion-salon', 'fashion-fitting'],
  },
  offices: {
    level: 1,
    kind: 'interior',
    label: 'Atrium Guest Services',
    anchorSpaceId: 'guest-services',
    rooms: ['grand-atrium', 'guest-services', 'reception', 'concierge', 'atrium-restrooms'],
  },
  restrooms: {
    level: 1,
    kind: 'interior',
    label: 'Atrium Restrooms',
    anchorSpaceId: 'atrium-restrooms',
    rooms: ['atrium-restrooms'],
  },
});

/* ----------------------------------------------------------------------- */
/* Geometry helpers                                                        */
/* ----------------------------------------------------------------------- */

function cloneRect(rect) {
  return { x: rect.x, z: rect.z, w: rect.w, d: rect.d };
}

function rectRight(rect) {
  return rect.x + rect.w;
}

function rectBottom(rect) {
  return rect.z + rect.d;
}

function rectCentre(rect) {
  return { x: rect.x + rect.w / 2, z: rect.z + rect.d / 2 };
}

function pointInRect(point, rect, pad = 0) {
  return (
    point.x >= rect.x - pad &&
    point.x <= rectRight(rect) + pad &&
    point.z >= rect.z - pad &&
    point.z <= rectBottom(rect) + pad
  );
}

function intersectionRect(a, b) {
  const x = Math.max(a.x, b.x);
  const z = Math.max(a.z, b.z);
  const right = Math.min(rectRight(a), rectRight(b));
  const bottom = Math.min(rectBottom(a), rectBottom(b));
  if (right <= x || bottom <= z) return null;
  return { x, z, w: right - x, d: bottom - z };
}

function shareEdge(a, b, tolerance = 0.06) {
  const overlapX = Math.min(rectRight(a), rectRight(b)) - Math.max(a.x, b.x);
  const overlapZ = Math.min(rectBottom(a), rectBottom(b)) - Math.max(a.z, b.z);
  if (overlapX > tolerance && Math.abs(a.z - rectBottom(b)) <= tolerance) {
    return { x: Math.max(a.x, b.x) + overlapX / 2, z: a.z };
  }
  if (overlapX > tolerance && Math.abs(rectBottom(a) - b.z) <= tolerance) {
    return { x: Math.max(a.x, b.x) + overlapX / 2, z: rectBottom(a) };
  }
  if (overlapZ > tolerance && Math.abs(a.x - rectRight(b)) <= tolerance) {
    return { x: a.x, z: Math.max(a.z, b.z) + overlapZ / 2 };
  }
  if (overlapZ > tolerance && Math.abs(rectRight(a) - b.x) <= tolerance) {
    return { x: rectRight(a), z: Math.max(a.z, b.z) + overlapZ / 2 };
  }
  return null;
}

function nearestPoints(a, b) {
  const ax = Math.max(a.x, Math.min(b.x, rectRight(a)));
  const az = Math.max(a.z, Math.min(b.z, rectBottom(a)));
  const bx = Math.max(b.x, Math.min(ax, rectRight(b)));
  const bz = Math.max(b.z, Math.min(az, rectBottom(b)));
  return { a: { x: ax, z: az }, b: { x: bx, z: bz } };
}

function distanceBetweenRects(a, b) {
  const points = nearestPoints(a, b);
  return Math.hypot(points.a.x - points.b.x, points.a.z - points.b.z);
}

function nearestSpace(spaces, point, filter = () => true) {
  let best = null;
  let bestDistance = Infinity;
  for (const space of spaces) {
    if (!filter(space)) continue;
    const centre = rectCentre(space.rect);
    const distance = pointInRect(point, space.rect)
      ? 0
      : Math.hypot(centre.x - point.x, centre.z - point.z);
    if (distance < bestDistance) {
      best = space;
      bestDistance = distance;
    }
  }
  return best;
}

/** Door point on a space's own wall, mirroring the plan renderer. */
export function doorPoint(space) {
  const door = space?.door;
  if (!door) return null;
  const rect = space.rect;
  if (door.wall === 'north') return { x: door.at, z: rect.z };
  if (door.wall === 'south') return { x: door.at, z: rectBottom(rect) };
  if (door.wall === 'east') return { x: rectRight(rect), z: door.at };
  return { x: rect.x, z: door.at };
}

/* ----------------------------------------------------------------------- */
/* Model                                                                   */
/* ----------------------------------------------------------------------- */

function accessForSpace(space) {
  if (space.kind === 'suite') return MAP_ACCESS.private;
  if (space.kind === 'service') return MAP_ACCESS.staff;
  return MAP_ACCESS.public;
}

function mapSpaceId(level, spaceId) {
  return `${MAP_BUILDING_ID}/floor:${level}/space:${spaceId}`;
}

function mapCoreId(level, coreId) {
  return `${MAP_BUILDING_ID}/floor:${level}/core:${coreId}`;
}

function buildFloor(level) {
  const definition = levelByNumber(level);
  if (!definition) return null;
  const spaces = levelSpaces(definition).map((space) => ({
    id: mapSpaceId(level, space.id),
    spaceId: space.id,
    name: space.name,
    kind: space.kind,
    floor: level,
    rect: cloneRect(space.rect),
    door: space.door ? { ...space.door } : undefined,
    to: space.to,
    note: space.note,
    suiteNumber: space.kind === 'suite' ? String(space.id).replace(/^suite-/, '') : null,
    roomId: space.roomId ?? null,
    access: accessForSpace(space),
    doorPoint: doorPoint(space),
  }));
  const cores = (definition.cores ?? []).map((coreId) => {
    const core = CORES[coreId];
    return {
      id: mapCoreId(level, coreId),
      coreId,
      name: core.name,
      kind: core.kind,
      // `serves` is the geometry claim; `serviceLevels` is the declared range
      // the routing graph and the lift panel use.
      serves: [...core.serves],
      serviceLevels: core.serviceLevels ? [...core.serviceLevels] : undefined,
      rect: cloneRect(core),
      centre: rectCentre(core),
      floor: level,
    };
  });
  return {
    id: `${MAP_BUILDING_ID}/floor:${level}`,
    level,
    number: level,
    name: definition.name,
    shortName: FLOOR_SHORT[level] ?? definition.name,
    purpose: levelPurpose(level),
    use: definition.use,
    height: definition.height,
    plate: cloneRect(definition.plate),
    plates: levelPlates(definition).map(cloneRect),
    bounds: cloneRect(levelBounds(definition)),
    wings: (definition.wings ?? []).map((wing) => ({
      id: wing.id,
      name: wing.name,
      plate: cloneRect(wing.plate),
      access: wing.access ? { ...wing.access } : null,
    })),
    spaces,
    cores,
  };
}

const FLOOR_CACHE = LEVELS.map((level) => buildFloor(level.number)).filter(Boolean);
const FLOOR_BY_LEVEL = new Map(FLOOR_CACHE.map((floor) => [floor.level, floor]));

function buildSuiteIndex() {
  const rows = [];
  for (const number of allSuiteNumbers()) {
    const plan = roomPlanFor(number);
    if (!plan) continue;
    const level = floorForRoom(number);
    const floor = FLOOR_BY_LEVEL.get(level);
    const space = floor?.spaces.find((entry) => entry.spaceId === `suite-${number}`) ?? null;
    const point = doorPoint(space);
    const door = point ? { ...point, ...space.door, floor: level } : null;
    rows.push({
      id: `${MAP_BUILDING_ID}/suite:${number}`,
      number,
      level,
      floorLabel: `Level ${level}`,
      slot: plan.slot,
      side: plan.side,
      type: plan.type.name,
      width: plan.width,
      depth: plan.depth,
      door,
      spaceId: space?.spaceId ?? null,
      mapSpaceId: space?.id ?? null,
      access: MAP_ACCESS.private,
    });
  }
  return rows;
}

const SUITE_CACHE = buildSuiteIndex();
const SUITE_BY_NUMBER = new Map(SUITE_CACHE.map((suite) => [suite.number, suite]));

/** Public, read-only list of all nine floors. */
export function mapFloors() {
  return FLOOR_CACHE.map((floor) => ({
    id: floor.id,
    level: floor.level,
    name: floor.name,
    shortName: floor.shortName,
    purpose: floor.purpose,
    use: floor.use,
    suites: suiteNumbersOnLevel(floor.level).length,
  }));
}

/** One floor, or null. The returned object is cached and must not be mutated. */
export function mapFloor(level) {
  return FLOOR_BY_LEVEL.get(Number(level)) ?? null;
}

export function mapSuites() {
  return SUITE_CACHE;
}

export function mapSuite(number) {
  return SUITE_BY_NUMBER.get(String(number)) ?? null;
}

export function mapFloorForLocation(location, floor = 1, room = null) {
  if (location === 'hallway') return Number(floor) || 3;
  if (LOCATION_SCENES[location]) return LOCATION_SCENES[location].level;
  if (location === 'room' || location === 'resident_room') {
    return floorForRoom(room) || Number(floor) || 4;
  }
  return null;
}

/**
 * Build the drawing scene for where the player is.
 *
 * A `floor` scene draws a whole storey, `suite` draws the 14 m suite plan and
 * `interior` draws a portal room at its real 3D size.
 */
export function mapSceneForLocation(location, options = {}) {
  const floor = Number(options.floor) || 1;
  const room = options.room ? String(options.room) : null;

  if (location === 'hallway') {
    const level = Number(floor) || 3;
    const model = mapFloor(level);
    if (!model) return null;
    return {
      ...model,
      id: `${model.id}/scene:hallway`,
      kind: 'floor',
      location,
      label: `Residential Loop ${level}`,
      offset: { x: 0, z: 0 },
      anchorSpaceId: `residential-loop-${level}`,
    };
  }

  const plateSpec = LOCATION_SCENES[location];
  if (plateSpec) {
    const model = mapFloor(plateSpec.level);
    if (!model) return null;
    const rooms = plateSpec.rooms
      ? model.spaces.filter((space) => plateSpec.rooms.includes(space.spaceId))
      : model.spaces;
    const bounds = plateSpec.rooms ? unionRect(rooms.map((space) => space.rect)) : model.bounds;
    return {
      ...model,
      id: `${model.id}/scene:${location}`,
      kind: plateSpec.kind,
      location,
      label: plateSpec.label,
      offset: { x: 0, z: 0 },
      anchorSpaceId: plateSpec.anchorSpaceId,
      bounds,
      plate: plateSpec.rooms ? bounds : model.plate,
      plates: plateSpec.rooms ? [bounds] : model.plates,
      spaces: rooms,
    };
  }

  if (location === 'room' || location === 'resident_room') {
    const suite = room ? mapSuite(room) : null;
    const level = suite?.level ?? floorForRoom(room) ?? (Number(floor) || 4);
    const model = mapFloor(level);
    if (!model) return null;
    const plan = roomPlanFor(room);
    const width = plan?.width ?? 8;
    const depth = plan?.depth ?? 10;
    const halfX = width / 2;
    const halfZ = depth / 2;
    return {
      id: `${MAP_BUILDING_ID}/suite:${room ?? 'unknown'}/scene`,
      kind: 'suite',
      location,
      level,
      label: room ? `Suite ${room}` : 'Your suite',
      floor: model,
      bounds: { x: -halfX, z: -halfZ, w: width, d: depth },
      plate: { x: -halfX, z: -halfZ, w: width, d: depth },
      plates: [{ x: -halfX, z: -halfZ, w: width, d: depth }],
      spaces: suiteSceneSpaces(room ?? ''),
      cores: [],
      offset: { x: 0, z: 0 },
      suiteNumber: room,
      anchorSpaceId: room ? `suite-${room}` : null,
      // The loft door is centred on the west/east side wall, facing the lounge.
      door: { x: plan?.entry.wall === 'east' ? halfX : -halfX, z: 0 },
    };
  }

  return null;
}

function unionRect(rects) {
  const list = (rects ?? []).filter(Boolean);
  if (!list.length) return null;
  const x = Math.min(...list.map((rect) => rect.x));
  const z = Math.min(...list.map((rect) => rect.z));
  const right = Math.max(...list.map(rectRight));
  const bottom = Math.max(...list.map(rectBottom));
  return { x, z, w: right - x, d: bottom - z };
}

function suiteSceneSpaces(room) {
  const plan = room ? roomPlanFor(room) : null;
  const spaces = [
    {
      id: `${MAP_BUILDING_ID}/suite:${room}/space:living`,
      spaceId: 'living',
      name: 'Living area',
      kind: 'amenity',
      floor: plan?.floor ?? 0,
      rect: { x: -7, z: -2, w: 7.2, d: 6 },
      access: MAP_ACCESS.private,
    },
    {
      id: `${MAP_BUILDING_ID}/suite:${room}/space:sleeping`,
      spaceId: 'sleeping',
      name: 'Sleeping area',
      kind: 'amenity',
      floor: plan?.floor ?? 0,
      rect: { x: -6.8, z: -7, w: 5.4, d: 4.6 },
      access: MAP_ACCESS.private,
    },
    {
      id: `${MAP_BUILDING_ID}/suite:${room}/space:work`,
      spaceId: 'work',
      name: 'Work & dining',
      kind: 'amenity',
      floor: plan?.floor ?? 0,
      rect: { x: 0.6, z: 0.2, w: 5.8, d: 6.6 },
      access: MAP_ACCESS.private,
    },
    {
      id: `${MAP_BUILDING_ID}/suite:${room}/space:bathroom`,
      spaceId: 'bathroom',
      name: 'Bathroom',
      kind: 'service',
      floor: plan?.floor ?? 0,
      rect: { x: 3.25, z: -6.72, w: 3.6, d: 3.57 },
      door: plan?.bathroomDoor ?? null,
      access: MAP_ACCESS.private,
    },
    {
      id: `${MAP_BUILDING_ID}/suite:${room}/space:entry`,
      spaceId: 'entry',
      name: 'Entry',
      kind: 'circulation',
      floor: plan?.floor ?? 0,
      rect: { x: -7, z: 3.8, w: 2.2, d: 3.2 },
      door: plan?.entry ?? null,
      access: MAP_ACCESS.private,
    },
  ];
  return spaces;
}

/**
 * Convert a live pose in the current interior into plan coordinates.
 * `pose` is `{ x, z }` in that interior's local metres.
 */
export function scenePoint(scene, pose) {
  if (!scene || !pose) return null;
  const x = Number(pose.x);
  const z = Number(pose.z);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return {
    x: x + (scene.offset?.x ?? 0),
    z: z + (scene.offset?.z ?? 0),
  };
}

/** Inverse of scenePoint, for map clicks that target the live interior. */
export function sceneLocalPoint(scene, point) {
  if (!scene || !point) return null;
  return {
    x: Number(point.x) - (scene.offset?.x ?? 0),
    z: Number(point.z) - (scene.offset?.z ?? 0),
  };
}

/**
 * Which map scene a remote player is visible in, or null when the map must not
 * expose their position (private suite, another floor, another scene).
 */
export function friendScenePoint(scene, player, options = {}) {
  if (!scene || !player) return null;
  if (player.location === 'room' || player.location === 'resident_room') {
    // Never reveal a player inside a private suite. Their own suite number is
    // the only exception, and only to the viewer standing in that same suite.
    if (!options.viewerSuite || player.room !== options.viewerSuite) return null;
  }
  const level = player.floor ?? mapFloorForLocation(player.location, 1, player.room);
  if (level !== scene.level) return null;
  if (scene.kind === 'suite') {
    if (player.location !== scene.location) return null;
    if (player.room !== scene.suiteNumber) return null;
  } else if (scene.kind === 'interior') {
    if (player.location !== scene.location) return null;
  } else {
    const playerScene = mapSceneForLocation(player.location, {
      floor: player.floor ?? 1,
      room: player.room ?? null,
    });
    if (!playerScene) return null;
    // A whole-floor view contains every floor scene on that storey (lobby,
    // wings, galleries). Convert through the player's own interior so a wing
    // marker lands in its real annex, not at the plate origin.
    if (playerScene.kind !== 'floor') return null;
    if (playerScene.level !== scene.level) return null;
    return scenePoint(playerScene, player);
  }
  return scenePoint(scene, player);
}

/* ----------------------------------------------------------------------- */
/* Search                                                                  */
/* ----------------------------------------------------------------------- */

const SEARCH_ALIASES = [
  { words: ['elevator', 'elevators', 'lift', 'lifts'], match: (space) => space.kind === 'core' && /lift|elevator/i.test(space.name) },
  { words: ['stairs', 'staircase', 'stairwell', 'stair'], match: (space) => space.kind === 'core' && /stair/i.test(space.name) },
  { words: ['reception', 'check in', 'checkin', 'front desk'], match: (space) => /reception|check-in/i.test(space.name) },
  { words: ['cafeteria', 'food court', 'dining', 'terrace'], match: (space) => /cafeteria|food court|dining|terrace/i.test(space.name) },
  { words: ['casino', 'gaming', 'slots', 'poker'], match: (space) => /casino|gaming|slot|poker|table games|salon/i.test(space.name) },
  { words: ['pool', 'rooftop pool', 'swimming'], match: (space) => /pool/i.test(space.name) },
  { words: ['shops', 'shop', 'store', 'boutique', 'gifts', 'retail'], match: (space) => /boutique|gift|clothing|jeweller|florist|provisions|arcade/i.test(space.name) },
  { words: ['toilets', 'restroom', 'restrooms', 'bathroom'], match: (space) => /restroom/i.test(space.name) },
  { words: ['theatre', 'theater', 'show'], match: (space) => /theatre|theater/i.test(space.name) },
  { words: ['fitness', 'gym'], match: (space) => /fitness|gym/i.test(space.name) },
  { words: ['spa'], match: (space) => /spa|wellness|treatment/i.test(space.name) },
  { words: ['bar', 'drinks'], match: (space) => /bar/i.test(space.name) },
  { words: ['bowling', 'lanes'], match: (space) => /bowling|lane/i.test(space.name) },
  { words: ['arcade', 'games'], match: (space) => /arcade/i.test(space.name) },
];

function normalizeQuery(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/suite\s*#?/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function scoreText(text, query) {
  if (!query) return 0;
  const value = normalizeQuery(text);
  if (!value) return 0;
  if (value === query) return 100;
  if (value.startsWith(query)) return 70;
  if (value.includes(query)) return 45;
  const words = query.split(' ').filter(Boolean);
  if (words.length > 1 && words.every((word) => value.includes(word))) return 35;
  return 0;
}

/**
 * Search every floor at once.
 *
 * A suite result reports its floor and corridor door; it never exposes the
 * suite interior. Amenities, cores, service rooms and suite numbers all use
 * stable ids from this module.
 */
export function searchMapLocations(query, options = {}) {
  const raw = String(query ?? '').trim();
  if (!raw) return [];
  const normalized = normalizeQuery(raw);
  const numeric = /^\d{2,4}$/.test(raw.replace(/^suite\s*/i, ''));
  const results = [];

    for (const floor of FLOOR_CACHE) {
    const entries = [
      ...floor.spaces,
      ...floor.cores.map((core) => ({
        id: core.id,
        spaceId: core.id,
        name: core.name,
        kind: 'core',
        floor: floor.level,
        rect: core.rect,
        suiteNumber: null,
        access: MAP_ACCESS.public,
        note: `${core.kind} · serves ${core.serves.join(', ')}`,
      })),
    ];
    for (const space of entries) {
      let score = 0;
      if (space.suiteNumber) {
        if (numeric && space.suiteNumber === raw.replace(/^suite\s*/i, '')) score = 140;
        else score = Math.max(score, scoreText(space.suiteNumber, normalized));
        if (space.name.toLowerCase().includes(normalized) && normalized.length > 2) score += 20;
      } else {
        score = Math.max(score, scoreText(space.name, normalized));
        if (String(space.spaceId).includes(normalized.replace(/ /g, '-'))) score += 12;
      }
      for (const alias of SEARCH_ALIASES) {
        if (!alias.words.includes(normalized)) continue;
        if (!alias.match(space)) continue;
        // A direct name match inside the alias group wins, and the main
        // elevator outranks the residential gallery lifts.
        const nameHit = normalizeQuery(space.name).includes(normalized.replace(/s$/, '')) ? 20 : 0;
        const mainLift = /arrival lift/i.test(space.name) ? 25 : 0;
        score = Math.max(score, 80 + nameHit + mainLift);
      }
      if (!score) continue;
      if (String(space.spaceId).startsWith('lobby-') || String(space.spaceId).startsWith('arrival-') || String(space.spaceId).startsWith('reception')) score += 18;
      results.push({
        id: space.suiteNumber ? `${MAP_BUILDING_ID}/suite:${space.suiteNumber}` : space.id,
        kind: space.suiteNumber ? 'suite' : space.kind === 'core' ? 'core' : 'space',
        name: space.suiteNumber ? `Suite ${space.suiteNumber}` : space.name,
        subtitle: space.suiteNumber
          ? `${floor.shortName} · ${space.note ?? 'Resident suite'}`
          : `${floor.shortName} · ${space.kind}`,
        level: floor.level,
        floorLabel: `Level ${floor.level}`,
        spaceId: space.id,
        suiteNumber: space.suiteNumber,
        access: space.access,
        score,
      });
    }
  }

  // Level-name results, so "rooftop", "casino" and "lobby" find their floor.
  for (const floor of FLOOR_CACHE) {
    const score = Math.max(scoreText(floor.name, normalized), scoreText(floor.shortName, normalized));
    if (!score) continue;
    results.push({
      id: `floor:${floor.level}`,
      kind: 'floor',
      name: floor.name,
      subtitle: floor.purpose,
      level: floor.level,
      floorLabel: `Level ${floor.level}`,
      spaceId: null,
      suiteNumber: null,
      access: MAP_ACCESS.public,
      score: score - 5,
    });
  }

  const seen = new Set();
  return results
    .sort((a, b) => b.score - a.score || a.level - b.level || a.name.localeCompare(b.name))
    .filter((result) => {
      const key = result.kind === 'suite' ? `suite:${result.suiteNumber}` : `${result.level}:${result.name}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, options.limit ?? 24);
}

/** Resolve a stable map id (suite, space, floor or core) to a search-like row. */
export function mapLocationById(id) {
  const value = String(id ?? '');
  if (!value) return null;
  const suiteMatch = /(?:^|\/)suite:(\d{3})$/.exec(value);
  if (suiteMatch) {
    const suite = mapSuite(suiteMatch[1]);
    if (!suite) return null;
    return {
      id: suite.id,
      kind: 'suite',
      name: `Suite ${suite.number}`,
      subtitle: `${suite.floorLabel} · ${suite.type}`,
      level: suite.level,
      floorLabel: suite.floorLabel,
      spaceId: suite.spaceId,
      suiteNumber: suite.number,
      access: MAP_ACCESS.private,
      score: 100,
    };
  }
  for (const floor of FLOOR_CACHE) {
    if (value === `floor:${floor.level}` || value === floor.id) {
      return {
        id: `floor:${floor.level}`,
        kind: 'floor',
        name: floor.name,
        subtitle: floor.purpose,
        level: floor.level,
        floorLabel: `Level ${floor.level}`,
        spaceId: null,
        suiteNumber: null,
        access: MAP_ACCESS.public,
        score: 100,
      };
    }
    const core = floor.cores.find((entry) => entry.id === value || entry.coreId === value);
    if (core) {
      return {
        id: core.id,
        kind: 'core',
        name: core.name,
        subtitle: `Level ${floor.level} · ${core.kind}`,
        level: floor.level,
        floorLabel: `Level ${floor.level}`,
        spaceId: null,
        suiteNumber: null,
        access: MAP_ACCESS.public,
        point: core.centre,
        score: 100,
      };
    }
    for (const space of floor.spaces) {
      if (value === space.id || value === space.spaceId) {
        return {
          id: space.id,
          kind: space.kind === 'core' ? 'core' : 'space',
          name: space.name,
          subtitle: `Level ${floor.level} · ${space.kind}`,
          level: floor.level,
          floorLabel: `Level ${floor.level}`,
          spaceId: space.id,
          suiteNumber: space.suiteNumber,
          access: space.access,
          score: 100,
        };
      }
    }
  }
  return null;
}

/* ----------------------------------------------------------------------- */
/* Navigation graph                                                        */
/* ----------------------------------------------------------------------- */

function permissionAllows(space, permissions) {
  if (!space) return false;
  if (space.access === MAP_ACCESS.public) return true;
  if (space.access === MAP_ACCESS.staff) return Boolean(permissions.staff);
  if (space.suiteNumber) {
    if (permissions.staff) return true;
    if (permissions.suiteNumber && String(permissions.suiteNumber) === space.suiteNumber) return true;
    if (permissions.guestRoomNumber && String(permissions.guestRoomNumber) === space.suiteNumber) return true;
    if ((permissions.allowedSuites ?? []).map(String).includes(space.suiteNumber)) return true;
    if ((permissions.unlockedRooms ?? []).map(String).includes(space.suiteNumber)) return true;
  }
  return false;
}

function buildGraph(permissions = {}) {
  const nodes = new Map();
  const edges = new Map();
  const addNode = (node) => {
    nodes.set(node.key, node);
    if (!edges.has(node.key)) edges.set(node.key, []);
    return node;
  };
  const addEdge = (from, to, data) => {
    if (!from || !to || from === to) return;
    const a = nodes.get(from);
    const b = nodes.get(to);
    if (!a || !b) return;
    const distance = Math.hypot(a.x - b.x, a.z - b.z);
    const cost = Number.isFinite(data.cost) ? data.cost : distance + (data.vertical ? 18 : 0);
    edges.get(from)?.push({ to, cost, kind: data.kind ?? 'walk', vertical: Boolean(data.vertical), point: data.point ?? null, label: data.label ?? null });
    edges.get(to)?.push({ to: from, cost, kind: data.kind ?? 'walk', vertical: Boolean(data.vertical), point: data.point ?? null, label: data.label ?? null });
  };
  const walkKey = (level, spaceId) => `walk:${level}:${spaceId}`;
  const coreKey = (level, coreId) => `core:${level}:${coreId}`;
  const stairKey = (level) => `stair:${level}`;

  for (const floor of FLOOR_CACHE) {
    for (const space of floor.spaces) {
      const centre = rectCentre(space.rect);
      addNode({
        key: walkKey(floor.level, space.spaceId),
        kind: 'space',
        floor: floor.level,
        spaceId: space.spaceId,
        space,
        x: centre.x,
        z: centre.z,
      });
    }
  }

  // Same-floor walkable connections: overlap, shared wall opening, documented
  // door, or a short gap between two public rooms on the same plate.
  for (const floor of FLOOR_CACHE) {
    const spaces = floor.spaces;
    for (let i = 0; i < spaces.length; i += 1) {
      for (let j = i + 1; j < spaces.length; j += 1) {
        const a = spaces[i];
        const b = spaces[j];
        if (a.kind === 'service' && b.kind === 'service') continue;
        const keyA = walkKey(floor.level, a.spaceId);
        const keyB = walkKey(floor.level, b.spaceId);
        const overlap = intersectionRect(a.rect, b.rect);
        if (overlap) {
          const point = rectCentre(overlap);
          addEdge(keyA, keyB, { kind: 'walk', point });
          continue;
        }
        const edge = shareEdge(a.rect, b.rect);
        if (edge) {
          addEdge(keyA, keyB, { kind: 'walk', point: edge });
          continue;
        }
        if (a.door) {
          const point = doorPoint(a);
          if (point && pointInRect(point, b.rect, 0.45)) {
            addEdge(keyA, keyB, { kind: 'door', point, label: a.name });
            continue;
          }
        }
        if (b.door) {
          const point = doorPoint(b);
          if (point && pointInRect(point, a.rect, 0.45)) {
            addEdge(keyA, keyB, { kind: 'door', point, label: b.name });
            continue;
          }
        }
        // Open-plan public plates (lobby, casino, rooftop) have large rooms
        // that do not always share an exact edge. A 2.4 m connector keeps the
        // graph connected without crossing a suite or service wall.
        // Public storeys are open-plan plates; residential galleries are not,
        // so their suites may only be entered through a real door or shared
        // wall. Service rooms are never bridged.
        const openPlanGap = floor.use === 'residential' ? 2.4 : 5.0;
        if (
          distanceBetweenRects(a.rect, b.rect) <= openPlanGap &&
          a.kind !== 'service' &&
          b.kind !== 'service' &&
          (a.kind === 'circulation' || b.kind === 'circulation')
        ) {
          const points = nearestPoints(a.rect, b.rect);
          const point = { x: (points.a.x + points.b.x) / 2, z: (points.a.z + points.b.z) / 2 };
          addEdge(keyA, keyB, { kind: 'walk', point });
        }
      }
    }
  }

  // Vertical cores. A core node sits on every served level and links to the
  // rooms that physically contain or touch it.
  for (const core of Object.values(CORES)) {
    // The routing graph follows the declared service range, so the approved
    // Floor 1 banks reach every floor they serve even before those floors'
    // own geometry is delivered.
    const levels = [...(core.serviceLevels ?? core.serves)].sort((a, b) => a - b);
    for (const level of levels) {
      const floor = FLOOR_BY_LEVEL.get(level);
      if (!floor) continue;
      const key = coreKey(level, core.id);
      const centre = rectCentre(core);
      addNode({ key, kind: 'core', floor: level, coreId: core.id, core, x: centre.x, z: centre.z });
      let attached = false;
      for (const space of floor.spaces) {
        const overlap = intersectionRect(core, space.rect);
        const distance = distanceBetweenRects(core, space.rect);
        if (!overlap && distance > 0.9) continue;
        const point = overlap ? rectCentre(overlap) : rectCentre(space.rect);
        addEdge(key, walkKey(level, space.spaceId), {
          kind: core.kind === 'elevator' ? 'elevator' : 'stair',
          point,
          label: core.name,
        });
        attached = true;
      }
      if (!attached) {
        const nearest = nearestSpace(floor.spaces, centre, (space) => space.kind !== 'service');
        if (nearest) {
          addEdge(key, walkKey(level, nearest.spaceId), {
            kind: core.kind === 'elevator' ? 'elevator' : 'stair',
            point: centre,
            label: core.name,
          });
        }
      }
    }
    for (let i = 0; i < levels.length; i += 1) {
      for (let j = i + 1; j < levels.length; j += 1) {
        const from = levels[i];
        const to = levels[j];
        if (!nodes.has(coreKey(from, core.id)) || !nodes.has(coreKey(to, core.id))) continue;
        addEdge(coreKey(from, core.id), coreKey(to, core.id), {
          kind: core.kind === 'elevator' ? 'elevator' : 'stair',
          vertical: true,
          cost: 10 + Math.abs(to - from) * 4,
          label: `${core.name} · Level ${from} ↔ ${to}`,
        });
      }
    }
  }

  // Playable stair landings, so the graph follows the flights the game uses and
  // not only the drawn stair cores.
  for (const level of LEVELS.map((entry) => entry.number)) {
    const points = stairLandingFor(level);
    if (!points) continue;
    const key = stairKey(level);
    addNode({ key, kind: 'stair', floor: level, x: points.x, z: points.z, point: points });
    const floor = FLOOR_BY_LEVEL.get(level);
    const nearest = floor ? nearestSpace(floor.spaces, points, (space) => space.kind !== 'service') : null;
    if (nearest) addEdge(key, walkKey(level, nearest.spaceId), { kind: 'stair', point: points });
  }
  // The stairwell is a continuous chain from the lobby to the rooftop. Add
  // every adjacent pair so an 8 → 9 flight exists even though the hotel stair
  // data describes the landing per location rather than per storey.
  const levelOrder = LEVELS.map((entry) => entry.number).sort((a, b) => a - b);
  for (let index = 0; index < levelOrder.length - 1; index += 1) {
    const level = levelOrder[index];
    if (!nodes.has(stairKey(level)) || !nodes.has(stairKey(level + 1))) continue;
    addEdge(stairKey(level), stairKey(level + 1), {
      kind: 'stair',
      vertical: true,
      cost: 13,
      label: `Stairs · Level ${level} → Level ${level + 1}`,
    });
  }
  for (const [location, points] of Object.entries(STAIR_POINTS)) {
    for (const point of points) {
      const destination = stairDestination(location, stairFloorForLocation(location), point.direction);
      if (!destination) continue;
      const fromLevel = levelForStairLocation(location);
      const toLevel = destination.floor;
      if (!fromLevel || !nodes.has(stairKey(fromLevel)) || !nodes.has(stairKey(toLevel))) continue;
      if (fromLevel === toLevel) continue;
      addEdge(stairKey(fromLevel), stairKey(toLevel), {
        kind: 'stair',
        vertical: true,
        cost: 9 + Math.abs(toLevel - fromLevel) * 5,
        label: `Stairs · Level ${fromLevel} → Level ${toLevel}`,
      });
    }
  }

  // Wing access doors. The access point is the real doorway on the main plate,
  // so a route leaves a detached annex through documented geometry only.
  for (const floor of FLOOR_CACHE) {
    for (const wing of floor.wings) {
      const access = wing.access?.at;
      if (!access) continue;
      const wingSpaces = floor.spaces.filter((space) => pointInRect(rectCentre(space.rect), wing.plate));
      const entry = wingSpaces.find((space) => space.kind === 'circulation') ?? wingSpaces[0];
      const main = nearestSpace(
        floor.spaces.filter((space) => !pointInRect(rectCentre(space.rect), wing.plate)),
        access,
        (space) => space.kind !== 'service'
      );
      if (!entry || !main) continue;
      const doorId = wing.access.doorId;
      const doorSpace = floor.spaces.find((space) => doorId.endsWith(space.spaceId.replace('lobby-', '').replace('-door', '')));
      addEdge(walkKey(floor.level, entry.spaceId), walkKey(floor.level, main.spaceId), {
        kind: 'door',
        point: { x: access.x, z: access.z },
        label: wing.name,
      });
      if (doorSpace) {
        addEdge(walkKey(floor.level, doorSpace.spaceId), walkKey(floor.level, main.spaceId), {
          kind: 'door',
          point: { x: access.x, z: access.z },
          label: wing.name,
        });
      }
    }
  }

  // Lobby amenity doors that lead to another level (the casino entrance).
  const lobby = FLOOR_BY_LEVEL.get(1);
  const casino = FLOOR_BY_LEVEL.get(2);
  if (lobby && casino) {
    const doorSpace = lobby.spaces.find((space) => space.spaceId === 'lobby-casino-door');
    const entry = casino.spaces.find((space) => space.spaceId === 'casino-entry');
    if (doorSpace && entry) {
      addEdge(walkKey(1, doorSpace.spaceId), walkKey(2, entry.spaceId), {
        kind: 'door',
        vertical: true,
        cost: 14,
        point: { x: 23, z: -11 },
        label: 'Casino entrance',
      });
    }
  }

  return {
    nodes,
    edges,
    walkKey,
    coreKey,
    stairKey,
    isAllowed: (node) => {
      if (node.kind !== 'space') return true;
      return permissionAllows(node.space, permissions);
    },
  };
}

function stairFloorForLocation(location) {
  if (location === 'hallway') return 3;
  if (location === 'casino') return 2;
  if (location === 'rooftop') return 9;
  return 1;
}

function levelForStairLocation(location) {
  if (location === 'hallway') return 3;
  if (location === 'casino') return 2;
  if (location === 'rooftop') return 9;
  return 1;
}

function stairLandingFor(level) {
  if (level === 1) return STAIR_POINTS.lobby?.[0] ?? null;
  // L2 has no stairwell; its vertical link is the two atrium lift banks.
  if (level === 2) return null;
  if (level >= 3 && level <= 8) return STAIR_POINTS.hallway?.[0] ?? null;
  if (level === 9) return STAIR_POINTS.rooftop?.[0] ?? null;
  return null;
}

function dijkstra(graph, startKey, goalKey) {
  if (!graph.nodes.has(startKey) || !graph.nodes.has(goalKey)) {
    return { ok: false, reason: 'unreachable' };
  }
  const distances = new Map([[startKey, 0]]);
  const previous = new Map();
  const visited = new Set();
  const queue = [{ key: startKey, distance: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.distance - b.distance);
    const current = queue.shift();
    if (!current || visited.has(current.key)) continue;
    if (current.key === goalKey) {
      const path = [];
      let cursor = goalKey;
      while (cursor) {
        path.push(cursor);
        cursor = previous.get(cursor);
      }
      path.reverse();
      return { ok: true, path, distance: distances.get(goalKey) ?? 0 };
    }
    visited.add(current.key);
    for (const edge of graph.edges.get(current.key) ?? []) {
      if (visited.has(edge.to)) continue;
      const target = graph.nodes.get(edge.to);
      if (!target || !graph.isAllowed(target)) continue;
      const nextDistance = current.distance + edge.cost;
      if (nextDistance >= (distances.get(edge.to) ?? Infinity)) continue;
      distances.set(edge.to, nextDistance);
      previous.set(edge.to, current.key);
      queue.push({ key: edge.to, distance: nextDistance });
    }
  }
  return { ok: false, reason: 'unreachable' };
}

function findStartNode(graph, floor, point) {
  const floorNode = FLOOR_BY_LEVEL.get(floor);
  if (!floorNode) return null;
  let best = null;
  let bestDistance = Infinity;
  for (const space of floorNode.spaces) {
    if (!graph.isAllowed(graph.nodes.get(graph.walkKey(floor, space.spaceId)))) continue;
    const centre = rectCentre(space.rect);
    const distance = pointInRect(point, space.rect)
      ? 0
      : Math.hypot(centre.x - point.x, centre.z - point.z);
    if (distance < bestDistance) {
      best = graph.walkKey(floor, space.spaceId);
      bestDistance = distance;
    }
  }
  return best;
}

function anchorNodeForScene(graph, scene) {
  if (!scene || !scene.level) return null;
  if (scene.kind === 'suite' && scene.suiteNumber) {
    return graph.walkKey(scene.level, `suite-${scene.suiteNumber}`);
  }
  const floor = FLOOR_BY_LEVEL.get(scene.level);
  if (!floor) return null;
  if (scene.anchorSpaceId) {
    const key = graph.walkKey(scene.level, scene.anchorSpaceId);
    if (graph.nodes.has(key)) return key;
  }
  const centre = rectCentre(scene.plate);
  return findStartNode(graph, scene.level, centre);
}

function resolveTarget(targetId) {
  const value = String(targetId ?? '');
  const suiteMatch = /(?:^|\/)suite:(\d{3})$/.exec(value);
  if (suiteMatch) {
    const suite = mapSuite(suiteMatch[1]);
    if (!suite) return null;
    return {
      kind: 'suite',
      suite,
      level: suite.level,
      spaceId: suite.spaceId,
      name: `Suite ${suite.number}`,
      access: MAP_ACCESS.private,
      point: suite.door ? { x: suite.door.x, z: suite.door.z } : null,
    };
  }
  const location = mapLocationById(value);
  if (!location) return null;
  const floor = FLOOR_BY_LEVEL.get(location.level);
  const space = floor?.spaces.find((entry) => entry.id === location.spaceId) ?? null;
  if (!space) {
    return {
      kind: location.kind,
      level: location.level,
      spaceId: null,
      name: location.name,
      access: MAP_ACCESS.public,
      point: location.point ?? (floor ? rectCentre(floor.plate) : null),
    };
  }
  return {
    kind: location.kind,
    level: location.level,
    spaceId: space.spaceId,
    name: location.name,
    access: space.access,
    suiteNumber: space.suiteNumber,
    point: rectCentre(space.rect),
  };
}

/**
 * Plan a route through the real building.
 *
 * `from` is `{ location, floor, room, pose }` from the live game.
 * Permissions: `{ suiteNumber, guestRoomNumber, allowedSuites, unlockedRooms, staff }`.
 * A private destination is reported as denied with its floor and door so the
 * map can explain why; no route is generated through the locked door.
 */
export function planMapRoute({ from, targetId, permissions = {} }) {
  const scene = mapSceneForLocation(from?.location, { floor: from?.floor, room: from?.room });
  if (!scene) return { ok: false, reason: 'no_scene', pointsByLevel: {}, steps: [], floors: [] };
  const target = resolveTarget(targetId);
  if (!target) return { ok: false, reason: 'not_found', pointsByLevel: {}, steps: [], floors: [] };

  const graph = buildGraph(permissions);
  const startPoint = scenePoint(scene, from?.pose ?? { x: 0, z: 0 });
  const startKey = anchorNodeForScene(graph, scene);
  if (!startKey) return { ok: false, reason: 'no_start', target, pointsByLevel: {}, steps: [], floors: [] };

  const allowed = target.kind === 'suite'
    ? permissionAllows({ access: MAP_ACCESS.private, suiteNumber: target.suite?.number ?? null }, permissions)
    : target.spaceId
      ? permissionAllows(
          graph.nodes.get(graph.walkKey(target.level, target.spaceId))?.space ?? { access: target.access },
          permissions
        )
      : true;

  if (!allowed) {
    return {
      ok: false,
      reason: target.kind === 'suite' ? 'private' : target.access === MAP_ACCESS.staff ? 'staff_only' : 'forbidden',
      target,
      level: target.level,
      destinationPoint: target.point,
      pointsByLevel: {},
      steps: [],
      floors: [target.level],
      message:
        target.kind === 'suite'
          ? `Suite ${target.suite?.number} is a private residence. Ring the doorbell from the corridor to request access.`
          : 'That area is staff-only.',
    };
  }

  const goalFloor = FLOOR_BY_LEVEL.get(target.level);
  const goalKey = target.spaceId
    ? graph.walkKey(target.level, target.spaceId)
    : goalFloor
      ? findStartNode(graph, target.level, target.point ?? rectCentre(goalFloor.plate))
      : null;
  if (!goalKey) return { ok: false, reason: 'unreachable', target, pointsByLevel: {}, steps: [], floors: [] };

  const search = dijkstra(graph, startKey, goalKey);
  if (!search.ok) {
    return {
      ok: false,
      reason: 'unreachable',
      target,
      level: target.level,
      pointsByLevel: {},
      steps: [],
      floors: [target.level],
      message: 'No walkable route to that destination.',
    };
  }

  const pointsByLevel = {};
  const addPoint = (level, point) => {
    if (level === null || level === undefined || !point) return;
    if (!pointsByLevel[level]) pointsByLevel[level] = [];
    const list = pointsByLevel[level];
    const last = list[list.length - 1];
    if (last && Math.hypot(last.x - point.x, last.z - point.z) < 0.08) return;
    list.push({ x: point.x, z: point.z });
  };
  addPoint(scene.level, startPoint);

  const steps = [{ kind: 'start', level: scene.level, label: 'You are here' }];
  let usesElevator = false;
  let usesStairs = false;
  let currentLevel = scene.level;
  let previousNode = graph.nodes.get(startKey);
  for (let i = 1; i < search.path.length; i += 1) {
    const key = search.path[i];
    const node = graph.nodes.get(key);
    if (!node) continue;
    const edge = (graph.edges.get(search.path[i - 1]) ?? []).find((entry) => entry.to === key);
    if (!edge) continue;
    if (edge.vertical) {
      usesElevator = usesElevator || edge.kind === 'elevator';
      usesStairs = usesStairs || edge.kind === 'stair';
      steps.push({
        kind: edge.kind,
        level: node.floor,
        fromLevel: previousNode?.floor ?? currentLevel,
        toLevel: node.floor,
        label:
          edge.kind === 'elevator'
            ? `Take the elevator to Level ${node.floor}`
            : edge.kind === 'stair'
              ? `Take the stairs to Level ${node.floor}`
              : `Enter Level ${node.floor}`,
      });
      currentLevel = node.floor;
      addPoint(currentLevel, { x: node.x, z: node.z });
    } else {
      if (edge.point) addPoint(currentLevel, edge.point);
      if (node.kind === 'space' && node.space?.suiteNumber && node.space.suiteNumber === target.suite?.number) {
        steps.push({ kind: 'door', level: currentLevel, label: `Enter Suite ${node.space.suiteNumber}` });
      }
      addPoint(currentLevel, { x: node.x, z: node.z });
    }
    previousNode = node;
  }

  if (target.kind === 'suite' && target.level) {
    const door = target.point;
    if (door) addPoint(target.level, door);
    if (target.suite?.spaceId) {
      const suiteSpace = FLOOR_BY_LEVEL.get(target.level)?.spaces.find((space) => space.spaceId === target.suite.spaceId);
      if (suiteSpace) addPoint(target.level, rectCentre(suiteSpace.rect));
    }
    steps.push({ kind: 'arrive', level: target.level, label: `Arrive at Suite ${target.suite?.number}` });
  } else {
    steps.push({ kind: 'arrive', level: target.level, label: `Arrive at ${target.name}` });
  }

  return {
    ok: true,
    reason: null,
    target,
    level: target.level,
    destinationPoint: target.point,
    floorPath: [scene.level, ...steps.map((step) => step.level).filter((level) => Number.isFinite(level))],
    pointsByLevel,
    steps,
    distance: Math.round(search.distance * 10) / 10,
    usesElevator,
    usesStairs,
  };
}

/**
 * Route from one public place to another. Used by tests and the city-facing
 * architecture, where there is no live player pose.
 */
export function planMapRouteBetween(fromLevel, fromSpaceId, targetId, permissions = {}) {
  const floor = FLOOR_BY_LEVEL.get(Number(fromLevel));
  const space = floor?.spaces.find((entry) => entry.spaceId === fromSpaceId);
  if (!floor || !space) return { ok: false, reason: 'no_start', pointsByLevel: {}, steps: [], floors: [] };
  return planMapRoute({
    from: {
      location: locationForLevel(floor.level),
      floor: floor.level,
      room: null,
      pose: rectCentre(space.rect),
    },
    targetId,
    permissions,
  });
}

function locationForLevel(level) {
  if (level === 1) return 'lobby';
  if (level === 2) return 'casino';
  if (level === 9) return 'rooftop';
  return 'hallway';
}

/* ----------------------------------------------------------------------- */
/* Graph diagnostics (used by the acceptance tests)                         */
/* ----------------------------------------------------------------------- */

/** Node keys and neighbour counts for the navigation graph. */
export function mapNavigationGraph(permissions = {}) {
  const graph = buildGraph(permissions);
  return [...graph.nodes.keys()].map((key) => ({
    key,
    node: graph.nodes.get(key),
    neighbours: (graph.edges.get(key) ?? []).map((edge) => ({ to: edge.to, kind: edge.kind, vertical: Boolean(edge.vertical) })),
  }));
}

/**
 * Clip a cross-floor route to the interior the player is standing in.
 *
 * Route points for a suite are floor-plan coordinates once the walk leaves the
 * suite, so drawing them inside the 14 x 14 m suite scene would send the line
 * off the plan. Inside a suite the visible route is the walk from the live pose
 * to the suite door; the rest of the route is drawn on its own floors.
 */
export function sceneRoute(route, scene, fromPoint) {
  if (!route?.ok || !scene || !route.pointsByLevel) return route;
  if (scene.kind !== 'suite') return route;
  if (route.level === scene.level) return route;
  const level = scene.level;
  const points = route.pointsByLevel[level];
  if (!points?.length || !scene.door) return route;
  const start = fromPoint ?? points[0];
  if (!Number.isFinite(start?.x) || !Number.isFinite(start?.z)) return route;
  return {
    ...route,
    pointsByLevel: {
      ...route.pointsByLevel,
      [level]: [
        { x: start.x, z: start.z },
        { x: scene.door.x, z: scene.door.z },
      ],
    },
  };
}

/* ----------------------------------------------------------------------- */
/* Friends                                                                 */
/* ----------------------------------------------------------------------- */

/**
 * Project remote presence into the current map scene.
 *
 * Private suites are never revealed. A player's shared destination is included
 * only when the authority forwarded one (`destination`), which the client sets
 * only while the player has route sharing switched on.
 */
export function mapFriendsForScene(scene, players = [], options = {}) {
  if (!scene || !Array.isArray(players)) return [];
  const friends = [];
  for (const player of players) {
    if (!player || player.location === 'transit') continue;
    const point = friendScenePoint(scene, player, options);
    if (!point) continue;
    friends.push({
      id: player.userId ?? player.connId ?? player.handle,
      handle: player.handle ?? 'Player',
      name: player.name ?? player.handle ?? 'Player',
      x: point.x,
      z: point.z,
      yaw: Number.isFinite(player.yaw) ? player.yaw : 0,
      level: player.floor ?? scene.level,
      sharedDestination: typeof player.destination === 'string' ? player.destination : null,
    });
  }
  return friends;
}

/* ----------------------------------------------------------------------- */
/* Validation                                                              */
/* ----------------------------------------------------------------------- */

/**
 * Structural acceptance checks for the map. Returns problems, empty when the
 * map agrees with the building.
 */
export function validateBuildingMap() {
  const problems = [];
  if (FLOOR_CACHE.length !== MAP_FLOOR_COUNT) {
    problems.push(`expected ${MAP_FLOOR_COUNT} floors, found ${FLOOR_CACHE.length}`);
  }
  for (const level of LEVELS.map((entry) => entry.number)) {
    const floor = FLOOR_BY_LEVEL.get(level);
    if (!floor) {
      problems.push(`floor ${level} is missing`);
      continue;
    }
    if (floor.id !== `${MAP_BUILDING_ID}/floor:${level}`) problems.push(`floor ${level}: unstable id`);
    const ids = new Set();
    for (const space of floor.spaces) {
      if (ids.has(space.id)) problems.push(`${floor.level}: duplicate space id ${space.id}`);
      ids.add(space.id);
      if (space.rect.w <= 0 || space.rect.d <= 0) problems.push(`${space.id}: empty room`);
    }
    if (floor.plates.length === 0) problems.push(`floor ${level}: no plate`);
  }

  const expectedSuites = HOTEL_FLOORS.reduce((sum, floor) => sum + roomsOnFloor(floor), 0);
  if (SUITE_CACHE.length !== expectedSuites) {
    problems.push(`expected ${expectedSuites} suites, found ${SUITE_CACHE.length}`);
  }
  const suiteIds = new Set();
  for (const suite of SUITE_CACHE) {
    if (suiteIds.has(suite.number)) problems.push(`duplicate suite ${suite.number}`);
    suiteIds.add(suite.number);
    if (String(suite.level) !== suite.number[0]) problems.push(`suite ${suite.number} is on the wrong floor`);
    if (!suite.spaceId) problems.push(`suite ${suite.number} has no map entry`);
    if (!suite.door) problems.push(`suite ${suite.number} has no corridor door`);
  }

  const main = CORES['lift-atrium-north'];
  if (!main.serves.includes(0) || !main.serves.includes(1) || !main.serves.includes(2)) {
    problems.push('the atrium lift does not serve the marketplace and public floors');
  }
  // Approved Floor 1: two atrium banks of four cars. Bank A runs the full
  // range Lower Level to Roof; Bank B serves L2 to L9 only.
  const bankA = CORES['lift-bank-a'];
  const bankB = CORES['lift-bank-b'];
  if (!bankA || !bankA.serves.includes(0) || !bankA.serves.includes(ROOFTOP_FLOOR)) {
    problems.push('lift bank A does not serve the Lower Level and the Roof');
  }
  if (!bankB || bankB.serves.includes(0) || bankB.serves.includes(1) || bankB.serves.includes(ROOFTOP_FLOOR)) {
    problems.push('lift bank B must not serve the Lower Level, Floor 1 or the Roof');
  }
  const resident = CORES['lift-bank-a'];
  for (const level of [...HOTEL_FLOORS, ROOFTOP_FLOOR]) {
    if (!resident.serves.includes(level)) problems.push(`the resident lift does not serve level ${level}`);
  }
  for (const floor of FLOOR_CACHE) {
    for (const core of floor.cores) {
      if (!core.serves.includes(floor.level) && !CORES[core.coreId]?.passThrough) {
        problems.push(`${core.coreId} is drawn on level ${floor.level} but does not serve it`);
      }
    }
    const suites = floor.spaces.filter((space) => space.suiteNumber);
    if (floor.use === 'residential' && suites.length !== suiteNumbersOnLevel(floor.level).length) {
      problems.push(`level ${floor.level} draws ${suites.length} suite doors but schedules ${suiteNumbersOnLevel(floor.level).length}`);
    }
  }

  const lobbyToRoof = planMapRouteBetween(1, 'grand-atrium', `floor:${ROOFTOP_FLOOR}`, {});
  if (!lobbyToRoof.ok) problems.push(`no Grand Atrium → rooftop route (${lobbyToRoof.reason})`);
  else if (!lobbyToRoof.usesElevator) problems.push('Grand Atrium → rooftop route uses no lift');

  const privateSuite = planMapRouteBetween(1, 'grand-atrium', `${MAP_BUILDING_ID}/suite:301`, {});
  if (privateSuite.ok) problems.push('a private suite is reachable without permission');
  const ownSuite = planMapRouteBetween(3, `suite-301`, `${MAP_BUILDING_ID}/suite:301`, { suiteNumber: '301' });
  if (!ownSuite.ok) problems.push(`own suite is not reachable (${ownSuite.reason})`);

  for (const query of ['Suite 301', 'Suite 508', 'Reception', 'Dining', 'Casino', 'Rooftop pool', 'Elevators', 'Shop']) {
    const results = searchMapLocations(query);
    if (!results.length) problems.push(`search "${query}" returns nothing`);
  }

  return problems;
}
