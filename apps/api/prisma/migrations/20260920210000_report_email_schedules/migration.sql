CREATE TYPE "ScheduledActionType" AS ENUM ('CODE_JOB', 'REPORT_EMAIL');
CREATE TYPE "ReportEmailFormat" AS ENUM ('PDF');
CREATE TYPE "ReportScheduleParameterMode" AS ENUM ('STATIC', 'TODAY', 'YESTERDAY', 'START_OF_MONTH', 'END_OF_MONTH', 'DAYS_AGO');
CREATE TYPE "ReportEmailDeliveryStatus" AS ENUM ('RUNNING', 'SUCCESS', 'FAILED', 'SKIPPED');
CREATE TYPE "ReportEmailErrorCategory" AS ENUM ('VALIDATION', 'SQL', 'TIMEOUT', 'PDF', 'SMTP', 'INTERNAL');

ALTER TABLE "CodeJob"
  ADD COLUMN "actionType" "ScheduledActionType" NOT NULL DEFAULT 'CODE_JOB',
  ADD COLUMN "maxAttempts" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "retryDelaySeconds" INTEGER NOT NULL DEFAULT 60;

ALTER TABLE "CodeJobRun"
  ADD COLUMN "attemptCount" INTEGER NOT NULL DEFAULT 1;

CREATE INDEX "CodeJob_actionType_enabled_idx" ON "CodeJob"("actionType", "enabled");

CREATE TABLE "ReportEmailSchedule" (
  "id" UUID NOT NULL,
  "codeJobId" INTEGER NOT NULL,
  "reportId" UUID NOT NULL,
  "format" "ReportEmailFormat" NOT NULL DEFAULT 'PDF',
  "parameterValues" JSONB NOT NULL,
  "subjectTemplate" TEXT NOT NULL,
  "bodyTemplate" TEXT NOT NULL,
  "createdByUserId" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ReportEmailSchedule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReportEmailScheduleRecipient" (
  "scheduleId" UUID NOT NULL,
  "userId" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReportEmailScheduleRecipient_pkey" PRIMARY KEY ("scheduleId", "userId")
);

CREATE TABLE "ReportEmailDelivery" (
  "id" UUID NOT NULL,
  "scheduleId" UUID NOT NULL,
  "codeJobRunId" INTEGER,
  "reportVersionId" UUID,
  "reportExecutionId" UUID,
  "idempotencyKey" TEXT NOT NULL,
  "status" "ReportEmailDeliveryStatus" NOT NULL DEFAULT 'RUNNING',
  "errorCategory" "ReportEmailErrorCategory",
  "errorMessage" TEXT,
  "attemptCount" INTEGER NOT NULL DEFAULT 1,
  "resolvedParameters" JSONB NOT NULL,
  "recipientUserIds" INTEGER[] NOT NULL,
  "recipientEmails" TEXT[] NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  "durationMs" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReportEmailDelivery_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReportEmailSchedule_codeJobId_key" ON "ReportEmailSchedule"("codeJobId");
CREATE INDEX "ReportEmailSchedule_reportId_idx" ON "ReportEmailSchedule"("reportId");
CREATE INDEX "ReportEmailSchedule_createdByUserId_idx" ON "ReportEmailSchedule"("createdByUserId");
CREATE INDEX "ReportEmailScheduleRecipient_userId_idx" ON "ReportEmailScheduleRecipient"("userId");
CREATE UNIQUE INDEX "ReportEmailDelivery_idempotencyKey_key" ON "ReportEmailDelivery"("idempotencyKey");
CREATE INDEX "ReportEmailDelivery_scheduleId_startedAt_idx" ON "ReportEmailDelivery"("scheduleId", "startedAt");
CREATE INDEX "ReportEmailDelivery_status_startedAt_idx" ON "ReportEmailDelivery"("status", "startedAt");
CREATE INDEX "ReportEmailDelivery_codeJobRunId_idx" ON "ReportEmailDelivery"("codeJobRunId");

ALTER TABLE "ReportEmailSchedule"
  ADD CONSTRAINT "ReportEmailSchedule_codeJobId_fkey" FOREIGN KEY ("codeJobId") REFERENCES "CodeJob"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ReportEmailSchedule_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "ReportEmailSchedule_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ReportEmailScheduleRecipient"
  ADD CONSTRAINT "ReportEmailScheduleRecipient_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "ReportEmailSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ReportEmailScheduleRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReportEmailDelivery"
  ADD CONSTRAINT "ReportEmailDelivery_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "ReportEmailSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ReportEmailDelivery_reportVersionId_fkey" FOREIGN KEY ("reportVersionId") REFERENCES "ReportVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
