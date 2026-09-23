import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import {
  ReportExecutionStatus,
  ReportOutputType,
  ReportVersionStatus,
} from "@prisma/client";
import { ReportExecutionEngineService } from "./report-execution-engine.service";

const version = (id: string, status: ReportVersionStatus, sqlText: string) => ({
  id,
  reportId: "report-1",
  version: status === ReportVersionStatus.DRAFT ? 2 : 1,
  status,
  sqlText,
  pageConfig: {
    format: "A4",
    orientation: "portrait",
    widthPx: 794,
    heightPx: 1123,
    marginTop: 20,
    marginRight: 20,
    marginBottom: 20,
    marginLeft: 20,
  },
  layout: {
    bands: [{ id: "detail", type: "detail", height: 20, components: [] }],
  },
  parameters: [],
  fields: [{ name: "id", label: "ID", type: "INTEGER" }],
  variables: [],
  groups: [],
});

describe("ReportExecutionEngineService", () => {
  function setup(controlAccess = false) {
    const draft = version(
      "draft-2",
      ReportVersionStatus.DRAFT,
      "select 2 as id",
    );
    const published = version(
      "published-1",
      ReportVersionStatus.PUBLISHED,
      "select 1 as id",
    );
    const report = {
      id: "report-1",
      key: "sales",
      name: "Sales",
      active: true,
      dataSource: "PDT_CONNECT",
      controlAccess,
      permissionCode: "reports.dynamic.sales",
      draftVersion: draft,
      publishedVersion: published,
    };
    const prisma = {
      report: {
        findFirst: jest.fn().mockResolvedValue(report),
      },
      reportLauncher: {
        findUnique: jest.fn().mockResolvedValue({
          id: "11111111-1111-4111-8111-111111111111",
          label: "Sales by store",
          enabled: true,
          parameterPreset: { store: 7 },
          report,
        }),
      },
      userPermission: {
        findFirst: jest
          .fn()
          .mockResolvedValue(controlAccess ? null : { id: 1 }),
      },
      reportExecution: {
        create: jest.fn().mockResolvedValue({ id: "execution-1" }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const parameters = { resolve: jest.fn().mockResolvedValue({}) };
    const sql = {
      executeValues: jest
        .fn()
        .mockResolvedValue({ fields: [{ name: "id" }], rows: [{ id: 1 }] }),
    };
    const calculations = {
      calculate: jest.fn().mockReturnValue({
        rows: [{ id: 1 }],
        reportVariables: {},
        blocks: [],
      }),
    };
    const renderer = {
      render: jest.fn().mockReturnValue({
        html: "<html></html>",
        pageCount: 1,
        pageConfig: published.pageConfig,
      }),
    };
    const config = { get: jest.fn() };
    return {
      report,
      config,
      prisma,
      parameters,
      sql,
      calculations,
      renderer,
      service: new ReportExecutionEngineService(
        prisma as never,
        config as never,
        parameters as never,
        sql as never,
        calculations as never,
        renderer as never,
      ),
    };
  }

  it("uses PUBLISHED for runtime and records a successful history entry", async () => {
    const ctx = setup();
    const result = await ctx.service.execute({
      reportKey: "sales",
      versionMode: "PUBLISHED",
      outputType: ReportOutputType.LAUNCHER,
      parameters: {},
      userId: 1,
      access: "runtime",
    });

    expect(ctx.sql.executeValues).toHaveBeenCalledWith(
      "PDT_CONNECT",
      "select 1 as id",
      expect.any(Array),
      {},
      5001,
    );
    expect(result.version.id).toBe("published-1");
    expect(ctx.prisma.reportExecution.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "execution-1" },
        data: expect.objectContaining({ rowCount: 1 }),
      }),
    );
  });

  it("uses DRAFT only for designer preview", async () => {
    const ctx = setup();
    await ctx.service.execute({
      reportId: "report-1",
      versionMode: "DRAFT",
      outputType: ReportOutputType.PREVIEW,
      parameters: {},
      userId: 1,
      access: "designer",
    });
    expect(ctx.sql.executeValues).toHaveBeenCalledWith(
      "PDT_CONNECT",
      "select 2 as id",
      expect.any(Array),
      {},
      2001,
    );
  });

  it("rejects a Count variable referencing a removed field instead of silently returning zero", async () => {
    const ctx = setup();
    ctx.report.publishedVersion.variables = [
      {
        name: "countMissing",
        calculation: "count",
        fieldName: "removed",
        resetType: "report",
      },
    ] as never;
    await expect(
      ctx.service.execute({
        reportKey: "sales",
        versionMode: "PUBLISHED",
        outputType: ReportOutputType.LAUNCHER,
        parameters: {},
        userId: 1,
        access: "runtime",
      }),
    ).rejects.toThrow("countMissing -> removed");
    expect(ctx.calculations.calculate).not.toHaveBeenCalled();
  });

  it("rejects oversized query results before calculations and HTML rendering", async () => {
    const ctx = setup();
    ctx.config.get.mockImplementation((key: string) =>
      key === "REPORT_MAX_RESULT_BYTES" ? 1_024 : undefined,
    );
    ctx.sql.executeValues.mockResolvedValue({
      fields: [{ name: "id" }],
      rows: [{ id: "x".repeat(2_000) }],
    });

    await expect(
      ctx.service.execute({
        reportKey: "sales",
        versionMode: "PUBLISHED",
        outputType: ReportOutputType.LAUNCHER,
        parameters: {},
        userId: 1,
        access: "runtime",
      }),
    ).rejects.toThrow("excede o limite");
    expect(ctx.calculations.calculate).not.toHaveBeenCalled();
    expect(ctx.renderer.render).not.toHaveBeenCalled();
  });

  it.each([
    ReportOutputType.PREVIEW,
    ReportOutputType.PDF,
    ReportOutputType.LAUNCHER,
    ReportOutputType.SCHEDULED_EMAIL,
  ])(
    "rejects truncated %s results before computing incomplete totals",
    async (outputType) => {
      const ctx = setup();
      ctx.config.get.mockReturnValue(2);
      ctx.sql.executeValues.mockResolvedValue({
        fields: [{ name: "id" }],
        rows: [{ id: 1 }, { id: 2 }, { id: 3 }],
      });
      await expect(
        ctx.service.execute({
          reportKey: "sales",
          versionMode: "PUBLISHED",
          outputType,
          userId: 1,
          access: "runtime",
        }),
      ).rejects.toThrow("limite de 2 linhas");
      expect(ctx.sql.executeValues).toHaveBeenCalledWith(
        "PDT_CONNECT",
        "select 1 as id",
        expect.any(Array),
        {},
        3,
      );
      expect(ctx.calculations.calculate).not.toHaveBeenCalled();
      expect(ctx.renderer.render).not.toHaveBeenCalled();
      expect(ctx.prisma.reportExecution.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: ReportExecutionStatus.FAILED,
          }),
        }),
      );
    },
  );

  it.each([
    ["invalid", 5001],
    [50000, 50000],
  ])(
    "uses a bounded row limit for configuration %s",
    async (configured, queryLimit) => {
      const ctx = setup();
      ctx.config.get.mockImplementation((key: string) =>
        key === "REPORT_EXECUTION_MAX_ROWS" ? configured : undefined,
      );
      await ctx.service.execute({
        reportKey: "sales",
        versionMode: "PUBLISHED",
        outputType: ReportOutputType.LAUNCHER,
        userId: 1,
        access: "runtime",
      });
      expect(ctx.sql.executeValues).toHaveBeenCalledWith(
        "PDT_CONNECT",
        "select 1 as id",
        expect.any(Array),
        {},
        queryLimit,
      );
    },
  );

  it("uses the group bands edited in the layout as the execution source of truth", async () => {
    const ctx = setup();
    const staleHeader = {
      id: "group-header-store",
      type: "groupHeader:store",
      height: 30,
      enabled: true,
      components: [],
    };
    const footer = {
      id: "group-footer-store",
      type: "groupFooter:store",
      height: 20,
      enabled: true,
      components: [],
    };
    const editedHeader = {
      ...staleHeader,
      height: 60,
      components: [{ id: "title", type: "staticText" }],
    };
    ctx.report.publishedVersion.groups = [
      {
        id: "store",
        name: "store",
        fieldName: "id",
        sortDirection: "asc",
        enabled: true,
        headerBand: staleHeader,
        footerBand: footer,
      },
    ];
    ctx.report.publishedVersion.layout.bands.push(editedHeader, footer);

    await ctx.service.execute({
      reportKey: "sales",
      versionMode: "PUBLISHED",
      outputType: ReportOutputType.LAUNCHER,
      parameters: {},
      userId: 1,
      access: "runtime",
    });

    const executionGroups = ctx.calculations.calculate.mock.calls[0][2];
    expect(executionGroups[0].headerBand).toEqual(editedHeader);
  });

  it("blocks direct runtime access before query execution when the dynamic permission is absent", async () => {
    const ctx = setup(true);
    await expect(
      ctx.service.execute({
        reportKey: "sales",
        versionMode: "PUBLISHED",
        outputType: ReportOutputType.LAUNCHER,
        parameters: {},
        userId: 9,
        access: "runtime",
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(ctx.sql.executeValues).not.toHaveBeenCalled();
    expect(ctx.prisma.reportExecution.create).not.toHaveBeenCalled();
  });

  it("allows an authorized user to execute a protected published report", async () => {
    const ctx = setup(true);
    ctx.prisma.userPermission.findFirst.mockResolvedValue({ id: 99 });

    await expect(
      ctx.service.execute({
        reportKey: "sales",
        versionMode: "PUBLISHED",
        outputType: ReportOutputType.LAUNCHER,
        parameters: {},
        userId: 21,
        access: "runtime",
      }),
    ).resolves.toMatchObject({ version: { id: "published-1" } });

    expect(ctx.prisma.userPermission.findFirst).toHaveBeenCalledWith({
      where: {
        userId: 21,
        permission: {
          code: "reports.dynamic.sales",
          active: true,
        },
      },
      select: { id: true },
    });
    expect(ctx.sql.executeValues).toHaveBeenCalledTimes(1);
  });

  it("preserves the global admin id=0 bypass", async () => {
    const ctx = setup(true);
    await expect(
      ctx.service.execute({
        reportKey: "sales",
        versionMode: "PUBLISHED",
        outputType: ReportOutputType.LAUNCHER,
        parameters: {},
        userId: 0,
        access: "runtime",
      }),
    ).resolves.toBeDefined();
    expect(ctx.prisma.userPermission.findFirst).not.toHaveBeenCalled();
  });

  it("rejects DRAFT for scheduled/runtime contexts before reading a report", async () => {
    const ctx = setup();
    await expect(
      ctx.service.execute({
        reportId: "report-1",
        versionMode: "DRAFT",
        outputType: ReportOutputType.SCHEDULED_EMAIL,
        parameters: {},
        userId: 1,
        access: "scheduled",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(ctx.prisma.report.findFirst).not.toHaveBeenCalled();
  });

  it("records parameter validation failures without persisting secrets", async () => {
    const ctx = setup();
    ctx.parameters.resolve.mockRejectedValue(
      new BadRequestException("Parâmetro inválido."),
    );
    await expect(
      ctx.service.execute({
        reportKey: "sales",
        versionMode: "PUBLISHED",
        outputType: ReportOutputType.LAUNCHER,
        parameters: {
          password: "segredo",
          customerEmail: "cliente@example.com",
          store: 7,
        },
        userId: 1,
        access: "runtime",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(ctx.prisma.reportExecution.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          parameters: {
            password: "[REDACTED]",
            customerEmail: "[REDACTED]",
            store: 7,
          },
        }),
      }),
    );
    expect(ctx.prisma.reportExecution.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: ReportExecutionStatus.FAILED,
          errorCode: "HTTP_400",
        }),
      }),
    );
  });

  it("resolves a direct Launcher URL and enforces its parameter preset", async () => {
    const ctx = setup();
    await ctx.service.execute({
      launcherId: "11111111-1111-4111-8111-111111111111",
      versionMode: "PUBLISHED",
      outputType: ReportOutputType.LAUNCHER,
      parameters: { store: 99 },
      userId: 1,
      access: "runtime",
    });

    expect(ctx.parameters.resolve).toHaveBeenCalledWith(
      expect.any(Array),
      { store: 7 },
      1,
      "reports.dynamic.sales",
    );
  });

  it("blocks a direct URL when the Launcher is disabled", async () => {
    const ctx = setup();
    ctx.prisma.reportLauncher.findUnique.mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
      enabled: false,
      report: { active: true, publishedVersion: {} },
    });

    await expect(
      ctx.service.launcherDefinition("11111111-1111-4111-8111-111111111111", 1),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("blocks a direct URL when report is inactive or unpublished", async () => {
    const ctx = setup();
    ctx.prisma.reportLauncher.findUnique.mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
      enabled: true,
      report: { active: false, publishedVersion: null },
    });

    await expect(
      ctx.service.launcherDefinition("11111111-1111-4111-8111-111111111111", 1),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("enforces the dynamic permission on a direct Launcher URL", async () => {
    const ctx = setup(true);
    await expect(
      ctx.service.launcherDefinition("11111111-1111-4111-8111-111111111111", 9),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(ctx.prisma.userPermission.findFirst).toHaveBeenCalledWith({
      where: {
        userId: 9,
        permission: {
          code: "reports.dynamic.sales",
          active: true,
        },
      },
      select: { id: true },
    });
  });
});
