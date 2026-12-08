#!/usr/bin/env node
/**
 * Financial guardrails.
 *
 * LoftLife has exactly two active currencies: YUANZI (paper banknotes) and
 * TONGBAO (coins). These checks fail if a future change revives MARKS, invents
 * an exchange rate, merges the two balances, drops an ATM, prices goods in a
 * currency that does not exist, or uses a dollar sign as a currency identity.
 */
import assert from 'node:assert/strict';
import {
  ATM_LOCATIONS,
  BANK_LIMITS,
  CURRENCY_META,
  DAILY_REWARD,
  GENERAL_STORE,
  GENERAL_STORE_SHOP,
  LEGACY_CURRENCIES,
  PAYMENT_METHODS,
  TONGBAO,
  TONGBAO_DENOMINATION_LIMIT,
  TG_BANK,
  WALLET_CURRENCIES,
  WELCOME_BALANCES,
  YUANZI,
  currencyMeta,
  formatCurrency,
  formatCurrencyLong,
  isPaymentMethod,
  isWalletCurrency,
  normalizePaymentMethod,
  priceCurrency,
  shopPrice,
} from '../shared/finance.mjs';
import {
  CLOTHING_CATALOG,
  CLOTHING_CATEGORIES,
  SHOE_STYLES,
  STARTER_CLOTHING,
} from '../shared/character.mjs';

// Two currencies, both real, both separate.
assert.equal(YUANZI, 'yuanzi');
assert.equal(TONGBAO, 'tongbao');
assert.deepEqual([...WALLET_CURRENCIES].sort(), ['tongbao', 'yuanzi']);
assert.deepEqual([...LEGACY_CURRENCIES].sort(), ['cash', 'cubits', 'marks']);
for (const legacy of LEGACY_CURRENCIES) {
  assert.equal(WALLET_CURRENCIES.includes(legacy), false, `${legacy} must never be a wallet currency`);
  assert.equal(isWalletCurrency(legacy), false, `${legacy} cannot be paid or credited`);
}

// The physical forms are distinct and recognisable: a banknote and a coin.
assert.equal(currencyMeta(YUANZI).form, 'banknote');
assert.equal(currencyMeta(TONGBAO).form, 'coin');
assert.equal(currencyMeta(YUANZI).name, 'Yuanzi');
assert.equal(currencyMeta(TONGBAO).name, 'Tongbao');
assert.ok(!formatCurrency(120, YUANZI).includes('$'), 'no dollar sign may identify a currency');
assert.ok(!formatCurrency(88, TONGBAO).includes('$'), 'no dollar sign may identify a currency');
assert.match(formatCurrency(1240, YUANZI), /^元 /);
assert.match(formatCurrency(88, TONGBAO), /^通 /);
assert.equal(formatCurrencyLong(1240, YUANZI), '1,240 Yuanzi');
assert.equal(Object.keys(CURRENCY_META).length, 2, 'exactly two active currencies');

// No exchange rate, anywhere.
assert.equal(typeof WELCOME_BALANCES.exchangeRate, 'undefined');
assert.equal(typeof DAILY_REWARD.exchangeRate, 'undefined');
assert.equal(typeof CURRENCY_META.yuanzi.rate, 'undefined');
assert.equal(typeof CURRENCY_META.tongbao.rate, 'undefined');

// Both currencies are earned and both are spendable.
assert.ok(Number.isInteger(WELCOME_BALANCES.yuanzi) && WELCOME_BALANCES.yuanzi > 0);
assert.ok(Number.isInteger(WELCOME_BALANCES.tongbao) && WELCOME_BALANCES.tongbao > 0);
assert.ok(Number.isInteger(DAILY_REWARD.yuanzi) && DAILY_REWARD.yuanzi > 0);
assert.ok(Number.isInteger(DAILY_REWARD.tongbao) && DAILY_REWARD.tongbao > 0);
assert.deepEqual(Object.keys(WELCOME_BALANCES).sort(), ['tongbao', 'yuanzi']);
assert.deepEqual(Object.keys(DAILY_REWARD).sort(), ['tongbao', 'yuanzi']);

// The denomination policy names a real currency and never rescales a price.
assert.equal(priceCurrency({ price: TONGBAO_DENOMINATION_LIMIT }), TONGBAO);
assert.equal(priceCurrency({ price: TONGBAO_DENOMINATION_LIMIT + 1 }), YUANZI);
assert.equal(priceCurrency({ price: 120 }), YUANZI);
assert.equal(priceCurrency({ price: 120, currency: 'tongbao' }), TONGBAO, 'explicit tags win');
assert.deepEqual(shopPrice({ price: 120 }), { price: 120, currency: YUANZI });
assert.deepEqual(shopPrice({ price: '120' }), { price: 120, currency: YUANZI });
assert.deepEqual(shopPrice({ price: -5 }), { price: 0, currency: TONGBAO });
assert.deepEqual(shopPrice({ price: 1.5 }), { price: 1, currency: TONGBAO });
assert.deepEqual(shopPrice({ price: 'free' }), { price: 0, currency: TONGBAO });
assert.deepEqual(shopPrice(null), { price: 0, currency: TONGBAO });

// Payment methods: the wallet (physical money) or the TG-Bank card. A legacy
// client's 'cash' means the wallet, never a third store of value.
assert.deepEqual([...PAYMENT_METHODS].sort(), ['card', 'wallet']);
assert.equal(isPaymentMethod('wallet'), true);
assert.equal(isPaymentMethod('card'), true);
assert.equal(isPaymentMethod('cash'), true);
assert.equal(normalizePaymentMethod('cash'), 'wallet');
assert.equal(isPaymentMethod('marks'), false);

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
  assert.ok(isWalletCurrency(item.currency), `${id} must be priced in Yuanzi or Tongbao`);
  assert.ok(Number.isInteger(item.price) && item.price > 0, `${id} needs a positive integer price`);
  assert.equal(GENERAL_STORE_SHOP.find((entry) => entry.id === id)?.kind, 'general');
}

// The wardrobe is priced in an active currency too, and shoes are a real slot.
let clothing = 0;
for (const [id, item] of Object.entries(CLOTHING_CATALOG)) {
  clothing += 1;
  assert.ok(isWalletCurrency(item.currency), `${id} must be priced in Yuanzi or Tongbao`);
  assert.ok(Number.isInteger(item.price) && item.price >= 0, `${id} needs a whole-number price`);
  assert.ok(item.asset?.ref?.startsWith('avatar:'), `${id} needs a character asset reference`);
  assert.ok(item.description && item.description.length > 10, `${id} needs a real description`);
  assert.ok(['top', 'bottom', 'shoes', 'accessory', 'jewelry', 'carry'].includes(item.slot));
}
assert.ok(CLOTHING_CATEGORIES.some((entry) => entry.slot === 'shoes'));
assert.ok(SHOE_STYLES.length >= 5, 'shoes need several wearable styles');
assert.ok(STARTER_CLOTHING.includes('sneakers'), 'the free starter pair must stay free');

console.log(
  `[finance] Yuanzi + Tongbao · ${ATM_LOCATIONS.length} ATMs · ` +
    `${Object.keys(GENERAL_STORE).length} store goods · ${clothing} wardrobe pieces · ` +
    `${PAYMENT_METHODS.length} payment methods · no exchange rate, no MARKS, no competing currency`
);
