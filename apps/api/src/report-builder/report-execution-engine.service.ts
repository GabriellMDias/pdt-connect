import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  Prisma,
  ReportExecutionStatus,
  ReportOutputType,
  ReportVersionStatus,
} from "@prisma/client";
import { PrismaService } from "src/db/prisma/prisma.service";
import { ReportCalculationService } from "./report-calculation.service";
import type {
  ReportFieldDefinition,
  ReportGroupDefinition,
  ReportLayoutDefinition,
  ReportPageConfig,
  ReportParameterDefinition,
  ReportVariableDefinition,
  ReportVersionSnapshot,
} from "./report-layout.types";
import { ReportParametersService } from "./report-parameters.service";
import {
  ReportRendererService,
  type RenderedReport,
} from "./report-renderer.service";
import { ReportSqlService } from "./report-sql.service";

export type ReportVersionMode = "DRAFT" | "PUBLISHED";
export type ReportExecutionRequest = {
  reportId?: string;
  reportKey?: string;
  launcherId?: string;
  versionMode: ReportVersionMode;
  outputType: ReportOutputType;
  parameters?: Record<string, unknown>;
  userId: number | null;
  access: "designer" | "runtime" | "scheduled";
};

export type PreparedReport = {
  executionId: string;
  report: { id: string; key: string; name: string };
  version: { id: string; version: number; status: string };
  rendered: RenderedReport;
  rowCount: number;
};

@Injectable()
export class ReportExecutionEngineService {
  private readonly logger = new Logger(ReportExecutionEngineService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly parameters: ReportParametersService,
    private readonly sql: ReportSqlService,
    private readonly calculations: ReportCalculationService,
    private readonly renderer: ReportRendererService,
  ) {}

  async execute<T = PreparedReport>(
    request: ReportExecutionRequest,
    finalize?: (prepared: PreparedReport) => Promise<T>,
  ): Promise<T> {
    const started = Date.now();
    this.assertExecutionContext(request);
    const resolved = await this.resolveReport(request);
    await this.assertAccess(resolved.report, request);
    const snapshot = snapshotOf(resolved.version);
    const inputParameters = mergeParameterPreset(
      request.parameters,
      resolved.launcher?.parameterPreset,
    );
    const execution = await this.prisma.reportExecution.create({
      data: {
        reportId: resolved.report.id,
        reportVersionId: snapshot.id,
        userId: request.userId,
        source: resolved.report.dataSource,
        parameters: toJson(redactParameters(inputParameters)),
        outputType: request.outputType,
      },
      select: { id: true },
    });
    let rowCount: number | null = null;
    try {
      const parameterValues = await this.parameters.resolve(
        snapshot.parameters,
        inputParameters,
        request.userId ?? -1,
        resolved.report.permissionCode,
      );
      const limit = this.rowLimit(request.outputType);
      const result = await this.sql.executeValues(
        resolved.report.dataSource,
        snapshot.sqlText,
        snapshot.parameters,
        parameterValues,
        limit + 1,
      );
      if (result.rows.length > limit)
        throw new BadRequestException(
          `O resultado excede o limite de ${limit} linhas. Restrinja os parâmetros ou a consulta para gerar o relatório completo.`,
        );
      this.assertFields(
        snapshot.fields,
        result.fields.map((field) => field.name),
      );
      this.assertResultSize(result.rows);
      this.assertMetadataReferences(snapshot);
      rowCount = result.rows.length;
      const detail = snapshot.layout.bands.find(
        (band) => band.id === "detail" || band.type === "detail",
      );
      if (!detail)
        throw new BadRequestException("A Detail Band é obrigatória.");
      const calculation = this.calculations.calculate(
        result.rows,
        snapshot.variables,
        snapshot.groups,
        detail,
      );
      const rendered = this.renderer.render({
        reportName: resolved.report.name,
        pageConfig: snapshot.pageConfig,
        layout: snapshot.layout,
        fields: snapshot.fields,
        parameters: parameterValues,
        variableDefinitions: snapshot.variables,
        reportVariables: calculation.reportVariables,
        groups: snapshot.groups,
        rows: calculation.rows,
        blocks: calculation.blocks,
      });
      const prepared: PreparedReport = {
        executionId: execution.id,
        report: {
          id: resolved.report.id,
          key: resolved.report.key,
          name: resolved.report.name,
        },
        version: {
          id: snapshot.id,
          version: snapshot.version,
          status: snapshot.status,
        },
        rendered,
        rowCount: result.rows.length,
      };
      const output = finalize
        ? await finalize(prepared)
        : (prepared as unknown as T);
      await this.prisma.reportExecution.update({
        where: { id: execution.id },
        data: {
          status: ReportExecutionStatus.SUCCESS,
          finishedAt: new Date(),
          durationMs: Date.now() - started,
          rowCount,
          parameters: toJson(redactParameters(parameterValues)),
        },
      });
      return output;
    } catch (error) {
      const safe = publicError(error);
      await this.prisma.reportExecution
        .update({
          where: { id: execution.id },
          data: {
            status: ReportExecutionStatus.FAILED,
            finishedAt: new Date(),
            durationMs: Date.now() - started,
            rowCount,
            errorCode: safe.code,
            errorMessage: safe.message,
          },
        })
        .catch((historyError: unknown) =>
          this.logger.error(
            `Falha ao registrar execução ${execution.id}: ${technicalMessage(historyError)}`,
          ),
        );
      this.logger.warn(
        `Execução ${execution.id} falhou (${safe.code}): ${technicalMessage(error)}`,
      );
      if (error instanceof HttpException) throw error;
      throw new BadRequestException(safe.message);
    }
  }

  async runtimeDefinition(reportKey: string, userId: number) {
    return this.publishedDefinition({ reportKey }, userId);
  }

  async launcherDefinition(launcherId: string, userId: number) {
    return this.publishedDefinition({ launcherId }, userId);
  }

  private async publishedDefinition(
    identifier: { reportKey?: string; launcherId?: string },
    userId: number,
  ) {
    const request: ReportExecutionRequest = {
      ...identifier,
      versionMode: "PUBLISHED",
      outputType: ReportOutputType.LAUNCHER,
      userId,
      access: "runtime",
    };
    const resolved = await this.resolveReport(request);
    await this.assertAccess(resolved.report, request);
    const snapshot = snapshotOf(resolved.version);
    return {
      launcher: resolved.launcher
        ? {
            id: resolved.launcher.id,
            label: resolved.launcher.label,
            parameterPreset: jsonObject(resolved.launcher.parameterPreset),
          }
        : null,
      report: {
        key: resolved.report.key,
        name: resolved.report.name,
        description: resolved.report.description,
      },
      version: { id: snapshot.id, version: snapshot.version },
      parameters: snapshot.parameters.map(
        ({ sampleValue: _sample, ...item }) => item,
      ),
    };
  }

  async parameterOptions(
    reportKey: string,
    parameterName: string,
    userId: number,
    search?: string,
  ) {
    return this.publishedParameterOptions(
      { reportKey },
      parameterName,
      userId,
      search,
    );
  }

  async launcherParameterOptions(
    launcherId: string,
    parameterName: string,
    userId: number,
    search?: string,
  ) {
    return this.publishedParameterOptions(
      { launcherId },
      parameterName,
      userId,
      search,
    );
  }

  private async publishedParameterOptions(
    identifier: { reportKey?: string; launcherId?: string },
    parameterName: string,
    userId: number,
    search?: string,
  ) {
    const request: ReportExecutionRequest = {
      ...identifier,
      versionMode: "PUBLISHED",
      outputType: ReportOutputType.LAUNCHER,
      userId,
      access: "runtime",
    };
    const resolved = await this.resolveReport(request);
    await this.assertAccess(resolved.report, request);
    const definition = snapshotOf(resolved.version).parameters.find(
      (parameter) => parameter.name === parameterName,
    );
    if (!definition) throw new NotFoundException("Parâmetro não encontrado.");
    return this.parameters.options(
      definition,
      userId,
      resolved.report.permissionCode,
      search,
    );
  }

  async draftParameterOptions(
    reportId: string,
    parameterName: string,
    userId: number,
    search?: string,
  ) {
    const resolved = await this.resolveReport({
      reportId,
      versionMode: "DRAFT",
      outputType: ReportOutputType.PREVIEW,
      userId,
      access: "designer",
    });
    const definition = snapshotOf(resolved.version).parameters.find(
      (parameter) => parameter.name === parameterName,
    );
    if (!definition) throw new NotFoundException("Parâmetro não encontrado.");
    return this.parameters.options(
      definition,
      userId,
      resolved.report.permissionCode,
      search,
    );
  }

  async scheduledParameterOptions(
    reportId: string,
    parameterName: string,
    userId: number,
    search?: string,
  ) {
    const resolved = await this.resolveReport({
      reportId,
      versionMode: "PUBLISHED",
      outputType: ReportOutputType.SCHEDULED_EMAIL,
      userId,
      access: "scheduled",
    });
    const definition = snapshotOf(resolved.version).parameters.find(
      (parameter) => parameter.name === parameterName,
    );
    if (!definition) throw new NotFoundException("Parâmetro não encontrado.");
    return this.parameters.options(
      definition,
      userId,
      resolved.report.permissionCode,
      search,
    );
  }

  private async resolveReport(request: ReportExecutionRequest) {
    if (request.launcherId) {
      const launcher = await this.prisma.reportLauncher.findUnique({
        where: { id: request.launcherId },
        include: {
          report: {
            include: { draftVersion: true, publishedVersion: true },
          },
        },
      });
      if (
        !launcher ||
        !launcher.enabled ||
        !launcher.report.active ||
        !launcher.report.publishedVersion ||
        launcher.report.publishedVersion.status !==
          ReportVersionStatus.PUBLISHED
      )
        throw new NotFoundException("Launcher não encontrado.");
      return {
        report: launcher.report,
        version: launcher.report.publishedVersion,
        launcher,
      };
    }
    const report = await this.prisma.report.findFirst({
      where: request.reportId
        ? { id: request.reportId }
        : { key: request.reportKey },
      include: { draftVersion: true, publishedVersion: true },
    });
    if (!report) throw new NotFoundException("Relatório não encontrado.");
    if (request.versionMode === "PUBLISHED" && !report.active)
      throw new NotFoundException("Relatório não encontrado.");
    const version =
      request.versionMode === "DRAFT"
        ? report.draftVersion
        : report.publishedVersion;
    if (!version)
      throw new BadRequestException(
        request.versionMode === "DRAFT"
          ? "O relatório não possui versão DRAFT."
          : "O relatório não possui versão publicada.",
      );
    if (
      request.versionMode === "PUBLISHED" &&
      version.status !== ReportVersionStatus.PUBLISHED
    )
      throw new BadRequestException("A versão publicada está inconsistente.");
    if (
      request.versionMode === "DRAFT" &&
      version.status !== ReportVersionStatus.DRAFT
    )
      throw new BadRequestException("O Designer só pode executar DRAFT.");
    return { report, version, launcher: null };
  }

  private async assertAccess(
    report: {
      controlAccess: boolean;
      permissionCode: string | null;
    },
    request: ReportExecutionRequest,
  ) {
    if (request.access !== "runtime" || !report.controlAccess) return;
    if (request.userId === 0) return;
    if (!request.userId || !report.permissionCode)
      throw new ForbiddenException(
        "Você não tem permissão para este relatório.",
      );
    const grant = await this.prisma.userPermission.findFirst({
      where: {
        userId: request.userId,
        permission: { code: report.permissionCode, active: true },
      },
      select: { id: true },
    });
    if (!grant)
      throw new ForbiddenException(
        "Você não tem permissão para este relatório.",
      );
  }

  private rowLimit(output: ReportOutputType) {
    const fallback =
      output === ReportOutputType.PDF ||
      output === ReportOutputType.SCHEDULED_EMAIL
        ? 10_000
        : output === ReportOutputType.PREVIEW
          ? 2_000
          : 5_000;
    const key =
      output === ReportOutputType.PDF ||
      output === ReportOutputType.SCHEDULED_EMAIL
        ? "REPORT_PDF_MAX_ROWS"
        : output === ReportOutputType.PREVIEW
          ? "REPORT_PREVIEW_MAX_ROWS"
          : "REPORT_EXECUTION_MAX_ROWS";
    const value = Number(this.config.get<number | string>(key) ?? fallback);
    // The shared adapter caps retrieval at 50,000 rows. Reserve one row to
    // detect truncation before computing totals or generating a partial PDF.
    return Math.min(
      Math.max(Number.isFinite(value) ? Math.trunc(value) : fallback, 1),
      49_999,
    );
  }

  private assertResultSize(rows: Record<string, unknown>[]) {
    const configured = Number(
      this.config.get<number | string>("REPORT_MAX_RESULT_BYTES") ?? 25_000_000,
    );
    const maxBytes = Math.min(
      Math.max(
        Number.isFinite(configured) ? Math.trunc(configured) : 25_000_000,
        1_024,
      ),
      512_000_000,
    );
    if (approximateBytes(rows, maxBytes) > maxBytes)
      throw new BadRequestException(
        `O resultado excede o limite de ${maxBytes} bytes. Restrinja os parâmetros ou as colunas da consulta.`,
      );
  }

  private assertFields(
    definitions: ReportFieldDefinition[],
    actualNames: string[],
  ) {
    const duplicateDefinitions = duplicates(
      definitions.map((field) => field.name),
    );
    const duplicateActual = duplicates(actualNames);
    const expected = new Set(definitions.map((field) => field.name));
    const actual = new Set(actualNames);
    const missing = [...expected].filter((name) => !actual.has(name));
    const unexpected = [...actual].filter((name) => !expected.has(name));
    if (
      missing.length ||
      unexpected.length ||
      duplicateDefinitions.length ||
      duplicateActual.length
    )
      throw new BadRequestException(
        [
          "Os Fields salvos não correspondem ao resultado da SQL.",
          duplicateDefinitions.length
            ? `Fields duplicados no snapshot: ${duplicateDefinitions.join(", ")}.`
            : "",
          duplicateActual.length
            ? `Colunas duplicadas na SQL: ${duplicateActual.join(", ")}.`
            : "",
          missing.length ? `Ausentes: ${missing.join(", ")}.` : "",
          unexpected.length ? `Não cadastrados: ${unexpected.join(", ")}.` : "",
          "Atualize os Fields pelo Report Query e publique novamente.",
        ]
          .filter(Boolean)
          .join(" "),
      );
  }

  private assertMetadataReferences(snapshot: ReportVersionSnapshot) {
    const fields = new Set(snapshot.fields.map((field) => field.name));
    const invalidGroups = snapshot.groups
      .filter((group) => !fields.has(group.fieldName))
      .map((group) => `${group.name} -> ${group.fieldName}`);
    const invalidVariables = snapshot.variables
      .filter(
        (variable) =>
          (variable.fieldName && !fields.has(variable.fieldName)) ||
          (variable.calculation !== "count" && !variable.fieldName),
      )
      .map((variable) => `${variable.name} -> ${variable.fieldName ?? "?"}`);
    if (invalidGroups.length || invalidVariables.length)
      throw new BadRequestException(
        [
          "Groups ou Variables referenciam Fields inexistentes.",
          invalidGroups.length ? `Groups: ${invalidGroups.join(", ")}.` : "",
          invalidVariables.length
            ? `Variables: ${invalidVariables.join(", ")}.`
            : "",
          "Atualize os metadados no Designer e publique novamente.",
        ]
          .filter(Boolean)
          .join(" "),
      );
  }

  private assertExecutionContext(request: ReportExecutionRequest) {
    if (request.access === "designer" && request.versionMode !== "DRAFT")
      throw new BadRequestException(
        "O Designer só pode executar versão DRAFT.",
      );
    if (request.access !== "designer" && request.versionMode !== "PUBLISHED")
      throw new BadRequestException(
        "Execuções de Launcher e agendamentos exigem versão PUBLISHED.",
      );
  }
}

function duplicates(values: string[]) {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) repeated.add(value);
    seen.add(value);
  }
  return [...repeated];
}

function snapshotOf(version: {
  id: string;
  reportId: string;
  version: number;
  status: ReportVersionStatus;
  sqlText: string;
  pageConfig: Prisma.JsonValue;
  layout: Prisma.JsonValue;
  parameters: Prisma.JsonValue;
  fields: Prisma.JsonValue;
  variables: Prisma.JsonValue;
  groups: Prisma.JsonValue;
}): ReportVersionSnapshot {
  const pageConfig = version.pageConfig as unknown as ReportPageConfig;
  const layout = version.layout as unknown as ReportLayoutDefinition;
  if (!pageConfig || !layout || !Array.isArray(layout.bands))
    throw new BadRequestException("O layout da versão está inválido.");
  const groups = arrayOf<ReportGroupDefinition>(version.groups).map(
    (group) => ({
      ...group,
      // Group bands are edited in layout.bands by the Designer. Treat that
      // collection as the canonical persisted representation at execution
      // time so an older embedded group snapshot cannot be rendered.
      headerBand:
        layout.bands.find((band) => band.id === group.headerBand.id) ??
        group.headerBand,
      footerBand:
        layout.bands.find((band) => band.id === group.footerBand.id) ??
        group.footerBand,
    }),
  );
  return {
    id: version.id,
    reportId: version.reportId,
    version: version.version,
    status: version.status,
    sqlText: version.sqlText,
    pageConfig,
    layout,
    parameters: arrayOf<ReportParameterDefinition>(version.parameters),
    fields: arrayOf<ReportFieldDefinition>(version.fields),
    variables: arrayOf<ReportVariableDefinition>(version.variables),
    groups,
  };
}

function arrayOf<T>(value: Prisma.JsonValue): T[] {
  if (!Array.isArray(value))
    throw new BadRequestException("Metadados da versão estão inválidos.");
  return value as unknown as T[];
}

function redactParameters(values: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      /password|senha|secret|token|credential/i.test(key)
        ? "[REDACTED]"
        : truncateValue(value),
    ]),
  );
}

function truncateValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.slice(0, 100).map(truncateValue);
  if (typeof value === "string") {
    const text = value.slice(0, 500);
    if (
      (/@/.test(text) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) ||
      /postgres(?:ql)?:\/\//i.test(text) ||
      /^\d{11,14}$/.test(text.replace(/\D/g, ""))
    )
      return "[REDACTED]";
    return text;
  }
  if (value === null || typeof value === "number" || typeof value === "boolean")
    return value;
  return String(value ?? "").slice(0, 500);
}

function toJson(value: unknown) {
  return value as Prisma.InputJsonValue;
}

function jsonObject(value: Prisma.JsonValue | null | undefined) {
  if (!value || Array.isArray(value) || typeof value !== "object") return {};
  return value as Record<string, unknown>;
}

function mergeParameterPreset(
  values: Record<string, unknown> | undefined,
  preset: Prisma.JsonValue | null | undefined,
) {
  return { ...(values ?? {}), ...jsonObject(preset) };
}

function publicError(error: unknown) {
  if (error instanceof HttpException) {
    const response = error.getResponse();
    const message =
      typeof response === "string"
        ? response
        : Array.isArray((response as { message?: unknown }).message)
          ? (response as { message: string[] }).message.join("; ")
          : String(
              (response as { message?: unknown }).message ?? error.message,
            );
    return {
      code: `HTTP_${error.getStatus()}`,
      message: sanitizeMessage(message),
    };
  }
  return {
    code: "REPORT_EXECUTION_FAILED",
    message:
      "Não foi possível executar o relatório. Verifique a SQL e os parâmetros.",
  };
}

function sanitizeMessage(value: string) {
  return value
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[CONEXAO]")
    .replace(/password\s*[=:]\s*[^\s,;]+/gi, "password=[REDACTED]")
    .slice(0, 2000);
}

function technicalMessage(error: unknown) {
  if (error instanceof HttpException) return publicError(error).message;
  const record = error as { code?: unknown; name?: unknown } | null;
  const name =
    error instanceof Error
      ? error.name
      : typeof record?.name === "string"
        ? record.name
        : "Error";
  const code =
    typeof record?.code === "string" ? ` (${record.code.slice(0, 40)})` : "";
  return `${name}${code}`;
}

function approximateBytes(value: unknown, stopAfter: number): number {
  const seen = new Set<object>();
  let total = 0;
  const visit = (item: unknown) => {
    if (total > stopAfter || item === null || item === undefined) return;
    if (typeof item === "string") {
      total += Buffer.byteLength(item, "utf8");
      return;
    }
    if (typeof item === "number" || typeof item === "boolean") {
      total += 8;
      return;
    }
    if (typeof item === "bigint") {
      total += Buffer.byteLength(item.toString(), "utf8");
      return;
    }
    if (item instanceof Date) {
      total += 24;
      return;
    }
    if (Buffer.isBuffer(item)) {
      total += item.byteLength;
      return;
    }
    if (typeof item !== "object" || seen.has(item)) return;
    seen.add(item);
    if (Array.isArray(item)) {
      for (const child of item) visit(child);
      return;
    }
    for (const [key, child] of Object.entries(item)) {
      total += Buffer.byteLength(key, "utf8");
      visit(child);
    }
  };
  visit(value);
  return total;
}
