import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SpedRuleKind, SpedRuleSource } from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import {
  CreateSpedAnalysisGroupDto,
  UpdateSpedAnalysisGroupActiveDto,
  UpdateSpedAnalysisGroupDto,
} from './dto/sped-analysis-group.dto';
import {
  normalizeSpedAnalysisGroupCode,
  syncSpedAnalysisCatalog,
} from './sped-analysis-catalog-sync';

@Injectable()
export class SpedAnalysisGroupsService {
  private readonly logger = new Logger(SpedAnalysisGroupsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list() {
    await syncSpedAnalysisCatalog(this.prisma);

    const groups = await this.prisma.spedAnalysisGroup.findMany({
      where: { deletedAt: null },
      include: {
        rules: {
          where: { deletedAt: null },
          select: {
            id: true,
            source: true,
            kind: true,
          },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    return groups.map((group) => this.serializeGroup(group));
  }

  async create(dto: CreateSpedAnalysisGroupDto, userId?: number | null) {
    const code = normalizeGroupCode(dto.code);
    const auditUserId = normalizeUserId(userId);
    const name = dto.name.trim();

    if (!name) {
      throw new BadRequestException('O nome do grupo SPED e obrigatorio.');
    }

    try {
      const group = await this.prisma.$transaction(async (tx) => {
        const created = await tx.spedAnalysisGroup.create({
          data: {
            code,
            name,
            description: normalizeOptionalText(dto.description),
            active: dto.active ?? true,
            sortOrder: dto.sortOrder ?? 0,
          },
          include: {
            _count: {
              select: { rules: true },
            },
          },
        });

        await tx.spedAnalysisGroupAuditLog.create({
          data: {
            groupId: created.id,
            action: 'CREATED',
            after: toJson({
              code: created.code,
              name: created.name,
              active: created.active,
              sortOrder: created.sortOrder,
            }),
            userId: auditUserId,
          },
        });

        return created;
      });

      this.logger.log(`Grupo SPED criado: ${group.code}`);
      return this.serializeGroup(group);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Ja existe um grupo SPED com este codigo.');
      }

      throw error;
    }
  }

  async update(
    id: number,
    dto: UpdateSpedAnalysisGroupDto,
    userId?: number | null,
  ) {
    const group = await this.findGroupOrThrow(id);
    const auditUserId = normalizeUserId(userId);
    const nextData = {
      name: dto.name !== undefined ? dto.name.trim() : group.name,
      description:
        dto.description !== undefined
          ? normalizeOptionalText(dto.description)
          : group.description,
      sortOrder: dto.sortOrder ?? group.sortOrder,
    };

    if (!nextData.name) {
      throw new BadRequestException('O nome do grupo SPED e obrigatorio.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.spedAnalysisGroup.update({
        where: { id: group.id },
        data: nextData,
        include: {
          _count: {
            select: { rules: true },
          },
        },
      });

      await tx.spedAnalysisGroupAuditLog.create({
        data: {
          groupId: group.id,
          action: 'UPDATED',
          before: toJson({
            name: group.name,
            description: group.description,
            sortOrder: group.sortOrder,
          }),
          after: toJson(nextData),
          reason: dto.reason,
          userId: auditUserId,
        },
      });

      return row;
    });

    this.logger.log(`Grupo SPED atualizado: ${updated.code}`);
    return this.serializeGroup(updated);
  }

  async updateActive(
    id: number,
    dto: UpdateSpedAnalysisGroupActiveDto,
    userId?: number | null,
  ) {
    const group = await this.findGroupOrThrow(id);

    if (group.active === dto.active) {
      return this.get(id);
    }

    const auditUserId = normalizeUserId(userId);
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.spedAnalysisGroup.update({
        where: { id: group.id },
        data: { active: dto.active },
        include: {
          _count: {
            select: { rules: true },
          },
        },
      });

      await tx.spedAnalysisGroupAuditLog.create({
        data: {
          groupId: group.id,
          action: dto.active ? 'ACTIVATED' : 'DEACTIVATED',
          before: toJson({ active: group.active }),
          after: toJson({ active: dto.active }),
          reason: dto.reason,
          userId: auditUserId,
        },
      });

      return row;
    });

    this.logger.log(
      `Grupo SPED ${dto.active ? 'ativado' : 'inativado'}: ${updated.code}`,
    );
    return this.serializeGroup(updated);
  }

  async remove(id: number, userId?: number | null) {
    const group = await this.findGroupOrThrow(id);
    const auditUserId = normalizeUserId(userId);
    const dependencyCount = await this.prisma.spedRule.count({
      where: { groupId: group.id },
    });

    if (dependencyCount === 0) {
      await this.prisma.$transaction(async (tx) => {
        await tx.spedAnalysisGroupAuditLog.create({
          data: {
            groupId: group.id,
            action: 'DELETED',
            before: toJson(this.snapshotGroup(group)),
            userId: auditUserId,
          },
        });
        await tx.spedAnalysisGroup.delete({ where: { id: group.id } });
      });

      this.logger.log(`Grupo SPED excluido fisicamente: ${group.code}`);
      return {
        id: group.id,
        code: group.code,
        deleted: true,
        archived: false,
      };
    }

    const archived = await this.prisma.$transaction(async (tx) => {
      const row = await tx.spedAnalysisGroup.update({
        where: { id: group.id },
        data: {
          active: false,
          deletedAt: new Date(),
        },
        include: {
          _count: {
            select: { rules: true },
          },
        },
      });

      await tx.spedAnalysisGroupAuditLog.create({
        data: {
          groupId: group.id,
          action: 'ARCHIVED',
          before: toJson(this.snapshotGroup(group)),
          after: toJson({
            active: row.active,
            deletedAt: row.deletedAt,
            dependencyCount,
          }),
          userId: auditUserId,
        },
      });

      return row;
    });

    this.logger.log(
      `Grupo SPED arquivado: ${archived.code} (${dependencyCount} regra(s))`,
    );
    return {
      ...this.serializeGroup(archived),
      deleted: false,
      archived: true,
    };
  }

  async get(id: number) {
    const group = await this.prisma.spedAnalysisGroup.findFirst({
      where: { id, deletedAt: null },
      include: {
        _count: {
          select: { rules: true },
        },
        auditLogs: {
          orderBy: [{ createdAt: 'desc' }],
          take: 20,
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    if (!group) {
      throw new NotFoundException('Grupo SPED nao encontrado.');
    }

    return {
      ...this.serializeGroup(group),
      audit: group.auditLogs.map((row) => ({
        id: row.id.toString(),
        groupId: row.groupId,
        action: row.action,
        before: row.before,
        after: row.after,
        reason: row.reason,
        userId: row.userId,
        user: row.user,
        createdAt: row.createdAt,
      })),
    };
  }

  private async findGroupOrThrow(id: number) {
    const group = await this.prisma.spedAnalysisGroup.findFirst({
      where: { id, deletedAt: null },
    });

    if (!group) {
      throw new NotFoundException('Grupo SPED nao encontrado.');
    }

    return group;
  }

  private serializeGroup(group: any) {
    const rules = group.rules ?? [];
    const rulesCount = group.rules ? rules.length : (group._count?.rules ?? 0);
    const configurableRulesCount = rules.filter(
      (rule: any) => rule.source === SpedRuleSource.CONFIGURABLE,
    ).length;
    const fixedRulesCount = rules.filter(
      (rule: any) => rule.source === SpedRuleSource.FIXED_CODE,
    ).length;
    const supportsConfigurableRules = rules.some(
      (rule: any) =>
        rule.source === SpedRuleSource.CONFIGURABLE &&
        rule.kind === SpedRuleKind.ITEM_PREDICATE,
    );

    return {
      id: group.id,
      code: group.code,
      name: group.name,
      description: group.description,
      active: group.active,
      sortOrder: group.sortOrder,
      rulesCount,
      configurableRulesCount,
      fixedRulesCount,
      supportsConfigurableRules,
      customizationSupport: supportsConfigurableRules
        ? 'CONFIGURABLE'
        : fixedRulesCount
          ? 'METADATA_ONLY'
          : 'NONE',
      createdAt: group.createdAt,
      updatedAt: group.updatedAt,
      deletedAt: group.deletedAt,
    };
  }

  private snapshotGroup(group: any) {
    return {
      id: group.id,
      code: group.code,
      name: group.name,
      description: group.description,
      active: group.active,
      sortOrder: group.sortOrder,
      deletedAt: group.deletedAt,
    };
  }
}

function normalizeGroupCode(code: string) {
  return normalizeSpedAnalysisGroupCode(code);
}

function normalizeOptionalText(value?: string | null) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function normalizeUserId(userId?: number | null) {
  return userId && userId > 0 ? userId : null;
}

function isUniqueConstraintError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}
