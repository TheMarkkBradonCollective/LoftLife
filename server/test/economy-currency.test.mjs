/**
 * Yuanzi / Tongbao economy acceptance tests.
 *
 * These run against the real HTTP API and a temporary SQLite database. They
 * cover the two-currency rules a player depends on: separate balances, prices
 * in their own currency, idempotent purchases, atomic player payments,
 * insufficient-funds handling and the staff corrections/refunds that follow the
 * append-only ledger.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-currency-'));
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

async function newAccount(prefix = 'c') {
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

test('new accounts hold Yuanzi banknotes and Tongbao coins separately', async () => {
  const player = await newAccount();
  const me = await api('GET', '/api/auth/me', { token: player.token });
  assert.equal(me.status, 200);
  assert.equal(me.json.wallet.yuanzi, 300);
  assert.equal(me.json.wallet.tongbao, 100);
  // MARKS is retired: the frozen audit balance is not a spendable wallet field.
  assert.equal(me.json.wallet.retained.marks, 0);
  assert.equal(me.json.bank.account.balances.yuanzi, 0);
  assert.equal(me.json.bank.account.balances.tongbao, 0);

  const history = await api('GET', '/api/economy/history', { token: player.token });
  assert.equal(history.status, 200);
  assert.equal(history.json.length, 2);
  assert.deepEqual(
    new Set(history.json.map((entry) => entry.currency)),
    new Set(['yuanzi', 'tongbao'])
  );
  assert.ok(history.json.every((entry) => entry.reason === 'welcome'));
});

test('the shop prices each item in one active currency and never in MARKS', async () => {
  const shop = await api('GET', '/api/shop');
  assert.equal(shop.status, 200);
  assert.deepEqual(
    new Set(shop.json.currencies.map((entry) => entry.code)),
    new Set(['YUANZI', 'TONGBAO'])
  );
  const items = [...shop.json.furniture, ...shop.json.clothing, ...shop.json.general];
  assert.ok(items.length > 100);
  for (const item of items) {
    assert.ok(['yuanzi', 'tongbao'].includes(item.currency), `${item.id} priced in ${item.currency}`);
    assert.ok(Number.isInteger(item.price) && item.price >= 0);
  }
  assert.equal(shop.json.dailyReward.yuanzi > 0, true);
  assert.equal(shop.json.dailyReward.tongbao > 0, true);
});

test('purchases debit only the currency the item is priced in', async () => {
  const player = await newAccount();
  const key = `buy_note_${uniq()}`;
  const bought = await api('POST', '/api/economy/purchase', {
    token: player.token,
    body: { catalogId: 'world_print_pink', idempotencyKey: key },
  });
  assert.equal(bought.status, 200, JSON.stringify(bought.json));
  assert.equal(bought.json.item.currency, 'yuanzi');
  assert.equal(bought.json.wallet.yuanzi, 300 - 120);
  assert.equal(bought.json.wallet.tongbao, 100, 'a Yuanzi purchase must not touch coins');

  const replay = await api('POST', '/api/economy/purchase', {
    token: player.token,
    body: { catalogId: 'world_print_pink', idempotencyKey: key },
  });
  assert.equal(replay.status, 200);
  assert.equal(replay.json.duplicate, true);
  assert.equal(replay.json.wallet.yuanzi, 180);

  const coins = await api('POST', '/api/economy/purchase', {
    token: player.token,
    body: { catalogId: 'world_succulent', price: 1, idempotencyKey: `buy_coin_${uniq()}` },
  });
  assert.equal(coins.status, 200, JSON.stringify(coins.json));
  assert.equal(coins.json.item.currency, 'tongbao');
  assert.equal(coins.json.item.price, 45, 'the client cannot dictate the price');
  assert.equal(coins.json.wallet.tongbao, 100 - 45);
  assert.equal(coins.json.wallet.yuanzi, 180, 'a Tongbao purchase must not touch notes');

  const overspend = await api('POST', '/api/economy/purchase', {
    token: player.token,
    body: { catalogId: 'world_fire_pit', idempotencyKey: `buy_big_${uniq()}` },
  });
  assert.equal(overspend.status, 402);
  assert.equal(overspend.json.code, 'insufficient_funds');
  assert.equal(overspend.json.detail.currency, 'yuanzi');
  assert.equal((await wallet(player.token)).yuanzi, 180);

  const unknown = await api('POST', '/api/economy/purchase', {
    token: player.token,
    body: { catalogId: 'free_money', idempotencyKey: `buy_none_${uniq()}` },
  });
  assert.equal(unknown.status, 404);
  assert.ok((await inventory(player.token)).some((entry) => entry.catalogId === 'world_succulent'));
});

test('the daily reward pays both currencies once per window', async () => {
  const player = await newAccount();
  const claim = await api('POST', '/api/economy/daily', { token: player.token });
  assert.equal(claim.status, 200, JSON.stringify(claim.json));
  assert.equal(claim.json.awarded.yuanzi.amount, 25);
  assert.equal(claim.json.awarded.tongbao.amount, 5);
  assert.equal(claim.json.wallet.yuanzi, 325);
  assert.equal(claim.json.wallet.tongbao, 105);

  const again = await api('POST', '/api/economy/daily', { token: player.token });
  assert.equal(again.status, 409);
  assert.equal(again.json.code, 'already_claimed');
});

test('player payments are atomic, idempotent and keep currency separate', async () => {
  const sender = await newAccount('s');
  const receiver = await newAccount('r');
  const key = `pay_${uniq()}`;

  const paid = await api('POST', '/api/economy/transfer', {
    token: sender.token,
    body: { handle: receiver.handle, currency: 'yuanzi', amount: 50, note: 'coffee', idempotencyKey: key },
  });
  assert.equal(paid.status, 200, JSON.stringify(paid.json));
  assert.equal(paid.json.wallet.yuanzi, 250);
  assert.equal(paid.json.wallet.tongbao, 100);
  assert.equal((await wallet(receiver.token)).yuanzi, 350);
  assert.equal((await wallet(receiver.token)).tongbao, 100);

  const replay = await api('POST', '/api/economy/transfer', {
    token: sender.token,
    body: { handle: receiver.handle, currency: 'yuanzi', amount: 50, note: 'coffee', idempotencyKey: key },
  });
  assert.equal(replay.status, 200);
  assert.equal(replay.json.duplicate, true);
  assert.equal((await wallet(receiver.token)).yuanzi, 350, 'a replay must not pay twice');

  const history = await api('GET', '/api/economy/history', { token: sender.token });
  assert.ok(history.json.some((entry) => entry.reason === 'player_transfer_out' && entry.currency === 'yuanzi'));
  const received = await api('GET', '/api/economy/history', { token: receiver.token });
  assert.ok(received.json.some((entry) => entry.reason === 'player_transfer_in' && entry.currency === 'yuanzi'));

  const tooMuch = await api('POST', '/api/economy/transfer', {
    token: sender.token,
    body: { handle: receiver.handle, currency: 'tongbao', amount: 100000, idempotencyKey: `pay_${uniq()}` },
  });
  assert.equal(tooMuch.status, 402);
  assert.equal(tooMuch.json.code, 'insufficient_funds');
  assert.equal((await wallet(receiver.token)).tongbao, 100, 'a failed payment credits nobody');

  const self = await api('POST', '/api/economy/transfer', {
    token: sender.token,
    body: { handle: sender.handle, currency: 'yuanzi', amount: 5, idempotencyKey: `pay_${uniq()}` },
  });
  assert.equal(self.status, 400);

  const missing = await api('POST', '/api/economy/transfer', {
    token: sender.token,
    body: { handle: 'nobodyhere', currency: 'yuanzi', amount: 5, idempotencyKey: `pay_${uniq()}` },
  });
  assert.equal(missing.status, 404);

  const retired = await api('POST', '/api/economy/transfer', {
    token: sender.token,
    body: { handle: receiver.handle, currency: 'marks', amount: 5, idempotencyKey: `pay_${uniq()}` },
  });
  assert.equal(retired.status, 400, 'MARKS is retired from payments');
});

test('staff adjustments and refunds name their currency and stay audited', async () => {
  const player = await newAccount('a');
  const adjusted = await api('POST', '/api/admin/economy/adjust', {
    token: admin.token,
    body: { handle: player.handle, currency: 'tongbao', delta: 40, reason: 'support correction' },
  });
  assert.equal(adjusted.status, 200, JSON.stringify(adjusted.json));
  assert.equal(adjusted.json.currency, 'tongbao');
  assert.equal(adjusted.json.wallet.tongbao, 140);
  assert.equal(adjusted.json.wallet.yuanzi, 300);

  const snapshot = await api('GET', `/api/admin/economy/players/${player.id}`, { token: admin.token });
  assert.equal(snapshot.status, 200);
  assert.equal(snapshot.json.wallet.tongbao, 140);

  const bought = await api('POST', '/api/economy/purchase', {
    token: player.token,
    body: { catalogId: 'world_succulent', idempotencyKey: `refund_buy_${uniq()}` },
  });
  assert.equal(bought.status, 200);
  assert.equal(bought.json.wallet.tongbao, 140 - 45);

  const refunded = await api('POST', '/api/admin/economy/refund', {
    token: admin.token,
    body: { handle: player.handle, ledgerId: bought.json.ledgerId, reason: 'test refund' },
  });
  assert.equal(refunded.status, 200, JSON.stringify(refunded.json));
  assert.equal(refunded.json.currency, 'tongbao');
  assert.equal(refunded.json.wallet.tongbao, 140);
  assert.equal(refunded.json.wallet.yuanzi, 300);

  const audit = db
    .prepare("SELECT action FROM audit_log WHERE action LIKE 'economy.%' ORDER BY created_at DESC LIMIT 20")
    .all();
  assert.ok(audit.length >= 2);
});

test('wallet balances can never be written by the client', async () => {
  const player = await newAccount('f');
  // Profile updates accept profile fields only; wallet-shaped fields are ignored.
  const forged = await api('PATCH', '/api/profile', {
    token: player.token,
    body: { bio: 'hello there player', wallet: { yuanzi: 999999 }, aura: 9999, pulse: 9999 },
  });
  assert.equal(forged.status, 200);
  const after = await wallet(player.token);
  assert.equal(after.yuanzi, 300);
  assert.equal(after.tongbao, 100);
  const dashboard = await api('GET', '/api/profile/dashboard', { token: player.token });
  assert.equal(dashboard.status, 200);
  assert.ok(dashboard.json.identity.aura.value < 100, 'AURA cannot be submitted by the client');
});
