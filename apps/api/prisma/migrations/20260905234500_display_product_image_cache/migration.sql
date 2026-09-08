CREATE TABLE "DisplayProductImageCache" (
    "id" UUID NOT NULL,
    "storeId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "ean" VARCHAR(32) NOT NULL,
    "imageHash" VARCHAR(128) NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "obtainedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastVerifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DisplayProductImageCache_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DisplayProductImageCache_productId_check" CHECK ("productId" > 0),
    CONSTRAINT "DisplayProductImageCache_ean_check" CHECK (length(btrim("ean")) > 0),
    CONSTRAINT "DisplayProductImageCache_imageHash_check" CHECK ("imageHash" ~ '^[a-f0-9]{32,128}$'),
    CONSTRAINT "DisplayProductImageCache_sizeBytes_check" CHECK ("sizeBytes" > 0)
);

CREATE UNIQUE INDEX "DisplayProductImageCache_storeId_productId_key"
ON "DisplayProductImageCache"("storeId", "productId");

CREATE INDEX "DisplayProductImageCache_imageHash_idx"
ON "DisplayProductImageCache"("imageHash");

CREATE INDEX "DisplayProductImageCache_lastVerifiedAt_idx"
ON "DisplayProductImageCache"("lastVerifiedAt");

ALTER TABLE "DisplayProductImageCache"
ADD CONSTRAINT "DisplayProductImageCache_storeId_fkey"
FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
