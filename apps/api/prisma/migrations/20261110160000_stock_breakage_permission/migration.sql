INSERT INTO "Permission" ("code", "label", "useStorePermission")
VALUES ('stock-breakage:lancar', 'Lançar Quebra de Estoque', true)
ON CONFLICT ("code") DO UPDATE
SET "label" = EXCLUDED."label", "useStorePermission" = EXCLUDED."useStorePermission";
