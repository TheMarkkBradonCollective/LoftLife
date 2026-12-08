/**
 * TG-Banking with two physical currencies. These run against the real HTTP API
 * and a temporary SQLite database: deposits, withdrawals, ATM validation,
 * card payments and the idempotency that protects every one of them.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-banking-'));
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
  return { status: response.status, json: text ? JSON.parse(text) : null };
}

async function newAccount() {
  const handle = `b${uniq()}`;
  const res = await api('POST', '/api/auth/register', {
    body: {
      handle,
      email: `${handle}@example.test`,
      password: 'correct-horse-battery',
      displayName: handle,
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return { handle, token: res.json.token };
}

const overview = async (token) => (await api('GET', '/api/bank', { token })).json;
const wallet = async (token) => (await api('GET', '/api/economy/wallet', { token })).json;

test('new accounts get a TG-Bank account with two empty currency balances', async () => {
  const user = await newAccount();
  const me = await overview(user.token);
  assert.match(me.account.accountNumber, /^TG-/);
  assert.equal(me.account.balances.yuanzi, 0);
  assert.equal(me.account.balances.tongbao, 0);
  assert.equal(me.wallet.yuanzi, 300);
  assert.equal(me.wallet.tongbao, 100);
  assert.equal(me.currencies.length, 2);
  assert.deepEqual(new Set(me.currencies.map((entry) => entry.code)), new Set(['YUANZI', 'TONGBAO']));
});

test('deposits are idempotent, per currency and need an ATM', async () => {
  const user = await newAccount();
  const key = `dep_${uniq()}`;
  const first = await api('POST', '/api/bank/deposit', {
    token: user.token,
    body: { currency: 'yuanzi', amount: 100, atmId: 'hotel_plaza', idempotencyKey: key },
  });
  assert.equal(first.status, 200, JSON.stringify(first.json));
  assert.equal(first.json.wallet.yuanzi, 200);
  assert.equal(first.json.wallet.tongbao, 100);
  assert.equal(first.json.account.balances.yuanzi, 100);
  assert.equal(first.json.account.balances.tongbao, 0);

  const replay = await api('POST', '/api/bank/deposit', {
    token: user.token,
    body: { currency: 'yuanzi', amount: 100, atmId: 'hotel_plaza', idempotencyKey: key },
  });
  assert.equal(replay.status, 200);
  assert.equal(replay.json.duplicate, true);
  assert.equal(replay.json.account.balances.yuanzi, 100);

  const noAtm = await api('POST', '/api/bank/deposit', {
    token: user.token,
    body: { currency: 'tongbao', amount: 10, idempotencyKey: `dep_${uniq()}` },
  });
  assert.equal(noAtm.status, 400);

  const coins = await api('POST', '/api/bank/deposit', {
    token: user.token,
    body: { currency: 'tongbao', amount: 50, atmId: 'market_hall', idempotencyKey: `dep_${uniq()}` },
  });
  assert.equal(coins.status, 200, JSON.stringify(coins.json));
  assert.equal(coins.json.account.balances.yuanzi, 100);
  assert.equal(coins.json.account.balances.tongbao, 50);
  assert.equal(coins.json.wallet.tongbao, 50);
});

test('withdrawals are validated against the matching bank balance', async () => {
  const user = await newAccount();
  await api('POST', '/api/bank/deposit', {
    token: user.token,
    body: { currency: 'tongbao', amount: 50, atmId: 'hotel_plaza', idempotencyKey: `seed_${uniq()}` },
  });

  const tooMuch = await api('POST', '/api/bank/withdraw', {
    token: user.token,
    body: { currency: 'tongbao', amount: 80, atmId: 'hotel_plaza', idempotencyKey: `wd_${uniq()}` },
  });
  assert.equal(tooMuch.status, 402);
  assert.equal(tooMuch.json.detail.currency, 'tongbao');
  assert.equal((await wallet(user.token)).tongbao, 50);

  const wrongCurrency = await api('POST', '/api/bank/withdraw', {
    token: user.token,
    body: { currency: 'yuanzi', amount: 40, atmId: 'hotel_plaza', idempotencyKey: `wd_${uniq()}` },
  });
  assert.equal(wrongCurrency.status, 402, 'Yuanzi deposits and Tongbao balances are separate');

  const out = await api('POST', '/api/bank/withdraw', {
    token: user.token,
    body: { currency: 'tongbao', amount: 20, atmId: 'hotel_plaza', idempotencyKey: `wd_${uniq()}` },
  });
  assert.equal(out.status, 200, JSON.stringify(out.json));
  assert.equal(out.json.wallet.tongbao, 70);
  assert.equal(out.json.account.balances.tongbao, 30);
});

test('card payments use the bank balance in the item currency', async () => {
  const user = await newAccount();
  await api('POST', '/api/bank/deposit', {
    token: user.token,
    body: { currency: 'yuanzi', amount: 100, atmId: 'hotel_plaza', idempotencyKey: `seed_${uniq()}` },
  });

  const paid = await api('POST', '/api/economy/purchase', {
    token: user.token,
    body: { catalogId: 'market_groceries', paymentMethod: 'card', idempotencyKey: `card_${uniq()}` },
  });
  assert.equal(paid.status, 200, JSON.stringify(paid.json));
  assert.equal(paid.json.item.currency, 'yuanzi');
  assert.equal(paid.json.item.price, 45);
  assert.equal(paid.json.wallet.yuanzi, 200);
  assert.equal(paid.json.bank.balances.yuanzi, 55);

  const coins = await api('POST', '/api/economy/purchase', {
    token: user.token,
    body: { catalogId: 'market_espresso', paymentMethod: 'wallet', idempotencyKey: `coin_${uniq()}` },
  });
  assert.equal(coins.status, 200, JSON.stringify(coins.json));
  assert.equal(coins.json.item.currency, 'tongbao');
  assert.equal(coins.json.wallet.tongbao, 100 - 12);
  assert.equal(coins.json.wallet.yuanzi, 200);

  const history = await api('GET', '/api/bank/history', { token: user.token });
  assert.equal(history.status, 200);
  assert.ok(history.json.some((entry) => entry.currency === 'yuanzi' && entry.currencyLabel === 'Yuanzi'));
  assert.ok(history.json.every((entry) => entry.currency !== 'marks'));
});
