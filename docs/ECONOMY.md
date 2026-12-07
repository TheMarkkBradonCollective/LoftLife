# LoftLife — MARKS Economy, Inventory & Shopping

LoftLife has one currency: **MARKS** (`₥`). One wallet, one transaction
ledger, one ownership table. Everything a player buys — clothing, shoes,
accessories, furniture, general-store goods, services — is priced in MARKS and
validated on the server before a single mark moves.

This document covers the architecture, the APIs, the ownership rules, the
database changes, staff tooling, migrations and how the system is tested.

---

## 1. Currency model

| Concept | Identifier | Where it lives |
| --- | --- | --- |
| MARKS in the wallet | `marks` | `wallets.marks` / `ll_wallets.marks` |
| Physical cash (still MARKS) | `cash` | `wallets.cash` / `ll_wallets.cash` |
| Historical ledger tags | `yuanzi`, `tongbao`, `cubits` | read-only ledger rows written before MARKS |

* `shared/finance.mjs` is the single source of truth: `MARKS`, `CASH`,
  `WALLET_CURRENCIES = ['marks', 'cash']`, `LEGACY_CURRENCIES`,
  `MARKS_BRAND` (name `MARKS`, symbol `₥`), `formatMarks`, `marksPrice`,
  `WELCOME_BALANCES`, `DAILY_REWARD`, `GENERAL_STORE`, `ATM_LOCATIONS`,
  `BANK_LIMITS`, `TRANSACTION_STATUSES`, `TRANSACTION_REASONS`,
  `reasonFamily()`, `describeTransaction()`.
* Cash is **physical MARKS**, not a second currency: it is withdrawn from and
  deposited to the same wallet at a TG-Bank ATM and never converted at a rate.
  There is no exchange rate anywhere in the system, and
  `npm run check:finance` fails if one is introduced.
* `LEGACY_CURRENCIES` exists only so old ledger rows keep reading correctly.
  A legacy balance was converted **1:1** exactly once and recorded as a
  `currency_migrate` ledger row; after that the legacy columns stay zero and
  are never read for balances.

### Branding

`MARKS_BRAND` renders in the HUD, wallet, shop, bank, closet and admin console
as `₥ 1,250`. All shop data returned by `/api/shop` carries
`currency: 'marks'` plus the shared brand block so every client formats money
the same way.

---

## 2. Wallet

* `GET /api/economy/wallet` → `{ marks, cash }`.
* `GET /api/economy/history?limit=n` → newest first, up to 200 rows:
  `{ id, currency, account, delta, balanceAfter, reason, reasonFamily,
     description, item, ref, status, failureCode, createdAt }`.
* Statuses: `completed`, `failed`, `refunded`.
* Every row has a readable `description` produced by
  `describeTransaction()` — for example "Bought Plush Sofa" or
  "Refunded Midnight Blazer".
* `POST /api/economy/daily` → one 25-MARK reward per UTC day
  (`DAILY_REWARD`), idempotent, audited.
* Welcome grant: 300 MARKS + 100 physical MARKS, both written as `welcome`
  ledger rows so a new wallet is never a "fake" balance.

The wallet is account-owned data. The client never sends a balance; the UI
mirrors what the server returns.

---

## 3. Transaction security

Every economy mutation goes through `applyLedger()` (`server/economy.mjs`) or
its Cloudflare twin (`src/cloudflare/economy.ts`):

* **Atomic updates.** Balance change + ledger insert + ownership write happen
  in one database transaction. A conditional `UPDATE ... WHERE marks >= ?`
  makes overdraft impossible under concurrency.
* **Stable identifiers.** Ledger ids are `led_*`; purchase rows carry a
  `ref` to the catalog item and, for refunds, `ref` to the original row.
* **Idempotency.** Purchases and bank movements accept a client
  `idempotencyKey`. Keys are unique per account
  (`UNIQUE(user_id, idempotency_key)`); a replay returns the original result
  with `duplicate: true` and moves nothing.
* **Server-side pricing.** The client may send a `price`, but it is ignored.
  Prices come from `shared/character.mjs` (wardrobe) and
  `FURNITURE_PRICES` (furniture/general store). Unknown ids are `404`.
* **Ownership checks.** Wearing a piece requires a matching inventory row
  (`server/validate.mjs` + `server/social.mjs`); furniture placement requires
  ownership via the Creator Asset Library rules.
* **Failure records.** A refused purchase writes a zero-delta ledger row with
  `status='failed'`, a `failure_code` (`insufficient_funds`, …) and a
  `:failed`-suffixed key, so the failure is visible in history and in the admin
  console **without being charged**, and a later retry with the same key can
  still succeed.
* **Append-only ledger.** SQLite triggers (`ledger_no_update`,
  `ledger_no_delete`) and the Postgres `ll_ledger_immutable` trigger reject
  every UPDATE/DELETE. Refunds and corrections are new rows.
* **Audit trail.** Purchases, bank movements, grants, adjustments, refunds and
  makeovers write to `audit_log` (`ll_admin_audit` on Neon) with the actor.

Prevented by construction: negative balances, duplicate charges, unauthorised
purchases, currency duplication, "failed transaction" exploits and client-side
balance manipulation.

---

## 4. Inventory

`GET /api/inventory` → owned rows:

```json
{
  "id": "inv_…",
  "kind": "clothing",
  "catalogId": "blazer",
  "qty": 1,
  "variant": null,
  "pricePaid": 240,
  "currency": "marks",
  "acquiredAt": 1765000000000,
  "name": "Midnight Blazer",
  "category": "top",
  "description": "A sharp single-breasted blazer…",
  "asset": { "kind": "avatar-style", "ref": "avatar:top:blazer" },
  "variations": "color",
  "compatibility": "all"
}
```

* `UNIQUE(user_id, kind, catalog_id, variant)` plus an `UPSERT` means a
  repeated purchase request can never create a second ownership record.
* Clothing and furniture share the table but keep their own `kind`, so the
  closet, the room editor and the Creator Asset Library read one ownership
  source.
* The shop and inventory both derive names, categories, descriptions, assets
  and variations from the **same catalog records** — the client never invents
  an item.

---

## 5. Shops

`GET /api/shop` returns

```json
{
  "currency": "marks",
  "brand": { "name": "MARKS", "symbol": "₥" },
  "clothing": [ { "id": "hightops", "kind": "clothing", "slot": "shoes",
                  "price": 95, "currency": "marks", "variations": "color" } ],
  "clothingCategories": [ { "id": "shoes", "label": "Shoes", "slot": "shoes" } ],
  "furniture": [ { "id": "plush_sofa", "kind": "furniture", "price": 120 } ],
  "general": [ { "id": "market_espresso", "kind": "general", "price": 12 } ],
  "dailyReward": 25
}
```

* **Clothing shop** (`ShopModal`, tab "Clothing"): all 53 wardrobe pieces,
  browsable by category (tops, bottoms, shoes, accessories, jewellery, bags)
  with search, live character try-on in the chosen colour, ownership badges and
  a two-step confirm before buying. Shoes are a real slot with six styles.
* **Furniture shop**: the full catalog with 3D inspection, category filters,
  search and preview renders.
* **General store**: wallet / TG-Bank card / cash payment, receipts, no
  invented conversions.
* A purchase lands in the inventory immediately (`/api/inventory`); the shop is
  **not** a place to change outfits — that is the home closet.

---

## 6. Character system integration

* `shared/character.mjs` defines the wardrobe: `CLOTHING_CATALOG`,
  `CLOTHING_CATEGORIES`, `CLOTHING_COMPATIBILITY`, `SHOE_STYLES`,
  `STARTER_CLOTHING = ['tee','jeans','sneakers','none']`,
  `OUTFIT_FIELDS` (now including `shoeStyle`) and `CHARACTER_MAKEOVER`.
* Each record carries `asset { kind: 'avatar-style', ref: 'avatar:<slot>:<id>' }`,
  so the shop, inventory and closet refer to the same renderer asset.
* `server/validate.mjs` sanitises `shoeStyle` alongside every other avatar
  field; `src/game/avatar.ts` renders six shoe silhouettes from the style.
* `PATCH /api/profile` refuses (403) any avatar field that is not owned.
  Nothing in the character creator can grant ownership.
* Multiplayer appearance sync is unchanged: the profile PATCH result is what
  the authoritative realtime layer broadcasts, so other players see the owned
  shoes and outfits.

---

## 7. Home closet and saved outfits

* `GET /api/outfits`, `POST /api/outfits`, `PATCH /api/outfits/:id`
  (rename), `DELETE /api/outfits/:id`.
* Saved outfits are unlimited (bounded only by request size), stored per
  account with `created_at` and `updated_at`, and reloaded on every device.
* Each outfit stores `topStyle/topColor`, `bottomStyle/bottomColor`,
  `shoeStyle/shoeColor`, `accessory`, `jewelry`, `carry`. Foundations
  (face, body, hair) are never part of an outfit.
* Ownership is enforced when wearing: an outfit referencing an unowned piece
  cannot be applied.
* Onboarding keeps its rule: the starter wardrobe is exactly one free complete
  outfit (`tee`, `jeans`, `sneakers`), nothing else is free, and guest
  accounts still work (local, device-scoped outfits, no purchases).

---

## 8. Other retail and the Creator Asset Library

Furniture and creator assets are priced and owned through the same tables.
Placing furniture requires ownership (`server/creatorAssets.mjs` +
`FURNITURE_PRICES`), except for explicitly free items or rooms where the
building grants placement permission. `GET /api/admin/creator/assets` remains
the staff view of the library and is read-only for availability status.

## 9. Player-to-player economy (architecture only, not activated)

No transfer, gift or trade endpoint exists — deliberately. When an approved
design arrives it must reuse this ledger with:

1. both players' explicit confirmation,
2. server-side ownership and balance validation inside one transaction,
3. atomic ownership move, no duplicated items,
4. idempotency keys on both sides,
5. a ledger row per player, cross-referenced,
6. per-account rate limits and abuse review through the admin console.

## 10. Casino and entertainment

Nothing here touches gambling. There are no deposits, withdrawals, cash-out
paths or wagering mechanics tied to the wallet, and no casino payout system was
invented. A future casino design must be approved separately and kept apart
from `applyLedger()` until then.

---

## 11. Administration

Staff endpoints (`adminOnly` on the Node server; money roles
`founder|director|management|administrator` on the Worker), all audited:

| Endpoint | Purpose |
| --- | --- |
| `GET /api/admin/economy/players?q=` | search handles/emails with balances |
| `GET /api/admin/economy/players/:id` | wallet, ownership, history, promo grants |
| `POST /api/admin/economy/adjust` | signed MARKS correction or promo (`±1,000,000` cap) |
| `POST /api/admin/economy/grant` | promotional item (`catalogId`, `qty`) or MARKS |
| `POST /api/admin/economy/refund` | compensating refund of one purchase |

Rules: reasons are mandatory (≥3 characters), ordinary players receive `403`,
refunds remove exactly one ownership unit and are refused while the item is
worn, and every action lands in the audit log with the actor id.

The **Economy** tab in the admin console exposes all of this: player search,
balances, ownership, full transaction list with failed rows highlighted,
one-click refunds, adjustment and grant forms, and the promo-grant history.

---

## 12. UI

* `WalletModal` — MARKS balance, physical cash, daily reward, filters
  (all/completed/failed/refunded), signed deltas, running balance, status
  badges, timestamps and truncated transaction ids.
* `InventoryModal` — owned items only, category chips, search, quantity,
  price paid, acquisition date, "wear at the closet" guidance.
* `ShopModal` — three tabs, live try-on for clothing, colour variations,
  3D inspection for furniture, ownership badges, price in MARKS, confirm step,
  responsive 2–3 column grids, mobile-sized controls.
* `AvatarModal` (home closet) — owned shoes, colour swatches, unlimited saved
  outfits with save/rename/wear/delete.
* `GameMenu` — one MARKS badge, cash badge, wallet/inventory/daily/bank
  actions.
* `AdminDashboard` — Economy tab as described above.

All panels share the LoftLife panel/typography tokens, avoid oversized
bubbles, and keep a single currency label throughout.

---

## 13. Database

SQLite (Node server, tests) and Neon/Postgres (Cloudflare) use the same shape
(prefixed `ll_` on Neon).

| Table | Key columns |
| --- | --- |
| `wallets` | `user_id` PK, `marks`, `cash`, legacy columns kept at 0 |
| `ledger` | `id`, `user_id`, `currency`, `account`, `delta`, `balance_after`, `reason`, `ref`, `status`, `failure_code`, `idempotency_key`, `created_at` |
| `inventory` | `id`, `user_id`, `kind`, `catalog_id`, `qty`, `variant`, `price_paid`, `currency`, `ledger_id`, `acquired_at`, unique ownership |
| `outfits` | `id`, `user_id`, `name`, `config`, `created_at`, `updated_at` |
| `promo_grants` | `id`, `user_id`, `actor_id`, `kind`, `catalog_id`, `item_kind`, `qty`, `marks`, `reason`, `created_at` |
| `audit_log` / `ll_admin_audit` | actor, action, detail, timestamp |
| `schema_meta` | one-time migration markers |

Migrations:

* `server/db.mjs` — in-place SQLite migration: adds `marks`, rebuilds `ledger`
  when the CHECK constraint lacks `'marks'`, converts legacy balances 1:1 with
  `currency_migrate` rows, adds inventory/outfit columns, creates
  `promo_grants` and `schema_meta`.
* `migrations/0015_marks_economy.sql` — the Neon equivalent (idempotent,
  window-function conversion, ledger status/failure columns, promo grants,
  bank currency `marks`, catalog currency).

The Worker also runs the same statements at bootstrap, so a fresh Neon
deployment needs no manual step.

---

## 14. Multiplayer and cross-platform

Balances, ownership and outfits are account rows; any device that signs in
loads them from the server. Purchases on desktop appear on Android/tablets after
the normal account refresh. Equipment changes flow through the existing
authoritative profile path, so multiplayer clients receive the new appearance
through the current sync architecture — no second appearance system exists.

---

## 15. Testing

```bash
npm test                 # node --test server/test/*.test.mjs
npm run lint             # tsc --noEmit
npm run check:finance    # MARKS guardrails
```

`server/test/economy-marks.test.mjs` creates real accounts against the HTTP API
and covers:

1. MARKS-only wallet + recorded welcome grant,
2. shop prices in MARKS (including a real shoes slot) with client price
   tampering ignored,
3. duplicate purchase requests charging once and owning once, cross-account key
   reuse rejected (`409`),
4. failed purchase: `402`, no charge, zero-delta `failed` row, key still
   usable after a top-up,
5. unowned clothing and shoes refused (`403`), owned ones equipped, second
   device sees the same wardrobe,
6. outfit save → rename → list → foreign-account rename/delete refused →
   delete,
7. staff permission checks, adjustment, item grant, snapshot, refund,
   audit rows, and the ledger's append-only triggers.

Other existing suites were updated for MARKS (welcome 300, clothing prices,
shoe styles, catalog `currency: 'marks'`). `scripts/check-finance.mjs` asserts
one currency, no exchange rate, ATM integrity, positive whole-MARKS prices and
a real shoes slot.

---

## 16. Known limitations

* Automatic frontend tests are not part of the suite; the UI is covered by
  manual/preview checks and the type checker.
* The Cloudflare Worker mirrors the Node economy code but is verified by
  `tsc`; its Neon path is not exercised end-to-end in this workspace.
* Player-to-player trading is intentionally absent (architecture only).
* Casino integration is out of scope by design.
* Legacy `yuanzi/tongbao/cubits` tags remain readable in historical ledger rows
  and in the retired wallet columns; they are never used for balances.
