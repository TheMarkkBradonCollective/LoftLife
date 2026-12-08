-- 0018 Two-currency revival: YUANZI (banknotes) and TONGBAO (coins).
--
-- LoftLife's economy has two physical currencies again. MARKS is retired from
-- active use but is NOT deleted and no balance is silently destroyed:
--
--   * ll_wallets keeps the frozen `marks` and `cash` columns for audit. They are
--     never read as a spendable balance and no new row may credit them.
--   * Migration 0015 converted every pre-MARKS balance 1:1 into MARKS and wrote
--     one ledger row per legacy currency (`reason='currency_migrate'`, ref =
--     the original currency). This migration reverses exactly those recorded
--     conversions, at the same 1:1 factor 0015 recorded, and only up to the
--     marks the account still holds. No value is created: the reversal debits
--     the frozen MARKS balance by the amount it credits. Every reversal is an
--     append-only ledger row under `reason='currency_restore'`.
--   * Cubits were also folded into MARKS by 0015. Cubits are not one of the two
--     active currencies, so cubit amounts stay frozen in MARKS pending a product
--     decision (docs/ECONOMY.md, "Decisions requiring approval"). Nothing is
--     converted for them here.
--   * Bank accounts hold both currencies in their own columns. The historical
--     `balance` column is retained and frozen.
--   * The catalogue keeps its numbers; only the unit is resolved by the shared
--     denomination policy (`shared/finance.mjs`). Nothing is repriced here.
--
-- This migration is additive and idempotent. IDs and idempotency keys make a
-- re-run a no-op. Rollback: the restored rows are ordinary ledger entries; a
-- compensating `currency_restore` reversal can be written, but the historical
-- rows are never edited or deleted.

-- ------------------------------------------------- bank: two currencies ----
ALTER TABLE ll_bank_accounts
  ADD COLUMN IF NOT EXISTS yuanzi_balance BIGINT NOT NULL DEFAULT 0 CHECK (yuanzi_balance >= 0);
ALTER TABLE ll_bank_accounts
  ADD COLUMN IF NOT EXISTS tongbao_balance BIGINT NOT NULL DEFAULT 0 CHECK (tongbao_balance >= 0);

-- Payments and transfers now record which currency moved. Legacy rows keep
-- 'marks' so the history stays readable.
ALTER TABLE ll_bank_payments DROP CONSTRAINT IF EXISTS ll_bank_payments_currency_check;
ALTER TABLE ll_bank_payments
  ADD CONSTRAINT ll_bank_payments_currency_check
  CHECK (currency IN ('yuanzi', 'tongbao', 'marks', 'cubits'));

-- Promotional grants can be paid in either currency.
ALTER TABLE ll_promo_grants ADD COLUMN IF NOT EXISTS currency TEXT;
ALTER TABLE ll_promo_grants DROP CONSTRAINT IF EXISTS ll_promo_grants_kind_check;
ALTER TABLE ll_promo_grants
  ADD CONSTRAINT ll_promo_grants_kind_check
  CHECK (kind IN ('marks', 'currency', 'item'));

-- -------------------------------------------- reverse the 0015 fold --------
-- One restore row per legacy currency, in a stable order, capped by the marks
-- the wallet still holds. The running window sum stops as soon as the current
-- MARKS balance is exhausted, so a player who already spent the converted
-- money does not receive a second helping. The whole block runs once per
-- database (guarded by the schema-migration marker), so a re-run is a no-op.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM ll_schema_migrations WHERE version = '0018_two_currency_revival') THEN
    RETURN;
  END IF;

  WITH recorded AS (
    SELECT
      l.user_id,
      l.ref AS currency,
      SUM(l.delta)::bigint AS amount
    FROM ll_ledger l
    WHERE l.reason = 'currency_migrate'
      AND l.status = 'completed'
      AND l.ref IN ('yuanzi', 'tongbao')
      AND l.delta > 0
      AND NOT EXISTS (
        SELECT 1 FROM ll_ledger r
        WHERE r.idempotency_key = 'restore:' || l.user_id || ':' || l.ref
      )
    GROUP BY l.user_id, l.ref
  ), ordered AS (
    SELECT
      r.user_id,
      r.currency,
      r.amount,
      COALESCE(w.marks, 0) AS marks_balance,
      SUM(r.amount) OVER (
        PARTITION BY r.user_id
        ORDER BY CASE r.currency WHEN 'yuanzi' THEN 1 ELSE 2 END
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
      ) AS running
    FROM recorded r
    JOIN ll_wallets w ON w.user_id = r.user_id
  ), planned AS (
    SELECT
      user_id,
      currency,
      GREATEST(0, LEAST(amount, marks_balance - (running - amount)))::bigint AS restore
    FROM ordered
  )
  INSERT INTO ll_ledger
    (id, user_id, currency, account, delta, balance_after, reason, ref, idempotency_key, status, created_at)
  SELECT
    'led_restore_' || substr(md5(p.user_id || p.currency), 1, 20),
    p.user_id,
    p.currency,
    'wallet',
    p.restore,
    CASE p.currency
      WHEN 'yuanzi' THEN COALESCE(w.yuanzi, 0) + p.restore
      ELSE COALESCE(w.tongbao, 0) + p.restore
    END,
    'currency_restore',
    p.currency,
    'restore:' || p.user_id || ':' || p.currency,
    'completed',
    (extract(epoch FROM now()) * 1000)::bigint
  FROM planned p
  JOIN ll_wallets w ON w.user_id = p.user_id
  WHERE p.restore > 0;

  UPDATE ll_wallets w
  SET
    yuanzi = w.yuanzi + COALESCE((
      SELECT SUM(l.delta) FROM ll_ledger l
      WHERE l.user_id = w.user_id AND l.reason = 'currency_restore' AND l.currency = 'yuanzi'
    ), 0),
    tongbao = w.tongbao + COALESCE((
      SELECT SUM(l.delta) FROM ll_ledger l
      WHERE l.user_id = w.user_id AND l.reason = 'currency_restore' AND l.currency = 'tongbao'
    ), 0),
    marks = GREATEST(0, w.marks - COALESCE((
      SELECT SUM(l.delta) FROM ll_ledger l
      WHERE l.user_id = w.user_id AND l.reason = 'currency_restore'
    ), 0))
  WHERE EXISTS (
    SELECT 1 FROM ll_ledger l
    WHERE l.user_id = w.user_id AND l.reason = 'currency_restore'
  );
END $$;

-- ------------------------------------------------------------ catalogue ----
-- A catalogue row's number is its list price. The unit is no longer MARKS:
-- prices are quoted in an active currency by the shared denomination policy.
-- The CHECK accepts the historical tag too so older rows stay valid.
ALTER TABLE catalog_items DROP CONSTRAINT IF EXISTS catalog_items_currency_check;
UPDATE catalog_items SET currency = 'yuanzi' WHERE currency = 'marks';
ALTER TABLE catalog_items
  ADD CONSTRAINT catalog_items_currency_check
  CHECK (currency IN ('yuanzi', 'tongbao', 'marks'));

INSERT INTO ll_schema_migrations(version) VALUES ('0018_two_currency_revival')
  ON CONFLICT (version) DO NOTHING;
