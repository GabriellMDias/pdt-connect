import { ForbiddenException } from "@nestjs/common";
import { PermissionsGuard } from "./permissions.guard";

describe("PermissionsGuard", () => {
  function context(userId: number) {
    const handler = () => undefined;
    const controller = class TestController {};
    return {
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({
        getRequest: () => ({ user: { id: userId } }),
      }),
    };
  }

  it("reads controller-level permissions and accepts only active grants", async () => {
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValueOnce(["reports:manter"])
        .mockReturnValueOnce([]),
    };
    const prisma = {
      userPermission: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const guard = new PermissionsGuard(reflector as never, prisma as never);

    await expect(guard.canActivate(context(7) as never)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.userPermission.findMany).toHaveBeenCalledWith({
      where: {
        userId: 7,
        permission: { code: { in: ["reports:manter"] }, active: true },
      },
      select: { permission: { select: { code: true } } },
    });
  });

  it("preserves the admin id=0 bypass", async () => {
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValueOnce(["reports:manter"])
        .mockReturnValueOnce([]),
    };
    const prisma = {
      userPermission: { findMany: jest.fn() },
    };
    const guard = new PermissionsGuard(reflector as never, prisma as never);

    await expect(guard.canActivate(context(0) as never)).resolves.toBe(true);
    expect(prisma.userPermission.findMany).not.toHaveBeenCalled();
  });
});
