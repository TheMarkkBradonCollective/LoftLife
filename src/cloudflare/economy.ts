/**
 * Yuanzi and Tongbao economy at the Cloudflare edge.
 *
 * This is the production path for the wallet, the shops, the daily reward and
 * TG-Banking. It mirrors server/economy.mjs: prices come from the shared
 * catalogues, every mutation is one SQL statement (so Neon's HTTP driver can
 * never leave a half-charge), idempotency keys are unique per ledger, a balance
 * can never go negative, and a rejected purchase is recorded as a zero-delta
 * 'failed' row so the player can see why nothing arrived.
 *
 * The two active currencies are separate columns and separate balances:
 * ll_wallets.yuanzi / ll_wallets.tongbao and
 * ll_bank_accounts.yuanzi_balance / ll_bank_accounts.tongbao_balance. Nothing
 * here converts one into the other or touches the frozen MARKS columns.
 */
import { EXPANSION_PRICES } from '../../shared/catalog/expansion.mjs';
import { KENNEY_PRICES } from '../../shared/catalog/kenney-library.mjs';
import { CLOTHING_CATALOG, CLOTHING_SHOP } from '../../shared/character.mjs';
import {
  ATM_IDS,
  ATM_LOCATIONS,
  BANK_LIMITS,
  DAILY_REWARD,
  GENERAL_STORE,
  TONGBAO,
  TG_BANK,
  WALLET_CURRENCIES,
  YUANZI,
  currencyLabel,
  currencyMeta,
  describeTransaction,
  isWalletCurrency,
  normalizePaymentMethod,
  shopPrice,
} from '../../shared/finance.mjs';

type Sql = { query(query: string, params?: unknown[]): Promise<unknown[]> };
type User = { id: string };
type Row = Record<string, unknown>;

const FURNITURE: Record<string, number> = {
  plush_sofa:120,sectional_sofa:210,lounge_chair:85,bar_stool:45,cozy_bed:260,dining_set:240,
  espresso_bar:320,dual_desk:190,coffee_table:95,side_desk:70,record_console:150,media_tv:300,
  tv_wall:420,tv_console:360,speaker_box:180,speaker_stack:340,dj_deck:520,tv_wall_mount:390,
  fireplace:340,bookshelf:130,arc_lamp:60,table_lamp:35,monstera_plant:40,olive_tree:75,
  woven_rug:55,wall_art:65,wall_shelf:50,floor_mirror:110,neon_sign:90,
};
for (const [id, entry] of Object.entries(EXPANSION_PRICES)) FURNITURE[id] = entry.price;
for (const [id, entry] of Object.entries(KENNEY_PRICES)) FURNITURE[id] = entry.price;

const CLOTHING = Object.fromEntries(
  Object.entries(CLOTHING_CATALOG).map(([id, item]) => [id, shopPrice(item)])
) as Record<string, { price: number; currency: string }>;

const CLOTHING_LABELS = new Map(CLOTHING_SHOP.map((entry) => [entry.id, entry.label]));
const COOLDOWN = 20 * 60 * 60 * 1000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
function fail(message: string, status: number, code: string, detail?: unknown) {
  return json({ error: message, code, ...(detail ? { detail } : {}) }, status);
}
function itemLabel(id: unknown) {
  const key = String(id ?? '');
  return CLOTHING_LABELS.get(key) ?? key.split('_').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
}

/** The two active currencies only. A retired tag is never a wallet balance. */
function safeCurrency(value: unknown): string | null {
  const code = String(value ?? '');
  return isWalletCurrency(code) ? code : null;
}

function walletView(row?: Row) {
  return {
    yuanzi: Number(row?.yuanzi ?? 0),
    tongbao: Number(row?.tongbao ?? 0),
    retained: {
      marks: Number(row?.marks ?? 0),
      cash: Number(row?.cash ?? 0),
    },
  };
}

async function wallet(sql: Sql, userId: string) {
  const rows = (await sql.query(
    'SELECT yuanzi,tongbao,marks,cash FROM ll_wallets WHERE user_id=$1 LIMIT 1',
    [userId]
  )) as Row[];
  return walletView(rows[0]);
}

async function inventory(sql: Sql, userId: string) {
  const rows = (await sql.query(
    `SELECT id,kind,catalog_id,qty,variant,price_paid,currency,acquired_at
     FROM ll_inventory WHERE user_id=$1 ORDER BY acquired_at DESC`,
    [userId]
  )) as Row[];
  return rows.map((r) => {
    const currency = safeCurrency(r.currency) ?? shopPrice({ price: Number(r.price_paid ?? 0) }).currency;
    return {
      id: r.id,
      kind: r.kind,
      catalogId: r.catalog_id,
      qty: Number(r.qty),
      variant: r.variant ?? null,
      pricePaid: r.price_paid === null || r.price_paid === undefined ? null : Number(r.price_paid),
      currency,
      acquiredAt: Number(r.acquired_at),
      name: itemLabel(r.catalog_id),
    };
  });
}

async function ensureBank(sql: Sql, userId: string) {
  const rows = (await sql.query('SELECT * FROM ll_bank_accounts WHERE user_id=$1 LIMIT 1', [userId])) as Row[];
  if (rows[0]) return rows[0];
  const at = Date.now();
  await sql.query(
    `INSERT INTO ll_bank_accounts (user_id,account_number,card_last4,card_status,balance,yuanzi_balance,tongbao_balance,created_at,updated_at)
     VALUES ($1,$2,$3,$4,0,0,0,$5,$5) ON CONFLICT (user_id) DO NOTHING`,
    [userId, `${TG_BANK.accountPrefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, String(Math.floor(1000 + Math.random() * 9000)), TG_BANK.cardStatus, at]
  );
  return ((await sql.query('SELECT * FROM ll_bank_accounts WHERE user_id=$1 LIMIT 1', [userId])) as Row[])[0];
}
function accountView(row: Row) {
  return {
    accountNumber: row.account_number,
    cardLast4: row.card_last4,
    cardStatus: row.card_status,
    cardBrand: TG_BANK.cardBrand,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    balances: {
      yuanzi: Number(row.yuanzi_balance ?? 0),
      tongbao: Number(row.tongbao_balance ?? 0),
    },
    retainedMarks: Number(row.balance ?? 0),
  };
}
async function payments(sql: Sql, userId: string) {
  const rows = (await sql.query(
    'SELECT id,kind,method,amount,currency,merchant,ref,atm_id,created_at FROM ll_bank_payments WHERE user_id=$1 ORDER BY created_at DESC LIMIT 40',
    [userId]
  )) as Row[];
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    method: r.method,
    amount: Number(r.amount),
    currency: r.currency,
    currencyLabel: currencyLabel(r.currency),
    merchant: r.merchant,
    ref: r.ref,
    atmId: r.atm_id,
    createdAt: Number(r.created_at),
  }));
}
async function bankOverview(sql: Sql, userId: string) {
  const account = accountView(await ensureBank(sql, userId));
  return {
    account,
    card: {
      brand: TG_BANK.cardBrand,
      last4: account.cardLast4,
      status: account.cardStatus,
      number: `•••• •••• •••• ${account.cardLast4}`,
    },
    wallet: await wallet(sql, userId),
    payments: await payments(sql, userId),
    atms: ATM_LOCATIONS,
    currencies: WALLET_CURRENCIES.map((currency) => currencyMeta(currency)),
    limits: { ...BANK_LIMITS },
  };
}

/**
 * Record a rejected attempt without charging. Uses the idempotency key with a
 * ':failed' suffix so a later successful retry is still allowed.
 */
async function recordFailure(
  sql: Sql,
  userId: string,
  { catalogId, idempotencyKey, code, currency = YUANZI }: { catalogId: string; idempotencyKey: string; code: string; currency?: string }
) {
  const current = await wallet(sql, userId);
  const balance = currency === TONGBAO ? current.tongbao : current.yuanzi;
  await sql.query(
    `INSERT INTO ll_ledger
       (id,user_id,currency,account,delta,balance_after,reason,ref,idempotency_key,status,failure_code,created_at)
     VALUES ($1,$2,$3,'wallet',0,$4,'purchase_failed',$5,$6,'failed',$7,$8)
     ON CONFLICT DO NOTHING`,
    [crypto.randomUUID(), userId, currency, balance, catalogId || null, `${idempotencyKey}:failed`, code, Date.now()]
  ).catch(() => undefined);
}

async function generalPurchase(
  sql: Sql,
  userId: string,
  item: (typeof GENERAL_STORE)[keyof typeof GENERAL_STORE] & { id: string },
  methodInput: string,
  idempotencyKey: string
) {
  const method = normalizePaymentMethod(methodInput);
  if (!method) return fail('Use your wallet or TG-Bank card at the Market.', 400, 'invalid_input');
  const currency = safeCurrency(item.currency) ?? YUANZI;
  const walletColumn = currency;
  const bankColumn = `${currency}_balance`;
  if (method === 'card') await ensureBank(sql, userId);
  const at = Date.now();
  const account = method === 'card' ? 'bank' : 'wallet';
  const result = (await sql.query(
    `WITH lock AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))),
     prior AS MATERIALIZED (SELECT id,user_id FROM ll_bank_payments WHERE idempotency_key=$1 AND EXISTS(SELECT 1 FROM lock)),
     debit_wallet AS (
       UPDATE ll_wallets SET ${walletColumn}=${walletColumn}-$4
       WHERE $3='wallet' AND user_id=$2 AND NOT EXISTS(SELECT 1 FROM prior) AND ${walletColumn}>=$4
       RETURNING ${walletColumn} AS balance
     ),
     debit_bank AS (
       UPDATE ll_bank_accounts SET ${bankColumn}=${bankColumn}-$4
       WHERE $3='card' AND user_id=$2 AND NOT EXISTS(SELECT 1 FROM prior) AND ${bankColumn}>=$4
       RETURNING ${bankColumn} AS balance
     ),
     ledger AS (
       INSERT INTO ll_ledger(id,user_id,currency,account,delta,balance_after,reason,ref,idempotency_key,status,created_at)
       SELECT $5,$2,$6,$7,-$4,
              COALESCE((SELECT balance FROM debit_wallet),(SELECT balance FROM debit_bank)),
              'purchase:general',$8,$9,'completed',$10
       WHERE EXISTS(SELECT 1 FROM debit_wallet) OR EXISTS(SELECT 1 FROM debit_bank)
       RETURNING id
     ),
     payment AS (
       INSERT INTO ll_bank_payments(id,user_id,kind,method,amount,currency,merchant,ref,atm_id,idempotency_key,created_at)
       SELECT $11,$2,'payment',$3,$4,$6,$12,$8,NULL,$1,$10
       WHERE EXISTS(SELECT 1 FROM ledger) AND NOT EXISTS(SELECT 1 FROM prior)
       RETURNING id
     )
     SELECT (SELECT id FROM prior) AS prior_id,(SELECT user_id FROM prior) AS prior_user_id,
            (SELECT id FROM ledger) AS ledger_id,(SELECT id FROM payment) AS payment_id`,
    [idempotencyKey, userId, method, item.price, crypto.randomUUID(), currency,
      account, item.id, `${idempotencyKey}:${method}`, at, crypto.randomUUID(), item.merchant]
  )) as Row[];
  const outcome = result[0] ?? {};
  if (outcome.prior_user_id && outcome.prior_user_id !== userId) {
    return fail('That idempotency key has already been used.', 409, 'conflict');
  }
  if (!outcome.prior_id && !outcome.ledger_id) {
    const current = await wallet(sql, userId);
    const bank = method === 'card' ? accountView(await ensureBank(sql, userId)) : null;
    const available =
      method === 'card' ? Number(bank?.balances[currency as 'yuanzi' | 'tongbao'] ?? 0) : Number(current[currency as 'yuanzi' | 'tongbao'] ?? 0);
    return fail(`Not enough ${currencyLabel(currency)}.`, 402, 'insufficient_funds', {
      currency,
      required: item.price,
      available,
    });
  }
  return json({
    item,
    duplicate: Boolean(outcome.prior_id),
    receipt: outcome.prior_id
      ? ((await sql.query('SELECT id,kind,method,amount,currency,merchant,ref,atm_id,created_at FROM ll_bank_payments WHERE id=$1', [outcome.prior_id])) as Row[])[0]
      : { id: crypto.randomUUID(), kind: 'payment', method, amount: item.price, currency, merchant: item.merchant, ref: item.id, atmId: null, createdAt: at },
    wallet: await wallet(sql, userId),
    bank: accountView(await ensureBank(sql, userId)),
    inventory: await inventory(sql, userId),
  });
}

async function bankTransfer(sql: Sql, userId: string, body: Row, kind: 'deposit' | 'withdrawal') {
  const currency = safeCurrency(body.currency) ?? YUANZI;
  const amount = Number(body.amount);
  if (!Number.isInteger(amount) || amount < BANK_LIMITS.minAmount || amount > BANK_LIMITS.maxAmount) {
    return fail(`Amount must be an integer between ${BANK_LIMITS.minAmount} and ${BANK_LIMITS.maxAmount}.`, 400, 'invalid_input');
  }
  if (!ATM_IDS.includes(String(body.atmId ?? ''))) {
    return fail('Deposits and withdrawals of physical currency require a valid TG-Bank ATM.', 400, 'invalid_input');
  }
  const idempotencyKey = String(body.idempotencyKey ?? '');
  if (idempotencyKey.length < 8 || idempotencyKey.length > 160) {
    return fail('A valid idempotencyKey is required.', 400, 'invalid_input');
  }
  await ensureBank(sql, userId);
  const walletColumn = currency;
  const bankColumn = `${currency}_balance`;
  const at = Date.now();
  const paymentId = crypto.randomUUID();
  const deposit = kind === 'deposit';
  const reason = deposit ? 'wallet_to_bank' : 'bank_to_wallet';
  const result = (await sql.query(
    `WITH lock AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))),
     prior AS MATERIALIZED (SELECT id,user_id FROM ll_bank_payments WHERE idempotency_key=$1 AND EXISTS(SELECT 1 FROM lock)),
     wallet_debit AS (
       UPDATE ll_wallets SET ${walletColumn}=${walletColumn}-$4
       WHERE $5 AND user_id=$2 AND NOT EXISTS(SELECT 1 FROM prior) AND ${walletColumn}>=$4
       RETURNING ${walletColumn} AS balance
     ),
     bank_debit AS (
       UPDATE ll_bank_accounts SET ${bankColumn}=${bankColumn}-$4
       WHERE NOT $5 AND user_id=$2 AND NOT EXISTS(SELECT 1 FROM prior) AND ${bankColumn}>=$4
       RETURNING ${bankColumn} AS balance
     ),
     bank_credit AS (
       UPDATE ll_bank_accounts SET ${bankColumn}=${bankColumn}+$4
       WHERE $5 AND user_id=$2 AND EXISTS(SELECT 1 FROM wallet_debit)
       RETURNING ${bankColumn} AS balance
     ),
     wallet_credit AS (
       UPDATE ll_wallets SET ${walletColumn}=${walletColumn}+$4
       WHERE NOT $5 AND user_id=$2 AND EXISTS(SELECT 1 FROM bank_debit)
       RETURNING ${walletColumn} AS balance
     ),
     wallet_ledger AS (
       INSERT INTO ll_ledger(id,user_id,currency,account,delta,balance_after,reason,ref,idempotency_key,status,created_at)
       SELECT $6,$2,$7,'wallet',$8,
         COALESCE((SELECT balance FROM wallet_debit),(SELECT balance FROM wallet_credit)),
         $9,$10,$11,'completed',$12
       WHERE EXISTS(SELECT 1 FROM wallet_debit) OR EXISTS(SELECT 1 FROM wallet_credit)
       RETURNING id
     ),
     bank_ledger AS (
       INSERT INTO ll_ledger(id,user_id,currency,account,delta,balance_after,reason,ref,idempotency_key,status,created_at)
       SELECT $13,$2,$7,'bank',$14,
         COALESCE((SELECT balance FROM bank_credit),(SELECT balance FROM bank_debit)),
         $9,$10,$15,'completed',$12
       WHERE EXISTS(SELECT 1 FROM bank_debit) OR EXISTS(SELECT 1 FROM bank_credit)
       RETURNING id
     ),
     payment AS (
       INSERT INTO ll_bank_payments(id,user_id,kind,method,amount,currency,merchant,ref,atm_id,idempotency_key,created_at)
       SELECT $16,$2,$17,'wallet',$4,$7,'tg_banking',$10,$18,$1,$12
       WHERE (EXISTS(SELECT 1 FROM wallet_ledger) OR EXISTS(SELECT 1 FROM bank_ledger)) AND NOT EXISTS(SELECT 1 FROM prior)
       RETURNING id
     )
     SELECT (SELECT id FROM prior) AS prior_id,(SELECT user_id FROM prior) AS prior_user_id,
            (SELECT id FROM payment) AS payment_id`,
    [idempotencyKey, userId, 'wallet', amount, deposit, crypto.randomUUID(), currency,
      deposit ? -amount : amount, reason, body.atmId, `${idempotencyKey}:wallet`, at,
      crypto.randomUUID(), deposit ? amount : -amount, `${idempotencyKey}:bank`, paymentId, kind, body.atmId ?? null]
  )) as Row[];
  const outcome = result[0] ?? {};
  if (outcome.prior_user_id && outcome.prior_user_id !== userId) {
    return fail('That idempotency key has already been used.', 409, 'conflict');
  }
  if (!outcome.prior_id && !outcome.payment_id) {
    const available = deposit
      ? Number((await wallet(sql, userId))[currency as 'yuanzi' | 'tongbao'] ?? 0)
      : Number(accountView(await ensureBank(sql, userId)).balances[currency as 'yuanzi' | 'tongbao'] ?? 0);
    return fail(`Not enough ${currencyLabel(currency)}.`, 402, 'insufficient_funds', {
      currency,
      required: amount,
      available,
    });
  }
  return json({
    duplicate: Boolean(outcome.prior_id),
    receipt: outcome.prior_id
      ? ((await sql.query('SELECT id,kind,method,amount,currency,merchant,ref,atm_id,created_at FROM ll_bank_payments WHERE id=$1', [outcome.prior_id])) as Row[])[0]
      : { id: paymentId, kind, method: 'wallet', amount, currency, merchant: 'tg_banking', ref: body.atmId ?? 'online', atmId: body.atmId ?? null, createdAt: at },
    ...(await bankOverview(sql, userId)),
  });
}

async function transactionHistory(sql: Sql, userId: string, limit: number) {
  const rows = (await sql.query(
    `SELECT id,currency,account,delta,balance_after,reason,ref,status,failure_code,created_at
     FROM ll_ledger WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2`,
    [userId, Math.max(1, Math.min(200, limit))]
  )) as Row[];
  const refunds = (await sql.query(
    "SELECT ref FROM ll_ledger WHERE user_id=$1 AND reason LIKE 'refund:%' AND ref IS NOT NULL",
    [userId]
  )) as Row[];
  const refunded = new Set(refunds.map((row) => row.ref));
  return rows.map((row) => {
    const family = String(row.reason ?? '').split(':')[0];
    const item = row.ref ? itemLabel(row.ref) : null;
    return {
      id: row.id,
      currency: row.currency,
      currencyLabel: currencyLabel(String(row.currency ?? '')),
      account: row.account ?? 'wallet',
      delta: Number(row.delta),
      balanceAfter: Number(row.balance_after),
      reason: row.reason,
      reasonFamily: family,
      description: describeTransaction({ reason: String(row.reason ?? ''), item }),
      item,
      ref: row.ref,
      status: refunded.has(row.id) ? 'refunded' : String(row.status ?? 'completed'),
      failureCode: row.failure_code ?? null,
      createdAt: Number(row.created_at),
    };
  });
}

export async function handleEconomyRoute(request: Request, sql: Sql, user: User | null): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  const financialPaths = new Set([
    '/api/economy/purchase',
    '/api/economy/daily',
    '/api/economy/history',
    '/api/economy/wallet',
    '/api/bank',
    '/api/bank/deposit',
    '/api/bank/withdraw',
    '/api/bank/account',
    '/api/bank/history',
  ]);
  if (!financialPaths.has(path)) return null;
  if (!user) return fail('Sign in to continue.', 401, 'unauthorized');

  if (path === '/api/economy/wallet' && request.method === 'GET') {
    return json(await wallet(sql, user.id));
  }

  if (path === '/api/economy/purchase' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Row;
    const catalogId = String(body.catalogId ?? '');
    const idempotencyKey = String(body.idempotencyKey ?? '');
    if (idempotencyKey.length < 8 || idempotencyKey.length > 160) {
      return fail('A valid idempotency key is required.', 400, 'invalid_input');
    }
    const general = Object.hasOwn(GENERAL_STORE, catalogId)
      ? { id: catalogId, ...GENERAL_STORE[catalogId as keyof typeof GENERAL_STORE] }
      : null;
    if (general) {
      return generalPurchase(sql, user.id, general, String(body.paymentMethod ?? 'wallet'), idempotencyKey);
    }
    const clothing = CLOTHING[catalogId];
    const furniture = Object.hasOwn(FURNITURE, catalogId);
    if (!clothing && !furniture) {
      await recordFailure(sql, user.id, { catalogId, idempotencyKey, code: 'not_found' });
      return fail('Unknown shop item.', 404, 'not_found');
    }
    if (body.paymentMethod && normalizePaymentMethod(body.paymentMethod) !== 'wallet') {
      return fail('This merchant accepts the wallet in the item currency only.', 400, 'invalid_input');
    }
    const kind = clothing ? 'clothing' : 'furniture';
    const price = clothing ? clothing.price : FURNITURE[catalogId];
    const currency = clothing ? clothing.currency : shopPrice({ price }).currency;
    const walletColumn = currency;
    if (kind === 'clothing') {
      const owned = await sql.query(
        'SELECT 1 FROM ll_inventory WHERE user_id=$1 AND kind=$2 AND catalog_id=$3 AND qty>0 LIMIT 1',
        [user.id, kind, catalogId]
      );
      if (owned.length) {
        await recordFailure(sql, user.id, { catalogId, idempotencyKey, code: 'conflict', currency });
        return fail('You already own that item.', 409, 'conflict');
      }
    }
    const at = Date.now();
    const result = (await sql.query(
      `WITH lock AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))),
       prior AS MATERIALIZED (SELECT id,user_id FROM ll_ledger WHERE idempotency_key=$1 AND EXISTS(SELECT 1 FROM lock)),
       debit AS (
         UPDATE ll_wallets SET ${walletColumn}=${walletColumn}-$4
         WHERE user_id=$2 AND NOT EXISTS(SELECT 1 FROM prior) AND ${walletColumn} >= $4
         RETURNING ${walletColumn} AS balance
       ),
       ledger AS (
         INSERT INTO ll_ledger(id,user_id,currency,account,delta,balance_after,reason,ref,idempotency_key,status,created_at)
         SELECT $5,$2,$3,'wallet',-$4,debit.balance,'purchase:'||$8,$7,$1,'completed',$6
         FROM debit RETURNING id
       ),
       owned AS (
         INSERT INTO ll_inventory(id,user_id,kind,catalog_id,qty,price_paid,currency,ledger_id,acquired_at)
         SELECT $9,$2,$8,$7,1,$4,$3,(SELECT id FROM ledger),$6 FROM ledger
         ON CONFLICT(user_id,kind,catalog_id) DO UPDATE SET qty=ll_inventory.qty+1
         RETURNING id
       )
       SELECT (SELECT id FROM prior) AS prior_id,(SELECT user_id FROM prior) AS prior_user_id,(SELECT id FROM ledger) AS ledger_id`,
      [idempotencyKey, user.id, currency, price, crypto.randomUUID(), at, catalogId, kind, crypto.randomUUID()]
    )) as Row[];
    const outcome = result[0] ?? {};
    if (outcome.prior_id && outcome.prior_user_id !== user.id) {
      return fail('That idempotency key has already been used.', 409, 'conflict');
    }
    if (!outcome.prior_id && !outcome.ledger_id) {
      const current = await wallet(sql, user.id);
      await recordFailure(sql, user.id, { catalogId, idempotencyKey, code: 'insufficient_funds', currency });
      return fail(`Not enough ${currencyLabel(currency)}.`, 402, 'insufficient_funds', {
        currency,
        required: price,
        available: Number(current[currency as 'yuanzi' | 'tongbao'] ?? 0),
      });
    }
    return json({
      item: { id: catalogId, kind, price, currency, label: itemLabel(catalogId) },
      duplicate: Boolean(outcome.prior_id),
      wallet: await wallet(sql, user.id),
      inventory: await inventory(sql, user.id),
      ledgerId: String(outcome.prior_id ?? outcome.ledger_id),
    });
  }

  if (path === '/api/economy/daily' && request.method === 'POST') {
    const at = Date.now();
    const period = Math.floor(at / COOLDOWN);
    const yuanziAward = Number(DAILY_REWARD.yuanzi ?? 0);
    const tongbaoAward = Number(DAILY_REWARD.tongbao ?? 0);
    const rows = (await sql.query(
      `WITH lock AS MATERIALIZED (SELECT pg_advisory_xact_lock(hashtextextended($1,0))),
       last_claim AS MATERIALIZED (
         SELECT MAX(created_at) AS at FROM ll_ledger
         WHERE user_id=$2 AND reason='daily_reward' AND EXISTS(SELECT 1 FROM lock)
       ),
       credited AS (
         UPDATE ll_wallets SET yuanzi=yuanzi+$5, tongbao=tongbao+$6
         WHERE user_id=$2 AND COALESCE((SELECT at FROM last_claim),0) <= $3-$4
         RETURNING yuanzi,tongbao,marks,cash
       ),
       ledger AS (
         INSERT INTO ll_ledger(id,user_id,currency,account,delta,balance_after,reason,ref,idempotency_key,status,created_at)
         SELECT $7,$2,'yuanzi','wallet',$5,credited.yuanzi,'daily_reward',NULL,$9,'completed',$3 FROM credited
         UNION ALL
         SELECT $8,$2,'tongbao','wallet',$6,credited.tongbao,'daily_reward',NULL,$10,'completed',$3 FROM credited
         RETURNING id
       )
       SELECT (SELECT at FROM last_claim) AS last_at,(SELECT yuanzi FROM credited) AS yuanzi,
              (SELECT tongbao FROM credited) AS tongbao,(SELECT marks FROM credited) AS marks,
              (SELECT cash FROM credited) AS cash,(SELECT COUNT(*) FROM ledger) AS entries`,
      [`daily:${user.id}`, user.id, at, COOLDOWN, yuanziAward, tongbaoAward,
        crypto.randomUUID(), crypto.randomUUID(), `daily:yuanzi:${user.id}:${period}`, `daily:tongbao:${user.id}:${period}`]
    )) as Row[];
    const row = rows[0] ?? {};
    if (Number(row.entries ?? 0) === 0) {
      return fail('Daily reward already claimed.', 409, 'already_claimed', {
        availableAt: Number(row.last_at ?? at) + COOLDOWN,
      });
    }
    return json({
      wallet: walletView(row),
      awarded: {
        yuanzi: { amount: yuanziAward },
        tongbao: { amount: tongbaoAward },
      },
      nextClaimAt: at + COOLDOWN,
    });
  }

  if (path === '/api/economy/history' && request.method === 'GET') {
    const url = new URL(request.url);
    return json(await transactionHistory(sql, user.id, Number(url.searchParams.get('limit')) || 50));
  }

  if (path === '/api/bank' && request.method === 'GET') return json(await bankOverview(sql, user.id));
  if (path === '/api/bank/account' && request.method === 'POST') return json(accountView(await ensureBank(sql, user.id)));
  if (path === '/api/bank/history' && request.method === 'GET') return json(await payments(sql, user.id));
  if (path === '/api/bank/deposit' && request.method === 'POST') {
    return bankTransfer(sql, user.id, (await request.json().catch(() => ({}))) as Row, 'deposit');
  }
  if (path === '/api/bank/withdraw' && request.method === 'POST') {
    return bankTransfer(sql, user.id, (await request.json().catch(() => ({}))) as Row, 'withdrawal');
  }
  return null;
}
