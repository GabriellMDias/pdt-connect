CREATE TYPE "DisplayMediaType" AS ENUM ('IMAGE', 'VIDEO');

CREATE TABLE "DisplayMedia" (
    "id" UUID NOT NULL,
    "originalName" TEXT NOT NULL,
    "type" "DisplayMediaType" NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "storageKey" TEXT NOT NULL,
    "widthPixels" INTEGER,
    "heightPixels" INTEGER,
    "durationSeconds" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DisplayMedia_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DisplayMedia_sizeBytes_check" CHECK ("sizeBytes" > 0),
    CONSTRAINT "DisplayMedia_sha256_check" CHECK ("sha256" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "DisplayMedia_dimensions_check" CHECK (
        ("widthPixels" IS NULL OR "widthPixels" > 0) AND
        ("heightPixels" IS NULL OR "heightPixels" > 0) AND
        ("durationSeconds" IS NULL OR "durationSeconds" > 0)
    )
);

CREATE TABLE "DisplayMediaPlaylist" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "defaultDisplaySeconds" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DisplayMediaPlaylist_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DisplayMediaPlaylist_title_check" CHECK (length(btrim("title")) > 0),
    CONSTRAINT "DisplayMediaPlaylist_defaultDisplaySeconds_check" CHECK (
        "defaultDisplaySeconds" BETWEEN 1 AND 86400
    )
);

CREATE TABLE "DisplayMediaPlaylistItem" (
    "id" UUID NOT NULL,
    "playlistId" UUID NOT NULL,
    "mediaId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DisplayMediaPlaylistItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DisplayMedia_sha256_key" ON "DisplayMedia"("sha256");
CREATE UNIQUE INDEX "DisplayMedia_storageKey_key" ON "DisplayMedia"("storageKey");
CREATE INDEX "DisplayMedia_type_createdAt_idx" ON "DisplayMedia"("type", "createdAt");
CREATE INDEX "DisplayMediaPlaylist_updatedAt_idx" ON "DisplayMediaPlaylist"("updatedAt");
CREATE UNIQUE INDEX "DisplayMediaPlaylistItem_playlistId_position_key"
    ON "DisplayMediaPlaylistItem"("playlistId", "position");
CREATE INDEX "DisplayMediaPlaylistItem_mediaId_idx" ON "DisplayMediaPlaylistItem"("mediaId");

ALTER TABLE "DisplayMediaPlaylistItem"
    ADD CONSTRAINT "DisplayMediaPlaylistItem_playlistId_fkey"
    FOREIGN KEY ("playlistId") REFERENCES "DisplayMediaPlaylist"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DisplayMediaPlaylistItem"
    ADD CONSTRAINT "DisplayMediaPlaylistItem_mediaId_fkey"
    FOREIGN KEY ("mediaId") REFERENCES "DisplayMedia"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "Permission" ("code", "label", "useStorePermission")
VALUES
    ('display-media:consultar', 'Consultar midias e playlists de Displays', false),
    ('display-media:gerenciar', 'Gerenciar midias e playlists de Displays', false)
ON CONFLICT ("code") DO UPDATE SET
    "label" = EXCLUDED."label",
    "useStorePermission" = EXCLUDED."useStorePermission";
