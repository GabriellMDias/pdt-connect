import { ForbiddenException } from "@nestjs/common";
import { ReportEmailSchedulesService } from "./report-email-schedules.service";

describe("ReportEmailSchedulesService access", () => {
  function setup() {
    const prisma = {
      report: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
      reportEmailSchedule: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      reportEmailDelivery: {
        findMany: jest.fn(),
      },
      userPermission: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
    };
    return {
      prisma,
      service: new ReportEmailSchedulesService(
        prisma as never,
        {} as never,
        {} as never,
      ),
    };
  }

  it("lists open reports and only protected reports granted to the configurator", async () => {
    const ctx = setup();
    ctx.prisma.report.findMany.mockResolvedValue([
      {
        id: "open",
        key: "open",
        name: "Aberto",
        description: null,
        controlAccess: false,
        permissionCode: null,
      },
      {
        id: "allowed",
        key: "allowed",
        name: "Permitido",
        description: null,
        controlAccess: true,
        permissionCode: "reports:run:allowed",
      },
      {
        id: "denied",
        key: "denied",
        name: "Negado",
        description: null,
        controlAccess: true,
        permissionCode: "reports:run:denied",
      },
    ]);
    ctx.prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "reports:run:allowed" } },
    ]);

    await expect(ctx.service.publishedReports(21)).resolves.toEqual([
      expect.objectContaining({ id: "open" }),
      expect.objectContaining({ id: "allowed" }),
    ]);
  });

  it("keeps the global admin id=0 bypass", async () => {
    const ctx = setup();
    ctx.prisma.report.findMany.mockResolvedValue([
      {
        id: "protected",
        key: "protected",
        name: "Protegido",
        description: null,
        controlAccess: true,
        permissionCode: "reports:run:protected",
      },
    ]);

    await expect(ctx.service.publishedReports(0)).resolves.toEqual([
      expect.objectContaining({ id: "protected" }),
    ]);
    expect(ctx.prisma.userPermission.findMany).not.toHaveBeenCalled();
  });

  it("rejects configuration of a protected report without its dynamic permission", async () => {
    const ctx = setup();
    ctx.prisma.report.findFirst.mockResolvedValue({
      id: "protected",
      key: "protected",
      name: "Protegido",
      controlAccess: true,
      permissionCode: "reports:run:protected",
      publishedVersion: {
        id: "version",
        version: 1,
        status: "PUBLISHED",
        parameters: [],
      },
    });
    ctx.prisma.userPermission.findFirst.mockResolvedValue(null);

    await expect(
      ctx.service.reportDefinition("protected", 21),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("filters schedule listings by the report dynamic permission", async () => {
    const ctx = setup();
    ctx.prisma.reportEmailSchedule.findMany.mockResolvedValue([
      {
        id: "open",
        report: { controlAccess: false, permissionCode: null },
      },
      {
        id: "allowed",
        report: {
          controlAccess: true,
          permissionCode: "reports:run:allowed",
        },
      },
      {
        id: "denied",
        report: {
          controlAccess: true,
          permissionCode: "reports:run:denied",
        },
      },
    ]);
    ctx.prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "reports:run:allowed" } },
    ]);

    await expect(ctx.service.list(21)).resolves.toEqual([
      expect.objectContaining({ id: "open" }),
      expect.objectContaining({ id: "allowed" }),
    ]);
  });

  it("protects delivery history with the report dynamic permission", async () => {
    const ctx = setup();
    ctx.prisma.reportEmailSchedule.findUnique.mockResolvedValue({
      id: "schedule",
      report: {
        controlAccess: true,
        permissionCode: "reports:run:protected",
      },
    });
    ctx.prisma.userPermission.findFirst.mockResolvedValue(null);

    await expect(ctx.service.deliveries("schedule", 21)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(ctx.prisma.reportEmailDelivery.findMany).not.toHaveBeenCalled();
  });
});
