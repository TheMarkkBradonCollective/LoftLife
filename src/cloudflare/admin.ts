import {
  ASSIGNABLE_ROLES,
  PERMISSIONS,
  PERMISSION_DEFINITIONS,
  ROLE_DEFINITIONS,
  canModifyStaffAssignment,
  communityRoleFor,
  hasPermission,
  normalizeStaffRole,
  permissionsForRole,
  roleColor,
  roleDisplayName,
} from '../../shared/staff-permissions.mjs';
import { currencyLabel, isWalletCurrency, YUANZI, TONGBAO } from '../../shared/finance.mjs';

type Sql = { query(query: string, params?: unknown[]): Promise<unknown[]> };
type User = { id: string; handle: string; role: string };
type Row = Record<string, unknown>;
type StaffRole = 'founder' | 'director' | 'management' | 'administrator' | 'moderator' | 'support';
const ROLES: StaffRole[] = ['founder','director','management','administrator','moderator','support'];
const DEPARTMENTS = ['development','community','operations','marketing','finance','player-support','executive'] as const;
type Actor = { role: string; departments: string[]; permissions: string[]; staff: boolean };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
function fail(message: string, status: number, code: string) { return json({ error: message, code }, status); }
function parseList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, 12) : [];
}
function safeDetail(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}
/** The two spendable balances, plus the frozen retired MARKS balance. */
function walletView(row?: Row) {
  return {
    yuanzi: Number(row?.yuanzi ?? 0),
    tongbao: Number(row?.tongbao ?? 0),
    retained: { marks: Number(row?.marks ?? 0), cash: Number(row?.cash ?? 0) },
  };
}
function activeCurrency(value: unknown): string {
  const code = String(value ?? '');
  return isWalletCurrency(code) ? code : YUANZI;
}
async function audit(sql: Sql, actorId: string, targetId: string | null, action: string, detail: Row = {}) {
  await sql.query(
    'INSERT INTO ll_admin_audit(id,actor_id,target_id,action,detail_json,created_at) VALUES($1,$2,$3,$4,$5,$6)',
    [crypto.randomUUID(), actorId, targetId, action, JSON.stringify(detail), Date.now()]
  );
}
export async function founderBootstrap(sql: Sql, rawEmails?: string) {
  const emails = (rawEmails ?? '').split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
  if (emails.length !== 2 || emails[0] === emails[1] || emails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return { configured: false, count: 0 };
  const { hashPassword } = await import('../../shared/auth-core.mjs');
  let count = 0;
  for (const email of emails) {
    let rows = await sql.query('SELECT id,handle FROM ll_accounts WHERE lower(email)=$1 LIMIT 1',[email]) as Array<{id:string;handle:string}>;
    if (!rows[0]) {
      const base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g,'').slice(0,20);
      const handle = base.length >= 3 ? base : `founder${count+1}`;
      const hash = await hashPassword('1234567890');
      const id = 'usr_' + crypto.randomUUID();
      const now = Date.now();
      await sql.query('INSERT INTO ll_accounts(id,handle,email,password_hash,role,created_at,display_name,must_change_password) VALUES($1,$2,$3,$4,\'player\',$5,$6,TRUE) ON CONFLICT DO NOTHING',[id,handle,email,hash,now,handle]);
      rows = await sql.query('SELECT id,handle FROM ll_accounts WHERE lower(email)=$1 LIMIT 1',[email]) as Array<{id:string;handle:string}>;
    }
    if (!rows[0]) continue;
    await sql.query(
      `INSERT INTO ll_staff_assignments(user_id,role,departments_json,active,appointed_at,updated_at)
       VALUES($1,'founder','["executive"]',TRUE,$2,$2)
       ON CONFLICT(user_id) DO UPDATE SET role='founder',departments_json='["executive"]',active=TRUE,updated_at=EXCLUDED.updated_at`,
      [rows[0].id, Date.now()]
    );
    count++;
  }
  return { configured: true, count };
}
async function staffFor(sql: Sql, userId: string) {
  const rows = await sql.query(
    'SELECT role,departments_json,active FROM ll_staff_assignments WHERE user_id=$1 LIMIT 1',
    [userId]
  ) as Array<{role:StaffRole;departments_json:string;active:boolean}>;
  const row = rows[0];
  if (!row || !row.active || !ROLES.includes(row.role)) return null;
  let departments: string[] = [];
  try { departments = parseList(JSON.parse(row.departments_json)); } catch { /* empty */ }
  return { role: row.role, departments };
}
function can(role: string, permission: string) { return hasPermission(role, permission); }

/**
 * Resolve the acting account to a role and its explicit permission list. Staff
 * appointments win. Otherwise City Creator is derived from approved city
 * ownership and every other account is a Member — neither carries a staff
 * permission. Nothing here trusts a client-supplied role.
 */
async function actorFor(sql: Sql, userId: string): Promise<Actor> {
  const staff = await staffFor(sql, userId);
  if (staff) {
    return { role: staff.role, departments: staff.departments, staff: true, permissions: permissionsForRole(staff.role) };
  }
  let ownsApprovedCity = false;
  try {
    const rows = await sql.query(
      "SELECT 1 FROM ll_worlds WHERE owner_id=$1 AND (is_official=TRUE OR status IN ('live','available')) LIMIT 1",
      [userId]
    ) as Row[];
    ownsApprovedCity = rows.length > 0;
  } catch {
    // A deployment without the worlds table still resolves to Member.
  }
  const role = communityRoleFor({ ownsApprovedCity });
  return { role, departments: [], staff: false, permissions: permissionsForRole(role) };
}
function normalizeDepartments(value: unknown): string[] {
  const list = Array.isArray(value) ? value : [];
  return [...new Set(list
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().toLowerCase())
    .filter((item) => (DEPARTMENTS as readonly string[]).includes(item)))];
}
function isoDate(value: unknown): number | null {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.min(amount, Date.now() + 1000 * 60 * 60 * 24 * 365);
}
async function notify(
  sql: Sql,
  { userId = null, role = null, kind, title, body = '', link = '', dedupeKey }: { userId?: string | null; role?: string | null; kind: string; title: string; body?: string; link?: string; dedupeKey: string }
) {
  await sql.query(
    `INSERT INTO ll_staff_notifications(id,user_id,role,kind,title,body,link,dedupe_key,created_at,read_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,NULL) ON CONFLICT(dedupe_key) DO NOTHING`,
    [crypto.randomUUID(), userId, role, kind, title.slice(0, 120), body.slice(0, 500), link.slice(0, 200), dedupeKey, Date.now()]
  );
}

/** Founder-led platform administration. Founder identities are bootstrapped only from the two exact handles in LOFTLIFE_FOUNDER_HANDLES. */
export async function handleAdminRoute(request: Request, sql: Sql, user: User | null, founderEmails?: string): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/admin/console')) return null;
  const bootstrap = await founderBootstrap(sql, founderEmails);
  if (!user) return fail('Founder accounts are ready. Sign in with the temporary password.', 401, 'unauthorized');
  const actor = await actorFor(sql, user.id);
  if (!actor.staff) {
    if (!bootstrap.configured) return fail('Founder setup is required. Configure exactly two email addresses in LOFTLIFE_FOUNDER_EMAILS.', 503, 'founder_setup_required');
    return fail('LoftLife staff access required.', 403, 'forbidden');
  }
  if (!can(actor.role, PERMISSIONS.VIEW_ADMIN_DASHBOARD)) {
    return fail('Your role does not include administration access.', 403, 'forbidden');
  }

  if (url.pathname === '/api/admin/console/accounts' && request.method === 'POST') {
    if (actor.role !== 'founder') return fail('Only Founders can create accounts.',403,'forbidden');
    const body = safeDetail(await request.json().catch(() => ({})));
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const rawHandle = typeof body.handle === 'string' ? body.handle.trim().toLowerCase() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim().slice(0,32) : rawHandle;
    const requested = body.role === 'player' ? 'player' : normalizeStaffRole(body.role);
    // Founder seats exist only for the two bootstrapped founding accounts. They
    // are never created, granted or duplicated through this console.
    if (requested === 'founder' || (requested !== 'player' && !ASSIGNABLE_ROLES.includes(requested))) {
      return fail('Choose a player account or an assignable staff role.', 400, 'invalid_input');
    }
    const role = requested;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[a-z0-9_]{3,20}$/.test(rawHandle) || !displayName) return fail('Provide a valid email, 3–20 character handle, display name and role.',400,'invalid_input');
    const existing = await sql.query('SELECT id FROM ll_accounts WHERE lower(email)=$1 OR lower(handle)=$2 LIMIT 1',[email,rawHandle]) as Array<{id:string}>;
    if (existing.length) return fail('That email or handle is already registered.',409,'conflict');
    const { hashPassword } = await import('../../shared/auth-core.mjs');
    const id = 'usr_' + crypto.randomUUID();
    const now = Date.now();
    const hash = await hashPassword('1234567890');
    await sql.query('INSERT INTO ll_accounts(id,handle,email,password_hash,role,created_at,display_name,must_change_password) VALUES($1,$2,$3,$4,$5,$6,$7,TRUE)',[id,rawHandle,email,hash,'player',now,displayName]);
    if (role !== 'player') {
      const departments = parseList(body.departments).map((d) => d.toLowerCase()).filter((d) => /^[a-z0-9-]{2,32}$/.test(d));
      await sql.query("INSERT INTO ll_staff_assignments(user_id,role,departments_json,active,appointed_by,appointed_at,updated_at) VALUES($1,$2,$3,TRUE,$4,$5,$5)",[id,role,JSON.stringify(departments),user.id,now]);
    }
    await audit(sql,user.id,id,'account.created',{email,handle:rawHandle,role});
    return json({ok:true,account:{id,handle:rawHandle,email,role},temporaryPassword:'1234567890'});
  }

  if (url.pathname === '/api/admin/console/access' && request.method === 'GET') {
    return json({
      actor: {
        userId: user.id, handle: user.handle, role: actor.role, departments: actor.departments,
        displayRole: roleDisplayName(actor.role), color: roleColor(actor.role),
        permissions: actor.permissions,
      },
    });
  }

  if (url.pathname === '/api/admin/console/permissions' && request.method === 'GET') {
    if (!can(actor.role, PERMISSIONS.VIEW_STAFF_DIRECTORY)) return fail('Your role cannot view the permission matrix.', 403, 'forbidden');
    return json({
      roles: ROLE_DEFINITIONS.map((role) => ({
        key: role.key, title: role.title, name: role.name, color: role.color, rank: role.rank,
        staff: role.staff, permissions: role.permissions,
      })),
      permissions: PERMISSION_DEFINITIONS,
    });
  }

  if (url.pathname === '/api/admin/console' && request.method === 'GET') {
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 64);
    const [staffRows, reportRows, accountCount, openReports, playerRows, auditRows] = await Promise.all([
      sql.query(`SELECT a.id,a.handle,a.display_name,s.role,s.departments_json,s.active,s.appointed_at
        FROM ll_staff_assignments s JOIN ll_accounts a ON a.id=s.user_id
        WHERE s.active=TRUE ORDER BY CASE s.role WHEN 'founder' THEN 0 WHEN 'director' THEN 1 WHEN 'management' THEN 2 WHEN 'administrator' THEN 3 WHEN 'moderator' THEN 4 ELSE 5 END,a.handle`) as Promise<Array<Row>>,
      sql.query(`SELECT r.id,r.reason,r.details,r.status,r.created_at,
        reporter.handle AS reporter_handle,target.handle AS target_handle,target.id AS target_id
        FROM ll_reports r JOIN ll_accounts reporter ON reporter.id=r.reporter_id
        JOIN ll_accounts target ON target.id=r.target_user_id
        ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 100`) as Promise<Array<Row>>,
      sql.query('SELECT COUNT(*) AS total FROM ll_accounts') as Promise<Array<{total:string|number}>>,
      sql.query("SELECT COUNT(*) AS total FROM ll_reports WHERE status='open'") as Promise<Array<{total:string|number}>>,
      sql.query(`SELECT a.id,a.handle,a.display_name,a.created_at,COALESCE(a.suspended_until,0) AS suspended_until,
        COALESCE(s.role,'player') AS staff_role
        FROM ll_accounts a LEFT JOIN ll_staff_assignments s ON s.user_id=a.id AND s.active=TRUE
        WHERE ($1='' OR a.handle ILIKE $2 OR a.display_name ILIKE $2)
        ORDER BY a.created_at DESC LIMIT 100`, [q, `%${q}%`]) as Promise<Array<Row>>,
      sql.query(`SELECT l.id,l.action,l.detail_json,l.created_at,a.handle AS actor_handle,t.handle AS target_handle
        FROM ll_admin_audit l LEFT JOIN ll_accounts a ON a.id=l.actor_id
        LEFT JOIN ll_accounts t ON t.id=l.target_id ORDER BY l.created_at DESC LIMIT 80`) as Promise<Array<Row>>,
    ]);
    const scopedReports = can(actor.role, PERMISSIONS.REVIEW_REPORTS) ? reportRows : [];
    const scopedAudit = can(actor.role, PERMISSIONS.VIEW_AUDIT_LOGS) ? auditRows : [];
    const scopedPlayers = can(actor.role, PERMISSIONS.VIEW_PLAYER_PROFILES) || can(actor.role, PERMISSIONS.MANAGE_PLAYER_ACCOUNTS) ? playerRows : [];
    const staff = staffRows.map((row) => ({
      userId: String(row.id), handle: String(row.handle), displayName: String(row.display_name ?? row.handle),
      role: String(row.role), departments: (() => { try { return parseList(JSON.parse(String(row.departments_json ?? '[]'))); } catch { return []; } })(),
      appointedAt: Number(row.appointed_at),
    }));
    return json({
      actor: {
        userId: user.id, handle: user.handle, role: actor.role, departments: actor.departments,
        displayRole: roleDisplayName(actor.role), color: roleColor(actor.role), permissions: actor.permissions,
      },
      stats: { accounts: Number(accountCount[0]?.total ?? 0), staff: staff.length, openReports: Number(openReports[0]?.total ?? 0) },
      staff: can(actor.role, PERMISSIONS.VIEW_STAFF_DIRECTORY) ? staff.map((person) => ({ ...person, displayRole: roleDisplayName(person.role), color: roleColor(person.role) })) : [],
      reports: scopedReports.map((row) => ({ id: String(row.id), reason: String(row.reason), details: String(row.details ?? ''), status: String(row.status), createdAt: Number(row.created_at), reporter: String(row.reporter_handle), target: String(row.target_handle), targetId: String(row.target_id) })),
      players: scopedPlayers.map((row) => ({ id: String(row.id), handle: String(row.handle), displayName: String(row.display_name ?? row.handle), createdAt: Number(row.created_at), suspendedUntil: Number(row.suspended_until ?? 0), staffRole: String(row.staff_role) })),
      audit: scopedAudit.map((row) => ({ id: String(row.id), action: String(row.action), detail: safeDetail(JSON.parse(String(row.detail_json ?? '{}'))), createdAt: Number(row.created_at), actor: String(row.actor_handle ?? 'System'), target: row.target_handle ? String(row.target_handle) : null })),
      founderSetup: bootstrap,
    });
  }

  if (url.pathname === '/api/admin/console/staff' && request.method === 'POST') {
    const body = safeDetail(await request.json().catch(() => ({})));
    const handle = typeof body.handle === 'string' ? body.handle.trim().toLowerCase() : '';
    const role = normalizeStaffRole(body.role);
    const departments = normalizeDepartments(body.departments);
    if (!handle || !role || !ASSIGNABLE_ROLES.includes(role)) return fail('Choose an assignable staff role.', 403, 'forbidden');
    const accounts = await sql.query('SELECT id,handle FROM ll_accounts WHERE lower(handle)=$1 LIMIT 1', [handle]) as Array<{id:string;handle:string}>;
    if (!accounts[0]) return fail('Player account not found.', 404, 'not_found');
    const existing = await staffFor(sql, accounts[0].id);
    const check = canModifyStaffAssignment({
      actorRole: actor.role, actorDepartments: actor.departments,
      actorUserId: user.id, targetUserId: accounts[0].id,
      targetRole: existing?.role ?? null, nextRole: role, nextDepartments: departments,
      targetIsFounder: existing?.role === 'founder',
    });
    if (!check.allowed) return fail(check.reason, 403, 'forbidden');
    const now = Date.now();
    await sql.query(`INSERT INTO ll_staff_assignments(user_id,role,departments_json,active,appointed_by,appointed_at,updated_at)
      VALUES($1,$2,$3,TRUE,$4,$5,$5)
      ON CONFLICT(user_id) DO UPDATE SET role=EXCLUDED.role,departments_json=EXCLUDED.departments_json,active=TRUE,appointed_by=EXCLUDED.appointed_by,updated_at=EXCLUDED.updated_at`,
      [accounts[0].id, role, JSON.stringify(departments), user.id, now]);
    await audit(sql, user.id, accounts[0].id, 'staff.role_assigned', {
      handle: accounts[0].handle, role, departments,
      previousRole: existing?.role ?? null, previousDepartments: existing?.departments ?? [],
    });
    await notify(sql, {
      userId: accounts[0].id, kind: 'role_assigned',
      title: `Your LoftLife role is now ${roleDisplayName(role)}`,
      body: existing?.role ? `Previous role: ${roleDisplayName(existing.role)}.` : 'Welcome to the LoftLife staff team.',
      dedupeKey: `role:${accounts[0].id}:${now}`,
    });
    return json({ ok: true, role, displayRole: roleDisplayName(role), color: roleColor(role) });
  }

  const staffMatch = url.pathname.match(/^\/api\/admin\/console\/staff\/([^/]+)$/);
  if (staffMatch && request.method === 'DELETE') {
    const targetId = decodeURIComponent(staffMatch[1]);
    const target = await staffFor(sql, targetId);
    const check = canModifyStaffAssignment({
      actorRole: actor.role, actorDepartments: actor.departments,
      actorUserId: user.id, targetUserId: targetId,
      targetRole: target?.role ?? null, nextRole: null,
      targetIsFounder: target?.role === 'founder',
    });
    if (!check.allowed) return fail(check.reason, 403, 'forbidden');
    await sql.query('UPDATE ll_staff_assignments SET active=FALSE,updated_at=$2 WHERE user_id=$1', [targetId, Date.now()]);
    await audit(sql, user.id, targetId, 'staff.removed', { previousRole: target?.role ?? null, newRole: 'member' });
    await notify(sql, {
      userId: targetId, kind: 'role_removed', title: 'Your LoftLife staff role was removed',
      body: `Previous role: ${roleDisplayName(target?.role ?? 'member')}.`,
      dedupeKey: `role-removed:${targetId}:${Date.now()}`,
    });
    return json({ ok: true });
  }

  /* ------------------------------ economy tools --------------------------
   * Yuanzi and Tongbao corrections, refunds and promotional grants. Restricted
   * to money-handling staff roles; every action is written to ll_admin_audit.
   * The retired MARKS columns are read for audit only and never written.
   */
  if (url.pathname.startsWith('/api/admin/console/economy')) {
    if (!can(actor.role, PERMISSIONS.MANAGE_ECONOMY)) return fail('Economy access required.', 403, 'forbidden');

    if (url.pathname === '/api/admin/console/economy/players' && request.method === 'GET') {
      const q = (url.searchParams.get('q') ?? '').trim().toLowerCase().slice(0, 64);
      const rows = (await sql.query(
        `SELECT a.id,a.handle,a.email,COALESCE(w.yuanzi,0) AS yuanzi,COALESCE(w.tongbao,0) AS tongbao,
                COALESCE(w.marks,0) AS retained_marks
         FROM ll_accounts a LEFT JOIN ll_wallets w ON w.user_id=a.id
         WHERE ($1='' OR lower(a.handle) LIKE $2 OR lower(a.email) LIKE $2)
         ORDER BY a.created_at DESC LIMIT 25`,
        [q, `%${q}%`]
      )) as Array<Row>;
      return json(rows.map((row) => ({
        id: String(row.id), handle: String(row.handle), email: String(row.email ?? ''),
        yuanzi: Number(row.yuanzi), tongbao: Number(row.tongbao), retained_marks: Number(row.retained_marks),
      })));
    }

    const economyMatch = url.pathname.match(/^\/api\/admin\/console\/economy\/players\/([^/]+)$/);
    if (economyMatch && request.method === 'GET') {
      const userId = decodeURIComponent(economyMatch[1]);
      const [accountRows, walletRows, bankRows, inventoryRows, historyRows, promoRows] = (await Promise.all([
        sql.query('SELECT id,handle,email FROM ll_accounts WHERE id=$1 LIMIT 1', [userId]),
        sql.query('SELECT yuanzi,tongbao,marks,cash FROM ll_wallets WHERE user_id=$1 LIMIT 1', [userId]),
        sql.query('SELECT balance,yuanzi_balance,tongbao_balance FROM ll_bank_accounts WHERE user_id=$1 LIMIT 1', [userId]),
        sql.query(`SELECT kind,catalog_id,qty,price_paid,currency,acquired_at FROM ll_inventory WHERE user_id=$1 ORDER BY acquired_at DESC`, [userId]),
        sql.query(`SELECT id,currency,account,delta,balance_after,reason,ref,status,failure_code,created_at
                   FROM ll_ledger WHERE user_id=$1 ORDER BY created_at DESC LIMIT 60`, [userId]),
        sql.query(`SELECT id,kind,catalog_id,item_kind,qty,currency,amount,marks,reason,created_at FROM ll_promo_grants
                   WHERE user_id=$1 ORDER BY created_at DESC LIMIT 40`, [userId]),
      ])) as Array<Array<Row>>;
      if (!accountRows[0]) return fail('Player not found.', 404, 'not_found');
      return json({
        user: { id: String(accountRows[0].id), handle: String(accountRows[0].handle), email: String(accountRows[0].email ?? '') },
        wallet: walletView(walletRows[0]),
        bank: bankRows[0]
          ? {
              balances: {
                yuanzi: Number(bankRows[0].yuanzi_balance ?? 0),
                tongbao: Number(bankRows[0].tongbao_balance ?? 0),
              },
              retainedMarks: Number(bankRows[0].balance ?? 0),
            }
          : null,
        inventory: inventoryRows.map((row) => ({
          kind: row.kind,
          catalogId: row.catalog_id,
          qty: Number(row.qty),
          pricePaid: row.price_paid === null ? null : Number(row.price_paid),
          currency: row.currency ?? null,
          acquiredAt: Number(row.acquired_at),
        })),
        history: historyRows.map((row) => ({
          id: row.id,
          currency: row.currency,
          currencyLabel: currencyLabel(String(row.currency ?? '')),
          account: row.account ?? 'wallet',
          delta: Number(row.delta),
          balanceAfter: Number(row.balance_after),
          reason: row.reason,
          ref: row.ref,
          status: row.status ?? 'completed',
          failureCode: row.failure_code ?? null,
          createdAt: Number(row.created_at),
        })),
        promos: promoRows.map((row) => ({
          id: row.id,
          kind: row.kind,
          catalogId: row.catalog_id,
          itemKind: row.item_kind,
          qty: Number(row.qty),
          currency: row.currency,
          amount: Number(row.amount ?? 0),
          marks: Number(row.marks ?? 0),
          reason: row.reason,
          createdAt: Number(row.created_at),
        })),
      });
    }

    if (url.pathname === '/api/admin/console/economy/adjust' && request.method === 'POST') {
      const body = safeDetail(await request.json().catch(() => ({})));
      const userId = typeof body.userId === 'string' ? body.userId : '';
      const currency = activeCurrency(body.currency);
      // Wallet columns are named exactly after the active currencies.
      const column = currency;
      const delta = Number(body.delta);
      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 280) : '';
      if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1_000_000) return fail('Adjustment must be a non-zero integer within ±1,000,000.', 400, 'invalid_input');
      if (reason.length < 3) return fail('A reason of at least 3 characters is required.', 400, 'invalid_input');
      const rows = (await sql.query(
        `WITH lock AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))),
         target AS MATERIALIZED (SELECT user_id FROM ll_wallets WHERE user_id=$1 AND EXISTS(SELECT 1 FROM lock)),
         updated AS (
           UPDATE ll_wallets SET ${column}=${column}+$2
           WHERE user_id=$1 AND EXISTS(SELECT 1 FROM target) AND (${column}+$2)>=0
           RETURNING ${column} AS balance
         ),
         ledger AS (
           INSERT INTO ll_ledger(id,user_id,currency,account,delta,balance_after,reason,ref,idempotency_key,status,created_at)
           SELECT $3,$1,$7,'wallet',$2,updated.balance,$4,$5,NULL,'completed',$6 FROM updated RETURNING id
         )
         SELECT (SELECT balance FROM updated) AS balance,(SELECT id FROM ledger) AS ledger_id`,
        [userId, delta, crypto.randomUUID(), body.kind === 'promo_grant' ? 'promo_grant' : 'admin_adjustment', `staff:${user.id}`, Date.now(), currency]
      )) as Array<Row>;
      if (!rows[0]?.ledger_id) return fail('That adjustment would take the balance below zero, or the wallet does not exist.', 402, 'rejected');
      const walletRows = (await sql.query('SELECT yuanzi,tongbao,marks,cash FROM ll_wallets WHERE user_id=$1 LIMIT 1', [userId])) as Array<Row>;
      await audit(sql, user.id, userId, delta > 0 ? 'economy.adjustment_credit' : 'economy.adjustment_debit', { currency, delta, reason, balanceAfter: Number(rows[0].balance) });
      return json({ ok: true, userId, currency, adjusted: delta, wallet: walletView(walletRows[0]), ledgerId: rows[0].ledger_id });
    }

    if (url.pathname === '/api/admin/console/economy/adjust') return fail('Use POST.', 405, 'method_not_allowed');
  }

  const grantMatch = url.pathname === '/api/admin/console/economy/grant';
  if (grantMatch && request.method === 'POST') {
    if (!can(actor.role, PERMISSIONS.MANAGE_ECONOMY)) return fail('Economy access required.', 403, 'forbidden');
    const body = safeDetail(await request.json().catch(() => ({})));
    const userId = typeof body.userId === 'string' ? body.userId : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 280) : '';
    if (reason.length < 3) return fail('A reason of at least 3 characters is required.', 400, 'invalid_input');
    const account = (await sql.query('SELECT id FROM ll_accounts WHERE id=$1 LIMIT 1', [userId])) as Array<Row>;
    if (!account[0]) return fail('Player not found.', 404, 'not_found');
    const currency = activeCurrency(body.currency);
    const amount = Number(body.amount ?? body.marks);
    if (Number.isInteger(amount) && amount > 0) {
      if (amount > 1_000_000) return fail('Grant must be a positive integer up to 1,000,000.', 400, 'invalid_input');
      const grantId = crypto.randomUUID();
      const at = Date.now();
      const rows = (await sql.query(
        `WITH lock AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))),
         updated AS (
           UPDATE ll_wallets SET ${currency}=${currency}+$2
           WHERE user_id=$1 AND EXISTS(SELECT 1 FROM lock) RETURNING ${currency} AS balance
         ),
         ledger AS (
           INSERT INTO ll_ledger(id,user_id,currency,account,delta,balance_after,reason,ref,idempotency_key,status,created_at)
           SELECT $3,$1,$6,'wallet',$2,updated.balance,'promo_grant',$4,$5,'completed',$7 FROM updated RETURNING id
         ),
         promo AS (INSERT INTO ll_promo_grants(id,user_id,actor_id,kind,catalog_id,item_kind,qty,currency,amount,marks,reason,created_at)
           VALUES($4,$1,$9,'currency',NULL,NULL,1,$6,$2,0,$8,$7) RETURNING id)
         SELECT (SELECT balance FROM updated) AS balance,(SELECT id FROM ledger) AS ledger_id,(SELECT id FROM promo) AS promo_id`,
        [userId, amount, crypto.randomUUID(), grantId, `promo:${grantId}`, currency, at, reason, user.id]
      )) as Array<Row>;
      if (!rows[0]?.ledger_id) return fail('The wallet could not be credited.', 400, 'rejected');
      const walletRows = (await sql.query('SELECT yuanzi,tongbao,marks,cash FROM ll_wallets WHERE user_id=$1 LIMIT 1', [userId])) as Array<Row>;
      await audit(sql, user.id, userId, 'economy.promo_currency', { currency, amount, reason });
      return json({ ok: true, grantId, currency, amount, wallet: walletView(walletRows[0]) });
    }
    const catalogId = typeof body.catalogId === 'string' ? body.catalogId : '';
    const { CLOTHING_CATALOG } = await import('../../shared/character.mjs');
    const { EXPANSION_PRICES } = await import('../../shared/catalog/expansion.mjs');
    const isClothing = Object.hasOwn(CLOTHING_CATALOG, catalogId);
    if (!isClothing && !Object.hasOwn(EXPANSION_PRICES, catalogId)) return fail('Unknown grantable item.', 404, 'not_found');
    const kind = isClothing ? 'clothing' : 'furniture';
    const qty = Math.max(1, Math.min(20, Math.trunc(Number(body.qty) || 1)));
    const at = Date.now();
    const grantId = crypto.randomUUID();
    await sql.query(
      `INSERT INTO ll_inventory(id,user_id,kind,catalog_id,qty,price_paid,currency,acquired_at)
       VALUES($1,$2,$3,$4,$5,0,NULL,$6)
       ON CONFLICT(user_id,kind,catalog_id) DO UPDATE SET qty=ll_inventory.qty+EXCLUDED.qty`,
      [crypto.randomUUID(), userId, kind, catalogId, qty, at]
    );
    await sql.query(
      `INSERT INTO ll_promo_grants(id,user_id,actor_id,kind,catalog_id,item_kind,qty,currency,amount,marks,reason,created_at)
       VALUES($1,$2,$3,'item',$4,$5,$6,NULL,0,0,$7,$8)`,
      [grantId, userId, user.id, catalogId, kind, qty, reason, at]
    );
    await audit(sql, user.id, userId, 'economy.promo_item', { catalogId, kind, qty, reason });
    return json({ ok: true, grantId, item: catalogId, kind, qty });
  }

  if (url.pathname === '/api/admin/console/economy/refund' && request.method === 'POST') {
    if (!can(actor.role, PERMISSIONS.MANAGE_ECONOMY)) return fail('Economy access required.', 403, 'forbidden');
    const body = safeDetail(await request.json().catch(() => ({})));
    const userId = typeof body.userId === 'string' ? body.userId : '';
    const ledgerId = typeof body.ledgerId === 'string' ? body.ledgerId : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 280) : 'authorised refund';
    if (!ledgerId) return fail('A ledgerId is required.', 400, 'invalid_input');
    const originalRows = (await sql.query(
      'SELECT currency FROM ll_ledger WHERE id=$1 AND user_id=$2 LIMIT 1',
      [ledgerId, userId]
    )) as Array<Row>;
    if (!originalRows[0]) return fail('That transaction cannot be refunded.', 409, 'rejected');
    const originalCurrency = String(originalRows[0].currency ?? '');
    if (!isWalletCurrency(originalCurrency)) {
      return fail('That transaction used a retired currency and cannot be refunded into the current economy.', 409, 'retired_currency');
    }
    const column = originalCurrency === TONGBAO ? 'tongbao' : 'yuanzi';
    const rows = (await sql.query(
      `WITH lock AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))),
       original AS MATERIALIZED (
         SELECT id,user_id,currency,delta,reason,ref FROM ll_ledger
         WHERE id=$1 AND user_id=$2 AND status='completed' AND delta<0 AND reason LIKE 'purchase:%'
           AND currency=$5 AND EXISTS(SELECT 1 FROM lock)
       ),
       already AS MATERIALIZED (
         SELECT 1 FROM ll_ledger WHERE user_id=$2 AND reason LIKE 'refund:%' AND ref=$1
           AND EXISTS(SELECT 1 FROM lock)
       ),
       credit AS (
         UPDATE ll_wallets SET ${column}=${column}+(-(SELECT delta FROM original))
         WHERE user_id=$2 AND EXISTS(SELECT 1 FROM original) AND NOT EXISTS(SELECT 1 FROM already)
         RETURNING ${column} AS balance
       ),
       ledger AS (
         INSERT INTO ll_ledger(id,user_id,currency,account,delta,balance_after,reason,ref,idempotency_key,status,created_at)
         SELECT $3,$2,$5,'wallet',-(SELECT delta FROM original),credit.balance,
                'refund:'||split_part((SELECT reason FROM original),':',2),(SELECT id FROM original),
                'refund:'||$1,'completed',$4
         FROM credit RETURNING id
       ),
       revoke AS (
         UPDATE ll_inventory SET qty=qty-1
         WHERE user_id=$2 AND catalog_id=(SELECT ref FROM original)
           AND kind=split_part((SELECT reason FROM original),':',2)
           AND EXISTS(SELECT 1 FROM ledger)
         RETURNING id
       ),
       cleanup AS (
         DELETE FROM ll_inventory WHERE user_id=$2 AND qty<=0 AND EXISTS(SELECT 1 FROM ledger) RETURNING id
       )
       SELECT (SELECT balance FROM credit) AS balance,(SELECT id FROM ledger) AS ledger_id,
              (SELECT ref FROM original) AS item`,
      [ledgerId, userId, crypto.randomUUID(), Date.now(), originalCurrency]
    )) as Array<Row>;
    if (!rows[0]?.ledger_id) return fail('That transaction cannot be refunded.', 409, 'rejected');
    const walletRows = (await sql.query('SELECT yuanzi,tongbao,marks,cash FROM ll_wallets WHERE user_id=$1 LIMIT 1', [userId])) as Array<Row>;
    await audit(sql, user.id, userId, 'economy.refund', { ledgerId, currency: originalCurrency, item: rows[0].item, reason });
    return json({ ok: true, refund: rows[0].ledger_id, userId, currency: originalCurrency, item: rows[0].item, wallet: walletView(walletRows[0]) });
  }

  const reportMatch = url.pathname.match(/^\/api\/admin\/console\/reports\/([^/]+)$/);
  if (reportMatch && request.method === 'POST') {
    if (!can(actor.role, PERMISSIONS.REVIEW_REPORTS)) return fail('Report review permission required.', 403, 'forbidden');
    const body = safeDetail(await request.json().catch(() => ({})));
    const status = body.status;
    if (status !== 'reviewed' && status !== 'actioned') return fail('Invalid report status.', 400, 'invalid_input');
    const id = decodeURIComponent(reportMatch[1]);
    const result = await sql.query('UPDATE ll_reports SET status=$2 WHERE id=$1 RETURNING id', [id, status]) as Array<{id:string}>;
    if (!result.length) return fail('Report not found.', 404, 'not_found');
    await audit(sql, user.id, null, 'report.status_changed', { reportId: id, status });
    return json({ ok: true });
  }

  const suspendMatch = url.pathname.match(/^\/api\/admin\/console\/players\/([^/]+)\/suspension$/);
  if (suspendMatch && request.method === 'POST') {
    if (!can(actor.role, PERMISSIONS.MODERATE_PLAYERS)) return fail('Moderation permission required.', 403, 'forbidden');
    const targetId = decodeURIComponent(suspendMatch[1]);
    if (targetId === user.id) return fail('You cannot suspend your own account.', 400, 'self_change');
    const body = safeDetail(await request.json().catch(() => ({})));
    const hours = Number(body.hours);
    if (!Number.isInteger(hours) || hours < 0 || hours > 720) return fail('Suspension must be between 0 and 720 hours.', 400, 'invalid_input');
    const target = await sql.query(`SELECT a.id,a.handle,s.role AS staff_role FROM ll_accounts a LEFT JOIN ll_staff_assignments s ON s.user_id=a.id AND s.active=TRUE WHERE a.id=$1 LIMIT 1`, [targetId]) as Array<{id:string;handle:string;staff_role:string|null}>;
    if (!target.length) return fail('Player not found.', 404, 'not_found');
    if (target[0].staff_role) return fail('Staff accounts cannot be suspended through player moderation.', 403, 'staff_protected');
    const until = hours === 0 ? 0 : Date.now() + hours * 60 * 60 * 1000;
    await sql.query('UPDATE ll_accounts SET suspended_until=$2 WHERE id=$1', [targetId, until]);
    await audit(sql, user.id, targetId, hours ? 'player.suspended' : 'player.unsuspended', { hours, until });
    return json({ ok: true, suspendedUntil: until });
  }

  /* ---------------------------- player record ---------------------------- */
  const playerMatch = url.pathname.match(/^\/api\/admin\/console\/players\/([^/]+)$/);
  if (playerMatch && request.method === 'GET') {
    if (!can(actor.role, PERMISSIONS.VIEW_PLAYER_PROFILES)) return fail('Player profile access required.', 403, 'forbidden');
    const targetId = decodeURIComponent(playerMatch[1]);
    const rows = await sql.query(
      'SELECT id,handle,display_name,email,created_at,suspended_until FROM ll_accounts WHERE id=$1 LIMIT 1', [targetId]
    ) as Row[];
    if (!rows[0]) return fail('Player not found.', 404, 'not_found');
    const account = rows[0];
    const [staff, actions, reports, grants] = await Promise.all([
      staffFor(sql, targetId),
      can(actor.role, PERMISSIONS.VIEW_MODERATION_HISTORY)
        ? sql.query(`SELECT m.id,m.kind,m.reason,m.details,m.duration_hours,m.expires_at,m.created_at,
            m.revoked_at,m.revoke_reason,a.handle AS actor_handle
            FROM ll_moderation_actions m LEFT JOIN ll_accounts a ON a.id=m.actor_id
            WHERE m.target_id=$1 ORDER BY m.created_at DESC LIMIT 100`, [targetId])
        : Promise.resolve([]),
      can(actor.role, PERMISSIONS.REVIEW_REPORTS)
        ? sql.query(`SELECT r.id,r.reason,r.details,r.status,r.created_at,reporter.handle AS reporter_handle
            FROM ll_reports r JOIN ll_accounts reporter ON reporter.id=r.reporter_id
            WHERE r.target_user_id=$1 ORDER BY r.created_at DESC LIMIT 50`, [targetId])
        : Promise.resolve([]),
      can(actor.role, PERMISSIONS.MANAGE_ROOM_PERMISSIONS)
        ? sql.query(`SELECT id,room_id,room_kind,access_level,reason,expires_at,created_at
            FROM ll_room_access_grants WHERE granted_to=$1 AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 50`, [targetId])
        : Promise.resolve([]),
    ]);
    return json({
      account: {
        id: String(account.id), handle: String(account.handle),
        displayName: String(account.display_name ?? account.handle),
        email: can(actor.role, PERMISSIONS.MANAGE_PLAYER_ACCOUNTS) ? String(account.email ?? '') : null,
        createdAt: Number(account.created_at), suspendedUntil: Number(account.suspended_until ?? 0),
        staffRole: staff?.role ?? null, displayRole: roleDisplayName(staff?.role ?? 'member'),
        color: roleColor(staff?.role ?? 'member'), departments: staff?.departments ?? [],
      },
      moderation: (actions as Row[]).map((row) => ({
        id: String(row.id), kind: String(row.kind), reason: String(row.reason), details: String(row.details ?? ''),
        durationHours: row.duration_hours === null ? null : Number(row.duration_hours),
        expiresAt: row.expires_at === null ? null : Number(row.expires_at), createdAt: Number(row.created_at),
        revokedAt: row.revoked_at === null ? null : Number(row.revoked_at), revokeReason: String(row.revoke_reason ?? ''),
        actor: row.actor_handle ? String(row.actor_handle) : null,
      })),
      reports: (reports as Row[]).map((row) => ({
        id: String(row.id), reason: String(row.reason), details: String(row.details ?? ''),
        status: String(row.status), createdAt: Number(row.created_at), reporter: String(row.reporter_handle),
      })),
      roomAccess: (grants as Row[]).map((row) => ({
        id: String(row.id), roomId: String(row.room_id), roomKind: String(row.room_kind),
        accessLevel: String(row.access_level), reason: String(row.reason),
        expiresAt: row.expires_at === null ? null : Number(row.expires_at), createdAt: Number(row.created_at),
      })),
    });
  }

  /* ---------------------------- moderation ------------------------------- */
  const moderationMatch = url.pathname.match(/^\/api\/admin\/console\/players\/([^/]+)\/moderation$/);
  if (moderationMatch && request.method === 'POST') {
    if (!can(actor.role, PERMISSIONS.MODERATE_PLAYERS)) return fail('Moderation permission required.', 403, 'forbidden');
    const targetId = decodeURIComponent(moderationMatch[1]);
    if (targetId === user.id) return fail('You cannot moderate your own account.', 400, 'self_change');
    const body = safeDetail(await request.json().catch(() => ({})));
    const kind = String(body.kind ?? '');
    if (!['warning', 'restriction', 'suspension', 'escalation', 'note'].includes(kind)) return fail('Invalid moderation action.', 400, 'invalid_input');
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 280) : '';
    if (reason.length < 3) return fail('A reason of at least 3 characters is required.', 400, 'invalid_input');
    const details = typeof body.details === 'string' ? body.details.trim().slice(0, 2000) : '';
    const targetRows = await sql.query(
      'SELECT id,handle,suspended_until FROM ll_accounts WHERE id=$1 LIMIT 1', [targetId]
    ) as Row[];
    if (!targetRows[0]) return fail('Player not found.', 404, 'not_found');
    const targetStaff = await staffFor(sql, targetId);
    if (targetStaff && kind !== 'note') return fail('Staff accounts cannot be moderated here.', 403, 'staff_protected');
    let hours: number | null = null;
    if (kind === 'suspension' || kind === 'restriction') {
      hours = Number(body.hours);
      if (!Number.isInteger(hours) || hours < 0 || hours > 720) return fail('Duration must be between 0 and 720 hours.', 400, 'invalid_input');
    }
    const now = Date.now();
    const expiresAt = hours ? now + hours * 60 * 60 * 1000 : null;
    const previousState = { suspendedUntil: Number(targetRows[0].suspended_until ?? 0) };
    if (kind === 'suspension' || kind === 'restriction') {
      await sql.query('UPDATE ll_accounts SET suspended_until=$2 WHERE id=$1', [targetId, expiresAt ?? 0]);
      if (hours) await sql.query('DELETE FROM ll_sessions WHERE account_id=$1', [targetId]);
    }
    const actionId = crypto.randomUUID();
    await sql.query(
      `INSERT INTO ll_moderation_actions(id,target_id,actor_id,report_id,kind,reason,details,duration_hours,expires_at,
         previous_state_json,new_state_json,created_at,revoked_at,revoked_by,revoke_reason)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NULL,NULL,'')`,
      [actionId, targetId, user.id, typeof body.reportId === 'string' ? body.reportId : null, kind, reason, details,
       hours, expiresAt, JSON.stringify(previousState), JSON.stringify({ suspendedUntil: expiresAt ?? previousState.suspendedUntil }), now]
    );
    await audit(sql, user.id, targetId, `moderation.${kind}`, { actionId, reason, hours, expiresAt, ...previousState });
    await notify(sql, {
      userId: targetId, kind: `moderation_${kind}`, title: `Moderation notice: ${kind}`,
      body: reason, dedupeKey: `moderation:${actionId}`,
    });
    return json({ ok: true, actionId, kind, reason, expiresAt, suspendedUntil: expiresAt ?? previousState.suspendedUntil });
  }

  const revokeMatch = url.pathname.match(/^\/api\/admin\/console\/moderation\/([^/]+)\/revoke$/);
  if (revokeMatch && request.method === 'POST') {
    if (!can(actor.role, PERMISSIONS.MODERATE_PLAYERS)) return fail('Moderation permission required.', 403, 'forbidden');
    const actionId = decodeURIComponent(revokeMatch[1]);
    const body = safeDetail(await request.json().catch(() => ({})));
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 280) : '';
    if (reason.length < 3) return fail('A revocation reason is required.', 400, 'invalid_input');
    const rows = await sql.query(
      'SELECT id,target_id,kind,revoked_at FROM ll_moderation_actions WHERE id=$1 LIMIT 1', [actionId]
    ) as Row[];
    if (!rows[0]) return fail('Moderation action not found.', 404, 'not_found');
    if (rows[0].revoked_at) return fail('That action is already revoked.', 409, 'conflict');
    if (!['suspension', 'restriction'].includes(String(rows[0].kind))) return fail('Only restrictions and suspensions can be revoked.', 400, 'invalid_input');
    const targetId = String(rows[0].target_id);
    await sql.query('UPDATE ll_moderation_actions SET revoked_at=$2,revoked_by=$3,revoke_reason=$4 WHERE id=$1', [actionId, Date.now(), user.id, reason]);
    await sql.query('UPDATE ll_accounts SET suspended_until=0 WHERE id=$1', [targetId]);
    await audit(sql, user.id, targetId, 'moderation.revoked', { actionId, reason, previousState: 'restricted', newState: 'active' });
    await notify(sql, {
      userId: targetId, kind: 'moderation_revoked', title: 'A moderation action was revoked',
      body: reason, dedupeKey: `moderation-revoked:${actionId}`,
    });
    return json({ ok: true });
  }

  /* ------------------------------ appeals -------------------------------- */
  if (url.pathname === '/api/admin/console/appeals' && request.method === 'GET') {
    if (!can(actor.role, PERMISSIONS.REVIEW_APPEALS)) return fail('Appeal review permission required.', 403, 'forbidden');
    const status = url.searchParams.get('status') === 'all' ? 'all' : 'open';
    const rows = await sql.query(
      `SELECT p.id,p.action_id,p.target_id,p.message,p.status,p.review_note,p.created_at,p.reviewed_at,
        t.handle AS target_handle,a.kind AS action_kind,a.reason AS action_reason
       FROM ll_moderation_appeals p JOIN ll_accounts t ON t.id=p.target_id
       LEFT JOIN ll_moderation_actions a ON a.id=p.action_id
       WHERE ($1='all' OR p.status='open') ORDER BY p.created_at DESC LIMIT 100`, [status]
    ) as Row[];
    return json(rows.map((row) => ({
      id: String(row.id), actionId: String(row.action_id), targetId: String(row.target_id),
      target: String(row.target_handle), message: String(row.message), status: String(row.status),
      reviewNote: String(row.review_note ?? ''), createdAt: Number(row.created_at),
      reviewedAt: row.reviewed_at === null ? null : Number(row.reviewed_at),
      actionKind: row.action_kind ? String(row.action_kind) : null, actionReason: row.action_reason ? String(row.action_reason) : null,
    })));
  }

  const appealReviewMatch = url.pathname.match(/^\/api\/admin\/console\/appeals\/([^/]+)\/review$/);
  if (appealReviewMatch && request.method === 'POST') {
    if (!can(actor.role, PERMISSIONS.REVIEW_APPEALS)) return fail('Appeal review permission required.', 403, 'forbidden');
    const appealId = decodeURIComponent(appealReviewMatch[1]);
    const body = safeDetail(await request.json().catch(() => ({})));
    const status = body.status === 'overturned' ? 'overturned' : body.status === 'upheld' ? 'upheld' : '';
    if (!status) return fail('Appeal status must be upheld or overturned.', 400, 'invalid_input');
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '';
    const rows = await sql.query(
      'SELECT id,action_id,target_id,status FROM ll_moderation_appeals WHERE id=$1 LIMIT 1', [appealId]
    ) as Row[];
    if (!rows[0]) return fail('Appeal not found.', 404, 'not_found');
    if (rows[0].status !== 'open') return fail('That appeal has already been reviewed.', 409, 'conflict');
    const targetId = String(rows[0].target_id);
    await sql.query('UPDATE ll_moderation_appeals SET status=$2,reviewed_by=$3,review_note=$4,reviewed_at=$5 WHERE id=$1',
      [appealId, status, user.id, note, Date.now()]);
    if (status === 'overturned') {
      await sql.query('UPDATE ll_moderation_actions SET revoked_at=$2,revoked_by=$3,revoke_reason=$4 WHERE id=$1 AND revoked_at IS NULL',
        [String(rows[0].action_id), Date.now(), user.id, `appeal:${appealId}`]);
      await sql.query('UPDATE ll_accounts SET suspended_until=0 WHERE id=$1', [targetId]);
    }
    await audit(sql, user.id, targetId, `appeal.${status}`, { appealId, previousState: 'open', newState: status, note });
    await notify(sql, {
      userId: targetId, kind: `appeal_${status}`, title: `Your appeal was ${status}`,
      body: note || `Your moderation appeal was ${status}.`, dedupeKey: `appeal:${appealId}:${status}`,
    });
    return json({ ok: true, status });
  }

  /* ------------------------------ support -------------------------------- */
  if (url.pathname === '/api/admin/console/support' && request.method === 'GET') {
    if (!can(actor.role, PERMISSIONS.ACCESS_SUPPORT_TOOLS)) return fail('Support tools permission required.', 403, 'forbidden');
    const status = (url.searchParams.get('status') ?? 'open').slice(0, 20);
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 64);
    const rows = await sql.query(
      `SELECT r.id,r.category,r.subject,r.status,r.priority,r.created_at,r.updated_at,r.closed_at,
        u.handle AS user_handle,a.handle AS assignee_handle,
        (SELECT COUNT(*) FROM ll_support_notes n WHERE n.request_id=r.id) AS note_count
       FROM ll_support_requests r LEFT JOIN ll_accounts u ON u.id=r.user_id
       LEFT JOIN ll_accounts a ON a.id=r.assignee_id
       WHERE ($1='all' OR r.status=$1) AND ($2='' OR r.subject ILIKE $3 OR u.handle ILIKE $3)
       ORDER BY CASE r.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, r.updated_at DESC
       LIMIT 100`, [status, q, `%${q}%`]
    ) as Row[];
    return json(rows.map((row) => ({
      id: String(row.id), category: String(row.category), subject: String(row.subject),
      status: String(row.status), priority: String(row.priority), createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at), closedAt: row.closed_at === null ? null : Number(row.closed_at),
      user: row.user_handle ? String(row.user_handle) : null,
      assignee: row.assignee_handle ? String(row.assignee_handle) : null,
      notes: Number(row.note_count ?? 0),
    })));
  }

  if (url.pathname === '/api/admin/console/support' && request.method === 'POST') {
    if (!can(actor.role, PERMISSIONS.MANAGE_SUPPORT_REQUESTS)) return fail('Support management permission required.', 403, 'forbidden');
    const body = safeDetail(await request.json().catch(() => ({})));
    const handle = typeof body.handle === 'string' ? body.handle.trim().toLowerCase() : '';
    const category = typeof body.category === 'string' ? body.category.trim().slice(0, 40) : '';
    const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 120) : '';
    if (!category || subject.length < 3) return fail('A category and subject are required.', 400, 'invalid_input');
    const target = handle
      ? await sql.query('SELECT id FROM ll_accounts WHERE lower(handle)=$1 LIMIT 1', [handle]) as Row[]
      : [];
    if (handle && !target[0]) return fail('Player not found.', 404, 'not_found');
    const id = crypto.randomUUID();
    const now = Date.now();
    await sql.query(
      `INSERT INTO ll_support_requests(id,user_id,category,subject,body,status,priority,assignee_id,created_at,updated_at,closed_at)
       VALUES($1,$2,$3,$4,$5,'open',$6,NULL,$7,$7,NULL)`,
      [id, target[0] ? String(target[0].id) : null, category, subject, typeof body.body === 'string' ? body.body.slice(0, 4000) : '',
       ['low', 'normal', 'high', 'urgent'].includes(String(body.priority)) ? String(body.priority) : 'normal', now]
    );
    await audit(sql, user.id, target[0] ? String(target[0].id) : null, 'support.created', { requestId: id, category, subject });
    await notify(sql, { role: 'support', kind: 'support_created', title: `New support request: ${subject}`, body: category, dedupeKey: `support:${id}:created` });
    return json({ ok: true, id });
  }

  const supportMatch = url.pathname.match(/^\/api\/admin\/console\/support\/([^/]+)$/);
  if (supportMatch && request.method === 'GET') {
    if (!can(actor.role, PERMISSIONS.ACCESS_SUPPORT_TOOLS)) return fail('Support tools permission required.', 403, 'forbidden');
    const id = decodeURIComponent(supportMatch[1]);
    const rows = await sql.query(
      `SELECT r.id,r.category,r.subject,r.body,r.status,r.priority,r.created_at,r.updated_at,r.closed_at,
        u.handle AS user_handle,a.handle AS assignee_handle FROM ll_support_requests r
        LEFT JOIN ll_accounts u ON u.id=r.user_id LEFT JOIN ll_accounts a ON a.id=r.assignee_id
        WHERE r.id=$1 LIMIT 1`, [id]
    ) as Row[];
    if (!rows[0]) return fail('Support request not found.', 404, 'not_found');
    const notes = await sql.query(
      'SELECT n.id,n.body,n.created_at,a.handle AS author_handle FROM ll_support_notes n LEFT JOIN ll_accounts a ON a.id=n.author_id WHERE n.request_id=$1 ORDER BY n.created_at', [id]
    ) as Row[];
    const row = rows[0];
    return json({
      request: {
        id: String(row.id), category: String(row.category), subject: String(row.subject), body: String(row.body ?? ''),
        status: String(row.status), priority: String(row.priority), createdAt: Number(row.created_at),
        updatedAt: Number(row.updated_at), closedAt: row.closed_at === null ? null : Number(row.closed_at),
        user: row.user_handle ? String(row.user_handle) : null, assignee: row.assignee_handle ? String(row.assignee_handle) : null,
      },
      notes: notes.map((note) => ({ id: String(note.id), body: String(note.body), createdAt: Number(note.created_at), author: note.author_handle ? String(note.author_handle) : null })),
    });
  }

  if (supportMatch && request.method === 'POST') {
    if (!can(actor.role, PERMISSIONS.MANAGE_SUPPORT_REQUESTS)) return fail('Support management permission required.', 403, 'forbidden');
    const id = decodeURIComponent(supportMatch[1]);
    const body = safeDetail(await request.json().catch(() => ({})));
    const rows = await sql.query('SELECT id,user_id,status FROM ll_support_requests WHERE id=$1 LIMIT 1', [id]) as Row[];
    if (!rows[0]) return fail('Support request not found.', 404, 'not_found');
    const status = ['open', 'assigned', 'resolved', 'closed'].includes(String(body.status)) ? String(body.status) : String(rows[0].status);
    const priority = ['low', 'normal', 'high', 'urgent'].includes(String(body.priority)) ? String(body.priority) : null;
    const assignee = body.assignee === 'me' ? user.id : body.assignee === null ? null : typeof body.assignee === 'string' ? body.assignee : undefined;
    const now = Date.now();
    await sql.query(
      `UPDATE ll_support_requests SET status=$2,priority=COALESCE($3,priority),assignee_id=$4,
         updated_at=$5,closed_at=CASE WHEN $2 IN ('resolved','closed') THEN $5 ELSE NULL END WHERE id=$1`,
      [id, status, priority, assignee === undefined ? null : assignee, now]
    );
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 2000) : '';
    if (note) {
      await sql.query('INSERT INTO ll_support_notes(id,request_id,author_id,body,created_at) VALUES($1,$2,$3,$4,$5)',
        [crypto.randomUUID(), id, user.id, note, now]);
    }
    await audit(sql, user.id, rows[0].user_id ? String(rows[0].user_id) : null, 'support.updated', {
      requestId: id, previousState: String(rows[0].status), newState: status, priority, note: Boolean(note),
    });
    if (rows[0].user_id) {
      await notify(sql, {
        userId: String(rows[0].user_id), kind: 'support_updated', title: 'Your support request was updated',
        body: `Status: ${status}.`, dedupeKey: `support:${id}:${status}:${now}`,
      });
    }
    return json({ ok: true, status });
  }

  /* --------------------------- announcements ----------------------------- */
  if (url.pathname === '/api/admin/console/announcements' && request.method === 'GET') {
    const rows = await sql.query(
      `SELECT id,title,body,severity,active,created_at,expires_at FROM ll_admin_announcements
       ORDER BY active DESC, created_at DESC LIMIT 50`
    ) as Row[];
    return json(rows.map((row) => ({
      id: String(row.id), title: String(row.title), body: String(row.body ?? ''), severity: String(row.severity),
      active: Boolean(row.active), createdAt: Number(row.created_at),
      expiresAt: row.expires_at === null ? null : Number(row.expires_at),
    })));
  }

  if (url.pathname === '/api/admin/console/announcements' && request.method === 'POST') {
    if (!can(actor.role, PERMISSIONS.MANAGE_ANNOUNCEMENTS)) return fail('Announcement permission required.', 403, 'forbidden');
    const body = safeDetail(await request.json().catch(() => ({})));
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    if (title.length < 3) return fail('An announcement title is required.', 400, 'invalid_input');
    const severity = ['info', 'warning', 'critical'].includes(String(body.severity)) ? String(body.severity) : 'info';
    const id = crypto.randomUUID();
    const now = Date.now();
    await sql.query(
      'INSERT INTO ll_admin_announcements(id,actor_id,title,body,severity,active,created_at,expires_at) VALUES($1,$2,$3,$4,$5,TRUE,$6,$7)',
      [id, user.id, title, typeof body.body === 'string' ? body.body.slice(0, 2000) : '', severity, now, isoDate(body.expiresAt)]
    );
    await audit(sql, user.id, null, 'announcement.published', { announcementId: id, title, severity });
    return json({ ok: true, id });
  }

  const announcementMatch = url.pathname.match(/^\/api\/admin\/console\/announcements\/([^/]+)$/);
  if (announcementMatch && request.method === 'DELETE') {
    if (!can(actor.role, PERMISSIONS.MANAGE_ANNOUNCEMENTS)) return fail('Announcement permission required.', 403, 'forbidden');
    const id = decodeURIComponent(announcementMatch[1]);
    const result = await sql.query('UPDATE ll_admin_announcements SET active=FALSE WHERE id=$1 RETURNING id', [id]) as Row[];
    if (!result[0]) return fail('Announcement not found.', 404, 'not_found');
    await audit(sql, user.id, null, 'announcement.retired', { announcementId: id, previousState: 'active', newState: 'inactive' });
    return json({ ok: true });
  }

  /* ---------------------------- room access ------------------------------ */
  if (url.pathname === '/api/admin/console/rooms/access' && request.method === 'GET') {
    if (!can(actor.role, PERMISSIONS.MANAGE_ROOM_PERMISSIONS)) return fail('Room permission access required.', 403, 'forbidden');
    const roomId = (url.searchParams.get('roomId') ?? '').slice(0, 120);
    const rows = await sql.query(
      `SELECT g.id,g.room_id,g.room_kind,g.access_level,g.reason,g.expires_at,g.created_at,g.revoked_at,
        u.handle AS granted_to_handle,b.handle AS granted_by_handle
       FROM ll_room_access_grants g LEFT JOIN ll_accounts u ON u.id=g.granted_to
       LEFT JOIN ll_accounts b ON b.id=g.granted_by
       WHERE ($1='' OR g.room_id=$1) ORDER BY g.created_at DESC LIMIT 100`, [roomId]
    ) as Row[];
    return json(rows.map((row) => ({
      id: String(row.id), roomId: String(row.room_id), roomKind: String(row.room_kind),
      accessLevel: String(row.access_level), reason: String(row.reason), createdAt: Number(row.created_at),
      expiresAt: row.expires_at === null ? null : Number(row.expires_at),
      revokedAt: row.revoked_at === null ? null : Number(row.revoked_at),
      grantedTo: row.granted_to_handle ? String(row.granted_to_handle) : null,
      grantedBy: row.granted_by_handle ? String(row.granted_by_handle) : null,
    })));
  }

  if (url.pathname === '/api/admin/console/rooms/access' && request.method === 'POST') {
    if (!can(actor.role, PERMISSIONS.MANAGE_ROOM_PERMISSIONS)) return fail('Room permission access required.', 403, 'forbidden');
    const body = safeDetail(await request.json().catch(() => ({})));
    const roomId = typeof body.roomId === 'string' ? body.roomId.trim().slice(0, 120) : '';
    const roomKind = body.roomKind === 'world' ? 'world' : body.roomKind === 'suite' ? 'suite' : '';
    const handle = typeof body.handle === 'string' ? body.handle.trim().toLowerCase() : '';
    const accessLevel = ['view', 'enter', 'manage'].includes(String(body.accessLevel)) ? String(body.accessLevel) : 'view';
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 280) : '';
    if (!roomId || !roomKind || !handle || reason.length < 3) return fail('Room, player, access level and reason are required.', 400, 'invalid_input');
    const players = await sql.query('SELECT id,handle FROM ll_accounts WHERE lower(handle)=$1 LIMIT 1', [handle]) as Row[];
    if (!players[0]) return fail('Player not found.', 404, 'not_found');
    const roomTable = roomKind === 'suite' ? 'll_suites' : 'll_worlds';
    const rooms = await sql.query(`SELECT id,owner_id FROM ${roomTable} WHERE id=$1 LIMIT 1`, [roomId]) as Row[];
    if (!rooms[0]) return fail('Room not found.', 404, 'not_found');
    const id = crypto.randomUUID();
    await sql.query(
      `INSERT INTO ll_room_access_grants(id,room_id,room_kind,owner_id,granted_to,granted_by,access_level,reason,expires_at,revoked_at,created_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,NULL,$10)
       ON CONFLICT (room_id,granted_to,access_level) WHERE revoked_at IS NULL DO NOTHING`,
      [id, roomId, roomKind, rooms[0].owner_id ?? null, players[0].id, user.id, accessLevel, reason, isoDate(body.expiresAt), Date.now()]
    );
    await audit(sql, user.id, String(players[0].id), 'room.access_granted', { roomId, roomKind, accessLevel, reason });
    await notify(sql, {
      userId: String(players[0].id), kind: 'room_access', title: `You were granted ${accessLevel} access to a room`,
      body: reason, dedupeKey: `room:${id}`,
    });
    return json({ ok: true, id });
  }

  const roomAccessMatch = url.pathname.match(/^\/api\/admin\/console\/rooms\/access\/([^/]+)$/);
  if (roomAccessMatch && request.method === 'DELETE') {
    if (!can(actor.role, PERMISSIONS.MANAGE_ROOM_PERMISSIONS)) return fail('Room permission access required.', 403, 'forbidden');
    const id = decodeURIComponent(roomAccessMatch[1]);
    const rows = await sql.query('SELECT id,granted_to,room_id FROM ll_room_access_grants WHERE id=$1 LIMIT 1', [id]) as Row[];
    if (!rows[0]) return fail('Room access grant not found.', 404, 'not_found');
    await sql.query('UPDATE ll_room_access_grants SET revoked_at=$2 WHERE id=$1', [id, Date.now()]);
    await audit(sql, user.id, String(rows[0].granted_to), 'room.access_revoked', { grantId: id, roomId: String(rows[0].room_id), previousState: 'granted', newState: 'revoked' });
    await notify(sql, {
      userId: String(rows[0].granted_to), kind: 'room_access_revoked', title: 'Your room access was revoked',
      dedupeKey: `room-revoked:${id}`,
    });
    return json({ ok: true });
  }

  /* ----------------------------- buildings ------------------------------- */
  const BUILDING_ACCESS = ['public', 'private', 'invite', 'friends', 'collab'];
  const BUILDING_STATUS = ['live', 'available', 'offline', 'build_mode', 'build_pending', 'maintenance'];
  if (url.pathname === '/api/admin/console/buildings' && request.method === 'GET') {
    if (!can(actor.role, PERMISSIONS.MANAGE_BUILDING_ACCESS) && !can(actor.role, PERMISSIONS.MANAGE_PUBLIC_SPACES)) {
      return fail('Building management permission required.', 403, 'forbidden');
    }
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 64);
    const [worlds, suites] = await Promise.all([
      sql.query(
        `SELECT w.id,w.name,w.owner_id,w.access,w.status,w.is_official,w.published,a.handle AS owner_handle
         FROM ll_worlds w LEFT JOIN ll_accounts a ON a.id=w.owner_id
         WHERE ($1='' OR w.name ILIKE $2 OR a.handle ILIKE $2)
         ORDER BY w.is_official DESC,w.updated_at DESC LIMIT 100`, [q, `%${q}%`]
      ) as Promise<Row[]>,
      sql.query(
        `SELECT s.id,s.number,s.name,s.floor,s.is_public,s.owner_id,a.handle AS owner_handle
         FROM ll_suites s LEFT JOIN ll_accounts a ON a.id=s.owner_id
         WHERE ($1='' OR s.name ILIKE $2 OR a.handle ILIKE $2 OR s.number ILIKE $2)
         ORDER BY s.floor,s.number LIMIT 100`, [q, `%${q}%`]
      ) as Promise<Row[]>,
    ]);
    return json({
      worlds: worlds.map((row) => ({
        id: String(row.id), name: String(row.name ?? 'Centre'), owner: row.owner_handle ? String(row.owner_handle) : null,
        access: String(row.access ?? 'private'), status: String(row.status ?? 'offline'),
        isOfficial: Boolean(row.is_official), published: Boolean(row.published),
      })),
      suites: suites.map((row) => ({
        id: String(row.id), number: String(row.number ?? ''), name: String(row.name ?? ''),
        floor: Number(row.floor ?? 0), isPublic: Boolean(row.is_public),
        owner: row.owner_handle ? String(row.owner_handle) : null,
      })),
    });
  }

  const buildingMatch = url.pathname.match(/^\/api\/admin\/console\/buildings\/([^/]+)$/);
  if (buildingMatch && request.method === 'POST') {
    const body = safeDetail(await request.json().catch(() => ({})));
    const kind = body.kind === 'suite' ? { kind: 'suite' as const } : { kind: 'world' as const };
    const id = decodeURIComponent(buildingMatch[1]);
    const changingPublic = body.access !== undefined || body.published !== undefined || body.isPublic !== undefined;
    const changingStatus = body.status !== undefined;
    const changingOfficial = body.isOfficial !== undefined;
    if (!changingPublic && !changingStatus && !changingOfficial) return fail('No building change supplied.', 400, 'invalid_input');
    if (changingPublic && !can(actor.role, PERMISSIONS.MANAGE_PUBLIC_SPACES)) return fail('Public space permission required.', 403, 'forbidden');
    if (changingStatus && !can(actor.role, PERMISSIONS.MANAGE_BUILDING_ACCESS)) return fail('Building access permission required.', 403, 'forbidden');
    if (changingOfficial && !can(actor.role, PERMISSIONS.MANAGE_CITY_SETTINGS)) return fail('City settings permission required.', 403, 'forbidden');
    if (body.access !== undefined && !BUILDING_ACCESS.includes(String(body.access))) return fail('Invalid building access.', 400, 'invalid_input');
    if (body.status !== undefined && !BUILDING_STATUS.includes(String(body.status))) return fail('Invalid building status.', 400, 'invalid_input');
    if (kind.kind === 'suite') {
      if (body.status !== undefined || body.access !== undefined || body.isOfficial !== undefined) return fail('Only visibility can be changed for a suite.', 400, 'invalid_input');
      const rows = await sql.query('SELECT id,owner_id,is_public FROM ll_suites WHERE id=$1 LIMIT 1', [id]) as Row[];
      if (!rows[0]) return fail('Suite not found.', 404, 'not_found');
      await sql.query('UPDATE ll_suites SET is_public=$2 WHERE id=$1', [id, Boolean(body.isPublic)]);
      await audit(sql, user.id, rows[0].owner_id ? String(rows[0].owner_id) : null, 'building.visibility_changed', {
        roomId: id, roomKind: 'suite', previousState: Boolean(rows[0].is_public) ? 'public' : 'private', newState: Boolean(body.isPublic) ? 'public' : 'private',
      });
      return json({ ok: true });
    }
    const rows = await sql.query(
      'SELECT id,owner_id,access,status,is_official,published FROM ll_worlds WHERE id=$1 LIMIT 1', [id]
    ) as Row[];
    if (!rows[0]) return fail('Building not found.', 404, 'not_found');
    const previous = {
      access: String(rows[0].access ?? 'private'), status: String(rows[0].status ?? 'offline'),
      isOfficial: Boolean(rows[0].is_official), published: Boolean(rows[0].published),
    };
    const next = {
      access: body.access === undefined ? previous.access : String(body.access),
      status: body.status === undefined ? previous.status : String(body.status),
      isOfficial: body.isOfficial === undefined ? previous.isOfficial : Boolean(body.isOfficial),
      published: body.published === undefined ? previous.published : Boolean(body.published),
    };
    await sql.query(
      'UPDATE ll_worlds SET access=$2,status=$3,is_official=$4,published=$5,updated_at=$6 WHERE id=$1',
      [id, next.access, next.status, next.isOfficial, next.published, Date.now()]
    );
    await audit(sql, user.id, rows[0].owner_id ? String(rows[0].owner_id) : null, 'building.updated', {
      buildingId: id, previousState: previous, newState: next,
    });
    if (rows[0].owner_id) {
      await notify(sql, {
        userId: String(rows[0].owner_id), kind: 'building_updated', title: 'Your building settings were updated',
        body: `Access: ${next.access}.`, dedupeKey: `building:${id}:${Date.now()}`,
      });
    }
    return json({ ok: true, building: next });
  }

  /* --------------------------- notifications ----------------------------- */
  if (url.pathname === '/api/admin/console/notifications' && request.method === 'GET') {
    const rows = await sql.query(
      `SELECT id,kind,title,body,link,created_at,read_at FROM ll_staff_notifications
       WHERE user_id=$1 OR role=$2 ORDER BY created_at DESC LIMIT 50`, [user.id, actor.role]
    ) as Row[];
    return json(rows.map((row) => ({
      id: String(row.id), kind: String(row.kind), title: String(row.title), body: String(row.body ?? ''),
      link: String(row.link ?? ''), createdAt: Number(row.created_at),
      readAt: row.read_at === null ? null : Number(row.read_at),
    })));
  }

  const notificationMatch = url.pathname.match(/^\/api\/admin\/console\/notifications\/([^/]+)\/read$/);
  if (notificationMatch && request.method === 'POST') {
    const id = decodeURIComponent(notificationMatch[1]);
    await sql.query('UPDATE ll_staff_notifications SET read_at=$2 WHERE id=$1 AND (user_id=$3 OR role=$4)', [id, Date.now(), user.id, actor.role]);
    return json({ ok: true });
  }

  return fail('Admin action not found.', 404, 'not_found');
}

/**
 * Player-facing moderation, support and notification routes. These never
 * expose staff data: a player only ever sees their own actions, appeals,
 * requests and notifications.
 */
export async function handlePlayerAdminRoute(request: Request, sql: Sql, user: User | null): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!/^\/api\/(moderation|support|notifications)/.test(path)) return null;
  if (!user) return fail('Sign in to continue.', 401, 'unauthorized');

  if (path === '/api/moderation/actions' && request.method === 'GET') {
    const rows = await sql.query(
      `SELECT id,kind,reason,details,duration_hours,expires_at,created_at,revoked_at,revoke_reason
       FROM ll_moderation_actions WHERE target_id=$1 ORDER BY created_at DESC LIMIT 100`, [user.id]
    ) as Row[];
    return json(rows.map((row) => ({
      id: String(row.id), kind: String(row.kind), reason: String(row.reason), details: String(row.details ?? ''),
      durationHours: row.duration_hours === null ? null : Number(row.duration_hours),
      expiresAt: row.expires_at === null ? null : Number(row.expires_at), createdAt: Number(row.created_at),
      revokedAt: row.revoked_at === null ? null : Number(row.revoked_at), revokeReason: String(row.revoke_reason ?? ''),
    })));
  }

  if (path === '/api/moderation/appeals' && request.method === 'GET') {
    const rows = await sql.query(
      `SELECT id,action_id,message,status,review_note,created_at,reviewed_at FROM ll_moderation_appeals
       WHERE target_id=$1 ORDER BY created_at DESC LIMIT 50`, [user.id]
    ) as Row[];
    return json(rows.map((row) => ({
      id: String(row.id), actionId: String(row.action_id), message: String(row.message),
      status: String(row.status), reviewNote: String(row.review_note ?? ''),
      createdAt: Number(row.created_at), reviewedAt: row.reviewed_at === null ? null : Number(row.reviewed_at),
    })));
  }

  if (path === '/api/moderation/appeals' && request.method === 'POST') {
    const body = safeDetail(await request.json().catch(() => ({})));
    const actionId = typeof body.actionId === 'string' ? body.actionId : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '';
    if (!actionId || message.length < 10) return fail('Choose an action and explain your appeal in at least 10 characters.', 400, 'invalid_input');
    const actions = await sql.query('SELECT id,target_id FROM ll_moderation_actions WHERE id=$1 LIMIT 1', [actionId]) as Row[];
    if (!actions[0] || String(actions[0].target_id) !== user.id) return fail('Moderation action not found.', 404, 'not_found');
    const open = await sql.query("SELECT 1 FROM ll_moderation_appeals WHERE action_id=$1 AND status='open' LIMIT 1", [actionId]) as Row[];
    if (open.length) return fail('You already have an open appeal for that action.', 409, 'conflict');
    const id = crypto.randomUUID();
    await sql.query('INSERT INTO ll_moderation_appeals(id,action_id,target_id,message,status,created_at) VALUES($1,$2,$3,$4,\'open\',$5)',
      [id, actionId, user.id, message, Date.now()]);
    await audit(sql, user.id, user.id, 'appeal.submitted', { appealId: id, actionId });
    for (const role of ['management', 'founder']) {
      await notify(sql, { role, kind: 'appeal_open', title: 'A moderation appeal needs review', body: message.slice(0, 200), dedupeKey: `appeal-open:${id}:${role}` });
    }
    return json({ ok: true, id }, 201);
  }

  if (path === '/api/support/requests' && request.method === 'GET') {
    const rows = await sql.query(
      `SELECT id,category,subject,body,status,priority,created_at,updated_at,closed_at
       FROM ll_support_requests WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50`, [user.id]
    ) as Row[];
    return json(rows.map((row) => ({
      id: String(row.id), category: String(row.category), subject: String(row.subject), body: String(row.body ?? ''),
      status: String(row.status), priority: String(row.priority), createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at), closedAt: row.closed_at === null ? null : Number(row.closed_at),
    })));
  }

  if (path === '/api/support/requests' && request.method === 'POST') {
    const body = safeDetail(await request.json().catch(() => ({})));
    const category = typeof body.category === 'string' ? body.category.trim().slice(0, 40) : '';
    const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 120) : '';
    const text = typeof body.body === 'string' ? body.body.trim().slice(0, 4000) : '';
    if (!category || subject.length < 3) return fail('A category and subject are required.', 400, 'invalid_input');
    const open = await sql.query("SELECT COUNT(*) AS total FROM ll_support_requests WHERE user_id=$1 AND status IN ('open','assigned')", [user.id]) as Row[];
    if (Number(open[0]?.total ?? 0) >= 5) return fail('You already have the maximum number of open support requests.', 429, 'too_many_requests');
    const id = crypto.randomUUID();
    const now = Date.now();
    await sql.query(
      `INSERT INTO ll_support_requests(id,user_id,category,subject,body,status,priority,assignee_id,created_at,updated_at,closed_at)
       VALUES($1,$2,$3,$4,$5,'open','normal',NULL,$6,$6,NULL)`,
      [id, user.id, category, subject, text, now]
    );
    await audit(sql, user.id, user.id, 'support.submitted', { requestId: id, category, subject });
    await notify(sql, { role: 'support', kind: 'support_created', title: `New support request: ${subject}`, body: category, dedupeKey: `support:${id}:created` });
    return json({ ok: true, id }, 201);
  }

  if (path === '/api/notifications' && request.method === 'GET') {
    const rows = await sql.query(
      `SELECT id,kind,title,body,link,created_at,read_at FROM ll_staff_notifications
       WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50`, [user.id]
    ) as Row[];
    return json(rows.map((row) => ({
      id: String(row.id), kind: String(row.kind), title: String(row.title), body: String(row.body ?? ''),
      link: String(row.link ?? ''), createdAt: Number(row.created_at),
      readAt: row.read_at === null ? null : Number(row.read_at),
    })));
  }

  const notificationMatch = path.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (notificationMatch && request.method === 'POST') {
    await sql.query('UPDATE ll_staff_notifications SET read_at=$2 WHERE id=$1 AND user_id=$3', [decodeURIComponent(notificationMatch[1]), Date.now(), user.id]);
    return json({ ok: true });
  }

  return fail('Not found.', 404, 'not_found');
}
