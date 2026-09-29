import { BadRequestException, ConflictException } from "@nestjs/common";
import {
  assertLauncherMenuKey,
  LauncherMenuService,
} from "./launcher-menu.service";

describe("LauncherMenuService", () => {
  it("accepts nested static and persisted dynamic destinations", async () => {
    const prisma = {
      launcherMenuSection: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({ id: "section-id" })
          .mockResolvedValueOnce(null),
      },
    };
    await expect(
      assertLauncherMenuKey(prisma as never, "settings.registration"),
    ).resolves.toBeUndefined();
    expect(prisma.launcherMenuSection.findUnique).not.toHaveBeenCalled();
    await expect(
      assertLauncherMenuKey(prisma as never, "menu-section:existing"),
    ).resolves.toBeUndefined();
    await expect(
      assertLauncherMenuKey(prisma as never, "missing"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("creates a stable root section shared by both Launcher types", async () => {
    const prisma = {
      launcherMenuSection: {
        create: jest
          .fn()
          .mockImplementation(({ data }) => Promise.resolve(data)),
      },
    };
    const service = new LauncherMenuService(prisma as never);
    const result = await service.create({
      label: " Relatórios ",
      parentMenuKey: null,
      iconKey: "assessment",
      sortOrder: 2,
    });
    expect(result).toEqual(
      expect.objectContaining({
        label: "Relatórios",
        parentMenuKey: null,
        sortOrder: 2,
      }),
    );
    expect(result.key).toBe(`menu-section:${result.id}`);
  });

  it("rejects moving a section under its own descendant", async () => {
    const prisma = {
      launcherMenuSection: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({ id: "root-id", key: "menu-section:root" })
          .mockResolvedValueOnce({ id: "child-id" }),
        findMany: jest.fn().mockResolvedValue([
          { key: "menu-section:root", parentMenuKey: null },
          { key: "menu-section:child", parentMenuKey: "menu-section:root" },
        ]),
        update: jest.fn(),
      },
    };
    const service = new LauncherMenuService(prisma as never);
    await expect(
      service.update("root-id", { parentMenuKey: "menu-section:child" }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.launcherMenuSection.update).not.toHaveBeenCalled();
  });

  it("does not remove sections containing Reports or Dashboards", async () => {
    const prisma = {
      launcherMenuSection: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: "section-id", key: "menu-section:used" }),
        count: jest.fn().mockResolvedValue(0),
        delete: jest.fn(),
      },
      reportLauncher: { count: jest.fn().mockResolvedValue(1) },
      dashboardLauncher: { count: jest.fn().mockResolvedValue(0) },
    };
    const service = new LauncherMenuService(prisma as never);
    await expect(service.remove("section-id")).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.launcherMenuSection.delete).not.toHaveBeenCalled();
  });
});
