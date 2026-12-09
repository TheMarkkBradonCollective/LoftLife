/**
 * Creator Asset Library acceptance checks.
 *
 * Proves the authority half of the system against a real server and a real
 * SQLite file: creator customization is validated against the asset's real
 * options, precision placement round-trips, retired assets keep resolving for
 * existing rooms while disappearing from the browser catalog, and asset
 * administration is restricted to staff.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-creator-test-'));
process.env.LOFTLIFE_DATA_DIR = dataDir;
process.env.LOFTLIFE_AUTH_RATE_MAX = '500';

let startServer;
let closeDb;
let server;
let base;

before(async () => {
  ({ startServer } = await import('../index.mjs'));
  ({ closeDb } = await import('../db.mjs'));
  const started = await startServer({ port: 0 });
  server = started.server;
  base = `http://127.0.0.1:${started.port}`;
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
  const json = text ? JSON.parse(text) : null;
  return { status: response.status, json };
}

async function newAccount() {
  const handle = `c${uniq()}`;
  const res = await api('POST', '/api/auth/register', {
    body: {
      handle,
      email: `${handle}@example.test`,
      password: 'correct-horse-battery',
      displayName: handle,
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return { handle, token: res.json.token, user: res.json.user };
}

const sofa = (patch = {}) => ({
  uid: 'it_creator_1',
  catalogId: 'world_sofa_charcoal',
  gx: 5,
  gz: 3,
  rot: 0,
  color: '#e6dfd3',
  level: 0,
  ...patch,
});

let admin;
let player;

test('the first account administers the deployment', async () => {
  admin = await newAccount();
  player = await newAccount();
  assert.equal(admin.user.role, 'admin');
  assert.equal(player.user.role, 'player');
});

test('the library payload exposes a versioned, complete catalog', async () => {
  const res = await api('GET', '/api/creator/library');
  assert.equal(res.status, 200, JSON.stringify(res.json));
  assert.equal(typeof res.json.version, 'number');
  assert.ok(res.json.version >= 1);
  assert.ok(res.json.categories.length >= 13, 'expected the curated creator shelves');
  assert.ok(res.json.families.length >= 20, 'expected authored variation families');
  assert.ok(Array.isArray(res.json.themes) && res.json.themes.length >= 4);
  assert.ok(res.json.assets.length > 400, `expected the full catalog, got ${res.json.assets.length}`);
  assert.ok(res.json.assets.includes('world_sofa_charcoal'));
  assert.ok(res.json.coverage.byCategory.living > 0);
  assert.ok(res.json.coverage.families > 0);
});

test('creator customization, precision placement and grouping persist', async () => {
  const save = await api('PUT', '/api/suite', {
    token: player.token,
    body: {
      items: [
        sofa({
          gx: 5.25,
          finish: 'uph_boucle',
          scale: 1.1,
          groupId: 'grp_lounge',
        }),
        {
          uid: 'it_creator_2',
          catalogId: 'world_coffee_table_oak',
          gx: 5,
          gz: 5.5,
          rot: 0,
          color: '#c89e6d',
          finish: 'wood_oak',
          level: 0,
          yaw: 45,
          groupId: 'grp_lounge',
        },
      ],
      surfaces: { floor: 'oak_parquet', wall: 'warm_chalk' },
      mood: 'morning',
    },
  });
  assert.equal(save.status, 200, JSON.stringify(save.json));
  const loaded = await api('GET', '/api/suite', { token: player.token });
  assert.equal(loaded.status, 200);
  const [first, second] = loaded.json.items;
  assert.equal(first.finish, 'uph_boucle');
  assert.equal(first.scale, 1.1);
  assert.equal(first.gx, 5.25);
  assert.equal(first.groupId, 'grp_lounge');
  assert.equal(second.gz, 5.5);
  assert.equal(second.yaw, 45);
});

test('an unsupported finish is rejected with the creator reason', async () => {
  const res = await api('PUT', '/api/suite', {
    token: player.token,
    body: {
      items: [sofa({ finish: 'light_cyan' })],
      surfaces: { floor: 'oak_parquet', wall: 'warm_chalk' },
      mood: 'morning',
    },
  });
  assert.equal(res.status, 400, JSON.stringify(res.json));
  assert.equal(res.json.code, 'bad_request');
  assert.equal(res.json.detail.reason, 'finish_not_supported');
});

test('scale is clamped into the supported range instead of rejected', async () => {
  const res = await api('PUT', '/api/suite', {
    token: player.token,
    body: {
      items: [sofa({ scale: 4 })],
      surfaces: { floor: 'oak_parquet', wall: 'warm_chalk' },
      mood: 'morning',
    },
  });
  assert.equal(res.status, 200, JSON.stringify(res.json));
  assert.equal(res.json.items[0].scale, 1.2);
});

test('unknown asset ids and out-of-room coordinates are still refused', async () => {
  const unknown = await api('PUT', '/api/suite', {
    token: player.token,
    body: { items: [sofa({ catalogId: 'not_a_real_asset' })], mood: 'morning' },
  });
  assert.equal(unknown.status, 400);

  const outside = await api('PUT', '/api/suite', {
    token: player.token,
    body: { items: [sofa({ gx: 99 })], mood: 'morning' },
  });
  assert.equal(outside.status, 400);
});

test('asset administration is closed to players and anonymous callers', async () => {
  const anonymous = await api('GET', '/api/admin/creator/assets');
  assert.equal(anonymous.status, 401);

  const asPlayer = await api('GET', '/api/admin/creator/assets', { token: player.token });
  assert.equal(asPlayer.status, 403);

  const writeAsPlayer = await api('PATCH', '/api/admin/creator/assets/world_sofa_charcoal', {
    token: player.token,
    body: { availability: 'retired' },
  });
  assert.equal(writeAsPlayer.status, 403);
});

test('staff can retire and restore an asset without breaking saved rooms', async () => {
  const retire = await api('PATCH', '/api/admin/creator/assets/world_sofa_charcoal', {
    token: admin.token,
    body: { availability: 'retired' },
  });
  assert.equal(retire.status, 200, JSON.stringify(retire.json));
  assert.equal(retire.json.asset.availability, 'retired');
  assert.ok(retire.json.overrides.some((row) => row.id === 'world_sofa_charcoal'));

  const library = await api('GET', '/api/creator/library');
  assert.ok(library.json.retired.includes('world_sofa_charcoal'));
  assert.ok(!library.json.assets.includes('world_sofa_charcoal'), 'retired asset must leave the browser list');

  // An existing room that still contains the asset keeps saving and loading.
  const kept = await api('PUT', '/api/suite', {
    token: player.token,
    body: {
      items: [sofa()],
      surfaces: { floor: 'oak_parquet', wall: 'warm_chalk' },
      mood: 'morning',
    },
  });
  assert.equal(kept.status, 200, JSON.stringify(kept.json));
  const loaded = await api('GET', '/api/suite', { token: player.token });
  assert.equal(loaded.json.items[0].catalogId, 'world_sofa_charcoal');

  const statusFilter = await api('GET', '/api/admin/creator/assets?status=retired', {
    token: admin.token,
  });
  assert.equal(statusFilter.status, 200);
  assert.ok(statusFilter.json.assets.every((asset) => asset.availability === 'retired'));
  assert.ok(statusFilter.json.assets.some((asset) => asset.id === 'world_sofa_charcoal'));

  const restore = await api('PATCH', '/api/admin/creator/assets/world_sofa_charcoal', {
    token: admin.token,
    body: { availability: 'available', reset: true },
  });
  assert.equal(restore.status, 200, JSON.stringify(restore.json));
  assert.equal(restore.json.asset.availability, 'available');
  assert.equal(restore.json.overrides.length, 0);

  const after = await api('GET', '/api/creator/library');
  assert.ok(after.json.assets.includes('world_sofa_charcoal'));
  assert.ok(!after.json.retired.includes('world_sofa_charcoal'));
});

test('staff can rename and re-categorise an asset, and bad patches are refused', async () => {
  const rename = await api('PATCH', '/api/admin/creator/assets/world_sofa_grey', {
    token: admin.token,
    body: { name: 'LoftLife Loveseat', category: 'living' },
  });
  assert.equal(rename.status, 200, JSON.stringify(rename.json));
  assert.equal(rename.json.asset.name, 'LoftLife Loveseat');
  assert.equal(rename.json.asset.category, 'living');

  const badCategory = await api('PATCH', '/api/admin/creator/assets/world_sofa_grey', {
    token: admin.token,
    body: { category: 'not_a_category' },
  });
  assert.equal(badCategory.status, 400);

  const badStatus = await api('PATCH', '/api/admin/creator/assets/world_sofa_grey', {
    token: admin.token,
    body: { availability: 'deleted' },
  });
  assert.equal(badStatus.status, 400);

  const missing = await api('PATCH', '/api/admin/creator/assets/not_a_real_asset', {
    token: admin.token,
    body: { availability: 'retired' },
  });
  assert.equal(missing.status, 404);

  const cleanup = await api('PATCH', '/api/admin/creator/assets/world_sofa_grey', {
    token: admin.token,
    body: { reset: true },
  });
  assert.equal(cleanup.status, 200);
  assert.equal(cleanup.json.overrides.length, 0);
});
