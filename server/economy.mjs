/**
 * LoftLife economy: MARKS, the wallet, TG-Banking, the ledger, ownership and
 * the shops.
 *
 * Rules this module enforces (the client can never override them):
 *   - MARKS is the only currency. Prices come from this server-side catalogue,
 *     never from a request body.
 *   - Every balance change is one append-only ledger row written inside an
 *     IMMEDIATE transaction, so a crash can never leave a half-charge.
 *   - Purchases require an idempotency key: a retried request returns the first
 *     outcome instead of charging twice or duplicating ownership.
 *   - A balance can never go negative, and a failed purchase is recorded as a
 *     zero-delta 'failed' row so the player can see what happened without being
 *     charged.
 *   - Refunds, grants and corrections are staff-only, compensating ledger rows,
 *     and every one is written to the audit log.
 */
import { db, newId, now, tx, audit } from './db.mjs';
import { ApiError, badRequest, conflict, notFound } from './errors.mjs';
import { EXPANSION_BY_ID, EXPANSION_PRICES } from '../shared/catalog/expansion.mjs';
import { KENNEY_BY_ID, KENNEY_PRICES } from '../shared/catalog/kenney-library.mjs';
import { KENNEY_REPLACEMENTS } from '../shared/catalog/kenney-replacements.mjs';
import {
  CLOTHING_CATALOG,
  CLOTHING_SHOP,
  STARTER_CLOTHING,
} from '../shared/character.mjs';
import {
  ATM_IDS,
  ATM_LOCATIONS,
  CASH,
  DAILY_REWARD,
  GENERAL_STORE,
  GENERAL_STORE_SHOP,
  MARKS,
  TG_BANK,
  WALLET_CURRENCIES,
  WELCOME_BALANCES,
  describeTransaction,
  isPaymentMethod,
  marksPrice,
  reasonFamily,
} from '../shared/finance.mjs';

export const CURRENCIES = WALLET_CURRENCIES;
export { MARKS, CASH };

/** All base furniture ids shipped in src/game/catalog.ts, with server prices. */
const BASE_FURNITURE_PRICES = {
  plush_sofa: 120,
  sectional_sofa: 210,
  lounge_chair: 85,
  bar_stool: 45,
  cozy_bed: 260,
  dining_set: 240,
  espresso_bar: 320,
  dual_desk: 190,
  coffee_table: 95,
  side_desk: 70,
  record_console: 150,
  media_tv: 300,
  fireplace: 340,
  bookshelf: 130,
  arc_lamp: 60,
  table_lamp: 35,
  monstera_plant: 40,
  olive_tree: 75,
  woven_rug: 55,
  wall_art: 65,
  wall_shelf: 50,
  floor_mirror: 110,
  neon_sign: 90,
  loveseat: 150,
  armchair: 110,
  chaise_lounge: 230,
  ottoman: 65,
  dining_chair: 55,
  office_chair: 145,
  patio_loveseat: 175,
  outdoor_lounge: 95,
  king_bed: 420,
  twin_bed: 280,
  nightstand: 70,
  dresser: 210,
  wardrobe: 290,
  vanity_desk: 200,
  bedroom_bench: 110,
  luggage_rack: 45,
  kitchen_island: 380,
  kitchen_cabinets: 320,
  fridge: 360,
  oven_range: 300,
  microwave: 120,
  dining_table: 260,
  dining_chair_wood: 50,
  bathroom_vanity: 270,
  bathtub: 340,
  shower_stall: 260,
  bathroom_mirror: 95,
  linen_cabinet: 120,
  office_desk: 190,
  bookshelf_tall: 180,
  filing_cabinet: 85,
  computer_desk: 320,
  patio_table: 240,
  garden_bench: 130,
  planter_box: 75,
  fire_pit: 180,
  tv_wall: 420,
  floor_lamp: 75,
  wall_clock: 55,
  curtains: 80,
  round_rug: 90,
  decorative_vase: 40,
  wall_mirror: 95,
  coffee_table_round: 110,
  side_table: 55,
  bar_cabinet: 240,
  desk_lamp: 45,
  plant_tall: 65,
  plant_small: 25,
  tv_console: 360,
  speaker_box: 180,
  speaker_stack: 340,
  dj_deck: 520,
  tv_wall_mount: 390,
  wall_art_set: 85,
};

/**
 * Every placeable LoftLife item with its MARKS price. Construction, business,
 * nightlife, specialty, event, outdoor and vehicle catalogues come from the
 * shared records so the client, the shop and room validation can never disagree
 * about what exists or what it costs.
 */
export const FURNITURE_PRICES = Object.freeze({
  ...BASE_FURNITURE_PRICES,
  ...Object.fromEntries(Object.entries(EXPANSION_PRICES).map(([id, entry]) => [id, entry.price])),
  ...Object.fromEntries(Object.entries(KENNEY_PRICES).map(([id, entry]) => [id, entry.price])),
});

/** Free starting wardrobe so a new character is never locked out of dressing. */
export const DEFAULT_OWNED_CLOTHING = STARTER_CLOTHING;

export const FURNITURE_SHOP = Object.freeze(
  Object.entries(FURNITURE_PRICES).map(([id, price]) => {
    const entry = EXPANSION_BY_ID[id] ?? KENNEY_BY_ID[id];
    const replacementAsset = KENNEY_BY_ID[KENNEY_REPLACEMENTS[id]]?.asset;
    const asset = entry?.asset ?? replacementAsset;
    return {
      id,
      kind: 'furniture',
      ...marksPrice({ price }),
      label: entry?.name ?? titleFromId(id),
      category: entry?.category ?? 'furniture',
      subcategory: entry?.subcategory,
      description: entry?.description ?? 'A LoftLife furniture piece for your space.',
      // Every catalogue item ships a preview rendered from its own model; legacy
      // pieces use the same naming convention and imported records carry the
      // exact preview path rendered from their GLB.
      preview: asset?.preview ?? `/${entry?.previewBase ?? `catalog-previews/${id}`}.png`,
      asset: asset ? { kind: 'model', ref: asset.r2Key ?? asset.path } : null,
    };
  })
);

const FURNITURE_BY_ID = new Map(FURNITURE_SHOP.map((entry) => [entry.id, entry]));
const CLOTHING_BY_ID = new Map(CLOTHING_SHOP.map((entry) => [entry.id, entry]));

export { CLOTHING_SHOP, GENERAL_STORE_SHOP };

function titleFromId(id) {
  return String(id)
    .split(/[_-]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function isKnownClothing(id) {
  return Object.hasOwn(CLOTHING_CATALOG, id);
}

export function isKnownFurniture(id) {
  return Object.hasOwn(FURNITURE_PRICES, id);
}

export function isGeneralStore(id) {
  return Object.hasOwn(GENERAL_STORE, id);
}

/** Catalogue record used by the shop, the inventory and the purchase check. */
export function getShopItem(id) {
  const key = String(id ?? '');
  const clothing = CLOTHING_BY_ID.get(key);
  if (clothing) return clothing;
  const furniture = FURNITURE_BY_ID.get(key);
  if (furniture) return furniture;
  if (Object.hasOwn(GENERAL_STORE, key)) {
    return { id: key, kind: 'general', ...GENERAL_STORE[key] };
  }
  return null;
}

/** Human label for any owned or purchased item id. */
export function itemLabel(id) {
  const entry = CLOTHING_BY_ID.get(String(id)) ?? FURNITURE_BY_ID.get(String(id));
  return entry?.label ?? titleFromId(id);
}

/* -------------------------------- wallet -------------------------------- */

const EMPTY_WALLET = Object.freeze({ marks: 0, cash: 0 });

function walletRow(userId) {
  return db
    .prepare('SELECT marks, cash FROM wallets WHERE user_id = ?')
    .get(userId);
}

/** The player's wallet. MARKS is the balance; cash is physical MARKS. */
export function getWallet(userId) {
  const row = walletRow(userId);
  return row ? { marks: Number(row.marks ?? 0), cash: Number(row.cash ?? 0) } : { ...EMPTY_WALLET };
}

function readBalance(userId, currency) {
  if (!WALLET_CURRENCIES.includes(currency)) throw badRequest(`Unknown currency: ${currency}`);
  const row = walletRow(userId);
  if (!row) throw notFound('Wallet not found');
  return Number(row[currency] ?? 0);
}

/**
 * Append a ledger entry and move the balance. MUST be called inside tx().
 *
 * `cash` is physical MARKS (account 'cash'); everything else is the wallet.
 * Idempotency keys are globally unique: replaying one returns the original row
 * with `duplicate: true` and never moves money again.
 */
export function applyLedger({
  userId,
  currency = MARKS,
  delta,
  reason,
  ref = null,
  idempotencyKey = null,
  account = currency === CASH ? 'cash' : 'wallet',
  status = 'completed',
}) {
  if (!WALLET_CURRENCIES.includes(currency)) throw badRequest(`Unknown currency: ${currency}`);
  if (!Number.isInteger(delta) || delta === 0) throw badRequest('delta must be a non-zero integer');

  if (idempotencyKey) {
    const prior = db.prepare('SELECT * FROM ledger WHERE idempotency_key = ?').get(idempotencyKey);
    if (prior) {
      if (prior.user_id !== userId) throw conflict('That idempotency key has already been used');
      return { entry: prior, duplicate: true };
    }
  }

  const current = readBalance(userId, currency);
  const next = current + delta;
  if (next < 0) {
    throw new ApiError(402, 'insufficient_funds', `Not enough ${currency === CASH ? 'cash' : 'MARKS'}`, {
      currency,
      required: Math.abs(delta),
      available: current,
    });
  }

  db.prepare(`UPDATE wallets SET ${currency} = ? WHERE user_id = ?`).run(next, userId);
  const id = newId('led');
  db.prepare(
    `INSERT INTO ledger
       (id, user_id, currency, account, delta, balance_after, reason, ref, idempotency_key, status, failure_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
  ).run(id, userId, currency, account, delta, next, reason, ref, idempotencyKey, status, now());

  return { entry: db.prepare('SELECT * FROM ledger WHERE id = ?').get(id), duplicate: false };
}

/**
 * Record a rejected purchase attempt. Runs outside the caller's transaction so
 * the row survives the rollback, and never moves a balance (delta 0). A retry
 * with the same key can still succeed later, which is why the key is suffixed.
 */
export function recordFailedTransaction({
  userId,
  reason = 'purchase_failed',
  ref = null,
  idempotencyKey = null,
  failureCode = 'rejected',
  currency = MARKS,
}) {
  try {
    const key = idempotencyKey ? `${idempotencyKey}:failed` : null;
    if (key) {
      const prior = db.prepare('SELECT * FROM ledger WHERE idempotency_key = ?').get(key);
      if (prior) return { entry: prior, duplicate: true };
    }
    const balance = readBalance(userId, WALLET_CURRENCIES.includes(currency) ? currency : MARKS);
    const id = newId('led');
    db.prepare(
      `INSERT INTO ledger
         (id, user_id, currency, account, delta, balance_after, reason, ref, idempotency_key, status, failure_code, created_at)
       VALUES (?, ?, ?, 'wallet', 0, ?, ?, ?, ?, 'failed', ?, ?)`
    ).run(id, userId, currency, balance, reason, ref, key, failureCode, now());
    return { entry: db.prepare('SELECT * FROM ledger WHERE id = ?').get(id), duplicate: false };
  } catch {
    // A failure record must never mask the purchase error the player needs.
    return { entry: null, duplicate: false };
  }
}

/* ----------------------------- TG-Banking ------------------------------- */

export function applyBankLedger({ userId, delta, reason, ref = null, idempotencyKey = null }) {
  if (!Number.isInteger(delta) || delta === 0) throw badRequest('delta must be a non-zero integer');
  const account = ensureBankAccount(userId);
  if (idempotencyKey) {
    const prior = db.prepare('SELECT * FROM ledger WHERE idempotency_key = ?').get(idempotencyKey);
    if (prior) {
      if (prior.user_id !== userId) throw conflict('That idempotency key has already been used');
      return { entry: prior, duplicate: true };
    }
  }
  const next = account.balance + delta;
  if (next < 0) {
    throw new ApiError(402, 'insufficient_funds', 'Not enough MARKS in the TG-Banking account', {
      currency: MARKS,
      required: Math.abs(delta),
      available: account.balance,
    });
  }
  db.prepare('UPDATE bank_accounts SET balance = ?, updated_at = ? WHERE user_id = ?').run(
    next,
    now(),
    userId
  );
  const id = newId('led');
  db.prepare(
    `INSERT INTO ledger (id, user_id, currency, account, delta, balance_after, reason, ref, idempotency_key, status, created_at)
     VALUES (?, ?, ?, 'bank', ?, ?, ?, ?, ?, 'completed', ?)`
  ).run(id, userId, MARKS, delta, next, reason, ref, idempotencyKey, now());
  return { entry: db.prepare('SELECT * FROM ledger WHERE id = ?').get(id), duplicate: false };
}

function accountView(row) {
  if (!row) return null;
  return {
    accountNumber: row.account_number,
    balance: Number(row.balance),
    cardLast4: row.card_last4,
    cardStatus: row.card_status,
    cardBrand: TG_BANK.cardBrand,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

export function ensureBankAccount(userId) {
  const existing = db.prepare('SELECT * FROM bank_accounts WHERE user_id = ?').get(userId);
  if (existing) return accountView(existing);
  const at = now();
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  const accountNumber = `${TG_BANK.accountPrefix}-${newId('acct').slice(-8).toUpperCase()}`;
  db.prepare(
    `INSERT INTO bank_accounts (user_id, account_number, card_last4, card_status, balance, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?)`
  ).run(userId, accountNumber, suffix, TG_BANK.cardStatus, at, at);
  audit(userId, 'bank.account.open', accountNumber);
  return accountView(db.prepare('SELECT * FROM bank_accounts WHERE user_id = ?').get(userId));
}

export function listBankPayments(userId, limit = 40) {
  return db
    .prepare(
      `SELECT id, kind, method, amount, currency, merchant, ref, atm_id, created_at
       FROM bank_payments WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`
    )
    .all(userId, Math.min(200, Math.max(1, Number(limit) || 40)))
    .map((row) => ({
      id: row.id,
      kind: row.kind,
      method: row.method,
      amount: row.amount,
      currency: MARKS,
      merchant: row.merchant,
      ref: row.ref,
      atmId: row.atm_id,
      createdAt: row.created_at,
    }));
}

export function getBankOverview(userId) {
  const account = ensureBankAccount(userId);
  return {
    account,
    card: {
      brand: TG_BANK.cardBrand,
      last4: account.cardLast4,
      status: account.cardStatus,
      number: `•••• •••• •••• ${account.cardLast4}`,
    },
    wallet: getWallet(userId),
    payments: listBankPayments(userId),
    atms: ATM_LOCATIONS,
    limits: { minAmount: 1, maxAmount: 100000, dailyLimit: 250000 },
  };
}

function paymentRecord(userId, { kind, method, amount, merchant, ref, atmId, idempotencyKey }) {
  const id = newId('pay');
  const at = now();
  db.prepare(
    `INSERT INTO bank_payments
       (id, user_id, kind, method, amount, currency, merchant, ref, atm_id, idempotency_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, userId, kind, method, amount, MARKS, merchant ?? null, ref ?? null, atmId ?? null, idempotencyKey, at);
  return {
    id,
    kind,
    method,
    amount,
    currency: MARKS,
    merchant: merchant ?? null,
    ref: ref ?? null,
    atmId: atmId ?? null,
    createdAt: at,
  };
}

function existingPayment(userId, idempotencyKey) {
  const prior = db.prepare('SELECT * FROM bank_payments WHERE idempotency_key = ?').get(idempotencyKey);
  if (!prior) return null;
  if (prior.user_id !== userId) throw conflict('That idempotency key has already been used');
  return prior;
}

/** Server-validated wallet <-> bank transfers, plus cash at an ATM. */
export function bankTransfer(userId, body = {}) {
  const kind = body.kind === 'withdrawal' ? 'withdrawal' : 'deposit';
  const amount = Number(body.amount);
  if (!Number.isInteger(amount) || amount < 1 || amount > 100000) {
    throw badRequest('Amount must be an integer between 1 and 100000');
  }
  const method = kind === 'deposit' ? body.source : body.target;
  if (method !== 'wallet' && method !== 'cash') {
    throw badRequest('Use wallet or cash for a bank transfer');
  }
  if (method === 'cash' && !ATM_IDS.includes(String(body.atmId ?? ''))) {
    throw badRequest('Cash deposits and withdrawals require a valid TG-Bank ATM');
  }
  const idempotencyKey = String(body.idempotencyKey ?? '');
  if (idempotencyKey.length < 8 || idempotencyKey.length > 160) {
    throw badRequest('A valid idempotencyKey is required');
  }

  return tx(() => {
    const prior = existingPayment(userId, idempotencyKey);
    if (prior) {
      return {
        duplicate: true,
        receipt: {
          id: prior.id,
          kind: prior.kind,
          method: prior.method,
          amount: prior.amount,
          currency: MARKS,
          merchant: prior.merchant,
          ref: prior.ref,
          atmId: prior.atm_id,
          createdAt: prior.created_at,
        },
        ...getBankOverview(userId),
      };
    }
    ensureBankAccount(userId);
    const cash = method === 'cash';
    const walletCurrency = cash ? CASH : MARKS;
    if (kind === 'deposit') {
      applyLedger({
        userId,
        currency: walletCurrency,
        delta: -amount,
        reason: cash ? 'cash_deposit' : 'wallet_to_bank',
        ref: body.atmId ?? 'tg-banking',
        idempotencyKey: `${idempotencyKey}:wallet`,
      });
      applyBankLedger({
        userId,
        delta: amount,
        reason: cash ? 'cash_deposit' : 'wallet_to_bank',
        ref: body.atmId ?? 'tg-banking',
        idempotencyKey: `${idempotencyKey}:bank`,
      });
    } else {
      applyBankLedger({
        userId,
        delta: -amount,
        reason: cash ? 'cash_withdrawal' : 'bank_to_wallet',
        ref: body.atmId ?? 'tg-banking',
        idempotencyKey: `${idempotencyKey}:bank`,
      });
      applyLedger({
        userId,
        currency: walletCurrency,
        delta: amount,
        reason: cash ? 'cash_withdrawal' : 'bank_to_wallet',
        ref: body.atmId ?? 'tg-banking',
        idempotencyKey: `${idempotencyKey}:wallet`,
      });
    }
    const receipt = paymentRecord(userId, {
      kind,
      method,
      amount,
      merchant: 'tg_banking',
      ref: cash ? body.atmId : 'online',
      atmId: body.atmId ?? null,
      idempotencyKey,
    });
    audit(userId, `bank.${kind}`, `${amount} ${cash ? 'cash' : MARKS} · ${body.atmId ?? 'online'}`);
    return { duplicate: false, receipt, ...getBankOverview(userId) };
  });
}

/* ------------------------------ history -------------------------------- */

function refundedIds(userId) {
  const rows = db
    .prepare("SELECT ref FROM ledger WHERE user_id = ? AND reason LIKE 'refund:%' AND ref IS NOT NULL")
    .all(userId);
  return new Set(rows.map((row) => row.ref));
}

/** One row per transaction, newest first, with a readable description. */
export function transactionHistory(userId, limit = 50) {
  const rows = db
    .prepare(
      `SELECT id, currency, account, delta, balance_after, reason, ref, status, failure_code, created_at
       FROM ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`
    )
    .all(userId, Math.min(200, Math.max(1, Number(limit) || 50)));
  const refunded = refundedIds(userId);
  return rows.map((row) => {
    const family = reasonFamily(row.reason);
    const item = row.ref ? itemLabel(row.ref) : null;
    const status = refunded.has(row.id) ? 'refunded' : (row.status ?? 'completed');
    return {
      id: row.id,
      currency: row.currency ?? MARKS,
      account: row.account ?? 'wallet',
      delta: Number(row.delta),
      balanceAfter: Number(row.balance_after),
      reason: row.reason,
      reasonFamily: family,
      description: describeTransaction({ reason: row.reason, item }),
      item,
      ref: row.ref,
      status,
      failureCode: row.failure_code ?? null,
      createdAt: Number(row.created_at),
    };
  });
}

/* ------------------------------ inventory ------------------------------ */

function inventoryView(row) {
  const clothing = CLOTHING_BY_ID.get(row.catalog_id);
  const furniture = FURNITURE_BY_ID.get(row.catalog_id);
  const entry = clothing ?? furniture;
  return {
    id: row.id,
    kind: row.kind,
    catalogId: row.catalog_id,
    qty: Number(row.qty),
    variant: row.variant ?? null,
    pricePaid: row.price_paid === null || row.price_paid === undefined ? null : Number(row.price_paid),
    currency: MARKS,
    acquiredAt: Number(row.acquired_at),
    name: entry?.label ?? titleFromId(row.catalog_id),
    category: clothing?.slot ?? entry?.category ?? row.kind,
    description: entry?.description ?? null,
    asset: entry?.asset ?? null,
    variations: entry?.variations ?? 'fixed',
    compatibility: entry?.compatibility ?? 'all',
  };
}

export function listInventory(userId) {
  return db
    .prepare(
      `SELECT id, kind, catalog_id, qty, variant, price_paid, acquired_at, ledger_id
       FROM inventory WHERE user_id = ? ORDER BY acquired_at DESC`
    )
    .all(userId)
    .map(inventoryView);
}

export function ownsItem(userId, kind, catalogId) {
  const row = db
    .prepare('SELECT qty FROM inventory WHERE user_id = ? AND kind = ? AND catalog_id = ?')
    .get(userId, kind, catalogId);
  return Boolean(row && row.qty > 0);
}

function grantInventory(userId, kind, catalogId, { qty = 1, variant = null, pricePaid = null, ledgerId = null } = {}) {
  const existing = db
    .prepare('SELECT id FROM inventory WHERE user_id = ? AND kind = ? AND catalog_id = ?')
    .get(userId, kind, catalogId);
  if (existing) {
    db.prepare(
      'UPDATE inventory SET qty = qty + ?, variant = COALESCE(variant, ?) WHERE id = ?'
    ).run(qty, variant, existing.id);
    return;
  }
  db.prepare(
    `INSERT INTO inventory (id, user_id, kind, catalog_id, qty, variant, price_paid, currency, ledger_id, acquired_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId('inv'),
    userId,
    kind,
    catalogId,
    qty,
    variant,
    pricePaid,
    pricePaid === null ? null : MARKS,
    ledgerId,
    now()
  );
}

/**
 * Take one unit of an owned item back out of an inventory (refund or staff
 * correction). Returns false when the player does not own it.
 */
function revokeInventory(userId, kind, catalogId) {
  const row = db
    .prepare('SELECT id, qty FROM inventory WHERE user_id = ? AND kind = ? AND catalog_id = ?')
    .get(userId, kind, catalogId);
  if (!row || row.qty < 1) return false;
  if (row.qty === 1) {
    db.prepare('DELETE FROM inventory WHERE id = ?').run(row.id);
  } else {
    db.prepare('UPDATE inventory SET qty = qty - 1 WHERE id = ?').run(row.id);
  }
  return true;
}

/** Refuse to remove an item the character is currently wearing. */
function currentlyWorn(userId, catalogId) {
  const profile = db.prepare('SELECT avatar_json FROM profiles WHERE user_id = ?').get(userId);
  if (!profile) return false;
  let avatar = {};
  try {
    avatar = JSON.parse(profile.avatar_json);
  } catch {
    return false;
  }
  return [
    avatar.topStyle,
    avatar.bottomStyle,
    avatar.shoeStyle,
    avatar.accessory,
    avatar.jewelry,
    avatar.carry,
  ]
    .filter(Boolean)
    .includes(catalogId);
}

/* -------------------------------- shops -------------------------------- */

function purchaseGeneral(userId, item, { paymentMethod, idempotencyKey }) {
  if (!isPaymentMethod(paymentMethod)) {
    throw badRequest('Use wallet, card or cash at the TG Market');
  }
  return tx(() => {
    const prior = existingPayment(userId, idempotencyKey);
    if (prior) {
      return {
        item,
        duplicate: true,
        receipt: {
          id: prior.id,
          kind: prior.kind,
          method: prior.method,
          amount: prior.amount,
          currency: MARKS,
          merchant: prior.merchant,
          ref: prior.ref,
          atmId: prior.atm_id,
          createdAt: prior.created_at,
        },
        wallet: getWallet(userId),
        bank: ensureBankAccount(userId),
        inventory: listInventory(userId),
      };
    }
    if (paymentMethod === 'card') {
      applyBankLedger({
        userId,
        delta: -item.price,
        reason: 'purchase:general',
        ref: item.id,
        idempotencyKey: `${idempotencyKey}:bank`,
      });
    } else {
      applyLedger({
        userId,
        currency: paymentMethod === 'cash' ? CASH : MARKS,
        delta: -item.price,
        reason: 'purchase:general',
        ref: item.id,
        idempotencyKey: `${idempotencyKey}:${paymentMethod}`,
      });
    }
    const receipt = paymentRecord(userId, {
      kind: 'payment',
      method: paymentMethod,
      amount: item.price,
      merchant: item.merchant,
      ref: item.id,
      idempotencyKey,
    });
    audit(userId, 'economy.general_purchase', `${item.id} · ${paymentMethod}`);
    return {
      item,
      duplicate: false,
      receipt,
      wallet: getWallet(userId),
      bank: ensureBankAccount(userId),
      inventory: listInventory(userId),
    };
  });
}

function validatePurchaseInput({ catalogId, idempotencyKey }) {
  const item = getShopItem(String(catalogId ?? ''));
  if (!item) throw notFound('Unknown shop item');
  if (!idempotencyKey || typeof idempotencyKey !== 'string' || idempotencyKey.length < 8) {
    throw badRequest('An idempotencyKey is required for purchases');
  }
  if (idempotencyKey.length > 160) throw badRequest('That idempotencyKey is too long');
  return item;
}

/**
 * Buy a catalogue item. The price and currency come from the server catalogue,
 * never from the request body, and ownership is checked inside the same
 * transaction that charges the player.
 */
export function purchase(userId, input = {}) {
  let item = null;
  try {
    item = validatePurchaseInput(input);
    if (item.kind === 'general') {
      return purchaseGeneral(userId, item, {
        paymentMethod: input.paymentMethod ?? 'wallet',
        idempotencyKey: input.idempotencyKey,
      });
    }
    if (input.paymentMethod && input.paymentMethod !== 'wallet') {
      throw badRequest('This merchant accepts MARKS from your wallet only');
    }

    return tx(() => {
      // A replayed request returns the original outcome instead of charging
      // twice or failing on the ownership check below.
      const prior = db
        .prepare('SELECT id, user_id, status FROM ledger WHERE idempotency_key = ?')
        .get(input.idempotencyKey);
      if (prior) {
        if (prior.user_id !== userId) throw conflict('That idempotency key has already been used');
        return {
          item: { id: item.id, kind: item.kind, price: item.price, currency: MARKS, label: item.label },
          duplicate: true,
          wallet: getWallet(userId),
          inventory: listInventory(userId),
          ledgerId: prior.id,
        };
      }

      if (item.kind === 'clothing' && ownsItem(userId, 'clothing', item.id)) {
        throw conflict('You already own that item');
      }

      const { entry, duplicate } = applyLedger({
        userId,
        currency: item.currency,
        delta: -item.price,
        reason: `purchase:${item.kind}`,
        ref: item.id,
        idempotencyKey: input.idempotencyKey,
      });

      if (!duplicate) {
        grantInventory(userId, item.kind, item.id, {
          qty: 1,
          pricePaid: item.price,
          ledgerId: entry.id,
        });
        audit(userId, 'economy.purchase', `${item.kind}:${item.id} · ${item.price} MARKS`);
      }

      return {
        item: { id: item.id, kind: item.kind, price: item.price, currency: MARKS, label: item.label },
        duplicate,
        wallet: getWallet(userId),
        inventory: listInventory(userId),
        ledgerId: entry.id,
      };
    });
  } catch (error) {
    if (error instanceof ApiError && ![401, 403].includes(error.status)) {
      recordFailedTransaction({
        userId,
        ref: String(input.catalogId ?? ''),
        idempotencyKey: typeof input.idempotencyKey === 'string' ? input.idempotencyKey : null,
        failureCode: error.code ?? 'rejected',
      });
    }
    throw error;
  }
}

/* ------------------------------- rewards ------------------------------- */

const DAILY_COOLDOWN_MS = 20 * 60 * 60 * 1000;

/** Daily activity reward: one MARKS claim per rolling 20 hours. */
export function claimDaily(userId) {
  return tx(() => {
    const last = db
      .prepare(
        `SELECT created_at FROM ledger WHERE user_id = ? AND reason = 'daily_reward'
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(userId);
    if (last && now() - last.created_at < DAILY_COOLDOWN_MS) {
      throw new ApiError(409, 'already_claimed', 'Daily reward already claimed', {
        availableAt: last.created_at + DAILY_COOLDOWN_MS,
      });
    }
    const { entry } = applyLedger({
      userId,
      currency: MARKS,
      delta: DAILY_REWARD.marks,
      reason: 'daily_reward',
      idempotencyKey: `daily:${userId}:${Math.floor(now() / DAILY_COOLDOWN_MS)}`,
    });
    audit(userId, 'economy.daily_reward', `${DAILY_REWARD.marks} MARKS`);
    return {
      wallet: getWallet(userId),
      awarded: DAILY_REWARD.marks,
      ledgerId: entry.id,
      nextClaimAt: now() + DAILY_COOLDOWN_MS,
    };
  });
}

/* --------------------------- staff operations --------------------------- */

/**
 * Refund a completed purchase. The refund is a new compensating ledger row (the
 * original stays untouched, because the ledger is append-only) and the ownership
 * record is withdrawn. Refuses when the garment is currently worn so a character
 * can never end up dressed in something the account no longer owns.
 */
export function refundPurchase({ userId, ledgerId, actorId, reason = 'authorised refund' }) {
  return tx(() => {
    const original = db
      .prepare('SELECT * FROM ledger WHERE id = ? AND user_id = ?')
      .get(String(ledgerId), userId);
    if (!original) throw notFound('Transaction not found for that player');
    const family = reasonFamily(original.reason);
    if (family !== 'purchase' && family !== 'purchase_general') {
      throw badRequest('Only completed purchases can be refunded');
    }
    if (Number(original.delta) >= 0) throw badRequest('That transaction did not charge the player');
    const already = db
      .prepare("SELECT id FROM ledger WHERE user_id = ? AND reason LIKE 'refund:%' AND ref = ?")
      .get(userId, original.id);
    if (already) throw conflict('That purchase has already been refunded');

    const catalogId = String(original.ref ?? '');
    const itemKind = original.reason.startsWith('purchase:') ? original.reason.split(':')[1] : 'general';
    if (itemKind !== 'general' && currentlyWorn(userId, catalogId)) {
      throw conflict('The player is wearing that item — ask them to change outfits first');
    }
    if (itemKind !== 'general') {
      const removed = revokeInventory(userId, itemKind, catalogId);
      if (!removed) throw conflict('The player no longer owns that item');
    }

    const amount = Math.abs(Number(original.delta));
    const { entry } = applyLedger({
      userId,
      currency: original.currency === CASH ? CASH : MARKS,
      delta: amount,
      reason: `refund:${itemKind}`,
      ref: original.id,
      idempotencyKey: `refund:${original.id}`,
    });
    audit(
      actorId,
      'economy.refund',
      `user ${userId} · ${amount} MARKS · ${catalogId || 'general'} · ${reason}`.slice(0, 400)
    );
    return {
      refund: entry.id,
      amount,
      userId,
      item: catalogId || null,
      wallet: getWallet(userId),
      history: transactionHistory(userId, 20),
    };
  });
}

const MAX_ADJUSTMENT = 1_000_000;

/** Staff correction or promotional MARKS grant. Always audited. */
export function adjustMarks({
  userId,
  actorId,
  delta,
  reason,
  kind = 'admin_adjustment',
  idempotencyKey = null,
}) {
  const amount = Number(delta);
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > MAX_ADJUSTMENT) {
    throw badRequest(`Adjustment must be a non-zero integer within ±${MAX_ADJUSTMENT}`);
  }
  const note = String(reason ?? '').trim().slice(0, 280);
  if (note.length < 3) throw badRequest('A reason of at least 3 characters is required');
  if (!['admin_adjustment', 'promo_grant'].includes(kind)) {
    throw badRequest('Unknown adjustment kind');
  }
  const walletBefore = getWallet(userId);
  const result = tx(() => {
    const applied = applyLedger({
      userId,
      currency: MARKS,
      delta: amount,
      reason: kind,
      ref: actorId ? `staff:${actorId}` : null,
      idempotencyKey: idempotencyKey ? `admin:${idempotencyKey}` : null,
    });
    audit(actorId, `economy.${kind}`, `user ${userId} · ${amount >= 0 ? '+' : ''}${amount} MARKS · ${note}`);
    return applied;
  });
  return {
    userId,
    adjusted: amount,
    walletBefore,
    wallet: getWallet(userId),
    ledgerId: result.entry?.id ?? null,
    duplicate: result.duplicate,
  };
}

/** Staff grant of an owned item (no charge). Audited and recorded as a promo. */
export function grantItem({ userId, actorId, catalogId, qty = 1, reason }) {
  const item = getShopItem(String(catalogId ?? ''));
  if (!item || item.kind === 'general') throw notFound('Unknown grantable item');
  const count = Math.max(1, Math.min(20, Math.trunc(Number(qty) || 1)));
  const note = String(reason ?? '').trim().slice(0, 280);
  if (note.length < 3) throw badRequest('A reason of at least 3 characters is required');
  return tx(() => {
    grantInventory(userId, item.kind, item.id, { qty: count, pricePaid: 0 });
    const id = newId('promo');
    db.prepare(
      `INSERT INTO promo_grants (id, user_id, actor_id, kind, catalog_id, item_kind, qty, marks, reason, created_at)
       VALUES (?, ?, ?, 'item', ?, ?, ?, 0, ?, ?)`
    ).run(id, userId, actorId ?? null, item.id, item.kind, count, note, now());
    audit(actorId, 'economy.promo_item', `user ${userId} · ${item.kind}:${item.id} ×${count} · ${note}`);
    return { grantId: id, item: item.id, kind: item.kind, qty: count, userId, inventory: listInventory(userId) };
  });
}

/** Staff view of a player's money and ownership, for support conversations. */
export function adminEconomySnapshot(userId) {
  const user = db.prepare('SELECT id, handle, email FROM users WHERE id = ?').get(userId);
  if (!user) throw notFound('Player not found');
  return {
    user: { id: user.id, handle: user.handle, email: user.email },
    wallet: getWallet(userId),
    inventory: listInventory(userId),
    history: transactionHistory(userId, 60),
    promos: db
      .prepare(
        `SELECT id, kind, catalog_id, item_kind, qty, marks, reason, created_at
         FROM promo_grants WHERE user_id = ? ORDER BY created_at DESC LIMIT 40`
      )
      .all(userId)
      .map((row) => ({
        id: row.id,
        kind: row.kind,
        catalogId: row.catalog_id,
        itemKind: row.item_kind,
        qty: row.qty,
        marks: row.marks,
        reason: row.reason,
        createdAt: row.created_at,
      })),
  };
}

/** Promotional MARKS are recorded both as a grant row and a ledger entry. */
export function grantMarks({ userId, actorId, marks, reason }) {
  const amount = Number(marks);
  if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_ADJUSTMENT) {
    throw badRequest(`Grant must be a positive integer up to ${MAX_ADJUSTMENT}`);
  }
  const note = String(reason ?? '').trim().slice(0, 280);
  if (note.length < 3) throw badRequest('A reason of at least 3 characters is required');
  return tx(() => {
    const grantId = newId('promo');
    const applied = applyLedger({
      userId,
      currency: MARKS,
      delta: amount,
      reason: 'promo_grant',
      ref: grantId,
      idempotencyKey: `promo:${grantId}`,
    });
    db.prepare(
      `INSERT INTO promo_grants (id, user_id, actor_id, kind, catalog_id, item_kind, qty, marks, reason, created_at)
       VALUES (?, ?, ?, 'marks', NULL, NULL, 1, ?, ?, ?)`
    ).run(grantId, userId, actorId ?? null, amount, note, now());
    audit(actorId, 'economy.promo_marks', `user ${userId} · +${amount} MARKS · ${note}`);
    return { grantId, marks: amount, userId, wallet: getWallet(userId), ledgerId: applied.entry?.id ?? null };
  });
}

export { WELCOME_BALANCES, ATM_LOCATIONS };
