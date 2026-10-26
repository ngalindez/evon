CREATE TABLE "login_attempts" (
  "key" TEXT NOT NULL PRIMARY KEY,
  "attempts" INTEGER NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL
);
CREATE INDEX "login_attempts_expires_at_idx" ON "login_attempts"("expires_at");
CREATE TABLE "meter_device_registrations" (
  "provider_device_id" TEXT NOT NULL PRIMARY KEY,
  "building_admin_id" TEXT NOT NULL REFERENCES "building_admins"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "meter_device_registrations_building_admin_id_idx" ON "meter_device_registrations"("building_admin_id");
INSERT INTO "meter_device_registrations" ("provider_device_id", "building_admin_id")
SELECT d."provider_device_id", b."building_admin_id"
FROM "meter_devices" d
JOIN "units" u ON u."id" = d."unit_id"
JOIN "buildings" b ON b."id" = u."building_id";
