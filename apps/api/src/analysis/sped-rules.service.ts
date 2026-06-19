import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  SpedRuleAuditAction,
  SpedRuleExecutionMode,
  SpedRuleExecutionStatus,
  SpedRuleKind,
  SpedRuleOperationalMode,
  SpedRuleSeverity,
  SpedRuleSource,
  SpedRuleVersionStatus,
} from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import {
  CreateSpedRuleDto,
  CreateSpedRuleDraftDto,
  DeleteSpedRuleDto,
  PublishSpedRuleVersionDto,
  RollbackSpedRuleDto,
  SpedRuleHistoryQueryDto,
  UpdateSpedRuleActiveDto,
  UpdateSpedRuleDto,
  UpdateSpedRuleGroupDto,
  UpdateSpedRuleModeDto,
} from './dto/sped-rule-admin.dto';
import { SpedRuleAuditService } from './sped-rule-audit.service';
import { SpedRuleValidationService } from './sped-rule-validation.service';
import { toPrismaJson } from './configurable-rules/sped-rule-checksum';
import { getSpedConfigurableFieldCatalog } from './configurable-rules/sped-field-catalog';

const RECENT_SHADOW_SIGNAL_DAYS = 30;
const MAX_HISTORY_PAGE_SIZE = 200;

type ShadowSignal = {
  hasRecentDivergence: boolean;
  hasRecentShadowFailure: boolean;
};

@Injectable()
export class SpedRulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly validator: SpedRuleValidationService,
    private readonly audit: SpedRuleAuditService,
  ) {}

  async list() {
    const rules = await this.prisma.spedRule.findMany({
      where: {
        deletedAt: null,
      },
      include: {
        group: {
          select: {
            id: true,
            code: true,
            name: true,
            active: true,
            sortOrder: true,
          },
        },
        analysisType: {
          select: {
            groupName: true,
          },
        },
        currentVersion: true,
      },
      orderBy: [{ executionOrder: 'asc' }, { code: 'asc' }],
    });

    const signals = await this.findRecentShadowSignals(
      rules.map((rule) => rule.id),
    );

    return rules.map((rule) =>
      this.serializeRuleListItem(rule, signals.get(rule.id)),
    );
  }

  getFieldCatalog() {
    return getSpedConfigurableFieldCatalog();
  }

  async get(id: number) {
    const rule = await this.findRuleOrThrow(id, {
      group: {
        select: {
          id: true,
          code: true,
          name: true,
          active: true,
          sortOrder: true,
        },
      },
      analysisType: {
        select: {
          groupName: true,
        },
      },
      currentVersion: {
        include: {
          exceptions: {
            orderBy: [{ order: 'asc' }, { id: 'asc' }],
          },
        },
      },
      versions: {
        orderBy: [{ version: 'desc' }],
        take: 10,
      },
      executions: {
        where: {
          mode: { in: [SpedRuleExecutionMode.SHADOW, SpedRuleExecutionMode.OFFICIAL] },
        },
        orderBy: [{ startedAt: 'desc' }],
        take: 10,
      },
    });

    const signals = await this.findRecentShadowSignals([id]);

    return this.serializeRuleDetail(rule, signals.get(id));
  }

  async create(dto: CreateSpedRuleDto, userId?: number | null) {
    const hasInitialVersion = Boolean(dto.definition || dto.resultDefinition);
    const identity = this.normalizeCreateIdentity(dto, hasInitialVersion);
    const group = await this.ensureGroupExists(dto.groupId ?? null);
    const auditUserId = normalizeUserId(userId);

    if (Boolean(dto.definition) !== Boolean(dto.resultDefinition)) {
      throw new BadRequestException(
        'definition e resultDefinition devem ser informados juntos para criar a versao inicial.',
      );
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const rule = await tx.spedRule.create({
          data: {
            analysisTypeId: null,
            groupId: group?.id ?? null,
            code: dto.code.trim(),
            name: normalizeRequiredText(dto.name, 'O nome da regra SPED e obrigatorio.'),
            description: normalizeOptionalText(dto.description),
            source: identity.source,
            kind: identity.kind,
            severity: identity.severity,
            active: identity.active,
            operationalMode: identity.operationalMode,
            executionOrder: dto.executionOrder ?? 0,
            createdByUserId: auditUserId,
          },
        });

        let version: any = null;

        if (hasInitialVersion) {
          const validated = this.validator.buildInitialVersion(
            rule,
            dto.definition,
            dto.resultDefinition,
          );
          const status = dto.publish
            ? SpedRuleVersionStatus.PUBLISHED
            : SpedRuleVersionStatus.DRAFT;
          const publishedAt = dto.publish ? new Date() : null;

          version = await tx.spedRuleVersion.create({
            data: {
              ruleId: rule.id,
              version: 1,
              status,
              definition: toPrismaJson(validated.definition),
              resultDefinition: toPrismaJson(validated.resultDefinition),
              checksum: validated.checksum,
              createdByUserId: auditUserId,
              approvedByUserId: dto.publish ? auditUserId : null,
              publishedAt,
            },
          });

          if (dto.publish) {
            await tx.spedRule.update({
              where: { id: rule.id },
              data: {
                currentVersionId: version.id,
              },
            });
          }
        }

        await this.audit.record(tx, {
          ruleId: rule.id,
          ruleVersionId: version?.id ?? null,
          action: SpedRuleAuditAction.CREATED,
          before: null,
          after: {
            code: rule.code,
            name: rule.name,
            groupId: rule.groupId,
            source: rule.source,
            kind: rule.kind,
            severity: rule.severity,
            active: rule.active,
            operationalMode: rule.operationalMode,
            executionOrder: rule.executionOrder,
          },
          reason: dto.reason,
          userId: auditUserId,
        });

        if (version) {
          await this.audit.record(tx, {
            ruleId: rule.id,
            ruleVersionId: version.id,
            action: dto.publish
              ? SpedRuleAuditAction.PUBLISHED
              : SpedRuleAuditAction.VERSION_CREATED,
            before: null,
            after: {
              versionId: version.id,
              version: version.version,
              status: version.status,
              checksum: version.checksum,
            },
            reason: dto.reason,
            userId: auditUserId,
          });
        }

        return rule;
      });

      return this.get(created.id);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Ja existe uma regra SPED com este codigo.');
      }

      throw error;
    }
  }

  async update(id: number, dto: UpdateSpedRuleDto, userId?: number | null) {
    const rule = await this.findRuleOrThrow(id, {
      currentVersion: true,
    });
    const severity = dto.severity ?? rule.severity;
    this.assertSeverityIsSupported(rule, severity);

    const data = {
      name:
        dto.name !== undefined
          ? normalizeRequiredText(dto.name, 'O nome da regra SPED e obrigatorio.')
          : rule.name,
      description:
        dto.description !== undefined
          ? normalizeOptionalText(dto.description)
          : rule.description,
      severity,
      executionOrder: dto.executionOrder ?? rule.executionOrder,
    };

    if (
      data.name === rule.name &&
      data.description === rule.description &&
      data.severity === rule.severity &&
      data.executionOrder === rule.executionOrder
    ) {
      return this.get(rule.id);
    }

    const auditUserId = normalizeUserId(userId);

    await this.prisma.$transaction(async (tx) => {
      await tx.spedRule.update({
        where: { id: rule.id },
        data,
      });

      await this.audit.record(tx, {
        ruleId: rule.id,
        ruleVersionId: rule.currentVersionId,
        action: SpedRuleAuditAction.UPDATED,
        before: {
          name: rule.name,
          description: rule.description,
          severity: rule.severity,
          executionOrder: rule.executionOrder,
        },
        after: data,
        reason: dto.reason,
        userId: auditUserId,
      });
    });

    return this.get(rule.id);
  }

  async updateGroup(
    id: number,
    dto: UpdateSpedRuleGroupDto,
    userId?: number | null,
  ) {
    const rule = await this.findRuleOrThrow(id, {
      currentVersion: true,
    });
    const group = await this.ensureGroupExists(dto.groupId ?? null);
    const nextGroupId = group?.id ?? null;

    if (rule.groupId === nextGroupId) {
      return this.get(rule.id);
    }

    const auditUserId = normalizeUserId(userId);

    await this.prisma.$transaction(async (tx) => {
      await tx.spedRule.update({
        where: { id: rule.id },
        data: {
          groupId: nextGroupId,
        },
      });

      await this.audit.record(tx, {
        ruleId: rule.id,
        ruleVersionId: rule.currentVersionId,
        action: SpedRuleAuditAction.GROUP_CHANGED,
        before: {
          groupId: rule.groupId,
        },
        after: {
          groupId: nextGroupId,
          groupCode: group?.code ?? null,
          groupName: group?.name ?? null,
        },
        reason: dto.reason,
        userId: auditUserId,
      });
    });

    return this.get(rule.id);
  }

  async remove(
    id: number,
    dto: DeleteSpedRuleDto,
    userId?: number | null,
  ) {
    const rule = await this.findRuleOrThrow(id, {
      currentVersion: true,
    });
    const [publishedVersions, executions] = await this.prisma.$transaction([
      this.prisma.spedRuleVersion.count({
        where: {
          ruleId: rule.id,
          status: SpedRuleVersionStatus.PUBLISHED,
        },
      }),
      this.prisma.spedRuleExecution.count({
        where: { ruleId: rule.id },
      }),
    ]);

    const hasFiscalHistory = publishedVersions > 0 || executions > 0;

    if (!hasFiscalHistory) {
      await this.prisma.spedRule.delete({
        where: { id: rule.id },
      });

      return {
        id: rule.id,
        code: rule.code,
        deleted: true,
        archived: false,
      };
    }

    const auditUserId = normalizeUserId(userId);

    await this.prisma.$transaction(async (tx) => {
      await tx.spedRule.update({
        where: { id: rule.id },
        data: {
          active: false,
          operationalMode: SpedRuleOperationalMode.DISABLED,
          deletedAt: new Date(),
        },
      });

      await this.audit.record(tx, {
        ruleId: rule.id,
        ruleVersionId: rule.currentVersionId,
        action: SpedRuleAuditAction.ARCHIVED,
        before: {
          active: rule.active,
          operationalMode: rule.operationalMode,
          deletedAt: rule.deletedAt,
          publishedVersions,
          executions,
        },
        after: {
          active: false,
          operationalMode: SpedRuleOperationalMode.DISABLED,
          archived: true,
        },
        reason: dto.reason,
        userId: auditUserId,
      });
    });

    return {
      id: rule.id,
      code: rule.code,
      deleted: false,
      archived: true,
    };
  }

  async createDraft(
    id: number,
    dto: CreateSpedRuleDraftDto,
    userId?: number | null,
  ) {
    const rule = await this.findRuleOrThrow(id, {
      currentVersion: true,
    });
    this.validator.assertManageableRule(rule);

    if (!rule.currentVersion) {
      throw new BadRequestException(
        'A regra ainda nao possui uma versao atual para servir de base.',
      );
    }

    const draft = this.validator.buildDraft(rule, rule.currentVersion, dto);
    const existing = await this.prisma.spedRuleVersion.findFirst({
      where: {
        ruleId: rule.id,
        checksum: draft.checksum,
      },
    });

    if (existing) {
      throw new BadRequestException(
        'Ja existe uma versao desta regra com a mesma configuracao.',
      );
    }

    const nextVersion = await this.nextVersionNumber(rule.id);
    const auditUserId = normalizeUserId(userId);

    const created = await this.prisma.$transaction(async (tx) => {
      const version = await tx.spedRuleVersion.create({
        data: {
          ruleId: rule.id,
          version: nextVersion,
          status: SpedRuleVersionStatus.DRAFT,
          definition: toPrismaJson(draft.definition),
          resultDefinition: toPrismaJson(draft.resultDefinition),
          checksum: draft.checksum,
          createdByUserId: auditUserId,
        },
      });

      await this.audit.record(tx, {
        ruleId: rule.id,
        ruleVersionId: version.id,
        action: SpedRuleAuditAction.VERSION_CREATED,
        before: {
          currentVersionId: rule.currentVersionId,
          currentVersion: rule.currentVersion?.version ?? null,
        },
        after: {
          versionId: version.id,
          version: version.version,
          status: version.status,
          checksum: version.checksum,
        },
        reason: dto.reason,
        userId: auditUserId,
      });

      return version;
    });

    return this.serializeVersion(created);
  }

  async publish(
    id: number,
    dto: PublishSpedRuleVersionDto,
    userId?: number | null,
  ) {
    const rule = await this.findRuleOrThrow(id, {
      currentVersion: true,
    });
    this.validator.assertManageableRule(rule);

    const version = await this.findDraftVersionOrThrow(rule.id, dto.versionId);
    const validated = this.validator.validateVersion(
      rule,
      version.definition,
      version.resultDefinition,
    );
    await this.ensureChecksumIsUniqueForVersion(
      rule.id,
      version.id,
      validated.checksum,
    );

    const auditUserId = normalizeUserId(userId);

    await this.prisma.$transaction(async (tx) => {
      const publishedAt = new Date();

      const published = await tx.spedRuleVersion.update({
        where: { id: version.id },
        data: {
          status: SpedRuleVersionStatus.PUBLISHED,
          definition: toPrismaJson(validated.definition),
          resultDefinition: toPrismaJson(validated.resultDefinition),
          checksum: validated.checksum,
          approvedByUserId: auditUserId,
          publishedAt,
        },
      });

      await tx.spedRule.update({
        where: { id: rule.id },
        data: {
          currentVersionId: published.id,
        },
      });

      await this.audit.record(tx, {
        ruleId: rule.id,
        ruleVersionId: published.id,
        action: SpedRuleAuditAction.PUBLISHED,
        before: {
          currentVersionId: rule.currentVersionId,
          currentVersion: rule.currentVersion?.version ?? null,
        },
        after: {
          currentVersionId: published.id,
          currentVersion: published.version,
          publishedAt: publishedAt.toISOString(),
          checksum: published.checksum,
        },
        reason: dto.reason,
        userId: auditUserId,
      });
    });

    return this.get(rule.id);
  }

  async rollback(
    id: number,
    dto: RollbackSpedRuleDto,
    userId?: number | null,
  ) {
    const rule = await this.findRuleOrThrow(id, {
      currentVersion: true,
    });
    this.validator.assertManageableRule(rule);

    if (!rule.currentVersion) {
      throw new BadRequestException(
        'A regra nao possui versao atual para rollback.',
      );
    }

    const target = dto.versionId
      ? await this.findPublishedVersionByIdOrThrow(rule.id, dto.versionId)
      : await this.findPreviousPublishedVersionOrThrow(
          rule.id,
          rule.currentVersion.version,
          rule.currentVersion.id,
        );

    if (target.id === rule.currentVersion.id) {
      throw new BadRequestException(
        'A versao informada ja e a versao atual da regra.',
      );
    }

    const auditUserId = normalizeUserId(userId);

    await this.prisma.$transaction(async (tx) => {
      await tx.spedRule.update({
        where: { id: rule.id },
        data: {
          currentVersionId: target.id,
        },
      });

      await this.audit.record(tx, {
        ruleId: rule.id,
        ruleVersionId: target.id,
        action: SpedRuleAuditAction.ROLLED_BACK,
        before: {
          currentVersionId: rule.currentVersionId,
          currentVersion: rule.currentVersion?.version ?? null,
        },
        after: {
          currentVersionId: target.id,
          currentVersion: target.version,
        },
        reason: dto.reason,
        userId: auditUserId,
      });
    });

    return this.get(rule.id);
  }

  async updateActive(
    id: number,
    dto: UpdateSpedRuleActiveDto,
    userId?: number | null,
  ) {
    const rule = await this.findRuleOrThrow(id, {
      currentVersion: true,
    });
    this.validator.assertManageableRule(rule);

    const nextMode = dto.active
      ? SpedRuleOperationalMode.SHADOW
      : SpedRuleOperationalMode.DISABLED;

    if (rule.active === dto.active && rule.operationalMode === nextMode) {
      return this.get(rule.id);
    }

    const auditUserId = normalizeUserId(userId);

    await this.prisma.$transaction(async (tx) => {
      await tx.spedRule.update({
        where: { id: rule.id },
        data: {
          active: dto.active,
          operationalMode: nextMode,
        },
      });

      await this.audit.record(tx, {
        ruleId: rule.id,
        ruleVersionId: rule.currentVersionId,
        action: dto.active
          ? SpedRuleAuditAction.ACTIVATED
          : SpedRuleAuditAction.DEACTIVATED,
        before: {
          active: rule.active,
          operationalMode: rule.operationalMode,
        },
        after: {
          active: dto.active,
          operationalMode: nextMode,
        },
        reason: dto.reason,
        userId: auditUserId,
      });
    });

    return this.get(rule.id);
  }

  async updateMode(
    id: number,
    dto: UpdateSpedRuleModeDto,
    userId?: number | null,
  ) {
    const rule = await this.findRuleOrThrow(id, {
      currentVersion: true,
    });
    this.validator.assertManageableRule(rule);

    if (rule.operationalMode === dto.mode) {
      return this.get(rule.id);
    }

    if (dto.mode === SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL) {
      await this.ensureOfficialReadiness(rule);
    }

    const nextActive =
      dto.mode === SpedRuleOperationalMode.SHADOW ||
      dto.mode === SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL;
    const auditUserId = normalizeUserId(userId);

    await this.prisma.$transaction(async (tx) => {
      await tx.spedRule.update({
        where: { id: rule.id },
        data: {
          operationalMode: dto.mode,
          active: nextActive,
        },
      });

      await this.audit.record(tx, {
        ruleId: rule.id,
        ruleVersionId: rule.currentVersionId,
        action: SpedRuleAuditAction.MODE_CHANGED,
        before: {
          active: rule.active,
          operationalMode: rule.operationalMode,
        },
        after: {
          active: nextActive,
          operationalMode: dto.mode,
        },
        reason: dto.reason,
        userId: auditUserId,
      });
    });

    return this.get(rule.id);
  }

  async listVersions(id: number) {
    await this.ensureRuleExists(id);

    const versions = await this.prisma.spedRuleVersion.findMany({
      where: { ruleId: id },
      include: {
        exceptions: {
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
        },
      },
      orderBy: [{ version: 'desc' }],
    });

    return versions.map((version) => this.serializeVersion(version));
  }

  async listAudit(id: number, query: SpedRuleHistoryQueryDto) {
    await this.ensureRuleExists(id);

    const page = query.page ?? 1;
    const pageSize = Math.min(
      query.pageSize ?? 50,
      MAX_HISTORY_PAGE_SIZE,
    );
    const skip = (page - 1) * pageSize;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.spedRuleAuditLog.count({
        where: { ruleId: id },
      }),
      this.prisma.spedRuleAuditLog.findMany({
        where: { ruleId: id },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: pageSize,
      }),
    ]);

    return {
      page,
      pageSize,
      total,
      items: rows.map((row) => ({
        id: row.id.toString(),
        ruleId: row.ruleId,
        ruleVersionId: row.ruleVersionId,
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

  private async ensureGroupExists(groupId: number | null) {
    if (!groupId) return null;

    const group = await this.prisma.spedAnalysisGroup.findFirst({
      where: {
        id: groupId,
        deletedAt: null,
      },
      select: {
        id: true,
        code: true,
        name: true,
      },
    });

    if (!group) {
      throw new NotFoundException('Grupo SPED nao encontrado.');
    }

    return group;
  }

  private normalizeCreateIdentity(
    dto: CreateSpedRuleDto,
    hasInitialVersion: boolean,
  ) {
    const source = dto.source ?? SpedRuleSource.CONFIGURABLE;
    const kind =
      dto.kind ?? (source === SpedRuleSource.FIXED_CODE
        ? SpedRuleKind.FIXED_CODE
        : SpedRuleKind.ITEM_PREDICATE);
    const severity = dto.severity ?? SpedRuleSeverity.ERROR;

    if (source === SpedRuleSource.CONFIGURABLE) {
      if (kind !== SpedRuleKind.ITEM_PREDICATE) {
        throw new BadRequestException(
          'Nesta etapa, novas regras configuraveis so podem usar ITEM_PREDICATE.',
        );
      }

      if (severity !== SpedRuleSeverity.ERROR) {
        throw new BadRequestException(
          'Nesta etapa, regras ITEM_PREDICATE configuraveis suportam apenas severidade ERROR.',
        );
      }

      if (!hasInitialVersion && dto.active === true) {
        throw new BadRequestException(
          'Crie e publique uma versao antes de ativar uma regra configuravel nova.',
        );
      }

      if (hasInitialVersion && !dto.publish && dto.active === true) {
        throw new BadRequestException(
          'Regra configuravel com versao inicial DRAFT deve permanecer inativa ate a publicacao.',
        );
      }

      if (
        !hasInitialVersion &&
        dto.operationalMode &&
        dto.operationalMode !== SpedRuleOperationalMode.DISABLED
      ) {
        throw new BadRequestException(
          'Regra configuravel nova deve iniciar DISABLED ate possuir uma versao publicada.',
        );
      }

      if (
        hasInitialVersion &&
        !dto.publish &&
        dto.operationalMode &&
        dto.operationalMode !== SpedRuleOperationalMode.DISABLED
      ) {
        throw new BadRequestException(
          'Regra configuravel com versao inicial DRAFT deve iniciar DISABLED.',
        );
      }

      if (
        dto.operationalMode === SpedRuleOperationalMode.FIXED_ONLY ||
        dto.operationalMode === SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL
      ) {
        throw new BadRequestException(
          'Regra configuravel nova so pode iniciar em DISABLED ou SHADOW.',
        );
      }

      const active = hasInitialVersion ? dto.active ?? false : false;
      const operationalMode =
        dto.operationalMode ??
        (active
          ? SpedRuleOperationalMode.SHADOW
          : SpedRuleOperationalMode.DISABLED);

      return {
        source,
        kind,
        severity,
        active,
        operationalMode,
      };
    }

    if (kind !== SpedRuleKind.FIXED_CODE) {
      throw new BadRequestException(
        'Regras FIXED_CODE devem usar kind FIXED_CODE.',
      );
    }

    if (
      dto.operationalMode &&
      dto.operationalMode !== SpedRuleOperationalMode.FIXED_ONLY
    ) {
      throw new BadRequestException(
        'Regras FIXED_CODE devem usar operationalMode FIXED_ONLY.',
      );
    }

    return {
      source,
      kind,
      severity,
      active: dto.active ?? true,
      operationalMode: SpedRuleOperationalMode.FIXED_ONLY,
    };
  }

  private assertSeverityIsSupported(rule: any, severity: SpedRuleSeverity) {
    if (
      rule.source === SpedRuleSource.CONFIGURABLE &&
      rule.kind === SpedRuleKind.ITEM_PREDICATE &&
      severity !== SpedRuleSeverity.ERROR
    ) {
      throw new BadRequestException(
        'Nesta etapa, regras ITEM_PREDICATE configuraveis suportam apenas severidade ERROR.',
      );
    }
  }

  private findRuleOrThrow<TInclude extends Prisma.SpedRuleInclude>(
    id: number,
    include: TInclude,
  ) {
    return this.prisma.spedRule
      .findUnique({
        where: { id },
        include,
      })
      .then((rule) => {
        if (!rule || (rule as any).deletedAt) {
          throw new NotFoundException('Regra SPED nao encontrada.');
        }

        return rule;
      });
  }

  private async ensureRuleExists(id: number) {
    const exists = await this.prisma.spedRule.findUnique({
      where: { id },
      select: { id: true, deletedAt: true },
    });

    if (!exists || exists.deletedAt) {
      throw new NotFoundException('Regra SPED nao encontrada.');
    }
  }

  private async findDraftVersionOrThrow(ruleId: number, versionId?: number) {
    const version = versionId
      ? await this.prisma.spedRuleVersion.findFirst({
          where: {
            id: versionId,
            ruleId,
          },
        })
      : await this.prisma.spedRuleVersion.findFirst({
          where: {
            ruleId,
            status: SpedRuleVersionStatus.DRAFT,
          },
          orderBy: [{ version: 'desc' }],
        });

    if (!version) {
      throw new NotFoundException('Versao draft da regra SPED nao encontrada.');
    }

    if (version.status !== SpedRuleVersionStatus.DRAFT) {
      throw new BadRequestException(
        'Somente versoes DRAFT podem ser publicadas.',
      );
    }

    return version;
  }

  private async findPublishedVersionByIdOrThrow(
    ruleId: number,
    versionId: number,
  ) {
    const version = await this.prisma.spedRuleVersion.findFirst({
      where: {
        id: versionId,
        ruleId,
      },
    });

    if (!version) {
      throw new NotFoundException('Versao da regra SPED nao encontrada.');
    }

    if (version.status !== SpedRuleVersionStatus.PUBLISHED) {
      throw new BadRequestException(
        'Rollback so pode apontar para uma versao PUBLISHED.',
      );
    }

    return version;
  }

  private async findPreviousPublishedVersionOrThrow(
    ruleId: number,
    currentVersionNumber: number,
    currentVersionId: number,
  ) {
    const version = await this.prisma.spedRuleVersion.findFirst({
      where: {
        ruleId,
        status: SpedRuleVersionStatus.PUBLISHED,
        id: {
          not: currentVersionId,
        },
        version: {
          lt: currentVersionNumber,
        },
      },
      orderBy: [{ version: 'desc' }],
    });

    if (!version) {
      throw new BadRequestException(
        'Nao existe versao publicada anterior para rollback.',
      );
    }

    return version;
  }

  private async ensureChecksumIsUniqueForVersion(
    ruleId: number,
    versionId: number,
    checksum: string,
  ) {
    const existing = await this.prisma.spedRuleVersion.findFirst({
      where: {
        ruleId,
        checksum,
        id: {
          not: versionId,
        },
      },
      select: {
        id: true,
        version: true,
      },
    });

    if (existing) {
      throw new BadRequestException(
        'Ja existe outra versao desta regra com a mesma configuracao.',
      );
    }
  }

  private async ensureOfficialReadiness(rule: any) {
    const version = rule.currentVersion;

    if (!version) {
      throw new BadRequestException(
        'A regra precisa de uma versao publicada antes de virar oficial.',
      );
    }

    if (version.status !== SpedRuleVersionStatus.PUBLISHED) {
      throw new BadRequestException(
        'Somente uma versao PUBLISHED pode virar regra oficial configuravel.',
      );
    }

    this.validator.validateVersion(
      rule,
      version.definition,
      version.resultDefinition,
    );

    const since = new Date(
      Date.now() - RECENT_SHADOW_SIGNAL_DAYS * 24 * 60 * 60 * 1000,
    );

    const [shadowExecutions, testRuns] = await this.prisma.$transaction([
      this.prisma.spedRuleExecution.findMany({
        where: {
          ruleId: rule.id,
          ruleVersionId: version.id,
          mode: SpedRuleExecutionMode.SHADOW,
          status: SpedRuleExecutionStatus.SUCCESS,
          startedAt: { gte: since },
        },
        select: { summary: true },
        orderBy: [{ startedAt: 'desc' }],
        take: 20,
      }),
      this.prisma.spedRuleTestRun.findMany({
        where: {
          ruleVersionId: version.id,
          status: SpedRuleExecutionStatus.SUCCESS,
          startedAt: { gte: since },
        },
        select: { summary: true },
        orderBy: [{ startedAt: 'desc' }],
        take: 20,
      }),
    ]);

    const hasCleanParity = [...shadowExecutions, ...testRuns].some((row) =>
      isCleanParitySummary(row.summary),
    );

    if (!hasCleanParity) {
      throw new BadRequestException(
        'Antes de tornar a regra oficial, execute shadow/dry-run recente sem divergencias para esta versao publicada.',
      );
    }
  }

  private async nextVersionNumber(ruleId: number) {
    const aggregate = await this.prisma.spedRuleVersion.aggregate({
      where: { ruleId },
      _max: { version: true },
    });

    return (aggregate._max.version ?? 0) + 1;
  }

  private async findRecentShadowSignals(ruleIds: number[]) {
    const signals = new Map<number, ShadowSignal>();
    for (const id of ruleIds) {
      signals.set(id, {
        hasRecentDivergence: false,
        hasRecentShadowFailure: false,
      });
    }

    if (!ruleIds.length) return signals;

    const since = new Date(
      Date.now() - RECENT_SHADOW_SIGNAL_DAYS * 24 * 60 * 60 * 1000,
    );

    const executions = await this.prisma.spedRuleExecution.findMany({
      where: {
        ruleId: { in: ruleIds },
        mode: SpedRuleExecutionMode.SHADOW,
        startedAt: { gte: since },
      },
      select: {
        ruleId: true,
        status: true,
        summary: true,
      },
      orderBy: [{ startedAt: 'desc' }],
      take: 500,
    });

    for (const execution of executions) {
      const signal = signals.get(execution.ruleId);
      if (!signal) continue;

      if (execution.status === SpedRuleExecutionStatus.FAILED) {
        signal.hasRecentShadowFailure = true;
      }

      if (hasShadowDivergence(execution.summary)) {
        signal.hasRecentDivergence = true;
      }
    }

    return signals;
  }

  private serializeRuleListItem(rule: any, signal?: ShadowSignal) {
    const currentVersion = rule.currentVersion;

    return {
      id: rule.id,
      code: rule.code,
      name: rule.name,
      description: rule.description,
      groupId: rule.group?.id ?? null,
      groupCode: rule.group?.code ?? null,
      group: rule.group?.name ?? rule.analysisType?.groupName ?? '',
      legacyGroupName: rule.analysisType?.groupName ?? null,
      kind: rule.kind,
      source: rule.source,
      severity: rule.severity,
      active: rule.active,
      operationalMode: rule.operationalMode,
      executionOrder: rule.executionOrder,
      currentVersionId: currentVersion?.id ?? null,
      currentVersion: currentVersion?.version ?? null,
      currentVersionStatus: currentVersion?.status ?? null,
      publishedAt: currentVersion?.publishedAt ?? null,
      shadowMode:
        rule.source === SpedRuleSource.CONFIGURABLE &&
        rule.kind === SpedRuleKind.ITEM_PREDICATE,
      shadowModeActive:
        rule.operationalMode === SpedRuleOperationalMode.SHADOW &&
        rule.active &&
        rule.source === SpedRuleSource.CONFIGURABLE &&
        rule.kind === SpedRuleKind.ITEM_PREDICATE,
      officialModeActive:
        rule.operationalMode === SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL &&
        rule.active &&
        rule.source === SpedRuleSource.CONFIGURABLE &&
        rule.kind === SpedRuleKind.ITEM_PREDICATE,
      hasRecentDivergence: signal?.hasRecentDivergence ?? false,
      hasRecentShadowFailure: signal?.hasRecentShadowFailure ?? false,
    };
  }

  private serializeRuleDetail(rule: any, signal?: ShadowSignal) {
    return {
      ...this.serializeRuleListItem(rule, signal),
      createdByUserId: rule.createdByUserId,
      createdAt: rule.createdAt,
      updatedAt: rule.updatedAt,
      currentVersionDetail: rule.currentVersion
        ? this.serializeVersion(rule.currentVersion)
        : null,
      versions: (rule.versions ?? []).map((version: any) =>
        this.serializeVersion(version),
      ),
      recentShadowExecutions: (rule.executions ?? []).map((execution: any) => ({
        id: execution.id.toString(),
        ruleVersionId: execution.ruleVersionId,
        arquivoAnaliseId: execution.arquivoAnaliseId,
        mode: execution.mode,
        status: execution.status,
        issueCount: execution.issueCount,
        durationMs: execution.durationMs,
        errorMessage: execution.errorMessage,
        summary: execution.summary,
        sampleIssues: execution.sampleIssues,
        startedAt: execution.startedAt,
        finishedAt: execution.finishedAt,
      })),
    };
  }

  private serializeVersion(version: any) {
    return {
      id: version.id,
      ruleId: version.ruleId,
      version: version.version,
      status: version.status,
      definition: version.definition,
      resultDefinition: version.resultDefinition,
      checksum: version.checksum,
      createdByUserId: version.createdByUserId,
      approvedByUserId: version.approvedByUserId,
      createdAt: version.createdAt,
      publishedAt: version.publishedAt,
      exceptions: (version.exceptions ?? []).map((exception: any) => ({
        id: exception.id,
        name: exception.name,
        description: exception.description,
        condition: exception.condition,
        active: exception.active,
        order: exception.order,
        validFrom: exception.validFrom,
        validUntil: exception.validUntil,
        createdAt: exception.createdAt,
        updatedAt: exception.updatedAt,
      })),
    };
  }
}

function hasShadowDivergence(summary: Prisma.JsonValue | null): boolean {
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) {
    return false;
  }

  const value = summary as Record<string, unknown>;
  return (
    value.countMatches === false ||
    value.contentMatches === false ||
    Number(value.missingInConfigurableCount ?? 0) > 0 ||
    Number(value.extraInConfigurableCount ?? 0) > 0
  );
}

function isCleanParitySummary(summary: Prisma.JsonValue | null): boolean {
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) {
    return false;
  }

  const value = summary as Record<string, unknown>;

  if (value.countMatches === true && value.contentMatches === true) {
    return true;
  }

  const hasFixedCount =
    (value.fixedIssueCount !== null && value.fixedIssueCount !== undefined) ||
    (value.fixedCount !== null && value.fixedCount !== undefined);
  const hasDivergenceMetrics =
    (value.divergenceCount !== null && value.divergenceCount !== undefined) ||
    (value.missingInConfigurableCount !== null &&
      value.missingInConfigurableCount !== undefined) ||
    (value.extraInConfigurableCount !== null &&
      value.extraInConfigurableCount !== undefined);

  return (
    hasFixedCount &&
    hasDivergenceMetrics &&
    Number(value.divergenceCount ?? 0) === 0 &&
    Number(value.missingInConfigurableCount ?? 0) === 0 &&
    Number(value.extraInConfigurableCount ?? 0) === 0
  );
}

function normalizeUserId(userId?: number | null) {
  return userId && userId > 0 ? userId : null;
}

function normalizeRequiredText(value: string, message: string) {
  const normalized = value.trim();
  if (!normalized) {
    throw new BadRequestException(message);
  }

  return normalized;
}

function normalizeOptionalText(value?: string | null) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function isUniqueConstraintError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
