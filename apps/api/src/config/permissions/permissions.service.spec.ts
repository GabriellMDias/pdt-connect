import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { PermissionsService } from "./permissions.service";

describe("PermissionsService", () => {
  function setup(grant: { id: number } | null = null) {
    const prisma = {
      userPermission: {
        findFirst: jest.fn().mockResolvedValue(grant),
      },
    };
    return {
      prisma,
      service: new PermissionsService(prisma as never),
    };
  }

  it("allows users to read their own grants", async () => {
    const ctx = setup();
    await expect(
      ctx.service.assertCanReadUserPermissions(7, 7),
    ).resolves.toBeUndefined();
    expect(ctx.prisma.userPermission.findFirst).not.toHaveBeenCalled();
  });

  it("preserves the admin id=0 bypass", async () => {
    const ctx = setup();
    await expect(
      ctx.service.assertCanReadUserPermissions(0, 7),
    ).resolves.toBeUndefined();
  });

  it.each([undefined, null, "false", 0])(
    "rejects implicit intent (%p) even when called without the HTTP validation pipe",
    async (enable) => {
      const { service } = setup();
      await expect(service.updateUserPermission(7, {
        permissionsCode: ["synthetic:read"], enable: enable as never,
      })).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it("requires an active management permission to inspect another user", async () => {
    const ctx = setup();
    await expect(
      ctx.service.assertCanReadUserPermissions(8, 7),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(ctx.prisma.userPermission.findFirst).toHaveBeenCalledWith({
      where: {
        userId: 8,
        permission: {
          code: { in: ["permissions:consultar", "permissions:editar"] },
          active: true,
        },
      },
      select: { id: true },
    });
  });
});
