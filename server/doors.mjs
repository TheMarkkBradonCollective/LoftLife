/**
 * Server-authoritative door state for the Node gateway.
 *
 * The client may *request* an action; this module decides whether it is legal
 * and is the only writer of `door_states`. Ownership is re-derived from the
 * suite / guest records on every read, so a client cannot make itself owner,
 * grant itself access, or keep a door unlocked after the owner locked it.
 *
 * Only mutable state is stored (open / locked / revision / updated_at). Labels,
 * kinds, ranges and defaults come from shared/doors.mjs.
 */
import { db, now, tx } from './db.mjs';
import {
  applyDoorAction,
  createDoorState,
  doorDefinitionForId,
  doorKindForId,
  doorSyncPayload,
  housekeepingDoorId,
  LOBBY_DOOR_IDS,
  playerWithinDoorRange,
  suiteDoorId,
  bathroomDoorId,
} from '../shared/doors.mjs';
import {
  HOTEL_FLOORS,
  HOUSEKEEPING_FLOOR,
  hotelRoomSlots,
} from '../shared/hotel-layout.mjs';

db.exec(`
CREATE TABLE IF NOT EXISTS door_states (
  door_id    TEXT PRIMARY KEY,
  open       INTEGER NOT NULL DEFAULT 0,
  locked     INTEGER NOT NULL DEFAULT 0,
  revision   INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
`);
// The new FRIENDR residential model starts every private loft secured.
db.prepare(\"UPDATE door_states SET locked = 1, open = 0 WHERE door_id LIKE 'suite-entry:%'\").run();

const ROOM_NUMBERS = new Set(hotelRoomSlots().map((slot) => String(slot.number)));

/** Every door the gateway knows about. Ids are stable across restarts. */
function knownDoorIds() {
  const ids = [];
  for (const slot of hotelRoomSlots()) {
    const room = String(slot.number);
    ids.push(suiteDoorId(room), bathroomDoorId(room));
  }
  ids.push(...LOBBY_DOOR_IDS);
  ids.push(housekeepingDoorId(HOUSEKEEPING_FLOOR));
  return ids;
}

const KNOWN_DOOR_IDS = knownDoorIds();
const KNOWN_DOOR_ID_SET = new Set(KNOWN_DOOR_IDS);

/** @param {string} doorId */
export function isKnownDoorId(doorId) {
  return KNOWN_DOOR_ID_SET.has(String(doorId));
}

/**
 * Owner snapshot for every suite and live guest room.
 * @returns {Map<string, { ownerId: string, ownerName: string }>}
 */
function ownersByRoom() {
  const owners = new Map();
  const suites = db
    .prepare(
      `SELECT s.number, s.owner_id, p.display_name
         FROM suites s
         LEFT JOIN profiles p ON p.user_id = s.owner_id`
    )
    .all();
  for (const row of suites) {
    owners.set(String(row.number), {
      ownerId: String(row.owner_id),
      ownerName: row.display_name ?? 'Resident',
    });
  }
  // Guest rooms are ephemeral, but while the guest session is alive the room
  // has a real owner who may lock it. Expired sessions release ownership.
  // The table is created by server/guests.mjs; a database that has never seen a
  // guest simply has no guest-owned doors.
  try {
    const guests = db
      .prepare(
        `SELECT guest_id, display_name, guest_room_number
           FROM guest_sessions
          WHERE expires_at > ? AND guest_room_number IS NOT NULL`
      )
      .all(now());
    for (const row of guests) {
      const room = String(row.guest_room_number);
      if (owners.has(room)) continue;
      owners.set(room, {
        ownerId: String(row.guest_id),
        ownerName: row.display_name ?? 'Guest',
      });
    }
  } catch {
    // Guest sessions have not been initialised in this database yet.
  }
  return owners;
}

/** @returns {Map<string, { open: boolean, locked: boolean, revision: number, updatedAt: number }>} */
function persistedStates() {
  const stored = new Map();
  for (const row of db.prepare('SELECT * FROM door_states').all()) {
    stored.set(String(row.door_id), {
      open: Number(row.open) === 1,
      locked: Number(row.locked) === 1,
      revision: Number(row.revision) || 0,
      updatedAt: Number(row.updated_at) || 0,
    });
  }
  return stored;
}

/** Expand the persisted row (if any) into a full door state. */
function stateFromStore(doorId, store, owners) {
  const definition = doorDefinitionForId(doorId);
  if (!definition) return null;
  const room = doorId.split(':').slice(1).join(':');
  const owner = doorKindForId(doorId) === 'suite' || doorKindForId(doorId) === 'bathroom'
    ? owners.get(room) ?? null
    : null;
  const stored = store.get(doorId);
  const state = createDoorState({
    id: definition.id,
    kind: definition.kind,
    label: definition.label,
    ownerId: owner?.ownerId ?? null,
    ownerName: owner?.ownerName ?? null,
    granted: [],
    public: definition.public,
    locked: stored ? stored.locked : definition.defaultLocked,
    open: stored ? stored.open : false,
    revision: stored?.revision ?? 0,
    updatedAt: stored?.updatedAt ?? now(),
  });
  // shared/doors.mjs keeps the lockable/range flags on the definition; the
  // action resolver reads them from the state object, so carry them over.
  state.lockable = definition.lockable;
  state.range = definition.range;
  return state;
}

function roleForPlayer(player) {
  if (player.isGuest) return 'guest';
  if (typeof player.role === 'string' && player.role) return player.role;
  try {
    return db.prepare('SELECT role FROM users WHERE id = ?').get(String(player.userId))?.role ?? 'player';
  } catch {
    return 'player';
  }
}

/** Actor for shared/doors.mjs. The client can never supply this. */
export function doorActorForPlayer(player) {
  return { userId: player?.userId ?? null, role: roleForPlayer(player) };
}

/**
 * Every door with its current state and ownership, for the ready payload.
 * @param {{ userId?: string | null, isGuest?: boolean, role?: string }} player
 * @returns {ReturnType<typeof createDoorState>[]}
 */
export function listDoorStates(player) {
  const owners = ownersByRoom();
  const store = persistedStates();
  const out = [];
  for (const doorId of KNOWN_DOOR_IDS) {
    if (doorKindForId(doorId) === 'suite' || doorKindForId(doorId) === 'bathroom') {
      const room = doorId.split(':').slice(1).join(':');
      if (!ROOM_NUMBERS.has(room)) continue;
    }
    const state = stateFromStore(doorId, store, owners);
    if (state) out.push(state);
  }
  return out;
}

/** @param {string} doorId @param {object} player */
function doorStateForPlayer(player, doorId) {
  const owners = ownersByRoom();
  return stateFromStore(doorId, persistedStates(), owners);
}

function persist(state) {
  db.prepare(
    `INSERT INTO door_states (door_id, open, locked, revision, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(door_id) DO UPDATE SET
       open = excluded.open,
       locked = excluded.locked,
       revision = excluded.revision,
       updated_at = excluded.updated_at
     WHERE excluded.revision >= door_states.revision`
  ).run(
    state.id,
    state.open ? 1 : 0,
    state.locked ? 1 : 0,
    state.revision,
    state.updatedAt
  );
}

/**
 * Authoritative action. Runs read -> validate -> write in one synchronous
 * transaction so two players cannot interleave a lock and an open.
 *
 * @param {object} player
 * @param {string} doorId
 * @param {string} action
 * @returns {{ ok: true, state: object, action: string } | { ok: false, error: string, message: string }}
 */
export function applyDoorActionForPlayer(player, doorId, action) {
  if (!player?.userId) {
    return { ok: false, error: 'unauthorized', message: 'Sign in to use doors.' };
  }
  if (!isKnownDoorId(doorId)) {
    return { ok: false, error: 'not_found', message: 'That door does not exist.' };
  }
  if (!playerWithinDoorRange(player, doorId)) {
    return { ok: false, error: 'out_of_range', message: 'Move closer to that door.' };
  }
  const actor = doorActorForPlayer(player);
  return tx(() => {
    const current = doorStateForPlayer(player, doorId);
    if (!current) {
      return { ok: false, error: 'not_found', message: 'That door does not exist.' };
    }
    // Locking an open door is one gesture for the player: close it first, then
    // lock, so the leaf cannot remain visually open behind a locked latch.
    let working = current;
    if ((action === 'lock' || action === 'unlock') && working.open) {
      const closed = applyDoorAction(working, 'close', actor, now());
      if (closed.ok) working = closed.state;
    }
    const result = applyDoorAction(working, action, actor, now());
    if (result.ok) persist(result.state);
    return result;
  });
}

/** Broadcast projection of one door. */
export function doorBroadcast(state) {
  return { ...doorSyncPayload(state), lockable: state.lockable === true, range: state.range };
}

/** Exposed for tests and diagnostics. */
export function doorIds() {
  return [...KNOWN_DOOR_IDS];
}

/** Floors whose suite doors exist. */
export function doorFloors() {
  return [...HOTEL_FLOORS];
}
