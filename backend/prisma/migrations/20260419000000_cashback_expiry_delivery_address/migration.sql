-- Add cashbackExpiryDays to restaurants
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS "cashbackExpiryDays" INTEGER;

-- Add delivery address snapshot fields to orders
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "deliveryStreet"     TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "deliveryNumber"     TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "deliveryComplement" TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "deliveryZipCode"    TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS "deliveryReference"  TEXT;
