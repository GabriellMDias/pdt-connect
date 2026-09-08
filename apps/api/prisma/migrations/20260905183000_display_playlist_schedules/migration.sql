CREATE TYPE "DisplayPlaylistScheduleType" AS ENUM (
  'SPECIFIC_PERIOD',
  'WEEKLY',
  'WEEKLY_WITH_DATE_RANGE'
);

ALTER TABLE "Display" ADD COLUMN "timeZone" TEXT;

UPDATE "Display"
SET "timeZone" = CASE
  WHEN "locationState" = 'AC' THEN 'America/Rio_Branco'
  WHEN "locationState" = 'AL' THEN 'America/Maceio'
  WHEN "locationState" = 'AP' THEN 'America/Belem'
  WHEN "locationState" = 'AM' AND "locationCityCode" IN (
    1300060, 1300201, 1300607, 1301407, 1301506, 1301654,
    1301803, 1301951, 1302306, 1303908, 1304062
  ) THEN 'America/Eirunepe'
  WHEN "locationState" = 'AM' THEN 'America/Manaus'
  WHEN "locationState" = 'BA' THEN 'America/Bahia'
  WHEN "locationState" = 'CE' THEN 'America/Fortaleza'
  WHEN "locationState" IN ('DF', 'ES', 'GO', 'MG', 'PR', 'RJ', 'RS', 'SC', 'SP') THEN 'America/Sao_Paulo'
  WHEN "locationState" IN ('MA', 'PB', 'PI', 'RN') THEN 'America/Fortaleza'
  WHEN "locationState" = 'MT' THEN 'America/Cuiaba'
  WHEN "locationState" = 'MS' THEN 'America/Campo_Grande'
  WHEN "locationState" = 'PA' THEN 'America/Belem'
  WHEN "locationState" = 'PE' THEN 'America/Recife'
  WHEN "locationState" = 'RO' THEN 'America/Porto_Velho'
  WHEN "locationState" = 'RR' THEN 'America/Boa_Vista'
  WHEN "locationState" = 'SE' THEN 'America/Maceio'
  WHEN "locationState" = 'TO' THEN 'America/Araguaina'
  ELSE NULL
END
WHERE "locationState" IS NOT NULL;

CREATE TABLE "DisplayMediaPlaylistAssignment" (
  "id" UUID NOT NULL,
  "displayId" UUID NOT NULL,
  "playlistId" UUID NOT NULL,
  "position" INTEGER NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "scheduleType" "DisplayPlaylistScheduleType" NOT NULL,
  "specificStartLocal" VARCHAR(16),
  "specificEndLocal" VARCHAR(16),
  "weekdays" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "dailyStartTime" CHAR(5),
  "dailyEndTime" CHAR(5),
  "validFromLocalDate" CHAR(10),
  "validUntilLocalDate" CHAR(10),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "DisplayMediaPlaylistAssignment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DisplayMediaPlaylistAssignment_position_check" CHECK ("position" >= 0),
  CONSTRAINT "DisplayMediaPlaylistAssignment_weekdays_check" CHECK (
    "weekdays" <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::INTEGER[]
  ),
  CONSTRAINT "DisplayMediaPlaylistAssignment_schedule_check" CHECK (
    (
      "scheduleType" = 'SPECIFIC_PERIOD'
      AND "specificStartLocal" IS NOT NULL
      AND "specificEndLocal" IS NOT NULL
      AND "specificEndLocal" > "specificStartLocal"
      AND cardinality("weekdays") = 0
      AND "dailyStartTime" IS NULL
      AND "dailyEndTime" IS NULL
      AND "validFromLocalDate" IS NULL
      AND "validUntilLocalDate" IS NULL
    ) OR (
      "scheduleType" = 'WEEKLY'
      AND "specificStartLocal" IS NULL
      AND "specificEndLocal" IS NULL
      AND cardinality("weekdays") BETWEEN 1 AND 7
      AND (("dailyStartTime" IS NULL AND "dailyEndTime" IS NULL)
        OR ("dailyStartTime" IS NOT NULL AND "dailyEndTime" IS NOT NULL AND "dailyStartTime" <> "dailyEndTime"))
      AND "validFromLocalDate" IS NULL
      AND "validUntilLocalDate" IS NULL
    ) OR (
      "scheduleType" = 'WEEKLY_WITH_DATE_RANGE'
      AND "specificStartLocal" IS NULL
      AND "specificEndLocal" IS NULL
      AND cardinality("weekdays") BETWEEN 1 AND 7
      AND (("dailyStartTime" IS NULL AND "dailyEndTime" IS NULL)
        OR ("dailyStartTime" IS NOT NULL AND "dailyEndTime" IS NOT NULL AND "dailyStartTime" <> "dailyEndTime"))
      AND "validFromLocalDate" IS NOT NULL
      AND "validUntilLocalDate" IS NOT NULL
      AND "validUntilLocalDate" >= "validFromLocalDate"
    )
  )
);

CREATE UNIQUE INDEX "DisplayMediaPlaylistAssignment_displayId_playlistId_key"
  ON "DisplayMediaPlaylistAssignment"("displayId", "playlistId");
CREATE UNIQUE INDEX "DisplayMediaPlaylistAssignment_displayId_position_key"
  ON "DisplayMediaPlaylistAssignment"("displayId", "position");
CREATE INDEX "DisplayMediaPlaylistAssignment_playlistId_idx"
  ON "DisplayMediaPlaylistAssignment"("playlistId");
CREATE INDEX "DisplayMediaPlaylistAssignment_displayId_active_idx"
  ON "DisplayMediaPlaylistAssignment"("displayId", "active");

ALTER TABLE "DisplayMediaPlaylistAssignment"
  ADD CONSTRAINT "DisplayMediaPlaylistAssignment_displayId_fkey"
  FOREIGN KEY ("displayId") REFERENCES "Display"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DisplayMediaPlaylistAssignment"
  ADD CONSTRAINT "DisplayMediaPlaylistAssignment_playlistId_fkey"
  FOREIGN KEY ("playlistId") REFERENCES "DisplayMediaPlaylist"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
