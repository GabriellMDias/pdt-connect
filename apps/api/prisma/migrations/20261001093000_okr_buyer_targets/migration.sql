CREATE TYPE "OkrTargetPeriod" AS ENUM ('WEEKLY', 'MONTHLY');

CREATE TABLE "OkrBuyerTarget" (
    "id" TEXT NOT NULL,
    "mercadologico1" INTEGER NOT NULL,
    "periodType" "OkrTargetPeriod" NOT NULL,
    "referenceDate" DATE NOT NULL,
    "marginOnSale" DECIMAL(7,4) NOT NULL,
    "createdByUserId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OkrBuyerTarget_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OkrBuyerTarget_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "OkrBuyerTarget_mercadologico1_periodType_referenceDate_key"
ON "OkrBuyerTarget"("mercadologico1", "periodType", "referenceDate");

CREATE INDEX "OkrBuyerTarget_periodType_referenceDate_idx"
ON "OkrBuyerTarget"("periodType", "referenceDate");

CREATE TABLE "OkrBuyerResponsibility" (
    "id" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "mercadologico1" INTEGER NOT NULL,
    CONSTRAINT "OkrBuyerResponsibility_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OkrBuyerResponsibility_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "OkrBuyerResponsibility_userId_mercadologico1_key"
ON "OkrBuyerResponsibility"("userId", "mercadologico1");
CREATE INDEX "OkrBuyerResponsibility_mercadologico1_idx" ON "OkrBuyerResponsibility"("mercadologico1");

INSERT INTO "OkrBuyerResponsibility" ("id", "userId", "mercadologico1")
SELECT responsibility."id", responsibility."userId", responsibility."mercadologico1"
FROM (VALUES
  ('c4a3ce56-6ec8-4f30-8f22-000000000104', 9, 4),
  ('c4a3ce56-6ec8-4f30-8f22-000000000105', 9, 5),
  ('c4a3ce56-6ec8-4f30-8f22-000000000106', 9, 6),
  ('c4a3ce56-6ec8-4f30-8f22-000000000107', 9, 7),
  ('c4a3ce56-6ec8-4f30-8f22-000000000108', 9, 8),
  ('c4a3ce56-6ec8-4f30-8f22-000000000109', 9, 9),
  ('c4a3ce56-6ec8-4f30-8f22-000000000110', 9, 10),
  ('c4a3ce56-6ec8-4f30-8f22-000000000111', 9, 11),
  ('c4a3ce56-6ec8-4f30-8f22-000000000121', 9, 21),
  ('c4a3ce56-6ec8-4f30-8f22-000000000124', 9, 24)
) AS responsibility("id", "userId", "mercadologico1")
JOIN "User" ON "User"."id" = responsibility."userId"
ON CONFLICT ("userId", "mercadologico1") DO NOTHING;

INSERT INTO "UserPermission" ("userId", "permissionId", "storeId")
SELECT grant_user."userId", permission."id", grant_user."storeId"
FROM (VALUES
  (2, 'okr-compradores:consultar', NULL::INTEGER),
  (3, 'okr-compradores:consultar', NULL::INTEGER),
  (9, 'okr-compradores:consultar', NULL::INTEGER),
  (2, 'okr-compradores:editar-metas', NULL::INTEGER),
  (3, 'okr-compradores:editar-metas', NULL::INTEGER)
) AS grant_user("userId", "permissionCode", "storeId")
JOIN "User" ON "User"."id" = grant_user."userId"
JOIN "Permission" permission ON permission."code" = grant_user."permissionCode"
WHERE NOT EXISTS (
  SELECT 1
  FROM "UserPermission" existing
  WHERE existing."userId" = grant_user."userId"
    AND existing."permissionId" = permission."id"
    AND existing."storeId" IS NOT DISTINCT FROM grant_user."storeId"
);
