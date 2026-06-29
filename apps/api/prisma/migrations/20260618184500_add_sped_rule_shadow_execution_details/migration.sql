CREATE TYPE "SpedRuleExecutionMode" AS ENUM ('OFFICIAL', 'SHADOW', 'DRY_RUN');

ALTER TABLE "SpedRuleExecution"
ADD COLUMN "mode" "SpedRuleExecutionMode" NOT NULL DEFAULT 'SHADOW',
ADD COLUMN "summary" JSONB,
ADD COLUMN "sampleIssues" JSONB;

CREATE INDEX "SpedRuleExecution_arquivoAnaliseId_mode_status_idx" ON "SpedRuleExecution"("arquivoAnaliseId", "mode", "status");
