/**
 * Edge media commands. Permissions and playback math stay in shared/media.mjs.
 * Suites and lofts persist on Neon. Public screens live in Durable Object storage.
 */
import {
  classifySpace,
  isSpaceId,
  mediaSpaceOnInstance,
  publishMedia,
  resolveAccessDecision,
  runMediaCommand,
  spaceKey,
} from '../../shared/media.mjs';

type Sql = { query(query: string, params?: unknown[]): Promise<unknown[]> };
type Row = Record<string, unknown>;
type Stored = { deviceId: string; spaceId: string; [key: string]: unknown };

export interface EdgeMediaPlayer {
  userId: string;
  name: string;
  isGuest?: boolean;
  mediaRecent?: number[];
}

export interface EdgeMediaMessage {
  action?: unknown;
  spaceId?: unknown;
  deviceId?: unknown;
  [key: string]: unknown;
}

async function friends(sql: Sql, a: string, b: string) {
  if (!a || !b || a === b) return false;
  const rows = await sql.query(
    "SELECT 1 FROM ll_friendships WHERE status='accepted' AND ((a=$1 AND b=$2) OR (a=$2 AND b=$1)) LIMIT 1",
    [a, b]
  );
  return rows.length > 0;
}

async function invited(sql: Sql, worldId: string, userId: string) {
  const rows = await sql.query(
    'SELECT 1 FROM ll_world_invites WHERE world_id=$1 AND user_id=$2 LIMIT 1',
    [worldId, userId]
  );
  return rows.length > 0;
}

export async function lookupEdgeMediaAccess(sql: Sql, userId: string, isGuest: boolean, spaceId: string) {
  const spaceClass = classifySpace(spaceId);
  if (!spaceClass) return { access: 'private' as const, allowed: false, persist: null, key: null };
  if (spaceClass === 'public') return { access: 'public' as const, allowed: true, persist: null, key: null };

  if (spaceClass === 'suite') {
    const number = spaceKey(spaceId);
    const rows = (await sql.query(
      'SELECT id, owner_id, is_public FROM ll_suites WHERE number=$1 LIMIT 1',
      [number]
    )) as Row[];
    const row = rows[0];
    if (!row) {
      const decision = resolveAccessDecision({
        spaceClass,
        isOwner: !isGuest && Boolean(userId),
        isGuest,
      });
      return { ...decision, persist: null, key: null };
    }
    const decision = resolveAccessDecision({
      spaceClass,
      isPublic: Boolean(row.is_public),
      isOwner: row.owner_id === userId,
      isPermitted: (await invited(sql, String(row.id), userId)) || (await friends(sql, String(row.owner_id), userId)),
      isGuest,
    });
    return { ...decision, persist: 'suite' as const, key: number };
  }

  const worldId = spaceKey(spaceId);
  const worlds = (await sql.query(
    'SELECT id, owner_id, access FROM ll_worlds WHERE id=$1 LIMIT 1',
    [worldId]
  )) as Row[];
  const world = worlds[0];
  if (!world) return { access: 'private' as const, allowed: false, persist: null, key: null };
  const roles = world.owner_id === userId
    ? [{ role: 'owner' }]
    : (await sql.query(
        'SELECT role FROM ll_world_collaborators WHERE world_id=$1 AND user_id=$2 LIMIT 1',
        [world.id, userId]
      )) as Row[];
  const permitted =
    Boolean(roles[0]) ||
    (await invited(sql, String(world.id), userId)) ||
    (world.access === 'friends' && (await friends(sql, String(world.owner_id), userId)));
  const decision = resolveAccessDecision({
    spaceClass,
    isPublic: world.access === 'public',
    isOwner: world.owner_id === userId,
    isPermitted: permitted,
    isGuest,
  });
  return { ...decision, persist: 'world' as const, key: worldId };
}

async function readPersisted(sql: Sql, spaceId: string) {
  if (!isSpaceId(spaceId)) return {};
  const spaceClass = classifySpace(spaceId);
  const key = spaceKey(spaceId);
  try {
    const rows = spaceClass === 'suite'
      ? (await sql.query('SELECT media_json FROM ll_suites WHERE number=$1 LIMIT 1', [key])) as Row[]
      : spaceClass === 'world'
        ? (await sql.query('SELECT media_json FROM ll_worlds WHERE id=$1 LIMIT 1', [key])) as Row[]
        : [];
    const raw = rows[0]?.media_json;
    if (typeof raw !== 'string' || !raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, Stored>;
  } catch {
    return {};
  }
}

async function writePersisted(sql: Sql, persist: string | null, key: string | null, devices: Record<string, Stored>) {
  if (!persist || !key) return;
  const body = JSON.stringify(devices);
  try {
    if (persist === 'suite') {
      await sql.query('UPDATE ll_suites SET media_json=$1 WHERE number=$2', [body, key]);
    } else if (persist === 'world') {
      await sql.query('UPDATE ll_worlds SET media_json=$1 WHERE id=$2', [body, key]);
    }
  } catch {
    // A database that has not applied media_json yet keeps the live copy in DO storage.
  }
}

function devicesInSpace(media: Map<string, Stored>, spaceId: string, nowMs: number) {
  const list = [];
  for (const state of media.values()) {
    if (state?.spaceId !== spaceId) continue;
    const published = publishMedia(state, nowMs);
    if (published) list.push(published);
  }
  return list;
}

async function ensureSpaceLoaded(sql: Sql, media: Map<string, Stored>, loaded: Set<string>, spaceId: string) {
  if (loaded.has(spaceId)) return;
  loaded.add(spaceId);
  const saved = await readPersisted(sql, spaceId);
  for (const state of Object.values(saved)) {
    if (!state?.deviceId || media.has(state.deviceId)) continue;
    media.set(state.deviceId, state);
  }
}

export async function handleEdgeMedia({
  sql,
  media,
  loaded,
  instanceKind,
  instanceWorldId,
  player,
  message,
  nowMs,
}: {
  sql: Sql;
  media: Map<string, Stored>;
  loaded: Set<string>;
  instanceKind: string;
  instanceWorldId: string | null;
  player: EdgeMediaPlayer;
  message: EdgeMediaMessage;
  nowMs: number;
}) {
  const spaceId = typeof message?.spaceId === 'string' ? message.spaceId : '';
  if (!mediaSpaceOnInstance(instanceKind, instanceWorldId, spaceId)) {
    return { error: { code: 'bad_request', message: 'That screen is not in this room', spaceId } };
  }
  const access = await lookupEdgeMediaAccess(sql, player.userId, Boolean(player.isGuest), spaceId);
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
    if (access.access === 'private' && !access.allowed) return { snapshot: [], spaceId, dirty: false };
    await ensureSpaceLoaded(sql, media, loaded, spaceId);
    return { snapshot: devicesInSpace(media, spaceId, nowMs), spaceId, dirty: false };
  }
  await ensureSpaceLoaded(sql, media, loaded, spaceId);
  const existing = typeof message?.deviceId === 'string' ? media.get(message.deviceId) ?? null : null;
  const result = runMediaCommand({ state: existing, command: message, actor, access });
  if (Array.isArray(result.recent)) player.mediaRecent = result.recent;
  if (!result.ok) return { error: { code: result.code, message: result.error, spaceId }, dirty: false };
  if ('sync' in result) return { snapshot: [], spaceId, dirty: false };
  media.set(result.stored.deviceId, result.stored);
  const saved: Record<string, Stored> = {};
  for (const state of media.values()) {
    if (state?.spaceId === spaceId) saved[state.deviceId] = state;
  }
  await writePersisted(sql, access.persist, access.key, saved);
  return { device: result.state, spaceId, dirty: true };
}
