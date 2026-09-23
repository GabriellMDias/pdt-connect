-- NULL preserves the existing implicit next-level double-click behavior.
-- [] explicitly means no event for newly authored components.
ALTER TABLE "DashboardComponent"
ADD COLUMN "events" JSONB;
