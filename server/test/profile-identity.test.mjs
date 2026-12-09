/**
 * Profile and social identity acceptance tests: editable profile data, AURA,
 * PULSE, lifetime STREAKS, VERIFIED review and achievement awards.
 *
 * They run against the real HTTP API and a temporary SQLite database. The point
 * is that every value a profile shows is produced by the server: none of it can
 * be submitted, farmed by replaying a request, or inflated by re-adding the
 * same friend.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-identity-'));
process.env.LOFTLIFE_DATA_DIR = dataDir;
process.env.LOFTLIFE_AUTH_RATE_MAX = '500';

let startServer;
let closeDb;
let server;
let base;
let admin;

before(async () => {
  ({ startServer } = await import('../index.mjs'));
  ({ closeDb } = await import('../db.mjs'));
  const started = await startServer({ port: 0 });
  server = started.server;
  base = `http://127.0.0.1:${started.port}`;
  admin = await newAccount('owner');
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb?.();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

let counter = 0;
const uniq = () => `${Date.now().toString(36)}${(counter += 1)}`;

async function api(method, route, { token, body } = {}) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null };
}

async function newAccount(prefix = 'p') {
  const handle = `${prefix}${uniq()}`.slice(0, 18);
  const res = await api('POST', '/api/auth/register', {
    body: {
      handle,
      email: `${handle}@example.test`,
      password: 'correct-horse-battery',
      displayName: handle,
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return { handle, id: res.json.user.id, token: res.json.token };
}

const dashboard = async (token) => (await api('GET', '/api/profile/dashboard', { token })).json;

test('a player profile is backed by real account data and honest empty states', async () => {
  const player = await newAccount();
  const res = await api('GET', '/api/profile/dashboard', { token: player.token });
  assert.equal(res.status, 200, JSON.stringify(res.json));
  const view = res.json;

  assert.equal(view.profile.handle, player.handle);
  assert.equal(view.identity.membership.tier, 'member');
  assert.equal(view.identity.verified.status, 'unverified');
  assert.equal(view.identity.verified.verified, false);
  assert.equal(view.identity.aura.value, 0);
  assert.equal(view.identity.pulse.value, 0);
  assert.equal(view.identity.streaks.lifetime, 0);
  assert.deepEqual(view.identity.streaks.active, []);
  assert.equal(view.identity.achievements.unlocked, 0);
  assert.ok(view.identity.achievements.progress.length >= 8);
  assert.ok(view.identity.aura.breakdown.every((entry) => entry.earned === 0));
  assert.equal(view.wallet.yuanzi, 300);
  assert.equal(view.wallet.tongbao, 100);
  assert.equal(view.inventorySummary.furniture, 0);
});

test('profile edits persist and completing a profile is the only AURA it can grant', async () => {
  const player = await newAccount();
  const saved = await api('PATCH', '/api/profile', {
    token: player.token,
    body: { displayName: 'Night Owl', bio: 'Building a rooftop nightclub in TheCity.' },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
  assert.equal(saved.json.displayName, 'Night Owl');

  const identity = await dashboard(player.token);
  assert.equal(identity.profile.bio, 'Building a rooftop nightclub in TheCity.');
  const profileSignal = identity.identity.aura.breakdown.find((entry) => entry.id === 'profile_complete');
  assert.equal(profileSignal.earned, 5);
  assert.equal(identity.identity.aura.value, 5);

  // Saving again (even with a new biography) must not pay twice.
  await api('PATCH', '/api/profile', {
    token: player.token,
    body: { bio: 'Still building the same rooftop nightclub.' },
  });
  const again = await dashboard(player.token);
  assert.equal(again.identity.aura.value, 5);
});

test('connections are unique for life, and streaks expire without lowering the total', async () => {
  const alice = await newAccount('al');
  const bob = await newAccount('bo');

  const request = await api('POST', '/api/friends/request', {
    token: alice.token,
    body: { handle: bob.handle },
  });
  assert.equal(request.status, 200);
  const accepted = await api('POST', '/api/friends/accept', {
    token: bob.token,
    body: { userId: alice.id },
  });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.json));
  await api('POST', '/api/friends/request', {
    token: bob.token,
    body: { handle: alice.handle },
  });

  const first = await dashboard(alice.token);
  assert.equal(first.identity.streaks.lifetime, 1);
  assert.equal(first.identity.streaks.activeCount, 1);
  assert.equal(first.identity.streaks.active[0].handle, bob.handle);

  const social = first.identity.achievements.progress.find((entry) => entry.id === 'social_butterfly');
  assert.ok(social.awardedStage >= 1, 'the first connection unlocks Social Butterfly');

  // Removing the friendship keeps the lifetime connection and its history.
  await api('DELETE', `/api/friends/${bob.id}`, { token: alice.token });
  const removed = await dashboard(alice.token);
  assert.equal(removed.identity.streaks.lifetime, 1);
  assert.equal(removed.identity.streaks.totalTracked, 1);

  // Re-adding the same player never counts a second lifetime connection.
  await api('POST', '/api/friends/request', { token: alice.token, body: { handle: bob.handle } });
  await api('POST', '/api/friends/accept', { token: bob.token, body: { userId: alice.id } });
  const again = await dashboard(alice.token);
  assert.equal(again.identity.streaks.lifetime, 1);
  assert.equal(again.identity.streaks.activeCount, 1);

  // Replaying a friend request for an existing pair does not re-earn AURA either.
  const auraAfter = again.identity.aura.breakdown.find((entry) => entry.id === 'first_connection').earned;
  assert.equal(auraAfter, 3);
});

test('PULSE grows from real activity and the client cannot submit it', async () => {
  const player = await newAccount('pu');
  const before = await dashboard(player.token);
  assert.equal(before.identity.pulse.value, 0);

  await api('POST', '/api/economy/purchase', {
    token: player.token,
    body: { catalogId: 'world_light_table_ceramic', idempotencyKey: `pulse_buy_${uniq()}` },
  });
  const after = await dashboard(player.token);
  assert.equal(after.identity.pulse.value, 3);
  const purchaseSignal = after.identity.pulse.breakdown.find((entry) => entry.id === 'purchase');
  assert.equal(purchaseSignal.todayPoints, 3);

  const forged = await api('PATCH', '/api/profile', {
    token: player.token,
    body: { pulse: 99999, identity: { aura: 99999, verified: true } },
  });
  assert.equal(forged.status, 200);
  const still = await dashboard(player.token);
  assert.equal(still.identity.pulse.value, 3);
  assert.equal(still.identity.verified.verified, false);
});

test('verification is requested by the player and granted only by a reviewer', async () => {
  const player = await newAccount('ve');

  const tooShort = await api('POST', '/api/identity/verify/request', {
    token: player.token,
    body: { statement: 'verify me' },
  });
  assert.equal(tooShort.status, 400);

  const requested = await api('POST', '/api/identity/verify/request', {
    token: player.token,
    body: {
      statement: 'I am the owner of @' + player.handle + ' and can confirm this from my linked Discord account.',
      dateOfBirth: '1999-04-02',
    },
  });
  assert.equal(requested.status, 201, JSON.stringify(requested.json));
  assert.equal(requested.json.verification.status, 'pending');
  assert.equal(requested.json.verification.verified, false);

  const duplicate = await api('POST', '/api/identity/verify/request', {
    token: player.token,
    body: {
      statement: 'Trying to skip the queue with a second request for the same account.',
      dateOfBirth: '1999-04-02',
    },
  });
  assert.equal(duplicate.status, 409);

  // A player cannot review their own request through the admin route.
  const selfReview = await api('POST', `/api/admin/console/verification/${player.id}`, {
    token: player.token,
    body: { decision: 'verified' },
  });
  assert.equal(selfReview.status, 403);

  const queue = await api('GET', '/api/admin/console/verification', { token: admin.token });
  assert.equal(queue.status, 200);
  assert.ok(queue.json.requests.some((entry) => entry.userId === player.id));

  const approved = await api('POST', `/api/admin/console/verification/${player.id}`, {
    token: admin.token,
    body: { decision: 'verified', note: 'Confirmed against linked Discord account.' },
  });
  assert.equal(approved.status, 200, JSON.stringify(approved.json));
  assert.equal(approved.json.verification.status, 'verified');

  const identity = await dashboard(player.token);
  assert.equal(identity.identity.verified.verified, true);
  assert.equal(identity.identity.verificationHistory[0].action, 'verified');
  assert.equal(identity.identity.verificationHistory[0].actorHandle, admin.handle);
  const verifiedSignal = identity.identity.aura.breakdown.find((entry) => entry.id === 'verified_identity');
  assert.equal(verifiedSignal.earned, 15);
});

test('achievements unlock from real activity and never award the same stage twice', async () => {
  const player = await newAccount('ach');
  await api('POST', '/api/economy/purchase', {
    token: player.token,
    body: { catalogId: 'world_light_table_ceramic', idempotencyKey: `ach_buy_${uniq()}` },
  });

  const first = await api('GET', '/api/achievements', { token: player.token });
  assert.equal(first.status, 200, JSON.stringify(first.json));
  const welcomeHome = first.json.progress.find((entry) => entry.id === 'welcome_home');
  assert.equal(welcomeHome.awardedStage, 1);
  assert.ok(first.json.recent.some((entry) => entry.id === 'welcome_home'));

  const before = first.json.unlocked;
  const second = await api('GET', '/api/achievements', { token: player.token });
  assert.equal(second.json.unlocked, before, 're-reading the profile must not award again');
  assert.equal(
    second.json.recent.filter((entry) => entry.id === 'welcome_home').length,
    1
  );
});
