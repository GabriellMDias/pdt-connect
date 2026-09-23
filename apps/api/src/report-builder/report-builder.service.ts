import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, ReportVersionStatus } from "@prisma/client";
import { createHash } from "crypto";
import { PrismaService } from "src/db/prisma/prisma.service";
import {
  CreateReportDto,
  PublishReportDto,
  SaveDraftDto,
  UpdateReportDto,
} from "./dto/report-builder.dto";
import { defaultLayout, DEFAULT_PAGE_CONFIG } from "./report-layout.types";
import { validatePrintWhenExpression } from "./print-when-expression";

const json = (value: unknown) => value as Prisma.InputJsonValue;

@Injectable()
export class ReportBuilderService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.report.findMany({
      include: {
        draftVersion: {
          select: { id: true, version: true, revision: true, updatedAt: true },
        },
        publishedVersion: {
          select: { id: true, version: true, publishedAt: true },
        },
      },
      orderBy: { name: "asc" },
    });
  }

  async create(dto: CreateReportDto) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const report = await tx.report.create({
          data: {
            key: dto.key,
            name: dto.name.trim(),
            description: dto.description?.trim() || null,
            dataSource: dto.dataSource,
            controlAccess: dto.controlAccess ?? false,
            permissionCode: null,
          },
        });
        const permissionCode = dto.controlAccess
          ? reportPermissionCode(report.id)
          : null;
        if (permissionCode) {
          await tx.permission.create({
            data: {
              code: permissionCode,
              label: report.name,
              useStorePermission: true,
              groupPath: "Relatórios",
              sourceType: "REPORT",
              sourceId: report.id,
              active: true,
            },
          });
          await tx.report.update({
            where: { id: report.id },
            data: { permissionCode },
          });
        }
        const layout = defaultLayout();
        const draft = await tx.reportVersion.create({
          data: {
            reportId: report.id,
            version: 1,
            pageConfig: json(DEFAULT_PAGE_CONFIG),
            layout: json(layout),
            parameters: [],
            fields: [],
            variables: [],
            groups: [],
          },
        });
        await tx.report.update({
          where: { id: report.id },
          data: { draftVersionId: draft.id },
        });
        return { ...report, permissionCode, draftVersion: draft };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException("Já existe um relatório com esta chave.");
      throw error;
    }
  }

  async get(id: string) {
    const report = await this.prisma.report.findUnique({
      where: { id },
      include: { draftVersion: true, publishedVersion: true },
    });
    if (!report) throw new NotFoundException("Relatório não encontrado.");
    return report;
  }

  async update(id: string, dto: UpdateReportDto) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.report.findUnique({ where: { id } });
      if (!current) throw new NotFoundException("Relatório não encontrado.");
      const name = dto.name?.trim() || current.name;
      const active = dto.active ?? current.active;
      const controlAccess = dto.controlAccess ?? current.controlAccess;
      const permissionCode = controlAccess
        ? reportPermissionCode(current.id)
        : null;

      if (controlAccess) {
        await tx.permission.upsert({
          where: { code: permissionCode! },
          update: {
            label: name,
            useStorePermission: true,
            groupPath: "Relatórios",
            sourceType: "REPORT",
            sourceId: current.id,
            active,
          },
          create: {
            code: permissionCode!,
            label: name,
            useStorePermission: true,
            groupPath: "Relatórios",
            sourceType: "REPORT",
            sourceId: current.id,
            active,
          },
        });
      }
      if (current.permissionCode && (!controlAccess || !active)) {
        await tx.permission.updateMany({
          where: { code: current.permissionCode, sourceType: "REPORT" },
          data: { active: false },
        });
      }

      return tx.report.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() || null }
            : {}),
          ...(dto.active !== undefined ? { active } : {}),
          ...(dto.controlAccess !== undefined ? { controlAccess } : {}),
          permissionCode,
        },
      });
    });
  }

  remove(id: string) {
    return this.update(id, { active: false });
  }

  async executions(id: string) {
    await this.get(id);
    return this.prisma.reportExecution.findMany({
      where: { reportId: id },
      select: {
        id: true,
        reportVersionId: true,
        userId: true,
        source: true,
        parameters: true,
        outputType: true,
        status: true,
        startedAt: true,
        finishedAt: true,
        durationMs: true,
        rowCount: true,
        errorCode: true,
        errorMessage: true,
      },
      orderBy: { startedAt: "desc" },
      take: 100,
    });
  }

  async draft(id: string) {
    const report = await this.get(id);
    if (report.draftVersion)
      return { report: stripVersions(report), version: report.draftVersion };
    if (!report.publishedVersion)
      throw new NotFoundException("Relatório não possui versão disponível.");
    const created = await this.prisma.$transaction(async (tx) => {
      // Serialize draft allocation for this report and re-read after obtaining
      // the lock: another session may already have created or published it.
      await tx.$queryRaw`SELECT "id" FROM "Report" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const current = await tx.report.findUnique({
        where: { id },
        include: { draftVersion: true, publishedVersion: true },
      });
      if (!current) throw new NotFoundException("Relatório não encontrado.");
      if (current.draftVersion) return current.draftVersion;
      const source = current.publishedVersion;
      if (!source)
        throw new NotFoundException("Relatório não possui versão disponível.");
      const max = await tx.reportVersion.aggregate({
        where: { reportId: id },
        _max: { version: true },
      });
      const version = await tx.reportVersion.create({
        data: {
          reportId: id,
          version: (max._max.version ?? 0) + 1,
          schemaVersion: source.schemaVersion,
          sqlText: source.sqlText,
          pageConfig: source.pageConfig as Prisma.InputJsonValue,
          layout: source.layout as Prisma.InputJsonValue,
          parameters: source.parameters as Prisma.InputJsonValue,
          fields: source.fields as Prisma.InputJsonValue,
          variables: source.variables as Prisma.InputJsonValue,
          groups: source.groups as Prisma.InputJsonValue,
        },
      });
      await tx.report.update({
        where: { id },
        data: { draftVersionId: version.id },
      });
      return version;
    });
    return { report: stripVersions(report), version: created };
  }

  async saveDraft(id: string, dto: SaveDraftDto) {
    validateDraft(dto);
    const current = await this.draft(id);
    if (dto.versionId && dto.versionId !== current.version.id)
      throw new ConflictException(
        "A versão do draft mudou. Recarregue antes de salvar.",
      );
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.reportVersion.updateMany({
        where: {
          id: current.version.id,
          status: ReportVersionStatus.DRAFT,
          revision: dto.revision,
        },
        data: {
          sqlText: dto.sqlText,
          pageConfig: json(dto.pageConfig),
          layout: json(dto.layout),
          parameters: json(dto.parameters),
          fields: json(dto.fields),
          variables: json(dto.variables),
          groups: json(dto.groups),
          revision: { increment: 1 },
        },
      });
      if (result.count !== 1)
        throw new ConflictException(
          "O draft foi alterado em outra sessão. Recarregue antes de salvar.",
        );
      // Read while the update's row lock is still held. A second writer must not
      // lend its revision to this editor's acknowledgement (lost-update risk).
      const version = await tx.reportVersion.findUniqueOrThrow({
        where: { id: current.version.id },
      });
      return { report: current.report, version };
    });
  }

  async publish(id: string, dto: PublishReportDto = {}) {
    const { version } = await this.draft(id);
    if (
      (dto.versionId !== undefined && dto.versionId !== version.id) ||
      (dto.revision !== undefined && dto.revision !== version.revision)
    )
      throw new ConflictException(
        "O draft foi alterado em outra sessão. Recarregue antes de publicar.",
      );
    if (!version.sqlText.trim())
      throw new BadRequestException("Informe a SQL antes de publicar.");
    const checksum = createHash("sha256")
      .update(
        JSON.stringify({
          sqlText: version.sqlText,
          pageConfig: version.pageConfig,
          layout: version.layout,
          parameters: version.parameters,
          fields: version.fields,
          variables: version.variables,
          groups: version.groups,
        }),
      )
      .digest("hex");
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.reportVersion.updateMany({
        where: {
          id: version.id,
          reportId: id,
          status: ReportVersionStatus.DRAFT,
          revision: version.revision,
        },
        data: {
          status: ReportVersionStatus.PUBLISHED,
          publishedAt: new Date(),
          checksum,
        },
      });
      if (result.count !== 1)
        throw new ConflictException(
          "O draft foi alterado em outra sessão. Recarregue antes de publicar.",
        );
      const linked = await tx.report.updateMany({
        where: { id, draftVersionId: version.id },
        data: { publishedVersionId: version.id, draftVersionId: null },
      });
      if (linked.count !== 1)
        throw new ConflictException(
          "A versão do draft mudou. Recarregue antes de publicar.",
        );
      return tx.reportVersion.findUniqueOrThrow({ where: { id: version.id } });
    });
  }
}

function reportPermissionCode(reportId: string) {
  return `reports:execute:${reportId}`;
}

function stripVersions<
  T extends { draftVersion?: unknown; publishedVersion?: unknown },
>(report: T) {
  const {
    draftVersion: _draft,
    publishedVersion: _published,
    ...plain
  } = report;
  return plain;
}

function validateDraft(dto: SaveDraftDto) {
  const layout = dto.layout as {
    bands?: Array<{
      id?: string;
      type?: string;
      printWhenExpression?: string;
      components?: Array<{ printWhenExpression?: string }>;
    }>;
  };
  if (
    !Array.isArray(layout.bands) ||
    !layout.bands.some((band) => band.id === "detail" || band.type === "detail")
  ) {
    throw new BadRequestException("A Detail Band é obrigatória.");
  }
  for (const band of layout.bands) {
    validatePrintWhenExpression(band.printWhenExpression);
    for (const component of band.components ?? [])
      validatePrintWhenExpression(component.printWhenExpression);
  }
}
