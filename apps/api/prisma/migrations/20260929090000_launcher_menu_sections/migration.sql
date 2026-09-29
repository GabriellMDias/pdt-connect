CREATE TABLE "LauncherMenuSection" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "parentMenuKey" TEXT,
    "label" TEXT NOT NULL,
    "iconKey" TEXT NOT NULL DEFAULT 'assessment',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LauncherMenuSection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LauncherMenuSection_key_key" ON "LauncherMenuSection"("key");
CREATE INDEX "LauncherMenuSection_parentMenuKey_sortOrder_idx" ON "LauncherMenuSection"("parentMenuKey", "sortOrder");
