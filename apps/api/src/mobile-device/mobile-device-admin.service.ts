import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "src/db/prisma/prisma.service";
import { ListMobileDeviceAuditEventsQueryDto } from "./dto/list-mobile-device-audit-events.query.dto";
import { ListMobileDevicesQueryDto } from "./dto/list-mobile-devices.query.dto";
import {
  AuthorizeMobileDeviceDto,
  MobileDeviceAdminActionDto,
  RevokeMobileDeviceDto,
} from "./dto/mobile-device-admin-action.dto";
import { UpdateMobileDeviceStoresDto } from "./dto/update-mobile-device-stores.dto";

const DEVICE_VIEW_PERMISSION = "mobile-devices:consultar";
const AUDIT_VIEW_PERMISSION = "mobile-device-audit:consultar";
const DEVICE_ADMIN_PERMISSION = "mobile-devices:administrar";
const DEVICE_SESSION_REVOKE_PERMISSION = "mobile-device-sessions:revogar";
const LEGACY_PROVISION_PERMISSION = "mobile:provisionarDispositivo";
const LEGACY_REVOKE_REASON =
  "Revogação solicitada pelo fluxo legado de provisionamento.";
const MAX_AUDIT_PERIOD_DAYS = 90;
const DAY_MS = 86_400_000;

type PermissionScope = {
  unrestricted: boolean;
  allowedStoreIds: number[];
};

type DateRange = {
  gte?: Date;
  lt?: Date;
};

const AUDIT_EVENT_LABELS: Record<string, string> = {
  device_provisioned: "Dispositivo provisionado",
  device_reprovisioned: "Dispositivo reprovisionado",
  device_automatically_registered: "Registro automático concluído",
  automatic_credential_reissued: "Credencial automática reemitida",
  automatic_registration_rejected: "Registro automático rejeitado",
  device_auth_failed: "Falha de autenticação do dispositivo",
  refresh_token_rotated: "Refresh token rotacionado",
  refresh_token_reuse_detected: "Reuso de refresh token detectado",
  device_revoked: "Dispositivo revogado",
  device_authorized: "Dispositivo autorizado",
  blocked_device_authorized: "Dispositivo bloqueado autorizado",
  device_sessions_revoked: "Credenciais do dispositivo encerradas",
  device_stores_updated: "Lojas autorizadas atualizadas",
  device_name_updated: "Nome do dispositivo atualizado",
  bootstrap_downloaded: "Bootstrap transmitido",
  bootstrap_unchanged: "Bootstrap sem alterações",
  outbox_uploaded: "Outbox transmitida",
};

@Injectable()
export class MobileDeviceAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async listDevices(userId: number, dto: ListMobileDevicesQueryDto) {
    const scope = await this.resolveScope(userId, DEVICE_VIEW_PERMISSION);
    this.assertRequestedStores(scope, dto.storeIds);
    this.assertRangeOrder(dto.lastSeenFrom, dto.lastSeenTo, "última atividade");
    this.assertRangeOrder(dto.lastSyncFrom, dto.lastSyncTo, "última chamada de sincronização");

    const filters: Prisma.MobileDeviceWhereInput[] = [
      this.scopeWhere(scope),
    ];

    if (dto.name) {
      filters.push({ name: { contains: dto.name, mode: "insensitive" } });
    }
    if (dto.identifier) filters.push({ installationId: dto.identifier });
    if (dto.status) filters.push({ status: dto.status });
    if (dto.platform) {
      filters.push({ platform: { equals: dto.platform, mode: "insensitive" } });
    }
    if (dto.appVersion) {
      filters.push({ appVersion: { equals: dto.appVersion, mode: "insensitive" } });
    }
    if (dto.registrationSource) {
      filters.push({
        registrationSource: {
          equals: dto.registrationSource,
          mode: "insensitive",
        },
      });
    }
    if (dto.storeIds?.length) {
      filters.push({ stores: { some: { storeId: { in: dto.storeIds } } } });
    }

    const lastSeenAt = this.toDateRange(dto.lastSeenFrom, dto.lastSeenTo);
    if (lastSeenAt.gte || lastSeenAt.lt) filters.push({ lastSeenAt });
    const lastSyncAt = this.toDateRange(dto.lastSyncFrom, dto.lastSyncTo);
    if (lastSyncAt.gte || lastSyncAt.lt) filters.push({ lastSyncAt });

    const where: Prisma.MobileDeviceWhereInput = { AND: filters };
    const orderBy = {
      [dto.sortBy]: dto.sortDirection,
    } as Prisma.MobileDeviceOrderByWithRelationInput;
    const skip = (dto.page - 1) * dto.pageSize;

    const [rows, total] = await Promise.all([
      this.prisma.mobileDevice.findMany({
        where,
        select: {
          id: true,
          installationId: true,
          name: true,
          platform: true,
          appVersion: true,
          deviceModel: true,
          status: true,
          registrationSource: true,
          createdAt: true,
          lastSeenAt: true,
          lastSyncAt: true,
          stores: {
            select: {
              storeId: true,
              createdAt: true,
              store: {
                select: {
                  id: true,
                  storeName: true,
                  description: true,
                },
              },
            },
            orderBy: { storeId: "asc" },
          },
        },
        orderBy: [orderBy, { id: "asc" }],
        skip,
        take: dto.pageSize,
      }),
      this.prisma.mobileDevice.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toListItem(row)),
      total,
      page: dto.page,
      pageSize: dto.pageSize,
      totalPages: Math.max(1, Math.ceil(total / dto.pageSize)),
    };
  }

  async getDevice(userId: number, deviceId: string) {
    const scope = await this.resolveScope(userId, DEVICE_VIEW_PERMISSION);
    const device = await this.findScopedDevice(deviceId, scope);
    const now = new Date();

    const [
      total,
      active,
      expired,
      dates,
      administrationScope,
      sessionScope,
    ] = await Promise.all([
      this.prisma.mobileDeviceRefreshToken.count({ where: { deviceId } }),
      this.prisma.mobileDeviceRefreshToken.count({
        where: {
          deviceId,
          revokedAt: null,
          rotatedAt: null,
          reusedAt: null,
          expiresAt: { gt: now },
        },
      }),
      this.prisma.mobileDeviceRefreshToken.count({
        where: { deviceId, expiresAt: { lte: now } },
      }),
      this.prisma.mobileDeviceRefreshToken.aggregate({
        where: { deviceId },
        _max: {
          createdAt: true,
          rotatedAt: true,
          reusedAt: true,
        },
      }),
      this.resolveScope(userId, DEVICE_ADMIN_PERMISSION),
      this.resolveScope(userId, DEVICE_SESSION_REVOKE_PERMISSION),
    ]);
    const deviceStoreIds = device.stores.map((entry) => entry.storeId);

    return {
      ...this.toListItem(device),
      installationId: device.installationId,
      authorizationRevision: device.authorizationRevision,
      provisionedBy: device.provisionedByUser
        ? {
            id: device.provisionedByUser.id,
            name: device.provisionedByUser.name,
          }
        : null,
      revokedAt: this.toIso(device.revokedAt),
      updatedAt: device.updatedAt.toISOString(),
      credentials: {
        total,
        active,
        expired,
        lastIssuedAt: this.toIso(dates._max.createdAt),
        lastRotatedAt: this.toIso(dates._max.rotatedAt),
        lastReuseIncidentAt: this.toIso(dates._max.reusedAt),
      },
      administration: {
        canAdminister: this.scopeCoversStores(
          administrationScope,
          deviceStoreIds,
        ),
        canRevokeSessions: this.scopeCoversStores(
          sessionScope,
          deviceStoreIds,
        ),
      },
    };
  }

  async updateStores(
    userId: number,
    deviceId: string,
    dto: UpdateMobileDeviceStoresDto,
  ) {
    const scope = await this.resolveScope(userId, DEVICE_ADMIN_PERMISSION);
    const requestedStoreIds = Array.from(new Set(dto.storeIds)).sort(
      (left, right) => left - right,
    );

    return this.prisma.$transaction(
      async (tx) => {
        const current = await this.loadMutationDevice(tx, deviceId, [scope]);
        this.assertExpectedRevision(
          current.authorizationRevision,
          dto.expectedAuthorizationRevision,
        );
        this.assertScopeCoversStores(scope, requestedStoreIds);

        const activeStores = await tx.store.findMany({
          where: {
            id: { in: requestedStoreIds },
            activeStatus: true,
          },
          select: { id: true },
        });
        if (activeStores.length !== requestedStoreIds.length) {
          throw new BadRequestException(
            "Uma ou mais lojas não existem ou estão inativas.",
          );
        }

        const currentStoreIds = current.stores
          .map((entry) => entry.storeId)
          .sort((left, right) => left - right);
        const currentSet = new Set(currentStoreIds);
        const requestedSet = new Set(requestedStoreIds);
        const addedStoreIds = requestedStoreIds.filter(
          (storeId) => !currentSet.has(storeId),
        );
        const removedStoreIds = currentStoreIds.filter(
          (storeId) => !requestedSet.has(storeId),
        );

        if (addedStoreIds.length === 0 && removedStoreIds.length === 0) {
          return this.safeMutationResult(current, false);
        }

        const claimed = await tx.mobileDevice.updateMany({
          where: {
            id: deviceId,
            authorizationRevision: current.authorizationRevision,
          },
          data: {
            authorizationRevision: { increment: 1 },
          },
        });
        if (claimed.count !== 1) this.throwRevisionConflict();

        if (removedStoreIds.length > 0) {
          await tx.mobileDeviceStore.deleteMany({
            where: {
              deviceId,
              storeId: { in: removedStoreIds },
            },
          });
        }
        if (addedStoreIds.length > 0) {
          await tx.mobileDeviceStore.createMany({
            data: addedStoreIds.map((storeId) => ({ deviceId, storeId })),
            skipDuplicates: true,
          });
        }

        const nextAuthorizationRevision =
          current.authorizationRevision + 1;
        await tx.mobileDeviceAuditEvent.create({
          data: {
            deviceId,
            actorUserId: userId,
            eventType: "device_stores_updated",
            details: {
              reason: dto.reason,
              previousStatus: current.status,
              newStatus: current.status,
              addedStoreIds,
              removedStoreIds,
              previousAuthorizationRevision: current.authorizationRevision,
              newAuthorizationRevision: nextAuthorizationRevision,
            },
          },
        });

        return {
          deviceId,
          status: current.status,
          revokedAt: this.toIso(current.revokedAt),
          authorizationRevision: nextAuthorizationRevision,
          changed: true,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async revokeDevice(
    userId: number,
    deviceId: string,
    dto: RevokeMobileDeviceDto,
  ) {
    const scopes = await this.resolveScopes(userId, [
      DEVICE_ADMIN_PERMISSION,
      LEGACY_PROVISION_PERMISSION,
    ]);
    const reason = dto.reason?.trim() || LEGACY_REVOKE_REASON;

    return this.prisma.$transaction(
      async (tx) => {
        const current = await this.loadMutationDevice(tx, deviceId, scopes);
        if (current.status === "REVOKED") {
          return this.safeMutationResult(current, false);
        }
        if (current.status === "BLOCKED") {
          throw new ConflictException({
            code: "blocked_device_requires_explicit_authorization",
            message:
              "O dispositivo está bloqueado por incidente de credencial e não pode ser revogado silenciosamente.",
          });
        }
        this.assertExpectedRevision(
          current.authorizationRevision,
          dto.expectedAuthorizationRevision,
        );

        const now = new Date();
        const claimed = await tx.mobileDevice.updateMany({
          where: {
            id: deviceId,
            status: "ACTIVE",
            authorizationRevision: current.authorizationRevision,
          },
          data: {
            status: "REVOKED",
            revokedAt: now,
            tokenVersion: { increment: 1 },
            authorizationRevision: { increment: 1 },
          },
        });
        if (claimed.count !== 1) this.throwRevisionConflict();

        const revokedCredentials =
          await tx.mobileDeviceRefreshToken.updateMany({
            where: { deviceId, revokedAt: null },
            data: { revokedAt: now },
          });
        const nextAuthorizationRevision =
          current.authorizationRevision + 1;
        await tx.mobileDeviceAuditEvent.create({
          data: {
            deviceId,
            actorUserId: userId,
            eventType: "device_revoked",
            details: {
              reason,
              previousStatus: current.status,
              newStatus: "REVOKED",
              storeIds: current.stores.map((entry) => entry.storeId),
              revokedCredentials: revokedCredentials.count,
              previousAuthorizationRevision: current.authorizationRevision,
              newAuthorizationRevision: nextAuthorizationRevision,
            },
          },
        });

        return {
          deviceId,
          status: "REVOKED" as const,
          revokedAt: now.toISOString(),
          authorizationRevision: nextAuthorizationRevision,
          changed: true,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async authorizeDevice(
    userId: number,
    deviceId: string,
    dto: AuthorizeMobileDeviceDto,
  ) {
    const scope = await this.resolveScope(userId, DEVICE_ADMIN_PERMISSION);

    return this.prisma.$transaction(
      async (tx) => {
        const current = await this.loadMutationDevice(tx, deviceId, [scope]);
        if (current.status === "ACTIVE") {
          return this.safeMutationResult(current, false);
        }
        if (current.status !== dto.expectedStatus) {
          throw new ConflictException({
            code: "device_status_conflict",
            message: `O dispositivo está ${current.status}; atualize os dados antes de autorizar.`,
            currentStatus: current.status,
          });
        }
        this.assertExpectedRevision(
          current.authorizationRevision,
          dto.expectedAuthorizationRevision,
        );

        const claimed = await tx.mobileDevice.updateMany({
          where: {
            id: deviceId,
            status: dto.expectedStatus,
            authorizationRevision: current.authorizationRevision,
          },
          data: {
            status: "ACTIVE",
            revokedAt: null,
            tokenVersion: { increment: 1 },
            authorizationRevision: { increment: 1 },
          },
        });
        if (claimed.count !== 1) this.throwRevisionConflict();

        const nextAuthorizationRevision =
          current.authorizationRevision + 1;
        await tx.mobileDeviceAuditEvent.create({
          data: {
            deviceId,
            actorUserId: userId,
            eventType:
              current.status === "BLOCKED"
                ? "blocked_device_authorized"
                : "device_authorized",
            details: {
              reason: dto.reason,
              previousStatus: current.status,
              newStatus: "ACTIVE",
              storeIds: current.stores.map((entry) => entry.storeId),
              previousAuthorizationRevision: current.authorizationRevision,
              newAuthorizationRevision: nextAuthorizationRevision,
              credentialReissueRequired: true,
            },
          },
        });

        return {
          deviceId,
          status: "ACTIVE" as const,
          revokedAt: null,
          authorizationRevision: nextAuthorizationRevision,
          changed: true,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async revokeSessions(
    userId: number,
    deviceId: string,
    dto: MobileDeviceAdminActionDto,
  ) {
    const scope = await this.resolveScope(
      userId,
      DEVICE_SESSION_REVOKE_PERMISSION,
    );

    return this.prisma.$transaction(
      async (tx) => {
        const current = await this.loadMutationDevice(tx, deviceId, [scope]);
        if (current.status !== "ACTIVE") {
          throw new ConflictException({
            code: "device_not_active",
            message:
              "Somente um dispositivo ativo pode ter suas credenciais encerradas.",
          });
        }
        this.assertExpectedRevision(
          current.authorizationRevision,
          dto.expectedAuthorizationRevision,
        );

        const now = new Date();
        const revokedCredentials =
          await tx.mobileDeviceRefreshToken.updateMany({
            where: {
              deviceId,
              revokedAt: null,
              rotatedAt: null,
              reusedAt: null,
            },
            data: { revokedAt: now },
          });
        if (revokedCredentials.count === 0) {
          return this.safeMutationResult(current, false);
        }

        await tx.mobileDevice.update({
          where: { id: deviceId },
          data: { tokenVersion: { increment: 1 } },
        });
        await tx.mobileDeviceAuditEvent.create({
          data: {
            deviceId,
            actorUserId: userId,
            eventType: "device_sessions_revoked",
            details: {
              reason: dto.reason,
              previousStatus: current.status,
              newStatus: current.status,
              revokedCredentials: revokedCredentials.count,
            },
          },
        });

        return this.safeMutationResult(current, true);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async listAuditEvents(
    userId: number,
    dto: ListMobileDeviceAuditEventsQueryDto,
  ) {
    const scope = await this.resolveScope(userId, AUDIT_VIEW_PERMISSION);
    await this.findScopedDevice(dto.deviceId, scope, false);
    const range = this.toRequiredAuditRange(dto.initialDate, dto.finalDate);
    const where: Prisma.MobileDeviceAuditEventWhereInput = {
      deviceId: dto.deviceId,
      createdAt: range,
      ...(dto.eventType ? { eventType: dto.eventType } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.mobileDeviceAuditEvent.findMany({
        where,
        select: {
          id: true,
          eventType: true,
          details: true,
          createdAt: true,
          actorUser: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: [{ createdAt: dto.sortDirection }, { id: dto.sortDirection }],
        skip: (dto.page - 1) * dto.pageSize,
        take: dto.pageSize,
      }),
      this.prisma.mobileDeviceAuditEvent.count({ where }),
    ]);

    const visibleStoreIds = scope.unrestricted
      ? undefined
      : new Set(scope.allowedStoreIds);

    return {
      items: rows.map((row) => {
        const metadata = this.sanitizeAuditDetails(
          row.eventType,
          row.details,
          visibleStoreIds,
        );
        return {
          id: row.id,
          eventType: row.eventType,
          label: AUDIT_EVENT_LABELS[row.eventType] ?? "Evento técnico",
          summary: this.auditSummary(row.eventType, metadata),
          metadata,
          actor: row.actorUser
            ? { id: row.actorUser.id, name: row.actorUser.name }
            : null,
          createdAt: row.createdAt.toISOString(),
        };
      }),
      total,
      page: dto.page,
      pageSize: dto.pageSize,
      totalPages: Math.max(1, Math.ceil(total / dto.pageSize)),
    };
  }

  private async findScopedDevice(
    deviceId: string,
    scope: PermissionScope,
    includeDetail = true,
  ) {
    const device = await this.prisma.mobileDevice.findFirst({
      where: {
        AND: [{ id: deviceId }, this.scopeWhere(scope)],
      },
      select: {
        id: true,
        installationId: true,
        name: true,
        platform: true,
        appVersion: true,
        deviceModel: true,
        status: true,
        registrationSource: true,
        createdAt: true,
        updatedAt: true,
        lastSeenAt: true,
        lastSyncAt: true,
        revokedAt: true,
        authorizationRevision: true,
        provisionedByUser: includeDetail
          ? {
              select: {
                id: true,
                name: true,
              },
            }
          : false,
        stores: {
          select: {
            storeId: true,
            createdAt: true,
            store: {
              select: {
                id: true,
                storeName: true,
                description: true,
              },
            },
          },
          orderBy: { storeId: "asc" },
        },
      },
    });

    if (!device) {
      throw new NotFoundException("Dispositivo não encontrado.");
    }
    return device;
  }

  private async loadMutationDevice(
    tx: Prisma.TransactionClient,
    deviceId: string,
    scopes: PermissionScope[],
  ) {
    const device = await tx.mobileDevice.findUnique({
      where: { id: deviceId },
      select: {
        id: true,
        status: true,
        revokedAt: true,
        authorizationRevision: true,
        stores: {
          select: { storeId: true },
          orderBy: { storeId: "asc" },
        },
      },
    });
    const storeIds = device?.stores.map((entry) => entry.storeId) ?? [];
    if (
      !device ||
      !scopes.some((scope) => this.scopeCoversStores(scope, storeIds))
    ) {
      throw new NotFoundException("Dispositivo não encontrado.");
    }
    return device;
  }

  private async resolveScopes(
    userId: number,
    permissionCodes: string[],
  ): Promise<PermissionScope[]> {
    return Promise.all(
      permissionCodes.map((permissionCode) =>
        this.resolveScope(userId, permissionCode),
      ),
    );
  }

  private async resolveScope(
    userId: number,
    permissionCode: string,
  ): Promise<PermissionScope> {
    if (userId === 0) {
      return { unrestricted: true, allowedStoreIds: [] };
    }

    const grants = await this.prisma.userPermission.findMany({
      where: {
        userId,
        permission: { code: permissionCode },
      },
      select: { storeId: true },
    });

    if (grants.some((grant) => grant.storeId === null)) {
      return { unrestricted: true, allowedStoreIds: [] };
    }

    return {
      unrestricted: false,
      allowedStoreIds: Array.from(
        new Set(
          grants
            .map((grant) => grant.storeId)
            .filter((storeId): storeId is number => typeof storeId === "number"),
        ),
      ),
    };
  }

  private scopeCoversStores(
    scope: PermissionScope,
    storeIds: number[],
  ): boolean {
    if (scope.unrestricted) return true;
    if (storeIds.length === 0) return false;
    return storeIds.every((storeId) =>
      scope.allowedStoreIds.includes(storeId),
    );
  }

  private assertScopeCoversStores(
    scope: PermissionScope,
    storeIds: number[],
  ): void {
    if (this.scopeCoversStores(scope, storeIds)) return;
    throw new ForbiddenException(
      "Você não possui permissão administrativa para todas as lojas informadas.",
    );
  }

  private assertExpectedRevision(
    current: number,
    expected?: number,
  ): void {
    if (expected == null || expected === current) return;
    this.throwRevisionConflict(current);
  }

  private throwRevisionConflict(currentAuthorizationRevision?: number): never {
    throw new ConflictException({
      code: "device_authorization_revision_conflict",
      message:
        "Os dados de autorização do dispositivo foram alterados. Atualize a tela e tente novamente.",
      ...(currentAuthorizationRevision == null
        ? {}
        : { currentAuthorizationRevision }),
    });
  }

  private safeMutationResult(
    device: {
      id: string;
      status: string;
      revokedAt: Date | null;
      authorizationRevision: number;
    },
    changed: boolean,
  ) {
    return {
      deviceId: device.id,
      status: device.status,
      revokedAt: this.toIso(device.revokedAt),
      authorizationRevision: device.authorizationRevision,
      changed,
    };
  }

  private scopeWhere(scope: PermissionScope): Prisma.MobileDeviceWhereInput {
    if (scope.unrestricted) return {};
    if (scope.allowedStoreIds.length === 0) return { id: { in: [] } };

    return {
      AND: [
        { stores: { some: {} } },
        {
          stores: {
            every: { storeId: { in: scope.allowedStoreIds } },
          },
        },
      ],
    };
  }

  private assertRequestedStores(
    scope: PermissionScope,
    requestedStoreIds?: number[],
  ): void {
    if (scope.unrestricted || !requestedStoreIds?.length) return;

    const denied = requestedStoreIds.filter(
      (storeId) => !scope.allowedStoreIds.includes(storeId),
    );
    if (denied.length > 0) {
      throw new ForbiddenException(
        `Você não tem permissão para consultar as lojas: ${denied.join(", ")}.`,
      );
    }
  }

  private toListItem(device: any) {
    return {
      id: device.id,
      name: device.name,
      deviceModel: device.deviceModel ?? null,
      installationIdMasked: this.maskInstallationId(device.installationId),
      platform: device.platform,
      appVersion: device.appVersion ?? null,
      status: device.status,
      registrationSource: device.registrationSource,
      createdAt: device.createdAt.toISOString(),
      lastSeenAt: this.toIso(device.lastSeenAt),
      lastSyncAt: this.toIso(device.lastSyncAt),
      authorizedStores: device.stores.map((entry: any) => ({
        id: entry.storeId,
        name:
          entry.store.storeName?.trim() ||
          entry.store.description?.trim() ||
          `Loja ${entry.storeId}`,
        authorizedAt: entry.createdAt.toISOString(),
      })),
    };
  }

  private maskInstallationId(value: string): string {
    if (value.length <= 12) return `${value.slice(0, 4)}…${value.slice(-2)}`;
    return `${value.slice(0, 8)}…${value.slice(-4)}`;
  }

  private toDateRange(from?: string, to?: string): DateRange {
    return {
      ...(from ? { gte: this.startOfDay(from) } : {}),
      ...(to ? { lt: this.dayAfter(to) } : {}),
    };
  }

  private toRequiredAuditRange(initialDate: string, finalDate: string) {
    this.assertRangeOrder(initialDate, finalDate, "auditoria");
    const start = this.startOfDay(initialDate);
    const endInclusive = this.startOfDay(finalDate);
    const days = Math.floor((endInclusive.getTime() - start.getTime()) / DAY_MS) + 1;
    if (days > MAX_AUDIT_PERIOD_DAYS) {
      throw new BadRequestException(
        `O período máximo para auditoria é de ${MAX_AUDIT_PERIOD_DAYS} dias.`,
      );
    }
    return { gte: start, lt: this.dayAfter(finalDate) };
  }

  private assertRangeOrder(
    from: string | undefined,
    to: string | undefined,
    label: string,
  ): void {
    if (from && to && this.startOfDay(from) > this.startOfDay(to)) {
      throw new BadRequestException(`O período de ${label} é inválido.`);
    }
  }

  private startOfDay(value: string): Date {
    const day = value.slice(0, 10);
    return new Date(`${day}T00:00:00.000Z`);
  }

  private dayAfter(value: string): Date {
    return new Date(this.startOfDay(value).getTime() + DAY_MS);
  }

  private toIso(value?: Date | null): string | null {
    return value ? value.toISOString() : null;
  }

  private sanitizeAuditDetails(
    eventType: string,
    value: Prisma.JsonValue | null,
    visibleStoreIds?: Set<number>,
  ): Record<string, unknown> {
    const details = this.asRecord(value);
    const safeStoreIds = () =>
      this.numberArray(details.storeIds).filter(
        (storeId) => !visibleStoreIds || visibleStoreIds.has(storeId),
      );

    switch (eventType) {
      case "device_provisioned":
      case "device_reprovisioned":
      case "device_automatically_registered":
      case "automatic_credential_reissued":
        return this.compact({
          platform: this.safeText(details.platform, 40),
          appVersion: this.safeText(details.appVersion, 40),
          storeIds: safeStoreIds(),
        });
      case "automatic_registration_rejected":
      case "device_auth_failed":
        return this.compact({
          reason: this.safeText(details.reason, 80),
          status: this.safeText(details.status, 20),
        });
      case "device_revoked":
      case "device_authorized":
      case "blocked_device_authorized":
        return this.compact({
          reason: this.safeText(details.reason, 300),
          previousStatus: this.safeText(details.previousStatus, 20),
          newStatus: this.safeText(details.newStatus, 20),
          storeIds: safeStoreIds(),
          previousAuthorizationRevision: this.safeNumber(
            details.previousAuthorizationRevision,
          ),
          newAuthorizationRevision: this.safeNumber(
            details.newAuthorizationRevision,
          ),
        });
      case "device_stores_updated":
        return this.compact({
          reason: this.safeText(details.reason, 300),
          previousStatus: this.safeText(details.previousStatus, 20),
          newStatus: this.safeText(details.newStatus, 20),
          addedStoreIds: this.numberArray(details.addedStoreIds).filter(
            (storeId) => !visibleStoreIds || visibleStoreIds.has(storeId),
          ),
          removedStoreIds: this.numberArray(details.removedStoreIds).filter(
            (storeId) => !visibleStoreIds || visibleStoreIds.has(storeId),
          ),
          previousAuthorizationRevision: this.safeNumber(
            details.previousAuthorizationRevision,
          ),
          newAuthorizationRevision: this.safeNumber(
            details.newAuthorizationRevision,
          ),
        });
      case "device_sessions_revoked":
        return this.compact({
          reason: this.safeText(details.reason, 300),
          previousStatus: this.safeText(details.previousStatus, 20),
          newStatus: this.safeText(details.newStatus, 20),
          revokedCredentials: this.safeNumber(details.revokedCredentials),
        });
      case "device_name_updated":
        return this.compact({
          previousName: this.safeText(details.previousName, 120),
          name: this.safeText(details.name, 120),
        });
      case "bootstrap_downloaded":
      case "bootstrap_unchanged":
        return this.compact({
          usersCount: this.safeNumber(details.usersCount),
          storeIds: safeStoreIds(),
        });
      case "outbox_uploaded":
        return this.compact({
          eventsCount: this.safeNumber(details.eventsCount),
        });
      case "refresh_token_rotated":
      case "refresh_token_reuse_detected":
      default:
        return {};
    }
  }

  private auditSummary(
    eventType: string,
    metadata: Record<string, unknown>,
  ): string {
    if (eventType === "device_name_updated" && metadata.name) {
      return `Nome atualizado para ${metadata.name}.`;
    }
    if (eventType === "outbox_uploaded" && typeof metadata.eventsCount === "number") {
      return `${metadata.eventsCount} evento(s) recebido(s).`;
    }
    if (eventType === "refresh_token_reuse_detected") {
      return "Incidente de reuso detectado; identificadores da credencial foram omitidos.";
    }
    if (eventType === "refresh_token_rotated") {
      return "Credencial rotacionada; identificadores da família foram omitidos.";
    }
    if (eventType === "device_stores_updated") {
      return "Escopo de lojas do dispositivo atualizado.";
    }
    if (eventType === "device_sessions_revoked") {
      return "Credenciais ativas encerradas; uma nova emissão será necessária.";
    }
    if (
      eventType === "device_authorized" ||
      eventType === "blocked_device_authorized"
    ) {
      return "Dispositivo autorizado para reemitir credenciais pelo binding existente.";
    }
    const reason = typeof metadata.reason === "string" ? metadata.reason : null;
    return reason
      ? `Motivo técnico: ${reason}.`
      : AUDIT_EVENT_LABELS[eventType] ?? "Evento técnico registrado.";
  }

  private asRecord(value: Prisma.JsonValue | null): Record<string, unknown> {
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }

  private safeText(value: unknown, maxLength: number): string | undefined {
    if (typeof value !== "string") return undefined;
    const normalized = value.replace(/[\u0000-\u001F\u007F]/g, " ").trim();
    return normalized ? normalized.slice(0, maxLength) : undefined;
  }

  private safeNumber(value: unknown): number | undefined {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
  }

  private numberArray(value: unknown): number[] {
    return Array.isArray(value)
      ? value.filter(
          (item): item is number => Number.isInteger(item) && Number(item) > 0,
        )
      : [];
  }

  private compact(value: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(
      Object.entries(value).filter(([, item]) => {
        if (item === undefined || item === null || item === "") return false;
        return !Array.isArray(item) || item.length > 0;
      }),
    );
  }
}
