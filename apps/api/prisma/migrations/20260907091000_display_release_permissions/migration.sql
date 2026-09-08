INSERT INTO "Permission" ("code", "label", "useStorePermission")
VALUES
  ('display-releases:consultar', 'Consultar versoes do PDT Display', false),
  ('display-releases:publicar', 'Publicar versoes do PDT Display', false),
  ('display-releases:baixar', 'Baixar versoes do PDT Display', false),
  ('display-releases:excluir', 'Excluir versoes do PDT Display', false)
ON CONFLICT ("code") DO UPDATE SET
  "label" = EXCLUDED."label",
  "useStorePermission" = EXCLUDED."useStorePermission";
