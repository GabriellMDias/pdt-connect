CREATE TYPE "ReportExecutionStatus" AS ENUM ('RUNNING', 'SUCCESS', 'FAILED');
CREATE TYPE "ReportOutputType" AS ENUM ('PREVIEW', 'PDF', 'LAUNCHER', 'SCHEDULED_EMAIL');

CREATE TABLE "ReportLauncher" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "launcherKey" TEXT NOT NULL,
  "reportId" UUID NOT NULL,
  "parentMenuKey" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "description" TEXT,
  "iconKey" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ReportLauncher_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReportExecution" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "reportId" UUID NOT NULL,
  "reportVersionId" UUID NOT NULL,
  "userId" INTEGER,
  "source" "DataDictionarySource" NOT NULL,
  "parameters" JSONB NOT NULL,
  "outputType" "ReportOutputType" NOT NULL,
  "status" "ReportExecutionStatus" NOT NULL DEFAULT 'RUNNING',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  "durationMs" INTEGER,
  "rowCount" INTEGER,
  "errorCode" TEXT,
  "errorMessage" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReportExecution_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReportLauncher_launcherKey_key" ON "ReportLauncher"("launcherKey");
CREATE INDEX "ReportLauncher_parentMenuKey_active_sortOrder_idx" ON "ReportLauncher"("parentMenuKey", "active", "sortOrder");
CREATE INDEX "ReportLauncher_reportId_active_idx" ON "ReportLauncher"("reportId", "active");
CREATE INDEX "ReportExecution_reportId_startedAt_idx" ON "ReportExecution"("reportId", "startedAt");
CREATE INDEX "ReportExecution_reportVersionId_idx" ON "ReportExecution"("reportVersionId");
CREATE INDEX "ReportExecution_userId_startedAt_idx" ON "ReportExecution"("userId", "startedAt");
CREATE INDEX "ReportExecution_status_startedAt_idx" ON "ReportExecution"("status", "startedAt");

ALTER TABLE "ReportLauncher"
  ADD CONSTRAINT "ReportLauncher_reportId_fkey"
  FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReportExecution"
  ADD CONSTRAINT "ReportExecution_reportId_fkey"
  FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReportExecution"
  ADD CONSTRAINT "ReportExecution_reportVersionId_fkey"
  FOREIGN KEY ("reportVersionId") REFERENCES "ReportVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReportExecution"
  ADD CONSTRAINT "ReportExecution_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
