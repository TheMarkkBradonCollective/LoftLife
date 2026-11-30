/**
 * Room/world media persistence and permission lookups for the Node gateway.
 * The rules themselves live in shared/media.mjs so the Worker can share them.
 */
import { db } from './db.mjs';
import {
  classifySpace,
  isSpaceId,
  mediaSpaceOnInstance,
  publishMedia,
  resolveAccessDecision,
  runMediaCommand,
  spaceKey,
} from '../shared/media.mjs';

function areFriends(a, b) {
  if (!a || !b || a === b) return false;
  const [x, y] = a < b ? [a, b] : [b, a];
  return Boolean(
    db.prepare("SELECT 1 FROM friendships WHERE a = ? AND b = ? AND status = 'accepted'").get(x, y)
  );
}

function collaboratorRole(worldId, userId) {
  return (
    db.prepare('SELECT role FROM world_collaborators WHERE world_id = ? AND user_id = ?').get(worldId, userId)
      ?.role ?? null
  );
}

function isInvited(worldId, userId) {
  return Boolean(
    db.prepare('SELECT 1 AS hit FROM world_invites WHERE world_id = ? AND user_id = ?').get(worldId, userId)
  );
}

/**
 * @returns {{ access: 'public'|'private', allowed: boolean, persist: 'suite'|'world'|null, key: string|null }}
 */
export function lookupMediaAccess(userId, isGuest, spaceId) {
  const spaceClass = classifySpace(spaceId);
  if (!spaceClass) return { access: 'private', allowed: false, persist: null, key: null };
  if (spaceClass === 'public') {
    return { access: 'public', allowed: true, persist: null, key: null };
  }

  if (spaceClass === 'suite') {
    const number = spaceKey(spaceId);
    const row = db.prepare('SELECT id, owner_id, is_public FROM suites WHERE number = ?').get(number);
    if (!row) {
      // A local room that has not been written yet. The signed-in player may
      // run it ephemerally; guests and strangers may not.
      const decision = resolveAccessDecision({
        spaceClass,
        isOwner: !isGuest && Boolean(userId),
        isGuest,
      });
      return { ...decision, persist: null, key: null };
    }
    const decision = resolveAccessDecision({
      spaceClass,
      isPublic: row.is_public === 1,
      isOwner: row.owner_id === userId,
      isPermitted: isInvited(row.id, userId) || areFriends(row.owner_id, userId),
      isGuest,
    });
    return { ...decision, persist: 'suite', key: number };
  }

  const worldId = spaceKey(spaceId);
  const world = db.prepare('SELECT id, owner_id, access FROM worlds WHERE id = ?').get(worldId);
  if (!world) return { access: 'private', allowed: false, persist: null, key: null };
  const role = world.owner_id === userId ? 'owner' : collaboratorRole(world.id, userId);
  const permitted =
    Boolean(role) ||
    isInvited(world.id, userId) ||
    (world.access === 'friends' && areFriends(world.owner_id, userId));
  const decision = resolveAccessDecision({
    spaceClass,
    isPublic: world.access === 'public',
    isOwner: world.owner_id === userId,
    isPermitted: permitted,
    isGuest,
  });
  return { ...decision, persist: 'world', key: worldId };
}

export function readPersistedMedia(spaceId) {
  if (!isSpaceId(spaceId)) return {};
  const spaceClass = classifySpace(spaceId);
  const key = spaceKey(spaceId);
  let raw = null;
  if (spaceClass === 'suite') {
    raw = db.prepare('SELECT media_json FROM suites WHERE number = ?').get(key)?.media_json;
  } else if (spaceClass === 'world') {
    raw = db.prepare('SELECT media_json FROM worlds WHERE id = ?').get(key)?.media_json;
  }
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

export function writePersistedMedia(persist, key, devices) {
  if (!persist || !key) return;
  const body = JSON.stringify(devices);
  if (persist === 'suite') {
    db.prepare('UPDATE suites SET media_json = ? WHERE number = ?').run(body, key);
  } else if (persist === 'world') {
    db.prepare('UPDATE worlds SET media_json = ? WHERE id = ?').run(body, key);
  }
}

export function devicesInSpace(mediaMap, spaceId, nowMs) {
  const list = [];
  for (const state of mediaMap.values()) {
    if (state?.spaceId !== spaceId) continue;
    const published = publishMedia(state, nowMs);
    if (published) list.push(published);
  }
  return list;
}

/** Load a space into the instance map once, without clobbering live state. */
export function ensureSpaceLoaded(instance, spaceId) {
  instance.loadedMedia ??= new Set();
  if (instance.loadedMedia.has(spaceId)) return;
  instance.loadedMedia.add(spaceId);
  const saved = readPersistedMedia(spaceId);
  for (const state of Object.values(saved)) {
    if (!state?.deviceId || instance.media.has(state.deviceId)) continue;
    instance.media.set(state.deviceId, state);
  }
}

export function persistSpace(instance, spaceId, access) {
  if (!access?.persist || !access.key) return;
  const devices = {};
  for (const state of instance.media.values()) {
    if (state?.spaceId === spaceId) devices[state.deviceId] = state;
  }
  writePersistedMedia(access.persist, access.key, devices);
}

/**
 * One client media message. Returns either an error, a snapshot for `sync`,
 * or the device to broadcast. The instance map keeps the stored (not rendered)
 * state so a restart can resume the same offset.
 */
export function handleInstanceMedia(instance, player, message, nowMs) {
  const spaceId = typeof message?.spaceId === 'string' ? message.spaceId : '';
  if (!instance || !mediaSpaceOnInstance(instance.kind, instance.worldId, spaceId)) {
    return { error: { code: 'bad_request', message: 'That screen is not in this room', spaceId } };
  }
  const access = lookupMediaAccess(player.userId, Boolean(player.isGuest), spaceId);
  const actor = {
    userId: player.userId,
    name: player.name,
    now: nowMs,
    recent: player.mediaRecent ?? [],
  };
  if (message?.action === 'sync') {
    const checked = runMediaCommand({
      state: null,
      command: message,
      actor,
      access: { access: 'public', allowed: true },
    });
    if (!checked.ok) return { error: { code: checked.code, message: checked.error, spaceId } };
    if (access.access === 'private' && !access.allowed) return { snapshot: [], spaceId };
    ensureSpaceLoaded(instance, spaceId);
    return { snapshot: devicesInSpace(instance.media, spaceId, nowMs), spaceId };
  }
  ensureSpaceLoaded(instance, spaceId);
  const existing = message?.deviceId ? instance.media.get(message.deviceId) ?? null : null;
  const result = runMediaCommand({ state: existing, command: message, actor, access });
  if (Array.isArray(result.recent)) player.mediaRecent = result.recent;
  if (!result.ok) return { error: { code: result.code, message: result.error, spaceId } };
  instance.media.set(result.stored.deviceId, result.stored);
  persistSpace(instance, spaceId, access);
  return { device: result.state, spaceId };
}
