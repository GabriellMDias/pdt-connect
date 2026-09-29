/**
 * The JSON seed owns only static permissions. Report and Dashboard permissions
 * are created at runtime and must survive seed runs, along with their grants.
 */
export function permissionSeedCleanupWhere(codes: string[]) {
  return {
    sourceType: "STATIC" as const,
    code: { notIn: codes },
  };
}
