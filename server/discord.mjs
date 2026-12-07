/**
 * Discord account linking (Node/SQLite development backend).
 *
 * Mirrors the Cloudflare Worker implementation and shares its rules from
 * `shared/discord-link.mjs`. The LoftLife account, not Discord, stays the
 * source of truth: a link is a verified association between `users.id` and a
 * Discord snowflake, never an account of its own.
 */
import { randomUUID } from 'node:crypto';
import express from 'express';
import { db, now, tx } from './db.mjs';
import { requireAuth } from './auth.mjs';
import { ApiError, conflict, notFound, tooMany } from './errors.mjs';
import {
  DISCORD_ID_RE,
  LINK_CODE_TTL_MS,
  formatLinkCode,
  generateLinkCode,
  hashLinkCode,
  linkView,
  normalizeLinkCode,
  sanitizeDiscordUsername,
  verifyServiceSignature,
} from '../shared/discord-link.mjs';

const CODE_COOLDOWN_MS = 20_000;
const STAFF_ROLE_MAP = {
  founder: 'founder',
  director: 'director',
  management: 'management',
  administrator: 'administrator',
  moderator: 'moderator',
  support: 'support',
  admin: 'administrator',
  staff: 'support',
};

function staffRoleFor(user) {
  const role = String(user?.role ?? '').toLowerCase();
  return STAFF_ROLE_MAP[role] ?? null;
}

/**
 * Player status is the live account, not a Discord role. A suspended account
 * is not a player.
 */
function playerFor(row) {
  if (!row) return false;
  return Number(row.suspended_until ?? 0) <= now();
}

/**
 * City Creator is authorized by approved city ownership in the game database.
 * Discord never decides this.
 */
function cityCreatorFor(userId) {
  if (!userId) return false;
  try {
    return Boolean(
      db
        .prepare(
          "SELECT 1 FROM worlds WHERE owner_id = ? AND status IN ('live','available') LIMIT 1"
        )
        .get(userId)
    );
  } catch {
    // Older development databases may not have the status column yet.
    return false;
  }
}

const SYNC_ACTION_RE = /^[a-z0-9._-]{1,64}$/i;
const MAX_SYNC_EVENTS = 25;

function sanitizeSyncEvent(event) {
  const action = String(event?.action ?? '').trim();
  const detail = String(event?.detail ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .slice(0, 400);
  return { action: SYNC_ACTION_RE.test(action) ? action : 'role.sync', detail };
}

function linkRowFor(userId) {
  return (
    db
      .prepare(
        `SELECT l.user_id, l.discord_user_id, l.discord_username, l.linked_at, u.handle, p.display_name,
                u.role, COALESCE(u.suspended_until, 0) AS suspended_until
           FROM discord_links l
           JOIN users u ON u.id = l.user_id
           LEFT JOIN profiles p ON p.user_id = l.user_id
          WHERE l.user_id = ?`
      )
      .get(userId) ?? null
  );
}

export function linkStatusFor(userId) {
  const row = linkRowFor(userId);
  if (!row) return linkView({ linked: false });
  return linkView({
    linked: true,
    handle: row.handle,
    displayName: row.display_name ?? row.handle,
    discordUserId: row.discord_user_id,
    discordUsername: row.discord_username,
    linkedAt: row.linked_at,
    staffRole: staffRoleFor(row),
    seniorModerator: false,
    player: playerFor(row),
    cityCreator: cityCreatorFor(row.user_id),
    suspendedUntil: row.suspended_until,
  });
}

export async function createLinkCode(userId) {
  const latest = db
    .prepare('SELECT created_at FROM discord_link_codes WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(userId);
  const at = now();
  if (latest && at - latest.created_at < CODE_COOLDOWN_MS) {
    throw tooMany('Wait a few seconds before generating another code.');
  }
  const code = generateLinkCode();
  const codeHash = await hashLinkCode(code);
  tx(() => {
    db.prepare('DELETE FROM discord_link_codes WHERE user_id = ? OR expires_at <= ?').run(userId, at);
    db.prepare(
      'INSERT INTO discord_link_codes (code_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
    ).run(codeHash, userId, at, at + LINK_CODE_TTL_MS);
  });
  const display = formatLinkCode(code);
  return {
    code: display,
    expiresAt: at + LINK_CODE_TTL_MS,
    instructions: `In the LoftLife Discord server run: /link code:${display}`,
  };
}

export function unlinkUser(userId) {
  const row = db
    .prepare('DELETE FROM discord_links WHERE user_id = ? RETURNING discord_user_id')
    .get(userId);
  db.prepare('DELETE FROM discord_link_codes WHERE user_id = ?').run(userId);
  return { unlinked: Boolean(row), discordUserId: row?.discord_user_id ?? null };
}

export function lookupByDiscordId(discordUserId) {
  if (!DISCORD_ID_RE.test(String(discordUserId ?? ''))) {
    throw notFound('No link for that Discord account.');
  }
  const row = db
    .prepare(
      `SELECT l.user_id, l.discord_username, l.linked_at, u.handle, p.display_name,
              u.role, COALESCE(u.suspended_until, 0) AS suspended_until
         FROM discord_links l
         JOIN users u ON u.id = l.user_id
         LEFT JOIN profiles p ON p.user_id = l.user_id
        WHERE l.discord_user_id = ?`
    )
    .get(String(discordUserId));
  if (!row) return linkView({ linked: false });
  return linkView({
    linked: true,
    handle: row.handle,
    displayName: row.display_name ?? row.handle,
    discordUserId: String(discordUserId),
    discordUsername: row.discord_username,
    linkedAt: row.linked_at,
    staffRole: staffRoleFor(row),
    seniorModerator: false,
    player: playerFor(row),
    cityCreator: cityCreatorFor(row.user_id),
    suspendedUntil: row.suspended_until,
  });
}

export function unlinkByDiscordId(discordUserId) {
  const row = db
    .prepare('DELETE FROM discord_links WHERE discord_user_id = ? RETURNING user_id')
    .get(String(discordUserId ?? ''));
  return { unlinked: Boolean(row), userId: row?.user_id ?? null };
}

export async function verifyDiscordLink({ code, discordUserId, discordUsername }) {
  const normalized = normalizeLinkCode(code);
  if (!normalized) throw new ApiError(404, 'invalid_code', 'That code is invalid or has expired.');
  if (!DISCORD_ID_RE.test(String(discordUserId ?? ''))) throw notFound('Invalid Discord user ID.');

  const codeHash = await hashLinkCode(normalized);
  const entry = db
    .prepare(
      `SELECT c.user_id, c.expires_at, c.consumed_at, u.handle, u.role,
              COALESCE(u.suspended_until, 0) AS suspended_until, p.display_name
         FROM discord_link_codes c
         JOIN users u ON u.id = c.user_id
         LEFT JOIN profiles p ON p.user_id = c.user_id
        WHERE c.code_hash = ?`
    )
    .get(codeHash);
  if (!entry || entry.consumed_at || entry.expires_at <= now()) {
    throw new ApiError(404, 'invalid_code', 'That code is invalid or has expired.');
  }
  if (entry.suspended_until > now()) {
    throw new ApiError(403, 'suspended', 'That LoftLife account is suspended.');
  }

  const discordTaken = db
    .prepare('SELECT user_id FROM discord_links WHERE discord_user_id = ?')
    .get(String(discordUserId));
  if (discordTaken && discordTaken.user_id !== entry.user_id) {
    throw conflict('That Discord account is already linked to another LoftLife account.');
  }
  const userTaken = db.prepare('SELECT discord_user_id FROM discord_links WHERE user_id = ?').get(entry.user_id);
  if (userTaken && userTaken.discord_user_id !== String(discordUserId)) {
    throw conflict('That LoftLife account is already linked to a different Discord account. Unlink it first.');
  }

  const at = now();
  const username = sanitizeDiscordUsername(discordUsername);
  tx(() => {
    db.prepare(
      `INSERT INTO discord_links (user_id, discord_user_id, discord_username, linked_at, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET
         discord_user_id = excluded.discord_user_id,
         discord_username = excluded.discord_username,
         updated_at = excluded.updated_at`
    ).run(entry.user_id, String(discordUserId), username, at, at);
    db.prepare('UPDATE discord_link_codes SET consumed_at = ? WHERE code_hash = ?').run(at, codeHash);
    db.prepare('DELETE FROM discord_link_codes WHERE user_id = ? AND consumed_at IS NULL').run(entry.user_id);
  });

  return linkView({
    linked: true,
    handle: entry.handle,
    displayName: entry.display_name ?? entry.handle,
    discordUserId: String(discordUserId),
    discordUsername: username,
    linkedAt: at,
    staffRole: staffRoleFor(entry),
    seniorModerator: false,
    player: true,
    cityCreator: cityCreatorFor(entry.user_id),
    suspendedUntil: 0,
  });
}

/** Service-to-service middleware for the bot. */
export function createServiceAuth(secret) {
  return async (req, res, next) => {
    if (!secret) {
      return res.status(503).json({ error: 'Discord linking is not configured.', code: 'unconfigured' });
    }
    const timestamp = String(req.get('x-loftlife-timestamp') ?? '');
    const signature = String(req.get('x-loftlife-signature') ?? '');
    const signedBody = req.rawBody && req.rawBody.length > 0
      ? req.rawBody
      : `${req.method} ${req.originalUrl}`;
    const result = await verifyServiceSignature({ secret, timestamp, signature, body: signedBody });
    if (!result.ok) {
      return res.status(401).json({ error: 'Invalid service signature.', code: 'unauthorized' });
    }
    return next();
  };
}

export function createDiscordRouter({ writeLimiter, serviceSecret = process.env.DISCORD_SERVICE_SECRET } = {}) {
  const router = express.Router();
  const limiter = writeLimiter ?? ((_req, _res, next) => next());

  router.get('/status', requireAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(linkStatusFor(req.user.id));
  });

  router.post('/link/code', requireAuth, limiter, async (req, res, next) => {
    try {
      res.status(201).json(await createLinkCode(req.user.id));
    } catch (error) {
      next(error);
    }
  });

  router.delete('/link', requireAuth, limiter, (req, res) => {
    res.json(unlinkUser(req.user.id));
  });

  router.use('/service', createServiceAuth(serviceSecret));

  router.get('/service/lookup', (req, res, next) => {
    try {
      res.json(lookupByDiscordId(String(req.query.discordUserId ?? '')));
    } catch (error) {
      next(error);
    }
  });

  router.post('/service/verify', async (req, res, next) => {
    try {
      const body = req.body ?? {};
      res.json(
        await verifyDiscordLink({
          code: body.code,
          discordUserId: body.discordUserId,
          discordUsername: body.discordUsername,
        })
      );
    } catch (error) {
      next(error);
    }
  });

  router.post('/service/unlink', (req, res) => {
    res.json(unlinkByDiscordId(String(req.body?.discordUserId ?? '')));
  });

  // Append-only role synchronization audit. The gateway reports what it
  // actually changed in Discord; the platform joins it to the linked account.
  router.post('/service/audit', (req, res) => {
    const discordUserId = String(req.body?.discordUserId ?? '');
    if (!DISCORD_ID_RE.test(discordUserId)) {
      return res.status(400).json({ error: 'Invalid Discord user ID.', code: 'invalid_input' });
    }
    const events = Array.isArray(req.body?.events)
      ? req.body.events.slice(0, MAX_SYNC_EVENTS).map(sanitizeSyncEvent)
      : [];
    const link = db
      .prepare('SELECT user_id FROM discord_links WHERE discord_user_id = ?')
      .get(discordUserId);
    const insert = db.prepare(
      'INSERT INTO discord_role_sync_audit (id, user_id, discord_user_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const at = now();
    tx(() => {
      for (const event of events) {
        insert.run(randomUUID(), link?.user_id ?? null, discordUserId, event.action, event.detail, at);
      }
    });
    return res.json({ ok: true, recorded: events.length });
  });

  return router;
}

