CREATE TYPE "DataDictionarySource" AS ENUM ('VRMASTER', 'PDT_CONNECT');
CREATE TYPE "DataDictionaryObjectType" AS ENUM ('TABLE', 'VIEW');
CREATE TYPE "DataDictionaryLogicalType" AS ENUM (
  'TEXT',
  'INTEGER',
  'DECIMAL',
  'BOOLEAN',
  'DATE',
  'DATETIME',
  'TIME',
  'UUID',
  'MONEY',
  'PERCENT',
  'JSON'
);
CREATE TYPE "DataDictionaryRelationType" AS ENUM (
  'ONE_TO_ONE',
  'ONE_TO_MANY',
  'MANY_TO_ONE',
  'MANY_TO_MANY'
);

CREATE TABLE "DataDictionaryEntity" (
  "id" SERIAL NOT NULL,
  "source" "DataDictionarySource" NOT NULL,
  "schemaName" TEXT NOT NULL,
  "objectName" TEXT NOT NULL,
  "objectType" "DataDictionaryObjectType" NOT NULL,
  "label" TEXT NOT NULL,
  "description" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DataDictionaryEntity_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DataDictionaryField" (
  "id" SERIAL NOT NULL,
  "entityId" INTEGER NOT NULL,
  "columnName" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "description" TEXT,
  "databaseType" TEXT NOT NULL,
  "logicalType" "DataDictionaryLogicalType" NOT NULL,
  "nullable" BOOLEAN NOT NULL,
  "primaryKey" BOOLEAN NOT NULL DEFAULT false,
  "visible" BOOLEAN NOT NULL DEFAULT true,
  "searchable" BOOLEAN NOT NULL DEFAULT false,
  "filterable" BOOLEAN NOT NULL DEFAULT true,
  "sortable" BOOLEAN NOT NULL DEFAULT true,
  "defaultFormat" TEXT,
  "displayOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DataDictionaryField_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DataDictionaryRelation" (
  "id" SERIAL NOT NULL,
  "name" TEXT NOT NULL,
  "sourceEntityId" INTEGER NOT NULL,
  "sourceFieldId" INTEGER NOT NULL,
  "targetEntityId" INTEGER NOT NULL,
  "targetFieldId" INTEGER NOT NULL,
  "relationType" "DataDictionaryRelationType" NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "DataDictionaryRelation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DataDictionaryEntity_source_schemaName_objectName_key"
  ON "DataDictionaryEntity"("source", "schemaName", "objectName");
CREATE INDEX "DataDictionaryEntity_source_active_idx"
  ON "DataDictionaryEntity"("source", "active");
CREATE INDEX "DataDictionaryEntity_label_idx"
  ON "DataDictionaryEntity"("label");

CREATE UNIQUE INDEX "DataDictionaryField_entityId_columnName_key"
  ON "DataDictionaryField"("entityId", "columnName");
CREATE INDEX "DataDictionaryField_entityId_displayOrder_idx"
  ON "DataDictionaryField"("entityId", "displayOrder");

CREATE UNIQUE INDEX "DataDictionaryRelation_sourceEntityId_name_key"
  ON "DataDictionaryRelation"("sourceEntityId", "name");
CREATE INDEX "DataDictionaryRelation_sourceEntityId_active_idx"
  ON "DataDictionaryRelation"("sourceEntityId", "active");
CREATE INDEX "DataDictionaryRelation_targetEntityId_active_idx"
  ON "DataDictionaryRelation"("targetEntityId", "active");
CREATE INDEX "DataDictionaryRelation_sourceFieldId_idx"
  ON "DataDictionaryRelation"("sourceFieldId");
CREATE INDEX "DataDictionaryRelation_targetFieldId_idx"
  ON "DataDictionaryRelation"("targetFieldId");

ALTER TABLE "DataDictionaryField"
  ADD CONSTRAINT "DataDictionaryField_entityId_fkey"
  FOREIGN KEY ("entityId") REFERENCES "DataDictionaryEntity"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DataDictionaryRelation"
  ADD CONSTRAINT "DataDictionaryRelation_sourceEntityId_fkey"
  FOREIGN KEY ("sourceEntityId") REFERENCES "DataDictionaryEntity"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DataDictionaryRelation"
  ADD CONSTRAINT "DataDictionaryRelation_sourceFieldId_fkey"
  FOREIGN KEY ("sourceFieldId") REFERENCES "DataDictionaryField"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DataDictionaryRelation"
  ADD CONSTRAINT "DataDictionaryRelation_targetEntityId_fkey"
  FOREIGN KEY ("targetEntityId") REFERENCES "DataDictionaryEntity"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DataDictionaryRelation"
  ADD CONSTRAINT "DataDictionaryRelation_targetFieldId_fkey"
  FOREIGN KEY ("targetFieldId") REFERENCES "DataDictionaryField"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "Permission" ("code", "label", "useStorePermission")
VALUES
  ('data-dictionary:consultar', 'Consultar Dicionário de Dados', false),
  ('data-dictionary:manter', 'Manter Dicionário de Dados', false)
ON CONFLICT ("code") DO UPDATE SET
  "label" = EXCLUDED."label",
  "useStorePermission" = EXCLUDED."useStorePermission";
