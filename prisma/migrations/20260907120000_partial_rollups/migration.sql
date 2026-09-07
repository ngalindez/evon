DROP INDEX "billing_periods_building_id_year_month_key";

CREATE UNIQUE INDEX "billing_periods_building_id_period_start_period_end_key"
ON "billing_periods" ("building_id", "period_start", "period_end");

CREATE INDEX "billing_periods_building_id_year_month_idx"
ON "billing_periods" ("building_id", "year", "month");

CREATE UNIQUE INDEX "billing_periods_one_pending_per_month"
ON "billing_periods" ("building_id", "year", "month")
WHERE "status" = 'pending_review';
