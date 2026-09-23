ALTER TABLE "DataDictionaryEntity"
  ADD COLUMN "isPresent" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "prismaModel" TEXT,
  ADD COLUMN "schemaMetadata" JSONB;

ALTER TABLE "DataDictionaryField"
  ADD COLUMN "isPresent" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "sensitive" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "prismaField" TEXT,
  ADD COLUMN "schemaMetadata" JSONB;

ALTER TABLE "DataDictionaryRelation"
  ADD COLUMN "isPresent" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "origin" TEXT NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "physicalKey" TEXT,
  ADD COLUMN "fieldPairs" JSONB;

CREATE UNIQUE INDEX "DataDictionaryRelation_sourceEntityId_physicalKey_key"
  ON "DataDictionaryRelation"("sourceEntityId", "physicalKey");
