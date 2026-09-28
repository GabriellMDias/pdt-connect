import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { DashboardService } from "./dashboard.service";
import { ReportSqlService } from "src/report-builder/report-sql.service";
import { validateDashboardDefinition } from "./dashboard.validation";
import { SaveDashboardDto } from "./dashboard.dto";
import { dashboardTableConfig } from "./dashboard-table.config";
import { ReportParametersService } from "src/report-builder/report-parameters.service";
import { Prisma } from "@prisma/client";
import { DASHBOARD_PDF_MAX_ROWS } from "./dashboard-table-export";

function fixture() {
  const component = {
    key: "sales",
    title: "Sales",
    type: "TABLE",
    x: 0,
    y: 0,
    width: 12,
    height: 300,
    sortOrder: 0,
    sqlText: "select :store::int as id",
    text: "",
    fields: [{ name: "id", pgTypeId: 23 }],
  };
  const version = {
    id: "published",
    version: 1,
    revision: 2,
    status: "PUBLISHED",
    parameters: [{ name: "store", type: "integer", required: true }],
    levels: [
      {
        key: "main",
        name: "Main",
        sortOrder: 0,
        arguments: [] as Array<{
          name: string;
          type: "integer";
          required: boolean;
        }>,
        components: [component],
      },
    ],
  };
  const dashboard = {
    id: "dashboard",
    key: "sales-dashboard",
    name: "Sales",
    active: true,
    dataSource: "PDT_CONNECT",
    controlAccess: true,
    permissionCode: "dashboards:execute:uuid",
    versions: [version],
  };
  const launcher = {
    id: "launcher",
    enabled: true,
    dashboard,
    parameterPreset: { store: 1 },
  };
  const prisma = {
    dashboardLauncher: {
      findUnique: jest.fn().mockResolvedValue(launcher),
      findMany: jest.fn().mockResolvedValue([]),
    },
    dashboard: {
      findUnique: jest.fn().mockResolvedValue(dashboard),
      create: jest.fn().mockResolvedValue(dashboard),
      update: jest.fn().mockResolvedValue(dashboard),
    },
    dashboardVersion: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      findFirstOrThrow: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    dashboardLevel: { deleteMany: jest.fn(), create: jest.fn() },
    userPermission: {
      findFirst: jest.fn().mockResolvedValue({ id: 1 }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    permission: { upsert: jest.fn().mockResolvedValue({ id: 1 }) },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((fn) => fn(prisma));
  const sql = {
    executeDistinctValues: jest
      .fn()
      .mockResolvedValue({ values: [1, null], hasMore: true }),
    executeExportValues: jest.fn().mockResolvedValue({
      rows: [{ id: 1 }],
      fields: [{ name: "id", dataTypeId: 23 }],
    }),
    executeBlockValues: jest.fn().mockResolvedValue({
      rows: [{ id: 1 }],
      fields: [{ name: "id", dataTypeId: 23 }],
      hasMore: true,
      total: 100000,
      aggregates: {},
    }),
    executeValues: jest.fn().mockResolvedValue({
      rows: [{ id: 1 }],
      fields: [{ name: "id", dataTypeId: 23 }],
    }),
    validate: jest.fn().mockReturnValue({ parameterNames: ["store"] }),
    parameterNames: jest.fn().mockReturnValue(["store"]),
  };
  const parameters = {
    resolve: jest.fn().mockResolvedValue({ store: 1 }),
    options: jest.fn().mockResolvedValue([]),
  };
  const service = new DashboardService(
    prisma as never,
    sql as never,
    parameters as never,
    {
      renderTable: jest.fn().mockResolvedValue(Buffer.from("%PDF-1.4")),
    } as never,
  );
  return {
    service,
    prisma,
    sql,
    parameters,
    launcher,
    dashboard,
    version,
    component,
  };
}

describe("Dashboard foundation", () => {
  it("uses launcher permission and pinned versions for distinct and full exports", async () => {
    const c = fixture();
    c.prisma.userPermission.findFirst.mockResolvedValueOnce(null as never);
    await expect(
      c.service.distinct(
        "launcher",
        "main",
        "sales",
        { field: "id", offset: 0, limit: 20 },
        1,
        true,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(c.sql.executeDistinctValues).not.toHaveBeenCalled();
    await expect(
      c.service.exportTable(
        "launcher",
        "main",
        "sales",
        { format: "XLSX", expectedVersionId: "old" },
        1,
        true,
      ),
    ).rejects.toThrow(ConflictException);
    expect(c.sql.executeExportValues).not.toHaveBeenCalled();
    const result = await c.service.distinct(
      "launcher",
      "main",
      "sales",
      {
        field: "id",
        offset: 0,
        limit: 20,
        parameters: { store: 999 },
        filters: [{ field: "id", operator: "notIn", values: [null] }],
      },
      1,
      true,
    );
    expect(result).toEqual({
      versionId: "published",
      values: [1, null],
      hasMore: true,
      offset: 0,
      limit: 20,
    });
    expect(c.parameters.resolve).toHaveBeenLastCalledWith(
      expect.any(Array),
      { store: 1 },
      1,
      "dashboards:execute:uuid",
    );
    await c.service.exportTable(
      "launcher",
      "main",
      "sales",
      {
        format: "PDF",
        filters: [{ field: "id", operator: "in", values: [1] }],
      },
      1,
      true,
    );
    expect(c.sql.executeExportValues).toHaveBeenCalledWith(
      "PDT_CONNECT",
      c.component.sqlText,
      expect.any(Array),
      { store: 1 },
      expect.objectContaining({
        filters: [{ field: "id", operator: "in", values: [1] }],
      }),
      DASHBOARD_PDF_MAX_ROWS,
    );
    expect(c.sql.executeBlockValues).not.toHaveBeenCalled();
  });

  it("returns a conflict for a duplicate key without creating its permission", async () => {
    const c = fixture();
    c.prisma.dashboard.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    await expect(
      c.service.create({
        key: "sales-dashboard",
        name: "Sales",
        dataSource: "PDT_CONNECT",
      }),
    ).rejects.toThrow("Já existe um dashboard com esta chave.");
    expect(c.prisma.permission.upsert).not.toHaveBeenCalled();
  });

  it("returns not found when updating or deactivating a missing dashboard", async () => {
    const c = fixture();
    c.prisma.dashboard.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Record not found", {
        code: "P2025",
        clientVersion: "test",
      }),
    );
    await expect(
      c.service.update("missing", { active: false }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(c.prisma.permission.upsert).not.toHaveBeenCalled();
  });

  it("creates a stable dynamic permission in the Dashboards catalog and updates its label/active state", async () => {
    const c = fixture();
    c.prisma.dashboard.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        ...data,
        active: true,
      }),
    );
    await c.service.create({
      key: "sales-dashboard",
      name: "Dashboard de Vendas",
      dataSource: "PDT_CONNECT",
      controlAccess: true,
    });
    const created = c.prisma.dashboard.create.mock.calls[0][0].data;
    expect(created.permissionCode).toMatch(
      /^dashboards:execute:[0-9a-f-]{36}$/,
    );
    expect(c.prisma.permission.upsert).toHaveBeenCalledWith({
      where: { code: created.permissionCode },
      create: expect.objectContaining({
        code: created.permissionCode,
        label: "Dashboard de Vendas",
        groupPath: "Dashboards",
        sourceType: "DASHBOARD",
        sourceId: created.id,
        active: true,
      }),
      update: expect.objectContaining({
        label: "Dashboard de Vendas",
        active: true,
      }),
    });
    c.prisma.dashboard.update.mockResolvedValue({
      ...c.dashboard,
      name: "Dashboard Financeiro",
      controlAccess: false,
    });
    await c.service.update("dashboard", {
      name: "Dashboard Financeiro",
      controlAccess: false,
    });
    expect(c.prisma.permission.upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { code: c.dashboard.permissionCode },
        update: expect.objectContaining({
          label: "Dashboard Financeiro",
          active: false,
        }),
      }),
    );
  });

  it("reuses the Report menu contract for multiple authorized Launchers", async () => {
    const c = fixture();
    const launcher = (
      id: string,
      parentMenuKey: string,
      sortOrder: number,
      dashboard = c.dashboard,
    ) => ({
      id,
      label: id,
      parentMenuKey,
      iconKey: "analytics",
      sortOrder,
      keywords: [],
      dashboard,
    });
    const denied = {
      ...c.dashboard,
      id: "denied",
      key: "finance",
      permissionCode: "dashboards:execute:denied",
    };
    const publicDashboard = {
      ...c.dashboard,
      id: "public",
      key: "public",
      controlAccess: false,
    };
    c.prisma.dashboardLauncher.findMany.mockResolvedValue([
      launcher("sales-main", "administrative", 1),
      launcher("sales-settings", "settings.reports", 2),
      launcher("finance", "financial", 3, denied),
      launcher("public", "stock", 4, publicDashboard),
    ]);
    c.prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: c.dashboard.permissionCode } },
    ]);
    const result = await c.service.menu(7);
    expect(result.map((item) => item.id)).toEqual([
      "sales-main",
      "sales-settings",
      "public",
    ]);
    expect(result[0]).toMatchObject({
      path: "/dashboards/run/sales-main",
      parentMenuKey: "administrative",
      dashboardKey: "sales-dashboard",
      iconKey: "analytics",
    });
    expect(c.prisma.dashboardLauncher.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          enabled: true,
          dashboard: {
            active: true,
            versions: { some: { status: "PUBLISHED" } },
          },
        },
      }),
    );
    expect((await c.service.menu(0)).map((item) => item.id)).toEqual([
      "sales-main",
      "sales-settings",
      "finance",
      "public",
    ]);
    expect(c.prisma.userPermission.findMany).toHaveBeenCalledTimes(1);
  });

  it("denies direct definitions and component queries without the dynamic grant", async () => {
    const c = fixture();
    c.prisma.userPermission.findFirst.mockResolvedValue(null);
    await expect(c.service.definition("launcher", 7)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      c.service.blocks(
        "launcher",
        "main",
        "sales",
        { offset: 0, limit: 20 },
        7,
        true,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      c.service.execute("launcher", "main", "sales", {}, 7, true),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      c.service.options("launcher", "store", 7, true),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(c.sql.executeBlockValues).not.toHaveBeenCalled();
    expect(c.sql.executeValues).not.toHaveBeenCalled();
    expect(c.parameters.options).not.toHaveBeenCalled();
  });

  it("never resolves arbitrary levels or components outside the published launcher snapshot", async () => {
    const c = fixture();
    await expect(
      c.service.blocks(
        "launcher",
        "unknown-level",
        "sales",
        { offset: 0, limit: 20 },
        7,
        true,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      c.service.execute("launcher", "main", "unknown-component", {}, 7, true),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(c.sql.executeBlockValues).not.toHaveBeenCalled();
    expect(c.sql.executeValues).not.toHaveBeenCalled();
  });

  it("queries published blocks with per-table source, metadata sorting and count only for pagination", async () => {
    const c = fixture();
    Object.assign(c.component, {
      dataSource: "VRMASTER",
      tableConfig: { stableSortField: "id" },
    });
    const result = await c.service.blocks(
      "launcher",
      "main",
      "sales",
      {
        offset: 40,
        limit: 20,
        parameters: { store: 99 },
        expectedVersionId: "published",
        sort: { field: "id", direction: "desc" },
        filters: [{ field: "id", operator: "gte", value: 10 }],
      },
      7,
      true,
    );
    expect(result).toMatchObject({
      versionId: "published",
      rows: [{ id: 1 }],
      total: 100000,
      offset: 40,
      limit: 20,
    });
    expect(c.sql.executeBlockValues).toHaveBeenCalledWith(
      "VRMASTER",
      c.component.sqlText,
      c.version.parameters,
      { store: 1 },
      expect.objectContaining({
        count: true,
        offset: 40,
        limit: 20,
        stableSort: { field: "id", direction: "asc" },
      }),
    );
    expect(c.parameters.resolve).toHaveBeenCalledWith(
      c.version.parameters,
      { store: 1 },
      7,
      c.dashboard.permissionCode,
    );
  });
  it("resolves only Parameters used by a component", async () => {
    const c = fixture();
    c.version.parameters.push({
      name: "category",
      type: "text",
      required: false,
    });
    await c.service.blocks(
      "launcher",
      "main",
      "sales",
      {
        offset: 0,
        limit: 20,
        parameters: { store: 1, category: "ignored-by-this-component" },
      },
      7,
      true,
    );
    expect(c.parameters.resolve).toHaveBeenCalledWith(
      [c.version.parameters[0]],
      { store: 1 },
      7,
      c.dashboard.permissionCode,
    );
  });
  it("binds declared Level Arguments in detail-level queries", async () => {
    const c = fixture();
    const detailComponent = {
      ...c.component,
      key: "products",
      sqlText: "select :id_loja::int as id",
    };
    c.version.levels.push({
      key: "products",
      name: "Products",
      sortOrder: 1,
      arguments: [{ name: "id_loja", type: "integer", required: true }],
      components: [detailComponent],
    });
    c.sql.parameterNames.mockImplementation((query: string) =>
      query.includes("id_loja") ? ["id_loja"] : ["store"],
    );
    c.parameters.resolve.mockResolvedValue({ id_loja: 3 });

    await c.service.blocks(
      "launcher",
      "products",
      "products",
      { offset: 0, limit: 20, parameters: { id_loja: 3 } },
      7,
      true,
    );

    expect(c.parameters.resolve).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          name: "id_loja",
          type: "integer",
          required: true,
          source: "MANUAL",
        }),
      ],
      { id_loja: 3 },
      7,
      c.dashboard.permissionCode,
    );
    expect(c.sql.executeBlockValues).toHaveBeenCalledWith(
      "PDT_CONNECT",
      detailComponent.sqlText,
      [expect.objectContaining({ name: "id_loja" })],
      { id_loja: 3 },
      expect.any(Object),
    );
  });
  it("resolves Level Arguments when detecting detail-level Fields", async () => {
    const c = fixture();
    c.version.status = "DRAFT";
    c.version.levels.push({
      key: "detail",
      name: "Detail",
      sortOrder: 1,
      arguments: [{ name: "id_loja", type: "integer", required: true }],
      components: [],
    });
    c.sql.parameterNames.mockReturnValue(["id_loja"]);
    c.parameters.resolve.mockResolvedValue({ id_loja: 3 });

    await c.service.query(
      "dashboard",
      {
        levelKey: "detail",
        sqlText: "select :id_loja::int as id",
        parameters: { id_loja: 3 },
      },
      7,
    );

    expect(c.sql.executeValues).toHaveBeenCalledWith(
      "PDT_CONNECT",
      "select :id_loja::int as id",
      [expect.objectContaining({ name: "id_loja", type: "integer" })],
      { id_loja: 3 },
      100,
      10000,
    );
  });
  it("requires a declared Level Argument even when a component does not reference it", async () => {
    const c = fixture();
    c.version.levels.push({
      key: "detail",
      name: "Detail",
      sortOrder: 1,
      arguments: [{ name: "id_loja", type: "integer", required: true }],
      components: [
        { ...c.component, key: "detail_table", sqlText: "select 1 as id" },
      ],
    });
    c.sql.parameterNames.mockReturnValue([]);
    const resolver = new ReportParametersService({} as never, {} as never);
    c.parameters.resolve.mockImplementation(
      (
        definitions: Parameters<ReportParametersService["resolve"]>[0],
        input: Record<string, unknown>,
        userId: number,
      ) => resolver.resolve(definitions, input, userId),
    );

    await expect(
      c.service.blocks(
        "launcher",
        "detail",
        "detail_table",
        { offset: 0, limit: 20, parameters: {} },
        7,
        true,
      ),
    ).rejects.toThrow("id_loja é obrigatório");
    expect(c.sql.executeBlockValues).not.toHaveBeenCalled();
  });
  it("rejects unauthorized block requests and mixed published versions before SQL", async () => {
    const c = fixture();
    await expect(
      c.service.blocks(
        "launcher",
        "main",
        "sales",
        { offset: 0, limit: 20, expectedVersionId: "previous" },
        7,
        true,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    c.prisma.userPermission.findFirst.mockResolvedValue(null);
    await expect(
      c.service.blocks(
        "launcher",
        "main",
        "sales",
        { offset: 0, limit: 20 },
        7,
        true,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(c.sql.executeBlockValues).not.toHaveBeenCalled();
  });
  it("enforces continuous ordering, configured chunk size, no count, and admin bypass", async () => {
    const c = fixture();
    const tableConfig: { mode: string; stableSortField?: string } = {
      mode: "CONTINUOUS",
    };
    Object.assign(c.component, { tableConfig });
    await expect(
      c.service.blocks(
        "launcher",
        "main",
        "sales",
        { offset: 0, limit: 100 },
        0,
        true,
      ),
    ).rejects.toThrow("único e estável");
    tableConfig.stableSortField = "id";
    await expect(
      c.service.blocks(
        "launcher",
        "main",
        "sales",
        { offset: 0, limit: 50 },
        0,
        true,
      ),
    ).rejects.toThrow("Tamanho do bloco");
    const result = await c.service.blocks(
      "launcher",
      "main",
      "sales",
      { offset: 100, limit: 100 },
      0,
      true,
    );
    expect(result).not.toHaveProperty("total");
    expect(c.sql.executeBlockValues.mock.calls[0][4]).toMatchObject({
      count: false,
      limit: 100,
    });
    expect(c.prisma.userPermission.findFirst).not.toHaveBeenCalled();
  });
  it("checks metadata even for empty blocks and does not leak connection errors", async () => {
    const c = fixture();
    c.sql.executeBlockValues.mockResolvedValueOnce({
      rows: [],
      fields: [{ name: "id", dataTypeId: 25 }],
      hasMore: false,
      total: 0,
      aggregates: {},
    });
    await expect(
      c.service.blocks(
        "launcher",
        "main",
        "sales",
        { offset: 0, limit: 20 },
        7,
        true,
      ),
    ).rejects.toThrow("Fields inconsistentes");
    c.sql.executeBlockValues.mockRejectedValueOnce(
      new Error("postgres://secret:password@server/database"),
    );
    await expect(
      c.service.blocks(
        "launcher",
        "main",
        "sales",
        { offset: 0, limit: 20 },
        7,
        true,
      ),
    ).rejects.toThrow("Não foi possível consultar");
  });
  it.each([
    { rows: [] },
    { rows: [{ id: 1, new_column: "not in the published metadata" }] },
  ])(
    "rejects extra block columns even when the result has no rows: %j",
    async ({ rows }) => {
      const c = fixture();
      c.sql.executeBlockValues.mockResolvedValue({
        rows,
        fields: [
          { name: "id", dataTypeId: 23 },
          { name: "new_column", dataTypeId: 25 },
        ],
        hasMore: false,
        total: rows.length,
        aggregates: {},
      });
      await expect(
        c.service.blocks(
          "launcher",
          "main",
          "sales",
          { offset: 0, limit: 20 },
          7,
          true,
        ),
      ).rejects.toThrow("Fields inconsistentes");
    },
  );
  it("restricts cache/window configuration and disallows undeclared column metadata", () => {
    expect(() =>
      dashboardTableConfig({ maxCachedChunks: 2 }, fixture().component.fields),
    ).toThrow();
    expect(() =>
      dashboardTableConfig({ chunkSize: 10000 }, fixture().component.fields),
    ).toThrow();
    expect(() =>
      dashboardTableConfig(
        { stableSortField: "undeclared" },
        fixture().component.fields,
      ),
    ).toThrow();
    expect(dashboardTableConfig({}, fixture().component.fields)).toMatchObject({
      mode: "PAGINATED",
      pageSize: 20,
      maxCachedChunks: 8,
    });
  });
  it("executes only the published snapshot with bound values and launcher preset precedence", async () => {
    const c = fixture();
    await expect(
      c.service.execute(
        "launcher",
        "main",
        "sales",
        { store: 99 },
        7,
        true,
        "published",
      ),
    ).resolves.toMatchObject({ versionId: "published", rows: [{ id: 1 }] });
    expect(c.parameters.resolve).toHaveBeenCalledWith(
      c.version.parameters,
      { store: 1 },
      7,
      c.dashboard.permissionCode,
    );
    expect(c.sql.executeValues).toHaveBeenCalledWith(
      "PDT_CONNECT",
      c.component.sqlText,
      c.version.parameters,
      { store: 1 },
      2001,
      10000,
    );
    expect(
      c.prisma.dashboardLauncher.findUnique.mock.calls[0][0].include.dashboard
        .include.versions.where,
    ).toEqual({ status: "PUBLISHED" });
  });
  it("renders published TEXT with resolved Parameters without executing SQL", async () => {
    const c = fixture();
    Object.assign(c.component, {
      type: "TEXT",
      text: "Vendas da Loja $P{store}",
      sqlText: "",
      fields: [],
      textConfig: { bold: true, padding: 12 },
    });
    await expect(
      c.service.execute(
        "launcher",
        "main",
        "sales",
        { store: 99 },
        7,
        true,
        "published",
      ),
    ).resolves.toMatchObject({
      versionId: "published",
      type: "TEXT",
      text: "Vendas da Loja 1",
      textConfig: { bold: true, padding: 12, fontFamily: "Inter" },
    });
    expect(c.sql.executeValues).not.toHaveBeenCalled();
  });
  it.each(["TABLE", "TEXT"])(
    "rejects a changed published version before resolving a %s component",
    async (type) => {
      const c = fixture();
      c.component.type = type;
      await expect(
        c.service.execute(
          "launcher",
          "main",
          "sales",
          {},
          7,
          true,
          "previous-version",
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(c.parameters.resolve).not.toHaveBeenCalled();
      expect(c.sql.executeValues).not.toHaveBeenCalled();
    },
  );

  it("rejects unauthorized direct execution and sensitive options before SQL", async () => {
    const c = fixture();
    c.prisma.userPermission.findFirst.mockResolvedValue(null);
    await expect(
      c.service.execute("launcher", "main", "sales", {}, 7, true),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      c.service.options("launcher", "store", 7, true),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(c.sql.executeValues).not.toHaveBeenCalled();
    expect(c.parameters.options).not.toHaveBeenCalled();
  });
  it("loads Data Dictionary options with the Dashboard store permission", async () => {
    const c = fixture();
    await c.service.options("launcher", "store", 7, true);
    expect(c.parameters.options).toHaveBeenCalledWith(
      c.version.parameters[0],
      7,
      c.dashboard.permissionCode,
    );
  });
  it("preserves admin zero without looking up grants", async () => {
    const c = fixture();
    await c.service.execute("launcher", "main", "sales", {}, 0, true);
    expect(c.prisma.userPermission.findFirst).not.toHaveBeenCalled();
  });
  it.each(["launcher", "dashboard", "unpublished"])(
    "blocks disabled/unpublished runtime: %s",
    async (kind) => {
      const c = fixture();
      if (kind === "launcher") c.launcher.enabled = false;
      if (kind === "dashboard") c.dashboard.active = false;
      if (kind === "unpublished") c.dashboard.versions = [];
      await expect(c.service.definition("launcher", 0)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    },
  );
  it("does not expose SQL in runtime definitions", async () => {
    const c = fixture();
    const result = await c.service.definition("launcher", 7);
    expect(result.version.levels[0].components[0]).not.toHaveProperty(
      "sqlText",
    );
  });
  it("fails on stale Field metadata and limits rows visibly", async () => {
    const c = fixture();
    c.component.fields[0].pgTypeId = 25;
    await expect(
      c.service.execute("launcher", "main", "sales", {}, 7, true),
    ).rejects.toThrow("Fields inconsistentes");
    c.component.fields[0].pgTypeId = 23;
    c.sql.executeValues.mockResolvedValue({
      fields: [{ name: "id", dataTypeId: 23 }],
      rows: Array.from({ length: 2001 }, (_, id) => ({ id })),
    });
    const result = await c.service.execute(
      "launcher",
      "main",
      "sales",
      {},
      7,
      true,
    );
    expect(result.truncated).toBe(true);
    expect(result.rows).toHaveLength(2000);
  });
  it("does not return extra query columns absent from the saved Fields", async () => {
    const c = fixture();
    c.sql.executeValues.mockResolvedValue({
      fields: [
        { name: "id", dataTypeId: 23 },
        { name: "new_column", dataTypeId: 25 },
      ],
      rows: [{ id: 1, new_column: "not in the published metadata" }],
    });
    await expect(
      c.service.execute("launcher", "main", "sales", {}, 7, true),
    ).rejects.toThrow("Fields inconsistentes");
  });
  it("rejects stale save/publish revisions without touching levels", async () => {
    const c = fixture();
    await expect(c.service.publish("dashboard", 1)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(c.prisma.dashboardVersion.findFirstOrThrow).not.toHaveBeenCalled();
    await expect(
      c.service.save("dashboard", {
        revision: 1,
        parameters: [],
        levels: [{ key: "main", name: "Main", sortOrder: 0, components: [] }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(c.prisma.dashboardLevel.deleteMany).not.toHaveBeenCalled();
  });
  it("publishes under the revision lock and creates a separate editable version", async () => {
    const c = fixture();
    c.version.levels.push({
      key: "detail",
      name: "Detail",
      sortOrder: 1,
      arguments: [{ name: "id_loja", type: "integer", required: true }],
      components: [],
    });
    Object.assign(c.component, {
      dataSource: "VRMASTER",
      tableConfig: { mode: "CONTINUOUS", stableSortField: "id" },
      events: [
        {
          eventType: "DOUBLE_CLICK_ROW",
          action: {
            type: "OPEN_DASHBOARD_LEVEL",
            targetLevelKey: "detail",
            argumentMappings: [
              {
                argumentName: "id_loja",
                value: { source: "ROW_FIELD", fieldName: "id" },
              },
            ],
          },
        },
      ],
    });
    c.prisma.dashboardVersion.updateMany.mockResolvedValue({ count: 1 });
    c.prisma.dashboardVersion.findFirstOrThrow.mockResolvedValue({
      ...c.version,
      status: "DRAFT",
    });
    c.prisma.dashboardVersion.update.mockResolvedValue({ id: "published" });
    await c.service.publish("dashboard", 2);
    expect(c.prisma.dashboardVersion.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "PUBLISHED" }),
      }),
    );
    expect(c.prisma.dashboardVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ version: 2, dashboardId: "dashboard" }),
      }),
    );
    const created = c.prisma.dashboardVersion.create.mock.calls[0][0].data;
    expect(created.levels.create[1].arguments).toEqual([
      { name: "id_loja", type: "integer", required: true },
    ]);
    expect(created.levels.create[0].components.create[0]).toMatchObject({
      x: 0,
      y: 0,
      width: 12,
      height: 300,
      dataSource: "VRMASTER",
      tableConfig: expect.objectContaining({
        mode: "CONTINUOUS",
        stableSortField: "id",
      }),
      events: [
        {
          eventType: "DOUBLE_CLICK_ROW",
          action: {
            targetLevelKey: "detail",
            argumentMappings: [
              { argumentName: "id_loja", value: { fieldName: "id" } },
            ],
          },
        },
      ],
    });
  });
  it("rejects geometry outside the 12-column canvas", () => {
    const c = fixture();
    const dto = {
      revision: 1,
      parameters: c.version.parameters,
      levels: [
        {
          ...c.version.levels[0],
          components: [{ ...c.component, x: 8, width: 6 }],
        },
      ],
    } as SaveDashboardDto;
    expect(() => validateDashboardDefinition(dto, c.sql as never)).toThrow(
      "ultrapassa a largura",
    );
  });
  it("validates unique typed Level Arguments without Parameter collisions", () => {
    const c = fixture();
    const dto = {
      revision: 1,
      parameters: c.version.parameters,
      levels: [
        c.version.levels[0],
        {
          key: "detail",
          name: "Detail",
          sortOrder: 1,
          arguments: [{ name: "id_loja", type: "integer", required: true }],
          components: [
            { ...c.component, sqlText: "select :id_loja::int as id" },
          ],
        },
      ],
    } as SaveDashboardDto;
    c.sql.parameterNames.mockImplementation((query: string) =>
      query.includes("id_loja") ? ["id_loja"] : ["store"],
    );
    expect(() =>
      validateDashboardDefinition(dto, c.sql as never),
    ).not.toThrow();
    dto.levels[1].arguments = [
      { name: "store", type: "integer", required: true },
    ];
    expect(() => validateDashboardDefinition(dto, c.sql as never)).toThrow(
      "conflita",
    );
    dto.levels[1].arguments = [
      { name: "id_loja", type: "integer", required: true },
    ];
    (dto.levels[1].arguments[0] as { type: string }).type = "javascript";
    expect(() => validateDashboardDefinition(dto, c.sql as never)).toThrow(
      "Tipo de argumento",
    );
  });
  it("keeps the entry level argument-free and orders levels unambiguously", () => {
    const c = fixture();
    const dto = {
      revision: 1,
      parameters: c.version.parameters,
      levels: [
        c.version.levels[0],
        {
          key: "detail",
          name: "Detail",
          sortOrder: 1,
          arguments: [{ name: "id_loja", type: "integer", required: true }],
          components: [],
        },
      ],
    } as SaveDashboardDto;
    dto.levels[0].arguments = [
      { name: "id_loja", type: "integer", required: true },
    ];
    expect(() => validateDashboardDefinition(dto, c.sql as never)).toThrow(
      "Principal não pode receber argumentos",
    );
    dto.levels[0].arguments = [];
    dto.levels[1].sortOrder = 0;
    expect(() => validateDashboardDefinition(dto, c.sql as never)).toThrow(
      "Ordem de nível duplicada",
    );
  });
  it("rejects unknown or unsupported expressions in TEXT components", () => {
    const c = fixture();
    const dto = {
      revision: 1,
      parameters: c.version.parameters,
      levels: [
        {
          ...c.version.levels[0],
          components: [
            {
              ...c.component,
              type: "TEXT",
              sqlText: "",
              fields: [],
              text: "Loja $P{missing}",
            },
          ],
        },
      ],
    } as SaveDashboardDto;
    expect(() => validateDashboardDefinition(dto, c.sql as never)).toThrow(
      "não cadastrado",
    );
    dto.levels[0].components[0].text = "$F{not_supported}";
    expect(() => validateDashboardDefinition(dto, c.sql as never)).toThrow(
      "somente $P",
    );
  });
  it("reuses the safe SQL parser to block malicious authored queries", () => {
    const sql = new ReportSqlService({} as never, {} as never);
    const dto = {
      revision: 1,
      parameters: [],
      levels: [
        {
          key: "main",
          name: "Main",
          sortOrder: 0,
          components: [
            { ...fixture().component, sqlText: "select 1; delete from users" },
          ],
        },
      ],
    } as SaveDashboardDto;
    expect(() => validateDashboardDefinition(dto, sql)).toThrow(
      BadRequestException,
    );
  });
  it("accepts date ranges only through start/end bind Parameters", () => {
    const sql = new ReportSqlService({} as never, {} as never);
    const component = {
      ...fixture().component,
      sqlText:
        "select 1 as id where current_date between :period_start and :period_end",
    };
    const dto = {
      revision: 1,
      parameters: [
        {
          name: "period",
          label: "Período",
          type: "dateRange",
          source: "MANUAL",
          required: true,
        },
      ],
      levels: [
        {
          key: "main",
          name: "Main",
          sortOrder: 0,
          components: [component],
        },
      ],
    } as SaveDashboardDto;
    expect(() => validateDashboardDefinition(dto, sql)).not.toThrow();
    dto.levels[0].components[0].sqlText = "select :period as id";
    expect(() => validateDashboardDefinition(dto, sql)).toThrow("period_start");
  });
  it("does not leak raw driver errors", async () => {
    const c = fixture();
    c.sql.executeValues.mockRejectedValue(
      new Error("postgres://user:password@host/database"),
    );
    await expect(
      c.service.execute("launcher", "main", "sales", {}, 7, true),
    ).rejects.toThrow("Não foi possível executar");
  });
});
