import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, ReportEmailFormat, ScriptScheduleType } from "@prisma/client";
import { randomUUID } from "crypto";
import { CronJob } from "cron";
import { PrismaService } from "src/db/prisma/prisma.service";
import { ReportExecutionEngineService } from "src/report-builder/report-execution-engine.service";
import {
  toPersistence,
  type ScheduleConfig,
} from "src/config/db-scripts/schedule-builder";
import { CodeJobsService } from "./code-jobs.service";
import {
  CreateReportEmailScheduleDto,
  PreviewReportEmailDto,
  UpdateReportEmailScheduleDto,
} from "./dto/report-email-schedule.dto";
import {
  resolveScheduledParameters,
  type ScheduledParameterValue,
} from "./report-email-parameters";
import { renderTemplate, templateContext } from "./report-email-templates";

const includeSchedule = {
  codeJob: true,
  report: {
    select: {
      id: true,
      key: true,
      name: true,
      active: true,
      controlAccess: true,
      permissionCode: true,
      publishedVersionId: true,
      publishedVersion: {
        select: { id: true, version: true, parameters: true },
      },
    },
  },
  recipients: {
    include: {
      user: {
        select: { id: true, name: true, email: true, activeStatus: true },
      },
    },
  },
} satisfies Prisma.ReportEmailScheduleInclude;

@Injectable()
export class ReportEmailSchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly codeJobs: CodeJobsService,
    private readonly engine: ReportExecutionEngineService,
  ) {}

  async list(userId: number) {
    const schedules = await this.prisma.reportEmailSchedule.findMany({
      include: includeSchedule,
      orderBy: { createdAt: "desc" },
    });
    if (userId === 0) return schedules;
    const codes = schedules
      .filter((schedule) => schedule.report.controlAccess)
      .map((schedule) => schedule.report.permissionCode)
      .filter((code): code is string => Boolean(code));
    const grants = codes.length
      ? await this.prisma.userPermission.findMany({
          where: {
            userId,
            permission: { code: { in: codes }, active: true },
          },
          select: { permission: { select: { code: true } } },
        })
      : [];
    const allowed = new Set(grants.map((grant) => grant.permission.code));
    return schedules.filter(
      (schedule) =>
        !schedule.report.controlAccess ||
        Boolean(
          schedule.report.permissionCode &&
            allowed.has(schedule.report.permissionCode),
        ),
    );
  }

  async get(id: string) {
    const schedule = await this.prisma.reportEmailSchedule.findUnique({
      where: { id },
      include: includeSchedule,
    });
    if (!schedule) throw new NotFoundException("Agendamento não encontrado.");
    return schedule;
  }

  async getAuthorized(id: string, userId: number) {
    const schedule = await this.get(id);
    await this.assertReportPermission(schedule.report, userId);
    return schedule;
  }

  async publishedReports(userId: number) {
    const reports = await this.prisma.report.findMany({
      where: {
        active: true,
        publishedVersionId: { not: null },
        publishedVersion: { status: "PUBLISHED" },
      },
      select: {
        id: true,
        key: true,
        name: true,
        description: true,
        controlAccess: true,
        permissionCode: true,
      },
      orderBy: { name: "asc" },
    });
    if (userId === 0)
      return reports.map(
        ({ controlAccess: _control, permissionCode: _code, ...report }) =>
          report,
      );
    const codes = reports
      .filter((report) => report.controlAccess)
      .map((report) => report.permissionCode)
      .filter((code): code is string => Boolean(code));
    const grants = codes.length
      ? await this.prisma.userPermission.findMany({
          where: {
            userId,
            permission: { code: { in: codes }, active: true },
          },
          select: { permission: { select: { code: true } } },
        })
      : [];
    const allowed = new Set(grants.map((grant) => grant.permission.code));
    return reports
      .filter(
        (report) =>
          !report.controlAccess ||
          Boolean(report.permissionCode && allowed.has(report.permissionCode)),
      )
      .map(
        ({ controlAccess: _control, permissionCode: _code, ...report }) =>
          report,
      );
  }

  async reportDefinition(reportId: string, userId: number) {
    const report = await this.assertPublishedReport(reportId, userId);
    return {
      report: { id: report.id, key: report.key, name: report.name },
      version: {
        id: report.publishedVersion!.id,
        version: report.publishedVersion!.version,
      },
      parameters: parameterDefinitions(report.publishedVersion!.parameters),
    };
  }

  recipients() {
    return this.prisma.user
      .findMany({
        where: { activeStatus: true, email: { contains: "@" } },
        select: { id: true, name: true, email: true },
        orderBy: { name: "asc" },
      })
      .then((users) => users.filter((user) => isValidEmail(user.email)));
  }

  async parameterOptions(
    reportId: string,
    parameterName: string,
    userId: number,
    search?: string,
  ) {
    await this.assertPublishedReport(reportId, userId);
    return this.engine.scheduledParameterOptions(
      reportId,
      parameterName,
      userId,
      search,
    );
  }

  async create(dto: CreateReportEmailScheduleDto, userId: number) {
    const report = await this.assertPublishedReport(dto.reportId, userId);
    const recipientIds = await this.validateRecipients(dto.recipientUserIds);
    this.validateParameterConfiguration(
      parameterDefinitions(report.publishedVersion!.parameters),
      dto.parameterValues,
      scheduleTimezone(dto),
    );
    const persisted = persistenceOf(dto);
    const scheduleId = randomUUID();
    const created = await this.prisma.$transaction(async (tx) => {
      const job = await tx.codeJob.create({
        data: {
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          handler: `report-email:${scheduleId}`,
          actionType: "REPORT_EMAIL",
          enabled: dto.enabled ?? true,
          notificarSucesso: dto.notificarSucesso ?? false,
          notificarFalha: dto.notificarFalha ?? true,
          scheduleType: persisted.scheduleType,
          cronExpression: persisted.cronExpression,
          intervalSeconds: persisted.intervalSeconds,
          dailyAtTime: persisted.dailyAtTime,
          weeklyWeekday: persisted.weeklyWeekday,
          weeklyTime: persisted.weeklyTime,
          timezone: persisted.timezone,
          maxAttempts: dto.maxAttempts ?? 3,
          retryDelaySeconds: dto.retryDelaySeconds ?? 60,
        },
      });
      return tx.reportEmailSchedule.create({
        data: {
          id: scheduleId,
          codeJobId: job.id,
          reportId: dto.reportId,
          format: ReportEmailFormat.PDF,
          parameterValues:
            dto.parameterValues as unknown as Prisma.InputJsonValue,
          subjectTemplate: dto.subjectTemplate.trim(),
          bodyTemplate: dto.bodyTemplate.trim(),
          createdByUserId: userId,
          recipients: {
            create: recipientIds.map((recipientUserId) => ({
              userId: recipientUserId,
            })),
          },
        },
        include: includeSchedule,
      });
    });
    await this.codeJobs.reschedule(created.codeJobId);
    return created;
  }

  async update(id: string, dto: UpdateReportEmailScheduleDto, userId: number) {
    const current = await this.get(id);
    const reportId = dto.reportId ?? current.reportId;
    const report = await this.assertPublishedReport(reportId, userId);
    const recipientIds = dto.recipientUserIds
      ? await this.validateRecipients(dto.recipientUserIds)
      : current.recipients.map((recipient) => recipient.userId);
    const parameterValues =
      dto.parameterValues ??
      (current.parameterValues as Record<string, ScheduledParameterValue>);
    this.validateParameterConfiguration(
      parameterDefinitions(report.publishedVersion!.parameters),
      parameterValues,
      dto.scheduleType
        ? scheduleTimezone(dto)
        : (current.codeJob.timezone ?? "America/Sao_Paulo"),
    );
    const persisted = dto.scheduleType ? persistenceOf(dto) : null;
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.codeJob.update({
        where: { id: current.codeJobId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() || null }
            : {}),
          ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
          ...(dto.notificarSucesso !== undefined
            ? { notificarSucesso: dto.notificarSucesso }
            : {}),
          ...(dto.notificarFalha !== undefined
            ? { notificarFalha: dto.notificarFalha }
            : {}),
          ...(dto.maxAttempts !== undefined
            ? { maxAttempts: dto.maxAttempts }
            : {}),
          ...(dto.retryDelaySeconds !== undefined
            ? { retryDelaySeconds: dto.retryDelaySeconds }
            : {}),
          ...(persisted
            ? {
                scheduleType: persisted.scheduleType,
                cronExpression: persisted.cronExpression,
                intervalSeconds: persisted.intervalSeconds,
                dailyAtTime: persisted.dailyAtTime,
                weeklyWeekday: persisted.weeklyWeekday,
                weeklyTime: persisted.weeklyTime,
                timezone: persisted.timezone,
              }
            : {}),
        },
      });
      if (dto.recipientUserIds) {
        await tx.reportEmailScheduleRecipient.deleteMany({
          where: { scheduleId: id },
        });
      }
      return tx.reportEmailSchedule.update({
        where: { id },
        data: {
          ...(dto.reportId !== undefined ? { reportId } : {}),
          ...(dto.parameterValues !== undefined
            ? {
                parameterValues:
                  parameterValues as unknown as Prisma.InputJsonValue,
              }
            : {}),
          ...(dto.subjectTemplate !== undefined
            ? { subjectTemplate: dto.subjectTemplate.trim() }
            : {}),
          ...(dto.bodyTemplate !== undefined
            ? { bodyTemplate: dto.bodyTemplate.trim() }
            : {}),
          ...(dto.recipientUserIds
            ? {
                recipients: {
                  create: recipientIds.map((recipientUserId) => ({
                    userId: recipientUserId,
                  })),
                },
              }
            : {}),
        },
        include: includeSchedule,
      });
    });
    await this.codeJobs.reschedule(current.codeJobId);
    return updated;
  }

  async remove(id: string, userId: number) {
    const schedule = await this.getAuthorized(id, userId);
    await this.codeJobs.unschedule(schedule.codeJobId);
    await this.prisma.codeJob.delete({ where: { id: schedule.codeJobId } });
    return { id, deleted: true };
  }

  async preview(dto: PreviewReportEmailDto, userId: number) {
    const report = await this.assertPublishedReport(dto.reportId, userId);
    const users = await this.loadRecipients(dto.recipientUserIds);
    const timezone = dto.timezone ?? "America/Sao_Paulo";
    const parameters = resolveScheduledParameters(
      parameterDefinitions(report.publishedVersion!.parameters),
      dto.parameterValues,
      new Date(),
      timezone,
    );
    const context = templateContext(
      report.name,
      parameters,
      new Date(),
      timezone,
    );
    return {
      subject: renderTemplate(dto.subjectTemplate, context, true),
      body: renderTemplate(dto.bodyTemplate, context, false),
      recipients: users.map(({ id, name, email }) => ({ id, name, email })),
      attachmentName: `report-${slug(report.name)}.pdf`,
    };
  }

  async deliveries(id: string, userId: number) {
    await this.getAuthorized(id, userId);
    return this.prisma.reportEmailDelivery.findMany({
      where: { scheduleId: id },
      orderBy: { startedAt: "desc" },
      take: 200,
    });
  }

  private async assertPublishedReport(reportId: string, userId: number) {
    const report = await this.prisma.report.findFirst({
      where: { id: reportId, active: true },
      select: {
        id: true,
        key: true,
        name: true,
        controlAccess: true,
        permissionCode: true,
        publishedVersion: {
          select: { id: true, version: true, status: true, parameters: true },
        },
      },
    });
    if (
      !report?.publishedVersion ||
      report.publishedVersion.status !== "PUBLISHED"
    )
      throw new BadRequestException(
        "O relatório precisa estar ativo e possuir versão publicada.",
      );
    await this.assertReportPermission(report, userId);
    return report;
  }

  private async assertReportPermission(
    report: { controlAccess: boolean; permissionCode: string | null },
    userId: number,
  ) {
    if (!report.controlAccess || userId === 0) return;
    if (!Number.isInteger(userId) || !report.permissionCode)
      throw new ForbiddenException(
        "Você não tem permissão para este relatório.",
      );
    const grant = await this.prisma.userPermission.findFirst({
      where: {
        userId,
        permission: { code: report.permissionCode, active: true },
      },
      select: { id: true },
    });
    if (!grant)
      throw new ForbiddenException(
        "Você não tem permissão para este relatório.",
      );
  }

  private async validateRecipients(ids: number[]) {
    const unique = [...new Set(ids)];
    const users = await this.loadRecipients(unique);
    if (users.length !== unique.length)
      throw new BadRequestException(
        "Há destinatário inativo, inexistente ou sem e-mail válido.",
      );
    return unique;
  }

  private loadRecipients(ids: number[]) {
    return this.prisma.user
      .findMany({
        where: { id: { in: [...new Set(ids)] }, activeStatus: true },
        select: { id: true, name: true, email: true },
      })
      .then((users) => users.filter((user) => isValidEmail(user.email)));
  }

  private validateParameterConfiguration(
    definitions: Array<{ name: string; type?: string; required?: boolean }>,
    values: Record<string, ScheduledParameterValue>,
    timezone: string,
  ) {
    resolveScheduledParameters(definitions, values, new Date(), timezone);
  }
}

function persistenceOf(dto: {
  scheduleType?: ScriptScheduleType;
  cron?: { cron: string; timezone?: string };
  interval?: { everySeconds: number };
  dailyAt?: { time: string; timezone?: string };
  weeklyAt?: { weekday: number; time: string; timezone?: string };
}) {
  const type = dto.scheduleType;
  const config: ScheduleConfig | null =
    type === "CRON" && dto.cron
      ? { type, cron: dto.cron.cron, timezone: dto.cron.timezone }
      : type === "INTERVAL" && dto.interval
        ? { type, everySeconds: dto.interval.everySeconds }
        : type === "DAILY_AT" && dto.dailyAt
          ? { type, time: dto.dailyAt.time, timezone: dto.dailyAt.timezone }
          : type === "WEEKLY_AT" && dto.weeklyAt
            ? {
                type,
                weekday: dto.weeklyAt.weekday,
                time: dto.weeklyAt.time,
                timezone: dto.weeklyAt.timezone,
              }
            : null;
  if (!config)
    throw new BadRequestException("Configuração de recorrência incompleta.");
  try {
    const persisted = toPersistence(config);
    if (persisted.scheduleType === "CRON" && persisted.cronExpression) {
      new CronJob(
        persisted.cronExpression,
        () => undefined,
        null,
        false,
        persisted.timezone,
      );
    }
    return {
      ...persisted,
      dailyAtTime: type === "DAILY_AT" ? (dto.dailyAt?.time ?? null) : null,
      weeklyWeekday:
        type === "WEEKLY_AT" ? (dto.weeklyAt?.weekday ?? null) : null,
      weeklyTime: type === "WEEKLY_AT" ? (dto.weeklyAt?.time ?? null) : null,
    };
  } catch {
    throw new BadRequestException("Configuração de recorrência inválida.");
  }
}

function scheduleTimezone(dto: {
  cron?: { timezone?: string };
  dailyAt?: { timezone?: string };
  weeklyAt?: { timezone?: string };
}) {
  return (
    dto.cron?.timezone ??
    dto.dailyAt?.timezone ??
    dto.weeklyAt?.timezone ??
    "America/Sao_Paulo"
  );
}

function parameterDefinitions(raw: Prisma.JsonValue) {
  return Array.isArray(raw)
    ? (raw as Array<{
        name: string;
        label?: string;
        type?: string;
        required?: boolean;
        source?: string;
      }>)
    : [];
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? "").trim());
}

function slug(value: string) {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "relatorio"
  );
}
