CREATE TYPE "ReportVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'RETIRED');

CREATE TABLE "Report" (
  "id" UUID NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "dataSource" "DataDictionarySource" NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "controlAccess" BOOLEAN NOT NULL DEFAULT false,
  "permissionCode" TEXT,
  "draftVersionId" UUID,
  "publishedVersionId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReportVersion" (
  "id" UUID NOT NULL,
  "reportId" UUID NOT NULL,
  "version" INTEGER NOT NULL,
  "status" "ReportVersionStatus" NOT NULL DEFAULT 'DRAFT',
  "schemaVersion" INTEGER NOT NULL DEFAULT 1,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "sqlText" TEXT NOT NULL DEFAULT '',
  "pageConfig" JSONB NOT NULL,
  "layout" JSONB NOT NULL,
  "parameters" JSONB NOT NULL,
  "fields" JSONB NOT NULL,
  "variables" JSONB NOT NULL,
  "groups" JSONB NOT NULL,
  "checksum" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "publishedAt" TIMESTAMP(3),
  CONSTRAINT "ReportVersion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Report_key_key" ON "Report"("key");
CREATE UNIQUE INDEX "Report_permissionCode_key" ON "Report"("permissionCode");
CREATE UNIQUE INDEX "Report_draftVersionId_key" ON "Report"("draftVersionId");
CREATE UNIQUE INDEX "Report_publishedVersionId_key" ON "Report"("publishedVersionId");
CREATE INDEX "Report_active_name_idx" ON "Report"("active", "name");
CREATE UNIQUE INDEX "ReportVersion_reportId_version_key" ON "ReportVersion"("reportId", "version");
CREATE INDEX "ReportVersion_reportId_status_idx" ON "ReportVersion"("reportId", "status");

ALTER TABLE "ReportVersion" ADD CONSTRAINT "ReportVersion_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Report" ADD CONSTRAINT "Report_draftVersionId_fkey" FOREIGN KEY ("draftVersionId") REFERENCES "ReportVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Report" ADD CONSTRAINT "Report_publishedVersionId_fkey" FOREIGN KEY ("publishedVersionId") REFERENCES "ReportVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "Permission" ("code", "label", "useStorePermission") VALUES
  ('reports:consultar', 'Consultar relatórios', false),
  ('reports:manter', 'Criar e editar relatórios', false),
  ('reports:publicar', 'Publicar relatórios', false)
ON CONFLICT ("code") DO UPDATE SET
  "label" = EXCLUDED."label",
  "useStorePermission" = EXCLUDED."useStorePermission";
