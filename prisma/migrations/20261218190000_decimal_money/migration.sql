BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "products" WHERE "costPrice"::text::numeric != round("costPrice"::text::numeric, 2) OR "salePrice"::text::numeric != round("salePrice"::text::numeric, 2)
    UNION ALL SELECT 1 FROM "customers" WHERE "creditBalance"::text::numeric != round("creditBalance"::text::numeric, 2) OR "creditLimit"::text::numeric != round("creditLimit"::text::numeric, 2)
    UNION ALL SELECT 1 FROM "sales" WHERE "totalAmount"::text::numeric != round("totalAmount"::text::numeric, 2) OR "paidAmount"::text::numeric != round("paidAmount"::text::numeric, 2)
    UNION ALL SELECT 1 FROM "sale_items" WHERE "unitPrice"::text::numeric != round("unitPrice"::text::numeric, 2) OR "subtotal"::text::numeric != round("subtotal"::text::numeric, 2)
    UNION ALL SELECT 1 FROM "payments" WHERE "amount"::text::numeric != round("amount"::text::numeric, 2)
  ) THEN
    RAISE EXCEPTION 'Hay importes con más de dos decimales; concílielos antes de migrar';
  END IF;
END $$;

ALTER TABLE "products"
  ALTER COLUMN "costPrice" TYPE DECIMAL(65,2) USING "costPrice"::text::numeric,
  ALTER COLUMN "salePrice" TYPE DECIMAL(65,2) USING "salePrice"::text::numeric;
ALTER TABLE "customers"
  ALTER COLUMN "creditBalance" TYPE DECIMAL(65,2) USING "creditBalance"::text::numeric,
  ALTER COLUMN "creditLimit" TYPE DECIMAL(65,2) USING "creditLimit"::text::numeric;
ALTER TABLE "sales"
  ALTER COLUMN "totalAmount" TYPE DECIMAL(65,2) USING "totalAmount"::text::numeric,
  ALTER COLUMN "paidAmount" TYPE DECIMAL(65,2) USING "paidAmount"::text::numeric;
ALTER TABLE "sale_items"
  ALTER COLUMN "unitPrice" TYPE DECIMAL(65,2) USING "unitPrice"::text::numeric,
  ALTER COLUMN "subtotal" TYPE DECIMAL(65,2) USING "subtotal"::text::numeric;
ALTER TABLE "payments"
  ALTER COLUMN "amount" TYPE DECIMAL(65,2) USING "amount"::text::numeric;

COMMIT;
