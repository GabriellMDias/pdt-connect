ALTER TABLE "DashboardComponent"
  ADD COLUMN "dataSource" "DataDictionarySource",
  ADD COLUMN "tableConfig" JSONB NOT NULL DEFAULT '{}';
