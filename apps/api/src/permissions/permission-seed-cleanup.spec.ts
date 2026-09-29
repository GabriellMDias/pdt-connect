import { permissionSeedCleanupWhere } from "./permission-seed-cleanup";

describe("permissionSeedCleanupWhere", () => {
  it("limits strict seed cleanup to static permissions absent from the seed", () => {
    expect(permissionSeedCleanupWhere(["users:consultar"])).toEqual({
      sourceType: "STATIC",
      code: { notIn: ["users:consultar"] },
    });
  });
});
