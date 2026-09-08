CREATE TABLE "DisplayProductListingAssignment" (
    "id" UUID NOT NULL,
    "displayId" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DisplayProductListingAssignment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DisplayProductListingAssignment_displayId_listingId_key"
ON "DisplayProductListingAssignment"("displayId", "listingId");

CREATE UNIQUE INDEX "DisplayProductListingAssignment_displayId_position_key"
ON "DisplayProductListingAssignment"("displayId", "position");

CREATE INDEX "DisplayProductListingAssignment_listingId_idx"
ON "DisplayProductListingAssignment"("listingId");

CREATE INDEX "DisplayProductListingAssignment_displayId_active_idx"
ON "DisplayProductListingAssignment"("displayId", "active");

ALTER TABLE "DisplayProductListingAssignment"
ADD CONSTRAINT "DisplayProductListingAssignment_displayId_fkey"
FOREIGN KEY ("displayId") REFERENCES "Display"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DisplayProductListingAssignment"
ADD CONSTRAINT "DisplayProductListingAssignment_listingId_fkey"
FOREIGN KEY ("listingId") REFERENCES "DisplayProductListing"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
