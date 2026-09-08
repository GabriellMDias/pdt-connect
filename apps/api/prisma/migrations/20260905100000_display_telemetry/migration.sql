CREATE TYPE "DisplayScreenOrientation" AS ENUM ('LANDSCAPE', 'PORTRAIT', 'SQUARE', 'UNKNOWN');

CREATE TABLE "DisplayTelemetry" (
    "displayId" UUID NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastHeartbeatAt" TIMESTAMP(3) NOT NULL,
    "lastConfigurationSyncAt" TIMESTAMP(3),
    "manufacturer" TEXT,
    "model" TEXT,
    "androidVersion" TEXT,
    "appVersion" TEXT,
    "appBuild" TEXT,
    "screenWidthPixels" INTEGER,
    "screenHeightPixels" INTEGER,
    "screenResolution" TEXT,
    "screenOrientation" "DisplayScreenOrientation" NOT NULL DEFAULT 'UNKNOWN',
    "storageTotalBytes" BIGINT,
    "storageAvailableBytes" BIGINT,
    "storageUsedBytes" BIGINT,
    "appStorageBytes" BIGINT,
    "imagesStorageBytes" BIGINT,
    "videosStorageBytes" BIGINT,
    "temporaryStorageBytes" BIGINT,
    "memoryTotalBytes" BIGINT,
    "memoryAvailableBytes" BIGINT,
    "lowMemory" BOOLEAN,
    "lastErrorCode" TEXT,
    "lastErrorMessage" TEXT,
    "lastErrorAt" TIMESTAMP(3),

    CONSTRAINT "DisplayTelemetry_pkey" PRIMARY KEY ("displayId")
);

CREATE INDEX "DisplayTelemetry_lastHeartbeatAt_idx" ON "DisplayTelemetry"("lastHeartbeatAt");

ALTER TABLE "DisplayTelemetry"
ADD CONSTRAINT "DisplayTelemetry_displayId_fkey"
FOREIGN KEY ("displayId") REFERENCES "Display"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
