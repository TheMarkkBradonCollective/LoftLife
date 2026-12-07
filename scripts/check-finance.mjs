#!/usr/bin/env node
/**
 * Financial guardrails.
 *
 * LoftLife has exactly one wallet currency: MARKS. These checks fail if a
 * future change reintroduces a competing currency, invents an exchange rate,
 * drops an ATM, prices goods incorrectly or lets a payment method other than
 * the approved three reach the store.
 */
import assert from 'node:assert/strict';
import {
  ATM_LOCATIONS,
  BANK_LIMITS,
  CASH,
  DAILY_REWARD,
  GENERAL_STORE,
  GENERAL_STORE_SHOP,
  LEGACY_CURRENCIES,
  MARKS,
  MARKS_BRAND,
  PAYMENT_METHODS,
  TG_BANK,
  WALLET_CURRENCIES,
  WELCOME_BALANCES,
  marksPrice,
} from '../shared/finance.mjs';
import {
  CLOTHING_CATALOG,
  CLOTHING_CATEGORIES,
  SHOE_STYLES,
  STARTER_CLOTHING,
} from '../shared/character.mjs';

assert.equal(MARKS, 'marks');
assert.equal(CASH, 'cash');
assert.equal(MARKS_BRAND.name, 'MARKS');
assert.ok(MARKS_BRAND.symbol, 'MARKS needs a symbol');

// One currency. Cash is physical MARKS, not a second wallet currency, and the
// legacy tags survive only so historical ledger rows stay readable.
assert.deepEqual([...WALLET_CURRENCIES].sort(), ['cash', 'marks']);
assert.deepEqual([...LEGACY_CURRENCIES].sort(), ['cubits', 'tongbao', 'yuanzi']);
for (const legacy of LEGACY_CURRENCIES) {
  assert.equal(WALLET_CURRENCIES.includes(legacy), false, `${legacy} must not be a wallet currency`);
}
assert.deepEqual([...PAYMENT_METHODS].sort(), ['card', 'cash', 'wallet']);

assert.equal(typeof WELCOME_BALANCES.exchangeRate, 'undefined', 'no exchange rate may exist');
assert.equal(typeof DAILY_REWARD.exchangeRate, 'undefined', 'no exchange rate may exist');
assert.equal(WELCOME_BALANCES.marks, 300);
assert.equal(WELCOME_BALANCES.cash, 100);
assert.equal(DAILY_REWARD.marks, 25);
assert.equal(Object.keys(WELCOME_BALANCES).length, WELCOME_BALANCES.marks ? 2 : 0);
for (const [currency, amount] of Object.entries(WELCOME_BALANCES)) {
  assert.ok(['marks', 'cash'].includes(currency), `${currency} is not a MARKS wallet currency`);
  assert.ok(Number.isInteger(amount) && amount >= 0, `${currency} welcome must be a non-negative integer`);
}
for (const [currency, amount] of Object.entries(DAILY_REWARD)) {
  assert.equal(currency, 'marks', 'rewards are paid in MARKS only');
  assert.ok(Number.isInteger(amount) && amount > 0, `${currency} daily reward must be positive`);
}

// Prices are whole MARKS, validated server-side from these numbers.
assert.deepEqual(marksPrice({ price: 120 }), { price: 120, currency: MARKS });
assert.deepEqual(marksPrice({ price: '120' }), { price: 120, currency: MARKS });
assert.deepEqual(marksPrice({ price: -5 }), { price: 0, currency: MARKS });
assert.deepEqual(marksPrice({ price: 1.5 }), { price: 1, currency: MARKS });
assert.deepEqual(marksPrice({ price: 'free' }), { price: 0, currency: MARKS });
assert.deepEqual(marksPrice(null), { price: 0, currency: MARKS });

assert.ok(ATM_LOCATIONS.length >= 2, 'at least two ATM city locations are required');
assert.equal(new Set(ATM_LOCATIONS.map((atm) => atm.id)).size, ATM_LOCATIONS.length);
for (const atm of ATM_LOCATIONS) {
  assert.ok(atm.id && atm.label && atm.district, 'an ATM needs id, label and district');
}

assert.ok(BANK_LIMITS.minAmount > 0);
assert.ok(BANK_LIMITS.maxAmount >= BANK_LIMITS.minAmount);
assert.ok(TG_BANK.accountPrefix && TG_BANK.cardBrand);

assert.equal(Array.isArray(GENERAL_STORE_SHOP), true);
assert.equal(GENERAL_STORE_SHOP.length, Object.keys(GENERAL_STORE).length);
for (const [id, item] of Object.entries(GENERAL_STORE)) {
  assert.ok(item.label && item.merchant, `${id} needs a label and merchant`);
  assert.equal(item.currency, MARKS, `${id} must be priced in MARKS`);
  assert.ok(Number.isInteger(item.price) && item.price > 0, `${id} needs a positive integer price`);
  assert.equal(GENERAL_STORE_SHOP.find((entry) => entry.id === id)?.kind, 'general');
}

// The wardrobe is priced in MARKS too, and shoes are a real wearable slot.
let clothing = 0;
for (const [id, item] of Object.entries(CLOTHING_CATALOG)) {
  clothing += 1;
  assert.equal(item.currency, MARKS, `${id} must be priced in MARKS`);
  assert.ok(Number.isInteger(item.price) && item.price >= 0, `${id} needs a whole-MARKS price`);
  assert.ok(item.asset?.ref?.startsWith('avatar:'), `${id} needs a character asset reference`);
  assert.ok(item.description && item.description.length > 10, `${id} needs a real description`);
  assert.ok(['top', 'bottom', 'shoes', 'accessory', 'jewelry', 'carry'].includes(item.slot));
}
assert.ok(CLOTHING_CATEGORIES.some((entry) => entry.slot === 'shoes'));
assert.ok(SHOE_STYLES.length >= 5, 'shoes need several wearable styles');
assert.ok(STARTER_CLOTHING.includes('sneakers'), 'the free starter pair must stay free');

console.log(
  `[finance] MARKS only · ${ATM_LOCATIONS.length} ATMs · ${Object.keys(GENERAL_STORE).length} store goods · ` +
    `${clothing} wardrobe pieces (incl. ${SHOE_STYLES.length} shoe styles) · ` +
    `${PAYMENT_METHODS.length} payment methods · no exchange rate, no competing currency`
);
