-- Version 2.1: automatic supply orders and the minimum stock in stock entry. Only new columns with
-- defaults or NULL, so an installed pharmacy's data is kept as it is.

-- A medicine in a supplier's catalog can be ordered automatically when its stock falls to the minimum
ALTER TABLE "SupplierProduct" ADD COLUMN "autoOrder" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SupplierProduct" ADD COLUMN "orderQty" INTEGER;
ALTER TABLE "SupplierProduct" ADD CONSTRAINT "SupplierProduct_orderQty_check" CHECK ("orderQty" IS NULL OR "orderQty" > 0);

-- The minimum stock typed on a stock entry line; posting copies it to the medicine
ALTER TABLE "StockIntakeLine" ADD COLUMN "minStock" INTEGER;
ALTER TABLE "StockIntakeLine" ADD CONSTRAINT "StockIntakeLine_minStock_check" CHECK ("minStock" IS NULL OR "minStock" >= 0);
