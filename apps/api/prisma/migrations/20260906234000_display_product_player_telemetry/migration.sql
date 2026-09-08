ALTER TABLE "DisplayTelemetry"
  ADD COLUMN "currentProductListingId" UUID,
  ADD COLUMN "currentProductListingTitle" TEXT,
  ADD COLUMN "currentProductPage" INTEGER,
  ADD COLUMN "currentProductTotalPages" INTEGER,
  ADD COLUMN "currentProductIds" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  ADD COLUMN "currentHighlightProductId" INTEGER,
  ADD COLUMN "currentProductPageStartedAt" TIMESTAMP(3);
