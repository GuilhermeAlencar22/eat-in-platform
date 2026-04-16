-- Make menuItemId nullable on order_items so menu items can be deleted
-- without breaking order history

-- Drop the existing FK constraint
ALTER TABLE "order_items" DROP CONSTRAINT "order_items_menuItemId_fkey";

-- Make the column nullable
ALTER TABLE "order_items" ALTER COLUMN "menuItemId" DROP NOT NULL;

-- Re-add FK with ON DELETE SET NULL
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_menuItemId_fkey"
  FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
