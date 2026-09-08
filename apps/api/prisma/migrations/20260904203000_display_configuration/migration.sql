ALTER TYPE "DisplayLinkStatus" ADD VALUE 'UNLINKED';

CREATE TYPE "DisplayTheme" AS ENUM (
  'DEFAULT',
  'BAKERY',
  'ROTISSERIE',
  'PRODUCE',
  'BUTCHERY'
);

ALTER TABLE "Display"
  ADD COLUMN "locationState" CHAR(2),
  ADD COLUMN "locationCityCode" INTEGER,
  ADD COLUMN "locationCityName" TEXT,
  ADD COLUMN "listTransitionSeconds" INTEGER NOT NULL DEFAULT 15,
  ADD COLUMN "promoTransitionSeconds" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN "theme" "DisplayTheme" NOT NULL DEFAULT 'DEFAULT',
  ADD COLUMN "footerText" TEXT,
  ADD COLUMN "verticalLayout" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "showLogo" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "promotionalOnly" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "showNews" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "configurationRevision" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "unlinkedAt" TIMESTAMP(3),
  ADD COLUMN "unlinkedByUserId" INTEGER;

ALTER TABLE "Display"
  ADD CONSTRAINT "Display_listTransitionSeconds_check"
    CHECK ("listTransitionSeconds" > 0),
  ADD CONSTRAINT "Display_promoTransitionSeconds_check"
    CHECK ("promoTransitionSeconds" > 0),
  ADD CONSTRAINT "Display_configurationRevision_check"
    CHECK ("configurationRevision" > 0),
  ADD CONSTRAINT "Display_location_check"
    CHECK (
      ("locationState" IS NULL AND "locationCityCode" IS NULL AND "locationCityName" IS NULL)
      OR
      ("locationState" IS NOT NULL AND "locationCityCode" IS NOT NULL AND "locationCityName" IS NOT NULL)
    );

CREATE INDEX "Display_locationState_locationCityCode_idx"
  ON "Display"("locationState", "locationCityCode");

ALTER TABLE "Display" ADD CONSTRAINT "Display_unlinkedByUserId_fkey"
  FOREIGN KEY ("unlinkedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "Permission" ("code", "label", "useStorePermission")
VALUES ('displays:editar', 'Editar e desvincular Displays', false)
ON CONFLICT ("code") DO UPDATE SET
  "label" = EXCLUDED."label",
  "useStorePermission" = EXCLUDED."useStorePermission";
