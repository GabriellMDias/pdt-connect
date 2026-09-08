CREATE TYPE "DisplayUpdaterState" AS ENUM ('IDLE', 'AVAILABLE', 'DOWNLOADING', 'READY', 'ERROR');

ALTER TABLE "DisplayTelemetry"
  ADD COLUMN "updateAvailable" BOOLEAN,
  ADD COLUMN "availableAppVersion" TEXT,
  ADD COLUMN "availableAppBuild" INTEGER,
  ADD COLUMN "updaterState" "DisplayUpdaterState",
  ADD COLUMN "updaterLastError" TEXT;
