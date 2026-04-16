-- CreateEnum
CREATE TYPE "TableStatus" AS ENUM ('FREE', 'OCCUPIED', 'BILL_REQUESTED');

-- AlterTable
ALTER TABLE "tables" ADD COLUMN "tableStatus" "TableStatus" NOT NULL DEFAULT 'FREE';

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "billRequested" BOOLEAN NOT NULL DEFAULT false;
