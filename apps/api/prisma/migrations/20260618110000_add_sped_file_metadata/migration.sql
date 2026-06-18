ALTER TABLE "ArquivoAnalise"
ADD COLUMN "arquivoNomeArmazenado" TEXT,
ADD COLUMN "caminhoRelativo" TEXT,
ADD COLUMN "tamanhoBytes" INTEGER,
ADD COLUMN "mimeType" TEXT,
ADD COLUMN "hashSha256" TEXT;
