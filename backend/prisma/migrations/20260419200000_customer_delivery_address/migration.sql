ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "deliveryStreet" TEXT;
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "deliveryNumber" TEXT;
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "deliveryComplement" TEXT;
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "deliveryZipCode" TEXT;
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "deliveryReference" TEXT;
