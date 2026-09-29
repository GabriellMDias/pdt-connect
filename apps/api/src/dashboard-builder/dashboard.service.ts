import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import { PrismaService } from "src/db/prisma/prisma.service";
import { assertLauncherMenuKey } from "src/launcher-menu/launcher-menu.service";
import { ReportSqlService } from "src/report-builder/report-sql.service";
import { ReportParametersService } from "src/report-builder/report-parameters.service";
import { ReportPdfService } from "src/report-builder/report-pdf.service";
import {
  DASHBOARD_PDF_MAX_ROWS,
  renderDashboardTableExport,
  streamDashboardXlsx,
} from "./dashboard-table-export";
import { logicalTypeByOid } from "src/report-builder/report-field-types";
import type {
  ReportFieldDefinition,
  ReportParameterDefinition,
} from "src/report-builder/report-layout.types";
import {
  CreateDashboardDto,
  DashboardLauncherDto,
  DashboardQueryDto,
  DashboardBlocksDto,
  DashboardDistinctDto,
  DashboardExportDto,
  SaveDashboardDto,
  UpdateDashboardDto,
  UpdateDashboardLauncherDto,
} from "./dashboard.dto";
import {
  parameterDefinitions,
  validateDashboardDefinition,
} from "./dashboard.validation";
import { dashboardTableConfig } from "./dashboard-table.config";
import {
  dashboardTextConfig,
  dashboardTextParameterNames,
  renderDashboardText,
} from "./dashboard-text.config";
import {
  dashboardLevelArguments,
  levelArgumentDefinitions,
} from "./dashboard-level-arguments";
import { dashboardComponentEvents } from "./dashboard-component-events";

const json = (value: unknown) => value as Prisma.InputJsonValue;
const tree = {
  levels: {
    orderBy: { sortOrder: "asc" as const },
    include: { components: { orderBy: { sortOrder: "asc" as const } } },
  },
};
const versions = { orderBy: { version: "desc" as const }, include: tree };

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);
  private activeExports = 0;
  constructor(
    private readonly prisma: PrismaService,
    private readonly sql: ReportSqlService,
    private readonly parameters: ReportParametersService,
    private readonly pdf: ReportPdfService,
  ) {}

  list() {
    return this.prisma.dashboard.findMany({
      orderBy: { name: "asc" },
      include: {
        versions: {
          select: { id: true, version: true, status: true, revision: true },
          orderBy: { version: "desc" },
        },
      },
      take: 500,
    });
  }

  async create(dto: CreateDashboardDto) {
    const id = randomUUID();
    return this.prisma
      .$transaction(async (tx) => {
        const dashboard = await tx.dashboard.create({
          data: {
            id,
            key: dto.key,
            name: dto.name.trim(),
            description: dto.description,
            dataSource: dto.dataSource,
            controlAccess: dto.controlAccess ?? true,
            permissionCode: `dashboards:execute:${id}`,
            versions: {
              create: {
                version: 1,
                parameters: [],
                levels: { create: { key: "main", name: "Principal" } },
              },
            },
          },
        });
        await this.syncPermission(tx, dashboard);
        return dashboard;
      })
      .catch((error: unknown) => {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        )
          throw new ConflictException("Já existe um dashboard com esta chave.");
        throw error;
      });
  }

  private syncPermission(
    tx: Prisma.TransactionClient,
    dashboard: {
      id: string;
      name: string;
      permissionCode: string;
      active: boolean;
      controlAccess: boolean;
    },
  ) {
    const data = {
      label: dashboard.name,
      active: dashboard.active && dashboard.controlAccess,
      sourceType: "DASHBOARD" as const,
      sourceId: dashboard.id,
      groupPath: "Dashboards",
      useStorePermission: true,
    };
    return tx.permission.upsert({
      where: { code: dashboard.permissionCode },
      create: { code: dashboard.permissionCode, ...data },
      update: data,
    });
  }

  async update(id: string, dto: UpdateDashboardDto) {
    return this.prisma
      .$transaction(async (tx) => {
        const dashboard = await tx.dashboard.update({
          where: { id },
          data: dto,
        });
        await this.syncPermission(tx, dashboard);
        return dashboard;
      })
      .catch((error: unknown) => {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2025"
        )
          throw new NotFoundException("Dashboard não encontrado.");
        throw error;
      });
  }

  async draft(id: string) {
    const dashboard = await this.prisma.dashboard.findUnique({
      where: { id },
      include: {
        versions: { ...versions, where: { status: "DRAFT" }, take: 1 },
      },
    });
    if (!dashboard) throw new NotFoundException("Dashboard não encontrado.");
    const version = dashboard.versions.find((v) => v.status === "DRAFT");
    if (!version) throw new NotFoundException("Rascunho não encontrado.");
    const { versions: _versions, ...metadata } = dashboard;
    return {
      dashboard: metadata,
      version: {
        ...version,
        levels: version.levels.map((level) => ({
          ...level,
          arguments: dashboardLevelArguments(level.arguments),
          components: level.components.map((c) => ({
            ...c,
            parameterNames: this.componentParameterNames(
              c,
              this.levelDefinitions(version.parameters, level.arguments),
            ),
          })),
        })),
      },
    };
  }

  async save(id: string, dto: SaveDashboardDto) {
    validateDashboardDefinition(dto, this.sql);
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.dashboardVersion.updateMany({
        where: { dashboardId: id, status: "DRAFT", revision: dto.revision },
        data: { revision: { increment: 1 }, parameters: json(dto.parameters) },
      });
      if (changed.count !== 1)
        throw new ConflictException(
          "Rascunho alterado. Recarregue antes de salvar.",
        );
      const draft = await tx.dashboardVersion.findFirstOrThrow({
        where: { dashboardId: id, status: "DRAFT" },
      });
      await tx.dashboardLevel.deleteMany({ where: { versionId: draft.id } });
      for (const level of dto.levels) {
        await tx.dashboardLevel.create({
          data: {
            versionId: draft.id,
            key: level.key,
            name: level.name,
            sortOrder: level.sortOrder,
            arguments: json(dashboardLevelArguments(level.arguments)),
            components: {
              create: level.components.map((c) => {
                const { events: rawEvents, ...component } = c;
                const events = dashboardComponentEvents(rawEvents);
                return {
                  ...component,
                  fields: json(c.fields),
                  tableConfig: json(c.tableConfig ?? {}),
                  textConfig: json(dashboardTextConfig(c.textConfig)),
                  ...(events === null ? {} : { events: json(events) }),
                };
              }),
            },
          },
        });
      }
    });
    return this.draft(id);
  }

  async publish(id: string, revision: number) {
    return this.prisma.$transaction(async (tx) => {
      // Take the same row lock used by save before reading the snapshot.
      const locked = await tx.dashboardVersion.updateMany({
        where: { dashboardId: id, status: "DRAFT", revision },
        data: { revision: { increment: 1 } },
      });
      if (locked.count !== 1)
        throw new ConflictException(
          "Rascunho alterado. Recarregue antes de publicar.",
        );
      const draft = await tx.dashboardVersion.findFirstOrThrow({
        where: { dashboardId: id, status: "DRAFT" },
        include: tree,
      });
      const definition = {
        revision,
        parameters: parameterDefinitions(draft.parameters),
        levels: draft.levels.map((l) => ({
          key: l.key,
          name: l.name,
          sortOrder: l.sortOrder,
          arguments: dashboardLevelArguments(l.arguments),
          components: l.components.map((c) => ({
            key: c.key,
            title: c.title,
            type: c.type,
            sortOrder: c.sortOrder,
            x: c.x,
            y: c.y,
            width: c.width,
            height: c.height,
            sqlText: c.sqlText,
            text: c.text,
            fields: c.fields as ReportFieldDefinition[],
            dataSource: c.dataSource,
            tableConfig: dashboardTableConfig(
              c.tableConfig,
              c.fields as ReportFieldDefinition[],
            ),
            textConfig: dashboardTextConfig(c.textConfig),
            events: dashboardComponentEvents(c.events),
          })),
        })),
      };
      validateDashboardDefinition(definition, this.sql, true);
      const published = await tx.dashboardVersion.update({
        where: { id: draft.id },
        data: { status: "PUBLISHED", publishedAt: new Date() },
      });
      await tx.dashboardVersion.create({
        data: {
          dashboardId: id,
          version: draft.version + 1,
          parameters: json(definition.parameters),
          levels: {
            create: definition.levels.map((l) => ({
              key: l.key,
              name: l.name,
              sortOrder: l.sortOrder,
              arguments: json(l.arguments),
              components: {
                create: l.components.map((c) => {
                  const { events, ...component } = c;
                  return {
                    ...component,
                    fields: json(c.fields),
                    tableConfig: json(c.tableConfig),
                    textConfig: json(c.textConfig),
                    ...(events === null ? {} : { events: json(events) }),
                  };
                }),
              },
            })),
          },
        },
      });
      return published;
    });
  }

  async assertAccess(
    dashboard: {
      active: boolean;
      controlAccess: boolean;
      permissionCode: string;
    },
    userId: number,
  ) {
    if (!dashboard.active)
      throw new NotFoundException("Dashboard indisponível.");
    if (!Number.isInteger(userId) || userId < 0) throw new ForbiddenException();
    if (userId === 0 || !dashboard.controlAccess) return;
    const grant = await this.prisma.userPermission.findFirst({
      where: {
        userId,
        permission: { code: dashboard.permissionCode, active: true },
      },
      select: { id: true },
    });
    if (!grant)
      throw new ForbiddenException("Você não tem acesso a este dashboard.");
  }

  async menu(userId: number) {
    const items = await this.prisma.dashboardLauncher.findMany({
      where: {
        enabled: true,
        dashboard: {
          active: true,
          versions: { some: { status: "PUBLISHED" } },
        },
      },
      include: { dashboard: true },
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
      take: 500,
    });
    const grants =
      userId === 0
        ? []
        : await this.prisma.userPermission.findMany({
            where: {
              userId,
              permission: { active: true, sourceType: "DASHBOARD" },
            },
            select: { permission: { select: { code: true } } },
          });
    const allowed = new Set(grants.map((g) => g.permission.code));
    return items
      .filter(
        (l) =>
          userId === 0 ||
          !l.dashboard.controlAccess ||
          allowed.has(l.dashboard.permissionCode),
      )
      .map((l) => ({
        id: l.id,
        label: l.label,
        parentMenuKey: l.parentMenuKey,
        iconKey: l.iconKey,
        sortOrder: l.sortOrder,
        keywords: ["dashboard", ...l.keywords],
        dashboardKey: l.dashboard.key,
        // Preserve the original menu payload for existing clients.
        reportKey: l.dashboard.key,
        path: `/dashboards/run/${l.id}`,
      }));
  }

  async launcher(id: string, userId: number) {
    const launcher = await this.prisma.dashboardLauncher.findUnique({
      where: { id },
      include: {
        dashboard: {
          include: {
            versions: { ...versions, where: { status: "PUBLISHED" }, take: 1 },
          },
        },
      },
    });
    if (!launcher?.enabled)
      throw new NotFoundException("Launcher indisponível.");
    await this.assertAccess(launcher.dashboard, userId);
    const version = launcher.dashboard.versions[0];
    if (!version)
      throw new NotFoundException("Dashboard sem versão publicada.");
    return { launcher, dashboard: launcher.dashboard, version };
  }

  async definition(id: string, userId: number) {
    const { launcher, dashboard, version } = await this.launcher(id, userId);
    return {
      dashboard: { id: dashboard.id, name: dashboard.name },
      parameterPreset: launcher.parameterPreset,
      version: {
        ...version,
        levels: version.levels.map((l) => ({
          ...l,
          arguments: dashboardLevelArguments(l.arguments),
          components: l.components.map(({ sqlText, ...c }) => ({
            ...c,
            parameterNames: this.componentParameterNames(
              { ...c, sqlText },
              this.levelDefinitions(version.parameters, l.arguments),
            ),
          })),
        })),
      },
    };
  }

  launchers(id: string) {
    return this.prisma.dashboardLauncher.findMany({
      where: { dashboardId: id },
      orderBy: { sortOrder: "asc" },
    });
  }
  async createLauncher(id: string, dto: DashboardLauncherDto) {
    await this.draft(id);
    await assertLauncherMenuKey(this.prisma, dto.parentMenuKey);
    return this.prisma.dashboardLauncher.create({
      data: {
        ...dto,
        dashboardId: id,
        parameterPreset: dto.parameterPreset
          ? json(dto.parameterPreset)
          : undefined,
      },
    });
  }
  async updateLauncher(
    id: string,
    launcherId: string,
    dto: UpdateDashboardLauncherDto,
  ) {
    if (dto.parentMenuKey !== undefined)
      await assertLauncherMenuKey(this.prisma, dto.parentMenuKey);
    const result = await this.prisma.dashboardLauncher.updateMany({
      where: { id: launcherId, dashboardId: id },
      data: {
        ...dto,
        parameterPreset: dto.parameterPreset
          ? json(dto.parameterPreset)
          : undefined,
      },
    });
    if (!result.count) throw new NotFoundException("Launcher não encontrado.");
    return result;
  }
  async deleteLauncher(id: string, launcherId: string) {
    const result = await this.prisma.dashboardLauncher.deleteMany({
      where: { id: launcherId, dashboardId: id },
    });
    if (!result.count) throw new NotFoundException("Launcher não encontrado.");
    return result;
  }

  async options(id: string, name: string, userId: number, runtime: boolean) {
    const context = runtime
      ? await this.launcher(id, userId)
      : await this.draft(id);
    const parameter = parameterDefinitions(context.version.parameters).find(
      (p) => p.name === name,
    );
    if (!parameter) throw new NotFoundException("Parâmetro não encontrado.");
    return this.parameters.options(
      parameter,
      userId,
      context.dashboard.controlAccess
        ? context.dashboard.permissionCode
        : undefined,
    );
  }

  async optionsPage(
    id: string,
    name: string,
    userId: number,
    runtime: boolean,
    search = "",
    offset = 0,
    limit = 100,
  ) {
    const context = runtime
      ? await this.launcher(id, userId)
      : await this.draft(id);
    const parameter = parameterDefinitions(context.version.parameters).find(
      (p) => p.name === name,
    );
    if (!parameter) throw new NotFoundException("Parâmetro não encontrado.");
    return this.parameters.optionsPage(
      parameter,
      userId,
      context.dashboard.controlAccess
        ? context.dashboard.permissionCode
        : undefined,
      search,
      offset,
      limit,
    );
  }

  async selectedOptions(
    id: string,
    name: string,
    userId: number,
    runtime: boolean,
    values: unknown,
  ) {
    const context = runtime
      ? await this.launcher(id, userId)
      : await this.draft(id);
    const parameter = parameterDefinitions(context.version.parameters).find(
      (item) => item.name === name,
    );
    if (!parameter) throw new NotFoundException("Parâmetro não encontrado.");
    return this.parameters.selectedOptions(
      parameter,
      userId,
      context.dashboard.controlAccess
        ? context.dashboard.permissionCode
        : undefined,
      values,
    );
  }

  async query(id: string, dto: DashboardQueryDto, userId: number) {
    const { dashboard, version } = await this.draft(id);
    const level = dto.levelKey
      ? version.levels.find((item) => item.key === dto.levelKey)
      : undefined;
    if (dto.levelKey && !level)
      throw new NotFoundException("Nível não encontrado.");
    const allDefinitions = this.levelDefinitions(
      version.parameters,
      level?.arguments,
    );
    const used = this.sql.parameterNames(dto.sqlText, allDefinitions);
    const requiredAtLevel = dashboardLevelArguments(level?.arguments).map(
      (argument) => argument.name,
    );
    const selectedNames = [...new Set([...used, ...requiredAtLevel])];
    const definitions = allDefinitions.filter((p) =>
      selectedNames.includes(p.name),
    );
    const input = this.pickParameterInput(
      allDefinitions,
      selectedNames,
      dto.parameters ?? {},
    );
    const values = await this.parameters.resolve(
      definitions,
      input,
      userId,
      dashboard.controlAccess ? dashboard.permissionCode : undefined,
    );
    const result = await this.sql
      .executeValues(
        dto.dataSource ?? dashboard.dataSource,
        dto.sqlText,
        definitions,
        values,
        100,
        10000,
      )
      .catch((error: unknown) => {
        if (error instanceof BadRequestException) throw error;
        throw new BadRequestException(
          "Não foi possível executar a amostra. Verifique a consulta e a conexão de leitura.",
        );
      });
    this.checkSize(result.rows);
    return {
      rows: result.rows,
      parameterNames: used,
      fields: result.fields.map((f) => ({
        name: f.name,
        label: f.name,
        pgTypeId: f.dataTypeId,
        type: logicalTypeByOid(f.dataTypeId),
        visible: true,
      })),
    };
  }

  private checkSize(rows: unknown[]) {
    if (Buffer.byteLength(JSON.stringify(rows)) > 5_000_000)
      throw new BadRequestException(
        "Resultado excede 5 MB. Restrinja a consulta.",
      );
  }

  private componentParameterNames(
    component: { type: string; sqlText: string; text: string },
    definitions: ReportParameterDefinition[],
    strict = false,
  ): string[] {
    try {
      if (component.type === "TEXT")
        return dashboardTextParameterNames(component.text);
      if (!component.sqlText.trim()) return [];
      return this.sql.parameterNames(component.sqlText, definitions);
    } catch (error) {
      if (strict) throw error;
      return [];
    }
  }

  private levelDefinitions(
    parameters: unknown,
    levelArguments: unknown,
  ): ReportParameterDefinition[] {
    return [
      ...parameterDefinitions(parameters),
      ...levelArgumentDefinitions(levelArguments),
    ];
  }

  private pickParameterInput(
    allDefinitions: ReportParameterDefinition[],
    used: string[],
    input: Record<string, unknown>,
  ) {
    const known = new Set(allDefinitions.map((definition) => definition.name));
    const unknown = Object.keys(input).filter((name) => !known.has(name));
    if (unknown.length)
      throw new BadRequestException(
        `Parâmetros não reconhecidos: ${unknown.join(", ")}.`,
      );
    return Object.fromEntries(
      used.flatMap((name) =>
        Object.prototype.hasOwnProperty.call(input, name)
          ? [[name, input[name]]]
          : [],
      ),
    );
  }

  private async tableContext(
    id: string,
    levelKey: string,
    componentKey: string,
    dto: {
      parameters?: Record<string, unknown>;
      expectedVersionId?: string;
      sort?: DashboardBlocksDto["sort"];
    },
    userId: number,
    runtime: boolean,
  ) {
    const published = runtime ? await this.launcher(id, userId) : null;
    const context = published ?? (await this.draft(id));
    if (dto.expectedVersionId && dto.expectedVersionId !== context.version.id)
      throw new ConflictException(
        "A versão do dashboard mudou. Recarregue para executar novamente.",
      );
    const level = context.version.levels.find((l) => l.key === levelKey);
    const component = level?.components.find((c) => c.key === componentKey);
    if (!component || component.type !== "TABLE")
      throw new NotFoundException("Tabela não encontrada.");
    const fields = component.fields as ReportFieldDefinition[];
    if (!fields.length)
      throw new BadRequestException(
        "Detecte os Fields antes de executar a tabela.",
      );
    const config = dashboardTableConfig(component.tableConfig, fields, true);
    if (
      dto.sort &&
      !config.columns.some((c) => c.field === dto.sort!.field && c.sortable)
    )
      throw new BadRequestException(
        "Ordenação não permitida para esta coluna.",
      );
    const allDefinitions = this.levelDefinitions(
      context.version.parameters,
      level?.arguments,
    );
    const used = this.componentParameterNames(component, allDefinitions, true);
    const selectedNames = [
      ...new Set([
        ...used,
        ...dashboardLevelArguments(level?.arguments).map(
          (argument) => argument.name,
        ),
      ]),
    ];
    const definitions = allDefinitions.filter((p) =>
      selectedNames.includes(p.name),
    );
    const preset = published?.launcher.parameterPreset as Record<
      string,
      unknown
    > | null;
    const input = this.pickParameterInput(allDefinitions, selectedNames, {
      ...dto.parameters,
      ...preset,
    });
    const values = await this.parameters.resolve(
      definitions,
      input,
      userId,
      context.dashboard.controlAccess
        ? context.dashboard.permissionCode
        : undefined,
    );
    return { context, component, fields, config, definitions, values };
  }

  async distinct(
    id: string,
    levelKey: string,
    componentKey: string,
    dto: DashboardDistinctDto,
    userId: number,
    runtime: boolean,
  ) {
    const { context, component, fields, definitions, values } =
      await this.tableContext(id, levelKey, componentKey, dto, userId, runtime);
    try {
      const result = await this.sql.executeDistinctValues(
        component.dataSource ?? context.dashboard.dataSource,
        component.sqlText,
        definitions,
        values,
        {
          fields: fields.map((field) => field.name),
          field: dto.field,
          search: dto.search,
          offset: dto.offset,
          limit: dto.limit,
          filters: dto.filters,
        },
      );
      this.checkSize(result.values);
      return {
        versionId: context.version.id,
        ...result,
        offset: dto.offset,
        limit: dto.limit,
      };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(
        "Não foi possível consultar os valores da coluna. Verifique os filtros e a conexão de leitura.",
      );
    }
  }

  async exportTable(
    id: string,
    levelKey: string,
    componentKey: string,
    dto: DashboardExportDto,
    userId: number,
    runtime: boolean,
    signal?: AbortSignal,
  ) {
    const { context, component, fields, config, definitions, values } =
      await this.tableContext(id, levelKey, componentKey, dto, userId, runtime);
    if (this.activeExports >= 2)
      throw new ServiceUnavailableException(
        "Há exportações em andamento. Tente novamente em instantes.",
      );
    this.activeExports++;
    try {
      if (dto.format === "XLSX") {
        return await streamDashboardXlsx(
          config.columns,
          fields,
          dto,
          (consume) =>
            this.sql.consumeExportValues(
              component.dataSource ?? context.dashboard.dataSource,
              component.sqlText,
              definitions,
              values,
              {
                fields: fields.map((f) => f.name),
                filters: dto.filters,
                sort: dto.sort,
                stableSort: config.stableSortField
                  ? {
                      field: config.stableSortField,
                      direction: config.sortDirection,
                    }
                  : undefined,
              },
              async (batch) => {
                if (
                  batch.fields.length !== fields.length ||
                  fields.some(
                    (field) =>
                      !batch.fields.some(
                        (actual) =>
                          actual.name === field.name &&
                          (!field.pgTypeId ||
                            field.pgTypeId === actual.dataTypeId),
                      ),
                  )
                )
                  throw new BadRequestException(
                    "Fields inconsistentes. Atualize a consulta e publique novamente.",
                  );
                await consume(batch);
              },
              signal,
            ),
          signal,
        );
      }
      const result = await this.sql.executeExportValues(
        component.dataSource ?? context.dashboard.dataSource,
        component.sqlText,
        definitions,
        values,
        {
          fields: fields.map((field) => field.name),
          filters: dto.filters,
          sort: dto.sort,
          stableSort: config.stableSortField
            ? { field: config.stableSortField, direction: config.sortDirection }
            : undefined,
        },
        DASHBOARD_PDF_MAX_ROWS,
      );
      if (
        result.fields.length !== fields.length ||
        fields.some(
          (field) =>
            !result.fields.some(
              (actual) =>
                actual.name === field.name &&
                (!field.pgTypeId || field.pgTypeId === actual.dataTypeId),
            ),
        )
      )
        throw new BadRequestException(
          "Fields inconsistentes. Atualize a consulta e publique novamente.",
        );
      return await renderDashboardTableExport(
        result.rows,
        config.columns,
        dto,
        component.title,
        this.pdf,
      );
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ServiceUnavailableException
      )
        throw error;
      throw new BadRequestException(
        "Não foi possível exportar a tabela. Verifique os filtros e tente novamente.",
      );
    } finally {
      this.activeExports--;
    }
  }

  async blocks(
    id: string,
    levelKey: string,
    componentKey: string,
    dto: DashboardBlocksDto,
    userId: number,
    runtime: boolean,
  ) {
    const started = Date.now();
    const { context, component, fields, config, definitions, values } =
      await this.tableContext(id, levelKey, componentKey, dto, userId, runtime);
    if (
      config.mode === "PAGINATED" &&
      !config.pageSizeOptions.includes(dto.limit)
    )
      throw new BadRequestException("Tamanho da página não permitido.");
    if (config.mode === "CONTINUOUS" && dto.limit !== config.chunkSize)
      throw new BadRequestException("Tamanho do bloco difere da configuração.");
    try {
      const result = await this.sql.executeBlockValues(
        component.dataSource ?? context.dashboard.dataSource,
        component.sqlText,
        definitions,
        values,
        {
          fields: fields.map((f) => f.name),
          offset: dto.offset,
          limit: dto.limit,
          sort: dto.sort,
          filters: dto.filters,
          stableSort: config.stableSortField
            ? { field: config.stableSortField, direction: config.sortDirection }
            : undefined,
          count: config.mode === "PAGINATED",
          // Whole-dataset aggregates are optional and only fetched with the first block.
          aggregates:
            dto.offset === 0
              ? config.columns.flatMap((c) =>
                  c.aggregate
                    ? [{ field: c.field, operation: c.aggregate }]
                    : [],
                )
              : [],
        },
      );
      this.checkSize(result.rows);
      if (
        fields.length !== result.fields.length ||
        fields.some(
          (f) =>
            !result.fields.some(
              (actual) =>
                actual.name === f.name &&
                (!f.pgTypeId || f.pgTypeId === actual.dataTypeId),
            ),
        )
      )
        throw new BadRequestException(
          "Fields inconsistentes. Atualize a consulta e publique novamente.",
        );
      const durationMs = Date.now() - started;
      this.logger.log({
        action: "dashboardBlock",
        dashboardId: context.dashboard.id,
        versionId: context.version.id,
        componentKey,
        userId,
        durationMs,
        rowCount: result.rows.length,
        offset: dto.offset,
      });
      return {
        versionId: context.version.id,
        rows: result.rows,
        fields,
        offset: dto.offset,
        limit: dto.limit,
        hasMore: result.hasMore,
        ...(config.mode === "PAGINATED" ? { total: result.total } : {}),
        aggregates: result.aggregates,
        durationMs,
        warnings: !config.stableSortField
          ? [
              "Configure um campo único de ordenação para manter a paginação estável.",
            ]
          : [],
      };
    } catch (error) {
      this.logger.warn({
        action: "dashboardBlockFailed",
        dashboardId: context.dashboard.id,
        componentKey,
        userId,
        durationMs: Date.now() - started,
      });
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(
        "Não foi possível consultar a tabela. Verifique a SQL, os filtros e a conexão de leitura.",
      );
    }
  }

  async execute(
    id: string,
    levelKey: string,
    componentKey: string,
    input: Record<string, unknown>,
    userId: number,
    runtime: boolean,
    expectedVersionId?: string,
  ) {
    const started = Date.now();
    const published = runtime ? await this.launcher(id, userId) : null;
    const context = published ?? (await this.draft(id));
    if (expectedVersionId && expectedVersionId !== context.version.id)
      throw new ConflictException(
        "A versão do dashboard mudou. Recarregue para executar novamente.",
      );
    const level = context.version.levels.find((l) => l.key === levelKey);
    const component = level?.components.find((c) => c.key === componentKey);
    if (!component) throw new NotFoundException("Componente não encontrado.");
    const preset = published?.launcher.parameterPreset as Record<
      string,
      unknown
    > | null;
    const allDefinitions = this.levelDefinitions(
      context.version.parameters,
      level?.arguments,
    );
    const used = this.componentParameterNames(component, allDefinitions, true);
    const selectedNames = [
      ...new Set([
        ...used,
        ...dashboardLevelArguments(level?.arguments).map(
          (argument) => argument.name,
        ),
      ]),
    ];
    const definitions = allDefinitions.filter((p) =>
      selectedNames.includes(p.name),
    );
    const selectedInput = this.pickParameterInput(
      allDefinitions,
      selectedNames,
      {
        ...input,
        ...preset,
      },
    );
    const values = await this.parameters.resolve(
      definitions,
      selectedInput,
      userId,
      context.dashboard.controlAccess
        ? context.dashboard.permissionCode
        : undefined,
    );
    if (component.type === "TEXT")
      return {
        type: "TEXT",
        text: renderDashboardText(component.text, values),
        textConfig: dashboardTextConfig(component.textConfig),
        versionId: context.version.id,
      };
    try {
      const result = await this.sql.executeValues(
        component.dataSource ?? context.dashboard.dataSource,
        component.sqlText,
        definitions,
        values,
        2001,
        10000,
      );
      this.checkSize(result.rows);
      const fields = component.fields as ReportFieldDefinition[];
      if (
        fields.length !== result.fields.length ||
        fields.some(
          (f) =>
            !result.fields.some(
              (actual) =>
                actual.name === f.name &&
                (!f.pgTypeId || f.pgTypeId === actual.dataTypeId),
            ),
        )
      )
        throw new BadRequestException(
          "Fields inconsistentes. Atualize a consulta e publique novamente.",
        );
      const durationMs = Date.now() - started;
      this.logger.log({
        action: "dashboardQuery",
        dashboardId: context.dashboard.id,
        versionId: context.version.id,
        componentKey,
        userId,
        durationMs,
        rowCount: Math.min(result.rows.length, 2000),
      });
      return {
        type: "TABLE",
        rows: result.rows.slice(0, 2000),
        fields,
        truncated: result.rows.length > 2000,
        durationMs,
        versionId: context.version.id,
      };
    } catch (error) {
      this.logger.warn({
        action: "dashboardQueryFailed",
        dashboardId: context.dashboard.id,
        componentKey,
        userId,
        durationMs: Date.now() - started,
      });
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(
        "Não foi possível executar a consulta do dashboard.",
      );
    }
  }
}
