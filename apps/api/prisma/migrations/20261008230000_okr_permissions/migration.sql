-- Keep grants independent of seed order; preserve existing scopes and inactive permissions.
INSERT INTO "Permission" ("code", "label", "useStorePermission")
VALUES
  ('okr-compradores:consultar', 'Consultar OKR de Compras', true),
  ('okr-compradores:editar-metas', 'Editar metas do OKR de Compras', false)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "UserPermission" ("userId", "permissionId", "storeId")
SELECT grant_user."userId", permission."id", NULL::INTEGER
FROM (VALUES
  (2, 'okr-compradores:consultar'),
  (3, 'okr-compradores:consultar'),
  (9, 'okr-compradores:consultar'),
  (2, 'okr-compradores:editar-metas'),
  (3, 'okr-compradores:editar-metas')
) AS grant_user("userId", "permissionCode")
JOIN "User" ON "User"."id" = grant_user."userId"
JOIN "Permission" permission ON permission."code" = grant_user."permissionCode"
WHERE NOT EXISTS (
  SELECT 1 FROM "UserPermission" existing
  WHERE existing."userId" = grant_user."userId"
    AND existing."permissionId" = permission."id"
);
