# LoftLife — Yuanzi & Tongbao economy, inventory and shopping

LoftLife runs on **two physical currencies that share one economy**:

| Currency | Form | Wallet | Bank | Typical use |
| --- | --- | --- | --- | --- |
| **Yuanzi** (`yuanzi`, 元) | Paper banknotes | `wallets.yuanzi` / `ll_wallets.yuanzi` | `bank_accounts.yuanzi_balance` / `ll_bank_accounts.yuanzi_balance` | Larger purchases, rent, gifts, player payments |
| **Tongbao** (`tongbao`, 通) | Cast coins with a square hole | `wallets.tongbao` / `ll_wallets.tongbao` | `bank_accounts.tongbao_balance` / `ll_bank_accounts.tongbao_balance` | Fares, small goods, tips, player payments |

They are **separate balances**. Nothing in the codebase converts one into the
other, and there is no exchange rate. A player earns each currency, banks each
currency and spends each currency on its own.

MARKS is **retired**. It is never priced, credited, spent or displayed as a
balance. `marks` and `cash` survive only as frozen audit columns and historical
ledger tags (see [Migration](#migration-marks--yuanzi--tongbao)).

## Source of truth

`shared/finance.mjs` is shared by the Node authority, the Cloudflare edge, the
client and `npm run check:finance`:

* `YUANZI`, `TONGBAO`, `WALLET_CURRENCIES`, `CURRENCY_META`, `currencyMeta`,
  `currencyLabel`, `formatCurrency`, `formatCurrencyLong`
* `shopPrice(entry)` → `{ price, currency }` and the denomination policy
* `WELCOME_BALANCES` → `{ yuanzi: 300, tongbao: 100 }`
* `DAILY_REWARD` → `{ yuanzi: 25, tongbao: 5 }`
* `GENERAL_STORE` (each item priced in its own currency), `PAYMENT_METHODS`
  (`wallet`, `card`; a legacy `cash` request is normalised to `wallet`), ATMs,
  bank limits and the TG-Banking branding.

### Prices and denominations

A catalogue row's number is its **list price**; it is never rescaled. The unit
comes from `priceCurrency(entry)`:

1. an explicit active `currency` on the record wins;
2. otherwise prices **≤ 100** are Tongbao coin denominations and larger prices
   are Yuanzi banknote denominations (`TONGBAO_DENOMINATION_LIMIT`).

This is a denomination policy, not a conversion: no price changes when the
policy names a currency, and no player balance is affected.

## Wallet, bank and ATMs

* **Wallet** — the physical money in hand. Both currencies, separate balances.
* **Bank** — a TG-Banking account with a card and a separate balance for each
  currency. Accounts are created on registration and on first bank access.
* **ATMs** — because the money is physical, deposits and withdrawals happen at
  a server-known ATM (`hotel_plaza`, `market_hall`). The client sends only the
  ATM id; the server validates it.
* **Payments** — `wallet` pays from the physical balance, `card` pays from the
  bank balance of the item's currency. Each merchant only accepts the currency
  the price is quoted in.

## Player-to-player payments

`POST /api/economy/transfer` (`handle`, `currency`, `amount`, optional `note`,
`idempotencyKey`):

* validates the recipient, refuses self-payments and blocked pairs;
* debits the sender and credits the recipient **in one SQLite IMMEDIATE
  transaction** (both ledger rows or neither);
* records `player_transfer_out` / `player_transfer_in` ledger rows and one
  `bank_payments` receipt;
* is idempotent: a replay returns the first receipt and moves nothing.

Insufficient funds return `402 insufficient_funds` with
`detail.currency`, `detail.required` and `detail.available`.

## Ledger and integrity

Every completed, failed or refunded money movement is one append-only row in
`ledger` / `ll_ledger` with the currency, account (`wallet`/`bank`), delta,
balance-after, reason, reference, idempotency key and status. Triggers reject
`UPDATE`/`DELETE`. Corrections are new compensating rows.

* Balances can never go negative (`CHECK` constraints plus server checks).
* Idempotency keys are globally unique; a replayed purchase or payment returns
  the original outcome instead of charging twice.
* A failed purchase is recorded with `status='failed'` and `delta=0`, so the
  player can see why nothing arrived without being charged.
* Staff adjustments, grants and refunds are permission-gated and audited.
* A refund uses the **original ledger row's currency** and is refused for a
  retired-currency row.

## Rewards and earnings

* Welcome: **300 Yuanzi + 100 Tongbao**, one ledger row per currency.
* Daily activity reward: **25 Yuanzi + 5 Tongbao** per rolling 20 hours, one
  claim key per currency per window.

## API

| Route | Purpose |
| --- | --- |
| `GET /api/auth/me` | user, profile, wallet (both currencies + `retained`), identity, bank, inventory, outfits, suite |
| `GET /api/economy/wallet` | `{ yuanzi, tongbao, retained: { marks, cash } }` |
| `GET /api/economy/history?limit=` | ledger rows with currency, account and readable description |
| `POST /api/economy/purchase` | `{ catalogId, idempotencyKey, paymentMethod: 'wallet'\|'card' }` |
| `POST /api/economy/transfer` | player-to-player payment |
| `POST /api/economy/daily` | daily reward in both currencies |
| `GET /api/bank` | balances, card, currencies, ATMs, limits, payments |
| `POST /api/bank/deposit` / `withdraw` | `{ currency, amount, atmId, idempotencyKey }` |
| `GET /api/shop` | catalogue with `currencies` metadata and per-item currency |
| `POST /api/admin/economy/adjust` / `grant` / `refund` | staff economy tools (audited) |

## UI

* `src/components/CurrencyArt.tsx` draws the money: `YuanziNote` (banknote with
  guilloche field, serial and seal), `TongbaoCoin` (coin with square hole),
  `CurrencyChip` and `CurrencyStack`. No dollar signs are used as identity.
* `WalletModal` — both balances as physical money, daily reward, player
  payments, and a history that labels each row's currency (retired MARKS rows
  are muted and labelled).
* `BankModal` — per-currency wallet and bank balances, currency selector,
  ATM-gated deposits/withdrawals, currency-labelled history.
* `ShopModal` — every price is shown in its currency and paid from the matching
  wallet or bank balance.
* The profile dashboard shows both balances with the same illustrations.

## Migration: MARKS → Yuanzi + Tongbao

`migrations/0018_two_currency_revival.sql` (and the equivalent in-place SQLite
upgrade in `server/db.mjs`) is additive and idempotent:

1. Re-enables yuanzi/tongbao as active wallet and bank balances.
2. **Reverses migration 0015** using the ledger rows 0015 itself wrote: each
   `currency_migrate` row records how many yuanzi/tongbao it contributed. The
   reversal restores that exact amount at the same 1:1 factor, but only up to
   the MARKS the account still holds, so a player who already spent the
   converted money receives nothing twice. Each restored amount is an
   append-only `currency_restore` ledger row; the frozen MARKS balance is
   debited by the same amount. No value is created.
3. Leaves cubit amounts frozen in MARKS, because cubits are not one of the two
   active currencies.
4. Widens the bank-payment currency check, adds the two bank balance columns
   and gives promotional grants an explicit `currency` and `amount`.
5. Relabels catalogue rows from the retired `marks` unit to the active
   denomination without changing any number.

Historical ledger rows are never edited or deleted. Marketing/support copy and
legacy balances remain readable.

### Decisions requiring approval

These are deliberate non-automatic decisions; nothing below has been applied to
production data:

* **Cubit balances.** Cubits were folded into MARKS by 0015 and are not an
  active currency. If the product wants them honoured, someone must approve a
  one-off credit (and say in which currency, at which rate); until then they
  stay frozen and auditable.
* **Residual MARKS.** Any MARKS left after the 0015 reversal stays frozen in
  `wallets.marks` / `bank_accounts.balance`. Converting it would require an
  approved rate; no conversion is performed anywhere.
* **Denomination policy.** The ≤100-Tongbao rule is a presentation default. If
  the catalogue should pin specific shop prices to specific currencies, the
  authored records can carry an explicit `currency` per item.

## Verification

```
npm run check:finance         # these guardrails (currencies, no rate, no MARKS)
node --test server/test/economy-currency.test.mjs server/test/banking.test.mjs
node --test server/test/profile-identity.test.mjs
npm run lint && npm run build
```

`economy-currency.test.mjs` proves separate balances, per-currency pricing,
idempotent purchases, both-currency daily rewards, atomic/idempotent player
payments with insufficient-funds handling, staff adjustment/refund currency and
that the client cannot write a balance. `banking.test.mjs` proves ATM-gated
deposits/withdrawals per currency and card payments from the matching bank
balance.
