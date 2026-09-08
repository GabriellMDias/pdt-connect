CREATE TYPE "DisplayWeatherState" AS ENUM (
  'UPDATED',
  'CACHED',
  'STALE_HIDDEN',
  'UNAVAILABLE'
);

ALTER TABLE "DisplayTelemetry"
  ADD COLUMN "weatherLastSuccessAt" TIMESTAMP(3),
  ADD COLUMN "weatherAgeSeconds" INTEGER,
  ADD COLUMN "weatherLocation" TEXT,
  ADD COLUMN "weatherState" "DisplayWeatherState";

INSERT INTO "ParameterGroup" ("code", "name", "description")
VALUES (
  'weather',
  'Clima',
  'Parâmetros da integração meteorológica do PDT Display'
)
ON CONFLICT ("code") DO UPDATE SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description";

INSERT INTO "ParameterDefinition" (
  "code",
  "description",
  "type",
  "scope",
  "groupId",
  "createdAt",
  "updatedAt"
)
SELECT
  'WEATHER_API_KEY',
  'WeatherAPI - API Key',
  'STRING'::"ParameterType",
  'GLOBAL'::"ParameterScope",
  "id",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "ParameterGroup"
WHERE "code" = 'weather'
ON CONFLICT ("code") DO UPDATE SET
  "description" = EXCLUDED."description",
  "type" = EXCLUDED."type",
  "scope" = EXCLUDED."scope",
  "groupId" = EXCLUDED."groupId",
  "updatedAt" = CURRENT_TIMESTAMP;

INSERT INTO "ParameterValue" (
  "definitionId",
  "tenantKey",
  "value"
)
SELECT "id", 'GLOBAL', ''
FROM "ParameterDefinition"
WHERE "code" = 'WEATHER_API_KEY'
ON CONFLICT ("definitionId", "tenantKey") DO NOTHING;
