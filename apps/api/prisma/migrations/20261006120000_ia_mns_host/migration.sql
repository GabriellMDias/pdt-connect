-- Tela IA-MNS: permissão de acesso e parâmetros do host (guides/integration-identity.md).
INSERT INTO "Permission" ("code", "label", "useStorePermission")
VALUES
  ('ia-mns:acessar', 'Acessar o IA-MNS', false)
ON CONFLICT ("code") DO UPDATE SET
  "label" = EXCLUDED."label",
  "useStorePermission" = EXCLUDED."useStorePermission";

INSERT INTO "ParameterGroup" ("code", "name", "description")
VALUES (
  'ia_mns',
  'IA-MNS',
  'Parâmetros da tela IA-MNS dentro do PDT Connect'
)
ON CONFLICT ("code") DO UPDATE SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description";

INSERT INTO "ParameterDefinition" (
  "code",
  "description",
  "type",
  "scope",
  "groupId",
  "createdAt",
  "updatedAt"
)
SELECT
  definition."code",
  definition."description",
  'STRING'::"ParameterType",
  'GLOBAL'::"ParameterScope",
  parameter_group."id",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM (
  VALUES
    ('IA_MNS_URL', 'Endereço do IA-MNS (origem HTTPS, sem caminho nem barra final)'),
    ('IA_MNS_CLIENT_ID', 'ID do cliente IA-MNS cadastrado em PDT_IDENTITY_CLIENTS'),
    ('IA_MNS_REDIRECT_URI', 'Callback do IA-MNS cadastrado para esse cliente em PDT_IDENTITY_CLIENTS')
) AS definition("code", "description")
CROSS JOIN "ParameterGroup" parameter_group
WHERE parameter_group."code" = 'ia_mns'
ON CONFLICT ("code") DO UPDATE SET
  "description" = EXCLUDED."description",
  "type" = EXCLUDED."type",
  "scope" = EXCLUDED."scope",
  "groupId" = EXCLUDED."groupId",
  "updatedAt" = CURRENT_TIMESTAMP;

INSERT INTO "ParameterValue" ("definitionId", "tenantKey", "value")
SELECT "id", 'GLOBAL', CASE "code" WHEN 'IA_MNS_CLIENT_ID' THEN 'ia-mns' ELSE '' END
FROM "ParameterDefinition"
WHERE "code" IN ('IA_MNS_URL', 'IA_MNS_CLIENT_ID', 'IA_MNS_REDIRECT_URI')
ON CONFLICT ("definitionId", "tenantKey") DO NOTHING;
