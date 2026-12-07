/**
 * Nested interior zones and proximity-audio occlusion.
 *
 * A zone id is a path. `city/hotel/suite/bath` is inside `city/hotel/suite`,
 * which is inside `city/hotel`, which is inside `city`. Entering a child
 * makes that child the visible room. Sound crosses every boundary: each wall
 * lowers the gain and closes a low-pass. Distance still matters.
 *
 * YouTube and other media that can only change volume should multiply their
 * volume by `gain`. Voice chat should also set a low-pass to `lowpassHz`.
 *
 *   const { gain, lowpassHz } = getAudioOcclusion(listenerZone, sourceZone, metres);
 *   video.volume = baseVolume * gain;
 *   filter.frequency.value = lowpassHz;
 */

/** Personal suite bathroom from the #67 layout (south-east corner of the 14 m room). */
export const SUITE_BATH_ZONE = Object.freeze({
  id: 'city/hotel/suite/bath',
  parent: 'city/hotel/suite',
  minX: 3.25,
  maxX: 6.85,
  minZ: -6.72,
  maxZ: -3.15,
  ceiling: 2.35,
});

export const SUITE_ZONE = 'city/hotel/suite';

/**
 * @param {string | null | undefined} location
 * @param {string | null | undefined} [nested]
 */
export function zoneForLocation(location, nested) {
  const nest = nested === 'bath' ? '/bath' : '';
  switch (location) {
    case 'room':
    case 'resident_room':
      return `city/hotel/suite${nest}`;
    case 'lobby':
      return `city/hotel/lobby${nest}`;
    case 'casino':
      return 'city/hotel/casino';
    case 'marketplace':
      return 'city/hotel/marketplace';
    case 'food_court':
      return 'city/hotel/food-court';
    case 'restrooms':
      return 'city/hotel/restrooms';
    case 'offices':
      return 'city/hotel/offices';
    case 'boutique':
      return 'city/hotel/boutique';
    case 'hallway':
      return 'city/hotel/hall';
    case 'airport':
      return `city/airport${nest}`;
    case 'clothing_store':
      return `city/store${nest}`;
    case 'rooftop':
      return 'city/hotel/rooftop';
    case 'resort-wing':
      return 'city/hotel/resort-wing';
    case 'entertainment-wing':
      return 'city/hotel/entertainment-wing';
    case 'world':
      return 'city';
    default:
      return 'city';
  }
}

/** @param {string | null | undefined} zone */
export function zoneParts(zone) {
  return String(zone || 'city')
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Walls between two zones: steps up to the common ancestor plus steps down.
 * The same zone is 0. A bathroom heard from its suite is 1.
 * @param {string | null | undefined} listenerZone
 * @param {string | null | undefined} sourceZone
 */
export function boundariesBetween(listenerZone, sourceZone) {
  const a = zoneParts(listenerZone);
  const b = zoneParts(sourceZone);
  let shared = 0;
  while (shared < a.length && shared < b.length && a[shared] === b[shared]) shared += 1;
  return a.length - shared + (b.length - shared);
}

/**
 * @param {string | null | undefined} listenerZone
 * @param {string | null | undefined} sourceZone
 * @param {number} distance metres. Use a stand-in (about 6 m per wall) when the
 *   two poses are not in the same coordinate space.
 * @returns {{ gain: number, lowpassHz: number, walls: number }}
 */
export function getAudioOcclusion(listenerZone, sourceZone, distance) {
  const walls = boundariesBetween(listenerZone, sourceZone);
  const dist = Math.max(0, Number.isFinite(distance) ? distance : 0);
  const distanceGain = 1 / (1 + dist * 0.08);
  const wallGain = 0.55 ** walls;
  const gain = Math.max(0, Math.min(1, distanceGain * wallGain));
  const lowpassHz =
    walls === 0 ? 16000 : Math.max(280, 5200 / 1.7 ** (walls - 1) / (1 + dist * 0.012));
  return { gain, lowpassHz, walls };
}

/**
 * Pick the zone the player is standing in.
 *
 * A child is entered only once the player is clearly inside its floor (past
 * the doorway). They stay in that child until they step back through the
 * opening, so the camera does not flicker on the threshold.
 *
 * @param {string | null | undefined} currentId
 * @param {number} x
 * @param {number} z
 * @param {Array<{ id: string, parent?: string, minX: number, maxX: number, minZ: number, maxZ: number }>} zones
 * @param {string} fallbackId zone used when the player is in the parent room
 */
export function resolveInteriorZone(currentId, x, z, zones, fallbackId) {
  const current = zones.find((zone) => zone.id === currentId);
  if (current && contains(current, x, z, 0.12)) {
    const child = deepestChild(current.id, x, z, zones, 0.32);
    return child ? child.id : current.id;
  }
  const entered = deepestContaining(x, z, zones, 0.32);
  return entered ? entered.id : fallbackId;
}

function contains(zone, x, z, slack) {
  return (
    x >= zone.minX - slack &&
    x <= zone.maxX + slack &&
    z >= zone.minZ - slack &&
    z <= zone.maxZ + slack
  );
}

function insideInset(zone, x, z, inset) {
  return (
    x >= zone.minX + inset &&
    x <= zone.maxX - inset &&
    z >= zone.minZ + inset &&
    z <= zone.maxZ - inset
  );
}

function deepestChild(parentId, x, z, zones, inset) {
  const children = zones.filter((zone) => zone.parent === parentId && insideInset(zone, x, z, inset));
  if (children.length === 0) return null;
  children.sort((a, b) => zoneParts(b.id).length - zoneParts(a.id).length);
  const nested = deepestChild(children[0].id, x, z, zones, inset);
  return nested ?? children[0];
}

function deepestContaining(x, z, zones, inset) {
  const hits = zones.filter((zone) => insideInset(zone, x, z, inset));
  if (hits.length === 0) return null;
  hits.sort((a, b) => zoneParts(b.id).length - zoneParts(a.id).length);
  return hits[0];
}

/** Camera orbit limits for one interior, in that room's local space. */
export function interiorCameraFor(zone) {
  const halfX = (zone.maxX - zone.minX) / 2;
  const halfZ = (zone.maxZ - zone.minZ) / 2;
  return {
    originX: (zone.minX + zone.maxX) / 2,
    originZ: (zone.minZ + zone.maxZ) / 2,
    halfX,
    halfZ,
    maxDistance: Math.max(3.2, Math.min(halfX, halfZ) * 2.4),
    maxHeight: Math.max(1.6, (zone.ceiling ?? 2.4) - 0.25),
  };
}
