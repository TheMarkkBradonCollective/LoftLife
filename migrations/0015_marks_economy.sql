-- 0015 MARKS economy.
--
-- LoftLife now has one currency: MARKS. This migration is additive and
-- auditable:
--   * ll_wallets gains a MARKS balance. Legacy balances (yuanzi, tongbao,
--     cubits) are converted 1:1 into MARKS exactly once and are recorded in the
--     append-only ledger under reason 'currency_migrate'. No value is created
--     or destroyed by the conversion.
--   * ll_ledger accepts MARKS and records per-transaction status, so a failed
--     purchase attempt is visible to the player without ever being charged.
--   * Ownership records carry the purchase metadata (variant, price, ledger).
--   * Saved outfits can be renamed.
--   * Promotional grants get their own table.
--   * Catalogue prices are converted to MARKS.

-- ---------------------------------------------------------------- wallets ---
ALTER TABLE ll_wallets
  ADD COLUMN IF NOT EXISTS marks BIGINT NOT NULL DEFAULT 0 CHECK (marks >= 0);

-- One conversion row per legacy currency, in a stable order, with the running
-- MARKS balance so the ledger reconstructs the account exactly.
INSERT INTO ll_ledger
  (id, user_id, currency, account, delta, balance_after, reason, ref, idempotency_key, status, created_at)
SELECT
  'led_mig_' || substr(md5(w.user_id || c.tag), 1, 20),
  w.user_id,
  'marks',
  'wallet',
  c.amount,
  SUM(c.amount) OVER (PARTITION BY w.user_id ORDER BY c.ord),
  'currency_migrate',
  c.tag,
  'migrate:' || w.user_id || ':' || c.tag,
  'completed',
  (extract(epoch FROM now()) * 1000)::bigint
FROM ll_wallets w
CROSS JOIN LATERAL (
  VALUES
    ('yuanzi', w.yuanzi, 1),
    ('tongbao', w.tongbao, 2),
    ('cubits', w.cubits, 3)
) AS c(tag, amount, ord)
WHERE c.amount > 0
  AND NOT EXISTS (
    SELECT 1 FROM ll_ledger l
    WHERE l.idempotency_key = 'migrate:' || w.user_id || ':' || c.tag
  );

UPDATE ll_wallets
SET marks = marks + yuanzi + tongbao + cubits,
    yuanzi = 0,
    tongbao = 0,
    cubits = 0
WHERE yuanzi + tongbao + cubits > 0;

-- ----------------------------------------------------------------- ledger ---
ALTER TABLE ll_ledger
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'completed';
ALTER TABLE ll_ledger
  ADD COLUMN IF NOT EXISTS failure_code TEXT;

ALTER TABLE ll_ledger DROP CONSTRAINT IF EXISTS ll_ledger_currency_check;
ALTER TABLE ll_ledger
  ADD CONSTRAINT ll_ledger_currency_check
  CHECK (currency IN ('marks', 'cash', 'yuanzi', 'tongbao', 'cubits'));

ALTER TABLE ll_ledger DROP CONSTRAINT IF EXISTS ll_ledger_status_check;
ALTER TABLE ll_ledger
  ADD CONSTRAINT ll_ledger_status_check
  CHECK (status IN ('completed', 'failed', 'refunded'));

-- ---------------------------------------------------------------- banking ---
ALTER TABLE ll_bank_payments DROP CONSTRAINT IF EXISTS ll_bank_payments_currency_check;
ALTER TABLE ll_bank_payments
  ADD CONSTRAINT ll_bank_payments_currency_check
  CHECK (currency IN ('marks', 'cubits'));

-- -------------------------------------------------------------- inventory ---
ALTER TABLE ll_inventory ADD COLUMN IF NOT EXISTS variant TEXT;
ALTER TABLE ll_inventory ADD COLUMN IF NOT EXISTS price_paid BIGINT;
ALTER TABLE ll_inventory ADD COLUMN IF NOT EXISTS currency TEXT;
ALTER TABLE ll_inventory ADD COLUMN IF NOT EXISTS ledger_id TEXT;

-- ----------------------------------------------------------------- outfits ---
ALTER TABLE ll_outfits ADD COLUMN IF NOT EXISTS updated_at BIGINT NOT NULL DEFAULT 0;

-- ------------------------------------------------------------ promo grants ---
CREATE TABLE IF NOT EXISTS ll_promo_grants (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('marks', 'item')),
  catalog_id TEXT,
  item_kind TEXT,
  qty BIGINT NOT NULL DEFAULT 1 CHECK (qty > 0),
  marks BIGINT NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS ll_promo_grants_user
  ON ll_promo_grants(user_id, created_at DESC);

-- --------------------------------------------------------------- catalogue ---
-- Every catalogue price is a MARKS price. The stored number is unchanged; only
-- the unit tag is updated so no list price silently changes.
--
-- 0009 created catalog_items with a legacy CHECK (currency IN ('yuanzi',
-- 'tongbao')), so the conversion below would violate that constraint. Replace
-- the constraint first; it still accepts legacy tags for older rows.
ALTER TABLE catalog_items DROP CONSTRAINT IF EXISTS catalog_items_currency_check;
UPDATE catalog_items SET currency = 'marks' WHERE currency <> 'marks';
ALTER TABLE catalog_items
  ADD CONSTRAINT catalog_items_currency_check
  CHECK (currency IN ('marks', 'yuanzi', 'tongbao'));

INSERT INTO ll_schema_migrations(version) VALUES ('0015_marks_economy')
  ON CONFLICT (version) DO NOTHING;
