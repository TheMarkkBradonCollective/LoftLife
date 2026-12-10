/**
 * Server-authoritative multiplayer gateway.
 *
 * The Main City is presented to players as one world. Physically it runs as
 * numbered city instances; when one fills, the next opens. Movement is
 * rebroadcast at 10 Hz, chat is attributed server-side, and a client cannot
 * claim another player's identity or edit someone else's world.
 *
 * Position data is trusted only within limits (bounded area, bounded per-tick
 * displacement) — this is movement sanity-checking, not full physics
 * re-simulation, which would require a deterministic shared simulation.
 */
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { userForToken } from './auth.mjs';
import { guestForToken } from './guests.mjs';
import { CITY_INSTANCE, resolveInstance } from '../shared/instance.mjs';
import { createGuestLayoutStore } from '../shared/guest-layout.mjs';
import { sanitizeFixtureMessage } from '../shared/light-fixtures.mjs';
import { sanitizeRoomState } from './validate.mjs';
import { findClearHotelSpawn } from '../shared/safe-spawn.mjs';
import { db, now } from './db.mjs';
import { canEnterWorld, canEditWorld } from './worlds.mjs';
import { handleInstanceMedia } from './mediaStore.mjs';
import { dmScopeId, isBlockedBetween, recordMessage } from './social.mjs';
import { dmAllowed } from './settings.mjs';
import { applyDoorActionForPlayer, doorBroadcast, listDoorStates } from './doors.mjs';
import { canEditSuiteRoom, writeSuiteState } from './suiteRooms.mjs';
import { sanitizeDoorRequest } from '../shared/doors.mjs';
import {
  acceptPartyInvite,
  createParty,
  inviteToParty,
  kickFromParty,
  leaveParty,
  partyFor,
  partyMemberIds,
  partyView,
  pendingInvitesFor,
} from './parties.mjs';
import {
  assignTaxiDestination,
  boardRider,
  boardTaxi,
  ensureFleet,
  exitRider,
  releasePlayer,
  stepTransit,
  vehiclesFor,
} from './transit.mjs';
import { advanceJourney, releaseJourney, startJourney } from './travel.mjs';
import { worldAccessDeniedMessage, worldAccessPayload } from '../shared/world-access.mjs';
import { accessForPlayer, recordWorldAccess } from './worldAccess.mjs';
import { normalizeAnimation } from '../shared/animation.mjs';
import { LOCAL_CHAT_RANGES, isSameScene, sameLocationBucket } from '../shared/presence.mjs';
import {
  arrivalShellForLevel,
  exitSpawnFor,
  resolveDoorTransition,
  shellDoor,
  shellDoors,
  resolveShellEntry,
  shellById,
  shellCanEnter,
  shellOccupancy,
  shellSummary,
} from '../shared/meridian-shells.mjs';
import { createMeridianElevators } from '../scripts/elevators/shells/meridian.mjs';
import { createElevatorSystem } from '../scripts/elevators/multiplayer/index.mjs';
import { publicAgeStatusFor } from './ageStatus.mjs';
import {
  DOORBELL_REASON_TEXT,
  DOORBELL_TIMEOUT_MS,
  doorbellAvailability,
  isDoorbellRoomNumber,
} from '../shared/doorbell-rules.mjs';

const TICK_MS = 100;
const DEFAULT_CITY_CAPACITY = 64;
// The walkable city reaches x≈632 / z≈447 at the airport, so the sanity box has
// to cover the whole layout, not just the hotel plaza.
const MAX_CITY_COORD = 1500;
const MIN_STEP_ALLOWANCE = 2.5; // metres of slack for one pose message
const MAX_SPEED = 12; // m/s; sprint is 10.5, the rest is lag slack
// The client's scene reports its spawn a moment after the socket joins; until
// then it may still be sending the placeholder origin. Placement is accepted
// without the speed check for this window, then movement is validated.
const SPAWN_GRACE_MS = 5_000;
const MAX_POSE_PER_SECOND = 30;
const MAX_CHAT_PER_10S = 8;
const IDLE_TIMEOUT_MS = 60_000;

const ALLOWED_LOCATIONS = new Set([
  'world',
  'lobby',
  'casino',
  'marketplace',
  'food_court',
  'restrooms',
  'offices',
  'boutique',
  'hallway',
  'room',
  'resident_room',
  'airport',
  'clothing_store',
  'rooftop',
  'resort-wing',
  'entertainment-wing',
  'transit',
]);
const LOCAL_RANGES = LOCAL_CHAT_RANGES;

/** @type {Map<string, Instance>} */
const instances = new Map();

export function cityCapacity() {
  const configured = Number(process.env.LOFTLIFE_CITY_CAPACITY ?? process.env.LOFTLIFE_INSTANCE_CAPACITY);
  return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : DEFAULT_CITY_CAPACITY;
}

// Kept for existing health/presence callers that used the old name.
export const instanceCapacity = cityCapacity;

function makeInstance({ id, kind, worldId = null, capacity }) {
  const instance = { id, kind, worldId, capacity, members: new Map(), media: new Map() };
  instances.set(id, instance);
  return instance;
}

function cityInstance() {
  return instances.get(CITY_INSTANCE) ?? makeInstance({
    id: CITY_INSTANCE,
    kind: 'city',
    capacity: cityCapacity(),
  });
}

/**
 * Join the city, or refuse with the under-development message. Used by every
 * socket path that can reach the main world, so no hello variant bypasses it.
 * @param {object} player
 */
/**
 * Join the city transport, which also carries hotel, hallway and room presence.
 * The socket is never refused here: a public account is pinned to hotel
 * locations by handlePose, and city journeys are filtered by travel.mjs, so the
 * hotel stays fully multiplayer while TheCity is under development.
 */
function joinHotelTransport(player) {
  const access = accessForPlayer(player);
  if (access.allowed) {
    recordWorldAccess(player, access, 'gateway.join');
  } else {
    // The shared transport instance carries hotel and city presence. A player
    // who may not enter TheCity must join it as a hotel guest, not as a street
    // presence: the default pose is 'world', and a join snapshot taken before
    // the first refused pose must never show them standing in the closed city.
    // The first world pose is still refused and explained by handlePose.
    player.location = 'lobby';
  }
  joinInstance(player, cityInstance());
  return access;
}

function worldInstance(instanceId, worldId, capacity) {
  const existing = instances.get(instanceId);
  if (existing) return existing;
  return makeInstance({ id: instanceId, kind: 'world', worldId, capacity });
}

function uniquePlayers(instance) {
  const byUser = new Map();
  for (const player of instance.members.values()) {
    const previous = byUser.get(player.userId);
    if (!previous || Number(player.lastSeen ?? 0) >= Number(previous.lastSeen ?? 0)) byUser.set(player.userId, player);
  }
  return [...byUser.values()];
}
function publicInstance(instance) {
  return {
    id: instance.id,
    kind: instance.kind,
    worldId: instance.worldId,
    capacity: instance.capacity,
    count: uniquePlayers(instance).length,
  };
}

function guestAvatarFromMessage(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const allowed = [
    'name', 'skinTone', 'bodyPreset', 'height', 'build', 'faceShape', 'eyeShape',
    'facialDetail', 'hairStyle', 'hairColor', 'topStyle', 'topColor', 'bottomStyle',
    'bottomColor', 'shoeColor', 'accessory', 'jewelry', 'carry', 'facialHair',
    'eyebrows', 'eyeStyle', 'makeupStyle',
  ];
  const avatar = {};
  for (const key of allowed) {
    const field = value[key];
    if (typeof field !== 'string' || field.length > 64) continue;
    if (key.toLowerCase().includes('color') || key === 'skinTone') {
      if (!/^#[0-9a-f]{6}$/i.test(field)) continue;
    }
    avatar[key] = field;
  }
  const required = ['skinTone', 'hairStyle', 'hairColor', 'topStyle', 'topColor', 'bottomColor', 'shoeColor', 'accessory'];
  if (!required.every((key) => typeof avatar[key] === 'string')) return null;
  avatar.name = typeof avatar.name === 'string' ? avatar.name.slice(0, 32) : 'Guest';
  return avatar;
}

function playerView(player) {
  const shownName = player.isGuest ? `Guest User - ${player.name}` : player.name;
  return {
    connId: player.connId,
    userId: player.userId,
    handle: player.handle,
    // Guests are MINOR; account holders carry their server-derived badge.
    age: player.isGuest || !player.userId
      ? publicAgeStatusFor(null)
      : publicAgeStatusFor(player.userId),
    name: shownName,
    displayName: player.name,
    isGuest: Boolean(player.isGuest),
    avatar: player.avatar,
    x: round(player.x, 2),
    y: round(player.y, 2),
    z: round(player.z, 2),
    yaw: round(player.yaw, 2),
    emote: player.emote,
    location: player.location,
    floor: player.floor ?? 1,
    zone: player.zone || '',
    room: player.room ?? null,
    // The networked Meridian location. Clients show and hear only players in
    // the same shell; the city uses no shell and keeps the old scene rule.
    shell: player.shell ?? null,
    destination: player.destination ?? null,
    voice: Boolean(player.voice),
    voiceMode: player.voiceMode ?? 'say',
    riding: player.riding ?? null,
  };
}

/**
 * Re-read the authoritative appearance and tell the instance when it changed.
 * Account outfits are read from the profile, never taken from the message, so
 * a client cannot dress as clothing it does not own. Guest avatars are local
 * to the session and validated with the same field allow-list as hello.
 */
const APPEARANCE_MIN_GAP_MS = 750;
function handleAppearance(player, msg) {
  if (now() - (player.lastAppearanceAt ?? 0) < APPEARANCE_MIN_GAP_MS) return;
  player.lastAppearanceAt = now();
  const next = player.isGuest ? guestAvatarFromMessage(msg.avatar) : profileFor(player.userId).avatar;
  if (!next) return;
  const signature = JSON.stringify(next);
  if (signature === player.avatarSignature) return;
  player.avatar = next;
  player.avatarSignature = signature;
  const instance = instances.get(player.instanceId);
  if (!instance) return;
  broadcast(instance, { t: 'appearance', connId: player.connId, avatar: next }, player.connId);
}

/** Deliver a payload to every live connection for one account. */
export function sendToUser(userId, payload) {
  for (const instance of instances.values()) {
    for (const player of instance.members.values()) {
      if (player.userId === userId) send(player.ws, payload);
    }
  }
}

function partyPayload(userId) {
  return {
    t: 'party',
    party: partyView(partyFor(userId)),
    invites: pendingInvitesFor(userId).map(partyView),
  };
}

function pushParty(userId) {
  sendToUser(userId, partyPayload(userId));
}

function broadcastParty(party) {
  if (!party) return;
  for (const id of partyMemberIds(party.id)) pushParty(id);
}

function handlePartyError(player, error) {
  if (error && typeof error.code === 'string') {
    return fail(player.ws, error.code, error.message ?? 'Party action failed');
  }
  console.error('[loftlife] party error:', error);
  fail(player.ws, 'error', 'Party action failed');
}

const round = (value, digits) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

function send(ws, payload) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function fail(ws, code, message) {
  send(ws, { t: 'error', code, message });
}

function broadcast(instance, payload, exceptConnId = null) {
  const data = JSON.stringify(payload);
  for (const [connId, player] of instance.members) {
    if (connId === exceptConnId) continue;
    if (player.ws.readyState === player.ws.OPEN) player.ws.send(data);
  }
}

function joinInstance(player, instance) {
  if (!player.isGuest) for (const currentInstance of [...instances.values()]) {
    for (const existing of [...currentInstance.members.values()]) {
      if (existing.userId === player.userId) {
        send(existing.ws, { t: 'replaced', reason: 'This account connected from another session' });
        leaveInstance(existing);
        existing.ws.close(4003, 'replaced');
      }
    }
  }
  const activePlayers = uniquePlayers(instance);
  if (activePlayers.length >= instance.capacity && !activePlayers.some((entry) => entry.userId === player.userId)) {
    fail(player.ws, 'instance_full', instance.kind === 'city' ? 'TheCity is full' : 'That instance is full');
    player.ws.close(1013, 'instance_full');
    return false;
  }
  player.instanceId = instance.id;
  player.shell = player.shell ?? null;
  // Every instance has its own coordinate space (city blocks vs. room grid),
  // so the next pose re-establishes the position instead of being measured
  // against the old instance.
  player.positioned = false;
  player.joinedAt = now();
  player.lastPoseAt = now();
  player.x = 0;
  player.y = 0;
  player.z = 0;
  instance.members.set(player.connId, player);
  send(player.ws, {
    t: 'ready',
    instance: publicInstance(instance),
    you: playerView(player),
    players: uniquePlayers(instance).map(playerView),
    vehicles: vehiclesFor(instance.id),
    guestLayouts: guestLayouts.list(),
    doors: listDoorStates(player),
    shells: shellOccupancy([...instance.members.values()]),
    elevators: activeElevatorCars().map((car) => elevatorSystem.snapshot(car)),
    worldAccess: worldAccessPayload(accessForPlayer(player)),
  });
  broadcast(
    instance,
    { t: 'join', player: playerView(player), instanceId: instance.id },
    player.connId
  );
  return true;
}

function leaveInstance(player) {
  const instance = instances.get(player.instanceId);
  if (!instance) return;
  releaseElevator(player);
  releasePlayer(player);
  releaseJourney(player);
  clearSuiteVisits(player.userId);
  instance.members.delete(player.connId);
  broadcast(instance, { t: 'leave', connId: player.connId, userId: player.userId }, player.connId);
  if (instance.members.size === 0 && instance.kind === 'world') {
    // Build Mode starts as soon as the last visitor leaves a queued world.
    if (instance.worldId) {
      const world = db.prepare('SELECT status FROM worlds WHERE id = ?').get(instance.worldId);
      if (world?.status === 'build_pending') {
        db.prepare("UPDATE worlds SET status='build_mode', published=0, updated_at=? WHERE id=?").run(
          now(),
          instance.worldId
        );
        broadcast(instance, { t: 'world_status', status: 'build_mode' });
      }
    }
    // World instances are cheap to keep; city instances stay numbered so
    // friends can rejoin the same shard.
    instances.delete(instance.id);
  }
}

/* -------------------------- world building presence ---------------------- */

export function worldPlayerCount(worldId) {
  const instance = instances.get(`world:${worldId}`);
  return instance ? uniquePlayers(instance).length : 0;
}

export function worldHasPlayer(worldId, userId) {
  const instance = instances.get(`world:${worldId}`);
  return Boolean(instance && uniquePlayers(instance).some((player) => player.userId === userId));
}

/** Tell everyone editing a world that another builder changed its layout. */
export function broadcastWorldEdit(worldId, payload) {
  const instance = instances.get(`world:${worldId}`);
  if (!instance) return;
  broadcast(instance, { t: 'world_edit', ...payload });
}

function profileFor(userId) {
  const row = db
    .prepare(
      `SELECT p.display_name, p.avatar_json FROM profiles p WHERE p.user_id = ?`
    )
    .get(userId);
  return {
    name: row?.display_name ?? 'Resident',
    avatar: row ? JSON.parse(row.avatar_json) : null,
  };
}

function handleChat(player, instance, msg) {
  const scope = String(msg.scope ?? 'local');
  const body = String(msg.body ?? '').slice(0, 240).trim();
  if (!body) return fail(player.ws, 'empty_message', 'Message cannot be empty');
  if (now() - player.lastChatAt < 125) {
    return fail(player.ws, 'rate_limited', 'Slow down a moment');
  }
  player.lastChatAt = now();
  player.chatBudget.push(now());
  player.chatBudget = player.chatBudget.filter((t) => now() - t < 10_000);
  if (player.chatBudget.length > MAX_CHAT_PER_10S) {
    return fail(player.ws, 'rate_limited', 'Too many messages, try again shortly');
  }

  if (player.isGuest && !['city', 'local'].includes(scope)) {
    return fail(player.ws, 'forbidden', 'Guest visitors can only use public city and nearby chat');
  }

  const from = {
    userId: player.userId,
    handle: player.handle,
    displayName: player.isGuest ? `Guest User - ${player.name}` : player.name,
    isGuest: Boolean(player.isGuest),
  };

  if (scope === 'local') {
    const mode = Object.hasOwn(LOCAL_RANGES, msg.mode) ? msg.mode : 'say';
    const range = LOCAL_RANGES[mode];
    const payload = {
      t: 'chat',
      scope: 'local',
      mode,
      body,
      from,
      at: now(),
      range,
      origin: { x: player.x, z: player.z },
    };
    for (const other of instance.members.values()) {
      if (isBlockedBetween(player.userId, other.userId) && other.userId !== player.userId) continue;
      // Text respects the same scene rule as visibility and voice: a floor or
      // suite wall is a real boundary, even when local coordinates repeat.
      if (!isSameScene(player, other)) continue;
      const distance = Math.hypot(other.x - player.x, other.z - player.z);
      if (distance <= range) send(other.ws, payload);
    }
    return;
  }

  if (scope === 'city' || scope === 'world') {
    const scopeId = instance.kind === 'world' ? instance.worldId : 'main';
    // Guest messages are ephemeral, matching the Worker: no account row exists
    // to own persisted history.
    const saved = player.isGuest ? { id: crypto.randomUUID(), createdAt: now(), scopeId } : recordMessage({
      scope,
      scopeId,
      userId: player.userId,
      body,
    });
    const payload = {
      t: 'chat',
      scope,
      body,
      from,
      at: saved.createdAt,
      id: saved.id,
      scopeId: saved.scopeId,
    };
    for (const other of instance.members.values()) {
      if (other.userId !== player.userId && isBlockedBetween(player.userId, other.userId)) continue;
      send(other.ws, payload);
    }
    return;
  }

  if (scope === 'dm') {
    const target = db
      .prepare('SELECT id, handle FROM users WHERE handle = ?')
      .get(String(msg.to ?? '').toLowerCase());
    if (!target) return fail(player.ws, 'not_found', 'No player with that handle');
    if (isBlockedBetween(player.userId, target.id)) {
      return fail(player.ws, 'blocked', 'You cannot message this player');
    }
    if (!dmAllowed(player.userId, target.id)) {
      return fail(player.ws, 'forbidden', 'This player only accepts messages from friends');
    }
    const saved = recordMessage({
      scope: 'dm',
      scopeId: dmScopeId(player.userId, target.id),
      userId: player.userId,
      body,
    });
    const payload = {
      t: 'chat',
      scope: 'dm',
      body,
      from,
      at: saved.createdAt,
      id: saved.id,
      scopeId: saved.scopeId,
      to: { userId: target.id, handle: target.handle },
    };
    send(player.ws, payload);
    for (const other of instances.get(player.instanceId)?.members.values() ?? []) {
      if (other.userId === target.id) send(other.ws, payload);
    }
    // Recipients in other instances still receive their DM.
    for (const otherInstance of instances.values()) {
      for (const other of otherInstance.members.values()) {
        if (other.userId === target.id && otherInstance.id !== player.instanceId) {
          send(other.ws, payload);
        }
      }
    }
    return;
  }

  if (scope === 'party') {
    const party = partyFor(player.userId);
    if (!party) return fail(player.ws, 'not_in_party', 'Join or create a party first');
    const payload = {
      t: 'chat',
      scope: 'party',
      body,
      from,
      at: now(),
      scopeId: party.id,
    };
    // Delivered across instances: a party is one conversation, not one shard.
    for (const memberId of party.members) {
      if (memberId !== player.userId && isBlockedBetween(player.userId, memberId)) continue;
      sendToUser(memberId, payload);
    }
    return;
  }

  fail(player.ws, 'bad_scope', 'Unknown chat scope');
}

const guestLayouts = createGuestLayoutStore();

function handleGuestLayout(player, msg) {
  if (!player.isGuest) return fail(player.ws, 'forbidden', 'Only a guest can edit a guest room');
  const stored = guestLayouts.apply(player.userId, player.guestRoom ?? msg.roomNumber, msg);
  if (!stored) return fail(player.ws, 'bad_request', 'That guest room update was not valid');
  const instance = instances.get(player.instanceId);
  if (!instance) return;
  broadcast(instance, { t: 'guest_layout', ...stored }, stored.reset ? null : player.connId);
}

const MAX_ROOM_LAYOUT_WRITES_PER_5S = 20;

/**
 * Live room decoration for registered suites.
 *
 * Only the suite owner, standing in their own suite, may publish. The gateway
 * validates and persists the layout with the same `sanitizeRoomState` used by
 * the HTTP save, then broadcasts the accepted state to everyone else standing
 * in that suite. Visitors therefore see edits as they happen, and a modified
 * client cannot write another player's room or inject an invalid layout.
 */
function handleRoomLayout(player, msg) {
  if (player.isGuest) {
    return fail(player.ws, 'forbidden', 'Guest rooms sync through the guest layout channel');
  }
  const roomNumber = String(msg.roomNumber ?? player.room ?? '');
  if (!isDoorbellRoomNumber(roomNumber)) {
    return fail(player.ws, 'bad_request', 'That suite number is not valid');
  }
  if (player.room !== roomNumber) {
    return fail(player.ws, 'forbidden', 'Stand in your own suite before editing it');
  }
  const suite = db.prepare('SELECT id, owner_id FROM suites WHERE number = ?').get(roomNumber);
  // Owner, an owner-authorized editor, or staff. The same rule as the HTTP
  // save, so a grant cannot be bypassed by using the socket.
  if (!suite || !canEditSuiteRoom(player.userId, suite.owner_id)) {
    return fail(player.ws, 'forbidden', 'Only the suite owner or an authorized editor may edit this room');
  }
  const at = now();
  player.roomWriteBudget = (player.roomWriteBudget ?? []).filter((time) => at - time < 5_000);
  if (player.roomWriteBudget.length >= MAX_ROOM_LAYOUT_WRITES_PER_5S) {
    return fail(player.ws, 'rate_limited', 'Slow down — too many room edits');
  }
  player.roomWriteBudget.push(at);

  let state;
  try {
    state = sanitizeRoomState({ items: msg.items, surfaces: msg.surfaces, mood: msg.mood });
  } catch (error) {
    return fail(player.ws, error.code ?? 'bad_request', error.message ?? 'That room update was not valid');
  }

  let revision;
  try {
    revision = writeSuiteState({
      suiteId: suite.id,
      state,
      expectedRevision: msg.expectedRevision,
    }).revision;
  } catch (error) {
    return fail(
      player.ws,
      error.code ?? 'room_revision_conflict',
      error.message ?? 'This room changed since you loaded it.'
    );
  }

  const instance = instances.get(player.instanceId);
  if (!instance) return;
  const payload = {
    t: 'room',
    action: 'state',
    roomNumber,
    items: state.items,
    surfaces: state.surfaces,
    mood: state.mood,
    revision,
    by: player.userId,
    at: now(),
  };
  for (const [connId, member] of instance.members) {
    if (connId === player.connId) continue;
    if (member.room !== roomNumber) continue;
    if (member.location !== 'room' && member.location !== 'resident_room') continue;
    send(member.ws, payload);
  }
}

/**
 * Send an accepted suite layout to everyone standing in that suite.
 * Exported so an HTTP save (the same account on another device) reaches the
 * occupants without waiting for a reconnect. Only that room receives it.
 *
 * @param {string} roomNumber
 * @param {{ items: object[], surfaces: object, mood: string }} state
 * @param {{ by?: string|null, revision?: number|null }} [meta]
 */
export function broadcastRoomState(roomNumber, state, meta = {}) {
  const payload = {
    t: 'room',
    action: 'state',
    roomNumber: String(roomNumber),
    items: state.items,
    surfaces: state.surfaces,
    mood: state.mood,
    revision: Number.isFinite(meta.revision) ? Number(meta.revision) : null,
    by: meta.by ?? null,
    at: now(),
  };
  for (const instance of instances.values()) {
    for (const member of instance.members.values()) {
      if (member.room !== roomNumber) continue;
      if (member.location !== 'room' && member.location !== 'resident_room') continue;
      send(member.ws, payload);
    }
  }
  return payload;
}

function handleFixture(player, msg) {
  const fixture = sanitizeFixtureMessage(msg);
  if (!fixture) return fail(player.ws, 'bad_request', 'That lamp update was not valid');
  const instance = instances.get(player.instanceId);
  if (!instance) return;
  broadcast(instance, fixture, player.connId);
}

const MAX_DOOR_ACTIONS_PER_5S = 12;

/**
 * Authoritative door action. The gateway validates identity, rate limits the
 * socket, then lets server/doors.mjs decide permissions and persist the result.
 * Everyone in the instance receives the same post-action state.
 */
function handleDoor(player, msg) {
  const request = sanitizeDoorRequest(msg);
  if (!request) {
    return send(player.ws, {
      t: 'door_error',
      code: 'bad_request',
      message: 'That door action was not valid.',
      doorId: String(msg?.doorId ?? ''),
    });
  }
  const at = now();
  player.doorBudget = (player.doorBudget ?? []).filter((time) => at - time < 5_000);
  if (player.doorBudget.length >= MAX_DOOR_ACTIONS_PER_5S) {
    return send(player.ws, {
      t: 'door_error',
      code: 'rate_limited',
      message: 'Slow down — too many door actions.',
      doorId: request.doorId,
    });
  }
  player.doorBudget.push(at);

  const result = applyDoorActionForPlayer(player, request.doorId, request.action);
  if (!result.ok) {
    return send(player.ws, {
      t: 'door_error',
      code: result.error,
      message: result.message,
      doorId: request.doorId,
    });
  }
  const payload = { t: 'door', door: doorBroadcast(result.state) };
  const instance = instances.get(player.instanceId);
  if (instance) broadcast(instance, payload);
  else send(player.ws, payload);
}

function clamp(value, limit) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-limit, Math.min(limit, value));
}

/* ----------------------- Meridian networked shells ----------------------- */

/**
 * Suite visits granted by a doorbell. A grant is the only way into someone
 * else's private suite shell, and it dies with the visitor's connection.
 * @type {Map<string, Set<string>>}
 */
const grantedSuiteVisits = new Map();

/** @param {string|null} userId @param {string} roomNumber */
export function grantSuiteVisit(userId, roomNumber) {
  if (!userId || !roomNumber) return;
  const key = String(userId);
  const rooms = grantedSuiteVisits.get(key) ?? new Set();
  rooms.add(String(roomNumber));
  grantedSuiteVisits.set(key, rooms);
}

/** @param {string|null} userId */
export function clearSuiteVisits(userId) {
  if (userId) grantedSuiteVisits.delete(String(userId));
}

/** Authoritative actor for shell permissions. Never taken from the client. */
function shellActorFor(player) {
  if (!player?.userId) return null;
  let suiteNumber = null;
  try {
    suiteNumber = db.prepare('SELECT number FROM suites WHERE owner_id = ?').get(player.userId)?.number ?? null;
  } catch {
    suiteNumber = null;
  }
  if (player.shellRole === undefined) {
    player.shellRole = player.isGuest
      ? 'guest'
      : db.prepare('SELECT role FROM users WHERE id = ?').get(player.userId)?.role ?? 'player';
  }
  return {
    userId: player.userId,
    role: player.shellRole,
    isGuest: Boolean(player.isGuest),
    suiteNumber,
    guestRoomNumber: player.guestRoom ?? null,
    visitingRooms: grantedSuiteVisits.get(String(player.userId)) ?? [],
  };
}

/** Rejections are throttled: a pose stream repeats the same request 10× a second. */
function rejectShell(player, code, shellId, message) {
  const at = now();
  if (player.lastShellRejectedId === shellId && at - Number(player.lastShellRejectedAt ?? 0) < 1500) return;
  player.lastShellRejectedId = shellId;
  player.lastShellRejectedAt = at;
  send(player.ws, {
    // The ordinary error channel already reaches the player as a hint, so a
    // refused transition is explained without a second UI path.
    t: 'error',
    code,
    shell: shellId,
    message: message ?? 'You cannot enter that room.',
  });
}

/**
 * The one shell transition on the gateway. Access, capacity and lifecycle are
 * resolved by the shared registry; this function only commits the result. A
 * refused transition leaves the player in their previous shell, so a full or
 * forbidden room can never put them in an invalid location.
 *
 * Door-aware form (§11.2): a request that names a `doorId` enters the room at
 * that door's own inside point and remembers the door for the exit. An exit
 * request returns the player to the room they came from, just outside the same
 * door. A request without a door keeps the older pose-driven behaviour.
 *
 * @param {object} player
 * @param {unknown} raw
 * @param {object|null} instance
 * @param {{ doorId?: unknown, exit?: boolean }} [options]
 * @returns {boolean} true when the player changed shell
 */
/* ─────────────────────────── shared lift cars ──────────────────────────── */

// One authority for the whole building, exactly like the plan's shared cars:
// the Node gateway and the Durable Object run the same module, and every
// passenger sees the same snapshot. Only the eight approved cab shells are
// real Meridian rooms; the older atrium animation banks are not in the
// registry and stay visual only.
const ELEVATOR_STEP_MS = 250;
const elevatorBuilt = createMeridianElevators();
const elevatorSystem = createElevatorSystem({
  cars: elevatorBuilt.cars,
  // A social building needs a longer open-door window than a real lift: a
  // player has to see the car, reach the panel and walk in.
  doorTiming: { dwellMs: 6000 },
});
const ELEVATOR_CAR_IDS = new Set(
  elevatorBuilt.cars.filter((car) => Boolean(shellById(car.shellId))).map((car) => car.id)
);
export const elevatorRuntime = elevatorSystem;

function activeElevatorCars() {
  // The system owns cloned cars; always read live state from the system, never
  // from the seed list used to create it.
  return elevatorSystem.cars().filter((car) => ELEVATOR_CAR_IDS.has(car.id));
}

function elevatorStatePayload(at = now()) {
  return {
    t: 'elevator_state',
    at,
    cars: activeElevatorCars().map((car) => elevatorSystem.snapshot(car)),
  };
}

function sendElevatorState(instance) {
  if (instance) broadcast(instance, elevatorStatePayload());
}

function elevatorResult(player, action, result = {}) {
  send(player.ws, {
    t: 'elevator_result',
    action,
    ok: Boolean(result?.ok),
    code: result?.code,
    message: result?.message,
    elevatorId: result?.elevatorId ?? null,
    floor: result?.floor ?? null,
    direction: result?.direction ?? null,
    shellId: result?.shellId ?? null,
  });
}

/** Remove a passenger from the car that connection is riding. */
function releaseElevator(player) {
  if (!player.cabId) return;
  const car = elevatorSystem.car(player.cabId);
  const left = elevatorSystem.exit({ elevatorId: player.cabId, userId: player.userId });
  // A disconnect can happen while the doors are closed, when a normal alight
  // is refused. The passenger must still leave: otherwise the seat is held
  // forever and the cab slowly fills with ghosts.
  if (!left.ok && car) {
    const index = car.passengers.findIndex((passenger) => passenger.userId === player.userId);
    if (index >= 0) {
      car.passengers.splice(index, 1);
      car.updatedAt = Date.now();
    }
  }
  player.cabId = null;
}

function canRideCar(player, car) {
  if (car.access?.mode !== 'staff') return true;
  return ['staff', 'owner', 'admin', 'moderator'].includes(String(player.role ?? ''));
}

/**
 * Walk into a car. The shell is the car's own room id, the landing point is the
 * car's inside spawn, and the normal shell_state/shell messages keep the rest
 * of the client and every other player in agreement.
 */
function enterElevator(player, instance, msg) {
  const action = 'enter';
  const car = elevatorSystem.car(String(msg.elevatorId ?? ''));
  if (!car || !ELEVATOR_CAR_IDS.has(car.id)) {
    return elevatorResult(player, action, {
      ok: false,
      code: 'elevator_unknown',
      message: 'That lift car is not in service.',
    });
  }
  if (!canRideCar(player, car)) {
    return elevatorResult(player, action, { ok: false, code: 'shell_forbidden', message: 'This lift is staff only.' });
  }
  // The player must be standing on the floor the car is at. A modified client
  // cannot board a car that is somewhere else.
  const standing = Number(player.floor);
  if (Number.isInteger(standing) && standing !== Number(car.floor)) {
    return elevatorResult(player, action, {
      ok: false,
      code: 'elevator_absent',
      message: 'The lift is not on this floor.',
    });
  }
  if (player.cabId && player.cabId !== car.id) releaseElevator(player);
  const shell = shellById(car.shellId);
  if (!shell) {
    return elevatorResult(player, action, { ok: false, code: 'shell_not_found' });
  }
  const boarded = elevatorSystem.enter({
    elevatorId: car.id,
    userId: player.userId,
    name: player.name,
    // The landing is the floor the car is actually standing at; the module
    // refuses an absent car or closed doors against this floor.
    floor: car.floor,
  });
  if (!boarded.ok && boarded.code === 'doors_closed' && car.floor === standing && !car.travel) {
    // The player is at the doors, but the car has just finished its dwell. Hold
    // the car: reopen and ask the client to step in again, instead of a refusal
    // for a door that closed between two snapshots.
    elevatorSystem.call({
      bankId: car.bankId,
      floor: car.floor,
      direction: car.floor < Math.max(...car.levels.map((level) => level.number)) ? 'up' : 'down',
    });
    return elevatorResult(player, action, {
      ok: false,
      code: 'doors_reopening',
      elevatorId: car.id,
      message: 'Doors opening — step in again.',
    });
  }
  if (!boarded.ok) return elevatorResult(player, action, { ...boarded, elevatorId: car.id });

  const previous = player.shell ?? null;
  player.cabId = car.id;
  player.shell = shell.id;
  player.entry = null;
  player.shellSpawn = { ...boarded.spawn };
  player.x = boarded.spawn.x;
  player.z = boarded.spawn.z;
  if (Number.isFinite(boarded.spawn.yaw)) player.yaw = boarded.spawn.yaw;
  player.positioned = false;
  send(player.ws, {
    t: 'shell_state',
    shell: shell.id,
    name: shell.name,
    count: boarded.occupancy,
    capacity: shell.capacity,
    exits: shell.exits.map((exit) => exit.to),
    doorId: null,
    fromShell: previous,
    spawn: boarded.spawn,
  });
  broadcast(
    instance,
    {
      t: 'shell',
      connId: player.connId,
      userId: player.userId,
      shell: shell.id,
      name: shell.name,
      count: boarded.occupancy,
      capacity: shell.capacity,
      from: previous,
      doorId: null,
    },
    player.connId
  );
  elevatorResult(player, action, { ...boarded, elevatorId: car.id });
  sendElevatorState(instance);
}

/**
 * Step out at the floor the car is standing at, through the same doors. The
 * landing room is validated for access and capacity before the passenger is
 * removed, so a refused landing never strands them in a car with no record.
 */
function exitElevator(player, instance, msg) {
  const action = 'exit';
  const id = String(player.cabId ?? msg.elevatorId ?? '');
  const car = elevatorSystem.car(id);
  if (!car || !player.cabId) {
    return elevatorResult(player, action, { ok: false, code: 'not_inside', message: 'You are not in a lift.' });
  }
  const arrival = arrivalShellForLevel(car.floor);
  if (!arrival) {
    return elevatorResult(player, action, { ok: false, code: 'arrival_missing', floor: car.floor });
  }
  const landing = resolveShellEntry({
    shellId: arrival.id,
    actor: shellActorFor(player),
    players: uniquePlayers(instance),
    userId: player.userId,
    connId: player.connId,
    returning: true,
  });
  if (!landing.ok) return elevatorResult(player, action, { ...landing, elevatorId: car.id });
  const left = elevatorSystem.exit({ elevatorId: car.id, userId: player.userId });
  if (!left.ok) return elevatorResult(player, action, { ...left, elevatorId: car.id });

  const previous = player.shell ?? null;
  player.cabId = null;
  player.shell = arrival.id;
  player.entry = null;
  player.shellSpawn = { ...left.spawn };
  player.x = left.spawn.x;
  player.z = left.spawn.z;
  if (Number.isFinite(left.spawn.yaw)) player.yaw = left.spawn.yaw;
  player.positioned = false;
  player.lastExit = { room: previous, at: Date.now() };
  send(player.ws, {
    t: 'shell_state',
    shell: arrival.id,
    name: arrival.name,
    count: landing.count,
    capacity: arrival.capacity,
    exits: arrival.exits.map((exit) => exit.to),
    doorId: null,
    fromShell: previous,
    spawn: left.spawn,
  });
  broadcast(
    instance,
    {
      t: 'shell',
      connId: player.connId,
      userId: player.userId,
      shell: arrival.id,
      name: arrival.name,
      count: landing.count,
      capacity: arrival.capacity,
      from: previous,
      doorId: null,
    },
    player.connId
  );
  elevatorResult(player, action, { ok: true, elevatorId: car.id, floor: left.floor, shellId: arrival.id });
  sendElevatorState(instance);
}

function handleElevator(player, msg) {
  const instance = instances.get(player.instanceId);
  const action = String(msg?.action ?? '');
  if (process.env.LOFTLIFE_DEBUG_ELEVATOR) {
    console.log('[lift]', player.connId, player.userId, action, JSON.stringify(msg), 'instance=', player.instanceId);
  }
  if (!instance) {
    return elevatorResult(player, action, { ok: false, code: 'no_instance' });
  }
  if (action === 'call') {
    const result = elevatorSystem.call({
      bankId: String(msg.bankId ?? ''),
      floor: Number(msg.floor),
      direction: msg.direction,
    });
    elevatorResult(player, action, result);
    sendElevatorState(instance);
    return;
  }
  if (action === 'enter') return enterElevator(player, instance, msg);
  if (action === 'press') {
    // Guest access matches the landing directory: shared floors plus the
    // guest's own suite floor. The client also filters the buttons; this is the
    // authority that makes it true.
    if (player.isGuest) {
      const target = Number(msg.floor);
      const ownFloor = Math.floor(Number(player.guestRoom ?? 0) / 100);
      const allowed = [0, 1, 2, 10].includes(target) || target === ownFloor;
      if (!allowed) {
        return elevatorResult(player, action, {
          ok: false,
          code: 'shell_forbidden',
          message: 'Guests may ride to the Marketplace, the Lobby, Floor 2, the Roof and their own suite floor.',
        });
      }
    }
    const result = elevatorSystem.pressFloor({
      elevatorId: String(msg.elevatorId ?? ''),
      userId: player.userId,
      floor: Number(msg.floor),
    });
    elevatorResult(player, action, result);
    sendElevatorState(instance);
    return;
  }
  if (action === 'door') {
    const result = elevatorSystem.requestDoor({
      elevatorId: String(msg.elevatorId ?? ''),
      userId: player.userId,
      action: msg.door === 'close' ? 'close' : 'open',
    });
    elevatorResult(player, action, result);
    sendElevatorState(instance);
    return;
  }
  if (action === 'exit') return exitElevator(player, instance, msg);
  elevatorResult(player, action, { ok: false, code: 'bad_action', message: 'Unknown lift action.' });
}

function applyShell(player, raw, instance, options = {}) {
  if (!instance) return false;
  // Any other room transition ends the ride; a passenger can never stay in a
  // car's passenger list after standing somewhere else.
  if (player.cabId) releaseElevator(player);
  const requestedDoor = typeof options.doorId === 'string' && options.doorId ? options.doorId : null;

  // Leaving through the door that was used: the return point is the door's
  // own outside point, never a default spawn.
  if (options.exit === true) {
    let stored = player.entry;
    if (process.env.LOFTLIFE_DEBUG_SHELL) {
      console.log('[exit]', player.connId, 'shell=', player.shell, 'entry=', JSON.stringify(stored));
    }
    // A player inside a room can always leave it. If the door record was lost
    // (a reconnect, a stale client, a pose-driven re-entry), fall back to the
    // room's own entrance nearest to where the player stands.
    if (!stored?.doorId && player.shell) {
      let best = null;
      let bestDistance = Infinity;
      for (const candidate of shellDoors(player.shell)) {
        const distance = Math.hypot(player.x - candidate.inside.x, player.z - candidate.inside.z);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = candidate;
        }
      }
      if (best) stored = { doorId: best.doorId, fromShell: best.fromShell };
    }
    if (!stored?.doorId) {
      if (process.env.LOFTLIFE_DEBUG_SHELL) console.log('[exit-reject] no-door', player.shell);
      return false;
    }
    const back = exitSpawnFor(stored.doorId);
    if (process.env.LOFTLIFE_DEBUG_SHELL && (!back?.shellId || back.shellId === player.shell)) {
      console.log('[exit-reject] no-back', JSON.stringify(back), 'shell=', player.shell);
    }
    // Keep the door until the exit is committed, so a refused exit (a full or
    // forbidden hall) leaves the player able to try again.
    if (!back?.shellId || back.shellId === player.shell) return false;
    const shell = shellById(back.shellId);
    if (!shell) return false;
    player.entry = null;
    player.lastExitRoom = player.shell;
    const actor = shellActorFor(player);
    const result = resolveShellEntry({
      shellId: back.shellId,
      actor,
      players: uniquePlayers(instance),
      userId: player.userId,
      connId: player.connId,
      returning: true,
    });
    if (!result.ok) {
      if (process.env.LOFTLIFE_DEBUG_SHELL) console.log('[exit-refused]', result.code, result.message);
      player.entry = stored;
      rejectShell(player, result.code ?? 'shell_blocked', back.shellId, result.message);
      return false;
    }
    commitShell(player, instance, shell, result, {
      doorId: stored.doorId,
      fromShell: stored.fromShell,
      spawn: back.spawn,
    });
    // The client reconciles its shell from the avatar position on a 100 ms
    // tick. Until it has applied this landing the position still reads as the
    // room, so a re-entry request for the room just left would undo the exit.
    player.lastExit = { room: player.lastExitRoom ?? null, at: Date.now() };
    if (process.env.LOFTLIFE_DEBUG_SHELL) console.log('[exit-ok]', player.shell, JSON.stringify(back.spawn));
    return true;
  }

  if (raw === undefined) return false;
  if (raw === null || raw === '') {
    if (!player.shell) return false;
    const previous = player.shell;
    player.shell = null;
    player.entry = null;
    broadcast(instance, { t: 'shell', connId: player.connId, userId: player.userId, shell: null, from: previous }, player.connId);
    return true;
  }
  if (typeof raw !== 'string') return false;
  const shellId = raw.trim();
  if (!shellId || shellId === player.shell) return false;
  // Ignore the client's stale re-entry for one tick after an exit.
  if (player.lastExit && player.lastExit.room === shellId && Date.now() - player.lastExit.at < 1200) {
    return false;
  }
  if (shellId.length > 64) return false;
  const shell = shellById(shellId);
  if (!shell) {
    rejectShell(player, 'shell_not_found', shellId, 'That room is not part of Meridian.');
    return false;
  }
  const actor = shellActorFor(player);
  if (!shellCanEnter(shell, actor)) {
    rejectShell(player, 'shell_forbidden', shellId, `${shell.name} is not open to you.`);
    return false;
  }
  const result = resolveDoorTransition({
    shellId,
    doorId: requestedDoor,
    actor,
    players: uniquePlayers(instance),
    userId: player.userId,
    connId: player.connId,
  });
  if (!result.ok) {
    rejectShell(player, result.code ?? 'shell_blocked', shellId, result.message);
    return false;
  }
  // A pose-driven re-entry of the room the player just entered keeps that
  // door. Without this the door is forgotten and the Leave control has no way
  // out, which happens whenever a hall's rectangle briefly reads as the room.
  const currentDoor = player.entry?.doorId ? shellDoor(player.entry.doorId) : null;
  player.entry = result.doorId
    ? { doorId: result.doorId, fromShell: result.fromShell }
    : currentDoor && currentDoor.shellId === shellId
      ? player.entry
      : null;
  if (process.env.LOFTLIFE_DEBUG_SHELL) {
    console.log('[enter]', player.connId, shellId, 'door=', requestedDoor, 'entry=', JSON.stringify(player.entry));
  }
  commitShell(player, instance, shell, result, {
    doorId: result.doorId,
    fromShell: result.fromShell,
    spawn: result.spawn,
  });
  return true;
}

/**
 * Commit an accepted transition and tell the player and the room. The spawn is
 * server-authoritative: the same point is sent to the client and applied to the
 * presence record, so two clients cannot disagree about where a door put them.
 */
function commitShell(player, instance, shell, result, extra = {}) {
  const previous = player.shell ?? null;
  player.shell = shell.id;
  player.lastShellRejectedId = '';
  player.lastShellRejectedAt = 0;
  if (extra.spawn) {
    player.shellSpawn = { ...extra.spawn };
    player.x = extra.spawn.x;
    player.z = extra.spawn.z;
    if (Number.isFinite(extra.spawn.yaw)) player.yaw = extra.spawn.yaw;
  }
  send(player.ws, {
    t: 'shell_state',
    shell: shell.id,
    name: shell.name,
    count: result.count,
    capacity: result.capacity,
    exits: shell.exits.map((exit) => exit.to),
    doorId: extra.doorId ?? null,
    fromShell: extra.fromShell ?? previous,
    spawn: extra.spawn ?? null,
  });
  broadcast(
    instance,
    {
      t: 'shell',
      connId: player.connId,
      userId: player.userId,
      shell: shell.id,
      name: shell.name,
      count: result.count,
      capacity: result.capacity,
      from: previous,
      doorId: extra.doorId ?? null,
    },
    player.connId
  );
}

/** Occupancy of every shell a player could ask for, for the directory. */
export function instanceShellOccupancy(instanceId) {
  const instance = instances.get(instanceId);
  return instance ? shellOccupancy([...instance.members.values()]) : {};
}

/** Registry summary used by the health/presence endpoints. */
export function meridianShellSummary() {
  return shellSummary();
}

function handlePose(player, msg) {
  // While riding transit or travelling the server owns the position; client
  // poses are ignored so a modified client cannot steer a vehicle.
  if (player.riding || player.journey) return;
  // TheCity is under development. The same socket carries hotel multiplayer,
  // so it stays connected; a public account simply cannot report a world pose.
  if (String(msg.location ?? 'world') === 'world') {
    const access = accessForPlayer(player);
    if (!access.allowed) {
      msg.location = 'lobby';
      player.location = 'lobby';
      if (!player.worldAccessNotified) {
        player.worldAccessNotified = true;
        recordWorldAccess(player, access, 'gateway.pose');
        send(player.ws, {
          t: 'world_access',
          access: worldAccessPayload(access),
          code: 'world_under_development',
          message: worldAccessDeniedMessage(access),
        });
      }
    }
  }
  const instance = instances.get(player.instanceId) ?? null;
  // A shell change is a real network-location transition: the gateway validates
  // access and capacity, commits the new location, and tells the room.
  // Only the dedicated `shell` message may enter a room. A pose carries the
  // shell the client last displayed, which lags behind a door transition and a
  // reconnect; trusting it re-entered the room without its door and left the
  // player unable to leave again. An exit is still honoured here so a client
  // that reports it in a pose frame is not stuck.
  const shellChanged =
    msg.exit === true
      ? applyShell(player, msg.shell, instance, { doorId: msg.doorId, exit: true })
      : false;
  let nextX = clamp(Number(msg.x), MAX_CITY_COORD);
  let nextZ = clamp(Number(msg.z), MAX_CITY_COORD);
  // A door transition owns the landing point: the client's pre-transition pose
  // must not overwrite the spawn the authority just chose.
  if (shellChanged && player.shellSpawn) {
    nextX = player.shellSpawn.x;
    nextZ = player.shellSpawn.z;
    if (Number.isFinite(player.shellSpawn.yaw)) msg.yaw = player.shellSpawn.yaw;
    player.shellSpawn = null;
  }
  const location = String(msg.location ?? 'world');
  // FRIENDR's foundation room is a single 10×10 location capped at 15.
  // Check against the authoritative instance roster before committing the pose.
  const targetRoom = typeof msg.room === 'string' && /^[0-9]{1,8}$/.test(msg.room)
    ? msg.room
    : msg.room === null || msg.room === '' ? null : (player.room ?? null);
  const targetFloor = Number.isFinite(Number(msg.floor))
    ? Math.min(10, Math.max(0, Math.floor(Number(msg.floor))))
    : (player.floor ?? 1);
  const targetBucket = { location, floor: targetFloor, room: targetRoom, shell: player.shell ?? null };
  if ((location === 'room' || location === 'resident_room') && !player.shell && !sameLocationBucket(player, targetBucket)) {
    const occupants = instance
      ? uniquePlayers(instance).filter((other) => other.userId !== player.userId && sameLocationBucket(targetBucket, other)).length
      : 0;
    if (occupants >= 15) {
      fail(player.ws, 'location_full', 'This room is full (15/15).');
      return;
    }
  }
  // Portal transitions jump between separate coordinate spaces, so distance
  // across them is meaningless. Snap on a location change instead of treating
  // the jump as impossible movement and leaving the server pose stale.
  const locationChanged =
    (ALLOWED_LOCATIONS.has(location) && location !== player.location) || shellChanged;
  if (!player.positioned || locationChanged || now() - player.joinedAt < SPAWN_GRACE_MS) {
    // The client owns its spawn. World poses must not land inside the hotel
    // door. Room, lobby and airport coordinates are local and stay as sent.
    if (location === 'world') {
      const clear = findClearHotelSpawn(nextX, nextZ);
      nextX = clear.x;
      nextZ = clear.z;
    }
    player.positioned = true;
    player.lastPoseAt = now();
  } else {
    const elapsed = Math.max(1, Math.min(2_000, now() - player.lastPoseAt));
    const allowed = Math.max(MIN_STEP_ALLOWANCE, (MAX_SPEED * elapsed) / 1_000 + 0.75);
    const jump = Math.hypot(nextX - player.x, nextZ - player.z);
    if (jump > allowed) {
      player.teleportStrikes += 1;
      player.lastPoseAt = now();
      // Repeated impossible movement gets the connection dropped.
      if (player.teleportStrikes > 12) {
        fail(player.ws, 'kicked', 'Movement rejected by the server');
        player.ws.close(4002, 'movement');
      }
      return;
    }
  }
  player.teleportStrikes = Math.max(0, player.teleportStrikes - 1);
  player.lastPoseAt = now();
  player.x = nextX;
  player.z = nextZ;
  player.y = clamp(Number(msg.y), 3);
  player.yaw = Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : player.yaw;
  if (ALLOWED_LOCATIONS.has(msg.location)) player.location = msg.location;
  if (Number.isFinite(Number(msg.floor))) {
    // 10 is the Roof; the old clamp to 9 made a Bank A ride to the Roof
    // impossible to report.
    player.floor = Math.min(10, Math.max(0, Math.floor(Number(msg.floor))));
  }
  if (typeof msg.zone === 'string' && /^[a-z0-9/_-]{0,64}$/i.test(msg.zone)) player.zone = msg.zone;
  // Hotel suite identity. Every suite shares one local coordinate space, so a
  // seat is only occupied when the other player is in the same suite. Bounded
  // to a short numeric id so a modified client cannot inject state.
  if (typeof msg.room === 'string' && /^[0-9]{1,8}$/.test(msg.room)) player.room = msg.room;
  else if (msg.room === null || msg.room === '') player.room = null;
  // Opt-in map destination for group navigation. Only stable map ids travel;
  // a player who is not sharing clears it with null.
  if (typeof msg.destination === 'string' && /^(?:suite:\d{3}|floor:\d|building:[a-z0-9:/_-]{1,80})$/i.test(msg.destination)) {
    player.destination = msg.destination.slice(0, 90);
  } else if (msg.destination === null || msg.destination === '') {
    player.destination = null;
  }
  // Only the shared animation vocabulary is accepted. A modified client cannot
  // inject arbitrary labels that other players would then try to render.
  const emote = normalizeAnimation(msg.emote);
  if (emote) player.emote = emote;
  if (typeof msg.voice === 'boolean') player.voice = msg.voice;
  if (msg.voiceMode === 'whisper' || msg.voiceMode === 'say' || msg.voiceMode === 'shout') {
    player.voiceMode = msg.voiceMode;
  }
  player.lastSeen = now();
}

function movePlayerToUser(player, targetUserId) {
  for (const instance of instances.values()) {
    const target = [...instance.members.values()].find((m) => m.userId === targetUserId);
    if (!target) continue;
    if (instance.id === player.instanceId) {
      send(player.ws, { t: 'instance', instance: publicInstance(instance) });
      return true;
    }
    // Following a friend standing in the city would be a side door into the
    // closed world. Hotel and hallway positions remain joinable for everyone.
    if (instance.kind === 'city' && target.location === 'world') {
      const access = accessForPlayer(player);
      if (!access.allowed) {
        recordWorldAccess(player, access, 'gateway.joinFriend');
        fail(player.ws, 'world_under_development', worldAccessDeniedMessage(access));
        return false;
      }
      recordWorldAccess(player, access, 'gateway.joinFriend');
    }
    if (instance.members.size >= instance.capacity) {
      fail(player.ws, 'instance_full', 'That instance is full');
      return false;
    }
    leaveInstance(player);
    joinInstance(player, instance);
    return true;
  }
  fail(player.ws, 'offline', 'That player is not online right now');
  return false;
}

function handleJoinFriend(player, msg) {
  if (player.isGuest) return fail(player.ws, 'forbidden', 'Guest visitors cannot join friends');
  const handle = String(msg.handle ?? '').toLowerCase();
  const row = db.prepare('SELECT id FROM users WHERE handle = ?').get(handle);
  if (!row) return fail(player.ws, 'not_found', 'No player with that handle');
  movePlayerToUser(player, row.id);
}

function handleParty(player, msg) {
  if (player.isGuest) return fail(player.ws, 'forbidden', 'Guest visitors cannot use parties');
  const action = String(msg.action ?? '');
  if (action === 'create') {
    try {
      createParty(player.userId);
      pushParty(player.userId);
    } catch (error) {
      handlePartyError(player, error);
    }
    return;
  }
  if (action === 'invite') {
    try {
      const { party, invitedUserId } = inviteToParty(player.userId, msg.handle);
      broadcastParty(party);
      pushParty(invitedUserId);
    } catch (error) {
      handlePartyError(player, error);
    }
    return;
  }
  if (action === 'accept') {
    try {
      const party = acceptPartyInvite(player.userId);
      broadcastParty(party);
      pushParty(player.userId);
    } catch (error) {
      handlePartyError(player, error);
    }
    return;
  }
  if (action === 'leave') {
    const before = partyFor(player.userId);
    const formerMembers = before ? partyMemberIds(before.id) : [player.userId];
    try {
      leaveParty(player.userId);
    } catch (error) {
      return handlePartyError(player, error);
    }
    for (const memberId of formerMembers) pushParty(memberId);
    pushParty(player.userId);
    return;
  }
  if (action === 'kick') {
    const targetUserId = String(msg.userId ?? '');
    try {
      const party = kickFromParty(player.userId, targetUserId);
      broadcastParty(party);
      pushParty(targetUserId);
    } catch (error) {
      handlePartyError(player, error);
    }
    return;
  }
  if (action === 'join') {
    const party = partyFor(player.userId);
    if (!party) return fail(player.ws, 'not_in_party', 'Join or create a party first');
    const leaderId = party.leaderId === player.userId ? player.userId : party.leaderId;
    if (leaderId === player.userId) {
      return fail(player.ws, 'party_leader', 'You are the leader — your party joins you');
    }
    movePlayerToUser(player, leaderId);
    return;
  }
  fail(player.ws, 'bad_request', `Unknown party action: ${action}`);
}

function handleVoice(player, instance, msg) {
  if (player.isGuest) return fail(player.ws, 'forbidden', 'Guest visitors cannot use private voice signalling');
  if (!instance) return;
  if (!['offer', 'answer', 'ice'].includes(String(msg.kind))) {
    return fail(player.ws, 'bad_request', 'Unknown voice signal');
  }
  player.voiceBudget.push(now());
  player.voiceBudget = player.voiceBudget.filter((at) => now() - at < 10_000);
  if (player.voiceBudget.length > 250) {
    return fail(player.ws, 'rate_limited', 'Voice signalling rate limited');
  }
  const target = instance.members.get(String(msg.to ?? ''));
  if (!target || target.userId === player.userId) return;
  if (isBlockedBetween(player.userId, target.userId)) return;
  // Never signal a peer in another suite, floor or location; the client's
  // audio graph also refuses it, but the relay should not leak the offer.
  if (!isSameScene(player, target)) return;
  send(target.ws, {
    t: 'voice',
    from: { connId: player.connId, userId: player.userId, handle: player.handle, name: player.name },
    kind: String(msg.kind),
    data: msg.data ?? null,
  });
}

/**
 * Hotel room doorbells.
 *
 * A visitor can only reach a suite whose owner is online *and* standing in
 * their own room; the owner answers from inside the room and the visitor is
 * handed a read-only copy of the suite. Pending requests never outlive the
 * timeout, so a request cannot summon an owner who is offline.
 */
const doorbellRequests = new Map();

function findOnlinePlayer(userId) {
  for (const instance of instances.values()) {
    for (const candidate of instance.members.values()) {
      if (candidate.userId === userId) return candidate;
    }
  }
  return null;
}

function suiteForHotelRoom(roomNumber) {
  return db
    .prepare(
      `SELECT s.owner_id, s.number, s.floor, s.name, s.items_json, s.surfaces_json, s.mood,
              p.display_name, p.avatar_json
         FROM suites s
         LEFT JOIN profiles p ON p.user_id = s.owner_id
        WHERE s.number = ?
        LIMIT 1`
    )
    .get(String(roomNumber));
}

function suiteVisitPayload(suite) {
  return {
    userId: suite.owner_id,
    name: suite.display_name ?? 'Resident',
    roomNumber: suite.number,
    floor: Number(suite.floor),
    avatar: suite.avatar_json ? JSON.parse(suite.avatar_json) : null,
    items: JSON.parse(suite.items_json ?? '[]'),
    surfaces: JSON.parse(suite.surfaces_json ?? '{}'),
    mood: suite.mood ?? 'morning',
  };
}

function closeDoorbell(requestId, payload) {
  const request = doorbellRequests.get(requestId);
  if (!request) return;
  doorbellRequests.delete(requestId);
  if (request.timer) clearTimeout(request.timer);
  const visitor = findOnlinePlayer(request.visitorId);
  const owner = findOnlinePlayer(request.ownerId);
  if (visitor) send(visitor.ws, payload.visitor);
  if (owner) send(owner.ws, payload.owner);
}

function handleHotel(player, msg) {
  const action = String(msg.action ?? '');
  if (action === 'respond') {
    const requestId = String(msg.requestId ?? '');
    const request = doorbellRequests.get(requestId);
    if (!request) return;
    if (request.ownerId !== player.userId) {
      return fail(player.ws, 'forbidden', 'Only the suite owner can answer that doorbell');
    }
    const accept = msg.accept === true;
    doorbellRequests.delete(requestId);
    if (request.timer) clearTimeout(request.timer);
    const visitor = findOnlinePlayer(request.visitorId);
    if (!visitor) return;
    if (!accept) {
      send(visitor.ws, {
        t: 'hotel',
        action: 'declined',
        requestId,
        roomNumber: request.roomNumber,
      });
      send(player.ws, { t: 'hotel', action: 'resolved', requestId, accepted: false });
      return;
    }
    const suite = suiteForHotelRoom(request.roomNumber);
    if (!suite) {
      send(visitor.ws, {
        t: 'hotel',
        action: 'unavailable',
        roomNumber: request.roomNumber,
        reason: 'not_found',
      });
      return;
    }
    // The accepted doorbell is the visitor's key to that suite shell.
    grantSuiteVisit(request.visitorId, request.roomNumber);
    send(visitor.ws, {
      t: 'hotel',
      action: 'granted',
      requestId,
      room: suiteVisitPayload(suite),
    });
    send(player.ws, { t: 'hotel', action: 'resolved', requestId, accepted: true });
    return;
  }

  if (action === 'cancel') {
    const requestId = String(msg.requestId ?? '');
    const request = doorbellRequests.get(requestId);
    if (!request || request.visitorId !== player.userId) return;
    closeDoorbell(requestId, {
      visitor: { t: 'hotel', action: 'cancelled', requestId },
      owner: { t: 'hotel', action: 'cancelled', requestId },
    });
    return;
  }

  if (action !== 'ring') return fail(player.ws, 'bad_request', 'Unknown doorbell action');
  const roomNumber = String(msg.roomNumber ?? '');
  if (!isDoorbellRoomNumber(roomNumber)) {
    return fail(player.ws, 'bad_request', 'That is not a hotel suite number');
  }
  if (player.isGuest) {
    return send(player.ws, {
      t: 'hotel',
      action: 'unavailable',
      roomNumber,
      reason: 'guest',
    });
  }
  const suite = suiteForHotelRoom(roomNumber);
  const owner = suite ? findOnlinePlayer(suite.owner_id) : null;
  const availability = doorbellAvailability({
    suite,
    requesterId: player.userId,
    requesterIsGuest: player.isGuest,
    ownerOnline: Boolean(owner),
    ownerLocation: owner?.location ?? null,
  });
  if (!availability.ok) {
    return send(player.ws, {
      t: 'hotel',
      action: 'unavailable',
      roomNumber,
      reason: availability.reason,
      message: DOORBELL_REASON_TEXT[availability.reason] ?? '',
    });
  }
  if (!owner) {
    return send(player.ws, {
      t: 'hotel',
      action: 'unavailable',
      roomNumber,
      reason: 'offline',
      message: DOORBELL_REASON_TEXT.offline,
    });
  }
  // One pending request per visitor, so a player cannot spam every suite.
  for (const [id, existing] of doorbellRequests) {
    if (existing.visitorId === player.userId) {
      closeDoorbell(id, {
        visitor: { t: 'hotel', action: 'cancelled', requestId: id },
        owner: { t: 'hotel', action: 'cancelled', requestId: id },
      });
    }
  }
  const requestId = crypto.randomUUID();
  const expiresAt = now() + DOORBELL_TIMEOUT_MS;
  const timer = setTimeout(() => {
    closeDoorbell(requestId, {
      visitor: { t: 'hotel', action: 'expired', requestId, roomNumber },
      owner: { t: 'hotel', action: 'expired', requestId, roomNumber },
    });
  }, DOORBELL_TIMEOUT_MS);
  timer.unref?.();
  doorbellRequests.set(requestId, {
    id: requestId,
    ownerId: suite.owner_id,
    visitorId: player.userId,
    roomNumber,
    expiresAt,
    timer,
  });
  send(player.ws, { t: 'hotel', action: 'ringing', requestId, roomNumber, expiresAt });
  send(owner.ws, {
    t: 'hotel',
    action: 'ring',
    requestId,
    roomNumber,
    expiresAt,
    from: {
      userId: player.userId,
      handle: player.handle,
      name: player.isGuest ? `Guest User - ${player.name}` : player.name,
    },
  });
}

function handleTransit(player, msg) {
  if (msg.action === 'board') {
    try {
      const result = boardRider(player, player.instanceId, {
        lineId: msg.lineId,
        stopId: msg.stopId,
      });
      ensureFleet(player.instanceId);
      send(player.ws, {
        t: 'transit',
        riding: {
          vehicleId: result.vehicle.id,
          lineId: result.line.id,
          seat: result.seat,
          label: result.line.label,
          kind: result.line.kind,
        },
        vehicles: vehiclesFor(player.instanceId),
      });
    } catch (error) {
      handlePartyError(player, error);
    }
    return;
  }
  if (msg.action === 'hailTaxi') {
    try {
      const result = boardTaxi(player, player.instanceId, msg.vehicleId);
      send(player.ws, {
        t: 'transit',
        riding: {
          vehicleId: result.vehicle.id,
          lineId: 'taxi',
          seat: result.seat,
          label: result.line.label,
          kind: 'taxi',
        },
        taxi: result.taxi,
        vehicles: vehiclesFor(player.instanceId),
      });
    } catch (error) {
      handlePartyError(player, error);
    }
    return;
  }
  if (msg.action === 'taxiDestination') {
    try {
      const result = assignTaxiDestination(player, msg.destinationId);
      send(player.ws, {
        t: 'transit',
        taxi: {
          state: result.taxi.state,
          destinationId: result.taxi.destinationId,
          destinationLabel: result.taxi.destinationLabel,
          destinations: [],
          etaSeconds: result.etaSeconds,
        },
        vehicles: vehiclesFor(player.instanceId),
      });
    } catch (error) {
      handlePartyError(player, error);
    }
    return;
  }
  if (msg.action === 'exit') {
    if (!player.riding) return;
    const exited = exitRider(player);
    send(player.ws, {
      t: 'transit',
      riding: null,
      exited,
      vehicles: vehiclesFor(player.instanceId),
    });
    return;
  }
  fail(player.ws, 'bad_request', 'Unknown transit action');
}

function handleTravel(player, msg) {
  if (msg.action === 'start') {
    const access = accessForPlayer(player);
    try {
      const journey = startJourney(player, {
        mode: msg.mode,
        destinationId: msg.destinationId,
        access,
      });
      send(player.ws, { t: 'travel', action: 'boarding', journey });
    } catch (error) {
      // Refusals into the closed city are auditable, not just an error toast.
      if (!access.allowed && error?.message === worldAccessDeniedMessage(access)) {
        recordWorldAccess(player, access, 'gateway.travel');
      }
      handlePartyError(player, error);
    }
    return;
  }
  if (msg.action === 'cancel') {
    if (!player.journey) return;
    const mode = player.journey.mode;
    releaseJourney(player);
    player.location = mode === 'air' ? 'airport' : 'world';
    send(player.ws, { t: 'travel', action: 'cancelled', mode });
    return;
  }
  fail(player.ws, 'bad_request', 'Unknown travel action');
}

export function attachRealtime(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 16 * 1024 });

  wss.on('connection', (ws, req) => {
    /** @type {any} */
    const player = {
      ws,
      connId: `c_${Math.random().toString(36).slice(2, 10)}`,
      userId: null,
      handle: null,
      email: null,
      role: 'player',
      name: 'Resident',
      avatar: null,
      instanceId: null,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      emote: 'idle',
      location: 'world',
      room: null,
      lastSeen: now(),
      lastPoseAt: now(),
      joinedAt: now(),
      positioned: false,
      lastChatAt: 0,
      chatBudget: [],
      mediaRecent: [],
      doorBudget: [],
      poseCount: 0,
      poseWindowStart: now(),
      teleportStrikes: 0,
      voice: false,
      voiceMode: 'say',
      voiceBudget: [],
      avatarSignature: '',
      lastAppearanceAt: 0,
      riding: null,
      transitLineId: null,
      transitSeat: null,
      journey: null,
      ip: req.socket.remoteAddress,
      isGuest: false,
      worldAccessNotified: false,
      requestedInstance: null,
    };

    const requestUrl = new URL(req.url ?? '/ws', 'http://loftlife.local');
    const rawInstance = requestUrl.searchParams.get('instance');
    const requestedInstance = rawInstance === null ? null : resolveInstance(rawInstance);
    if (rawInstance !== null && !requestedInstance) {
      fail(ws, 'invalid_instance', 'Unknown realtime instance');
      ws.close(1008, 'invalid_instance');
      return;
    }
    player.requestedInstance = requestedInstance;

    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
      player.lastSeen = now();
    });

    const helloTimer = setTimeout(() => {
      if (!player.userId) ws.close(4001, 'hello required');
    }, 10_000);
    helloTimer.unref?.();

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return fail(ws, 'bad_json', 'Malformed message');
      }
      if (!msg || typeof msg !== 'object') return fail(ws, 'bad_message', 'Malformed message');

      if (msg.t === 'hello') {
        if (player.userId) return;
        const token = String(msg.token ?? '');
        let user = null;
        let guest = null;
        try {
          user = userForToken(token);
        } catch (error) {
          return fail(ws, error.code ?? 'suspended', error.message ?? 'Account unavailable');
        }
        if (!user) guest = guestForToken(token);
        if (!user && !guest) return fail(ws, 'unauthorized', 'Sign in to play online');

        const place = msg.place && typeof msg.place === 'object' ? msg.place : { kind: 'city' };
        const requested = player.requestedInstance;
        if (guest) {
          if ((requested && requested !== CITY_INSTANCE) || place.kind === 'world') {
            fail(ws, 'forbidden', 'Guest sessions can only enter TheCity');
            ws.close(1008, 'guest_city_only');
            return;
          }
          player.isGuest = true;
          player.userId = guest.id;
          player.role = 'guest';
          player.guestRoom = guest.roomNumber;
          player.handle = 'guest';
          player.name = guest.displayName;
          // Guest avatars are client-local (not account profiles); accept only
          // the known visual fields so every viewer receives the same outfit.
          player.avatar = guestAvatarFromMessage(msg.avatar);
        } else {
          const profile = profileFor(user.id);
          player.userId = user.id;
          player.handle = user.handle;
          player.email = user.email ?? null;
          // The main-world gate re-reads this from the account on every entry;
          // the client never supplies a role.
          player.role = user.role ?? 'player';
          player.name = profile.name;
          player.avatar = profile.avatar;
        }
        player.avatarSignature = JSON.stringify(player.avatar ?? null);
        clearTimeout(helloTimer);

        if (requested && requested !== CITY_INSTANCE) {
          const worldId = requested.slice('world:'.length);
          if (place.kind !== 'world' || String(place.worldId ?? '') !== worldId) {
            return fail(ws, 'forbidden', 'That instance does not match this place');
          }
          const world = db.prepare('SELECT * FROM worlds WHERE id = ?').get(worldId);
          if (!world) return fail(ws, 'not_found', 'That world no longer exists');
          if (!canEnterWorld(world, user.id)) {
            return fail(ws, 'forbidden', 'You do not have access to that world');
          }
          const instance = worldInstance(`world:${world.id}`, world.id, world.max_visitors);
          joinInstance(player, instance);
        } else if (requested === CITY_INSTANCE) {
          if (place.kind === 'world') {
            return fail(ws, 'forbidden', 'That instance does not match this place');
          }
          joinHotelTransport(player);
        } else if (place.kind === 'world') {
          // Legacy sockets without an instance query keep the old behaviour.
          const world = db.prepare('SELECT * FROM worlds WHERE id = ?').get(String(place.worldId ?? ''));
          if (!world) return fail(ws, 'not_found', 'That world no longer exists');
          if (!canEnterWorld(world, user.id)) {
            return fail(ws, 'forbidden', 'You do not have access to that world');
          }
          joinInstance(player, worldInstance(`world:${world.id}`, world.id, world.max_visitors));
        } else {
          joinHotelTransport(player);
        }
        player.lastSeen = now();
        return;
      }

      if (!player.userId) return fail(ws, 'unauthorized', 'Send hello first');
      player.lastSeen = now();

      switch (msg.t) {
        case 'shell': {
          applyShell(player, msg.shell, instances.get(player.instanceId), {
            doorId: msg.doorId,
            exit: msg.exit === true,
          });
          player.lastSeen = now();
          return;
        }
        case 'elevator':
          return handleElevator(player, msg);
        case 'pose': {
          player.poseCount += 1;
          if (now() - player.poseWindowStart > 1000) {
            player.poseWindowStart = now();
            player.poseCount = 1;
          }
          if (player.poseCount > MAX_POSE_PER_SECOND) return;
          handlePose(player, msg);
          return;
        }
        case 'appearance':
          return handleAppearance(player, msg);
        case 'chat':
          return handleChat(player, instances.get(player.instanceId), msg);
        case 'joinFriend':
          return handleJoinFriend(player, msg);
        case 'party':
          return handleParty(player, msg);
        case 'hotel':
          return handleHotel(player, msg);
        case 'guest_layout':
          return handleGuestLayout(player, msg);
        case 'room':
          return handleRoomLayout(player, msg);
        case 'fixture':
          return handleFixture(player, msg);
        case 'door':
          return handleDoor(player, msg);
        case 'voice':
          return handleVoice(player, instances.get(player.instanceId), msg);
        case 'transit':
          return handleTransit(player, msg);
        case 'travel':
          return handleTravel(player, msg);
        case 'media': {
          const instance = instances.get(player.instanceId);
          const result = handleInstanceMedia(instance, player, msg, now());
          if (result.error) {
            return send(player.ws, {
              t: 'media_error',
              code: result.error.code,
              message: result.error.message,
              spaceId: result.spaceId,
            });
          }
          if (result.snapshot) {
            return send(player.ws, {
              t: 'media_snapshot',
              spaceId: result.spaceId,
              devices: result.snapshot,
            });
          }
          if (result.device) {
            broadcast(instance, { t: 'media', spaceId: result.spaceId, device: result.device });
          }
          return;
        }
        case 'leave': {
          leaveInstance(player);
          player.userId = null;
          return ws.close(4000, 'left');
        }
        case 'ping':
          return send(ws, { t: 'pong', at: now() });
        default:
          return fail(ws, 'unknown_type', `Unknown message type: ${msg.t}`);
      }
    });

    ws.on('close', () => {
      clearTimeout(helloTimer);
      if (player.userId) leaveInstance(player);
    });
    ws.on('error', () => {
      // Socket errors are followed by close; nothing else to clean up.
    });
  });

  let lastTick = now();
  let lastElevatorStep = now();
  let elevatorTicks = 0;
  const tick = setInterval(() => {
    const timestamp = now();
    const byInstance = new Map();
    for (const instance of instances.values()) {
      byInstance.set(instance.id, uniquePlayers(instance));
    }
    stepTransit(timestamp, lastTick, (instanceId) => byInstance.get(instanceId) ?? []);
    lastTick = timestamp;
    for (const instance of instances.values()) {
      const players = byInstance.get(instance.id) ?? [];
      for (const player of players) {
        const event = advanceJourney(player, timestamp);
        if (event) send(player.ws, event);
      }
      const vehicles = vehiclesFor(instance.id, timestamp);
      // Ambient buses, trains and taxis always exist, so even a solo player
      // receives the moving fleet.
      const views = players.map(playerView);
      broadcast(instance, {
        t: 'snapshot',
        instanceId: instance.id,
        at: timestamp,
        players: views,
        vehicles,
      });
    }
    // The lift authority runs on its own 250 ms cadence, using the real
    // elapsed time so a slow tick can never speed a car up. State goes out at
    // 2 Hz, and immediately after any action.
    const elevatorElapsed = timestamp - lastElevatorStep;
    if (elevatorElapsed >= ELEVATOR_STEP_MS) {
      lastElevatorStep = timestamp;
      elevatorSystem.step(elevatorElapsed);
      elevatorTicks += 1;
      if (elevatorTicks % 2 === 0) {
        for (const instance of instances.values()) broadcast(instance, elevatorStatePayload(timestamp));
      }
    }
  }, TICK_MS);
  tick.unref?.();

  const heartbeat = setInterval(() => {
    for (const instance of instances.values()) {
      for (const player of [...instance.members.values()]) {
        if (player.ws.readyState !== player.ws.OPEN) {
          leaveInstance(player);
          continue;
        }
        if (timestamp() - player.lastSeen > IDLE_TIMEOUT_MS) {
          player.ws.terminate();
          leaveInstance(player);
        }
      }
    }
  }, 20_000);
  heartbeat.unref?.();

  function timestamp() {
    return now();
  }

  // Stop the clock as soon as the HTTP server stops accepting work. The
  // WebSocketServer's own 'close' waits for every client, so a tick can still
  // fire during shutdown and touch a database the caller has already closed.
  const stopClocks = () => {
    clearInterval(tick);
    clearInterval(heartbeat);
    // No passenger list may outlive the process that owned it.
    for (const instance of instances.values()) {
      for (const player of instance.members.values()) releaseElevator(player);
    }
  };
  httpServer.on('close', stopClocks);
  wss.on('close', stopClocks);

  return wss;
}

export function presenceSnapshot() {
  const perInstance = [...instances.values()].map(publicInstance);
  return {
    online: perInstance.reduce((total, instance) => total + instance.count, 0),
    instances: perInstance,
    cityCapacity: cityCapacity(),
    // Meridian occupancy: every shell with at least one occupant, plus the
    // registry summary. Counts come from live instance members, so a closed
    // socket can never leave a ghost count behind.
    meridian: meridianShellSummary(),
    shells: instanceShellOccupancy(CITY_INSTANCE),
  };
}

export function isEditableWorld(instanceId, userId) {
  const instance = instances.get(instanceId);
  if (!instance || instance.kind !== 'world') return false;
  const world = db.prepare('SELECT * FROM worlds WHERE id = ?').get(instance.worldId);
  return canEditWorld(world, userId);
}
