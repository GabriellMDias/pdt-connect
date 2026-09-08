CREATE TYPE "DisplayLinkStatus" AS ENUM ('PENDING', 'LINKED');

CREATE TABLE "Display" (
  "id" UUID NOT NULL,
  "name" TEXT,
  "deviceIdentifier" UUID NOT NULL,
  "status" "DisplayLinkStatus" NOT NULL DEFAULT 'PENDING',
  "pairingCodeHash" TEXT,
  "pairingCodeExpiresAt" TIMESTAMP(3),
  "pairingSecretHash" TEXT,
  "pairingSessionExpiresAt" TIMESTAMP(3),
  "credentialHash" TEXT,
  "credentialVersion" INTEGER NOT NULL DEFAULT 1,
  "credentialIssuedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "linkedAt" TIMESTAMP(3),
  "lastSeenAt" TIMESTAMP(3),
  "linkedByUserId" INTEGER,
  CONSTRAINT "Display_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Display_deviceIdentifier_key" ON "Display"("deviceIdentifier");
CREATE UNIQUE INDEX "Display_pairingCodeHash_key" ON "Display"("pairingCodeHash");
CREATE UNIQUE INDEX "Display_credentialHash_key" ON "Display"("credentialHash");
CREATE INDEX "Display_status_createdAt_idx" ON "Display"("status", "createdAt");
CREATE INDEX "Display_lastSeenAt_idx" ON "Display"("lastSeenAt");

ALTER TABLE "Display" ADD CONSTRAINT "Display_linkedByUserId_fkey"
  FOREIGN KEY ("linkedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "Permission" ("code", "label", "useStorePermission")
VALUES
  ('displays:consultar', 'Consultar Displays', false),
  ('displays:vincular', 'Vincular Displays', false)
ON CONFLICT ("code") DO UPDATE SET
  "label" = EXCLUDED."label",
  "useStorePermission" = EXCLUDED."useStorePermission";
