import { STOCK_WRITE_OFFS } from "src/adm/stock-write-off/stock-write-off.service";
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { Prisma } from "@prisma/client";
import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "crypto";
import { PrismaService } from "src/db/prisma/prisma.service";
import { PgService } from "src/db/pg/pg.service";
import { AuthenticatedMobileUser } from "src/mobile-sync/mobile-sync.types";
import { ProvisionMobileDeviceDto } from "./dto/provision-mobile-device.dto";
import { RegisterMobileDeviceDto } from "./dto/register-mobile-device.dto";
import { UpdateOwnMobileDeviceDto } from "./dto/update-own-mobile-device.dto";
import {
  DEVICE_SYNC_SCOPES,
  DeviceAccessTokenPayload,
  DeviceSyncPrincipal,
} from "./device-auth.types";

const PROVISION_PERMISSION = "mobile:provisionarDispositivo";
const DEVICE_ACCESS_TOKEN_SECONDS = 15 * 60;
const DEVICE_REFRESH_TOKEN_DAYS = 180;

type RequestUser = {
  id: number;
  email?: string;
  permissions?: string[];
};

type BootstrapPermission = {
  code: string;
  global: boolean;
  stores: number[];
  useStorePermission: boolean;
  groupPath: string | null;
};

@Injectable()
export class MobileDeviceService {
  private readonly logger = new Logger(MobileDeviceService.name);
  private readonly rootSecret: string;
  private readonly autoRegistrationEnabled: boolean;
  private readonly maxActiveDevices: number;
  private readonly minimumAppVersion: string | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly pg: PgService,
    private readonly jwtService: JwtService,
    configService: ConfigService,
  ) {
    const secret =
      configService.get<string>("MOBILE_DEVICE_AUTH_SECRET") ??
      configService.get<string>("JWT_SECRET");
    if (!secret) {
      throw new Error(
        "MOBILE_DEVICE_AUTH_SECRET ou JWT_SECRET deve estar configurado.",
      );
    }
    this.rootSecret = secret;
    this.autoRegistrationEnabled =
      configService.get<string>("MOBILE_DEVICE_AUTO_REGISTRATION_ENABLED") !==
      "false";
    this.maxActiveDevices = this.readPositiveInt(
      configService.get<string>("MOBILE_DEVICE_MAX_ACTIVE_DEVICES"),
      1000,
    );
    this.minimumAppVersion =
      configService.get<string>("MOBILE_MIN_APP_VERSION")?.trim() || null;
  }

  async getProvisionOptions(user: RequestUser) {
    const storeIds = await this.getProvisionableStoreIds(user.id);
    return this.prisma.store.findMany({
      where: { id: { in: storeIds }, activeStatus: true },
      orderBy: { id: "asc" },
    });
  }

  async provision(user: RequestUser, dto: ProvisionMobileDeviceDto) {
    const storeIds = Array.from(new Set(dto.storeIds)).sort((a, b) => a - b);
    await this.assertProvisioningScope(user.id, storeIds);

    const stores = await this.prisma.store.findMany({
      where: { id: { in: storeIds }, activeStatus: true },
      select: { id: true },
    });
    if (stores.length !== storeIds.length) {
      throw new BadRequestException(
        "Uma ou mais lojas não existem ou estão inativas.",
      );
    }

    const now = new Date();
    const familyId = randomUUID();
    const rawRefreshToken = this.generateRefreshToken();
    const tokenHash = this.hashRefreshToken(rawRefreshToken);
    const expiresAt = new Date(
      now.getTime() + DEVICE_REFRESH_TOKEN_DAYS * 86_400_000,
    );

    const device = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.mobileDevice.findUnique({
        where: { installationId: dto.installationId },
      });

      const saved = existing
        ? await tx.mobileDevice.update({
            where: { id: existing.id },
            data: {
              name: dto.deviceName.trim(),
              platform: dto.platform,
              appVersion: dto.appVersion?.trim() || null,
              deviceModel: dto.deviceModel?.trim() || null,
              status: "ACTIVE",
              provisionedByUserId: user.id,
              registrationKeyHash: null,
              registrationSource: "user",
              revokedAt: null,
              lastSeenAt: now,
              tokenVersion: { increment: 1 },
              authorizationRevision: { increment: 1 },
            },
          })
        : await tx.mobileDevice.create({
            data: {
              installationId: dto.installationId,
              name: dto.deviceName.trim(),
              platform: dto.platform,
              appVersion: dto.appVersion?.trim() || null,
              deviceModel: dto.deviceModel?.trim() || null,
              provisionedByUserId: user.id,
              lastSeenAt: now,
            },
          });

      await tx.mobileDeviceStore.deleteMany({ where: { deviceId: saved.id } });
      await tx.mobileDeviceStore.createMany({
        data: storeIds.map((storeId) => ({ deviceId: saved.id, storeId })),
      });
      await tx.mobileDeviceRefreshToken.updateMany({
        where: { deviceId: saved.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.mobileDeviceRefreshToken.create({
        data: {
          deviceId: saved.id,
          tokenHash,
          familyId,
          expiresAt,
        },
      });
      await tx.mobileDeviceAuditEvent.create({
        data: {
          deviceId: saved.id,
          actorUserId: user.id,
          eventType: existing ? "device_reprovisioned" : "device_provisioned",
          details: {
            storeIds,
            platform: dto.platform,
            appVersion: dto.appVersion ?? null,
          },
        },
      });
      return saved;
    });

    this.logger.log(
      JSON.stringify({
        action: "deviceProvisioned",
        deviceId: device.id,
        userId: user.id,
        storeIds,
      }),
    );

    return {
      deviceId: device.id,
      deviceRefreshToken: rawRefreshToken,
      deviceVerifierKey: this.deriveDeviceVerifierKey(device.id).toString(
        "base64",
      ),
      authorizationRevision: device.authorizationRevision,
      provisionedAt: now.toISOString(),
    };
  }

  async register(dto: RegisterMobileDeviceDto) {
    if (!this.autoRegistrationEnabled) {
      throw new HttpException(
        {
          code: "device_auto_registration_disabled",
          message: "O registro automático de dispositivos está desabilitado.",
        },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    this.assertSupportedAppVersion(dto.appVersion);
    const registrationKey = Buffer.from(dto.registrationKey, "base64");
    if (registrationKey.length !== 32) {
      throw new BadRequestException({
        code: "invalid_device_registration_key",
        message: "O material de registro do dispositivo é inválido.",
      });
    }
    const registrationKeyHash = this.hashRegistrationKey(registrationKey);
    return this.registerWithBinding(dto, registrationKeyHash, false);
  }

  private async registerWithBinding(
    dto: RegisterMobileDeviceDto,
    registrationKeyHash: string,
    retryAfterConflict: boolean,
  ) {
    const existing = await this.prisma.mobileDevice.findUnique({
      where: { installationId: dto.installationId },
      include: { stores: true },
    });
    if (existing?.status !== undefined && existing.status !== "ACTIVE") {
      await this.prisma.mobileDeviceAuditEvent.create({
        data: {
          deviceId: existing.id,
          eventType: "automatic_registration_rejected",
          details: { reason: "device_not_active", status: existing.status },
        },
      });
      throw new ForbiddenException({
        code:
          existing.status === "BLOCKED" ? "device_blocked" : "device_revoked",
        message:
          existing.status === "BLOCKED"
            ? "Este dispositivo foi bloqueado. Solicite a liberação administrativa."
            : "Este dispositivo foi revogado. Solicite a liberação administrativa.",
      });
    }
    if (
      existing?.registrationKeyHash &&
      !this.safeHashEquals(existing.registrationKeyHash, registrationKeyHash)
    ) {
      await this.prisma.mobileDeviceAuditEvent.create({
        data: {
          deviceId: existing.id,
          eventType: "automatic_registration_rejected",
          details: { reason: "registration_key_mismatch" },
        },
      });
      throw new ForbiddenException({
        code: "device_registration_key_mismatch",
        message:
          "A identidade local não corresponde ao dispositivo registrado. Solicite intervenção administrativa.",
      });
    }

    let storeIds = existing?.stores.map((entry) => entry.storeId) ?? [];
    if (storeIds.length === 0) {
      const requestedStoreIds = Array.from(new Set(dto.storeIds)).sort(
        (left, right) => left - right,
      );
      const stores = await this.prisma.store.findMany({
        where: {
          id: requestedStoreIds.length > 0 ? { in: requestedStoreIds } : { gt: 0 },
          activeStatus: true,
        },
        select: { id: true },
        orderBy: { id: "asc" },
      });
      storeIds = stores.map((store) => store.id);
      if (
        storeIds.length === 0 ||
        (requestedStoreIds.length > 0 && storeIds.length !== requestedStoreIds.length)
      ) {
        throw new BadRequestException({
          code: "device_store_scope_unavailable",
          message: "Nenhuma loja ativa válida está disponível para o dispositivo.",
        });
      }
    }

    if (!existing) {
      const activeDevices = await this.prisma.mobileDevice.count({
        where: { status: "ACTIVE" },
      });
      if (activeDevices >= this.maxActiveDevices) {
        throw new HttpException(
          {
            code: "active_device_limit_reached",
            message:
              "O limite de dispositivos ativos foi atingido. Solicite intervenção administrativa.",
          },
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
    }

    const now = new Date();
    const familyId = randomUUID();
    const rawRefreshToken = this.generateRefreshToken();
    try {
      const device = await this.prisma.$transaction(async (tx) => {
        const current = await tx.mobileDevice.findUnique({
          where: { installationId: dto.installationId },
          include: { stores: true },
        });
        if (current && current.status !== "ACTIVE") {
          throw new ForbiddenException({
            code: current.status === "BLOCKED" ? "device_blocked" : "device_revoked",
            message: "Este dispositivo exige liberação administrativa.",
          });
        }
        if (
          current?.registrationKeyHash &&
          !this.safeHashEquals(current.registrationKeyHash, registrationKeyHash)
        ) {
          throw new ForbiddenException({
            code: "device_registration_key_mismatch",
            message: "A identidade local não corresponde ao dispositivo registrado.",
          });
        }

        const saved = current
          ? await tx.mobileDevice.update({
              where: { id: current.id },
              data: {
                platform: dto.platform,
                appVersion: dto.appVersion?.trim() || null,
                deviceModel: dto.deviceModel?.trim() || null,
                registrationKeyHash:
                  current.registrationKeyHash ?? registrationKeyHash,
                lastSeenAt: now,
                tokenVersion: { increment: 1 },
              },
            })
          : await tx.mobileDevice.create({
              data: {
                installationId: dto.installationId,
                name: dto.deviceName.trim(),
                platform: dto.platform,
                appVersion: dto.appVersion?.trim() || null,
                deviceModel: dto.deviceModel?.trim() || null,
                provisionedByUserId: null,
                registrationKeyHash,
                registrationSource: "automatic",
                lastSeenAt: now,
              },
            });

        if (!current || current.stores.length === 0) {
          await tx.mobileDeviceStore.deleteMany({ where: { deviceId: saved.id } });
          await tx.mobileDeviceStore.createMany({
            data: storeIds.map((storeId) => ({ deviceId: saved.id, storeId })),
          });
        }
        await tx.mobileDeviceRefreshToken.updateMany({
          where: { deviceId: saved.id, revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.mobileDeviceRefreshToken.create({
          data: {
            deviceId: saved.id,
            tokenHash: this.hashRefreshToken(rawRefreshToken),
            familyId,
            expiresAt: new Date(
              now.getTime() + DEVICE_REFRESH_TOKEN_DAYS * 86_400_000,
            ),
          },
        });
        await tx.mobileDeviceAuditEvent.create({
          data: {
            deviceId: saved.id,
            eventType: current
              ? "automatic_credential_reissued"
              : "device_automatically_registered",
            details: {
              storeIds,
              platform: dto.platform,
              appVersion: dto.appVersion ?? null,
            },
          },
        });
        return saved;
      });

      this.logger.log(
        JSON.stringify({
          action: existing
            ? "deviceCredentialAutomaticallyReissued"
            : "deviceAutomaticallyRegistered",
          deviceId: device.id,
          installationId: dto.installationId,
          storeIds,
        }),
      );
      return {
        deviceId: device.id,
        deviceRefreshToken: rawRefreshToken,
        deviceVerifierKey: this.deriveDeviceVerifierKey(device.id).toString(
          "base64",
        ),
        authorizationRevision: device.authorizationRevision,
        provisionedAt: now.toISOString(),
      };
    } catch (error) {
      if (
        !retryAfterConflict &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return this.registerWithBinding(dto, registrationKeyHash, true);
      }
      throw error;
    }
  }

  async rotateToken(rawRefreshToken: string) {
    const tokenHash = this.hashRefreshToken(rawRefreshToken);
    const token = await this.prisma.mobileDeviceRefreshToken.findUnique({
      where: { tokenHash },
      include: { device: true },
    });

    if (!token) {
      throw new UnauthorizedException({
        code: "device_refresh_invalid",
        message: "Credencial de dispositivo inválida.",
      });
    }

    const now = new Date();
    if (token.device.status !== "ACTIVE") {
      await this.prisma.mobileDeviceAuditEvent.create({
        data: {
          deviceId: token.deviceId,
          eventType: "device_auth_failed",
          details: { reason: "device_not_active", status: token.device.status },
        },
      });
      throw new UnauthorizedException({
        code:
          token.device.status === "BLOCKED" ? "device_blocked" : "device_revoked",
        message: "Dispositivo revogado ou bloqueado.",
      });
    }
    if (token.rotatedAt || token.reusedAt) {
      await this.invalidateTokenFamilyAfterReuse(
        token.deviceId,
        token.id,
        token.familyId,
        now,
      );
      throw new UnauthorizedException(
        {
          code: "device_refresh_reused",
          message:
            "Credencial de dispositivo reutilizada. Solicite intervenção administrativa.",
        },
      );
    }
    if (token.revokedAt) {
      throw new UnauthorizedException({
        code: "device_refresh_invalid",
        message:
          "A credencial do dispositivo foi encerrada e precisa ser reemitida.",
      });
    }
    if (token.expiresAt <= now) {
      await this.prisma.$transaction(async (tx) => {
        await tx.mobileDeviceRefreshToken.update({
          where: { id: token.id },
          data: { revokedAt: now },
        });
        await tx.mobileDeviceAuditEvent.create({
          data: {
            deviceId: token.deviceId,
            eventType: "device_auth_failed",
            details: { reason: "refresh_expired" },
          },
        });
      });
      throw new UnauthorizedException({
        code: "device_refresh_expired",
        message: "Credencial de dispositivo expirada.",
      });
    }
    const nextRawToken = this.generateRefreshToken();
    const nextTokenHash = this.hashRefreshToken(nextRawToken);
    const nextExpiresAt = new Date(
      now.getTime() + DEVICE_REFRESH_TOKEN_DAYS * 86_400_000,
    );

    const next = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.mobileDeviceRefreshToken.updateMany({
        where: {
          id: token.id,
          rotatedAt: null,
          revokedAt: null,
          reusedAt: null,
        },
        data: { rotatedAt: now },
      });
      if (claimed.count !== 1) return null;

      const created = await tx.mobileDeviceRefreshToken.create({
        data: {
          deviceId: token.deviceId,
          tokenHash: nextTokenHash,
          familyId: token.familyId,
          expiresAt: nextExpiresAt,
        },
      });
      await tx.mobileDeviceRefreshToken.update({
        where: { id: token.id },
        data: { replacedByTokenId: created.id },
      });
      const device = await tx.mobileDevice.update({
        where: { id: token.deviceId },
        data: { lastSeenAt: now },
      });
      await tx.mobileDeviceAuditEvent.create({
        data: {
          deviceId: token.deviceId,
          eventType: "refresh_token_rotated",
          details: { familyId: token.familyId },
        },
      });
      return { created, device };
    });

    if (!next) {
      const current = await this.prisma.mobileDeviceRefreshToken.findUnique({
        where: { id: token.id },
        include: { device: true },
      });
      if (!current || current.device.status !== "ACTIVE") {
        throw new UnauthorizedException({
          code:
            current?.device.status === "BLOCKED"
              ? "device_blocked"
              : "device_revoked",
          message: "Dispositivo revogado ou bloqueado.",
        });
      }
      if (
        current.revokedAt &&
        !current.rotatedAt &&
        !current.reusedAt
      ) {
        throw new UnauthorizedException({
          code: "device_refresh_invalid",
          message:
            "A credencial do dispositivo foi encerrada e precisa ser reemitida.",
        });
      }
      await this.invalidateTokenFamilyAfterReuse(
        token.deviceId,
        token.id,
        token.familyId,
        now,
      );
      throw new UnauthorizedException(
        "Credencial de dispositivo reutilizada. Autorize o dispositivo novamente.",
      );
    }

    const accessToken = await this.signDeviceAccessToken(next.device);
    return {
      deviceAccessToken: accessToken,
      deviceRefreshToken: nextRawToken,
      expiresAt: new Date(
        Date.now() + DEVICE_ACCESS_TOKEN_SECONDS * 1000,
      ).toISOString(),
      authorizationRevision: next.device.authorizationRevision,
    };
  }

  async updateOwnMetadata(
    principal: DeviceSyncPrincipal,
    dto: UpdateOwnMobileDeviceDto,
  ) {
    const name = dto.name.trim();

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.mobileDevice.findUnique({
        where: { id: principal.deviceId },
        select: {
          id: true,
          name: true,
          updatedAt: true,
        },
      });
      if (!current) {
        throw new UnauthorizedException("Dispositivo não encontrado.");
      }

      if (current.name === name) {
        return {
          name: current.name,
          updatedAt: current.updatedAt.toISOString(),
          changed: false,
        };
      }

      const updated = await tx.mobileDevice.update({
        where: { id: principal.deviceId },
        data: { name },
        select: {
          name: true,
          updatedAt: true,
        },
      });
      await tx.mobileDeviceAuditEvent.create({
        data: {
          deviceId: principal.deviceId,
          eventType: "device_name_updated",
          details: {
            previousName: current.name,
            name: updated.name,
          },
        },
      });

      return {
        name: updated.name,
        updatedAt: updated.updatedAt.toISOString(),
        changed: true,
      };
    });
  }

  async buildBootstrap(principal: DeviceSyncPrincipal, cursor?: string) {
    const device = await this.prisma.mobileDevice.findUnique({
      where: { id: principal.deviceId },
      include: { stores: { include: { store: true } } },
    });
    if (!device || device.status !== "ACTIVE") {
      throw new UnauthorizedException("Dispositivo revogado ou bloqueado.");
    }

    const storeIds = device.stores
      .map((entry) => entry.storeId)
      .sort((a, b) => a - b);
    const users = await this.prisma.user.findMany({
      where: {
        activeStatus: true,
        mobileEnabled: true,
        OR: [
          { id: 0 },
          {
            codigoUsuarioVrMaster: { not: null },
            UserPermission: {
              some: { OR: [{ storeId: null }, { storeId: { in: storeIds } }] },
            },
          },
        ],
      },
      include: { UserPermission: { include: { permission: true } } },
      orderBy: { id: "asc" },
    });

    const vrLogins = await this.loadVrLogins(
      users
        .map((user) => user.codigoUsuarioVrMaster)
        .filter((value): value is number => value !== null),
    );
    const verifierKey = this.deriveDeviceVerifierKey(device.id);
    const bootstrapUsers = users.map((user) => {
      const username =
        (user.codigoUsuarioVrMaster != null &&
          vrLogins.get(user.codigoUsuarioVrMaster)) ||
        user.email;
      const permissions = this.buildPermissions(
        user.id,
        user.UserPermission,
        storeIds,
      );
      const allowedStores = this.resolveUserStores(
        user.id,
        permissions,
        storeIds,
      );
      const bcryptData = this.parseBcryptHash(user.password);

      return {
        id: user.id,
        username,
        normalizedUsername: this.normalizeIdentifier(username),
        email: user.email,
        name: user.name,
        codigoUsuarioVrMaster: user.codigoUsuarioVrMaster,
        active: user.activeStatus,
        mobileEnabled: user.mobileEnabled,
        credentialVersion: user.credentialVersion,
        credentialUpdatedAt: user.credentialUpdatedAt.toISOString(),
        permissions,
        stores: allowedStores,
        offlineCredential: {
          algorithm: "bcrypt-hmac-sha256",
          parameters: {
            cost: bcryptData.cost,
            bcryptVersion: bcryptData.version,
          },
          salt: bcryptData.salt,
          verifier: createHmac("sha256", verifierKey)
            .update(user.password, "utf8")
            .digest("base64"),
          version: 1,
        },
      };
    });

    const stores = device.stores
      .map(({ store }) => ({
        id: store.id,
        description: store.description ?? "",
        storeName: store.storeName ?? store.description ?? "",
        cnpj: store.cnpj,
        activeStatus: Boolean(store.activeStatus),
      }))
      .sort((a, b) => a.id - b.id);
    const snapshot = {
      bootstrapVersion: 2,
      authorizationRevision: device.authorizationRevision,
      users: bootstrapUsers,
      stores,
    };
    const nextCursor = createHash("sha256")
      .update(this.stableStringify(snapshot))
      .digest("hex");
    const syncedAt = new Date();
    const deviceMetadata = {
      name: device.name,
      deviceModel: device.deviceModel,
    };

    await this.prisma.$transaction(async (tx) => {
      await tx.mobileDevice.update({
        where: { id: device.id },
        data: { lastSeenAt: syncedAt, lastSyncAt: syncedAt },
      });
      await tx.mobileDeviceAuditEvent.create({
        data: {
          deviceId: device.id,
          eventType:
            cursor === nextCursor
              ? "bootstrap_unchanged"
              : "bootstrap_downloaded",
          details: {
            usersCount: bootstrapUsers.length,
            storeIds,
            cursor: nextCursor,
          },
        },
      });
    });

    if (cursor && cursor === nextCursor) {
      return {
        bootstrapVersion: 2,
        authorizationRevision: device.authorizationRevision,
        cursor: nextCursor,
        syncedAt: syncedAt.toISOString(),
        replaceAll: false,
        device: deviceMetadata,
        users: [],
        removedUserIds: [],
        stores: [],
      };
    }

    return {
      ...snapshot,
      device: deviceMetadata,
      cursor: nextCursor,
      syncedAt: syncedAt.toISOString(),
      replaceAll: true,
      removedUserIds: [],
    };
  }

  async resolveEventActor(
    principal: DeviceSyncPrincipal,
    input: {
      actorUserId: number;
      storeId?: number;
      deviceId?: string;
      authorizationRevision?: number;
      eventType?: string;
    },
  ): Promise<AuthenticatedMobileUser> {
    if (input.deviceId && input.deviceId !== principal.installationId) {
      throw new ForbiddenException("O evento pertence a outra instalação.");
    }
    if (
      input.authorizationRevision != null &&
      input.authorizationRevision > principal.authorizationRevision
    ) {
      throw new ForbiddenException(
        "A revisão de autorização do evento é inválida.",
      );
    }
    if (input.storeId && !principal.storeIds.includes(input.storeId)) {
      throw new ForbiddenException(
        "A loja do evento não pertence ao dispositivo.",
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: input.actorUserId },
      include: { UserPermission: { include: { permission: true } } },
    });
    if (
      !user ||
      !user.activeStatus ||
      !user.mobileEnabled ||
      (user.id !== 0 && user.codigoUsuarioVrMaster == null)
    ) {
      throw new ForbiddenException(
        "O autor do evento não possui acesso mobile ativo.",
      );
    }

    if (user.id !== 0) {
      const requiredPermission = this.permissionForEvent(input.eventType);
      const relevantGrants = requiredPermission
        ? user.UserPermission.filter(
            (grant) => grant.permission.code === requiredPermission,
          )
        : user.UserPermission;
      const allowed = relevantGrants.some(
        (grant) =>
          !grant.permission.useStorePermission ||
          grant.storeId == null ||
          grant.storeId === input.storeId,
      );
      if (!allowed) {
        throw new ForbiddenException(
          "O autor do evento não possui acesso à loja informada.",
        );
      }
    }

    return {
      id: user.id,
      email: user.email,
      permissions:
        user.id === 0
          ? ["*"]
          : Array.from(
              new Set(
                user.UserPermission.map((entry) => entry.permission.code),
              ),
            ),
      codigoUsuarioVrMaster: user.codigoUsuarioVrMaster ?? 0,
    };
  }

  assertStoreInDeviceScope(
    principal: DeviceSyncPrincipal,
    storeId: number,
  ): void {
    if (!principal.storeIds.includes(storeId)) {
      throw new ForbiddenException(
        "A loja solicitada não pertence ao dispositivo.",
      );
    }
  }

  async touchSync(
    deviceId: string,
    details: Record<string, unknown>,
  ): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.mobileDevice.update({
        where: { id: deviceId },
        data: { lastSeenAt: now, lastSyncAt: now },
      });
      await tx.mobileDeviceAuditEvent.create({
        data: {
          deviceId,
          eventType: "outbox_uploaded",
          details: details as Prisma.InputJsonObject,
        },
      });
    });
  }

  private async getProvisionableStoreIds(userId: number): Promise<number[]> {
    const activeStores = await this.prisma.store.findMany({
      where: { id: { gt: 0 }, activeStatus: true },
      select: { id: true },
      orderBy: { id: "asc" },
    });
    if (userId === 0) return activeStores.map((store) => store.id);

    const grants = await this.prisma.userPermission.findMany({
      where: { userId, permission: { code: PROVISION_PERMISSION } },
      select: { storeId: true },
    });
    if (grants.some((grant) => grant.storeId === null)) {
      return activeStores.map((store) => store.id);
    }
    const grantedIds = new Set(
      grants
        .map((grant) => grant.storeId)
        .filter((value): value is number => value !== null),
    );
    return activeStores
      .map((store) => store.id)
      .filter((storeId) => grantedIds.has(storeId));
  }

  private async assertProvisioningScope(
    userId: number,
    storeIds: number[],
  ): Promise<void> {
    if (userId === 0) return;
    const allowed = new Set(await this.getProvisionableStoreIds(userId));
    if (
      storeIds.length === 0 ||
      storeIds.some((storeId) => !allowed.has(storeId))
    ) {
      throw new ForbiddenException(
        "Sem permissão para provisionar uma ou mais lojas.",
      );
    }
  }

  private generateRefreshToken(): string {
    return `pdt_device_${randomBytes(48).toString("base64url")}`;
  }

  private deriveSecret(label: string): Buffer {
    return createHmac("sha256", this.rootSecret).update(label).digest();
  }

  private hashRefreshToken(token: string): string {
    return createHmac("sha256", this.deriveSecret("refresh-token-hash:v1"))
      .update(token, "utf8")
      .digest("hex");
  }

  private hashRegistrationKey(registrationKey: Buffer): string {
    return createHmac(
      "sha256",
      this.deriveSecret("device-registration-key:v1"),
    )
      .update(registrationKey)
      .digest("hex");
  }

  private safeHashEquals(left: string, right: string): boolean {
    const leftBuffer = Buffer.from(left, "hex");
    const rightBuffer = Buffer.from(right, "hex");
    return (
      leftBuffer.length === rightBuffer.length &&
      timingSafeEqual(leftBuffer, rightBuffer)
    );
  }

  private readPositiveInt(raw: string | undefined, fallback: number): number {
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
  }

  private assertSupportedAppVersion(appVersion?: string): void {
    if (!this.minimumAppVersion) return;
    if (!appVersion || this.compareVersions(appVersion, this.minimumAppVersion) < 0) {
      throw new HttpException(
        {
          code: "mobile_app_update_required",
          message: `Atualize o aplicativo para a versão ${this.minimumAppVersion} ou superior.`,
        },
        426,
      );
    }
  }

  private compareVersions(left: string, right: string): number {
    const parse = (value: string) =>
      value
        .split(/[.+-]/, 3)
        .map((part) => Number.parseInt(part, 10))
        .map((part) => (Number.isFinite(part) ? part : 0));
    const leftParts = parse(left);
    const rightParts = parse(right);
    for (let index = 0; index < 3; index += 1) {
      const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
      if (difference !== 0) return difference;
    }
    return 0;
  }

  private deriveDeviceVerifierKey(deviceId: string): Buffer {
    return createHmac("sha256", this.deriveSecret("offline-verifier-key:v1"))
      .update(deviceId, "utf8")
      .digest();
  }

  private async signDeviceAccessToken(device: {
    id: string;
    installationId: string;
    tokenVersion: number;
  }): Promise<string> {
    const payload: DeviceAccessTokenPayload = {
      typ: "device",
      sub: device.id,
      deviceId: device.id,
      installationId: device.installationId,
      tokenVersion: device.tokenVersion,
      scopes: [...DEVICE_SYNC_SCOPES],
    };
    return this.jwtService.signAsync(payload, {
      expiresIn: DEVICE_ACCESS_TOKEN_SECONDS,
    });
  }

  private async invalidateTokenFamilyAfterReuse(
    deviceId: string,
    tokenId: string,
    familyId: string,
    now: Date,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.mobileDeviceRefreshToken.updateMany({
        where: { familyId },
        data: { revokedAt: now },
      });
      await tx.mobileDeviceRefreshToken.updateMany({
        where: { id: tokenId },
        data: { reusedAt: now },
      });
      await tx.mobileDevice.update({
        where: { id: deviceId },
        data: {
          status: "BLOCKED",
          revokedAt: now,
          tokenVersion: { increment: 1 },
          authorizationRevision: { increment: 1 },
        },
      });
      await tx.mobileDeviceAuditEvent.create({
        data: {
          deviceId,
          eventType: "refresh_token_reuse_detected",
          details: { familyId },
        },
      });
    });
    this.logger.warn(
      JSON.stringify({ action: "deviceRefreshReuse", deviceId }),
    );
  }

  private buildPermissions(
    userId: number,
    grants: Array<{
      storeId: number | null;
      permission: { code: string; useStorePermission: boolean };
    }>,
    deviceStoreIds: number[],
  ): BootstrapPermission[] {
    if (userId === 0) {
      return [
        {
          code: "*",
          global: true,
          stores: deviceStoreIds,
          useStorePermission: false,
          groupPath: null,
        },
      ];
    }

    const grouped = new Map<string, BootstrapPermission>();
    for (const grant of grants) {
      const current = grouped.get(grant.permission.code) ?? {
        code: grant.permission.code,
        global: false,
        stores: [],
        useStorePermission: grant.permission.useStorePermission,
        groupPath: null,
      };
      if (grant.storeId == null) current.global = true;
      else if (deviceStoreIds.includes(grant.storeId))
        current.stores.push(grant.storeId);
      grouped.set(grant.permission.code, current);
    }
    return Array.from(grouped.values())
      .map((permission) => ({
        ...permission,
        stores: Array.from(new Set(permission.stores)).sort((a, b) => a - b),
      }))
      .filter((permission) => permission.global || permission.stores.length > 0)
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  private resolveUserStores(
    userId: number,
    permissions: BootstrapPermission[],
    deviceStoreIds: number[],
  ): number[] {
    if (userId === 0) return deviceStoreIds;
    const storePermissions = permissions.filter(
      (permission) => permission.useStorePermission,
    );
    if (
      storePermissions.length === 0 ||
      storePermissions.some((permission) => permission.global)
    ) {
      return deviceStoreIds;
    }
    return Array.from(
      new Set(storePermissions.flatMap((permission) => permission.stores)),
    ).sort((a, b) => a - b);
  }

  private permissionForEvent(eventType?: string): string | null {
    if (eventType === STOCK_WRITE_OFFS.breakage.eventType) return STOCK_WRITE_OFFS.breakage.permission;
    if (eventType === STOCK_WRITE_OFFS.loss.eventType) return STOCK_WRITE_OFFS.loss.permission;
    if (eventType === "rupture.item.reported")
      return "ruptura:atualizar-prateleira";
    if (eventType === "consumption.item.recorded")
      return "stock-consumption:consultar";
    return null;
  }

  private parseBcryptHash(hash: string): {
    version: string;
    cost: number;
    salt: string;
  } {
    const match = /^\$(2[aby])\$(\d{2})\$([./A-Za-z0-9]{22})/.exec(hash);
    if (!match) {
      throw new BadRequestException(
        "Hash de senha incompatível com o login offline mobile.",
      );
    }
    return {
      version: match[1],
      cost: Number(match[2]),
      salt: hash.slice(0, 29),
    };
  }

  private normalizeIdentifier(value: string): string {
    return value.trim().toLowerCase();
  }

  private async loadVrLogins(ids: number[]): Promise<Map<number, string>> {
    if (ids.length === 0) return new Map();
    const result = await this.pg.query<
      { id: number; login: string },
      [number[]]
    >("select id, login from usuario where id = any($1::int[])", [ids]);
    return new Map(
      result.rows
        .filter((row) => Boolean(row.login?.trim()))
        .map((row) => [row.id, row.login.trim()]),
    );
  }

  private stableStringify(value: unknown): string {
    if (value === null || typeof value !== "object")
      return JSON.stringify(value);
    if (Array.isArray(value)) {
      return `[${value.map((item) => this.stableStringify(item)).join(",")}]`;
    }
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(
        ([key, nested]) =>
          `${JSON.stringify(key)}:${this.stableStringify(nested)}`,
      )
      .join(",")}}`;
  }
}
