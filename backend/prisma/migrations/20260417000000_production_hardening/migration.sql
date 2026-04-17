-- ============================================================
-- Migration: production_hardening
-- Safe migration — converts Float→Decimal, adds snapshots,
-- converts orderType TEXT→ENUM, removes Payment UNIQUE,
-- adds indexes, adds soft-delete columns, adds nameSnapshot.
-- ============================================================

-- ---------------------------------------------------------
-- 1. Create OrderType enum
-- ---------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE "OrderType" AS ENUM ('TABLE', 'DELIVERY');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ---------------------------------------------------------
-- 2. Convert orders.orderType TEXT → OrderType ENUM
--    (safe: existing values 'TABLE'/'DELIVERY' match enum)
-- ---------------------------------------------------------
ALTER TABLE orders ALTER COLUMN "orderType" DROP DEFAULT;

ALTER TABLE orders
  ALTER COLUMN "orderType" TYPE "OrderType"
  USING "orderType"::"OrderType";

ALTER TABLE orders
  ALTER COLUMN "orderType" SET DEFAULT 'TABLE'::"OrderType";

-- ---------------------------------------------------------
-- 3. Remove UNIQUE constraint on payments.orderId
--    (allows multiple payments per order, e.g. partial pays)
-- ---------------------------------------------------------
DO $$ BEGIN
  ALTER TABLE payments DROP CONSTRAINT IF EXISTS "payments_orderId_key";
EXCEPTION WHEN undefined_object THEN NULL;
END $$;

-- ---------------------------------------------------------
-- 4. Convert Float → DECIMAL(10,2) on monetary columns
-- ---------------------------------------------------------

-- orders
ALTER TABLE orders
  ALTER COLUMN "total"          TYPE DECIMAL(10,2) USING ROUND("total"::numeric, 2),
  ALTER COLUMN "tip"            TYPE DECIMAL(10,2) USING ROUND("tip"::numeric, 2),
  ALTER COLUMN "cashbackEarned" TYPE DECIMAL(10,2) USING ROUND("cashbackEarned"::numeric, 2),
  ALTER COLUMN "cashbackUsed"   TYPE DECIMAL(10,2) USING ROUND("cashbackUsed"::numeric, 2);

-- order_items
ALTER TABLE order_items
  ALTER COLUMN "price" TYPE DECIMAL(10,2) USING ROUND("price"::numeric, 2);

-- payments
ALTER TABLE payments
  ALTER COLUMN "amount" TYPE DECIMAL(10,2) USING ROUND("amount"::numeric, 2);

-- payment_splits
ALTER TABLE payment_splits
  ALTER COLUMN "amount" TYPE DECIMAL(10,2) USING ROUND("amount"::numeric, 2);

-- customers
ALTER TABLE customers
  ALTER COLUMN "cashback" TYPE DECIMAL(10,2) USING ROUND("cashback"::numeric, 2);

-- menu_items
ALTER TABLE menu_items
  ALTER COLUMN "price" TYPE DECIMAL(10,2) USING ROUND("price"::numeric, 2);

-- restaurants.cashbackRate (fraction, e.g. 0.02) — use DECIMAL(5,4) for precision
ALTER TABLE restaurants
  ALTER COLUMN "cashbackRate" TYPE DECIMAL(5,4) USING ROUND("cashbackRate"::numeric, 4);

-- events.discountValue
ALTER TABLE events
  ALTER COLUMN "discountValue" TYPE DECIMAL(10,2) USING ROUND("discountValue"::numeric, 2);

-- ---------------------------------------------------------
-- 5. Add nameSnapshot and priceSnapshot to order_items
--    (backfill from menuItem if available, else use stored price)
-- ---------------------------------------------------------
ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS "nameSnapshot"  TEXT,
  ADD COLUMN IF NOT EXISTS "priceSnapshot" DECIMAL(10,2);

-- Backfill from linked menu items
UPDATE order_items oi
SET
  "nameSnapshot"  = COALESCE(mi.name, 'Item removido'),
  "priceSnapshot" = COALESCE(mi.price::DECIMAL(10,2), oi.price)
FROM menu_items mi
WHERE oi."menuItemId" = mi.id;

-- Fill rows where menuItem was already null (deleted items)
UPDATE order_items
SET
  "nameSnapshot"  = COALESCE("nameSnapshot", 'Item removido'),
  "priceSnapshot" = COALESCE("priceSnapshot", price)
WHERE "nameSnapshot" IS NULL OR "priceSnapshot" IS NULL;

-- Now make them NOT NULL
ALTER TABLE order_items
  ALTER COLUMN "nameSnapshot"  SET NOT NULL,
  ALTER COLUMN "priceSnapshot" SET NOT NULL;

-- ---------------------------------------------------------
-- 6. Soft-delete columns (nullable, no data loss)
-- ---------------------------------------------------------
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
ALTER TABLE staff       ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
ALTER TABLE customers   ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

-- ---------------------------------------------------------
-- 7. Performance indexes
-- ---------------------------------------------------------
CREATE INDEX IF NOT EXISTS "orders_restaurantId_status_createdAt_idx"
  ON orders ("restaurantId", "status", "createdAt");

CREATE INDEX IF NOT EXISTS "orders_tableId_idx"
  ON orders ("tableId");

CREATE INDEX IF NOT EXISTS "order_items_orderId_idx"
  ON order_items ("orderId");

CREATE INDEX IF NOT EXISTS "menu_items_categoryId_idx"
  ON menu_items ("categoryId");

CREATE INDEX IF NOT EXISTS "waiter_calls_tableId_status_idx"
  ON waiter_calls ("tableId", "status");

CREATE INDEX IF NOT EXISTS "payments_orderId_idx"
  ON payments ("orderId");

CREATE INDEX IF NOT EXISTS "tables_restaurantId_idx"
  ON tables ("restaurantId");
