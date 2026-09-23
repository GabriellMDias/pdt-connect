import { ReportLaunchersService } from "./report-launchers.service";

const launcher = (
  id: string,
  parentMenuKey: string,
  controlAccess: boolean,
) => ({
  id,
  launcherKey: `report-launcher:${id}`,
  parentMenuKey,
  label: `Launcher ${id}`,
  description: "Descrição",
  iconKey: "assessment",
  sortOrder: 10,
  keywords: ["vendas"],
  report: {
    key: "sales",
    controlAccess,
    permissionCode: "reports:execute:report-1",
  },
});

describe("ReportLaunchersService", () => {
  it("validates presets against the published schema used by the launcher", async () => {
    const prisma = {
      report: {
        findUnique: jest.fn().mockResolvedValue({
          id: "report-1",
          draftVersion: { parameters: [{ name: "draftOnly" }] },
          publishedVersion: { parameters: [{ name: "store" }] },
        }),
      },
      reportLauncher: {
        create: jest
          .fn()
          .mockImplementation(({ data }) => Promise.resolve(data)),
      },
    };
    const service = new ReportLaunchersService(prisma as never);
    await expect(
      service.create("report-1", {
        label: "Vendas",
        parentMenuKey: "administrative",
        parameterPreset: { store: 7 },
      }),
    ).resolves.toEqual(
      expect.objectContaining({ parameterPreset: { store: 7 } }),
    );
    await expect(
      service.create("report-1", {
        label: "Vendas",
        parentMenuKey: "administrative",
        parameterPreset: { draftOnly: 7 },
      }),
    ).rejects.toThrow("inexistente");
    expect(prisma.reportLauncher.create).toHaveBeenCalledTimes(1);
  });

  function setup() {
    const prisma = {
      reportLauncher: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            launcher("launcher-a", "administrative", false),
            launcher("launcher-b", "settings.reports", true),
          ]),
      },
      userPermission: { findMany: jest.fn().mockResolvedValue([]) },
    };
    return {
      prisma,
      service: new ReportLaunchersService(prisma as never),
    };
  }

  it("returns only active published launchers allowed for the user", async () => {
    const ctx = setup();
    const result = await ctx.service.menu(7);

    expect(ctx.prisma.reportLauncher.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          enabled: true,
          report: {
            active: true,
            publishedVersionId: { not: null },
            publishedVersion: { status: "PUBLISHED" },
          },
        },
      }),
    );
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual(
      expect.objectContaining({
        id: "launcher-a",
        parentMenuKey: "administrative",
        path: "/reports/run/launcher-a",
        keywords: ["vendas"],
      }),
    );
  });

  it("returns controlled launchers when the user has the dynamic grant", async () => {
    const ctx = setup();
    ctx.prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "reports:execute:report-1" } },
    ]);
    const result = await ctx.service.menu(7);
    expect(result).toHaveLength(2);
    expect(result.map((item) => item.parentMenuKey)).toEqual([
      "administrative",
      "settings.reports",
    ]);
  });

  it("preserves the admin id=0 bypass without querying grants", async () => {
    const ctx = setup();
    await expect(ctx.service.menu(0)).resolves.toHaveLength(2);
    expect(ctx.prisma.userPermission.findMany).not.toHaveBeenCalled();
  });
});
