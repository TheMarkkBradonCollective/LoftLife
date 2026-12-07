/**
 * MARKS — LoftLife's one currency — and the TG-Banking service that holds it.
 *
 * This module is the single source of truth for money in LoftLife and is shared
 * by the Node authority, the Cloudflare edge and the client. There is exactly
 * one spendable currency: MARKS. Everything a player can buy is priced in
 * MARKS, and every balance the player can see is a MARKS balance.
 *
 * `cash` is not a second currency. It is physical MARKS held outside the wallet
 * (a pocket balance that only moves at a TG-Bank ATM), so the wallet view shows
 * one currency with two locations.
 *
 * The pre-MARKS currencies (yuanzi, tongbao, cubits) are historical ledger tags
 * only. They are never written, priced, or displayed again; accounts holding
 * them were converted 1:1 into MARKS by migration 0015 and the conversion is
 * recorded in the append-only ledger under reason 'currency.migrate'.
 */

export const MARKS = 'marks';

/** Physical MARKS, carried outside the wallet. */
export const CASH = 'cash';

/** Assets a player's wallet can hold. One currency, two locations. */
export const WALLET_CURRENCIES = Object.freeze([MARKS, CASH]);

/**
 * Retired currency tags. They survive only in historical ledger rows so the
 * audit trail of older accounts stays readable; nothing may price or credit
 * them again.
 */
export const LEGACY_CURRENCIES = Object.freeze(['yuanzi', 'tongbao', 'cubits']);

/** Branding for the one currency. Use these names everywhere in the UI. */
export const MARKS_BRAND = Object.freeze({
  name: 'MARKS',
  symbol: '₥',
  code: 'MARKS',
  short: 'M',
  description: 'MARKS are LoftLife\'s currency. Earn them, hold them, spend them.',
});

/** `₥ 1,240` — the one formatter for a MARKS amount in UI copy. */
export function formatMarks(amount) {
  const value = Number(amount ?? 0);
  const safe = Number.isFinite(value) ? Math.trunc(value) : 0;
  return `${MARKS_BRAND.symbol} ${safe.toLocaleString('en-US')}`;
}

/** What a new account starts with. */
export const WELCOME_BALANCES = Object.freeze({
  marks: 300,
  cash: 100,
});

/** One claim per rolling 20h from an implemented daily activity. */
export const DAILY_REWARD = Object.freeze({
  marks: 25,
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
 * General-store goods and services. Priced in MARKS and paid from the wallet,
 * the TG-Bank card, or physical cash at a participating counter. These are
 * receipts/services, not furniture or wardrobe items, so they never enter the
 * inventory as owned assets.
 */
export const GENERAL_STORE = Object.freeze({
  market_espresso: {
    label: 'Market Espresso',
    description: 'A fresh espresso from the Market Hall counter.',
    price: 12,
    currency: MARKS,
    merchant: 'market_hall',
  },
  market_groceries: {
    label: 'Fresh Groceries',
    description: 'A grocery basket delivered to your suite.',
    price: 45,
    currency: MARKS,
    merchant: 'market_hall',
  },
  market_flowers: {
    label: 'Market Flowers',
    description: 'A seasonal bouquet for your loft.',
    price: 30,
    currency: MARKS,
    merchant: 'market_hall',
  },
  loftline_day_pass: {
    label: 'LoftLine Day Pass',
    description: 'A receipt for a full day of LoftLine and bus travel.',
    price: 25,
    currency: MARKS,
    merchant: 'transit',
  },
  cinema_ticket: {
    label: 'Cinema Ticket',
    description: 'One seat at the LoftLife Cinema.',
    price: 18,
    currency: MARKS,
    merchant: 'cinema',
  },
  med_deck_day_pass: {
    label: 'Med Deck Day Pass',
    description: 'A day pass for the Med Deck recovery lounge.',
    price: 20,
    currency: MARKS,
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

/**
 * A catalog record's MARKS list price.
 *
 * Imported furniture and the generated Kenney library still carry the currency
 * tag they were authored with as provenance metadata. That tag is not a price
 * unit any more: the number stored on the record IS the MARKS list price, and
 * this helper is the one place that quotes it, so the shop, the server-side
 * purchase check and the room validation can never disagree.
 */
export function marksPrice(entry) {
  const value = Number(entry?.price ?? 0);
  const price = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  return { price, currency: MARKS };
}

export function atmById(id) {
  return ATM_LOCATIONS.find((atm) => atm.id === id) ?? null;
}

export function isValidAtm(id) {
  return atmById(id) !== null;
}

/** The payment methods accepted by the general store. */
export const PAYMENT_METHODS = Object.freeze(['wallet', 'card', 'cash']);

export function isPaymentMethod(value) {
  return PAYMENT_METHODS.includes(value);
}

/**
 * Transaction statuses a player sees in their wallet. Only 'completed'
 * transactions move MARKS; a failed attempt is recorded so a player can see why
 * an item did not arrive, and it can never be charged.
 */
export const TRANSACTION_STATUSES = Object.freeze(['completed', 'failed', 'refunded']);

/** Human-readable descriptions for ledger reasons, used by the wallet UI. */
export const TRANSACTION_REASONS = Object.freeze({
  welcome: {
    label: 'Welcome to LoftLife',
    description: 'Starting MARKS for your new account.',
  },
  daily_reward: {
    label: 'Daily reward',
    description: 'Reward for a completed daily activity.',
  },
  purchase: {
    label: 'Purchase',
    description: 'An item bought from a LoftLife shop.',
  },
  purchase_failed: {
    label: 'Purchase failed',
    description: 'An attempted purchase that was not charged.',
  },
  refund: {
    label: 'Refund',
    description: 'MARKS returned for an authorised refund.',
  },
  admin_adjustment: {
    label: 'Account adjustment',
    description: 'A correction made by LoftLife staff.',
  },
  promo_grant: {
    label: 'Promotional grant',
    description: 'MARKS granted through a promotion.',
  },
  currency_migrate: {
    label: 'MARKS conversion',
    description: 'Legacy balance converted to MARKS.',
  },
  wallet_to_bank: {
    label: 'Transfer to TG-Banking',
    description: 'MARKS moved from your wallet into your TG-Bank account.',
  },
  bank_to_wallet: {
    label: 'Transfer from TG-Banking',
    description: 'MARKS moved from your TG-Bank account into your wallet.',
  },
  cash_deposit: {
    label: 'Cash deposit',
    description: 'Physical MARKS deposited at a TG-Bank ATM.',
  },
  cash_withdrawal: {
    label: 'Cash withdrawal',
    description: 'Physical MARKS withdrawn at a TG-Bank ATM.',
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
