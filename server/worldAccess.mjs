/**
 * Server-side main-world access for the Node gateway.
 *
 * `shared/world-access.mjs` owns the rules; this module resolves the account's
 * current role from the database (never from the client), records every
 * authorized entry and every refusal in the append-only audit log, and answers
 * the public capability endpoint.
 */
import { audit, db } from './db.mjs';
import {
  canEnterMainWorld,
  worldAccessPayload,
} from '../shared/world-access.mjs';

/** Current role for an account id, or 'player'. */
export function roleForUserId(userId) {
  if (!userId) return 'player';
  try {
    return (
      db.prepare('SELECT role FROM users WHERE id = ?').get(String(userId))?.role ?? 'player'
    );
  } catch {
    return 'player';
  }
}

/**
 * Access for one live gateway player. The role is re-read from the account so
 * a promotion takes effect on the next entry without a client trust change.
 * @param {{ userId?: string | null, role?: string | null, handle?: string | null, email?: string | null, isGuest?: boolean } | null | undefined} player
 */
export function accessForPlayer(player) {
  if (!player) return canEnterMainWorld({ isGuest: true });
  const role = player.isGuest ? 'guest' : roleForUserId(player.userId) ?? player.role;
  return canEnterMainWorld({
    role,
    handle: player.handle,
    email: player.email,
    isGuest: Boolean(player.isGuest),
  });
}

/**
 * Append-only audit trail. `allowed` entries are recorded once per entry into
 * the city; refusals are recorded every time they are attempted.
 *
 * @param {{ userId?: string | null, handle?: string | null, isGuest?: boolean } | null | undefined} player
 * @param {ReturnType<typeof canEnterMainWorld>} access
 * @param {string} source e.g. 'gateway.join', 'gateway.joinFriend', 'http.destinations'
 */
export function recordWorldAccess(player, access, source) {
  const actorId = player?.userId ? String(player.userId) : 'guest';
  const action = access.allowed ? 'world.access.granted' : 'world.access.denied';
  try {
    audit(
      actorId,
      action,
      JSON.stringify({
        source,
        role: access.role,
        reason: access.reason,
        allowed: access.allowed,
        handle: player?.handle ?? null,
        isGuest: Boolean(player?.isGuest),
      })
    );
  } catch {
    // Auditing must never block gameplay; the refusal itself already stands.
  }
}

/**
 * Capability payload for the HTTP API. `userId` may be absent (guest).
 * @param {{ userId?: string | null, handle?: string | null, email?: string | null, isGuest?: boolean } | null | undefined} actor
 */
export function worldAccessForActor(actor) {
  if (!actor?.userId) return worldAccessPayload({ isGuest: true });
  return worldAccessPayload({
    role: roleForUserId(actor.userId),
    handle: actor.handle,
    email: actor.email,
    isGuest: Boolean(actor.isGuest),
  });
}
