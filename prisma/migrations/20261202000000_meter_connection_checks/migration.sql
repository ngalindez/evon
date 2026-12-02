-- CreateTable
CREATE TABLE "meter_connection_checks" (
    "id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "provider_device_id" TEXT NOT NULL,
    "checked_at" TIMESTAMPTZ NOT NULL,
    "online" BOOLEAN,

    CONSTRAINT "meter_connection_checks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "meter_connection_checks_device_id_checked_at_idx" ON "meter_connection_checks"("device_id", "checked_at");

-- AddForeignKey
ALTER TABLE "meter_connection_checks" ADD CONSTRAINT "meter_connection_checks_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "meter_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

