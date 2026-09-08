ALTER TABLE "Display"
  ADD COLUMN "storeId" INTEGER;

CREATE INDEX "Display_storeId_idx"
  ON "Display"("storeId");

ALTER TABLE "Display" ADD CONSTRAINT "Display_storeId_fkey"
  FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE;
