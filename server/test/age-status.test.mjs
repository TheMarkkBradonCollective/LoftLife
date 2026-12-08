/**
 * Official age status: MINOR (yellow), 18+ (orange), 21+ (blue).
 *
 * These tests prove the three badge states, that the client cannot choose its
 * own status, that verification transitions (pending, verified, revoked,
 * expired) decide adult access, that ratings are enforced server-side, and
 * that no date of birth leaks to another player.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-age-'));
process.env.LOFTLIFE_DATA_DIR = dataDir;
process.env.LOFTLIFE_AUTH_RATE_MAX = '500';

let startServer;
let closeDb;
let db;
let canEnterWorld;
let server;
let base;
let admin;

before(async () => {
  ({ startServer } = await import('../index.mjs'));
  ({ closeDb, db } = await import('../db.mjs'));
  ({ canEnterWorld } = await import('../worlds.mjs'));
  const started = await startServer({ port: 0 });
  server = started.server;
  base = `http://127.0.0.1:${started.port}`;
  admin = await newAccount('root');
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

async function newAccount(prefix = 'age') {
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

async function identityOf(token) {
  const res = await api('GET', '/api/identity', { token });
  assert.equal(res.status, 200);
  return res.json;
}

async function requestAge(player, dateOfBirth) {
  return api('POST', '/api/identity/verify/request', {
    token: player.token,
    body: {
      statement: 'I can confirm this account belongs to me from my linked Discord account.',
      dateOfBirth,
    },
  });
}

async function approve(player) {
  const res = await api('POST', `/api/admin/console/verification/${player.id}`, {
    token: admin.token,
    body: { decision: 'verified', note: 'Confirmed against linked Discord.' },
  });
  assert.equal(res.status, 200, JSON.stringify(res.json));
  return res.json;
}

const color = (age) => age.color;

test('a fresh account is MINOR, yellow, and cannot enter age-rated venues', async () => {
  const player = await newAccount('min');
  const identity = await identityOf(player.token);
  assert.equal(identity.age.status, 'minor');
  assert.equal(identity.age.label, 'MINOR');
  assert.equal(color(identity.age), '#FACC15');
  assert.equal(identity.age.canAccess18, false);
  assert.equal(identity.age.canAccess21, false);

  const world = {
    id: 'wld_age_gate',
    owner_id: 'someone-else',
    is_official: 0,
    status: 'live',
    published: 1,
    access: 'public',
    age_rating: '18+',
  };
  assert.equal(canEnterWorld(world, player.id), false);
  assert.equal(canEnterWorld({ ...world, age_rating: 'all' }, player.id), true);
});

test('the client can never set its own age or verification state', async () => {
  const player = await newAccount('for');
  await api('PATCH', '/api/profile', {
    token: player.token,
    body: {
      displayName: 'Trying It',
      ageStatus: '21+',
      dateOfBirth: '1990-01-01',
      identity: { age: { status: '21+' }, verified: true },
    },
  });
  const identity = await identityOf(player.token);
  assert.equal(identity.age.status, 'minor');
  assert.equal(identity.verified.verified, false);
});

test('a verified 21+ account is blue and may enter 18+ and 21+ venues', async () => {
  const player = await newAccount('a21');
  assert.equal((await requestAge(player, '1990-05-12')).status, 201);
  assert.equal((await identityOf(player.token)).age.status, 'minor', 'pending must stay MINOR');
  await approve(player);

  const identity = await identityOf(player.token);
  assert.equal(identity.age.status, '21+');
  assert.equal(identity.age.label, '21+');
  assert.equal(color(identity.age), '#3B82F6');
  assert.equal(identity.age.canAccess18, true);
  assert.equal(identity.age.canAccess21, true);
  assert.equal(identity.age.hasDateOfBirth, true);
  assert.equal(identity.age.dateOfBirth, '••••-••-12');

  for (const rating of ['18+', '21+']) {
    assert.equal(
      canEnterWorld(
        {
          id: 'wld_gate',
          owner_id: 'someone-else',
          is_official: 0,
          status: 'live',
          published: 1,
          access: 'public',
          age_rating: rating,
        },
        player.id
      ),
      true,
      `${rating} should admit a verified 21+ account`
    );
  }
});

test('a verified 18–20 account is orange and is refused 21+ venues', async () => {
  const player = await newAccount('a18');
  assert.equal((await requestAge(player, '2007-08-03')).status, 201);
  await approve(player);

  const identity = await identityOf(player.token);
  assert.equal(identity.age.status, '18+');
  assert.equal(identity.age.label, '18+');
  assert.equal(color(identity.age), '#F97316');
  assert.equal(identity.age.canAccess18, true);
  assert.equal(identity.age.canAccess21, false);

  const baseWorld = {
    id: 'wld_gate18',
    owner_id: 'someone-else',
    is_official: 0,
    status: 'live',
    published: 1,
    access: 'public',
  };
  assert.equal(canEnterWorld({ ...baseWorld, age_rating: '18+' }, player.id), true);
  assert.equal(canEnterWorld({ ...baseWorld, age_rating: '21+' }, player.id), false);
});

test('revoked verification returns the account to MINOR immediately', async () => {
  const player = await newAccount('rev');
  await requestAge(player, '1992-02-02');
  await approve(player);
  assert.equal((await identityOf(player.token)).age.status, '21+');

  const revoked = await api('POST', `/api/admin/console/verification/${player.id}`, {
    token: admin.token,
    body: { decision: 'revoked', note: 'Identity evidence withdrawn.' },
  });
  assert.equal(revoked.status, 200, JSON.stringify(revoked.json));
  assert.equal(revoked.json.verification.status, 'revoked');

  const identity = await identityOf(player.token);
  assert.equal(identity.age.status, 'minor');
  assert.equal(color(identity.age), '#FACC15');
  assert.equal(
    canEnterWorld(
      {
        id: 'wld_rev',
        owner_id: 'someone-else',
        is_official: 0,
        status: 'live',
        published: 1,
        access: 'public',
        age_rating: '21+',
      },
      player.id
    ),
    false
  );
  assert.ok(identity.verificationHistory.some((entry) => entry.action === 'revoked'));
});

test('expired verification falls back to MINOR without erasing history', async () => {
  const player = await newAccount('exp');
  await requestAge(player, '1988-06-06');
  await approve(player);
  assert.equal((await identityOf(player.token)).age.status, '21+');

  db.prepare('UPDATE player_verifications SET age_expires_at = ? WHERE user_id = ?').run(
    Date.now() - 1000,
    player.id
  );

  const identity = await identityOf(player.token);
  assert.equal(identity.age.status, 'minor');
  assert.equal(identity.verified.status, 'expired');
  assert.equal(color(identity.age), '#FACC15');
});

test('a verified minor stays MINOR, and the badge never leaks the date of birth', async () => {
  const minor = await newAccount('und');
  await requestAge(minor, '2012-03-04');
  await approve(minor);
  const identity = await identityOf(minor.token);
  assert.equal(identity.verified.verified, true, 'identity can be authentic');
  assert.equal(identity.age.status, 'minor', 'but age stays MINOR');
  assert.equal(identity.age.ageYears, null);

  const friend = await newAccount('see');
  await api('POST', '/api/friends/request', {
    token: minor.token,
    body: { handle: friend.handle },
  });
  await api('POST', '/api/friends/accept', {
    token: friend.token,
    body: { userId: minor.id },
  });

  const friends = await api('GET', '/api/friends', { token: friend.token });
  assert.equal(friends.status, 200);
  const entry = friends.json.find((row) => row.userId === minor.id);
  assert.equal(entry.age.status, 'minor');
  assert.equal(entry.age.color, '#FACC15');

  const search = await api('GET', `/api/players?q=${minor.handle}`, { token: friend.token });
  assert.equal(search.status, 200);
  const hit = search.json.find((row) => row.userId === minor.id);
  assert.equal(hit.age.status, 'minor');

  const profile = await api('GET', `/api/profiles/${minor.handle}`);
  assert.equal(profile.status, 200);
  assert.equal(profile.json.age.status, 'minor');
  const serialized = JSON.stringify({ friends: friends.json, search: search.json, profile: profile.json });
  assert.equal(serialized.includes('2012-03-04'), false, 'a date of birth must never reach another player');
  assert.equal('dateOfBirth' in profile.json, false);
});

test('venue entry is refused by the HTTP authority, not only the UI', async () => {
  const owner = await newAccount('own');
  await requestAge(owner, '1991-09-09');
  await approve(owner);

  const created = await api('POST', '/api/worlds', {
    token: owner.token,
    body: { name: 'Blue Room', kind: 'club', access: 'public', ageRating: '21+' },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  assert.equal(created.json.ageRating, '21+');
  assert.equal(created.json.ownerAge.status, '21+');

  db.prepare("UPDATE worlds SET status = 'live', published = 1 WHERE id = ?").run(created.json.id);

  const adult = await api('GET', `/api/worlds/${created.json.id}/entry`, { token: owner.token });
  assert.equal(adult.status, 200, JSON.stringify(adult.json));

  const minor = await newAccount('try');
  const denied = await api('GET', `/api/worlds/${created.json.id}/entry`, { token: minor.token });
  assert.equal(denied.status, 403, JSON.stringify(denied.json));
  assert.match(denied.json.error, /21\+/);

  const eighteen = await newAccount('eig');
  await requestAge(eighteen, '2006-01-15');
  await approve(eighteen);
  const denied18 = await api('GET', `/api/worlds/${created.json.id}/entry`, { token: eighteen.token });
  assert.equal(denied18.status, 403, '18+ must not admit a 21+ venue');
});

test('a MINOR owner cannot author an age-rated venue', async () => {
  const minor = await newAccount('mk');
  const res = await api('POST', '/api/worlds', {
    token: minor.token,
    body: { name: 'Not Allowed', kind: 'club', access: 'public', ageRating: '18+' },
  });
  assert.equal(res.status, 403, JSON.stringify(res.json));
  const allAges = await api('POST', '/api/worlds', {
    token: minor.token,
    body: { name: 'All Ages', kind: 'hangout', access: 'public' },
  });
  assert.equal(allAges.status, 201);
  assert.equal(allAges.json.ageRating, 'all');
});
