CREATE TYPE "SpedRuleOperationalMode" AS ENUM ('FIXED_ONLY', 'SHADOW', 'CONFIGURABLE_OFFICIAL', 'DISABLED');

ALTER TYPE "SpedRuleAuditAction" ADD VALUE IF NOT EXISTS 'MODE_CHANGED';

ALTER TABLE "SpedRule"
ADD COLUMN "operationalMode" "SpedRuleOperationalMode" NOT NULL DEFAULT 'SHADOW';

UPDATE "SpedRule"
SET "operationalMode" = CASE
  WHEN "active" = true THEN 'SHADOW'::"SpedRuleOperationalMode"
  ELSE 'DISABLED'::"SpedRuleOperationalMode"
END
WHERE "source" = 'CONFIGURABLE';

CREATE INDEX "SpedRule_operationalMode_executionOrder_idx"
ON "SpedRule"("operationalMode", "executionOrder");
