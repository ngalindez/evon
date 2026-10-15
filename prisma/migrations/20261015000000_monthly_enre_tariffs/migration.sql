BEGIN;
DELETE FROM "tariffs";
CREATE TYPE "TariffClassification" AS ENUM ('G1', 'G2', 'G3');
ALTER TABLE "tariffs"
  ADD COLUMN "classification" "TariffClassification" NOT NULL,
  ADD COLUMN "source_url" TEXT NOT NULL;
DROP INDEX "tariffs_distribuidora_effective_from_idx";
CREATE UNIQUE INDEX "tariffs_distribuidora_classification_effective_from_key"
  ON "tariffs"("distribuidora", "classification", "effective_from");
COMMIT;
