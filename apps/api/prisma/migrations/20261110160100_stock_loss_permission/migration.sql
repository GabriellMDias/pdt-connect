INSERT INTO "Permission" ("code", "label", "useStorePermission")
VALUES ('stock-loss:lancar', 'Lançar Perda de Estoque', true)
ON CONFLICT ("code") DO UPDATE
SET "label" = EXCLUDED."label", "useStorePermission" = EXCLUDED."useStorePermission";
