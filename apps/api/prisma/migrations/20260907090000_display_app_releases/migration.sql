CREATE TYPE "AppReleaseProduct" AS ENUM ('PDT_MOBILE', 'PDT_DISPLAY');

ALTER TABLE "MobileAppRelease"
  ADD COLUMN "product" "AppReleaseProduct" NOT NULL DEFAULT 'PDT_MOBILE';

DROP INDEX "MobileAppRelease_platform_buildNumber_key";
DROP INDEX "MobileAppRelease_platform_isLatest_publishedAt_idx";
DROP INDEX "MobileAppRelease_platform_isPublished_createdAt_idx";

CREATE UNIQUE INDEX "MobileAppRelease_product_platform_buildNumber_key"
  ON "MobileAppRelease"("product", "platform", "buildNumber");

CREATE INDEX "MobileAppRelease_product_platform_isLatest_publishedAt_idx"
  ON "MobileAppRelease"("product", "platform", "isLatest", "publishedAt" DESC);

CREATE INDEX "MobileAppRelease_product_platform_isPublished_createdAt_idx"
  ON "MobileAppRelease"("product", "platform", "isPublished", "createdAt" DESC);
