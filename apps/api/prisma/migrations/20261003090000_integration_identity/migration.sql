ALTER TABLE "User" ADD COLUMN "identitySubject" UUID NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX "User_identitySubject_key" ON "User"("identitySubject");

CREATE TABLE "IntegrationSession" (
    "id" UUID NOT NULL,
    "codeHash" TEXT NOT NULL,
    "accessTokenHash" TEXT,
    "clientId" TEXT NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "codeChallenge" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "credentialVersion" INTEGER NOT NULL,
    "codeExpiresAt" TIMESTAMP(3) NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    CONSTRAINT "IntegrationSession_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "IntegrationSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "IntegrationSession_codeHash_key" ON "IntegrationSession"("codeHash");
CREATE UNIQUE INDEX "IntegrationSession_accessTokenHash_key" ON "IntegrationSession"("accessTokenHash");
CREATE INDEX "IntegrationSession_codeExpiresAt_idx" ON "IntegrationSession"("codeExpiresAt");
CREATE INDEX "IntegrationSession_tokenExpiresAt_idx" ON "IntegrationSession"("tokenExpiresAt");
