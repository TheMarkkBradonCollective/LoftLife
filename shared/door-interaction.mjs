/**
 * Door interaction domain: accessible approach points, transition targets and
 * permission-safe offline fallbacks.
 *
 * The visual door (doorRig), its collision (walkability predicates) and its
 * interaction zone (this module) are deliberately separate. An approach point
 * is never hardcoded: it is sampled around the leaf's real world centre against
 * the *live* walkability predicate, so furniture, wall piers and closed leaves
 * can never make a door unusable.
 *
 * Used by the renderer for tap-to-walk, by the server for coarse range checks,
 * and by the regression suite with the production builders' coordinates.
 */
import {
  hallwaySlotForRoom,
  hallwayDoorStandPoint,
  lobbyDoorStandPoint,
  lobbyEastDoorZ,
  restroomStandPoint,
  LOBBY_RESTROOM_DOOR_Z,
  suiteDoorRoomStandPoint,
  doorLeafCenter,
} from './hotel-door-geometry.mjs';

/** Character body radius used by every interior collision predicate. */
export const CHARACTER_RADIUS = 0.28;
/** Sampling band for a standing position, measured from the leaf centre. */
export const APPROACH_RING = Object.freeze({ min: 0.55, preferred: 0.95, max: 1.75 });

/**
 * The coarse prompt/server standing point for a door in a given space.
 * These are derived from generated geometry (shared/hotel-door-geometry.mjs).
 *
 * @param {string} doorId
 * @param {'hallway'|'room'|'resident_room'|'lobby'} location
 * @param {{ roomNumber?: string }} [context]
 * @returns {{ x: number, z: number } | null}
 */
export function doorStandPoint(doorId, location, context = {}) {
  const id = String(doorId ?? '');
  if (location === 'hallway') {
    if (id.startsWith('suite-entry:')) {
      const room = id.slice('suite-entry:'.length);
      return hallwayDoorStandPoint(hallwaySlotForRoom(room));
    }
    if (id.startsWith('hallway:housekeeping:')) {
      return hallwayDoorStandPoint({ side: 'end', x: 11.96, z: 0 });
    }
    return null;
  }
  if (location === 'room' || location === 'resident_room') {
    if (id.startsWith('suite-entry:')) return suiteDoorRoomStandPoint();
    // The ensuite doorway sits in the z = -3.15 wall; the player stands in the
    // suite at z = -2.2, which is exactly where `roomBuilder` puts the leaf's
    // interaction point. Must match `doorLeafCenter` and the built geometry.
    if (id.startsWith('suite-bath:')) return { x: 5.05, z: -2.2 };
    return null;
  }
  if (location === 'lobby') {
    if (id === 'lobby:restrooms') return restroomStandPoint(LOBBY_RESTROOM_DOOR_Z);
    const z = lobbyEastDoorZ(id);
    return z === null ? null : lobbyDoorStandPoint(z);
  }
  return null;
}

/**
 * Collision-aware standing position for tapping a door.
 *
 * Samples rings around the leaf centre and keeps the reachable point nearest to
 * the player, within the door's own interaction range. Two properties matter:
 *   - it is walkable for a body of `radius` (the same predicate movement uses);
 *   - it is on the player's side, because a point beyond the wall is farther.
 *
 * @param {{
 *   doorId: string,
 *   player: { x: number, z: number },
 *   isWalkable: (x: number, z: number) => boolean,
 *   center?: { x: number, z: number } | null,
 *   radius?: number,
 *   range?: number
 * }} input
 * @returns {{ x: number, z: number, distance: number } | null}
 */
export function resolveDoorApproach(input) {
  const {
    doorId,
    player,
    isWalkable,
    center = null,
    range = 3.0,
  } = input;
  if (!player || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return null;
  if (typeof isWalkable !== 'function') return null;
  const leaf = center ?? doorLeafCenter(doorId);
  if (!leaf) return null;
  const limit = Math.max(APPROACH_RING.min, Math.min(range, APPROACH_RING.max));

  let best = null;
  let bestDistance = Infinity;
  const radii = [];
  for (let r = APPROACH_RING.preferred; r <= limit + 0.001; r += 0.12) radii.push(r);
  for (let r = APPROACH_RING.preferred - 0.12; r >= APPROACH_RING.min - 0.001; r -= 0.12) radii.push(r);

  for (const radius of radii) {
    // 24 samples per ring keeps this cheap enough to run inside a tap handler.
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const x = leaf.x + Math.cos(angle) * radius;
      const z = leaf.z + Math.sin(angle) * radius;
      let ok = false;
      try {
        ok = Boolean(isWalkable(x, z));
      } catch {
        ok = false;
      }
      if (!ok) continue;
      const distance = Math.hypot(x - player.x, z - player.z);
      if (distance < bestDistance) {
        best = { x, z, distance };
        bestDistance = distance;
      }
    }
    // A nearer ring always wins over a farther one unless nothing was walkable.
    if (best && radius >= APPROACH_RING.preferred) break;
  }
  return best;
}

/**
 * Where a door leads, if anywhere. Null means "this door only opens a space"
 * (bathroom, spa, restroom) rather than moving the player between interiors.
 *
 * @param {string} doorId
 * @param {'world'|'lobby'|'hallway'|'room'|'resident_room'|'casino'|'rooftop'|'food_court'|'restrooms'|'offices'|'resort-wing'|'entertainment-wing'|'boutique'|'airport'|'clothing_store'} location
 * @returns {{ location: string, roomNumber?: string } | null}
 */
export function doorTransitionTarget(doorId, location) {
  const id = String(doorId ?? '');
  if (location === 'room' || location === 'resident_room') {
    if (id.startsWith('suite-entry:')) return { location: 'hallway' };
    return null;
  }
  if (location === 'hallway') {
    if (id.startsWith('suite-entry:')) {
      return { location: 'room', roomNumber: id.slice('suite-entry:'.length) };
    }
    return null;
  }
  if (location === 'lobby') {
    if (id === 'lobby:casino') return { location: 'casino' };
    if (id === 'lobby:food-court') return { location: 'food_court' };
    if (id === 'lobby:boutique') return { location: 'boutique' };
    if (id === 'lobby:offices') return { location: 'offices' };
    if (id === 'lobby:restrooms') return { location: 'restrooms' };
    if (id === 'lobby:resort-wing') return { location: 'resort-wing' };
    if (id === 'casino:entertainment-wing') return { location: 'entertainment-wing' };
    return null;
  }
  return null;
}

/**
 * Doors whose state may be resolved locally (without the multiplayer socket).
 *
 * Only the player's own space and the public lobby qualify: a suite owned by
 * someone else always needs the authority's record so ownership and locks are
 * never guessed on the client. This is what keeps room exit working while the
 * connection is reconnecting without weakening another resident's permissions.
 *
 * @param {string} doorId
 * @param {{ location: string, roomNumber?: string | null, activeRoomNumber?: string | null }} context
 */
export function localDoorFallbackAllowed(doorId, context) {
  const id = String(doorId ?? '');
  if (id.startsWith('lobby:')) return context.location === 'lobby';
  const current = String(context.activeRoomNumber ?? context.roomNumber ?? '');
  if (id.startsWith('suite-entry:') || id.startsWith('suite-bath:')) {
    const room = id.slice(id.indexOf(':') + 1);
    return Boolean(current) && room === current;
  }
  return false;
}

/**
 * Merge a locally applied (optimistic) record over the authoritative one.
 * The authority always wins once it has caught up: a server revision at least
 * as new as the local one replaces it, so an offline open cannot survive a
 * server-side lock that lands later.
 *
 * @template {{ revision?: number }} T
 * @param {T | null | undefined} server
 * @param {T | null | undefined} local
 * @returns {T | null}
 */
export function mergeDoorRecord(server, local) {
  if (!local) return server ?? null;
  if (!server) return local;
  const serverRevision = Number(server.revision ?? 0);
  const localRevision = Number(local.revision ?? 0);
  return serverRevision >= localRevision ? server : local;
}

/**
 * Whether a tap should start a transition now. Repeated taps inside the guard
 * window are ignored so one door cannot fire two location changes.
 *
 * @param {number} lastAt
 * @param {number} now
 * @param {number} [windowMs]
 */
export function transitionAllowed(lastAt, now, windowMs = 700) {
  if (!Number.isFinite(lastAt) || lastAt <= 0) return true;
  return now - lastAt >= windowMs;
}
