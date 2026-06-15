ALTER TABLE "User" ADD COLUMN "recebeNotificacaoAcoesAgendadas" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "DbScript" ADD COLUMN "notificarSucesso" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "DbScript" ADD COLUMN "notificarFalha" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "CodeJob" ADD COLUMN "notificarSucesso" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CodeJob" ADD COLUMN "notificarFalha" BOOLEAN NOT NULL DEFAULT false;
