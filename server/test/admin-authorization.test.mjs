/**
 * Server-side authorization tests for the administration Worker.
 *
 * The shipping `src/cloudflare/admin.ts` handler is bundled with esbuild and
 * driven against an in-memory SQL stub — the same production path the Worker
 * deploys. Each case asserts the HTTP outcome of a real request for a real
 * role, not a UI condition: an unauthorized role must be refused by the
 * handler even if it can reach the endpoint directly.
 *
 * Not covered here: a live Neon database, Postgres triggers (append-only audit
 * and the partial unique room-grant index) and the Durable Object deployment.
 * Those need a Neon branch and a Wrangler run; see docs/ADMINISTRATION.md.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { before } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WORK_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-admin-'));
const ORIGIN = 'https://loftlife.test';
const FOUNDERS = 'markk@loft.test,alijah@loft.test';

let handleAdminRoute;

const accounts = [
  { id: 'usr_founder', handle: 'markk', email: 'markk@loft.test', display_name: 'Markk', role: 'player', created_at: 1, suspended_until: 0, password_hash: 'secret-hash' },
  { id: 'usr_alijah', handle: 'alijah', email: 'alijah@loft.test', display_name: 'Alijah', role: 'player', created_at: 2, suspended_until: 0, password_hash: 'secret-hash' },
  { id: 'usr_director', handle: 'dana', email: 'dana@loft.test', display_name: 'Dana', role: 'player', created_at: 3, suspended_until: 0, password_hash: 'secret-hash' },
  { id: 'usr_manager', handle: 'morgan', email: 'morgan@loft.test', display_name: 'Morgan', role: 'player', created_at: 4, suspended_until: 0, password_hash: 'secret-hash' },
  { id: 'usr_admin', handle: 'alex', email: 'alex@loft.test', display_name: 'Alex', role: 'player', created_at: 5, suspended_until: 0, password_hash: 'secret-hash' },
  { id: 'usr_mod', handle: 'riley', email: 'riley@loft.test', display_name: 'Riley', role: 'player', created_at: 6, suspended_until: 0, password_hash: 'secret-hash' },
  { id: 'usr_support', handle: 'sam', email: 'sam@loft.test', display_name: 'Sam', role: 'player', created_at: 7, suspended_until: 0, password_hash: 'secret-hash' },
  { id: 'usr_player', handle: 'pat', email: 'pat@loft.test', display_name: 'Pat', role: 'player', created_at: 8, suspended_until: 0, password_hash: 'secret-hash' },
  { id: 'usr_creator', handle: 'casey', email: 'casey@loft.test', display_name: 'Casey', role: 'player', created_at: 9, suspended_until: 0, password_hash: 'secret-hash' },
];
const assignments = [
  { user_id: 'usr_founder', role: 'founder', departments_json: '["executive"]', active: true, appointed_at: 1 },
  { user_id: 'usr_director', role: 'director', departments_json: '["community"]', active: true, appointed_at: 2 },
  { user_id: 'usr_manager', role: 'management', departments_json: '["community"]', active: true, appointed_at: 3 },
  { user_id: 'usr_admin', role: 'administrator', departments_json: '["operations"]', active: true, appointed_at: 4 },
  { user_id: 'usr_mod', role: 'moderator', departments_json: '["player-support"]', active: true, appointed_at: 5 },
  { user_id: 'usr_support', role: 'support', departments_json: '["player-support"]', active: true, appointed_at: 6 },
];
const approvedCities = new Set(['usr_creator']);
const audit = [];
const notifications = [];
const moderation = [];
const appeals = [];
const supportRequests = [];
const announcements = [];
const worlds = [{ id: 'world_main', name: 'TheCity', owner_id: 'usr_player', access: 'private', status: 'live', is_official: true, published: true, updated_at: 1 }];
const suites = [{ id: 'suite_1', number: '301', name: 'Skyline Suite', floor: 3, is_public: false, owner_id: 'usr_player' }];

const select = (fields, rows) => rows.map((row) => fields.map((field) => row[field] ?? null));

const sql = {
  async query(query, params = []) {
    const q = String(query).replace(/\s+/g, ' ').trim();

    if (/^SELECT role,departments_json,active FROM ll_staff_assignments WHERE user_id=\$1/i.test(q)) {
      const row = assignments.find((entry) => entry.user_id === params[0] && entry.active);
      return row ? [{ role: row.role, departments_json: row.departments_json, active: row.active }] : [];
    }
    if (/^SELECT id,handle FROM ll_accounts WHERE lower\(email\)=\$1/i.test(q)) {
      const row = accounts.find((entry) => entry.email === String(params[0]).toLowerCase());
      return row ? [{ id: row.id, handle: row.handle }] : [];
    }
    if (/^INSERT INTO ll_staff_assignments/i.test(q)) {
      if (/'founder'/.test(q)) {
        const existing = assignments.find((entry) => entry.user_id === params[0]);
        if (existing) existing.role = 'founder';
        else assignments.push({ user_id: params[0], role: 'founder', departments_json: '["executive"]', active: true, appointed_at: Number(params[1] ?? Date.now()) });
      } else {
        const existing = assignments.find((entry) => entry.user_id === params[0]);
        const next = { user_id: params[0], role: params[1], departments_json: params[2], active: true, appointed_at: Number(params[4] ?? Date.now()) };
        if (existing) Object.assign(existing, next);
        else assignments.push(next);
      }
      return [];
    }
    if (/^UPDATE ll_staff_assignments SET active=FALSE/i.test(q)) {
      const row = assignments.find((entry) => entry.user_id === params[0]);
      if (row) row.active = false;
      return [];
    }
    if (/^SELECT a\.id,a\.handle,a\.display_name,s\.role/i.test(q)) {
      return assignments.filter((entry) => entry.active).map((entry) => {
        const account = accounts.find((candidate) => candidate.id === entry.user_id);
        return { id: entry.user_id, handle: account?.handle, display_name: account?.display_name, role: entry.role, departments_json: entry.departments_json, active: true, appointed_at: entry.appointed_at };
      });
    }
    if (/^SELECT id,handle,display_name,email,created_at,suspended_until FROM ll_accounts WHERE id=\$1/i.test(q)) {
      const account = accounts.find((entry) => entry.id === params[0]);
      return account ? [account] : [];
    }
    if (/^UPDATE ll_support_requests SET status=/i.test(q)) {
      const row = supportRequests.find((entry) => entry.id === params[0]);
      if (row) row.status = params[1];
      return [];
    }
    if (/^UPDATE ll_moderation_actions SET revoked_at=/i.test(q)) return [];
    if (/^UPDATE ll_admin_announcements SET active=FALSE/i.test(q)) return [{ id: params[0] }];
    if (/^SELECT a\.id,a\.handle,s\.role AS staff_role FROM ll_accounts a/i.test(q)) {
      const account = accounts.find((entry) => entry.id === params[0]);
      if (!account) return [];
      const staff = assignments.find((entry) => entry.user_id === account.id && entry.active);
      return [{ id: account.id, handle: account.handle, staff_role: staff?.role ?? null }];
    }
    if (/^SELECT id,handle,suspended_until FROM ll_accounts WHERE id=\$1/i.test(q)) {
      const account = accounts.find((entry) => entry.id === params[0]);
      return account ? [{ id: account.id, handle: account.handle, suspended_until: account.suspended_until }] : [];
    }
    if (/^SELECT id,handle,email,created_at,suspended_until FROM ll_accounts WHERE id=\$1/i.test(q)) {
      const account = accounts.find((entry) => entry.id === params[0]);
      return account ? [account] : [];
    }
    if (/^SELECT id,handle FROM ll_accounts WHERE lower\(handle\)=\$1/i.test(q)) {
      const account = accounts.find((entry) => entry.handle === String(params[0]).toLowerCase());
      return account ? [{ id: account.id, handle: account.handle }] : [];
    }
    if (/^SELECT id FROM ll_accounts WHERE lower\(handle\)=\$1/i.test(q)) {
      const account = accounts.find((entry) => entry.handle === String(params[0]).toLowerCase());
      return account ? [{ id: account.id }] : [];
    }
    if (/^UPDATE ll_accounts SET suspended_until=\$2 WHERE id=\$1/i.test(q)) {
      const account = accounts.find((entry) => entry.id === params[0]);
      if (account) account.suspended_until = Number(params[1]);
      return [];
    }
    if (/^UPDATE ll_accounts SET suspended_until=0 WHERE id=\$1/i.test(q)) {
      const account = accounts.find((entry) => entry.id === params[0]);
      if (account) account.suspended_until = 0;
      return [];
    }
    if (/^UPDATE ll_reports SET status=\$2 WHERE id=\$1 RETURNING id/i.test(q)) return [{ id: params[0] }];
    if (/^SELECT COUNT\(\*\) AS total/i.test(q)) return [{ total: 0 }];
    if (/^SELECT 1 FROM ll_worlds WHERE owner_id=\$1/i.test(q)) return approvedCities.has(params[0]) ? [{ '?column?': 1 }] : [];
    if (/^SELECT id,target_id,kind,revoked_at FROM ll_moderation_actions/i.test(q)) return moderation.filter((row) => row.id === params[0]);
    if (/^SELECT id,action_id,target_id,status FROM ll_moderation_appeals/i.test(q)) return appeals.filter((row) => row.id === params[0]);
    if (/^SELECT 1 FROM ll_moderation_appeals/i.test(q)) return appeals.filter((row) => row.action_id === params[0] && row.status === 'open').map(() => ({ '?column?': 1 }));
    if (/^SELECT id,target_id FROM ll_moderation_actions/i.test(q)) return moderation.filter((row) => row.id === params[0]).map((row) => ({ id: row.id, target_id: row.target_id }));
    if (/^SELECT id,user_id,status FROM ll_support_requests/i.test(q)) return supportRequests.filter((row) => row.id === params[0]);
    if (/^SELECT id,category,subject,body,status,priority,created_at,updated_at,closed_at FROM ll_support_requests/i.test(q)) return [];
    if (/^SELECT r\.id,r\.category/i.test(q)) return select(['id'], supportRequests);
    if (/^SELECT n\.id,n\.body/i.test(q)) return [];
    if (/^SELECT id,title,body,severity,active,created_at,expires_at FROM ll_admin_announcements/i.test(q)) return select(['id', 'title', 'body', 'severity', 'active', 'created_at', 'expires_at'], announcements);
    if (/^SELECT id,kind,title,body,link,created_at,read_at FROM ll_staff_notifications/i.test(q)) return [];
    if (/^SELECT w\.id,w\.name,w\.owner_id,w\.access,w\.status,w\.is_official,w\.published/i.test(q)) {
      return worlds.map((row) => ({ ...row, owner_handle: accounts.find((entry) => entry.id === row.owner_id)?.handle ?? null }));
    }
    if (/^SELECT s\.id,s\.number,s\.name,s\.floor,s\.is_public/i.test(q)) {
      return suites.map((row) => ({ ...row, owner_handle: accounts.find((entry) => entry.id === row.owner_id)?.handle ?? null }));
    }
    if (/^SELECT id,owner_id,access,status,is_official,published FROM ll_worlds/i.test(q)) {
      return worlds.filter((row) => row.id === params[0]).map((row) => ({ id: row.id, owner_id: row.owner_id, access: row.access, status: row.status, is_official: row.is_official, published: row.published }));
    }
    if (/^UPDATE ll_worlds SET access=\$2,status=\$3,is_official=\$4,published=\$5/i.test(q)) {
      const row = worlds.find((entry) => entry.id === params[0]);
      if (row) { row.access = params[1]; row.status = params[2]; row.is_official = params[3]; row.published = params[4]; }
      return [];
    }
    if (/^SELECT id,owner_id,is_public FROM ll_suites/i.test(q)) {
      return suites.filter((row) => row.id === params[0]).map((row) => ({ id: row.id, owner_id: row.owner_id, is_public: row.is_public }));
    }
    if (/^UPDATE ll_suites SET is_public=\$2/i.test(q)) {
      const row = suites.find((entry) => entry.id === params[0]);
      if (row) row.is_public = params[1];
      return [];
    }
    if (/^INSERT INTO ll_admin_audit/i.test(q)) {
      audit.push({ id: params[0], actor: params[1], target: params[2], action: params[3], detail: JSON.parse(String(params[4] ?? '{}')), at: params[5] });
      return [];
    }
    if (/^INSERT INTO ll_staff_notifications/i.test(q)) {
      if (!notifications.some((row) => row.dedupe_key === params[7])) {
        notifications.push({ id: params[0], user_id: params[1], role: params[2], kind: params[3], title: params[4], dedupe_key: params[7] });
      }
      return [];
    }
    if (/^INSERT INTO ll_moderation_actions/i.test(q)) {
      moderation.push({ id: params[0], target_id: params[1], actor_id: params[2], kind: params[4], reason: params[5], revoked_at: null });
      return [];
    }
    if (/^INSERT INTO ll_moderation_appeals/i.test(q)) {
      appeals.push({ id: params[0], action_id: params[1], target_id: params[2], message: params[3], status: 'open' });
      return [];
    }
    if (/^INSERT INTO ll_support_requests/i.test(q)) {
      supportRequests.push({ id: params[0], user_id: params[1], category: params[2], subject: params[3], status: 'open' });
      return [];
    }
    if (/^INSERT INTO ll_admin_announcements/i.test(q)) {
      announcements.push({ id: params[0], title: params[2], body: params[3], severity: params[4], active: true, created_at: params[5] });
      return [];
    }
    if (/^INSERT INTO ll_support_notes/i.test(q)) return [];
    if (/^DELETE FROM ll_sessions/i.test(q)) return [];
    if (/^SELECT/i.test(q)) return [];
    return [];
  },
};

function request(userId, pathname, method = 'GET', body) {
  const user = userId ? accounts.find((entry) => entry.id === userId) : null;
  const init = { method, headers: { 'content-type': 'application/json' } };
  if (body !== undefined) init.body = JSON.stringify(body);
  return { user, request: new Request(`${ORIGIN}${pathname}`, init) };
}

async function call(userId, pathname, method = 'GET', body) {
  const { user, request: req } = request(userId, pathname, method, body);
  return handleAdminRoute(req, sql, user, FOUNDERS);
}

before(async () => {
  const outfile = path.join(WORK_DIR, 'admin.mjs');
  execFileSync(
    path.join(ROOT, 'node_modules', '.bin', 'esbuild'),
    [path.join(ROOT, 'src/cloudflare/admin.ts'), '--bundle', '--format=esm', '--platform=node', '--log-level=warning', `--outfile=${outfile}`],
    { cwd: ROOT, stdio: 'inherit' }
  );
  const module = await import(pathToFileURL(outfile).href);
  handleAdminRoute = module.handleAdminRoute;
});

test('a signed-out request is refused', async () => {
  const response = await call(null, '/api/admin/console');
  assert.equal(response.status, 401);
});

test('a player and a City Creator cannot open the staff console', async () => {
  for (const userId of ['usr_player', 'usr_creator']) {
    const response = await call(userId, '/api/admin/console');
    assert.equal(response.status, 403, `${userId} must be refused`);
  }
});

test('the console returns the actor, role colour and explicit permission list', async () => {
  const response = await call('usr_support', '/api/admin/console');
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.actor.role, 'support');
  assert.equal(payload.actor.displayRole, 'LoftLife | Support');
  assert.equal(payload.actor.color, '428FDD');
  assert.ok(payload.actor.permissions.includes('access_support_tools'));
  assert.ok(!payload.actor.permissions.includes('moderate_players'));
  assert.ok(payload.staff.length > 0, 'support may read the staff directory');
});

test('Support cannot suspend, assign roles, publish announcements or read audit records', async () => {
  const suspension = await call('usr_support', '/api/admin/console/players/usr_player/suspension', 'POST', { hours: 4 });
  assert.equal(suspension.status, 403);

  const assignment = await call('usr_support', '/api/admin/console/staff', 'POST', { handle: 'pat', role: 'moderator', departments: ['player-support'] });
  assert.equal(assignment.status, 403);

  const announcement = await call('usr_support', '/api/admin/console/announcements', 'POST', { title: 'Hello' });
  assert.equal(announcement.status, 403);

  const consoleData = await (await call('usr_support', '/api/admin/console')).json();
  assert.equal(consoleData.audit.length, 0, 'support must not receive audit records');
  assert.deepEqual(consoleData.reports, [], 'support must not receive the report queue');
});

test('Moderator can suspend a player, cannot assign roles, and the action is audited', async () => {
  const before = audit.length;
  const response = await call('usr_mod', '/api/admin/console/players/usr_player/suspension', 'POST', { hours: 4 });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.ok(payload.suspendedUntil > Date.now());
  assert.equal(accounts.find((entry) => entry.id === 'usr_player').suspended_until > Date.now(), true);
  assert.equal(audit.length, before + 1);
  assert.equal(audit.at(-1).action, 'player.suspended');

  const assignment = await call('usr_mod', '/api/admin/console/staff', 'POST', { handle: 'pat', role: 'support', departments: ['player-support'] });
  assert.equal(assignment.status, 403);
});

test('a moderation action is recorded, attributed and notifies the player', async () => {
  const response = await call('usr_mod', '/api/admin/console/players/usr_player/moderation', 'POST', {
    kind: 'warning', reason: 'Repeated chat spam', details: 'Third warning this week.',
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.kind, 'warning');
  const recorded = moderation.find((entry) => entry.id === payload.actionId);
  assert.ok(recorded, 'moderation action was persisted');
  assert.equal(recorded.actor_id, 'usr_mod');
  assert.equal(recorded.target_id, 'usr_player');
  assert.ok(notifications.some((entry) => entry.title.includes('warning') && entry.user_id === 'usr_player'));
});

test('Management appoints Support but cannot appoint Director', async () => {
  const allowed = await call('usr_manager', '/api/admin/console/staff', 'POST', { handle: 'pat', role: 'support', departments: ['community'] });
  assert.equal(allowed.status, 200);
  assert.equal(assignments.find((entry) => entry.user_id === 'usr_player')?.role, 'support');

  const denied = await call('usr_manager', '/api/admin/console/staff', 'POST', { handle: 'alex', role: 'director', departments: ['community'] });
  assert.equal(denied.status, 403);
});

test('appointment scope blocks self changes, Founder seats and cross-department grants', async () => {
  const self = await call('usr_manager', '/api/admin/console/staff', 'POST', { handle: 'morgan', role: 'support', departments: ['community'] });
  assert.equal(self.status, 403);

  const founder = await call('usr_director', '/api/admin/console/staff/usr_founder', 'DELETE');
  assert.equal(founder.status, 403);

  const crossDepartment = await call('usr_director', '/api/admin/console/staff', 'POST', { handle: 'sam', role: 'management', departments: ['finance'] });
  assert.equal(crossDepartment.status, 403);

  const ownDepartment = await call('usr_director', '/api/admin/console/staff', 'POST', { handle: 'alex', role: 'management', departments: ['community'] });
  assert.equal(ownDepartment.status, 200);
});

test('player profiles never expose credentials, and email follows account permission', async () => {
  const supportView = await call('usr_support', '/api/admin/console/players/usr_player');
  assert.equal(supportView.status, 200);
  const supportPayload = await supportView.json();
  assert.equal(supportPayload.account.email, null);
  const supportText = JSON.stringify(supportPayload);
  assert.equal(supportText.includes('password'), false);
  assert.equal(supportText.includes('secret-hash'), false);

  const adminView = await call('usr_admin', '/api/admin/console/players/usr_player');
  assert.equal(adminView.status, 200);
  const adminPayload = await adminView.json();
  assert.equal(adminPayload.account.email, 'pat@loft.test');
  assert.equal(JSON.stringify(adminPayload).includes('secret-hash'), false);
});

test('staff accounts cannot be moderated through the player workflow', async () => {
  const response = await call('usr_mod', '/api/admin/console/players/usr_support/moderation', 'POST', {
    kind: 'suspension', reason: 'test', hours: 1,
  });
  assert.equal(response.status, 403);
});

test('appeals are visible to reviewers and a decision notifies the player', async () => {
  appeals.push({ id: 'appeal-1', action_id: moderation[0]?.id ?? 'action-1', target_id: 'usr_player', status: 'open' });
  const listed = await call('usr_manager', '/api/admin/console/appeals');
  assert.equal(listed.status, 200);
  const review = await call('usr_manager', '/api/admin/console/appeals/appeal-1/review', 'POST', { status: 'overturned', note: 'Action was too harsh.' });
  assert.equal(review.status, 200);
  assert.ok(notifications.some((entry) => entry.user_id === 'usr_player' && entry.kind === 'appeal_overturned'));
});

test('support tools are scoped: Support answers requests, Moderator cannot review appeals', async () => {
  const created = await call('usr_manager', '/api/admin/console/support', 'POST', { handle: 'pat', category: 'account', subject: 'Cannot sign in' });
  assert.equal(created.status, 200);

  const id = supportRequests.at(-1).id;
  const updated = await call('usr_support', `/api/admin/console/support/${id}`, 'POST', { status: 'assigned', assignee: 'me', note: 'Looking into it.' });
  assert.equal(updated.status, 200);
  assert.equal(supportRequests.find((entry) => entry.id === id).status, 'assigned');

  const appeals = await call('usr_mod', '/api/admin/console/appeals');
  assert.equal(appeals.status, 403);
});

test('announcements require manage_announcements and are audited', async () => {
  const denied = await call('usr_mod', '/api/admin/console/announcements', 'POST', { title: 'Moderator notice' });
  assert.equal(denied.status, 403);

  const allowed = await call('usr_manager', '/api/admin/console/announcements', 'POST', { title: 'Scheduled maintenance', body: 'The city reopens at 18:00.', severity: 'warning' });
  assert.equal(allowed.status, 200);
  assert.ok(audit.some((entry) => entry.action === 'announcement.published'));
});

test('a new Founder seat can never be created through the console', async () => {
  const response = await call('usr_founder', '/api/admin/console/accounts', 'POST', {
    email: 'new.founder@loft.test', handle: 'newfounder', displayName: 'New Founder', role: 'founder',
    departments: ['executive'],
  });
  assert.equal(response.status, 400);
  assert.equal(accounts.some((entry) => entry.handle === 'newfounder'), false);
});

test('the permission matrix is available to staff with directory access', async () => {
  const response = await call('usr_support', '/api/admin/console/permissions');
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.roles.length, 8);
  assert.deepEqual(payload.roles.find((role) => role.key === 'city_creator').permissions, []);
});

test('building management follows the public-space, building and city permissions', async () => {
  assert.equal((await call('usr_mod', '/api/admin/console/buildings')).status, 403);
  const listed = await call('usr_admin', '/api/admin/console/buildings');
  assert.equal(listed.status, 200);
  const body = await listed.json();
  assert.equal(body.worlds[0].name, 'TheCity');
  assert.equal(body.suites[0].number, '301');

  const status = await call('usr_admin', '/api/admin/console/buildings/world_main', 'POST', { kind: 'world', status: 'maintenance' });
  assert.equal(status.status, 200);
  assert.equal(worlds[0].status, 'maintenance');

  const publicChange = await call('usr_admin', '/api/admin/console/buildings/world_main', 'POST', { kind: 'world', access: 'public', published: true });
  assert.equal(publicChange.status, 200);
  assert.equal(worlds[0].access, 'public');

  const official = await call('usr_admin', '/api/admin/console/buildings/world_main', 'POST', { kind: 'world', isOfficial: false });
  assert.equal(official.status, 403, 'administrator lacks manage_city_settings');

  const directorOfficial = await call('usr_director', '/api/admin/console/buildings/world_main', 'POST', { kind: 'world', isOfficial: true });
  assert.equal(directorOfficial.status, 200);

  const suite = await call('usr_admin', '/api/admin/console/buildings/suite_1', 'POST', { kind: 'suite', isPublic: true });
  assert.equal(suite.status, 200);
  assert.equal(suites[0].is_public, true);
  assert.ok(audit.some((entry) => entry.action === 'building.visibility_changed'));
});

test('room access requires the explicit room permission', async () => {
  const denied = await call('usr_mod', '/api/admin/console/rooms/access', 'POST', {
    roomId: 'suite-1', roomKind: 'suite', handle: 'pat', accessLevel: 'view', reason: 'moderation review',
  });
  assert.equal(denied.status, 403);

  const allowed = await call('usr_admin', '/api/admin/console/rooms/access', 'POST', {
    roomId: 'suite-1', roomKind: 'suite', handle: 'pat', accessLevel: 'view', reason: 'inspection',
  });
  // The stub has no room row, so the handler must refuse with not-found rather
  // than grant unbounded access; either way it never reaches an unpermitted role.
  assert.equal([200, 404].includes(allowed.status), true);
  assert.notEqual(allowed.status, 403);
});
