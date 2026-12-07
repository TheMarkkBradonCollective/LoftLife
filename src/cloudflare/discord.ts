/**
 * Discord account linking for the edge API (Neon).
 *
 * Player routes use the normal signed-in session. Bot routes are service
 * requests signed with `DISCORD_SERVICE_SECRET` (HMAC over timestamp + body);
 * without that secret they answer 503 instead of silently trusting callers.
 */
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
} from '../../shared/discord-link.mjs';

type Sql = { query(query: string, params?: unknown[]): Promise<unknown[]> };
type User = { id: string; handle: string; role: string; display_name?: string; suspended_until?: number };
type Row = Record<string, unknown>;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
function fail(message: string, status: number, code: string) {
  return json({ error: message, code }, status);
}
function isSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

const STAFF_ROLES = ['founder', 'director', 'management', 'administrator', 'moderator', 'support'];

// The tables also ship in migrations/0013_discord_links.sql; creating them
// on first use keeps linking working if a deployment lands before the
// migration is applied. `IF NOT EXISTS` makes this a no-op afterwards.
let schemaReady: Promise<void> | null = null;
async function ensureSchema(sql: Sql) {
  schemaReady ??= (async () => {
    await sql.query(
      `CREATE TABLE IF NOT EXISTS ll_discord_links (
         user_id TEXT PRIMARY KEY REFERENCES ll_accounts(id) ON DELETE CASCADE,
         discord_user_id TEXT NOT NULL UNIQUE,
         discord_username TEXT NOT NULL DEFAULT '',
         linked_at BIGINT NOT NULL,
         updated_at BIGINT NOT NULL
       )`
    );
    await sql.query(
      `CREATE TABLE IF NOT EXISTS ll_discord_link_codes (
         code_hash TEXT PRIMARY KEY,
         user_id TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
         created_at BIGINT NOT NULL,
         expires_at BIGINT NOT NULL,
         consumed_at BIGINT
       )`
    );
    await sql.query(
      `CREATE TABLE IF NOT EXISTS ll_discord_role_sync_audit (
         id TEXT PRIMARY KEY,
         user_id TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
         discord_user_id TEXT NOT NULL,
         action TEXT NOT NULL,
         detail TEXT NOT NULL DEFAULT '',
         created_at BIGINT NOT NULL
       )`
    );
    await sql.query('CREATE UNIQUE INDEX IF NOT EXISTS ll_discord_links_discord ON ll_discord_links(discord_user_id)');
    await sql.query('CREATE INDEX IF NOT EXISTS ll_discord_link_codes_user ON ll_discord_link_codes(user_id, created_at DESC)');
    await sql.query('CREATE INDEX IF NOT EXISTS ll_discord_role_sync_audit_user ON ll_discord_role_sync_audit(user_id, created_at DESC)');
    await sql.query('CREATE INDEX IF NOT EXISTS ll_discord_role_sync_audit_created ON ll_discord_role_sync_audit(created_at DESC)');

    // Support tickets: the private conversation lives in a Discord thread; this
    // row is the durable record, notes are append-only children.
    await sql.query(
      `CREATE TABLE IF NOT EXISTS ll_discord_tickets (
         id                  TEXT PRIMARY KEY,
         user_id             TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
         discord_user_id     TEXT NOT NULL,
         category            TEXT NOT NULL,
         subject             TEXT NOT NULL DEFAULT '',
         status              TEXT NOT NULL DEFAULT 'open',
         assignee_discord_id TEXT,
         thread_id           TEXT NOT NULL DEFAULT '',
         channel_id          TEXT NOT NULL DEFAULT '',
         transcript          TEXT NOT NULL DEFAULT '',
         opened_at           BIGINT NOT NULL,
         updated_at          BIGINT NOT NULL,
         closed_at           BIGINT
       )`
    );
    await sql.query(
      `CREATE TABLE IF NOT EXISTS ll_discord_ticket_notes (
         id                 TEXT PRIMARY KEY,
         ticket_id          TEXT NOT NULL REFERENCES ll_discord_tickets(id) ON DELETE CASCADE,
         author_discord_id  TEXT NOT NULL,
         body               TEXT NOT NULL,
         created_at         BIGINT NOT NULL
       )`
    );
    await sql.query(
      `CREATE TABLE IF NOT EXISTS ll_discord_announcements (
         id                 TEXT PRIMARY KEY,
         kind               TEXT NOT NULL,
         title              TEXT NOT NULL,
         body               TEXT NOT NULL DEFAULT '',
         version            TEXT NOT NULL DEFAULT '',
         status             TEXT NOT NULL DEFAULT 'approved',
         approved_at        BIGINT NOT NULL,
         published_at       BIGINT,
         discord_message_id TEXT,
         error              TEXT NOT NULL DEFAULT '',
         updated_at         BIGINT NOT NULL
       )`
    );
    await sql.query('CREATE INDEX IF NOT EXISTS ll_discord_tickets_user ON ll_discord_tickets(discord_user_id, opened_at DESC)');
    await sql.query('CREATE INDEX IF NOT EXISTS ll_discord_tickets_status ON ll_discord_tickets(status, updated_at DESC)');
    await sql.query('CREATE INDEX IF NOT EXISTS ll_discord_ticket_notes_ticket ON ll_discord_ticket_notes(ticket_id, created_at)');
    await sql.query('CREATE INDEX IF NOT EXISTS ll_discord_announcements_status ON ll_discord_announcements(status, approved_at)');
  })().catch((error) => {
    schemaReady = null;
    throw error;
  });
  return schemaReady;
}

const SENIOR_MODERATOR_DEPARTMENTS = ['head-moderator', 'moderation-lead', 'moderation-head'];

/* ------------------------- Discord service records ------------------------ */

const TICKET_STATUSES = ['open', 'assigned', 'pending', 'closed'];
const ANNOUNCEMENT_STATUSES = ['draft', 'approved', 'published', 'failed'];
const TICKET_ID_RE = /^[A-Za-z0-9_-]{4,48}$/;
const TICKET_CATEGORY_RE = /^[a-z][a-z0-9-]{1,32}$/;
const SNOWFLAKE_RE = /^\d{15,25}$/;
const MAX_TRANSCRIPT = 4000;
const MAX_NOTE = 1000;

/** Strip control characters and clamp length; nothing here is interpreted. */
function cleanText(value: unknown, max: number): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);
}

function limitParam(raw: unknown, fallback = 50, max = 100): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) return fallback;
  return Math.min(value, max);
}

async function linkedUserId(sql: Sql, discordUserId: string): Promise<string | null> {
  const rows = (await sql.query(
    'SELECT user_id FROM ll_discord_links WHERE discord_user_id=$1 LIMIT 1',
    [discordUserId]
  )) as Array<{ user_id: string }>;
  return rows[0]?.user_id ?? null;
}

function ticketView(row: Row) {
  return {
    id: String(row.id),
    userId: row.user_id == null ? null : String(row.user_id),
    discordUserId: String(row.discord_user_id),
    category: String(row.category),
    subject: String(row.subject ?? ''),
    status: String(row.status),
    assigneeDiscordId: row.assignee_discord_id == null ? null : String(row.assignee_discord_id),
    threadId: String(row.thread_id ?? ''),
    channelId: String(row.channel_id ?? ''),
    transcript: String(row.transcript ?? ''),
    openedAt: Number(row.opened_at),
    updatedAt: Number(row.updated_at),
    closedAt: row.closed_at == null ? null : Number(row.closed_at),
  };
}

function announcementView(row: Row) {
  return {
    id: String(row.id),
    kind: String(row.kind),
    title: String(row.title),
    body: String(row.body ?? ''),
    version: String(row.version ?? ''),
    status: String(row.status),
    approvedAt: Number(row.approved_at),
    publishedAt: row.published_at == null ? null : Number(row.published_at),
    discordMessageId: row.discord_message_id == null ? null : String(row.discord_message_id),
    error: String(row.error ?? ''),
  };
}

async function upsertTicket(sql: Sql, body: Row) {
  const input = (body.ticket ?? {}) as Row;
  const id = String(input.id ?? '');
  if (!TICKET_ID_RE.test(id)) return fail('Invalid ticket ID.', 400, 'invalid_input');
  const discordUserId = String(input.discordUserId ?? '');
  if (!DISCORD_ID_RE.test(discordUserId)) return fail('Invalid Discord user ID.', 400, 'invalid_input');
  const category = cleanText(input.category, 32);
  if (!TICKET_CATEGORY_RE.test(category)) return fail('Invalid ticket category.', 400, 'invalid_input');
  const status = cleanText(input.status, 16) || 'open';
  if (!TICKET_STATUSES.includes(status)) return fail('Invalid ticket status.', 400, 'invalid_input');
  const assignee = input.assigneeDiscordId ? String(input.assigneeDiscordId) : null;
  if (assignee && !DISCORD_ID_RE.test(assignee)) {
    return fail('Invalid assignee Discord user ID.', 400, 'invalid_input');
  }
  const threadId = cleanText(input.threadId, 25);
  const channelId = cleanText(input.channelId, 25);
  if (threadId && !SNOWFLAKE_RE.test(threadId)) return fail('Invalid thread ID.', 400, 'invalid_input');
  if (channelId && !SNOWFLAKE_RE.test(channelId)) return fail('Invalid channel ID.', 400, 'invalid_input');
  const now = Date.now();
  const openedAt = Number.isFinite(Number(input.openedAt)) && Number(input.openedAt) > 0
    ? Number(input.openedAt)
    : now;
  const closedAt = status === 'closed'
    ? (Number.isFinite(Number(input.closedAt)) && Number(input.closedAt) > 0 ? Number(input.closedAt) : now)
    : null;

  // The account behind a ticket is resolved from the link table. A client
  // supplied user id is never trusted.
  const userId = await linkedUserId(sql, discordUserId);
  const rows = (await sql.query(
    `INSERT INTO ll_discord_tickets
       (id,user_id,discord_user_id,category,subject,status,assignee_discord_id,thread_id,channel_id,transcript,opened_at,updated_at,closed_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     ON CONFLICT (id) DO UPDATE SET
       category=EXCLUDED.category,
       subject=EXCLUDED.subject,
       status=EXCLUDED.status,
       assignee_discord_id=EXCLUDED.assignee_discord_id,
       thread_id=EXCLUDED.thread_id,
       channel_id=EXCLUDED.channel_id,
       transcript=EXCLUDED.transcript,
       updated_at=EXCLUDED.updated_at,
       closed_at=EXCLUDED.closed_at
     RETURNING *`,
    [
      id,
      userId,
      discordUserId,
      category,
      cleanText(input.subject, 200),
      status,
      assignee,
      threadId,
      channelId,
      cleanText(input.transcript, MAX_TRANSCRIPT),
      openedAt,
      now,
      closedAt,
    ]
  )) as Row[];
  return json({ ok: true, ticket: ticketView(rows[0]) });
}

async function listTickets(sql: Sql, url: URL) {
  const rawUser = String(url.searchParams.get('discordUserId') ?? '');
  if (rawUser && !DISCORD_ID_RE.test(rawUser)) return fail('Invalid Discord user ID.', 400, 'invalid_input');
  const rawStatus = String(url.searchParams.get('status') ?? '');
  if (rawStatus && !TICKET_STATUSES.includes(rawStatus)) return fail('Invalid ticket status.', 400, 'invalid_input');
  const limit = limitParam(url.searchParams.get('limit'), 50, 100);

  const clauses: string[] = [];
  const params: unknown[] = [];
  if (rawUser) {
    params.push(rawUser);
    clauses.push(`discord_user_id=$${params.length}`);
  }
  if (rawStatus) {
    params.push(rawStatus);
    clauses.push(`status=$${params.length}`);
  } else if (!rawUser) {
    clauses.push("status IN ('open','assigned','pending')");
  }
  params.push(limit);
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = (await sql.query(
    `SELECT * FROM ll_discord_tickets ${where} ORDER BY opened_at DESC LIMIT $${params.length}`,
    params
  )) as Row[];
  return json({ tickets: rows.map(ticketView) });
}

async function addTicketNote(sql: Sql, body: Row) {
  const ticketId = String(body.ticketId ?? '');
  if (!TICKET_ID_RE.test(ticketId)) return fail('Invalid ticket ID.', 400, 'invalid_input');
  const authorDiscordId = String(body.authorDiscordId ?? '');
  if (!DISCORD_ID_RE.test(authorDiscordId)) return fail('Invalid author Discord user ID.', 400, 'invalid_input');
  const note = cleanText(body.body, MAX_NOTE);
  if (!note) return fail('A note needs text.', 400, 'invalid_input');
  const exists = (await sql.query('SELECT id FROM ll_discord_tickets WHERE id=$1 LIMIT 1', [ticketId])) as Row[];
  if (!exists[0]) return fail('That ticket does not exist.', 404, 'not_found');
  const id = crypto.randomUUID();
  const at = Date.now();
  await sql.query(
    'INSERT INTO ll_discord_ticket_notes(id,ticket_id,author_discord_id,body,created_at) VALUES($1,$2,$3,$4,$5)',
    [id, ticketId, authorDiscordId, note, at]
  );
  return json({ ok: true, note: { id, ticketId, authorDiscordId, body: note, createdAt: at } });
}

async function updateTicket(sql: Sql, body: Row, action: 'close' | 'reopen' | 'assign') {
  const ticketId = String(body.ticketId ?? '');
  if (!TICKET_ID_RE.test(ticketId)) return fail('Invalid ticket ID.', 400, 'invalid_input');
  const at = Date.now();
  let rows: Row[];
  if (action === 'close') {
    const transcript = body.transcript === undefined ? null : cleanText(body.transcript, MAX_TRANSCRIPT);
    rows = (await sql.query(
      `UPDATE ll_discord_tickets
          SET status='closed', closed_at=$2, updated_at=$2,
              transcript=COALESCE($3, transcript)
        WHERE id=$1
        RETURNING *`,
      [ticketId, at, transcript]
    )) as Row[];
  } else if (action === 'reopen') {
    rows = (await sql.query(
      `UPDATE ll_discord_tickets
          SET status='open', closed_at=NULL, updated_at=$2
        WHERE id=$1
        RETURNING *`,
      [ticketId, at]
    )) as Row[];
  } else {
    const assignee = String(body.assigneeDiscordId ?? '');
    if (!DISCORD_ID_RE.test(assignee)) return fail('Invalid assignee Discord user ID.', 400, 'invalid_input');
    rows = (await sql.query(
      `UPDATE ll_discord_tickets
          SET status='assigned', assignee_discord_id=$2, updated_at=$3
        WHERE id=$1
        RETURNING *`,
      [ticketId, assignee, at]
    )) as Row[];
  }
  if (!rows[0]) return fail('That ticket does not exist.', 404, 'not_found');
  return json({ ok: true, ticket: ticketView(rows[0]) });
}

async function claimAnnouncements(sql: Sql, body: Row) {
  const limit = limitParam(body.limit, 10, 50);
  const at = Date.now();
  // One statement: select approved rows and flip them to published. Two gateway
  // instances therefore cannot claim the same item.
  const rows = (await sql.query(
    `UPDATE ll_discord_announcements
        SET status='published', published_at=$1, updated_at=$1
      WHERE status='approved'
        AND id IN (
          SELECT id FROM ll_discord_announcements
           WHERE status='approved'
           ORDER BY approved_at ASC
           LIMIT $2
        )
      RETURNING id,kind,title,body,version,approved_at`,
    [at, limit]
  )) as Row[];
  return json({
    items: rows.map(announcementView).map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      body: item.body,
      version: item.version,
      status: 'approved',
      approvedAt: item.approvedAt,
    })),
  });
}

async function announcementResult(sql: Sql, body: Row) {
  const id = cleanText(body.id, 64);
  if (!id) return fail('An announcement id is required.', 400, 'invalid_input');
  const at = Date.now();
  const ok = body.ok === true;
  if (ok) {
    const messageId = cleanText(body.messageId, 25);
    if (messageId && !SNOWFLAKE_RE.test(messageId)) {
      return fail('Invalid Discord message ID.', 400, 'invalid_input');
    }
    const rows = (await sql.query(
      `UPDATE ll_discord_announcements
          SET discord_message_id=$2, error='', updated_at=$3
        WHERE id=$1
        RETURNING id`,
      [id, messageId || null, at]
    )) as Row[];
    if (!rows[0]) return fail('That announcement does not exist.', 404, 'not_found');
    return json({ ok: true });
  }
  const rows = (await sql.query(
    `UPDATE ll_discord_announcements
        SET status='failed', error=$2, updated_at=$3
      WHERE id=$1
      RETURNING id`,
    [id, cleanText(body.error, 300), at]
  )) as Row[];
  if (!rows[0]) return fail('That announcement does not exist.', 404, 'not_found');
  return json({ ok: true });
}

async function listAnnouncements(sql: Sql, url: URL) {
  const rawStatus = String(url.searchParams.get('status') ?? '');
  if (rawStatus && !ANNOUNCEMENT_STATUSES.includes(rawStatus)) {
    return fail('Invalid announcement status.', 400, 'invalid_input');
  }
  const limit = limitParam(url.searchParams.get('limit'), 50, 100);
  const rows = (await sql.query(
    rawStatus
      ? 'SELECT * FROM ll_discord_announcements WHERE status=$1 ORDER BY approved_at DESC LIMIT $2'
      : 'SELECT * FROM ll_discord_announcements ORDER BY approved_at DESC LIMIT $1',
    rawStatus ? [rawStatus, limit] : [limit]
  )) as Row[];
  return json({ announcements: rows.map(announcementView) });
}

async function recordRoleSync(sql: Sql, body: Row) {
  const discordUserId = String(body.discordUserId ?? '');
  if (!DISCORD_ID_RE.test(discordUserId)) return fail('Invalid Discord user ID.', 400, 'invalid_input');
  const events = Array.isArray(body.events) ? (body.events as Row[]).slice(0, 25) : [];
  const userId = await linkedUserId(sql, discordUserId);
  const now = Date.now();
  for (const event of events) {
    const action =
      String(event.action ?? 'role.sync').replace(/[^a-z0-9._-]/gi, '').slice(0, 64) || 'role.sync';
    const detail = cleanText(event.detail, 400);
    await sql.query(
      'INSERT INTO ll_discord_role_sync_audit(id,user_id,discord_user_id,action,detail,created_at) VALUES($1,$2,$3,$4,$5,$6)',
      [crypto.randomUUID(), userId, discordUserId, action, detail, now]
    );
  }
  return json({ ok: true, recorded: events.length });
}

/**
 * Platform staff status. `seniorModerator` is a recorded department scope on
 * the existing staff role, not a new authorization system: the platform still
 * has exactly six staff roles.
 */
async function staffStatusFor(sql: Sql, userId: string, accountRole?: string) {
  try {
    const rows = (await sql.query(
      'SELECT role, departments_json FROM ll_staff_assignments WHERE user_id=$1 AND active=TRUE LIMIT 1',
      [userId]
    )) as Array<{ role: string; departments_json?: string }>;
    const row = rows[0];
    if (row?.role && STAFF_ROLES.includes(row.role)) {
      const departments = String(row.departments_json ?? '').toLowerCase();
      return {
        staffRole: row.role,
        seniorModerator:
          row.role === 'moderator' &&
          SENIOR_MODERATOR_DEPARTMENTS.some((department) => departments.includes(department)),
      };
    }
  } catch {
    // The staff table is optional on older databases.
  }
  return { staffRole: accountRole === 'admin' ? 'administrator' : null, seniorModerator: false };
}

/** City Creator is authorized by approved city ownership, never by Discord. */
async function cityCreatorFor(sql: Sql, userId: string) {
  if (!userId) return false;
  try {
    const rows = (await sql.query(
      "SELECT 1 FROM ll_worlds WHERE owner_id=$1 AND status IN ('live','available') LIMIT 1",
      [userId]
    )) as unknown[];
    return rows.length > 0;
  } catch {
    return false;
  }
}

async function lookupLink(sql: Sql, discordUserId: string) {
  const rows = (await sql.query(
    `SELECT l.user_id,l.discord_user_id,l.discord_username,l.linked_at,
            a.handle,a.display_name,COALESCE(a.suspended_until,0) AS suspended_until,a.role AS account_role
       FROM ll_discord_links l
       JOIN ll_accounts a ON a.id=l.user_id
      WHERE l.discord_user_id=$1 LIMIT 1`,
    [discordUserId]
  )) as Row[];
  const row = rows[0];
  if (!row) return linkView({ linked: false });
  const staff = await staffStatusFor(sql, String(row.user_id), String(row.account_role ?? ''));
  return linkView({
    linked: true,
    handle: String(row.handle ?? ''),
    displayName: String(row.display_name ?? ''),
    discordUserId: String(row.discord_user_id),
    discordUsername: String(row.discord_username ?? ''),
    linkedAt: Number(row.linked_at),
    staffRole: staff.staffRole,
    seniorModerator: staff.seniorModerator,
    player: Number(row.suspended_until ?? 0) <= Date.now(),
    cityCreator: await cityCreatorFor(sql, String(row.user_id)),
    suspendedUntil: Number(row.suspended_until ?? 0),
  });
}

/** GET /api/discord/status — the signed-in player's own link. */
async function playerStatus(sql: Sql, user: User) {
  const rows = (await sql.query(
    `SELECT discord_user_id,discord_username,linked_at FROM ll_discord_links WHERE user_id=$1 LIMIT 1`,
    [user.id]
  )) as Row[];
  const row = rows[0];
  if (!row) return json({ linked: false });
  return json(
    linkView({
      linked: true,
      handle: user.handle,
      displayName: user.display_name ?? user.handle,
      discordUserId: String(row.discord_user_id),
      discordUsername: String(row.discord_username ?? ''),
      linkedAt: Number(row.linked_at),
      staffRole: null,
      player: true,
      cityCreator: await cityCreatorFor(sql, user.id),
      suspendedUntil: 0,
    })
  );
}

export async function handleDiscordRoute(
  request: Request,
  sql: Sql,
  user: User | null,
  serviceSecret?: string
): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith('/api/discord/')) return null;

  try {
    await ensureSchema(sql);
  } catch {
    return fail('Discord linking storage is unavailable.', 503, 'unconfigured');
  }

  /* ---------------------------- service routes --------------------------- */

  if (path.startsWith('/api/discord/service/')) {
    if (!serviceSecret) return fail('Discord linking is not configured.', 503, 'unconfigured');
    const raw = await request.text();
    const timestamp = request.headers.get('x-loftlife-timestamp') ?? '';
    const signature = request.headers.get('x-loftlife-signature') ?? '';
    const signedBody = raw || `${request.method} ${path}${url.search}`;
    const verified = await verifyServiceSignature({
      secret: serviceSecret,
      timestamp,
      signature,
      body: signedBody,
    });
    if (!verified.ok) return fail('Invalid service signature.', 401, 'unauthorized');

    let body: Row = {};
    if (raw) {
      try {
        body = JSON.parse(raw) as Row;
      } catch {
        return fail('Invalid JSON body.', 400, 'bad_json');
      }
    }

    if (path === '/api/discord/service/lookup' && request.method === 'GET') {
      const discordUserId = String(url.searchParams.get('discordUserId') ?? '');
      if (!DISCORD_ID_RE.test(discordUserId)) return fail('Invalid Discord user ID.', 400, 'invalid_input');
      return json(await lookupLink(sql, discordUserId));
    }

    if (path === '/api/discord/service/unlink' && request.method === 'POST') {
      const discordUserId = String(body.discordUserId ?? '');
      if (!DISCORD_ID_RE.test(discordUserId)) return fail('Invalid Discord user ID.', 400, 'invalid_input');
      const removed = (await sql.query(
        'DELETE FROM ll_discord_links WHERE discord_user_id=$1 RETURNING user_id',
        [discordUserId]
      )) as Array<{ user_id: string }>;
      return json({ unlinked: removed.length > 0, userId: removed[0]?.user_id ?? null });
    }

    if (path === '/api/discord/service/audit' && request.method === 'POST') {
      return recordRoleSync(sql, body);
    }

    // Alias used by the current gateway; same append-only audit trail.
    if (path === '/api/discord/service/role-sync' && request.method === 'POST') {
      return recordRoleSync(sql, body);
    }

    /* ------------------------------ tickets ------------------------------ */

    if (path === '/api/discord/service/tickets' && request.method === 'POST') {
      return upsertTicket(sql, body);
    }

    if (path === '/api/discord/service/tickets' && request.method === 'GET') {
      return listTickets(sql, url);
    }

    if (path === '/api/discord/service/tickets/note' && request.method === 'POST') {
      return addTicketNote(sql, body);
    }

    if (path === '/api/discord/service/tickets/close' && request.method === 'POST') {
      return updateTicket(sql, body, 'close');
    }

    if (path === '/api/discord/service/tickets/reopen' && request.method === 'POST') {
      return updateTicket(sql, body, 'reopen');
    }

    if (path === '/api/discord/service/tickets/assign' && request.method === 'POST') {
      return updateTicket(sql, body, 'assign');
    }

    /* --------------------------- announcements --------------------------- */

    if (path === '/api/discord/service/announcements/claim' && request.method === 'POST') {
      return claimAnnouncements(sql, body);
    }

    if (path === '/api/discord/service/announcements/result' && request.method === 'POST') {
      return announcementResult(sql, body);
    }

    if (path === '/api/discord/service/announcements' && request.method === 'GET') {
      return listAnnouncements(sql, url);
    }

    if (path === '/api/discord/service/verify' && request.method === 'POST') {
      const code = normalizeLinkCode(body.code);
      const discordUserId = String(body.discordUserId ?? '');
      const discordUsername = sanitizeDiscordUsername(body.discordUsername);
      if (!code) return fail('That code is invalid or has expired.', 404, 'invalid_code');
      if (!DISCORD_ID_RE.test(discordUserId)) return fail('Invalid Discord user ID.', 400, 'invalid_input');

      const codeHash = await hashLinkCode(code);
      const codes = (await sql.query(
        `SELECT c.user_id,c.expires_at,c.consumed_at,a.handle,a.display_name,COALESCE(a.suspended_until,0) AS suspended_until,a.role AS account_role
           FROM ll_discord_link_codes c JOIN ll_accounts a ON a.id=c.user_id
          WHERE c.code_hash=$1 LIMIT 1`,
        [codeHash]
      )) as Row[];
      const entry = codes[0];
      if (!entry || entry.consumed_at || Number(entry.expires_at) <= Date.now()) {
        return fail('That code is invalid or has expired.', 404, 'invalid_code');
      }
      if (Number(entry.suspended_until) > Date.now()) {
        return fail('That LoftLife account is suspended.', 403, 'suspended');
      }

      const existingDiscord = (await sql.query(
        'SELECT user_id FROM ll_discord_links WHERE discord_user_id=$1 LIMIT 1',
        [discordUserId]
      )) as Array<{ user_id: string }>;
      if (existingDiscord[0] && existingDiscord[0].user_id !== entry.user_id) {
        return fail('That Discord account is already linked to another LoftLife account.', 409, 'discord_taken');
      }
      const existingUser = (await sql.query(
        'SELECT discord_user_id FROM ll_discord_links WHERE user_id=$1 LIMIT 1',
        [entry.user_id]
      )) as Array<{ discord_user_id: string }>;
      if (existingUser[0] && existingUser[0].discord_user_id !== discordUserId) {
        return fail('That LoftLife account is already linked to a different Discord account. Unlink it first.', 409, 'account_taken');
      }

      const now = Date.now();
      await sql.query(
        `INSERT INTO ll_discord_links (user_id,discord_user_id,discord_username,linked_at,updated_at)
         VALUES ($1,$2,$3,$4,$4)
         ON CONFLICT (user_id) DO UPDATE SET discord_user_id=EXCLUDED.discord_user_id,
           discord_username=EXCLUDED.discord_username, updated_at=EXCLUDED.updated_at`,
        [entry.user_id, discordUserId, discordUsername, now]
      );
      await sql.query('UPDATE ll_discord_link_codes SET consumed_at=$1 WHERE code_hash=$2', [now, codeHash]);
      await sql.query('DELETE FROM ll_discord_link_codes WHERE user_id=$1 AND consumed_at IS NULL', [entry.user_id]);

      const staff = await staffStatusFor(sql, String(entry.user_id), String(entry.account_role ?? ''));
      return json(
        linkView({
          linked: true,
          handle: String(entry.handle ?? ''),
          displayName: String(entry.display_name ?? ''),
          discordUserId,
          discordUsername,
          linkedAt: now,
          staffRole: staff.staffRole,
          seniorModerator: staff.seniorModerator,
          player: true,
          cityCreator: await cityCreatorFor(sql, String(entry.user_id)),
          suspendedUntil: 0,
        })
      );
    }

    return fail('Not found.', 404, 'not_found');
  }

  /* ---------------------------- player routes ---------------------------- */

  if (!user) return fail('Sign in to continue.', 401, 'unauthorized');
  if (request.method !== 'GET' && !isSameOrigin(request)) {
    return fail('Cross-origin request rejected.', 403, 'forbidden');
  }

  if (path === '/api/discord/status' && request.method === 'GET') {
    return playerStatus(sql, user);
  }

  if (path === '/api/discord/link/code' && request.method === 'POST') {
    const code = generateLinkCode();
    const codeHash = await hashLinkCode(code);
    const now = Date.now();
    await sql.query('DELETE FROM ll_discord_link_codes WHERE user_id=$1 OR expires_at <= $2', [user.id, now]);
    await sql.query(
      'INSERT INTO ll_discord_link_codes (code_hash,user_id,created_at,expires_at) VALUES ($1,$2,$3,$4)',
      [codeHash, user.id, now, now + LINK_CODE_TTL_MS]
    );
    return json({
      code: formatLinkCode(code),
      expiresAt: now + LINK_CODE_TTL_MS,
      instructions: 'In the LoftLife Discord server run: /link code:' + formatLinkCode(code),
    });
  }

  if (path === '/api/discord/link' && request.method === 'DELETE') {
    const removed = (await sql.query(
      'DELETE FROM ll_discord_links WHERE user_id=$1 RETURNING discord_user_id',
      [user.id]
    )) as Array<{ discord_user_id: string }>;
    return json({ unlinked: removed.length > 0, discordUserId: removed[0]?.discord_user_id ?? null });
  }

  return fail('Not found.', 404, 'not_found');
}

export { lookupLink };
