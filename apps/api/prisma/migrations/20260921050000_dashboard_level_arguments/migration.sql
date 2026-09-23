ALTER TABLE "DashboardLevel"
ADD COLUMN "arguments" JSONB NOT NULL DEFAULT '[]'::jsonb;
