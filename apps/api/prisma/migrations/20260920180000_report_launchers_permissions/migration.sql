CREATE TYPE "PermissionSourceType" AS ENUM ('STATIC', 'REPORT');

ALTER TABLE "Permission"
  ADD COLUMN "groupPath" TEXT,
  ADD COLUMN "sourceType" "PermissionSourceType" NOT NULL DEFAULT 'STATIC',
  ADD COLUMN "sourceId" UUID,
  ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "ReportLauncher"
  ADD COLUMN "parameterPreset" JSONB,
  ADD COLUMN "keywords" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE UNIQUE INDEX "Permission_sourceId_key" ON "Permission"("sourceId");
CREATE INDEX "Permission_active_sourceType_idx" ON "Permission"("active", "sourceType");

DO $$
DECLARE
  current_report RECORD;
  old_permission_id INTEGER;
  new_permission_id INTEGER;
  stable_code TEXT;
BEGIN
  FOR current_report IN
    SELECT "id", "name", "permissionCode", "controlAccess", "active"
    FROM "Report"
  LOOP
    stable_code := 'reports:execute:' || current_report."id"::TEXT;
    old_permission_id := NULL;

    IF current_report."permissionCode" IS NOT NULL THEN
      SELECT "id" INTO old_permission_id
      FROM "Permission"
      WHERE "code" = current_report."permissionCode";
    END IF;

    IF current_report."controlAccess" THEN
      INSERT INTO "Permission" (
        "code", "label", "useStorePermission", "groupPath",
        "sourceType", "sourceId", "active"
      ) VALUES (
        stable_code, current_report."name", false, 'Relatórios',
        'REPORT', current_report."id", current_report."active"
      )
      ON CONFLICT ("code") DO UPDATE SET
        "label" = EXCLUDED."label",
        "groupPath" = EXCLUDED."groupPath",
        "sourceType" = EXCLUDED."sourceType",
        "sourceId" = EXCLUDED."sourceId",
        "active" = EXCLUDED."active"
      RETURNING "id" INTO new_permission_id;

      IF old_permission_id IS NOT NULL AND old_permission_id <> new_permission_id THEN
        INSERT INTO "UserPermission" ("userId", "permissionId", "storeId")
        SELECT old_grant."userId", new_permission_id, old_grant."storeId"
        FROM "UserPermission" old_grant
        WHERE old_grant."permissionId" = old_permission_id
          AND NOT EXISTS (
            SELECT 1
            FROM "UserPermission" existing_grant
            WHERE existing_grant."userId" = old_grant."userId"
              AND existing_grant."permissionId" = new_permission_id
              AND existing_grant."storeId" IS NOT DISTINCT FROM old_grant."storeId"
          );

        UPDATE "Permission"
        SET "active" = false
        WHERE "id" = old_permission_id;
      END IF;

      UPDATE "Report"
      SET "permissionCode" = stable_code
      WHERE "id" = current_report."id";
    ELSIF old_permission_id IS NOT NULL THEN
      UPDATE "Permission"
      SET "active" = false
      WHERE "id" = old_permission_id;
    END IF;
  END LOOP;
END $$;
