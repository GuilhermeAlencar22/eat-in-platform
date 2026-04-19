-- CreateEnum
CREATE TYPE "WaiterCallType" AS ENUM ('GENERAL', 'BILL', 'HELP');

-- AlterEnum (add new values to WaiterCallStatus)
ALTER TYPE "WaiterCallStatus" ADD VALUE IF NOT EXISTS 'IN_PROGRESS';
ALTER TYPE "WaiterCallStatus" ADD VALUE IF NOT EXISTS 'RESOLVED';
ALTER TYPE "WaiterCallStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

-- Make orderId nullable on WaiterCall
ALTER TABLE "waiter_calls" ALTER COLUMN "orderId" DROP NOT NULL;

-- Add type column to WaiterCall
ALTER TABLE "waiter_calls" ADD COLUMN IF NOT EXISTS "type" "WaiterCallType" NOT NULL DEFAULT 'GENERAL';
