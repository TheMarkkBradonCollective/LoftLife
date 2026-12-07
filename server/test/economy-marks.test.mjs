/**
 * MARKS economy acceptance tests.
 *
 * These run against the real HTTP API and a temporary SQLite database. They
 * cover the money paths a player can reach (wallet, purchase, inventory,
 * closet) and the staff paths that correct them, including the refusals and
 * the append-only audit trail.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-marks-'));
process.env.LOFTLIFE_DATA_DIR = dataDir;
process.env.LOFTLIFE_AUTH_RATE_MAX = '500';

let startServer;
let closeDb;
let db;
let server;
let base;
let admin;

before(async () => {
  ({ startServer } = await import('../index.mjs'));
  ({ closeDb, db } = await import('../db.mjs'));
  const started = await startServer({ port: 0 });
  server = started.server;
  base = `http://127.0.0.1:${started.port}`;
  // The first account in a fresh database is the administrator.
  admin = await newAccount('boss');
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

async function newAccount(prefix = 'm') {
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

const wallet = async (token) => (await api('GET', '/api/economy/wallet', { token })).json;
const inventory = async (token) => (await api('GET', '/api/inventory', { token })).json;

test('MARKS is the only wallet currency and the welcome grant is recorded', async () => {
  const player = await newAccount();
  const me = await api('GET', '/api/auth/me', { token: player.token });
  assert.equal(me.status, 200);
  assert.deepEqual(me.json.wallet.marks, 300);
  assert.deepEqual(me.json.wallet.cash, 100);

  const balance = await wallet(player.token);
  assert.equal(balance.marks, 300);
  assert.equal(balance.cash, 100);
  assert.equal(balance.cubits, undefined);
  assert.equal(balance.yuanzi, undefined);
  assert.equal(balance.tongbao, undefined);

  const history = await api('GET', '/api/economy/history', { token: player.token });
  assert.equal(history.status, 200);
  assert.ok(history.json.every((entry) => entry.reason === 'welcome'));
  for (const entry of history.json) {
    assert.ok(['marks', 'cash'].includes(entry.currency), `unexpected currency ${entry.currency}`);
    assert.equal(entry.status, 'completed');
    assert.ok(typeof entry.description === 'string' && entry.description.length > 0);
  }
});

test('the shop quotes MARKS and the server, not the client, sets the price', async () => {
  const shop = await api('GET', '/api/shop');
  assert.equal(shop.status, 200);
  assert.equal(shop.json.currency, 'marks');
  assert.ok(shop.json.clothing.length > 40, 'the wardrobe catalog is missing');
  assert.ok(shop.json.clothing.some((item) => item.slot === 'shoes'), 'shoes are missing from the shop');
  assert.ok(shop.json.clothing.every((item) => item.currency === 'marks'));
  assert.ok(shop.json.clothingCategories.some((entry) => entry.slot === 'shoes'));

  const player = await newAccount();
  const purchase = await api('POST', '/api/economy/purchase', {
    token: player.token,
    body: { catalogId: 'plush_sofa', price: 1, idempotencyKey: `pur_${uniq()}` },
  });
  assert.equal(purchase.status, 200, JSON.stringify(purchase.json));
  assert.equal(purchase.json.item.price, 120);
  assert.equal(purchase.json.wallet.marks, 180);
});

test('a repeated idempotency key never charges twice and never duplicates ownership', async () => {
  const player = await newAccount();
  const key = `idem_${uniq()}`;

  const first = await api('POST', '/api/economy/purchase', {
    token: player.token,
    body: { catalogId: 'hightops', idempotencyKey: key },
  });
  assert.equal(first.status, 200, JSON.stringify(first.json));
  assert.equal(first.json.wallet.marks, 205);

  const owned = (await inventory(player.token)).filter((entry) => entry.catalogId === 'hightops');
  assert.equal(owned.length, 1);

  for (let index = 0; index < 3; index += 1) {
    const replay = await api('POST', '/api/economy/purchase', {
      token: player.token,
      body: { catalogId: 'hightops', idempotencyKey: key },
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.json.duplicate, true);
    assert.equal(replay.json.wallet.marks, 205);
  }

  const after = (await inventory(player.token)).filter((entry) => entry.catalogId === 'hightops');
  assert.equal(after.length, 1);
  assert.equal(after[0].qty, 1);

  const other = await newAccount();
  const stolen = await api('POST', '/api/economy/purchase', {
    token: other.token,
    body: { catalogId: 'hightops', idempotencyKey: key },
  });
  assert.equal(stolen.status, 409);
  assert.equal((await wallet(other.token)).marks, 300);
});

test('an unaffordable purchase charges nothing and leaves a failed record', async () => {
  const player = await newAccount();
  const key = `poor_${uniq()}`;
  const tryBuy = () =>
    api('POST', '/api/economy/purchase', {
      token: player.token,
      body: { catalogId: 'fireplace', idempotencyKey: key },
    });

  const denied = await tryBuy();
  assert.equal(denied.status, 402);
  assert.equal(denied.json.code, 'insufficient_funds');
  assert.equal((await wallet(player.token)).marks, 300);
  assert.equal((await inventory(player.token)).filter((entry) => entry.catalogId === 'fireplace').length, 0);

  const history = await api('GET', '/api/economy/history', { token: player.token });
  const failed = history.json.filter((entry) => entry.status === 'failed');
  assert.equal(failed.length, 1);
  assert.equal(failed[0].delta, 0);
  assert.equal(failed[0].reason, 'purchase_failed');
  assert.equal(failed[0].failureCode, 'insufficient_funds');

  // A failed attempt must not poison the key: after a top-up the same key can
  // still complete, exactly once.
  const topUp = await api('POST', '/api/admin/economy/adjust', {
    token: admin.token,
    body: { userId: player.id, delta: 400, reason: 'test top-up' },
  });
  assert.equal(topUp.status, 200, JSON.stringify(topUp.json));

  const retried = await tryBuy();
  assert.equal(retried.status, 200, JSON.stringify(retried.json));
  assert.equal(retried.json.wallet.marks, 400 + 300 - 340);
  const again = await tryBuy();
  assert.equal(again.json.duplicate, true);
  assert.equal((await wallet(player.token)).marks, 360);
});

test('unowned pieces cannot be equipped; owned pieces and shoes can', async () => {
  const player = await newAccount();
  const me = await api('GET', '/api/auth/me', { token: player.token });
  const avatar = me.json.profile.avatar;

  const denied = await api('PATCH', '/api/profile', {
    token: player.token,
    body: { avatar: { ...avatar, bottomStyle: 'chinos' } },
  });
  assert.equal(denied.status, 403);
  assert.match(denied.json.error, /do not own/i);

  const deniedShoes = await api('PATCH', '/api/profile', {
    token: player.token,
    body: { avatar: { ...avatar, shoeStyle: 'heels' } },
  });
  assert.equal(deniedShoes.status, 403);

  for (const catalogId of ['chinos', 'heels']) {
    const buy = await api('POST', '/api/economy/purchase', {
      token: player.token,
      body: { catalogId, idempotencyKey: `wear_${catalogId}_${uniq()}` },
    });
    assert.equal(buy.status, 200, JSON.stringify(buy.json));
  }

  const allowed = await api('PATCH', '/api/profile', {
    token: player.token,
    body: { avatar: { ...avatar, bottomStyle: 'chinos', shoeStyle: 'heels' } },
  });
  assert.equal(allowed.status, 200, JSON.stringify(allowed.json));
  assert.equal(allowed.json.avatar.bottomStyle, 'chinos');
  assert.equal(allowed.json.avatar.shoeStyle, 'heels');

  // A second device signs in and sees the same owned wardrobe.
  const second = await api('POST', '/api/auth/login', {
    body: { identifier: player.handle, password: 'correct-horse-battery' },
  });
  const secondMe = await api('GET', '/api/auth/me', { token: second.json.token });
  assert.equal(secondMe.json.profile.avatar.shoeStyle, 'heels');
  const owned = (await inventory(second.json.token)).map((entry) => entry.catalogId);
  assert.ok(owned.includes('heels'));
  assert.ok(owned.includes('chinos'));
});

test('saved outfits can be saved, renamed, worn and deleted', async () => {
  const player = await newAccount();
  const me = await api('GET', '/api/auth/me', { token: player.token });
  const config = {
    topStyle: me.json.profile.avatar.topStyle,
    topColor: me.json.profile.avatar.topColor,
    bottomStyle: me.json.profile.avatar.bottomStyle,
    bottomColor: me.json.profile.avatar.bottomColor,
    shoeStyle: me.json.profile.avatar.shoeStyle ?? 'sneakers',
    shoeColor: me.json.profile.avatar.shoeColor,
    accessory: 'none',
    jewelry: 'none',
    carry: 'none',
  };

  const saved = await api('POST', '/api/outfits', {
    token: player.token,
    body: { name: 'First look', config },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
  assert.equal(saved.json.name, 'First look');
  assert.equal(saved.json.config.shoeStyle, 'sneakers');

  const renamed = await api('PATCH', `/api/outfits/${saved.json.id}`, {
    token: player.token,
    body: { name: 'Gallery opening' },
  });
  assert.equal(renamed.status, 200, JSON.stringify(renamed.json));
  assert.equal(renamed.json.name, 'Gallery opening');

  const listed = await api('GET', '/api/outfits', { token: player.token });
  assert.equal(listed.status, 200);
  assert.equal(listed.json.length, 1);
  assert.equal(listed.json[0].name, 'Gallery opening');
  assert.ok(listed.json[0].updatedAt >= listed.json[0].createdAt);

  // Another account can neither rename nor delete it.
  const other = await newAccount();
  assert.equal(
    (await api('PATCH', `/api/outfits/${saved.json.id}`, { token: other.token, body: { name: 'Stolen' } })).status,
    404
  );
  assert.equal((await api('DELETE', `/api/outfits/${saved.json.id}`, { token: other.token })).status, 404);

  const deleted = await api('DELETE', `/api/outfits/${saved.json.id}`, { token: player.token });
  assert.equal(deleted.status, 200);
  assert.deepEqual((await api('GET', '/api/outfits', { token: player.token })).json, []);
});

test('staff tools are permission-controlled and every change is audited', async () => {
  const player = await newAccount();

  // An ordinary player cannot touch wallets or ownership.
  for (const [method, route, body] of [
    ['GET', '/api/admin/economy/players', undefined],
    ['POST', '/api/admin/economy/adjust', { userId: player.id, delta: 1000, reason: 'cheat' }],
    ['POST', '/api/admin/economy/grant', { userId: player.id, catalogId: 'suit', reason: 'cheat' }],
  ]) {
    const res = await api(method, route, { token: player.token, body });
    assert.equal(res.status, 403, `${route} must refuse a player`);
  }
  assert.equal((await wallet(player.token)).marks, 300);

  const adjusted = await api('POST', '/api/admin/economy/adjust', {
    token: admin.token,
    body: { userId: player.id, delta: 150, reason: 'service recovery' },
  });
  assert.equal(adjusted.status, 200, JSON.stringify(adjusted.json));
  assert.equal(adjusted.json.wallet.marks, 450);

  const granted = await api('POST', '/api/admin/economy/grant', {
    token: admin.token,
    body: { userId: player.id, catalogId: 'watch', qty: 1, reason: 'launch promotion' },
  });
  assert.equal(granted.status, 200, JSON.stringify(granted.json));
  const owned = (await inventory(player.token)).filter((entry) => entry.catalogId === 'watch');
  assert.equal(owned.length, 1);
  assert.equal(owned[0].pricePaid, 0);

  const snapshot = await api('GET', `/api/admin/economy/players/${player.id}`, { token: admin.token });
  assert.equal(snapshot.status, 200);
  assert.equal(snapshot.json.wallet.marks, 450);
  assert.ok(snapshot.json.promos.some((promo) => promo.catalogId === 'watch'));

  // Refunds are compensating rows, and the item leaves the inventory.
  const purchase = await api('POST', '/api/economy/purchase', {
    token: player.token,
    body: { catalogId: 'chain', idempotencyKey: `refund_${uniq()}` },
  });
  assert.equal(purchase.status, 200, JSON.stringify(purchase.json));
  const charge = (await api('GET', '/api/economy/history', { token: player.token })).json.find(
    (entry) => entry.ref === 'chain' && entry.delta < 0 && entry.status === 'completed'
  );
  assert.ok(charge, 'purchase row missing');

  const refund = await api('POST', '/api/admin/economy/refund', {
    token: admin.token,
    body: { userId: player.id, ledgerId: charge.id, reason: 'wrong size' },
  });
  assert.equal(refund.status, 200, JSON.stringify(refund.json));
  assert.equal(refund.json.wallet.marks, 450);
  assert.equal((await inventory(player.token)).filter((entry) => entry.catalogId === 'chain').length, 0);

  const history = (await api('GET', '/api/economy/history', { token: player.token })).json;
  assert.ok(history.some((entry) => entry.reason === 'refund:clothing'));
  assert.equal(history.find((entry) => entry.id === charge.id).status, 'refunded');

  const ledgerRows = db.prepare('SELECT COUNT(*) AS n FROM ledger').get();
  assert.ok(ledgerRows.n > 0);
  const auditRows = db
    .prepare("SELECT action FROM audit_log WHERE actor_id = ? ORDER BY created_at")
    .all(admin.id)
    .map((row) => row.action);
  assert.ok(auditRows.includes('economy.admin_adjustment'), 'adjustment was not audited');
  assert.ok(auditRows.includes('economy.promo_item'), 'grant was not audited');
  assert.ok(auditRows.includes('economy.refund'), 'refund was not audited');

  // The ledger stays append-only even for staff.
  const row = db.prepare('SELECT id FROM ledger LIMIT 1').get();
  assert.throws(() => db.prepare('UPDATE ledger SET delta = delta + 1 WHERE id = ?').run(row.id), /append-only/);
});
