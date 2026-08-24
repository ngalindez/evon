ALTER TABLE "billing_lines" DROP CONSTRAINT "billing_lines_tariff_id_fkey";

ALTER TABLE "tariffs" DROP COLUMN "margin";

ALTER TABLE "meter_readings"
ADD COLUMN "daily_breakdown" JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "meter_readings"
ALTER COLUMN "daily_breakdown" DROP DEFAULT;

ALTER TABLE "billing_lines"
ADD COLUMN "pricing_breakdown" JSONB NOT NULL DEFAULT '[]'::jsonb,
DROP COLUMN "price_per_kwh",
DROP COLUMN "tariff_id";

ALTER TABLE "billing_lines"
ALTER COLUMN "pricing_breakdown" DROP DEFAULT;
