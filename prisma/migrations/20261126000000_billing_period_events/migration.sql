CREATE TYPE "PeriodEventKind" AS ENUM ('approved', 'unapproved', 'csv_downloaded', 'pdf_downloaded');
CREATE TABLE "billing_period_events" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "period_id" TEXT NOT NULL REFERENCES "billing_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" "PeriodEventKind" NOT NULL,
  "unit_id" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "billing_period_events_period_id_idx" ON "billing_period_events"("period_id");
