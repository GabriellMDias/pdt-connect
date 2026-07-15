import type { LocalPermissionScope } from '@/src/features/bootstrap/types';

export function hasLocalPermission(input: {
  userId: number;
  scopes: readonly LocalPermissionScope[];
  permissionCode: string;
  storeId?: number | null;
}): boolean {
  if (input.userId === 0) return true;
  const matching = input.scopes.filter(
    (scope) =>
      scope.permissionCode === '*' || scope.permissionCode === input.permissionCode,
  );
  if (matching.length === 0) return false;
  if (matching.some((scope) => scope.globalAccess || !scope.useStorePermission)) {
    return true;
  }
  return (
    input.storeId != null && matching.some((scope) => scope.storeId === input.storeId)
  );
}
