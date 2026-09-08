ALTER TABLE "DisplayTelemetry"
  ADD COLUMN "configuredProductsRevision" CHAR(64),
  ADD COLUMN "activeProductsRevision" CHAR(64),
  ADD COLUMN "localProductListingCount" INTEGER,
  ADD COLUMN "localProductCount" INTEGER,
  ADD COLUMN "localProductImageCount" INTEGER,
  ADD COLUMN "localProductImageBytes" BIGINT,
  ADD COLUMN "pendingProductImageCount" INTEGER,
  ADD COLUMN "pendingProductImageBytes" BIGINT,
  ADD COLUMN "lastProductSyncAt" TIMESTAMP(3),
  ADD COLUMN "lastProductErrorCode" TEXT,
  ADD COLUMN "lastProductErrorMessage" TEXT,
  ADD COLUMN "lastProductErrorAt" TIMESTAMP(3);
