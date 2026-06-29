-- CreateEnum
CREATE TYPE "SpedRuleSource" AS ENUM ('FIXED_CODE', 'CONFIGURABLE');

-- CreateEnum
CREATE TYPE "SpedRuleKind" AS ENUM ('ITEM_PREDICATE', 'LOOKUP_PREDICATE', 'AGGREGATE_RECONCILIATION', 'REPORT_PROJECTION', 'FIXED_CODE');

-- CreateEnum
CREATE TYPE "SpedRuleSeverity" AS ENUM ('ERROR', 'WARNING', 'INFO');

-- CreateEnum
CREATE TYPE "SpedRuleVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'RETIRED');

-- CreateEnum
CREATE TYPE "SpedRuleAuditAction" AS ENUM ('CREATED', 'UPDATED', 'VERSION_CREATED', 'PUBLISHED', 'ACTIVATED', 'DEACTIVATED', 'ROLLED_BACK');

-- CreateEnum
CREATE TYPE "SpedRuleExecutionStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCESS', 'FAILED', 'SKIPPED');

-- CreateTable
CREATE TABLE "SpedRule" (
    "id" SERIAL NOT NULL,
    "analysisTypeId" INTEGER,
    "currentVersionId" INTEGER,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "source" "SpedRuleSource" NOT NULL DEFAULT 'CONFIGURABLE',
    "kind" "SpedRuleKind" NOT NULL,
    "severity" "SpedRuleSeverity" NOT NULL DEFAULT 'ERROR',
    "active" BOOLEAN NOT NULL DEFAULT false,
    "executionOrder" INTEGER NOT NULL DEFAULT 0,
    "createdByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SpedRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpedRuleVersion" (
    "id" SERIAL NOT NULL,
    "ruleId" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "SpedRuleVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "definition" JSONB NOT NULL,
    "resultDefinition" JSONB NOT NULL,
    "checksum" TEXT NOT NULL,
    "createdByUserId" INTEGER,
    "approvedByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "SpedRuleVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpedRuleException" (
    "id" SERIAL NOT NULL,
    "ruleVersionId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "condition" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,
    "validFrom" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SpedRuleException_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpedRuleAuditLog" (
    "id" BIGSERIAL NOT NULL,
    "ruleId" INTEGER NOT NULL,
    "ruleVersionId" INTEGER,
    "action" "SpedRuleAuditAction" NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,
    "userId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SpedRuleAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpedRuleExecution" (
    "id" BIGSERIAL NOT NULL,
    "ruleId" INTEGER NOT NULL,
    "ruleVersionId" INTEGER,
    "arquivoAnaliseId" INTEGER NOT NULL,
    "analysisResultId" BIGINT,
    "status" "SpedRuleExecutionStatus" NOT NULL,
    "issueCount" INTEGER,
    "durationMs" INTEGER,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "SpedRuleExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpedRuleTestRun" (
    "id" BIGSERIAL NOT NULL,
    "ruleVersionId" INTEGER NOT NULL,
    "arquivoAnaliseId" INTEGER NOT NULL,
    "status" "SpedRuleExecutionStatus" NOT NULL,
    "summary" JSONB,
    "issues" JSONB,
    "durationMs" INTEGER,
    "errorMessage" TEXT,
    "createdByUserId" INTEGER,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "SpedRuleTestRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SpedRule_analysisTypeId_key" ON "SpedRule"("analysisTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "SpedRule_currentVersionId_key" ON "SpedRule"("currentVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "SpedRule_code_key" ON "SpedRule"("code");

-- CreateIndex
CREATE INDEX "SpedRule_active_executionOrder_idx" ON "SpedRule"("active", "executionOrder");

-- CreateIndex
CREATE INDEX "SpedRule_source_kind_idx" ON "SpedRule"("source", "kind");

-- CreateIndex
CREATE INDEX "SpedRuleVersion_status_publishedAt_idx" ON "SpedRuleVersion"("status", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SpedRuleVersion_ruleId_version_key" ON "SpedRuleVersion"("ruleId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "SpedRuleVersion_ruleId_checksum_key" ON "SpedRuleVersion"("ruleId", "checksum");

-- CreateIndex
CREATE INDEX "SpedRuleException_ruleVersionId_active_order_idx" ON "SpedRuleException"("ruleVersionId", "active", "order");

-- CreateIndex
CREATE INDEX "SpedRuleAuditLog_ruleId_createdAt_idx" ON "SpedRuleAuditLog"("ruleId", "createdAt");

-- CreateIndex
CREATE INDEX "SpedRuleAuditLog_ruleVersionId_idx" ON "SpedRuleAuditLog"("ruleVersionId");

-- CreateIndex
CREATE INDEX "SpedRuleAuditLog_userId_createdAt_idx" ON "SpedRuleAuditLog"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SpedRuleExecution_analysisResultId_key" ON "SpedRuleExecution"("analysisResultId");

-- CreateIndex
CREATE INDEX "SpedRuleExecution_arquivoAnaliseId_status_idx" ON "SpedRuleExecution"("arquivoAnaliseId", "status");

-- CreateIndex
CREATE INDEX "SpedRuleExecution_ruleId_startedAt_idx" ON "SpedRuleExecution"("ruleId", "startedAt");

-- CreateIndex
CREATE INDEX "SpedRuleExecution_ruleVersionId_idx" ON "SpedRuleExecution"("ruleVersionId");

-- CreateIndex
CREATE INDEX "SpedRuleTestRun_arquivoAnaliseId_status_idx" ON "SpedRuleTestRun"("arquivoAnaliseId", "status");

-- CreateIndex
CREATE INDEX "SpedRuleTestRun_ruleVersionId_startedAt_idx" ON "SpedRuleTestRun"("ruleVersionId", "startedAt");

-- CreateIndex
CREATE INDEX "SpedRuleTestRun_createdByUserId_startedAt_idx" ON "SpedRuleTestRun"("createdByUserId", "startedAt");

-- AddForeignKey
ALTER TABLE "SpedRule" ADD CONSTRAINT "SpedRule_analysisTypeId_fkey" FOREIGN KEY ("analysisTypeId") REFERENCES "AnalysisType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRule" ADD CONSTRAINT "SpedRule_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "SpedRuleVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRule" ADD CONSTRAINT "SpedRule_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleVersion" ADD CONSTRAINT "SpedRuleVersion_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "SpedRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleVersion" ADD CONSTRAINT "SpedRuleVersion_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleVersion" ADD CONSTRAINT "SpedRuleVersion_approvedByUserId_fkey" FOREIGN KEY ("approvedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleException" ADD CONSTRAINT "SpedRuleException_ruleVersionId_fkey" FOREIGN KEY ("ruleVersionId") REFERENCES "SpedRuleVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleAuditLog" ADD CONSTRAINT "SpedRuleAuditLog_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "SpedRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleAuditLog" ADD CONSTRAINT "SpedRuleAuditLog_ruleVersionId_fkey" FOREIGN KEY ("ruleVersionId") REFERENCES "SpedRuleVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleAuditLog" ADD CONSTRAINT "SpedRuleAuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleExecution" ADD CONSTRAINT "SpedRuleExecution_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "SpedRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleExecution" ADD CONSTRAINT "SpedRuleExecution_ruleVersionId_fkey" FOREIGN KEY ("ruleVersionId") REFERENCES "SpedRuleVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleExecution" ADD CONSTRAINT "SpedRuleExecution_arquivoAnaliseId_fkey" FOREIGN KEY ("arquivoAnaliseId") REFERENCES "ArquivoAnalise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleExecution" ADD CONSTRAINT "SpedRuleExecution_analysisResultId_fkey" FOREIGN KEY ("analysisResultId") REFERENCES "AnalysisResult"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleTestRun" ADD CONSTRAINT "SpedRuleTestRun_ruleVersionId_fkey" FOREIGN KEY ("ruleVersionId") REFERENCES "SpedRuleVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleTestRun" ADD CONSTRAINT "SpedRuleTestRun_arquivoAnaliseId_fkey" FOREIGN KEY ("arquivoAnaliseId") REFERENCES "ArquivoAnalise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpedRuleTestRun" ADD CONSTRAINT "SpedRuleTestRun_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
