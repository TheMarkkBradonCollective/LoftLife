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
  })().catch((error) => {
    schemaReady = null;
    throw error;
  });
  return schemaReady;
}

const SENIOR_MODERATOR_DEPARTMENTS = ['head-moderator', 'moderation-lead', 'moderation-head'];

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
      const discordUserId = String(body.discordUserId ?? '');
      if (!DISCORD_ID_RE.test(discordUserId)) return fail('Invalid Discord user ID.', 400, 'invalid_input');
      const events = Array.isArray(body.events) ? (body.events as Row[]).slice(0, 25) : [];
      const links = (await sql.query(
        'SELECT user_id FROM ll_discord_links WHERE discord_user_id=$1 LIMIT 1',
        [discordUserId]
      )) as Array<{ user_id: string }>;
      const now = Date.now();
      for (const event of events) {
        const action =
          String(event.action ?? 'role.sync').replace(/[^a-z0-9._-]/gi, '').slice(0, 64) || 'role.sync';
        const detail = String(event.detail ?? '')
          .replace(/[\u0000-\u001f\u007f]/g, '')
          .slice(0, 400);
        await sql.query(
          'INSERT INTO ll_discord_role_sync_audit(id,user_id,discord_user_id,action,detail,created_at) VALUES($1,$2,$3,$4,$5,$6)',
          [crypto.randomUUID(), links[0]?.user_id ?? null, discordUserId, action, detail, now]
        );
      }
      return json({ ok: true, recorded: events.length });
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
