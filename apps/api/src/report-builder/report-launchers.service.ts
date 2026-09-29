import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import { PrismaService } from "src/db/prisma/prisma.service";
import { assertLauncherMenuKey } from "src/launcher-menu/launcher-menu.service";
import {
  CreateReportLauncherDto,
  UpdateReportLauncherDto,
} from "./dto/report-launcher.dto";

@Injectable()
export class ReportLaunchersService {
  constructor(private readonly prisma: PrismaService) {}

  async menu(userId: number) {
    const launchers = await this.prisma.reportLauncher.findMany({
      where: {
        enabled: true,
        report: {
          active: true,
          publishedVersionId: { not: null },
          publishedVersion: { status: "PUBLISHED" },
        },
      },
      include: {
        report: {
          select: {
            key: true,
            controlAccess: true,
            permissionCode: true,
          },
        },
      },
      orderBy: [
        { parentMenuKey: "asc" },
        { sortOrder: "asc" },
        { label: "asc" },
      ],
    });
    if (userId === 0) return launchers.map(toMenuItem);
    const codes = launchers
      .filter((launcher) => launcher.report.controlAccess)
      .map((launcher) => launcher.report.permissionCode)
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
    return launchers
      .filter(
        (launcher) =>
          !launcher.report.controlAccess ||
          (launcher.report.permissionCode &&
            allowed.has(launcher.report.permissionCode)),
      )
      .map(toMenuItem);
  }

  async listByReport(reportId: string) {
    await this.assertReport(reportId);
    const items = await this.prisma.reportLauncher.findMany({
      where: { reportId },
      orderBy: [
        { parentMenuKey: "asc" },
        { sortOrder: "asc" },
        { label: "asc" },
      ],
    });
    return items.map(toAdminItem);
  }

  async create(reportId: string, dto: CreateReportLauncherDto) {
    const report = await this.assertReport(reportId);
    validatePreset(dto.parameterPreset, report);
    await assertLauncherMenuKey(this.prisma, dto.parentMenuKey);
    const id = randomUUID();
    const launcher = await this.prisma.reportLauncher.create({
      data: {
        id,
        launcherKey: `report-launcher:${id}`,
        reportId,
        label: dto.label.trim(),
        description: cleanOptionalText(dto.description),
        parentMenuKey: dto.parentMenuKey,
        iconKey: dto.iconKey ?? null,
        sortOrder: dto.sortOrder ?? 0,
        enabled: dto.enabled ?? true,
        parameterPreset: jsonOrNull(dto.parameterPreset),
        keywords: cleanKeywords(dto.keywords),
      },
    });
    return toAdminItem(launcher);
  }

  async update(
    reportId: string,
    launcherId: string,
    dto: UpdateReportLauncherDto,
  ) {
    const [report] = await Promise.all([
      this.assertReport(reportId),
      this.assertLauncher(reportId, launcherId),
    ]);
    if (dto.parameterPreset !== undefined)
      validatePreset(dto.parameterPreset, report);
    if (dto.parentMenuKey !== undefined)
      await assertLauncherMenuKey(this.prisma, dto.parentMenuKey);
    const launcher = await this.prisma.reportLauncher.update({
      where: { id: launcherId },
      data: {
        ...(dto.label !== undefined ? { label: dto.label.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: cleanOptionalText(dto.description) }
          : {}),
        ...(dto.parentMenuKey !== undefined
          ? { parentMenuKey: dto.parentMenuKey }
          : {}),
        ...(dto.iconKey !== undefined ? { iconKey: dto.iconKey } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
        ...(dto.parameterPreset !== undefined
          ? { parameterPreset: jsonOrNull(dto.parameterPreset) }
          : {}),
        ...(dto.keywords !== undefined
          ? { keywords: cleanKeywords(dto.keywords) }
          : {}),
      },
    });
    return toAdminItem(launcher);
  }

  async remove(reportId: string, launcherId: string) {
    await this.assertLauncher(reportId, launcherId);
    await this.prisma.reportLauncher.delete({ where: { id: launcherId } });
    return { id: launcherId, deleted: true };
  }

  private async assertReport(reportId: string) {
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
      select: {
        id: true,
        draftVersion: { select: { parameters: true } },
        publishedVersion: { select: { parameters: true } },
      },
    });
    if (!report) throw new NotFoundException("Relatório não encontrado.");
    return report;
  }

  private async assertLauncher(reportId: string, launcherId: string) {
    const launcher = await this.prisma.reportLauncher.findFirst({
      where: { id: launcherId, reportId },
      select: { id: true },
    });
    if (!launcher) throw new NotFoundException("Launcher não encontrado.");
  }
}

function toMenuItem(launcher: {
  id: string;
  launcherKey: string;
  parentMenuKey: string;
  label: string;
  description: string | null;
  iconKey: string | null;
  sortOrder: number;
  keywords: string[];
  report: { key: string };
}) {
  return {
    id: launcher.id,
    launcherKey: launcher.launcherKey,
    parentMenuKey: launcher.parentMenuKey,
    label: launcher.label,
    description: launcher.description,
    iconKey: launcher.iconKey,
    sortOrder: launcher.sortOrder,
    keywords: launcher.keywords,
    reportKey: launcher.report.key,
    path: `/reports/run/${launcher.id}`,
  };
}

function toAdminItem(launcher: {
  id: string;
  launcherKey: string;
  reportId: string;
  parentMenuKey: string;
  label: string;
  description: string | null;
  iconKey: string | null;
  sortOrder: number;
  enabled: boolean;
  parameterPreset: Prisma.JsonValue | null;
  keywords: string[];
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: launcher.id,
    launcherKey: launcher.launcherKey,
    reportId: launcher.reportId,
    parentMenuKey: launcher.parentMenuKey,
    label: launcher.label,
    description: launcher.description,
    iconKey: launcher.iconKey,
    sortOrder: launcher.sortOrder,
    enabled: launcher.enabled,
    parameterPreset: launcher.parameterPreset,
    keywords: launcher.keywords,
    createdAt: launcher.createdAt,
    updatedAt: launcher.updatedAt,
  };
}

function cleanOptionalText(value?: string | null) {
  return value?.trim() || null;
}

function cleanKeywords(values?: string[]) {
  return [
    ...new Set((values ?? []).map((item) => item.trim()).filter(Boolean)),
  ];
}

function jsonOrNull(value?: Record<string, unknown> | null) {
  return value && Object.keys(value).length
    ? (value as Prisma.InputJsonValue)
    : Prisma.JsonNull;
}

function validatePreset(
  preset: Record<string, unknown> | null | undefined,
  report: {
    draftVersion: { parameters: Prisma.JsonValue } | null;
    publishedVersion: { parameters: Prisma.JsonValue } | null;
  },
) {
  if (!preset) return;
  const raw =
    report.publishedVersion?.parameters ?? report.draftVersion?.parameters;
  const parameters = Array.isArray(raw)
    ? (raw as Array<{ name?: unknown }>).map((item) => item.name)
    : [];
  const known = new Set(
    parameters.filter((name): name is string => typeof name === "string"),
  );
  const unknown = Object.keys(preset).filter((name) => !known.has(name));
  if (unknown.length)
    throw new BadRequestException(
      `Preset contém parâmetro(s) inexistente(s): ${unknown.join(", ")}.`,
    );
}
