import { registerMissingPermissions, validatePermissionCatalog } from "./permission-catalog";

describe("static permission catalog", () => {
  const entry = { code: "example:read", label: "Consultar" };

  it("validates the release catalog before writing", async () => {
    const execute = jest.fn().mockResolvedValue(1);
    await expect(registerMissingPermissions({ $executeRaw: execute })).resolves.toBe(1);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid entries and ambiguous scope", () => {
    for (const entries of [
      null, [], [null], [{ ...entry, code: " " }], [{ ...entry, label: "" }],
      [{ ...entry, useStorePermission: "false" }],
      [entry, { ...entry, useStorePermission: true }],
    ]) {
      expect(() => validatePermissionCatalog(entries)).toThrow();
    }
  });
});
