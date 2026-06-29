CREATE TABLE "SpedAnalysisGroup" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SpedAnalysisGroup_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SpedAnalysisGroup_code_key" ON "SpedAnalysisGroup"("code");
CREATE INDEX "SpedAnalysisGroup_active_sortOrder_idx" ON "SpedAnalysisGroup"("active", "sortOrder");
CREATE INDEX "SpedAnalysisGroup_deletedAt_idx" ON "SpedAnalysisGroup"("deletedAt");

CREATE TABLE "SpedAnalysisGroupAuditLog" (
    "id" BIGSERIAL NOT NULL,
    "groupId" INTEGER,
    "action" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,
    "userId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SpedAnalysisGroupAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SpedAnalysisGroupAuditLog_groupId_createdAt_idx" ON "SpedAnalysisGroupAuditLog"("groupId", "createdAt");
CREATE INDEX "SpedAnalysisGroupAuditLog_userId_createdAt_idx" ON "SpedAnalysisGroupAuditLog"("userId", "createdAt");

ALTER TABLE "SpedRule"
ADD COLUMN "groupId" INTEGER,
ADD COLUMN "deletedAt" TIMESTAMP(3);

INSERT INTO "SpedAnalysisGroup" ("code", "name", "description", "active", "sortOrder", "updatedAt")
SELECT
  lower(regexp_replace(regexp_replace(coalesce(NULLIF(trim(at."groupName"), ''), 'sem-grupo'), '[^[:alnum:]]+', '-', 'g'), '(^-|-$)', '', 'g')) AS "code",
  coalesce(NULLIF(trim(at."groupName"), ''), 'Sem grupo') AS "name",
  'Grupo importado de AnalysisType.groupName' AS "description",
  true AS "active",
  dense_rank() OVER (ORDER BY coalesce(NULLIF(trim(at."groupName"), ''), 'Sem grupo')) * 10 AS "sortOrder",
  CURRENT_TIMESTAMP AS "updatedAt"
FROM "SpedRule" sr
JOIN "AnalysisType" at ON at."id" = sr."analysisTypeId"
WHERE sr."analysisTypeId" IS NOT NULL
ON CONFLICT ("code") DO NOTHING;

UPDATE "SpedRule" sr
SET "groupId" = sag."id"
FROM "AnalysisType" at
JOIN "SpedAnalysisGroup" sag
  ON sag."code" = lower(regexp_replace(regexp_replace(coalesce(NULLIF(trim(at."groupName"), ''), 'sem-grupo'), '[^[:alnum:]]+', '-', 'g'), '(^-|-$)', '', 'g'))
WHERE at."id" = sr."analysisTypeId"
  AND sr."analysisTypeId" IS NOT NULL;

CREATE INDEX "SpedRule_groupId_idx" ON "SpedRule"("groupId");
CREATE INDEX "SpedRule_deletedAt_idx" ON "SpedRule"("deletedAt");

ALTER TABLE "SpedRule"
ADD CONSTRAINT "SpedRule_groupId_fkey"
FOREIGN KEY ("groupId") REFERENCES "SpedAnalysisGroup"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SpedAnalysisGroupAuditLog"
ADD CONSTRAINT "SpedAnalysisGroupAuditLog_groupId_fkey"
FOREIGN KEY ("groupId") REFERENCES "SpedAnalysisGroup"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SpedAnalysisGroupAuditLog"
ADD CONSTRAINT "SpedAnalysisGroupAuditLog_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
