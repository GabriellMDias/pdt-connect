ALTER TABLE "Display"
  ADD COLUMN "contentRevision" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "DisplayTelemetry"
  ADD COLUMN "configuredContentRevision" INTEGER,
  ADD COLUMN "activeContentRevision" INTEGER,
  ADD COLUMN "lastContentSyncAt" TIMESTAMP(3),
  ADD COLUMN "assignedPlaylistCount" INTEGER,
  ADD COLUMN "localPlaylistCount" INTEGER,
  ADD COLUMN "activePlaylistIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  ADD COLUMN "nextScheduleChangeAt" TIMESTAMP(3),
  ADD COLUMN "contentTimeZone" TEXT,
  ADD COLUMN "deviceObservedAt" TIMESTAMP(3),
  ADD COLUMN "serverClockOffsetMs" INTEGER,
  ADD COLUMN "pendingDownloadCount" INTEGER,
  ADD COLUMN "pendingDownloadBytes" BIGINT,
  ADD COLUMN "insufficientStorage" BOOLEAN,
  ADD COLUMN "storageAllocationError" TEXT,
  ADD COLUMN "lastDownloadErrorCode" TEXT,
  ADD COLUMN "lastDownloadErrorMessage" TEXT,
  ADD COLUMN "lastDownloadErrorAt" TIMESTAMP(3),
  ADD COLUMN "localImageCount" INTEGER,
  ADD COLUMN "localVideoCount" INTEGER,
  ADD COLUMN "localMediaBytes" BIGINT;

ALTER TABLE "DisplayTelemetry"
  ADD CONSTRAINT "DisplayTelemetry_content_counts_check" CHECK (
    ("configuredContentRevision" IS NULL OR "configuredContentRevision" >= 1)
    AND ("activeContentRevision" IS NULL OR "activeContentRevision" >= 1)
    AND ("assignedPlaylistCount" IS NULL OR "assignedPlaylistCount" >= 0)
    AND ("localPlaylistCount" IS NULL OR "localPlaylistCount" >= 0)
    AND ("pendingDownloadCount" IS NULL OR "pendingDownloadCount" >= 0)
    AND ("pendingDownloadBytes" IS NULL OR "pendingDownloadBytes" >= 0)
    AND ("localImageCount" IS NULL OR "localImageCount" >= 0)
    AND ("localVideoCount" IS NULL OR "localVideoCount" >= 0)
    AND ("localMediaBytes" IS NULL OR "localMediaBytes" >= 0)
  );
