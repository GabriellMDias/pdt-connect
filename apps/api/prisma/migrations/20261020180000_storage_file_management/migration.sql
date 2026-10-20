INSERT INTO "Permission" ("code", "label", "useStorePermission", "groupPath") VALUES
  ('storage:consultar', 'Consultar todos os arquivos e o espaço do armazenamento', false, 'configuracoes/arquivos'),
  ('storage:enviar', 'Enviar arquivos gerais ao armazenamento', false, 'configuracoes/arquivos'),
  ('storage:baixar', 'Baixar e visualizar arquivos do armazenamento', false, 'configuracoes/arquivos'),
  ('storage:editar', 'Renomear arquivos gerais do armazenamento', false, 'configuracoes/arquivos'),
  ('storage:excluir', 'Excluir arquivos gerais do armazenamento', false, 'configuracoes/arquivos')
ON CONFLICT ("code") DO UPDATE SET
  "label" = EXCLUDED."label", "useStorePermission" = false, "groupPath" = EXCLUDED."groupPath";
