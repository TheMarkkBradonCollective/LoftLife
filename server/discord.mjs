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

/* -------------------------- Discord records -------------------------- */

const TICKET_STATUSES = ['open', 'assigned', 'pending', 'closed'];
const ANNOUNCEMENT_STATUSES = ['draft', 'approved', 'published', 'failed'];
const TICKET_ID_RE = /^[A-Za-z0-9_-]{4,48}$/;
const TICKET_CATEGORY_RE = /^[a-z][a-z0-9-]{1,32}$/;
const SNOWFLAKE_RE = /^\d{15,25}$/;
const MAX_TRANSCRIPT = 4000;
const MAX_NOTE = 1000;

function cleanText(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);
}

function limitParam(raw, fallback = 50, max = 100) {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) return fallback;
  return Math.min(value, max);
}

function linkedUserIdFor(discordUserId) {
  const row = db
    .prepare('SELECT user_id FROM discord_links WHERE discord_user_id = ?')
    .get(String(discordUserId));
  return row?.user_id ?? null;
}

function ticketView(row) {
  return {
    id: row.id,
    userId: row.user_id ?? null,
    discordUserId: row.discord_user_id,
    category: row.category,
    subject: row.subject ?? '',
    status: row.status,
    assigneeDiscordId: row.assignee_discord_id ?? null,
    threadId: row.thread_id ?? '',
    channelId: row.channel_id ?? '',
    transcript: row.transcript ?? '',
    openedAt: Number(row.opened_at),
    updatedAt: Number(row.updated_at),
    closedAt: row.closed_at == null ? null : Number(row.closed_at),
  };
}

function announcementView(row) {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body ?? '',
    version: row.version ?? '',
    status: row.status,
    approvedAt: Number(row.approved_at),
    publishedAt: row.published_at == null ? null : Number(row.published_at),
    discordMessageId: row.discord_message_id ?? null,
    error: row.error ?? '',
  };
}

/**
 * Upsert a ticket record. The LoftLife account behind a Discord id is resolved
 * from the link table; a client-supplied user id is never trusted.
 */
function upsertTicket(input = {}) {
  const id = String(input.id ?? '');
  if (!TICKET_ID_RE.test(id)) throw new ApiError(400, 'invalid_input', 'Invalid ticket ID.');
  const discordUserId = String(input.discordUserId ?? '');
  if (!DISCORD_ID_RE.test(discordUserId)) {
    throw new ApiError(400, 'invalid_input', 'Invalid Discord user ID.');
  }
  const category = cleanText(input.category, 32);
  if (!TICKET_CATEGORY_RE.test(category)) {
    throw new ApiError(400, 'invalid_input', 'Invalid ticket category.');
  }
  const status = cleanText(input.status, 16) || 'open';
  if (!TICKET_STATUSES.includes(status)) {
    throw new ApiError(400, 'invalid_input', 'Invalid ticket status.');
  }
  const assignee = input.assigneeDiscordId ? String(input.assigneeDiscordId) : null;
  if (assignee && !DISCORD_ID_RE.test(assignee)) {
    throw new ApiError(400, 'invalid_input', 'Invalid assignee Discord user ID.');
  }
  const threadId = cleanText(input.threadId, 25);
  const channelId = cleanText(input.channelId, 25);
  if (threadId && !SNOWFLAKE_RE.test(threadId)) {
    throw new ApiError(400, 'invalid_input', 'Invalid thread ID.');
  }
  if (channelId && !SNOWFLAKE_RE.test(channelId)) {
    throw new ApiError(400, 'invalid_input', 'Invalid channel ID.');
  }
  const at = now();
  const openedAt = Number.isFinite(Number(input.openedAt)) && Number(input.openedAt) > 0
    ? Number(input.openedAt)
    : at;
  const closedAt = status === 'closed'
    ? (Number.isFinite(Number(input.closedAt)) && Number(input.closedAt) > 0 ? Number(input.closedAt) : at)
    : null;

  const row = db
    .prepare(
      `INSERT INTO discord_tickets
         (id,user_id,discord_user_id,category,subject,status,assignee_discord_id,thread_id,channel_id,transcript,opened_at,updated_at,closed_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT (id) DO UPDATE SET
         category = excluded.category,
         subject = excluded.subject,
         status = excluded.status,
         assignee_discord_id = excluded.assignee_discord_id,
         thread_id = excluded.thread_id,
         channel_id = excluded.channel_id,
         transcript = excluded.transcript,
         updated_at = excluded.updated_at,
         closed_at = excluded.closed_at
       RETURNING *`
    )
    .get(
      id,
      linkedUserIdFor(discordUserId),
      discordUserId,
      category,
      cleanText(input.subject, 200),
      status,
      assignee,
      threadId,
      channelId,
      cleanText(input.transcript, MAX_TRANSCRIPT),
      openedAt,
      at,
      closedAt
    );
  return ticketView(row);
}

function listTickets({ discordUserId = '', status = '', limit } = {}) {
  const rawUser = String(discordUserId ?? '');
  if (rawUser && !DISCORD_ID_RE.test(rawUser)) {
    throw new ApiError(400, 'invalid_input', 'Invalid Discord user ID.');
  }
  const rawStatus = String(status ?? '');
  if (rawStatus && !TICKET_STATUSES.includes(rawStatus)) {
    throw new ApiError(400, 'invalid_input', 'Invalid ticket status.');
  }
  const capped = limitParam(limit, 50, 100);
  const clauses = [];
  const params = [];
  if (rawUser) {
    clauses.push('discord_user_id = ?');
    params.push(rawUser);
  }
  if (rawStatus) {
    clauses.push('status = ?');
    params.push(rawStatus);
  } else if (!rawUser) {
    clauses.push("status IN ('open','assigned','pending')");
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  params.push(capped);
  return db
    .prepare(`SELECT * FROM discord_tickets ${where} ORDER BY opened_at DESC LIMIT ?`)
    .all(...params)
    .map(ticketView);
}

function addTicketNote({ ticketId, authorDiscordId, body } = {}) {
  const id = String(ticketId ?? '');
  if (!TICKET_ID_RE.test(id)) throw new ApiError(400, 'invalid_input', 'Invalid ticket ID.');
  const author = String(authorDiscordId ?? '');
  if (!DISCORD_ID_RE.test(author)) {
    throw new ApiError(400, 'invalid_input', 'Invalid author Discord user ID.');
  }
  const note = cleanText(body, MAX_NOTE);
  if (!note) throw new ApiError(400, 'invalid_input', 'A note needs text.');
  const ticket = db.prepare('SELECT id FROM discord_tickets WHERE id = ?').get(id);
  if (!ticket) throw notFound('That ticket does not exist.');
  const noteId = randomUUID();
  const at = now();
  db.prepare(
    'INSERT INTO discord_ticket_notes (id, ticket_id, author_discord_id, body, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(noteId, id, author, note, at);
  return { id: noteId, ticketId: id, authorDiscordId: author, body: note, createdAt: at };
}

function updateTicket(action, input = {}) {
  const id = String(input.ticketId ?? '');
  if (!TICKET_ID_RE.test(id)) throw new ApiError(400, 'invalid_input', 'Invalid ticket ID.');
  const at = now();
  let row;
  if (action === 'close') {
    const transcript = input.transcript === undefined ? null : cleanText(input.transcript, MAX_TRANSCRIPT);
    row = db
      .prepare(
        `UPDATE discord_tickets
            SET status = 'closed', closed_at = ?, updated_at = ?,
                transcript = COALESCE(?, transcript)
          WHERE id = ?
          RETURNING *`
      )
      .get(at, at, transcript, id);
  } else if (action === 'reopen') {
    row = db
      .prepare(
        `UPDATE discord_tickets
            SET status = 'open', closed_at = NULL, updated_at = ?
          WHERE id = ?
          RETURNING *`
      )
      .get(at, id);
  } else {
    const assignee = String(input.assigneeDiscordId ?? '');
    if (!DISCORD_ID_RE.test(assignee)) {
      throw new ApiError(400, 'invalid_input', 'Invalid assignee Discord user ID.');
    }
    row = db
      .prepare(
        `UPDATE discord_tickets
            SET status = 'assigned', assignee_discord_id = ?, updated_at = ?
          WHERE id = ?
          RETURNING *`
      )
      .get(assignee, at, id);
  }
  if (!row) throw notFound('That ticket does not exist.');
  return ticketView(row);
}

/**
 * Claim approved announcements. One statement selects approved rows and flips
 * them to published, so a restart or a second gateway cannot post twice and a
 * draft can never be claimed.
 */
function claimAnnouncements(limit) {
  const capped = limitParam(limit, 10, 50);
  const at = now();
  return db
    .prepare(
      `UPDATE discord_announcements
          SET status = 'published', published_at = ?, updated_at = ?
        WHERE status = 'approved'
          AND id IN (
            SELECT id FROM discord_announcements
             WHERE status = 'approved'
             ORDER BY approved_at ASC
             LIMIT ?
          )
        RETURNING id, kind, title, body, version, approved_at`
    )
    .all(at, at, capped)
    .map((row) => ({
      id: row.id,
      kind: row.kind,
      title: row.title,
      body: row.body ?? '',
      version: row.version ?? '',
      approvedAt: Number(row.approved_at),
    }));
}

function announcementResult({ id, ok, messageId, error } = {}) {
  const cleanId = cleanText(id, 64);
  if (!cleanId) throw new ApiError(400, 'invalid_input', 'An announcement id is required.');
  const at = now();
  if (ok === true) {
    const cleanMessageId = cleanText(messageId, 25);
    if (cleanMessageId && !SNOWFLAKE_RE.test(cleanMessageId)) {
      throw new ApiError(400, 'invalid_input', 'Invalid Discord message ID.');
    }
    const row = db
      .prepare(
        `UPDATE discord_announcements
            SET discord_message_id = ?, error = '', updated_at = ?
          WHERE id = ?
          RETURNING id`
      )
      .get(cleanMessageId || null, at, cleanId);
    if (!row) throw notFound('That announcement does not exist.');
    return { ok: true };
  }
  const row = db
    .prepare(
      `UPDATE discord_announcements
          SET status = 'failed', error = ?, updated_at = ?
        WHERE id = ?
        RETURNING id`
    )
    .get(cleanText(error, 300), at, cleanId);
  if (!row) throw notFound('That announcement does not exist.');
  return { ok: true };
}

function listAnnouncements({ status = '', limit } = {}) {
  const rawStatus = String(status ?? '');
  if (rawStatus && !ANNOUNCEMENT_STATUSES.includes(rawStatus)) {
    throw new ApiError(400, 'invalid_input', 'Invalid announcement status.');
  }
  const capped = limitParam(limit, 50, 100);
  const rows = rawStatus
    ? db
        .prepare('SELECT * FROM discord_announcements WHERE status = ? ORDER BY approved_at DESC LIMIT ?')
        .all(rawStatus, capped)
    : db.prepare('SELECT * FROM discord_announcements ORDER BY approved_at DESC LIMIT ?').all(capped);
  return rows.map(announcementView);
}

function recordRoleSync(discordUserId, events) {
  if (!DISCORD_ID_RE.test(String(discordUserId ?? ''))) {
    throw new ApiError(400, 'invalid_input', 'Invalid Discord user ID.');
  }
  const sanitized = Array.isArray(events) ? events.slice(0, MAX_SYNC_EVENTS).map(sanitizeSyncEvent) : [];
  const userId = linkedUserIdFor(discordUserId);
  const insert = db.prepare(
    'INSERT INTO discord_role_sync_audit (id, user_id, discord_user_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const at = now();
  tx(() => {
    for (const event of sanitized) {
      insert.run(randomUUID(), userId, String(discordUserId), event.action, event.detail, at);
    }
  });
  return sanitized.length;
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
  router.post('/service/audit', (req, res, next) => {
    try {
      const recorded = recordRoleSync(req.body?.discordUserId, req.body?.events);
      res.json({ ok: true, recorded });
    } catch (error) {
      next(error);
    }
  });

  // Alias used by the current gateway; identical append-only audit trail.
  router.post('/service/role-sync', (req, res, next) => {
    try {
      const recorded = recordRoleSync(req.body?.discordUserId, req.body?.events);
      res.json({ ok: true, recorded });
    } catch (error) {
      next(error);
    }
  });

  /* ------------------------------ tickets ------------------------------ */

  router.post('/service/tickets', (req, res, next) => {
    try {
      res.json({ ok: true, ticket: upsertTicket(req.body?.ticket) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/service/tickets', (req, res, next) => {
    try {
      res.json({
        tickets: listTickets({
          discordUserId: req.query.discordUserId,
          status: req.query.status,
          limit: req.query.limit,
        }),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/service/tickets/note', (req, res, next) => {
    try {
      res.json({ ok: true, note: addTicketNote(req.body) });
    } catch (error) {
      next(error);
    }
  });

  router.post('/service/tickets/close', (req, res, next) => {
    try {
      res.json({ ok: true, ticket: updateTicket('close', req.body) });
    } catch (error) {
      next(error);
    }
  });

  router.post('/service/tickets/reopen', (req, res, next) => {
    try {
      res.json({ ok: true, ticket: updateTicket('reopen', req.body) });
    } catch (error) {
      next(error);
    }
  });

  router.post('/service/tickets/assign', (req, res, next) => {
    try {
      res.json({ ok: true, ticket: updateTicket('assign', req.body) });
    } catch (error) {
      next(error);
    }
  });

  /* --------------------------- announcements --------------------------- */

  router.post('/service/announcements/claim', (req, res, next) => {
    try {
      res.json({
        items: claimAnnouncements(req.body?.limit).map((row) => ({
          id: row.id,
          kind: row.kind,
          title: row.title,
          body: row.body,
          version: row.version,
          status: 'approved',
          approvedAt: Number(row.approved_at),
        })),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/service/announcements/result', (req, res, next) => {
    try {
      res.json(announcementResult(req.body));
    } catch (error) {
      next(error);
    }
  });

  router.get('/service/announcements', (req, res, next) => {
    try {
      res.json({
        announcements: listAnnouncements({ status: req.query.status, limit: req.query.limit }),
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

