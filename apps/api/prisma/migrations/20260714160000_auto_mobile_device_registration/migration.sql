-- Automatic device registration remains isolated in the auxiliary PostgreSQL database.
ALTER TABLE "MobileDevice"
  ALTER COLUMN "provisionedByUserId" DROP NOT NULL,
  ADD COLUMN "registrationKeyHash" TEXT,
  ADD COLUMN "registrationSource" TEXT NOT NULL DEFAULT 'user';

CREATE INDEX "MobileDevice_registrationSource_status_idx"
  ON "MobileDevice"("registrationSource", "status");
