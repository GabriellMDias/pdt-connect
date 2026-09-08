CREATE TYPE "DisplayPlayerState" AS ENUM (
  'STARTING',
  'PLAYING',
  'IDLE_NO_SCHEDULE',
  'IDLE_NO_VALID_MEDIA'
);

ALTER TABLE "DisplayTelemetry"
  ADD COLUMN "playerState" "DisplayPlayerState",
  ADD COLUMN "currentPlaylistId" UUID,
  ADD COLUMN "currentPlaylistTitle" TEXT,
  ADD COLUMN "currentMediaId" UUID,
  ADD COLUMN "currentMediaName" TEXT,
  ADD COLUMN "currentMediaType" "DisplayMediaType",
  ADD COLUMN "currentItemStartedAt" TIMESTAMP(3),
  ADD COLUMN "lastPlayedPlaylistId" UUID,
  ADD COLUMN "lastPlayedPlaylistTitle" TEXT,
  ADD COLUMN "lastPlayedMediaId" UUID,
  ADD COLUMN "lastPlayedMediaName" TEXT,
  ADD COLUMN "lastPlayedMediaType" "DisplayMediaType",
  ADD COLUMN "lastPlayedAt" TIMESTAMP(3),
  ADD COLUMN "lastPlaybackErrorPlaylistId" UUID,
  ADD COLUMN "lastPlaybackErrorMediaId" UUID,
  ADD COLUMN "lastPlaybackErrorCode" TEXT,
  ADD COLUMN "lastPlaybackErrorMessage" TEXT,
  ADD COLUMN "lastPlaybackErrorAt" TIMESTAMP(3);
