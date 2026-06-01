INSERT INTO "Permission" ("code", "label", "useStorePermission")
VALUES
  ('stock-consumption:consultar', 'Consultar Consumo de Estoque', true),
  ('stock-consumption:estornar', 'Estornar Consumo de Estoque', true)
ON CONFLICT ("code") DO UPDATE
SET
  "label" = EXCLUDED."label",
  "useStorePermission" = EXCLUDED."useStorePermission";
