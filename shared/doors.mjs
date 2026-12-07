/**
 * Universal door domain for LoftLife.
 *
 * One module owns door identity, state, permissions and the legal action set.
 * The client renders and predicts with it, the Node gateway and the Cloudflare
 * Durable Object validate and persist with it, so a door can never be open for
 * one player and locked for another.
 *
 * State records are deliberately small and serialisable:
 *
 *   { id, kind, label, ownerId, ownerName, granted, public, locked, open,
 *     revision, updatedAt }
 *
 * Ownership is *not* a permission flag the client may set; the authority
 * resolves `ownerId` from the suite / guest record when it builds the state.
 *
 * Doors are addressed by stable ids:
 *   suite-entry:402     the suite's corridor door
 *   suite-bath:402      the ensuite bathroom door
 *   hallway:housekeeping:7
 *   lobby:casino | lobby:food-court | lobby:boutique | lobby:offices |
 *   lobby:restrooms
 */

import { doorStandPoint } from './door-interaction.mjs';
import { LOBBY_EAST_DOOR_Z, LOBBY_RESTROOM_DOOR_Z } from './hotel-door-geometry.mjs';
import { roomNumberForSlot, ROOM_SLOTS_PER_FLOOR } from './hotel-layout.mjs';

export const DOOR_ACTIONS = Object.freeze(['open', 'close', 'lock', 'unlock', 'enter', 'exit']);

/** Roles that may manage any door (administrative access). */
export const DOOR_STAFF_ROLES = Object.freeze(['admin', 'founder', 'moderator', 'staff']);

export const DOOR_KINDS = Object.freeze({
  suite: { range: 3.2, lockable: true, defaultLocked: false, public: false },
  bathroom: { range: 2.4, lockable: true, defaultLocked: false, public: false },
  amenity: { range: 2.8, lockable: true, defaultLocked: false, public: true },
  housekeeping: { range: 2.8, lockable: true, defaultLocked: true, public: false },
});

/**
 * Lobby amenity doors. Every leaf centre comes from
 * shared/hotel-door-geometry.mjs, which the lobby builder also renders from.
 */
export const LOBBY_DOORS = Object.freeze([
  {
    id: 'lobby:casino',
    label: 'Meridian Gaming Hall',
    kind: 'amenity',
    side: 'east',
    z: LOBBY_EAST_DOOR_Z['lobby:casino'],
  },
  {
    id: 'lobby:food-court',
    label: 'Garden Terrace Cafeteria',
    kind: 'amenity',
    side: 'east',
    z: LOBBY_EAST_DOOR_Z['lobby:food-court'],
  },
  {
    id: 'lobby:boutique',
    label: 'The Loft Boutique',
    kind: 'amenity',
    side: 'east',
    z: LOBBY_EAST_DOOR_Z['lobby:boutique'],
  },
  {
    id: 'lobby:offices',
    label: 'Back of House Offices',
    kind: 'amenity',
    side: 'east',
    z: LOBBY_EAST_DOOR_Z['lobby:offices'],
  },
  {
    id: 'lobby:resort-wing',
    label: 'Spa & Wellness',
    kind: 'amenity',
    side: 'east',
    z: LOBBY_EAST_DOOR_Z['lobby:resort-wing'],
  },
  {
    id: 'lobby:restrooms',
    label: 'Lobby Restrooms',
    kind: 'amenity',
    side: 'east',
    z: LOBBY_RESTROOM_DOOR_Z,
  },
]);

export const LOBBY_DOOR_IDS = Object.freeze(LOBBY_DOORS.map((door) => door.id));

export const MAX_DOOR_ID_LENGTH = 64;
const MAX_GRANTED = 64;

/** @param {string} roomNumber */
export function suiteDoorId(roomNumber) {
  return `suite-entry:${String(roomNumber ?? '').trim()}`;
}

/** @param {string} scope room number or guest id */
export function bathroomDoorId(scope) {
  return `suite-bath:${String(scope ?? '').trim()}`;
}

/** @param {number} floor */
export function housekeepingDoorId(floor) {
  return `hallway:housekeeping:${Number(floor)}`;
}

/** @param {string} id */
export function doorKindForId(id) {
  const value = String(id ?? '');
  if (value.startsWith('suite-entry:')) return 'suite';
  if (value.startsWith('suite-bath:')) return 'bathroom';
  if (value.startsWith('hallway:housekeeping:')) return 'housekeeping';
  if (value.startsWith('lobby:')) return 'amenity';
  return null;
}

/** @param {string} id @param {Record<string, unknown>} [extra] */
export function doorDefinitionForId(id, extra = {}) {
  const value = String(id ?? '').slice(0, MAX_DOOR_ID_LENGTH);
  const kind = doorKindForId(value);
  if (!kind) return null;
  const spec = DOOR_KINDS[kind];
  const known = LOBBY_DOORS.find((door) => door.id === value);
  const suffix = value.split(':').slice(1).join(':');
  const label =
    kind === 'suite'
      ? `Suite ${suffix}`
      : kind === 'bathroom'
        ? `Bathroom ${suffix}`
        : kind === 'housekeeping'
          ? `Housekeeping (Floor ${suffix})`
          : known?.label ?? 'Door';
  return {
    id: value,
    kind,
    label,
    range: spec.range,
    lockable: spec.lockable,
    public: spec.public,
    defaultLocked: spec.defaultLocked,
    ...extra,
  };
}

/** @param {unknown} raw */
function cleanGranted(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw.slice(0, MAX_GRANTED)) {
    const id = String(entry ?? '').trim().slice(0, 80);
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/**
 * Build a fresh door state. Only mutable state is persisted; identity comes
 * from the definition and the authority's ownership lookup.
 *
 * @param {{ id: string, kind: string, label?: string, ownerId?: string | null, ownerName?: string | null, granted?: string[], locked?: boolean, open?: boolean, public?: boolean, revision?: number, updatedAt?: number }} input
 */
export function createDoorState(input) {
  const kind = input.kind ?? doorKindForId(input.id) ?? 'amenity';
  const spec = DOOR_KINDS[kind] ?? DOOR_KINDS.amenity;
  const definition = doorDefinitionForId(input.id);
  const locked = typeof input.locked === 'boolean' ? input.locked : spec.defaultLocked;
  const open = locked ? false : input.open === true;
  return {
    id: String(input.id),
    kind,
    label: String(input.label ?? definition?.label ?? 'Door'),
    ownerId: input.ownerId ? String(input.ownerId) : null,
    ownerName: input.ownerName ? String(input.ownerName) : null,
    granted: cleanGranted(input.granted),
    public: input.public === undefined ? spec.public : input.public === true,
    /** Whether this door may be locked at all (public amenity doors still may, by staff). */
    lockable: typeof input.lockable === 'boolean' ? input.lockable : definition?.lockable ?? spec.lockable,
    /** Interaction range in metres, mirrored from the definition. */
    range: Number.isFinite(input.range) ? Number(input.range) : definition?.range ?? spec.range,
    locked,
    open,
    revision: Number.isInteger(input.revision) && input.revision > 0 ? input.revision : 0,
    updatedAt: Number.isFinite(input.updatedAt) ? Number(input.updatedAt) : Date.now(),
  };
}

/**
 * Validate an untrusted client request. Never throws.
 * @param {unknown} raw
 * @returns {{ doorId: string, action: string } | null}
 */
export function sanitizeDoorRequest(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const source = /** @type {Record<string, unknown>} */ (raw);
  const doorId = String(source.doorId ?? source.id ?? '').trim();
  const action = String(source.action ?? '').trim();
  if (!doorId || doorId.length > MAX_DOOR_ID_LENGTH) return null;
  if (!doorKindForId(doorId)) return null;
  if (!DOOR_ACTIONS.includes(action)) return null;
  return { doorId, action };
}

/**
 * Validate persisted / broadcast state.
 * @param {unknown} raw
 * @returns {ReturnType<typeof createDoorState> | null}
 */
export function sanitizeDoorState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const source = /** @type {Record<string, unknown>} */ (raw);
  const definition = doorDefinitionForId(String(source.id ?? ''));
  if (!definition) return null;
  return createDoorState({
    id: definition.id,
    kind: definition.kind,
    label: typeof source.label === 'string' ? source.label : definition.label,
    ownerId: typeof source.ownerId === 'string' ? source.ownerId : null,
    ownerName: typeof source.ownerName === 'string' ? source.ownerName : null,
    granted: cleanGranted(source.granted),
    public: source.public === true,
    locked: source.locked === true,
    open: source.open === true,
    revision: Number.isInteger(source.revision) ? Number(source.revision) : 0,
    updatedAt: Number(source.updatedAt) || Date.now(),
  });
}

/** @param {{ role?: string | null } | null | undefined} actor */
export function isDoorStaff(actor) {
  return Boolean(actor && DOOR_STAFF_ROLES.includes(String(actor.role ?? '')));
}

/**
 * @param {ReturnType<typeof createDoorState>} state
 * @param {{ userId?: string | null, role?: string | null } | null | undefined} actor
 */
export function canManageDoor(state, actor) {
  if (!state || !actor) return false;
  if (isDoorStaff(actor)) return true;
  const userId = String(actor.userId ?? '');
  if (!userId) return false;
  if (state.ownerId && state.ownerId === userId) return true;
  return state.granted.includes(userId);
}

/**
 * May this actor physically pass through the doorway right now?
 * An unlocked door is usable by anyone; a locked door only by its managers
 * (owner / granted player) and staff.
 *
 * @param {ReturnType<typeof createDoorState>} state
 * @param {{ userId?: string | null, role?: string | null } | null | undefined} actor
 */
export function canPassDoor(state, actor) {
  if (!state) return false;
  if (!state.locked) return true;
  return canManageDoor(state, actor);
}

/**
 * Full action list with per-action availability, for the interaction menu.
 * @param {ReturnType<typeof createDoorState>} state
 * @param {{ userId?: string | null, role?: string | null } | null | undefined} actor
 * @returns {{ action: string, allowed: boolean, reason?: string }[]}
 */
export function doorActionAvailability(state, actor) {
  const pass = canPassDoor(state, actor);
  const manage = canManageDoor(state, actor);
  const lockedReason = state.locked && !pass ? 'This door is locked.' : undefined;
  const out = [];
  if (!state.open) {
    out.push({ action: 'open', allowed: pass, reason: lockedReason });
    out.push({ action: 'enter', allowed: pass, reason: lockedReason });
  } else {
    out.push({ action: 'close', allowed: true });
    out.push({ action: 'exit', allowed: pass, reason: lockedReason });
  }
  if (state.lockable) {
    out.push(
      state.locked
        ? { action: 'unlock', allowed: manage, reason: manage ? undefined : 'Only the owner can unlock this door.' }
        : { action: 'lock', allowed: manage, reason: manage ? undefined : 'Only the owner can lock this door.' }
    );
  }
  return out;
}

/**
 * @param {ReturnType<typeof createDoorState>} state
 * @param {{ userId?: string | null, role?: string | null } | null | undefined} actor
 */
export function doorActionsFor(state, actor) {
  return doorActionAvailability(state, actor)
    .filter((entry) => entry.allowed)
    .map((entry) => entry.action);
}

/**
 * Apply one action to a state copy. Server-authoritative; the client may call
 * it only to preview availability.
 *
 * @param {ReturnType<typeof createDoorState>} current
 * @param {string} action
 * @param {{ userId?: string | null, role?: string | null } | null | undefined} actor
 * @param {number} [at]
 * @returns {{ ok: true, state: ReturnType<typeof createDoorState>, action: string } | { ok: false, error: string, message: string }}
 */
export function applyDoorAction(current, action, actor, at = Date.now()) {
  if (!current) return { ok: false, error: 'not_found', message: 'That door does not exist.' };
  if (!DOOR_ACTIONS.includes(action)) {
    return { ok: false, error: 'bad_action', message: 'Unknown door action.' };
  }
  const availability = doorActionAvailability(current, actor).find((entry) => entry.action === action);
  if (!availability) {
    return { ok: false, error: 'bad_action', message: 'That action does not apply to this door.' };
  }
  if (!availability.allowed) {
    return {
      ok: false,
      error: current.locked ? 'locked' : 'forbidden',
      message: availability.reason ?? 'You cannot use that door.',
    };
  }
  const next = { ...current, granted: [...current.granted] };
  switch (action) {
    case 'open':
    case 'enter':
    case 'exit':
      next.open = true;
      break;
    case 'close':
      next.open = false;
      break;
    case 'lock':
      next.locked = true;
      next.open = false;
      break;
    case 'unlock':
      next.locked = false;
      break;
    default:
      return { ok: false, error: 'bad_action', message: 'Unknown door action.' };
  }
  next.revision = current.revision + 1;
  next.updatedAt = at;
  return { ok: true, state: next, action };
}

/**
 * Distance from a point to a door's interaction origin, in metres.
 * @param {{ x: number, z: number }} point
 * @param {{ x: number, z: number }} origin
 */
export function doorDistance(point, origin) {
  return Math.hypot(point.x - origin.x, point.z - origin.z);
}

const ROOM_ID = /^[3-8](0[1-9]|1[01])$/;

/**
 * Door ids that physically exist in one space. The client uses this to seed a
 * usable record for every door the player can see, so a tap never lands on a
 * door the HUD has no state for (that was the "walk into the door and nothing
 * happens" failure).
 *
 * @param {string} location
 * @param {number} floor
 * @param {string} [roomNumber] the room the player is currently in
 * @returns {string[]}
 */
export function doorIdsForLocation(location, floor, roomNumber) {
  const value = String(location ?? '');
  if (value === 'lobby') return [...LOBBY_DOOR_IDS];
  if (value === 'room' || value === 'resident_room') {
    const room = String(roomNumber ?? '').trim();
    return ROOM_ID.test(room) ? [suiteDoorId(room), bathroomDoorId(room)] : [];
  }
  if (value === 'hallway') {
    const level = Number(floor);
    const ids = [];
    for (let slot = 0; slot < ROOM_SLOTS_PER_FLOOR; slot++) {
      const number = roomNumberForSlot(level, slot);
      ids.push(number ? suiteDoorId(number) : housekeepingDoorId(level));
    }
    return ids;
  }
  return [];
}

/**
 * A usable door record even when the authority has not sent one yet. Identity
 * and defaults come from the shared domain; ownership is never invented.
 *
 * @param {string} doorId
 * @param {{ locked?: boolean }} [overrides]
 */
export function doorStateOrDefault(doorId, overrides = {}) {
  const definition = doorDefinitionForId(doorId);
  if (!definition) return null;
  return createDoorState({
    id: definition.id,
    kind: definition.kind,
    label: definition.label,
    locked: typeof overrides.locked === 'boolean' ? overrides.locked : undefined,
  });
}

/**
 * Where a door can be used from, in the coordinates of each space it opens
 * onto. The gateway uses these points for a coarse proximity check when a
 * player acts; the client uses the rig's own live interaction point for the
 * prompt. A null result means the door has no physical opening (no range gate).
 *
 * @param {string} doorId
 * @returns {{ location: string, x: number, z: number, range: number }[] | null}
 */
export function doorInteractionPoints(doorId) {
  if (typeof doorId !== 'string') return null;
  if (doorId.startsWith('suite-entry:')) {
    const room = doorId.slice('suite-entry:'.length);
    if (!ROOM_ID.test(room)) return null;
    // Both standing points come from the generated corridor/room geometry.
    const hallway = doorStandPoint(doorId, 'hallway');
    const inside = doorStandPoint(doorId, 'room');
    if (!hallway || !inside) return null;
    return [
      { location: 'hallway', ...hallway, range: 3.2 },
      // Owners may lock and unlock from inside the suite as well.
      { location: 'room', ...inside, range: 3.2 },
      { location: 'resident_room', ...inside, range: 3.2 },
    ];
  }
  if (doorId.startsWith('suite-bath:')) {
    const room = doorId.slice('suite-bath:'.length);
    if (!ROOM_ID.test(room)) return null;
    const inside = doorStandPoint(doorId, 'room');
    if (!inside) return null;
    return [
      { location: 'room', ...inside, range: 2.4 },
      { location: 'resident_room', ...inside, range: 2.4 },
    ];
  }
  if (doorId.startsWith('hallway:housekeeping:')) {
    const stand = doorStandPoint(doorId, 'hallway');
    return stand ? [{ location: 'hallway', ...stand, range: 2.4 }] : null;
  }
  const stand = doorStandPoint(doorId, 'lobby');
  if (!stand) return null;
  return [
    {
      location: 'lobby',
      ...stand,
      range: doorId === 'lobby:restrooms' ? 2.8 : 3.0,
    },
  ];
}

/**
 * Coarse authority-side reach check. Poses are client-reported (like movement
 * itself), so this stops an honest client acting across the hotel, not a
 * determined spoofer; permissions remain the real security boundary.
 *
 * @param {{ x?: number, z?: number, location?: string } | null | undefined} player
 * @param {string} doorId
 */
export function playerWithinDoorRange(player, doorId) {
  const points = doorInteractionPoints(doorId);
  if (!points) return true;
  if (!player || !Number.isFinite(player.x) || !Number.isFinite(player.z)) return true;
  return points.some(
    (point) =>
      player.location === point.location &&
      Math.hypot(player.x - point.x, player.z - point.z) <= point.range
  );
}

/**
 * The closest door within its interaction range, or null. Client-side prompt
 * helper; the authority never lets range widen permissions.
 *
 * @param {{ x: number, z: number }} point
 * @param {{ id: string, x: number, z: number, range?: number }[]} doors
 */
export function nearestDoor(point, doors) {
  let best = null;
  let bestDistance = Infinity;
  for (const door of doors) {
    const range = Number.isFinite(door.range) ? door.range : 2.8;
    const distance = doorDistance(point, door);
    if (distance <= range && distance < bestDistance) {
      best = door;
      bestDistance = distance;
    }
  }
  return best ? { door: best, distance: bestDistance } : null;
}

/**
 * Broadcast-safe projection of a state (all fields are primitives).
 * @param {ReturnType<typeof createDoorState>} state
 */
export function doorSyncPayload(state) {
  return {
    id: state.id,
    kind: state.kind,
    label: state.label,
    ownerId: state.ownerId,
    ownerName: state.ownerName,
    granted: [...state.granted],
    public: state.public,
    locked: state.locked,
    open: state.open,
    revision: state.revision,
    updatedAt: state.updatedAt,
  };
}
