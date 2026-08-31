-- Enforce the new project-wide Tuya device namespace before removing connection data.
-- This fails without changing existing rows if duplicate Tuya device ids exist.
CREATE UNIQUE INDEX "meter_devices_provider_device_id_key" ON "meter_devices"("provider_device_id");

DROP INDEX "meter_devices_connection_id_provider_device_id_key";
ALTER TABLE "meter_devices" DROP CONSTRAINT "meter_devices_connection_id_fkey";
ALTER TABLE "meter_devices" DROP COLUMN "connection_id";

DROP TABLE "cloud_connections";
DROP TYPE "Provider";
