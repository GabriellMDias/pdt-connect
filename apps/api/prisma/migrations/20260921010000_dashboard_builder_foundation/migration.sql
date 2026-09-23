ALTER TYPE "PermissionSourceType" ADD VALUE IF NOT EXISTS 'DASHBOARD';
CREATE TYPE "DashboardVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED');
CREATE TYPE "DashboardComponentType" AS ENUM ('TABLE', 'TEXT');
CREATE TABLE "Dashboard" (
 "id" UUID NOT NULL, "key" TEXT NOT NULL, "name" TEXT NOT NULL, "description" TEXT,
 "dataSource" "DataDictionarySource" NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true,
 "controlAccess" BOOLEAN NOT NULL DEFAULT true, "permissionCode" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "Dashboard_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DashboardVersion" (
 "id" UUID NOT NULL, "dashboardId" UUID NOT NULL, "version" INTEGER NOT NULL,
 "status" "DashboardVersionStatus" NOT NULL DEFAULT 'DRAFT', "revision" INTEGER NOT NULL DEFAULT 1,
 "parameters" JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL, "publishedAt" TIMESTAMP(3),
 CONSTRAINT "DashboardVersion_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "DashboardVersion_dashboardId_fkey" FOREIGN KEY ("dashboardId") REFERENCES "Dashboard"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "DashboardLevel" (
 "id" UUID NOT NULL, "versionId" UUID NOT NULL, "key" TEXT NOT NULL, "name" TEXT NOT NULL,
 "sortOrder" INTEGER NOT NULL DEFAULT 0,
 CONSTRAINT "DashboardLevel_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "DashboardLevel_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "DashboardVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "DashboardComponent" (
 "id" UUID NOT NULL, "levelId" UUID NOT NULL, "key" TEXT NOT NULL, "title" TEXT NOT NULL,
 "type" "DashboardComponentType" NOT NULL, "sortOrder" INTEGER NOT NULL DEFAULT 0,
 "width" INTEGER NOT NULL DEFAULT 12, "sqlText" TEXT NOT NULL DEFAULT '', "text" TEXT NOT NULL DEFAULT '',
 "fields" JSONB NOT NULL,
 CONSTRAINT "DashboardComponent_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "DashboardComponent_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "DashboardLevel"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "DashboardLauncher" (
 "id" UUID NOT NULL, "dashboardId" UUID NOT NULL, "label" TEXT NOT NULL, "parentMenuKey" TEXT NOT NULL,
 "iconKey" TEXT NOT NULL DEFAULT 'analytics', "sortOrder" INTEGER NOT NULL DEFAULT 0,
 "enabled" BOOLEAN NOT NULL DEFAULT true, "parameterPreset" JSONB, "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "DashboardLauncher_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "DashboardLauncher_dashboardId_fkey" FOREIGN KEY ("dashboardId") REFERENCES "Dashboard"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Dashboard_key_key" ON "Dashboard"("key");
CREATE UNIQUE INDEX "Dashboard_permissionCode_key" ON "Dashboard"("permissionCode");
CREATE INDEX "Dashboard_active_name_idx" ON "Dashboard"("active", "name");
CREATE UNIQUE INDEX "DashboardVersion_dashboardId_version_key" ON "DashboardVersion"("dashboardId", "version");
CREATE INDEX "DashboardVersion_dashboardId_status_version_idx" ON "DashboardVersion"("dashboardId", "status", "version");
-- At most one editable version per dashboard, including concurrent requests.
CREATE UNIQUE INDEX "DashboardVersion_one_draft" ON "DashboardVersion"("dashboardId") WHERE "status" = 'DRAFT';
CREATE UNIQUE INDEX "DashboardLevel_versionId_key_key" ON "DashboardLevel"("versionId", "key");
CREATE INDEX "DashboardLevel_versionId_sortOrder_idx" ON "DashboardLevel"("versionId", "sortOrder");
CREATE UNIQUE INDEX "DashboardComponent_levelId_key_key" ON "DashboardComponent"("levelId", "key");
CREATE INDEX "DashboardComponent_levelId_sortOrder_idx" ON "DashboardComponent"("levelId", "sortOrder");
CREATE INDEX "DashboardLauncher_parentMenuKey_enabled_sortOrder_idx" ON "DashboardLauncher"("parentMenuKey", "enabled", "sortOrder");
CREATE INDEX "DashboardLauncher_dashboardId_enabled_idx" ON "DashboardLauncher"("dashboardId", "enabled");
INSERT INTO "Permission" ("code", "label", "useStorePermission", "groupPath", "active")
VALUES ('dashboards:consultar', 'Consultar dashboards', false, 'Dashboards', true),
 ('dashboards:manter', 'Criar e editar dashboards', false, 'Dashboards', true),
 ('dashboards:publicar', 'Publicar dashboards', false, 'Dashboards', true)
ON CONFLICT ("code") DO NOTHING;
