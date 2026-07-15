-- Device-scoped credentials live in the auxiliary PostgreSQL database.
ALTER TABLE "User"
  ADD COLUMN "mobileEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "credentialVersion" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "credentialUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

INSERT INTO "Permission" ("code", "label", "useStorePermission")
VALUES ('mobile:provisionarDispositivo', 'Provisionar dispositivos mobile', true)
ON CONFLICT ("code") DO UPDATE SET
  "label" = EXCLUDED."label",
  "useStorePermission" = EXCLUDED."useStorePermission";

CREATE TYPE "MobileDeviceStatus" AS ENUM ('ACTIVE', 'REVOKED', 'BLOCKED');

CREATE TABLE "MobileDevice" (
  "id" UUID NOT NULL,
  "installationId" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "platform" TEXT NOT NULL,
  "appVersion" TEXT,
  "deviceModel" TEXT,
  "status" "MobileDeviceStatus" NOT NULL DEFAULT 'ACTIVE',
  "provisionedByUserId" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "lastSeenAt" TIMESTAMP(3),
  "lastSyncAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "tokenVersion" INTEGER NOT NULL DEFAULT 1,
  "authorizationRevision" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "MobileDevice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MobileDeviceStore" (
  "deviceId" UUID NOT NULL,
  "storeId" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MobileDeviceStore_pkey" PRIMARY KEY ("deviceId", "storeId")
);

CREATE TABLE "MobileDeviceRefreshToken" (
  "id" UUID NOT NULL,
  "deviceId" UUID NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "familyId" UUID NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "rotatedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "reusedAt" TIMESTAMP(3),
  "replacedByTokenId" UUID,
  CONSTRAINT "MobileDeviceRefreshToken_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MobileDeviceAuditEvent" (
  "id" UUID NOT NULL,
  "deviceId" UUID NOT NULL,
  "actorUserId" INTEGER,
  "eventType" TEXT NOT NULL,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MobileDeviceAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MobileDevice_installationId_key" ON "MobileDevice"("installationId");
CREATE INDEX "MobileDevice_status_updatedAt_idx" ON "MobileDevice"("status", "updatedAt");
CREATE INDEX "MobileDeviceStore_storeId_idx" ON "MobileDeviceStore"("storeId");
CREATE UNIQUE INDEX "MobileDeviceRefreshToken_tokenHash_key" ON "MobileDeviceRefreshToken"("tokenHash");
CREATE INDEX "MobileDeviceRefreshToken_deviceId_expiresAt_idx" ON "MobileDeviceRefreshToken"("deviceId", "expiresAt");
CREATE INDEX "MobileDeviceRefreshToken_familyId_idx" ON "MobileDeviceRefreshToken"("familyId");
CREATE INDEX "MobileDeviceAuditEvent_deviceId_createdAt_idx" ON "MobileDeviceAuditEvent"("deviceId", "createdAt");
CREATE INDEX "MobileDeviceAuditEvent_eventType_createdAt_idx" ON "MobileDeviceAuditEvent"("eventType", "createdAt");

ALTER TABLE "MobileDevice" ADD CONSTRAINT "MobileDevice_provisionedByUserId_fkey"
  FOREIGN KEY ("provisionedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MobileDeviceStore" ADD CONSTRAINT "MobileDeviceStore_deviceId_fkey"
  FOREIGN KEY ("deviceId") REFERENCES "MobileDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MobileDeviceStore" ADD CONSTRAINT "MobileDeviceStore_storeId_fkey"
  FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MobileDeviceRefreshToken" ADD CONSTRAINT "MobileDeviceRefreshToken_deviceId_fkey"
  FOREIGN KEY ("deviceId") REFERENCES "MobileDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MobileDeviceAuditEvent" ADD CONSTRAINT "MobileDeviceAuditEvent_deviceId_fkey"
  FOREIGN KEY ("deviceId") REFERENCES "MobileDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MobileDeviceAuditEvent" ADD CONSTRAINT "MobileDeviceAuditEvent_actorUserId_fkey"
  FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
