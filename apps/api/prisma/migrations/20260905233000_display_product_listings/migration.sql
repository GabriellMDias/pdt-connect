CREATE TYPE "DisplayProductListingStatus" AS ENUM ('ACTIVE', 'INACTIVE');

CREATE TABLE "DisplayProductListing" (
    "id" UUID NOT NULL,
    "storeId" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "status" "DisplayProductListingStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DisplayProductListing_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DisplayProductListing_description_check" CHECK (length(btrim("description")) > 0)
);

CREATE TABLE "DisplayProductListingItem" (
    "listingId" UUID NOT NULL,
    "productId" INTEGER NOT NULL,
    "highlight" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "DisplayProductListingItem_pkey" PRIMARY KEY ("listingId", "productId"),
    CONSTRAINT "DisplayProductListingItem_productId_check" CHECK ("productId" > 0)
);

CREATE INDEX "DisplayProductListing_storeId_status_idx"
    ON "DisplayProductListing"("storeId", "status");
CREATE INDEX "DisplayProductListing_updatedAt_idx"
    ON "DisplayProductListing"("updatedAt");
CREATE INDEX "DisplayProductListingItem_productId_idx"
    ON "DisplayProductListingItem"("productId");

ALTER TABLE "DisplayProductListing"
    ADD CONSTRAINT "DisplayProductListing_storeId_fkey"
    FOREIGN KEY ("storeId") REFERENCES "Store"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DisplayProductListingItem"
    ADD CONSTRAINT "DisplayProductListingItem_listingId_fkey"
    FOREIGN KEY ("listingId") REFERENCES "DisplayProductListing"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "Permission" ("code", "label", "useStorePermission")
VALUES
    ('display-product-listings:consultar', 'Consultar listagens de produtos de Displays', false),
    ('display-product-listings:gerenciar', 'Gerenciar listagens de produtos de Displays', false)
ON CONFLICT ("code") DO UPDATE SET
    "label" = EXCLUDED."label",
    "useStorePermission" = EXCLUDED."useStorePermission";
