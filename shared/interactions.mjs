/**
 * LoftLife universal interaction domain.
 *
 * One module owns what it means to interact with something: how far away a
 * player may be, whether the avatar has to walk first, what animation plays,
 * how an approach point is chosen against live collision, and which individual
 * seat another player already occupies.
 *
 * The renderer never invents its own ranges or approach maths for a new object
 * type. It registers a target here, asks this module whether the interaction is
 * available, and runs the shared movement pipeline. The gateway and the tests
 * import the same rules, so a seat that is taken for one player is taken for
 * everyone, and a click can never ask the body to stand inside furniture.
 *
 * A target is deliberately plain data:
 *
 *   {
 *     id, kind, label, location,
 *     position: { x, z },            // the object itself (leaf, seat, counter)
 *     approach?: { x, z },           // preferred standing point, if known
 *     range?, animation?, facingYaw?,
 *     seat?: { seatPos: {x,y,z}, approachPos, facingYaw },
 *     permissions?: { locked?, allowed? },
 *   }
 */

/**
 * Interaction kinds and their physical rules.
 *
 * `walkFirst` objects are always approached before they fire; `occupancy`
 * marks objects only one player may hold at a time. Adding a future object type
 * means adding a row here, not a new control scheme.
 */
export const INTERACTION_KINDS = Object.freeze({
  door: Object.freeze({ range: 3.0, walkFirst: true, animation: 'idle', occupancy: null }),
  seat: Object.freeze({ range: 2.0, walkFirst: true, animation: 'sit', occupancy: 'individual' }),
  bed: Object.freeze({ range: 2.2, walkFirst: true, animation: 'lie', occupancy: 'individual' }),
  elevator: Object.freeze({ range: 2.0, walkFirst: true, animation: 'idle', occupancy: null }),
  portal: Object.freeze({ range: 2.2, walkFirst: true, animation: 'idle', occupancy: null }),
  npc: Object.freeze({ range: 2.4, walkFirst: true, animation: 'wave', occupancy: null }),
  anchor: Object.freeze({ range: 2.6, walkFirst: true, animation: 'idle', occupancy: null }),
  media: Object.freeze({ range: 2.2, walkFirst: true, animation: 'idle', occupancy: null }),
  transit: Object.freeze({ range: 2.4, walkFirst: false, animation: 'idle', occupancy: null }),
});

/** Fallback range for an object type this build does not know yet. */
export const DEFAULT_INTERACTION_RANGE = 2.6;

/** A player counts as occupying a seat only when sitting on it, not standing by. */
export const SEAT_OCCUPANCY_RADIUS = 0.6;

/** Approach sampling band around a target centre, in metres. */
export const APPROACH_RING = Object.freeze({ min: 0.5, preferred: 0.85, max: 1.8 });

/** How close the body must be before an approach counts as complete. */
export const ARRIVAL_RADIUS = 0.55;

/** @typedef {'door'|'seat'|'bed'|'elevator'|'portal'|'npc'|'anchor'|'media'|'transit'} InteractionKind */
/** @typedef {{ x: number, z: number }} Point2 */
/** @typedef {{ x: number, y: number, z: number }} Point3 */

/**
 * @param {string} kind
 * @returns {{ range: number, walkFirst: boolean, animation: string, occupancy: string|null }}
 */
export function interactionKind(kind) {
  return INTERACTION_KINDS[kind] ?? {
    range: DEFAULT_INTERACTION_RANGE,
    walkFirst: true,
    animation: 'idle',
    occupancy: null,
  };
}

/** Interaction range for a kind, unless the target overrides it. */
export function interactionRange(kind, override) {
  return Number.isFinite(override) && Number(override) > 0
    ? Number(override)
    : interactionKind(kind).range;
}

/** Pose the avatar holds while using an object of this kind. */
export function interactionAnimation(kind) {
  return interactionKind(kind).animation;
}

/** True when an object of this kind may be held by one player at a time. */
export function isOccupiable(kind) {
  return interactionKind(kind).occupancy === 'individual';
}

/**
 * Stable occupancy slot id. Two spaces with identical local coordinates (every
 * hotel suite shares one room geometry) must never share a seat.
 *
 * @param {string} spaceId
 * @param {string} seatId
 */
export function seatKey(spaceId, seatId) {
  return `${spaceId || 'space'}::${seatId}`;
}

/** Hotel suites are addressed as `room`/`resident_room` but share coordinates. */
export function normalizeLocation(location) {
  return location === 'resident_room' ? 'room' : String(location ?? '');
}

/** Animation for a seating target: beds lie down, everything else sits. */
export function seatAnimation(kind) {
  return kind === 'bed' ? 'lie' : 'sit';
}

/**
 * Normalise a registered target. Unknown fields are ignored, and missing
 * coordinates make the target unusable rather than silently NaN.
 *
 * @param {Record<string, any>} entry
 * @returns {Record<string, any>}
 */
export function normalizeInteraction(entry) {
  const kind = String(entry?.kind ?? 'anchor');
  const position = entry?.position ?? entry?.seat?.seatPos ?? entry?.seatPos ?? null;
  const approach = entry?.approach ?? entry?.seat?.approachPos ?? entry?.approachPos ?? null;
  return {
    id: String(entry?.id ?? ''),
    kind,
    label: String(entry?.label ?? ''),
    location: entry?.location ?? null,
    position:
      position && Number.isFinite(position.x) && Number.isFinite(position.z)
        ? { x: Number(position.x), z: Number(position.z), y: Number(position.y ?? 0) }
        : null,
    approach:
      approach && Number.isFinite(approach.x) && Number.isFinite(approach.z)
        ? { x: Number(approach.x), z: Number(approach.z) }
        : null,
    range: interactionRange(kind, entry?.range),
    animation: entry?.animation ?? interactionAnimation(kind),
    facingYaw: Number.isFinite(entry?.facingYaw) ? Number(entry.facingYaw) : 0,
    seat: entry?.seat ?? null,
    permissions: entry?.permissions ?? null,
    data: entry?.data ?? null,
  };
}

/**
 * One registry per space. The renderer rebuilds it from live geometry, the
 * tests seed it directly. The registry is the only lookup path for "what did I
 * just click" and "what is in reach of E".
 *
 * @param {Array<Record<string, any>>} [entries]
 */
export function createInteractionRegistry(entries = []) {
  const byId = new Map();
  const add = (entry) => {
    const normalized = normalizeInteraction(entry);
    if (!normalized.id) return null;
    byId.set(normalized.id, normalized);
    return normalized;
  };
  for (const entry of entries) add(entry);

  return {
    add,
    remove(id) {
      return byId.delete(String(id));
    },
    clear() {
      byId.clear();
    },
    get(id) {
      return byId.get(String(id)) ?? null;
    },
    has(id) {
      return byId.has(String(id));
    },
    all() {
      return [...byId.values()];
    },
    get size() {
      return byId.size;
    },
    /**
     * Nearest registered target to a world point. Doors and seats can overlap
     * visually, so callers may restrict by kind and pass a hard radius.
     */
    nearest(point, options = {}) {
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return null;
      const maxDistance = Number.isFinite(options.maxDistance)
        ? Number(options.maxDistance)
        : Infinity;
      const kind = options.kind ?? null;
      let best = null;
      let bestDistance = Infinity;
      for (const entry of byId.values()) {
        if (!entry.position) continue;
        if (kind && entry.kind !== kind) continue;
        if (options.location && entry.location && entry.location !== options.location) continue;
        if (options.filter && options.filter(entry) !== true) continue;
        const distance = Math.hypot(entry.position.x - point.x, entry.position.z - point.z);
        if (distance > maxDistance || distance >= bestDistance) continue;
        best = entry;
        bestDistance = distance;
      }
      return best ? { target: best, distance: bestDistance } : null;
    },
  };
}

/**
 * Two players share a space when their location matches and, inside the hotel,
 * their suite number matches. Older clients do not report `room`; they fall
 * back to proximity so multiplayer seating still works during a rollout.
 */
export function sharesSpace(
  player,
  { location, room = null } = {}
) {
  if (!player) return false;
  if (normalizeLocation(player.location) !== normalizeLocation(location)) return false;
  if (normalizeLocation(location) !== 'room') return true;
  if (!room) return true;
  if (player.room === undefined || player.room === null || player.room === '') return true;
  return String(player.room) === String(room);
}

/**
 * Occupancy map for a set of seats, derived from authoritative player poses.
 *
 * The renderer passes its own avatar as a player entry too, so the same rule
 * covers "I am already sitting here". `selfId` excludes the local player: the
 * seat they are leaving must never read as taken by themselves.
 *
 * @param {Array<Record<string, any>>} seats
 * @param {Array<{ id?: string, connId?: string, userId?: string, x: number, z: number, location?: string, room?: string|null }>} players
 * @param {{ spaceId: string, location: string, room?: string|null, selfId?: string, radius?: number }} options
 * @returns {Map<string, { id: string, name: string }>}
 */
export function occupiedSeatKeys(seats, players, options) {
  const map = new Map();
  const radius = Number.isFinite(options?.radius) ? Number(options.radius) : SEAT_OCCUPANCY_RADIUS;
  const selfId = options?.selfId ?? null;
  for (const seat of seats ?? []) {
    const seatPos = seat?.seatPos ?? seat?.position;
    if (!seatPos || !Number.isFinite(seatPos.x) || !Number.isFinite(seatPos.z)) continue;
    for (const player of players ?? []) {
      if (!player || !Number.isFinite(player.x) || !Number.isFinite(player.z)) continue;
      const playerId = player.connId ?? player.userId ?? player.id ?? null;
      if (selfId && playerId === selfId) continue;
      if (!sharesSpace(player, options)) continue;
      if (Math.hypot(player.x - seatPos.x, player.z - seatPos.z) > radius) continue;
      const key = seatKey(options?.spaceId, seat.id);
      if (!map.has(key)) {
        map.set(key, {
          id: playerId ?? '',
          name: String(player.name ?? player.handle ?? 'Another player'),
        });
      }
    }
  }
  return map;
}

/**
 * Collision-aware approach point for any target.
 *
 * Preferred standing points are hints, never guarantees: furniture can be
 * placed over them. The ring is sampled against the same walkability predicate
 * live movement uses, and the candidate nearest to the player wins so the
 * avatar does not walk around the object for no reason.
 *
 * @param {{
 *   center: Point2,
 *   player: Point2,
 *   isWalkable: (x: number, z: number) => boolean,
 *   preferred?: Point2 | null,
 *   range?: number,
 *   minRadius?: number,
 *   preferredRadius?: number,
 * }} input
 * @returns {{ x: number, z: number, distance: number } | null}
 */
export function resolveApproach(input) {
  const { center, player, isWalkable, preferred = null } = input;
  if (!center || !Number.isFinite(center.x) || !Number.isFinite(center.z)) return null;
  if (!player || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return null;
  if (typeof isWalkable !== 'function') return null;

  const range = Number.isFinite(input.range) ? Number(input.range) : 2.0;
  const minRadius = Number.isFinite(input.minRadius) ? Number(input.minRadius) : APPROACH_RING.min;
  const preferredRadius = Number.isFinite(input.preferredRadius)
    ? Number(input.preferredRadius)
    : APPROACH_RING.preferred;
  const limit = Math.max(minRadius, Math.min(range, APPROACH_RING.max));

  const walkable = (x, z) => {
    try {
      return Boolean(isWalkable(x, z));
    } catch {
      return false;
    }
  };
  const candidate = (x, z) => {
    const distance = Math.hypot(x - player.x, z - player.z);
    return walkable(x, z) ? { x, z, distance } : null;
  };

  // The builder's preferred point is the most natural place to stand, but only
  // if it is both reachable and still within the object's interaction range.
  if (
    preferred &&
    Number.isFinite(preferred.x) &&
    Number.isFinite(preferred.z) &&
    Math.hypot(preferred.x - center.x, preferred.z - center.z) <= limit + 0.35
  ) {
    const direct = candidate(preferred.x, preferred.z);
    if (direct) return direct;
  }

  const radii = [];
  for (let r = preferredRadius; r <= limit + 0.001; r += 0.12) radii.push(r);
  for (let r = preferredRadius - 0.12; r >= minRadius - 0.001; r -= 0.12) radii.push(r);

  let best = null;
  for (const radius of radii) {
    // 24 samples per ring keeps this cheap enough for a pointer handler.
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const found = candidate(
        center.x + Math.cos(angle) * radius,
        center.z + Math.sin(angle) * radius
      );
      if (found && (!best || found.distance < best.distance)) best = found;
    }
    // A closer ring cannot beat a point already found on this ring.
    if (best) break;
  }
  return best;
}

/**
 * Decide whether one player may use one seat, and where they stand first.
 *
 * This is the only seat-availability rule in LoftLife: the renderer, the
 * E-key prompt and the tests all call it. Occupancy comes from authoritative
 * positions, so two clients resolve the same seat to the same occupant.
 *
 * @param {{
 *   seat: Record<string, any>,
 *   player: Point2,
 *   players?: Array<Record<string, any>>,
 *   spaceId: string,
 *   location: string,
 *   room?: string | null,
 *   selfId?: string | null,
 *   isWalkable: (x: number, z: number) => boolean,
 *   range?: number,
 * }} input
 * @returns {{
 *   status: 'available'|'occupied'|'unreachable'|'invalid',
 *   target: Record<string, any> | null,
 *   approach: Point2 | null,
 *   facingYaw: number,
 *   inRange: boolean,
 *   occupant: { id: string, name: string } | null,
 * }}
 */
export function planSeatInteraction(input) {
  const fail = (status, extra = {}) => ({
    status,
    target: null,
    approach: null,
    facingYaw: 0,
    inRange: false,
    occupant: null,
    ...extra,
  });
  const entry = normalizeInteraction({ kind: 'seat', ...input.seat });
  const seatPos = entry.seat?.seatPos ?? entry.position;
  if (!seatPos || !Number.isFinite(seatPos.x) || !Number.isFinite(seatPos.z)) {
    return fail('invalid');
  }
  const seats = [input.seat];
  const occupied = occupiedSeatKeys(seats, input.players ?? [], {
    spaceId: input.spaceId,
    location: input.location,
    room: input.room ?? null,
    selfId: input.selfId ?? null,
  });
  const occupant = occupied.get(seatKey(input.spaceId, entry.id)) ?? null;
  if (occupant) return fail('occupied', { target: entry, occupant });

  const range = interactionRange(entry.kind, input.range);
  const approach = resolveApproach({
    center: seatPos,
    player: input.player,
    preferred: input.seat?.approachPos ?? entry.approach,
    isWalkable: input.isWalkable,
    range,
  });
  if (!approach) return fail('unreachable', { target: entry });

  return {
    status: 'available',
    target: entry,
    approach: { x: approach.x, z: approach.z },
    facingYaw: Number.isFinite(input.seat?.facingYaw) ? input.seat.facingYaw : entry.facingYaw,
    inRange: Math.hypot(input.player.x - seatPos.x, input.player.z - seatPos.z) <= range,
    occupant: null,
  };
}

/**
 * Player-facing reason an interaction could not start. Shared so mobile and
 * desktop never word the same failure differently.
 */
export function interactionReasonText(status, label = 'that') {
  switch (status) {
    case 'occupied':
      return `${label} is occupied.`;
    case 'unreachable':
      return `Can’t reach ${label} from here. Move to a clear spot and try again.`;
    case 'locked':
      return `${label} is locked.`;
    case 'invalid':
      return `${label} is not available right now.`;
    default:
      return '';
  }
}

/**
 * Stable interaction id for one seat point of a placed asset.
 *
 * Single-seat furniture keeps its item uid, so existing rooms and saved poses
 * are unchanged. A multi-seat item appends its seat slot, which also makes the
 * occupancy key unique per cushion instead of per sofa.
 *
 * @param {string} itemUid
 * @param {string} slot
 * @param {number} total number of seat points the asset defines
 */
export function furnitureSeatId(itemUid, slot, total = 1) {
  const uid = String(itemUid ?? '');
  if (!uid) return '';
  return total > 1 ? `${uid}::${String(slot || 'seat1')}` : uid;
}

/** The placed item an interaction id belongs to (strips a seat slot). */
export function furnitureItemUid(interactionId) {
  const id = String(interactionId ?? '');
  const separator = id.indexOf('::');
  return separator === -1 ? id : id.slice(0, separator);
}

/**
 * Whether geometry between the player and the object should swallow a click.
 *
 * The renderer measures the distance to the intended target along the camera
 * ray and the distance to the first visible hit. A wall, floor slab or other
 * solid in front means the object is not actually visible, so the interaction
 * must not start. The tolerance absorbs the target's own surface (a cushion
 * sits a few centimetres behind its seat point).
 *
 * @param {number} intendedDistance distance along the ray to the target point
 * @param {number} blockerDistance distance to the nearest visible geometry
 * @param {number} [tolerance]
 */
export function targetOccluded(intendedDistance, blockerDistance, tolerance = 0.6) {
  if (!Number.isFinite(intendedDistance) || !Number.isFinite(blockerDistance)) return false;
  return blockerDistance < intendedDistance - Math.max(0, tolerance);
}

/**
 * Two taps on the same target inside this window are one interaction. Shared
 * with the door transition guard so repeat taps can never fire twice.
 */
export const INTERACTION_DEBOUNCE_MS = 450;

/** @param {number} lastAt @param {number} now */
export function interactionAllowed(lastAt, now, windowMs = INTERACTION_DEBOUNCE_MS) {
  // 0 means "this client has never interacted yet".
  return !Number.isFinite(lastAt) || lastAt <= 0 || now - lastAt >= windowMs;
}
