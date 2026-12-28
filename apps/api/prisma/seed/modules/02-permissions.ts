import { prisma } from "../helpers";
import { registerMissingPermissions } from "../../../src/permissions/permission-catalog";

export default async function seedPermissions() {
  const inserted = await registerMissingPermissions(prisma);
  console.log(`• permissions: ${inserted} novas permissões cadastradas`);
}
