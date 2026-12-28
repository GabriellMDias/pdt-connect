import type { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function validatePermissionCatalog(entries: unknown) {
  if (!Array.isArray(entries) || !entries.length) {
    throw new Error("Catálogo de permissões vazio ou inválido.");
  }
  const seen = new Set<string>();
  for (const entry of entries) {
    const { code, label, useStorePermission } = entry ?? {};
    if (
      typeof code !== "string" || !code.trim() || code !== code.trim() ||
      typeof label !== "string" || !label.trim() ||
      (useStorePermission !== undefined && typeof useStorePermission !== "boolean") ||
      seen.has(code)
    ) {
      throw new Error("Permissão inválida ou duplicada no catálogo.");
    }
    seen.add(code);
  }
}

export async function registerMissingPermissions(prisma: Pick<PrismaClient, "$executeRaw">) {
  // Both src/permissions (seed) and dist/permissions (API) use the same packaged catalog.
  const catalog = readFileSync(join(__dirname, "../../prisma/seed/jsons/permissions.json"), "utf8");
  validatePermissionCatalog(JSON.parse(catalog));

  // Avoid consuming IDs on restart. The unique code also arbitrates concurrent starts.
  return prisma.$executeRaw`
    INSERT INTO "Permission" (code, label, "useStorePermission")
    SELECT p.code, p.label, COALESCE(p."useStorePermission", false)
    FROM jsonb_to_recordset(${catalog}::jsonb)
      AS p(code text, label text, "useStorePermission" boolean)
    WHERE NOT EXISTS (SELECT 1 FROM "Permission" existing WHERE existing.code = p.code)
    ORDER BY p.code
    ON CONFLICT (code) DO NOTHING
  `;
}
