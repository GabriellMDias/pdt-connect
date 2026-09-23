CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TEMP TABLE "_connection_id_map" ON COMMIT DROP AS
SELECT "id" AS "oldId", gen_random_uuid() AS "newId"
FROM "DatabaseConnection";

CREATE TEMP TABLE "_report_id_map" ON COMMIT DROP AS
SELECT "id" AS "oldId", gen_random_uuid() AS "newId"
FROM "Report";

CREATE TABLE "DatabaseConnection_new" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "port" INTEGER NOT NULL,
    "database" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "sslMode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DatabaseConnection_new_pkey" PRIMARY KEY ("id")
);

INSERT INTO "DatabaseConnection_new" (
    "id",
    "name",
    "host",
    "port",
    "database",
    "username",
    "password",
    "sslMode",
    "createdAt",
    "updatedAt"
)
SELECT
    map."newId",
    conn."name",
    conn."host",
    conn."port",
    conn."database",
    conn."username",
    conn."password",
    CASE WHEN conn."ssl" THEN 'require' ELSE NULL END,
    conn."createdAt",
    conn."updatedAt"
FROM "DatabaseConnection" conn
JOIN "_connection_id_map" map ON map."oldId" = conn."id";

CREATE TABLE "Report_new" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT,
    "connectionId" UUID NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Report_new_pkey" PRIMARY KEY ("id")
);

INSERT INTO "Report_new" (
    "id",
    "name",
    "description",
    "connectionId",
    "isActive",
    "createdAt",
    "updatedAt"
)
SELECT
    report_map."newId",
    report."name",
    report."description",
    connection_map."newId",
    true,
    report."createdAt",
    report."updatedAt"
FROM "Report" report
JOIN "_report_id_map" report_map ON report_map."oldId" = report."id"
JOIN "_connection_id_map" connection_map ON connection_map."oldId" = report."connectionId";

CREATE TEMP TABLE "_report_version_seed" ON COMMIT DROP AS
SELECT
    report_map."newId" AS "reportId",
    COALESCE(report."sql", '') AS "sqlText",
    COALESCE(report."parameters", '[]'::jsonb) AS "parameters",
    COALESCE(report."fields", '[]'::jsonb) AS "fields",
    COALESCE(report."variables", '[]'::jsonb) AS "variables",
    report."createdAt",
    report."updatedAt"
FROM "Report" report
JOIN "_report_id_map" report_map ON report_map."oldId" = report."id";

DROP TABLE "Report";
DROP TABLE "DatabaseConnection";

ALTER TABLE "DatabaseConnection_new" RENAME TO "DatabaseConnection";
ALTER TABLE "DatabaseConnection" RENAME CONSTRAINT "DatabaseConnection_new_pkey" TO "DatabaseConnection_pkey";

ALTER TABLE "Report_new" RENAME TO "Report";
ALTER TABLE "Report" RENAME CONSTRAINT "Report_new_pkey" TO "Report_pkey";

ALTER TABLE "Report"
ADD CONSTRAINT "Report_connectionId_fkey"
FOREIGN KEY ("connectionId") REFERENCES "DatabaseConnection"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ReportVersion" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reportId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "sqlText" TEXT NOT NULL,
    "pageConfig" JSONB NOT NULL,
    "layout" JSONB NOT NULL,
    "parameters" JSONB NOT NULL,
    "fields" JSONB NOT NULL,
    "variables" JSONB NOT NULL,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReportVersion_pkey" PRIMARY KEY ("id")
);

INSERT INTO "ReportVersion" (
    "id",
    "reportId",
    "version",
    "sqlText",
    "pageConfig",
    "layout",
    "parameters",
    "fields",
    "variables",
    "isPublished",
    "createdAt",
    "updatedAt"
)
SELECT
    gen_random_uuid(),
    seed."reportId",
    1,
    seed."sqlText",
    '{"size":"A4","orientation":"portrait","widthPx":794,"heightPx":1123,"marginTop":32,"marginRight":32,"marginBottom":32,"marginLeft":32,"gridSize":8}'::jsonb,
    '{"bands":[{"id":"title","type":"title","height":80,"components":[]},{"id":"pageHeader","type":"pageHeader","height":56,"components":[]},{"id":"columnHeader","type":"columnHeader","height":40,"components":[]},{"id":"detail","type":"detail","height":240,"components":[]},{"id":"columnFooter","type":"columnFooter","height":40,"components":[]},{"id":"pageFooter","type":"pageFooter","height":56,"components":[]},{"id":"summary","type":"summary","height":80,"components":[]}]}'::jsonb,
    seed."parameters",
    seed."fields",
    seed."variables",
    false,
    seed."createdAt",
    seed."updatedAt"
FROM "_report_version_seed" seed;

CREATE TABLE "ReportExecution" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reportId" UUID NOT NULL,
    "reportVersionId" UUID,
    "status" TEXT NOT NULL,
    "inputParameters" JSONB NOT NULL,
    "rowCount" INTEGER,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "errorMessage" TEXT,
    "outputPdfPath" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportExecution_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReportVersion_reportId_version_key" ON "ReportVersion"("reportId", "version");
CREATE INDEX "ReportVersion_reportId_isPublished_idx" ON "ReportVersion"("reportId", "isPublished");
CREATE INDEX "ReportExecution_reportId_createdAt_idx" ON "ReportExecution"("reportId", "createdAt");
CREATE INDEX "ReportExecution_reportVersionId_idx" ON "ReportExecution"("reportVersionId");

ALTER TABLE "ReportVersion"
ADD CONSTRAINT "ReportVersion_reportId_fkey"
FOREIGN KEY ("reportId") REFERENCES "Report"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReportExecution"
ADD CONSTRAINT "ReportExecution_reportId_fkey"
FOREIGN KEY ("reportId") REFERENCES "Report"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReportExecution"
ADD CONSTRAINT "ReportExecution_reportVersionId_fkey"
FOREIGN KEY ("reportVersionId") REFERENCES "ReportVersion"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
