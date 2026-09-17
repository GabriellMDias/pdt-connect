-- Separate the logical/configurable Display from the physical Android device.
-- Existing Display ids remain unchanged so every configuration and assignment
-- keeps pointing to the same logical Display.
CREATE TABLE "DisplayDevice" (
  "id" UUID NOT NULL,
  "deviceIdentifier" UUID NOT NULL,
  "status" "DisplayLinkStatus" NOT NULL DEFAULT 'PENDING',
  "pairingCodeHash" TEXT,
  "pairingCodeExpiresAt" TIMESTAMP(3),
  "pairingSecretHash" TEXT,
  "pairingSessionExpiresAt" TIMESTAMP(3),
  "credentialHash" TEXT,
  "credentialVersion" INTEGER NOT NULL DEFAULT 1,
  "credentialIssuedAt" TIMESTAMP(3),
  "displayId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "linkedAt" TIMESTAMP(3),
  "lastSeenAt" TIMESTAMP(3),
  "linkedByUserId" INTEGER,
  "unlinkedAt" TIMESTAMP(3),
  "unlinkedByUserId" INTEGER,
  CONSTRAINT "DisplayDevice_pkey" PRIMARY KEY ("id")
);

-- A legacy row represented both objects. Reuse its UUID for the migrated
-- physical device and link it back to the unchanged logical Display.
INSERT INTO "DisplayDevice" (
  "id", "deviceIdentifier", "status", "pairingCodeHash",
  "pairingCodeExpiresAt", "pairingSecretHash", "pairingSessionExpiresAt",
  "credentialHash", "credentialVersion", "credentialIssuedAt", "displayId",
  "createdAt", "updatedAt", "linkedAt", "lastSeenAt", "linkedByUserId",
  "unlinkedAt", "unlinkedByUserId"
)
SELECT
  "id", "deviceIdentifier", "status", "pairingCodeHash",
  "pairingCodeExpiresAt", "pairingSecretHash", "pairingSessionExpiresAt",
  "credentialHash", "credentialVersion", "credentialIssuedAt",
  CASE WHEN "status" = 'LINKED' THEN "id" ELSE NULL END,
  "createdAt", "updatedAt", "linkedAt", "lastSeenAt", "linkedByUserId",
  "unlinkedAt", "unlinkedByUserId"
FROM "Display";

-- A PENDING row without a name was only the transient placeholder created by
-- the legacy TV-first flow. Its physical session now lives in DisplayDevice;
-- do not expose a ghost logical Display in the new Web list.
DELETE FROM "Display" d
WHERE d."status" = 'PENDING'
  AND NULLIF(BTRIM(d."name"), '') IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "DisplayMediaPlaylistAssignment" a WHERE a."displayId" = d."id"
  )
  AND NOT EXISTS (
    SELECT 1 FROM "DisplayProductListingAssignment" a WHERE a."displayId" = d."id"
  );

-- Existing linked and unlinked administrative Displays keep their UUIDs and
-- all configuration/content associations.
UPDATE "Display"
SET "name" = COALESCE(NULLIF(BTRIM("name"), ''), 'Display sem nome');
ALTER TABLE "Display" ALTER COLUMN "name" SET NOT NULL;

ALTER TABLE "DisplayTelemetry"
  DROP CONSTRAINT "DisplayTelemetry_displayId_fkey";
ALTER TABLE "DisplayTelemetry" RENAME COLUMN "displayId" TO "deviceId";

ALTER TABLE "Display"
  DROP CONSTRAINT IF EXISTS "Display_linkedByUserId_fkey",
  DROP CONSTRAINT IF EXISTS "Display_unlinkedByUserId_fkey";
DROP INDEX IF EXISTS "Display_deviceIdentifier_key";
DROP INDEX IF EXISTS "Display_pairingCodeHash_key";
DROP INDEX IF EXISTS "Display_credentialHash_key";
DROP INDEX IF EXISTS "Display_status_createdAt_idx";
DROP INDEX IF EXISTS "Display_lastSeenAt_idx";

ALTER TABLE "Display"
  DROP COLUMN "deviceIdentifier",
  DROP COLUMN "status",
  DROP COLUMN "pairingCodeHash",
  DROP COLUMN "pairingCodeExpiresAt",
  DROP COLUMN "pairingSecretHash",
  DROP COLUMN "pairingSessionExpiresAt",
  DROP COLUMN "credentialHash",
  DROP COLUMN "credentialVersion",
  DROP COLUMN "credentialIssuedAt",
  DROP COLUMN "linkedAt",
  DROP COLUMN "lastSeenAt",
  DROP COLUMN "linkedByUserId",
  DROP COLUMN "unlinkedAt",
  DROP COLUMN "unlinkedByUserId";

CREATE UNIQUE INDEX "DisplayDevice_deviceIdentifier_key"
  ON "DisplayDevice"("deviceIdentifier");
CREATE UNIQUE INDEX "DisplayDevice_pairingCodeHash_key"
  ON "DisplayDevice"("pairingCodeHash");
CREATE UNIQUE INDEX "DisplayDevice_credentialHash_key"
  ON "DisplayDevice"("credentialHash");
CREATE UNIQUE INDEX "DisplayDevice_displayId_key"
  ON "DisplayDevice"("displayId");
CREATE INDEX "DisplayDevice_status_createdAt_idx"
  ON "DisplayDevice"("status", "createdAt");
CREATE INDEX "DisplayDevice_lastSeenAt_idx"
  ON "DisplayDevice"("lastSeenAt");
CREATE INDEX "Display_createdAt_idx" ON "Display"("createdAt");

ALTER TABLE "DisplayDevice" ADD CONSTRAINT "DisplayDevice_displayId_fkey"
  FOREIGN KEY ("displayId") REFERENCES "Display"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DisplayDevice" ADD CONSTRAINT "DisplayDevice_linkedByUserId_fkey"
  FOREIGN KEY ("linkedByUserId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DisplayDevice" ADD CONSTRAINT "DisplayDevice_unlinkedByUserId_fkey"
  FOREIGN KEY ("unlinkedByUserId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DisplayTelemetry" ADD CONSTRAINT "DisplayTelemetry_deviceId_fkey"
  FOREIGN KEY ("deviceId") REFERENCES "DisplayDevice"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
