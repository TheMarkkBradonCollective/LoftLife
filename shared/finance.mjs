/**
 * FRIENDR money: YUANZI (paper banknotes) and TONGBAO (coins).
 *
 * This module is the single source of truth for money in FRIENDR and is shared
 * by the Node authority, the Cloudflare edge, the client and the finance checks.
 *
 * The two currencies belong to one economy but are never interchangeable:
 *
 *   YUANZI   paper money. Held as banknotes in the wallet and in the player's
 *            TG-Banking account. Used for larger purchases and payments.
 *   TONGBAO  physical coins. Held as coins in the wallet and in the bank
 *            account. Used for fares, small purchases and tips.
 *
 * There is deliberately NO exchange rate anywhere in this module, and none may
 * be added without a product decision. The two balances are separate columns,
 * separate ledger currencies and separate bank balances; a player earns and
 * spends each on its own.
 *
 * MARKS is retired. It is not a wallet currency, cannot be priced, credited or
 * spent, and survives only as a historical ledger tag plus a frozen retained
 * balance for accounts that predate the revival (see docs/ECONOMY.md and
 * migrations/0018_two_currency_revival.sql). Nothing in this module converts
 * it.
 */

/** Paper money. */
export const YUANZI = 'yuanzi';

/** Physical coins. */
export const TONGBAO = 'tongbao';

/** Currencies a wallet and a bank account hold, in display order. */
export const WALLET_CURRENCIES = Object.freeze([YUANZI, TONGBAO]);

/** The same two currencies are held by a TG-Banking account. */
export const BANK_CURRENCIES = WALLET_CURRENCIES;

/**
 * Retired currency tags. They survive only in historical ledger rows so the
 * audit trail of older accounts stays readable; nothing may price or credit
 * them again. `marks` is the currency that briefly replaced Yuanzi and Tongbao.
 */
export const LEGACY_CURRENCIES = Object.freeze(['marks', 'cash', 'cubits']);

/**
 * Presentation identity. The UI uses these records for the banknote and coin
 * illustrations, the balance labels and the transaction badges, so a currency
 * is never recognised by a dollar sign.
 */
export const CURRENCY_META = Object.freeze({
  [YUANZI]: Object.freeze({
    code: 'YUANZI',
    name: 'Yuanzi',
    plural: 'Yuanzi',
    glyph: '元',
    form: 'banknote',
    unit: 'banknote',
    color: '#E9C26B',
    accent: '#8A6A2F',
    paper: '#C9E5C0',
    description: 'Paper banknotes. Earned, banked and spent in notes.',
  }),
  [TONGBAO]: Object.freeze({
    code: 'TONGBAO',
    name: 'Tongbao',
    plural: 'Tongbao',
    glyph: '通',
    form: 'coin',
    unit: 'coin',
    color: '#D9A066',
    accent: '#7A4B22',
    paper: '#C98F5A',
    description: 'Traditional coins with a square hole. Small purchases and fares.',
  }),
});

export const ACTIVE_CURRENCY_CODES = WALLET_CURRENCIES;

/** Metadata for an active currency; legacy tags return their own stub record. */
export function currencyMeta(currency) {
  const code = String(currency ?? '');
  if (CURRENCY_META[code]) return CURRENCY_META[code];
  return Object.freeze({
    code: code.toUpperCase() || 'UNKNOWN',
    name: code ? code.charAt(0).toUpperCase() + code.slice(1) : 'Unknown',
    plural: code || 'unknown',
    glyph: '·',
    form: 'legacy',
    unit: 'unit',
    color: '#94A3B8',
    accent: '#475569',
    paper: '#94A3B8',
    description: 'A retired currency kept for historical records only.',
  });
}

export function isWalletCurrency(value) {
  return WALLET_CURRENCIES.includes(String(value ?? ''));
}

export function isLegacyCurrency(value) {
  return LEGACY_CURRENCIES.includes(String(value ?? ''));
}

/** `Yuanzi` / `Tongbao` / `MARKS (retired)` for any ledger currency tag. */
export function currencyLabel(currency) {
  if (isWalletCurrency(currency)) return currencyMeta(currency).name;
  return `${currencyMeta(currency).code} (retired)`;
}

/**
 * `元 1,240` or `通 88`. The glyph identifies the physical form at a glance;
 * the word is always available in the surrounding label.
 */
export function formatCurrency(amount, currency = YUANZI) {
  const value = Number(amount ?? 0);
  const safe = Number.isFinite(value) ? Math.trunc(value) : 0;
  const meta = currencyMeta(currency);
  return `${meta.glyph} ${safe.toLocaleString('en-US')}`;
}

/** `1,240 Yuanzi` — the long form used in sentences and receipts. */
export function formatCurrencyLong(amount, currency = YUANZI) {
  const value = Number(amount ?? 0);
  const safe = Number.isFinite(value) ? Math.trunc(value) : 0;
  return `${safe.toLocaleString('en-US')} ${currencyMeta(currency).plural}`;
}

/**
 * Which currency a price is quoted in.
 *
 * The stored number is the authored price and is never rescaled: this only
 * decides the unit a price is paid in. Explicit records can pin a currency;
 * otherwise the denomination policy applies — small amounts are coin
 * denominations, larger amounts are banknote denominations. This is not a
 * conversion and does not create value.
 */
export const TONGBAO_DENOMINATION_LIMIT = 100;

export function priceCurrency(entry) {
  const explicit = String(entry?.currency ?? '');
  if (isWalletCurrency(explicit)) return explicit;
  const value = Number(entry?.price ?? entry ?? 0);
  const price = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  return price <= TONGBAO_DENOMINATION_LIMIT ? TONGBAO : YUANZI;
}

/**
 * A catalog record's list price: `{ price, currency }`.
 *
 * Imported furniture and the generated Kenney library still carry provenance
 * currency tags. Those tags are not price units any more; the number stored on
 * the record IS the list price and `priceCurrency` decides its denomination, so
 * the shop, the server-side purchase check and room validation can never
 * disagree about what something costs.
 */
export function shopPrice(entry) {
  const value = Number(entry?.price ?? 0);
  const price = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  return { price, currency: priceCurrency({ price, currency: entry?.currency }) };
}

/** What a new account starts with: a bankroll of notes and a pocket of coins. */
export const WELCOME_BALANCES = Object.freeze({
  yuanzi: 300,
  tongbao: 100,
});

/** One claim per rolling 20h from an implemented daily activity. */
export const DAILY_REWARD = Object.freeze({
  yuanzi: 25,
  tongbao: 5,
});

export const BANK_LIMITS = Object.freeze({
  minAmount: 1,
  maxAmount: 100_000,
  dailyLimit: 250_000,
});

/** TG-Banking is a game service only. No real money or credit is involved. */
export const TG_BANK = Object.freeze({
  name: 'TG-Banking',
  cardBrand: 'TG-Bank',
  accountPrefix: 'TG',
  cardStatus: 'active',
});

/** ATMs are server-known locations; clients only send their id. */
export const ATM_LOCATIONS = Object.freeze([
  { id: 'hotel_plaza', label: 'TG-Bank ATM · Hotel Plaza', district: 'Hotel Plaza' },
  { id: 'market_hall', label: 'TG-Bank ATM · Market Hall', district: 'Knowledge Quarter' },
]);

export const ATM_IDS = Object.freeze(ATM_LOCATIONS.map((atm) => atm.id));

/**
 * General-store goods and services. Each item is paid in its own currency from
 * the wallet, the TG-Bank card (the account balance in that currency), or the
 * physical wallet at a participating counter. These are receipts/services, not
 * furniture or wardrobe items, so they never enter the inventory as assets.
 */
export const GENERAL_STORE = Object.freeze({
  market_espresso: {
    label: 'Market Espresso',
    description: 'A fresh espresso from the Market Hall counter.',
    price: 12,
    currency: TONGBAO,
    merchant: 'market_hall',
  },
  market_groceries: {
    label: 'Fresh Groceries',
    description: 'A grocery basket delivered to your suite.',
    price: 45,
    currency: YUANZI,
    merchant: 'market_hall',
  },
  market_flowers: {
    label: 'Market Flowers',
    description: 'A seasonal bouquet for your loft.',
    price: 30,
    currency: TONGBAO,
    merchant: 'market_hall',
  },
  loftline_day_pass: {
    label: 'FRIENDR Line Day Pass',
    description: 'A receipt for a full day of FRIENDR Line and bus travel.',
    price: 25,
    currency: TONGBAO,
    merchant: 'transit',
  },
  cinema_ticket: {
    label: 'Cinema Ticket',
    description: 'One seat at the FRIENDR Cinema.',
    price: 18,
    currency: TONGBAO,
    merchant: 'cinema',
  },
  med_deck_day_pass: {
    label: 'Med Deck Day Pass',
    description: 'A day pass for the Med Deck recovery lounge.',
    price: 20,
    currency: TONGBAO,
    merchant: 'med_deck',
  },
});

export const GENERAL_STORE_SHOP = Object.freeze(
  Object.entries(GENERAL_STORE).map(([id, item]) => ({
    id,
    kind: 'general',
    ...item,
  }))
);

export function isGeneralStoreItem(id) {
  return Object.hasOwn(GENERAL_STORE, id);
}

export function atmById(id) {
  return ATM_LOCATIONS.find((atm) => atm.id === id) ?? null;
}

export function isValidAtm(id) {
  return atmById(id) !== null;
}

/** How a purchase is paid: the wallet (physical) or the TG-Bank card. */
export const PAYMENT_METHODS = Object.freeze(['wallet', 'card']);

/**
 * `cash` was the old name for the physical pocket. Physical money IS the wallet
 * now, so an older client sending `cash` is treated as a wallet payment.
 */
export function normalizePaymentMethod(value) {
  const method = String(value ?? '').toLowerCase();
  if (method === 'cash') return 'wallet';
  return PAYMENT_METHODS.includes(method) ? method : null;
}

export function isPaymentMethod(value) {
  return normalizePaymentMethod(value) !== null;
}

/**
 * Transaction statuses a player sees in their wallet. Only 'completed'
 * transactions move money; a failed attempt is recorded so a player can see why
 * an item did not arrive, and it can never be charged.
 */
export const TRANSACTION_STATUSES = Object.freeze(['completed', 'failed', 'refunded']);

/** Human-readable descriptions for ledger reasons, used by the wallet UI. */
export const TRANSACTION_REASONS = Object.freeze({
  welcome: {
    label: 'Welcome to FRIENDR',
    description: 'Starting Yuanzi and Tongbao for your new account.',
  },
  daily_reward: {
    label: 'Daily reward',
    description: 'Reward for a completed daily activity.',
  },
  purchase: {
    label: 'Purchase',
    description: 'An item bought from a FRIENDR shop.',
  },
  purchase_failed: {
    label: 'Purchase failed',
    description: 'An attempted purchase that was not charged.',
  },
  refund: {
    label: 'Refund',
    description: 'Money returned for an authorised refund.',
  },
  admin_adjustment: {
    label: 'Account adjustment',
    description: 'A correction made by FRIENDR staff.',
  },
  promo_grant: {
    label: 'Promotional grant',
    description: 'Money granted through a promotion.',
  },
  currency_restore: {
    label: 'Legacy balance restored',
    description: 'A pre-MARKS balance restored to its original currency.',
  },
  currency_migrate: {
    label: 'MARKS conversion (retired)',
    description: 'Historical conversion from the retired MARKS period.',
  },
  wallet_to_bank: {
    label: 'Deposit at TG-Banking',
    description: 'Physical money moved from your wallet into your TG-Bank account.',
  },
  bank_to_wallet: {
    label: 'Withdrawal at TG-Banking',
    description: 'Money moved from your TG-Bank account into your wallet.',
  },
  player_transfer_out: {
    label: 'Payment sent',
    description: 'Money paid to another FRIENDR player.',
  },
  player_transfer_in: {
    label: 'Payment received',
    description: 'Money received from another FRIENDR player.',
  },
  character_makeover: {
    label: 'Character makeover',
    description: 'The paid foundational character service.',
  },
});

/**
 * `purchase:clothing`, `refund:clothing` and friends collapse onto one reason
 * family so the wallet can describe a transaction without a giant switch.
 */
export function reasonFamily(reason) {
  const text = String(reason ?? '');
  const head = text.split(':')[0];
  return ['purchase', 'refund', 'admin_adjustment', 'promo_grant', 'daily_reward'].includes(head)
    ? head
    : head === 'purchase_failed'
      ? 'purchase_failed'
      : text;
}

/** Description shown in the wallet for one ledger row. */
export function describeTransaction(entry) {
  const family = reasonFamily(entry?.reason);
  const known = TRANSACTION_REASONS[family];
  const item = entry?.item ?? null;
  if (known) {
    if (item && (family === 'purchase' || family === 'refund')) {
      return `${known.label} · ${item}`;
    }
    return known.label;
  }
  return family
    .split(/[:_]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
