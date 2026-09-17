import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma } from "@prisma/client";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { PrismaService } from "src/db/prisma/prisma.service";
import { DisplayPrincipal } from "./display-auth.types";
import {
  BRAZIL_STATE_IBGE_CODES,
  DISPLAY_CONFIGURATION_DEFAULTS,
  DISPLAY_ONLINE_THRESHOLD_MS,
} from "./display.constants";
import { DisplayHeartbeatDto } from "./dto/display-heartbeat.dto";
import { CreateDisplayDto } from "./dto/create-display.dto";
import { InitiateDisplayPairingDto } from "./dto/initiate-display-pairing.dto";
import { LinkDisplayDto } from "./dto/link-display.dto";
import { LookupDisplayPairingDto } from "./dto/lookup-display-pairing.dto";
import { UnlinkDisplayDto } from "./dto/unlink-display.dto";
import { UpdateDisplayConfigurationDto } from "./dto/update-display-configuration.dto";
import { resolveBrazilTimeZone } from "./display-timezone";

const PAIRING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PAIRING_CODE_LENGTH = 6;
const MAX_CODE_GENERATION_ATTEMPTS = 8;

type DisplayTelemetryRecord = {
  deviceId: string;
  receivedAt: Date;
  lastHeartbeatAt: Date;
  lastConfigurationSyncAt: Date | null;
  manufacturer: string | null;
  model: string | null;
  androidVersion: string | null;
  appVersion: string | null;
  appBuild: string | null;
  screenWidthPixels: number | null;
  screenHeightPixels: number | null;
  screenResolution: string | null;
  screenOrientation: "LANDSCAPE" | "PORTRAIT" | "SQUARE" | "UNKNOWN";
  storageTotalBytes: bigint | null;
  storageAvailableBytes: bigint | null;
  storageUsedBytes: bigint | null;
  appStorageBytes: bigint | null;
  imagesStorageBytes: bigint | null;
  videosStorageBytes: bigint | null;
  temporaryStorageBytes: bigint | null;
  memoryTotalBytes: bigint | null;
  memoryAvailableBytes: bigint | null;
  lowMemory: boolean | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  lastErrorAt: Date | null;
  configuredContentRevision: number | null;
  activeContentRevision: number | null;
  lastContentSyncAt: Date | null;
  assignedPlaylistCount: number | null;
  localPlaylistCount: number | null;
  activePlaylistIds: string[];
  nextScheduleChangeAt: Date | null;
  contentTimeZone: string | null;
  deviceObservedAt: Date | null;
  serverClockOffsetMs: number | null;
  pendingDownloadCount: number | null;
  pendingDownloadBytes: bigint | null;
  insufficientStorage: boolean | null;
  storageAllocationError: string | null;
  lastDownloadErrorCode: string | null;
  lastDownloadErrorMessage: string | null;
  lastDownloadErrorAt: Date | null;
  localImageCount: number | null;
  localVideoCount: number | null;
  localMediaBytes: bigint | null;
  playerState:
    | "STARTING"
    | "PLAYING"
    | "IDLE_NO_SCHEDULE"
    | "IDLE_NO_VALID_MEDIA"
    | null;
  currentPlaylistId: string | null;
  currentPlaylistTitle: string | null;
  currentMediaId: string | null;
  currentMediaName: string | null;
  currentMediaType: "IMAGE" | "VIDEO" | null;
  currentItemStartedAt: Date | null;
  currentProductListingId: string | null;
  currentProductListingTitle: string | null;
  currentProductPage: number | null;
  currentProductTotalPages: number | null;
  currentProductIds: number[];
  currentHighlightProductId: number | null;
  currentProductPageStartedAt: Date | null;
  lastPlayedPlaylistId: string | null;
  lastPlayedPlaylistTitle: string | null;
  lastPlayedMediaId: string | null;
  lastPlayedMediaName: string | null;
  lastPlayedMediaType: "IMAGE" | "VIDEO" | null;
  lastPlayedAt: Date | null;
  lastPlaybackErrorPlaylistId: string | null;
  lastPlaybackErrorMediaId: string | null;
  lastPlaybackErrorCode: string | null;
  lastPlaybackErrorMessage: string | null;
  lastPlaybackErrorAt: Date | null;
  weatherLastSuccessAt: Date | null;
  weatherAgeSeconds: number | null;
  weatherLocation: string | null;
  weatherState: "UPDATED" | "CACHED" | "STALE_HIDDEN" | "UNAVAILABLE" | null;
  configuredProductsRevision: string | null;
  activeProductsRevision: string | null;
  localProductListingCount: number | null;
  localProductCount: number | null;
  localProductImageCount: number | null;
  localProductImageBytes: bigint | null;
  pendingProductImageCount: number | null;
  pendingProductImageBytes: bigint | null;
  lastProductSyncAt: Date | null;
  lastProductErrorCode: string | null;
  lastProductErrorMessage: string | null;
  lastProductErrorAt: Date | null;
  updateAvailable: boolean | null;
  availableAppVersion: string | null;
  availableAppBuild: number | null;
  updaterState: "IDLE" | "AVAILABLE" | "DOWNLOADING" | "READY" | "ERROR" | null;
  updaterLastError: string | null;
};

@Injectable()
export class DisplayService {
  private readonly rootSecret: string;
  private readonly pairingCodeTtlMs: number;
  private readonly pairingDeliveryTtlMs: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    const secret =
      config.get<string>("DISPLAY_AUTH_SECRET") ??
      config.get<string>("MOBILE_DEVICE_AUTH_SECRET") ??
      config.get<string>("JWT_SECRET");
    if (!secret) {
      throw new Error(
        "DISPLAY_AUTH_SECRET, MOBILE_DEVICE_AUTH_SECRET ou JWT_SECRET deve estar configurado.",
      );
    }
    this.rootSecret = secret;
    this.pairingCodeTtlMs =
      this.readPositiveInt(
        config.get<string>("DISPLAY_PAIRING_CODE_TTL_SECONDS"),
        600,
      ) * 1000;
    this.pairingDeliveryTtlMs =
      this.readPositiveInt(
        config.get<string>("DISPLAY_PAIRING_DELIVERY_TTL_SECONDS"),
        86_400,
      ) * 1000;
  }

  async initiatePairing(dto: InitiateDisplayPairingDto) {
    const deviceIdentifier = dto.deviceIdentifier.toLowerCase();

    for (
      let attempt = 0;
      attempt < MAX_CODE_GENERATION_ATTEMPTS;
      attempt += 1
    ) {
      const normalizedCode = this.generatePairingCode();
      const pairingToken = randomBytes(32).toString("base64url");
      const now = new Date();
      const expiresAt = new Date(now.getTime() + this.pairingCodeTtlMs);

      try {
        const device = await this.prisma.$transaction(async (tx) => {
          // Prisma's pg adapter cannot deserialize PostgreSQL's native `void`
          // result, so cast the advisory-lock result before reading it.
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${deviceIdentifier}, 0))::text`;
          const existing = await tx.displayDevice.findUnique({
            where: { deviceIdentifier },
          });

          if (existing?.status === "LINKED") {
            throw new ConflictException({
              code: "display_already_linked",
              message: "Este dispositivo ja esta vinculado.",
            });
          }

          const data = {
            status: "PENDING" as const,
            pairingCodeHash: this.hashPairingCode(normalizedCode),
            pairingCodeExpiresAt: expiresAt,
            pairingSecretHash: this.hashPairingSecret(pairingToken),
            pairingSessionExpiresAt: expiresAt,
            lastSeenAt: now,
          };

          return existing
            ? tx.displayDevice.update({ where: { id: existing.id }, data })
            : tx.displayDevice.create({
                data: {
                  deviceIdentifier,
                  ...data,
                },
              });
        });

        return {
          deviceId: device.id,
          // Compatibilidade com APKs anteriores: neste estado pendente o valor
          // identifica o aparelho, não um Display lógico. Remover somente após
          // a atualização da base instalada.
          displayId: device.id,
          deviceIdentifier: device.deviceIdentifier,
          status: "PENDING" as const,
          pairingCode: this.formatPairingCode(normalizedCode),
          pairingToken,
          expiresAt: device.pairingCodeExpiresAt,
          serverTime: now,
        };
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          continue;
        }
        throw error;
      }
    }

    throw new ServiceUnavailableException({
      code: "display_pairing_code_unavailable",
      message:
        "Nao foi possivel gerar um codigo de vinculacao. Tente novamente.",
    });
  }

  async getPairingStatus(deviceIdentifier: string, pairingToken?: string) {
    const device = await this.prisma.displayDevice.findUnique({
      where: { deviceIdentifier: deviceIdentifier.toLowerCase() },
      include: { display: { select: { id: true, name: true } } },
    });
    this.assertPairingSession(device, pairingToken);

    const now = new Date();
    await this.prisma.displayDevice.update({
      where: { id: device!.id },
      data: { lastSeenAt: now },
    });

    if (device!.status === "PENDING") {
      const expired =
        !device!.pairingCodeExpiresAt || device!.pairingCodeExpiresAt <= now;
      return {
        deviceId: device!.id,
        displayId: device!.id,
        deviceIdentifier: device!.deviceIdentifier,
        status: expired ? ("EXPIRED" as const) : ("PENDING" as const),
        linked: false,
        expiresAt: device!.pairingCodeExpiresAt,
        serverTime: now,
      };
    }

    if (
      !device!.pairingSessionExpiresAt ||
      device!.pairingSessionExpiresAt <= now ||
      !device!.credentialHash ||
      !device!.credentialIssuedAt ||
      !device!.display
    ) {
      throw new UnauthorizedException({
        code: "display_pairing_session_expired",
        message: "A sessao de vinculacao expirou.",
      });
    }

    return {
      displayId: device!.display.id,
      deviceId: device!.id,
      deviceIdentifier: device!.deviceIdentifier,
      name: device!.display.name,
      status: "LINKED" as const,
      linked: true,
      linkedAt: device!.linkedAt,
      deviceToken: this.buildDeviceCredential(
        device!.id,
        device!.credentialVersion,
      ),
      serverTime: now,
    };
  }

  async lookupPairing(dto: LookupDisplayPairingDto) {
    const device = await this.findByPairingCode(dto.code);
    this.assertCodeCanBeLinked(device);
    return {
      deviceId: device.id,
      deviceIdentifier: device.deviceIdentifier,
      deviceIdentifierMasked: this.maskIdentifier(device.deviceIdentifier),
      status: "PENDING" as const,
      createdAt: device.createdAt,
      expiresAt: device.pairingCodeExpiresAt,
    };
  }

  async linkDisplay(displayId: string, userId: number, dto: LinkDisplayDto) {
    const device = await this.findByPairingCode(dto.code);
    this.assertCodeCanBeLinked(device);

    const now = new Date();
    const pairingSessionExpiresAt = new Date(
      now.getTime() + this.pairingDeliveryTtlMs,
    );
    const deviceToken = this.buildDeviceCredential(
      device.id,
      device.credentialVersion,
    );
    const credentialHash = this.hashDeviceCredential(deviceToken);

    const linked = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${displayId}, 0))::text`;
      const display = await tx.display.findUnique({
        where: { id: displayId },
        select: { id: true, device: { select: { id: true } } },
      });
      if (!display) throw this.displayNotFound();
      if (display.device) {
        throw new ConflictException({
          code: "display_already_linked",
          message: "Este Display ja possui uma TV vinculada.",
        });
      }

      const claimed = await tx.displayDevice.updateMany({
        where: {
          id: device.id,
          status: "PENDING",
          displayId: null,
          pairingCodeHash: device.pairingCodeHash,
          pairingCodeExpiresAt: { gt: now },
        },
        data: {
          status: "LINKED",
          displayId,
          linkedAt: now,
          linkedByUserId: userId,
          unlinkedAt: null,
          unlinkedByUserId: null,
          credentialHash,
          credentialIssuedAt: now,
          pairingCodeHash: null,
          pairingCodeExpiresAt: null,
          pairingSessionExpiresAt,
        },
      });

      if (claimed.count !== 1) return null;
      return tx.display.findUnique({
        where: { id: displayId },
        include: {
          store: true,
          device: { include: { telemetry: true } },
        },
      });
    });

    if (!linked) {
      throw new ConflictException({
        code: "display_pairing_already_claimed",
        message: "Este codigo expirou ou ja foi utilizado.",
      });
    }

    return this.toDisplayListItem(linked!);
  }

  async createDisplay(dto: CreateDisplayDto) {
    const display = await this.prisma.display.create({
      data: { name: dto.name, ...DISPLAY_CONFIGURATION_DEFAULTS },
      include: { device: { include: { telemetry: true } } },
    });
    return this.toDisplayDetails(display);
  }

  async listDisplays() {
    const displays = await this.prisma.display.findMany({
      orderBy: [{ createdAt: "desc" }],
      include: { device: { include: { telemetry: true } }, store: true },
    });
    return displays.map((display) => this.toDisplayListItem(display));
  }

  async getDisplay(displayId: string) {
    const display = await this.prisma.display.findUnique({
      where: { id: displayId },
      include: {
        store: {
          select: { id: true, storeName: true, description: true },
        },
        device: { include: { telemetry: true } },
      },
    });
    if (!display) throw this.displayNotFound();
    return this.toDisplayDetails(display);
  }

  async updateConfiguration(
    displayId: string,
    dto: UpdateDisplayConfigurationDto,
  ) {
    this.assertValidLocation(dto);
    await this.assertStoreExists(dto.storeId);
    await this.assertLocationCanBeCleared(displayId, dto);

    const updated = await this.prisma.display.updateMany({
      where: {
        id: displayId,
        configurationRevision: dto.expectedConfigurationRevision,
      },
      data: {
        name: dto.name,
        storeId: dto.storeId ?? null,
        locationState: dto.locationState ?? null,
        locationCityCode: dto.locationCityCode ?? null,
        locationCityName: dto.locationCityName ?? null,
        timeZone: resolveBrazilTimeZone(
          dto.locationState,
          dto.locationCityCode,
        ),
        listTransitionSeconds: dto.listTransitionSeconds,
        promoTransitionSeconds: dto.promoTransitionSeconds,
        theme: dto.theme,
        footerText: dto.footerText ?? null,
        verticalLayout: dto.verticalLayout,
        showLogo: dto.showLogo,
        promotionalOnly: dto.promotionalOnly,
        showNews: dto.showNews,
        configurationRevision: { increment: 1 },
        contentRevision: { increment: 1 },
      },
    });

    if (updated.count !== 1) {
      const exists = await this.prisma.display.findUnique({
        where: { id: displayId },
        select: { id: true },
      });
      if (!exists) throw this.displayNotFound();
      throw new ConflictException({
        code: "display_configuration_changed",
        message:
          "A configuracao deste Display foi alterada por outro usuario. Atualize a pagina e tente novamente.",
      });
    }

    return this.getDisplay(displayId);
  }

  async unlinkDisplay(
    displayId: string,
    userId: number,
    dto: UnlinkDisplayDto,
  ) {
    const existing = await this.prisma.display.findUnique({
      where: { id: displayId },
      select: {
        id: true,
        device: { select: { id: true, credentialVersion: true } },
      },
    });
    if (!existing) throw this.displayNotFound();
    if (!existing.device) {
      throw new ConflictException({
        code: "display_not_linked",
        message: "Este Display nao esta vinculado.",
      });
    }

    const unlinked = await this.prisma.displayDevice.updateMany({
      where: {
        id: existing.device.id,
        displayId,
        status: "LINKED",
        credentialVersion: dto.expectedCredentialVersion,
      },
      data: {
        status: "UNLINKED",
        displayId: null,
        pairingCodeHash: null,
        pairingCodeExpiresAt: null,
        pairingSecretHash: null,
        pairingSessionExpiresAt: null,
        credentialHash: null,
        credentialVersion: { increment: 1 },
        unlinkedAt: new Date(),
        unlinkedByUserId: userId,
      },
    });

    if (unlinked.count !== 1) {
      throw new ConflictException({
        code: "display_credential_changed",
        message:
          "O vinculo deste Display mudou. Atualize a pagina e tente novamente.",
      });
    }

    return this.getDisplay(displayId);
  }

  async deleteDisplay(displayId: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.display.findUnique({
        where: { id: displayId },
        select: { id: true, name: true },
      });
      if (!existing) throw this.displayNotFound();

      // Excluir o Display continua sendo a operação destrutiva: remove também
      // o vínculo físico e sua telemetria (cascade). Uma nova solicitação da
      // mesma TV recriará um dispositivo pendente sem herdar o histórico.
      const removedDevices = await tx.displayDevice.deleteMany({
        where: { displayId },
      });
      const playlistAssignments =
        await tx.displayMediaPlaylistAssignment.deleteMany({
          where: { displayId },
        });
      const productListingAssignments =
        await tx.displayProductListingAssignment.deleteMany({
          where: { displayId },
        });
      const deleted = await tx.display.deleteMany({
        where: { id: displayId },
      });

      // Se outra exclusão venceu a corrida, toda a transação atual deve voltar.
      if (deleted.count !== 1) throw this.displayNotFound();

      return {
        id: existing.id,
        name: existing.name,
        deleted: true as const,
        removed: {
          removedDevices: removedDevices.count,
          playlistAssignments: playlistAssignments.count,
          productListingAssignments: productListingAssignments.count,
        },
      };
    });
  }

  async authenticateDeviceCredential(
    rawToken: string,
  ): Promise<DisplayPrincipal> {
    if (!rawToken.startsWith("pdt_display_")) {
      throw this.invalidCredential();
    }
    const device = await this.prisma.displayDevice.findUnique({
      where: { credentialHash: this.hashDeviceCredential(rawToken) },
    });
    if (!device || device.status !== "LINKED" || !device.displayId) {
      throw this.invalidCredential();
    }
    return {
      type: "display",
      displayId: device.displayId,
      deviceId: device.id,
      deviceIdentifier: device.deviceIdentifier,
      credentialVersion: device.credentialVersion,
    };
  }

  async heartbeat(principal: DisplayPrincipal, dto: DisplayHeartbeatDto = {}) {
    const lastSeenAt = new Date();
    const telemetryData = this.telemetryUpdateData(dto, lastSeenAt);
    const accepted = await this.prisma.$transaction(async (tx) => {
      const heartbeat = await tx.displayDevice.updateMany({
        where: {
          id: principal.deviceId,
          displayId: principal.displayId,
          status: "LINKED",
          credentialVersion: principal.credentialVersion,
        },
        data: { lastSeenAt },
      });
      if (heartbeat.count !== 1) return false;

      await tx.displayTelemetry.upsert({
        where: { deviceId: principal.deviceId },
        create: {
          deviceId: principal.deviceId,
          ...telemetryData,
        },
        update: telemetryData,
      });
      return true;
    });
    if (!accepted) throw this.invalidCredential();
    return {
      status: "ok" as const,
      lastSeenAt,
      lastHeartbeatAt: lastSeenAt,
      serverTime: lastSeenAt,
    };
  }

  async getDeviceConfiguration(principal: DisplayPrincipal) {
    const lastSeenAt = new Date();
    const display = await this.prisma.$transaction(async (tx) => {
      const validCredential = await tx.displayDevice.updateMany({
        where: {
          id: principal.deviceId,
          displayId: principal.displayId,
          status: "LINKED",
          credentialVersion: principal.credentialVersion,
        },
        data: { lastSeenAt },
      });
      if (validCredential.count !== 1) return null;

      return tx.display.findUnique({
        where: { id: principal.displayId },
        include: {
          store: {
            select: { id: true, storeName: true, description: true },
          },
        },
      });
    });

    if (!display) {
      throw this.invalidCredential();
    }

    return {
      displayId: display.id,
      name: display.name?.trim() || "Display sem nome",
      configurationRevision: display.configurationRevision,
      contentRevision: display.contentRevision,
      serverTime: lastSeenAt,
      updatedAt: display.updatedAt,
      configuration: {
        storeId: display.storeId,
        store: display.store
          ? {
              id: display.store.id,
              name: this.storeName(display.store),
            }
          : null,
        locationState: display.locationState,
        locationCityCode: display.locationCityCode,
        locationCityName: display.locationCityName,
        timeZone: display.timeZone,
        listTransitionSeconds: display.listTransitionSeconds,
        promoTransitionSeconds: display.promoTransitionSeconds,
        theme: display.theme,
        footerText: display.footerText,
        verticalLayout: display.verticalLayout,
        showLogo: display.showLogo,
        promotionalOnly: display.promotionalOnly,
        showNews: display.showNews,
      },
    };
  }

  private async findByPairingCode(code: string) {
    const pairingCodeHash = this.hashPairingCode(this.normalizeCode(code));
    const display = await this.prisma.displayDevice.findUnique({
      where: { pairingCodeHash },
    });
    if (!display) {
      throw new NotFoundException({
        code: "display_pairing_code_not_found",
        message: "Codigo de vinculacao nao encontrado.",
      });
    }
    return display;
  }

  private assertCodeCanBeLinked(display: {
    status: string;
    pairingCodeExpiresAt: Date | null;
  }): void {
    if (display.status !== "PENDING") {
      throw new ConflictException({
        code: "display_pairing_code_used",
        message: "Este codigo de vinculacao ja foi utilizado.",
      });
    }
    if (
      !display.pairingCodeExpiresAt ||
      display.pairingCodeExpiresAt <= new Date()
    ) {
      throw new GoneException({
        code: "display_pairing_code_expired",
        message: "O codigo de vinculacao expirou.",
      });
    }
  }

  private assertPairingSession(
    display: {
      pairingSecretHash: string | null;
    } | null,
    pairingToken?: string,
  ): void {
    if (!display?.pairingSecretHash || !pairingToken) {
      throw this.invalidPairingSession();
    }
    const suppliedHash = this.hashPairingSecret(pairingToken);
    if (!this.safeHashEquals(display.pairingSecretHash, suppliedHash)) {
      throw this.invalidPairingSession();
    }
  }

  private invalidPairingSession() {
    return new UnauthorizedException({
      code: "display_pairing_session_invalid",
      message: "Sessao de vinculacao invalida.",
    });
  }

  private invalidCredential() {
    return new UnauthorizedException({
      code: "display_credential_invalid",
      message: "Credencial do Display invalida.",
    });
  }

  private displayNotFound() {
    return new NotFoundException({
      code: "display_not_found",
      message: "Display nao encontrado.",
    });
  }

  private assertValidLocation(dto: UpdateDisplayConfigurationDto): void {
    const locationParts = [
      dto.locationState,
      dto.locationCityCode,
      dto.locationCityName,
    ];
    const presentParts = locationParts.filter(
      (value) => value !== null && value !== undefined,
    );
    if (
      presentParts.length !== 0 &&
      presentParts.length !== locationParts.length
    ) {
      throw new BadRequestException({
        code: "display_location_incomplete",
        message:
          "Estado, codigo IBGE e nome da cidade devem ser informados juntos.",
      });
    }
    if (presentParts.length === locationParts.length) {
      const expectedPrefix = BRAZIL_STATE_IBGE_CODES[dto.locationState!];
      if (
        !expectedPrefix ||
        !String(dto.locationCityCode).startsWith(expectedPrefix)
      ) {
        throw new BadRequestException({
          code: "display_location_mismatch",
          message: "O municipio informado nao pertence ao estado selecionado.",
        });
      }
    }
  }

  private async assertStoreExists(storeId?: number | null): Promise<void> {
    if (storeId === null || storeId === undefined) return;

    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true },
    });
    if (!store) {
      throw new BadRequestException({
        code: "display_store_not_found",
        message: "A loja selecionada nao existe.",
      });
    }
  }

  private async assertLocationCanBeCleared(
    displayId: string,
    dto: UpdateDisplayConfigurationDto,
  ): Promise<void> {
    if (dto.locationState) return;
    const assignmentCount =
      await this.prisma.displayMediaPlaylistAssignment.count({
        where: { displayId },
      });
    if (assignmentCount > 0) {
      throw new BadRequestException({
        code: "display_location_required_by_playlists",
        message:
          "Remova as playlists associadas antes de limpar a localização do Display.",
      });
    }
  }

  private storeName(store: {
    id: number;
    storeName: string | null;
    description: string | null;
  }): string {
    return (
      store.storeName?.trim() || store.description?.trim() || `Loja ${store.id}`
    );
  }

  private toDisplayListItem(display: {
    id: string;
    name: string;
    createdAt: Date;
    store?: {
      id: number;
      storeName: string | null;
      description: string | null;
    } | null;
    device?: {
      id: string;
      deviceIdentifier: string;
      credentialVersion: number;
      linkedAt: Date | null;
      lastSeenAt: Date | null;
      telemetry?: DisplayTelemetryRecord | null;
    } | null;
  }) {
    const device = display.device ?? null;
    const linked = device !== null;
    return {
      id: display.id,
      name: display.name,
      status: linked ? ("LINKED" as const) : ("UNLINKED" as const),
      createdAt: display.createdAt,
      linkedAt: device?.linkedAt ?? null,
      lastSeenAt: device?.lastSeenAt ?? null,
      store: display.store
        ? { id: display.store.id, name: this.storeName(display.store) }
        : null,
      device: device
        ? {
            id: device.id,
            identifier: device.deviceIdentifier,
            identifierMasked: this.maskIdentifier(device.deviceIdentifier),
            credentialVersion: device.credentialVersion,
            linkedAt: device.linkedAt,
            lastSeenAt: device.lastSeenAt,
          }
        : null,
      diagnostics: this.toDiagnosticsSummary(linked, device?.telemetry),
    };
  }

  private toDisplayDetails(display: {
    id: string;
    name: string;
    createdAt: Date;
    updatedAt: Date;
    locationState: string | null;
    locationCityCode: number | null;
    locationCityName: string | null;
    timeZone: string | null;
    listTransitionSeconds: number;
    promoTransitionSeconds: number;
    theme: "DEFAULT" | "BAKERY" | "ROTISSERIE" | "PRODUCE" | "BUTCHERY";
    footerText: string | null;
    verticalLayout: boolean;
    showLogo: boolean;
    promotionalOnly: boolean;
    showNews: boolean;
    configurationRevision: number;
    contentRevision: number;
    storeId: number | null;
    store?: {
      id: number;
      storeName: string | null;
      description: string | null;
    } | null;
    device?: {
      id: string;
      deviceIdentifier: string;
      credentialVersion: number;
      linkedAt: Date | null;
      lastSeenAt: Date | null;
      telemetry?: DisplayTelemetryRecord | null;
    } | null;
  }) {
    const device = display.device ?? null;
    return {
      ...this.toDisplayListItem(display),
      updatedAt: display.updatedAt,
      credentialVersion: device?.credentialVersion ?? null,
      configurationRevision: display.configurationRevision,
      contentRevision: display.contentRevision,
      configuration: {
        storeId: display.storeId,
        store: display.store
          ? {
              id: display.store.id,
              name: this.storeName(display.store),
            }
          : null,
        locationState: display.locationState,
        locationCityCode: display.locationCityCode,
        locationCityName: display.locationCityName,
        timeZone: display.timeZone,
        listTransitionSeconds: display.listTransitionSeconds,
        promoTransitionSeconds: display.promoTransitionSeconds,
        theme: display.theme,
        footerText: display.footerText,
        verticalLayout: display.verticalLayout,
        showLogo: display.showLogo,
        promotionalOnly: display.promotionalOnly,
        showNews: display.showNews,
      },
      diagnostics: this.toDiagnostics(
        device !== null,
        display.contentRevision,
        device?.telemetry,
      ),
    };
  }

  private telemetryUpdateData(
    dto: DisplayHeartbeatDto,
    receivedAt: Date,
  ): Omit<Prisma.DisplayTelemetryUncheckedCreateInput, "deviceId"> {
    const configurationSyncAt = this.acceptedClientDate(
      dto.lastConfigurationSyncAt,
      receivedAt,
    );
    const lastErrorAt = this.acceptedClientDate(
      dto.lastError?.occurredAt,
      receivedAt,
    );
    const contentSyncAt = this.acceptedClientDate(
      dto.content?.lastSuccessfulSyncAt,
      receivedAt,
    );
    const nextScheduleChangeAt = this.validClientDate(
      dto.content?.nextScheduleChangeAt,
    );
    const deviceObservedAt = this.validClientDate(dto.content?.observedAt);
    const lastDownloadErrorAt = this.acceptedClientDate(
      dto.content?.lastDownloadError?.occurredAt,
      receivedAt,
    );
    const currentItemStartedAt = this.validClientDate(
      dto.player?.current?.occurredAt,
    );
    const currentProductPageStartedAt = this.validClientDate(
      dto.player?.products?.occurredAt,
    );
    const lastPlayedAt = this.validClientDate(
      dto.player?.lastSuccessfulItem?.occurredAt,
    );
    const lastPlaybackErrorAt = this.validClientDate(
      dto.player?.lastError?.occurredAt,
    );
    const weatherLastSuccessAt = this.acceptedClientDate(
      dto.weather?.lastSuccessfulAt,
      receivedAt,
    );
    const productSyncAt = this.acceptedClientDate(
      dto.content?.products?.lastSuccessfulSyncAt,
      receivedAt,
    );
    const productErrorAt = this.acceptedClientDate(
      dto.content?.products?.lastError?.occurredAt,
      receivedAt,
    );

    return {
      receivedAt,
      lastHeartbeatAt: receivedAt,
      ...(dto.device?.manufacturer != null
        ? { manufacturer: dto.device.manufacturer }
        : {}),
      ...(dto.device?.model != null ? { model: dto.device.model } : {}),
      ...(dto.device?.androidVersion != null
        ? { androidVersion: dto.device.androidVersion }
        : {}),
      ...(dto.application?.version != null
        ? { appVersion: dto.application.version }
        : {}),
      ...(dto.application?.build != null
        ? { appBuild: dto.application.build }
        : {}),
      ...(dto.screen?.widthPixels != null
        ? { screenWidthPixels: dto.screen.widthPixels }
        : {}),
      ...(dto.screen?.heightPixels != null
        ? { screenHeightPixels: dto.screen.heightPixels }
        : {}),
      ...(dto.screen?.resolution != null
        ? { screenResolution: dto.screen.resolution }
        : {}),
      ...(dto.screen?.orientation != null
        ? { screenOrientation: dto.screen.orientation }
        : {}),
      ...(dto.storage?.totalBytes != null
        ? { storageTotalBytes: BigInt(dto.storage.totalBytes) }
        : {}),
      ...(dto.storage?.availableBytes != null
        ? { storageAvailableBytes: BigInt(dto.storage.availableBytes) }
        : {}),
      ...(dto.storage?.usedBytes != null
        ? { storageUsedBytes: BigInt(dto.storage.usedBytes) }
        : {}),
      ...(dto.storage?.appBytes != null
        ? { appStorageBytes: BigInt(dto.storage.appBytes) }
        : {}),
      ...(dto.storage?.imagesBytes != null
        ? { imagesStorageBytes: BigInt(dto.storage.imagesBytes) }
        : {}),
      ...(dto.storage?.videosBytes != null
        ? { videosStorageBytes: BigInt(dto.storage.videosBytes) }
        : {}),
      ...(dto.storage?.temporaryBytes != null
        ? { temporaryStorageBytes: BigInt(dto.storage.temporaryBytes) }
        : {}),
      ...(dto.memory?.totalBytes != null
        ? { memoryTotalBytes: BigInt(dto.memory.totalBytes) }
        : {}),
      ...(dto.memory?.availableBytes != null
        ? { memoryAvailableBytes: BigInt(dto.memory.availableBytes) }
        : {}),
      ...(dto.memory?.lowMemory != null
        ? { lowMemory: dto.memory.lowMemory }
        : {}),
      ...(configurationSyncAt
        ? { lastConfigurationSyncAt: configurationSyncAt }
        : {}),
      ...(dto.lastError && lastErrorAt
        ? {
            lastErrorCode: dto.lastError.code,
            lastErrorMessage: dto.lastError.message,
            lastErrorAt,
          }
        : {}),
      ...(dto.content?.configuredRevision != null
        ? { configuredContentRevision: dto.content.configuredRevision }
        : {}),
      ...(dto.content?.activeRevision != null
        ? { activeContentRevision: dto.content.activeRevision }
        : {}),
      ...(contentSyncAt ? { lastContentSyncAt: contentSyncAt } : {}),
      ...(dto.content?.associatedPlaylistCount != null
        ? { assignedPlaylistCount: dto.content.associatedPlaylistCount }
        : {}),
      ...(dto.content?.localPlaylistCount != null
        ? { localPlaylistCount: dto.content.localPlaylistCount }
        : {}),
      ...(dto.content?.activePlaylistIds
        ? { activePlaylistIds: dto.content.activePlaylistIds }
        : {}),
      ...(dto.content &&
      Object.prototype.hasOwnProperty.call(dto.content, "nextScheduleChangeAt")
        ? { nextScheduleChangeAt }
        : {}),
      ...(dto.content?.timeZone != null
        ? { contentTimeZone: dto.content.timeZone }
        : {}),
      ...(deviceObservedAt ? { deviceObservedAt } : {}),
      ...(dto.content?.serverClockOffsetMs != null
        ? { serverClockOffsetMs: dto.content.serverClockOffsetMs }
        : {}),
      ...(dto.content?.pendingDownloadCount != null
        ? { pendingDownloadCount: dto.content.pendingDownloadCount }
        : {}),
      ...(dto.content?.pendingDownloadBytes != null
        ? { pendingDownloadBytes: BigInt(dto.content.pendingDownloadBytes) }
        : {}),
      ...(dto.content?.insufficientStorage != null
        ? { insufficientStorage: dto.content.insufficientStorage }
        : {}),
      ...(dto.content?.storageError !== undefined
        ? { storageAllocationError: dto.content.storageError }
        : {}),
      ...(dto.content &&
      Object.prototype.hasOwnProperty.call(dto.content, "lastDownloadError")
        ? dto.content.lastDownloadError && lastDownloadErrorAt
          ? {
              lastDownloadErrorCode: dto.content.lastDownloadError.code,
              lastDownloadErrorMessage: dto.content.lastDownloadError.message,
              lastDownloadErrorAt,
            }
          : {
              lastDownloadErrorCode: null,
              lastDownloadErrorMessage: null,
              lastDownloadErrorAt: null,
            }
        : {}),
      ...(dto.content?.localImageCount != null
        ? { localImageCount: dto.content.localImageCount }
        : {}),
      ...(dto.content?.localVideoCount != null
        ? { localVideoCount: dto.content.localVideoCount }
        : {}),
      ...(dto.content?.localMediaBytes != null
        ? { localMediaBytes: BigInt(dto.content.localMediaBytes) }
        : {}),
      ...(dto.content?.products?.configuredRevision != null
        ? {
            configuredProductsRevision: dto.content.products.configuredRevision,
          }
        : {}),
      ...(dto.content?.products?.activeRevision != null
        ? { activeProductsRevision: dto.content.products.activeRevision }
        : {}),
      ...(dto.content?.products
        ? {
            localProductListingCount: dto.content.products.storedListingCount,
            localProductCount: dto.content.products.productCount,
            localProductImageCount: dto.content.products.imageCount,
            localProductImageBytes: BigInt(dto.content.products.imageBytes),
            pendingProductImageCount:
              dto.content.products.pendingImageDownloads,
            pendingProductImageBytes: BigInt(
              dto.content.products.pendingImageBytes,
            ),
            ...(productSyncAt ? { lastProductSyncAt: productSyncAt } : {}),
            ...(Object.prototype.hasOwnProperty.call(
              dto.content.products,
              "lastError",
            )
              ? dto.content.products.lastError && productErrorAt
                ? {
                    lastProductErrorCode: dto.content.products.lastError.code,
                    lastProductErrorMessage:
                      dto.content.products.lastError.message,
                    lastProductErrorAt: productErrorAt,
                  }
                : {
                    lastProductErrorCode: null,
                    lastProductErrorMessage: null,
                    lastProductErrorAt: null,
                  }
              : {}),
          }
        : {}),
      ...(dto.player
        ? {
            playerState: dto.player.state,
            currentPlaylistId:
              dto.player.current && currentItemStartedAt
                ? dto.player.current.playlistId
                : null,
            currentPlaylistTitle:
              dto.player.current && currentItemStartedAt
                ? dto.player.current.playlistTitle
                : null,
            currentMediaId:
              dto.player.current && currentItemStartedAt
                ? dto.player.current.mediaId
                : null,
            currentMediaName:
              dto.player.current && currentItemStartedAt
                ? dto.player.current.mediaName
                : null,
            currentMediaType:
              dto.player.current && currentItemStartedAt
                ? dto.player.current.mediaType
                : null,
            currentItemStartedAt,
            ...(Object.prototype.hasOwnProperty.call(dto.player, "products")
              ? dto.player.products && currentProductPageStartedAt
                ? {
                    currentProductListingId: dto.player.products.listingId,
                    currentProductListingTitle:
                      dto.player.products.listingDescription,
                    currentProductPage: dto.player.products.page,
                    currentProductTotalPages: dto.player.products.totalPages,
                    currentProductIds: dto.player.products.productIds,
                    currentHighlightProductId:
                      dto.player.products.highlightedProductId ?? null,
                    currentProductPageStartedAt,
                  }
                : {
                    currentProductListingId: null,
                    currentProductListingTitle: null,
                    currentProductPage: null,
                    currentProductTotalPages: null,
                    currentProductIds: [],
                    currentHighlightProductId: null,
                    currentProductPageStartedAt: null,
                  }
              : {}),
            lastPlayedPlaylistId:
              dto.player.lastSuccessfulItem && lastPlayedAt
                ? dto.player.lastSuccessfulItem.playlistId
                : null,
            lastPlayedPlaylistTitle:
              dto.player.lastSuccessfulItem && lastPlayedAt
                ? dto.player.lastSuccessfulItem.playlistTitle
                : null,
            lastPlayedMediaId:
              dto.player.lastSuccessfulItem && lastPlayedAt
                ? dto.player.lastSuccessfulItem.mediaId
                : null,
            lastPlayedMediaName:
              dto.player.lastSuccessfulItem && lastPlayedAt
                ? dto.player.lastSuccessfulItem.mediaName
                : null,
            lastPlayedMediaType:
              dto.player.lastSuccessfulItem && lastPlayedAt
                ? dto.player.lastSuccessfulItem.mediaType
                : null,
            lastPlayedAt,
            lastPlaybackErrorPlaylistId:
              dto.player.lastError && lastPlaybackErrorAt
                ? (dto.player.lastError.playlistId ?? null)
                : null,
            lastPlaybackErrorMediaId:
              dto.player.lastError && lastPlaybackErrorAt
                ? (dto.player.lastError.mediaId ?? null)
                : null,
            lastPlaybackErrorCode:
              dto.player.lastError && lastPlaybackErrorAt
                ? dto.player.lastError.code
                : null,
            lastPlaybackErrorMessage:
              dto.player.lastError && lastPlaybackErrorAt
                ? dto.player.lastError.message
                : null,
            lastPlaybackErrorAt,
          }
        : {}),
      ...(dto.weather
        ? {
            weatherState: dto.weather.state,
            weatherAgeSeconds: dto.weather.ageSeconds ?? null,
            weatherLocation: dto.weather.location ?? null,
            weatherLastSuccessAt,
          }
        : {}),
      ...(dto.updater
        ? {
            updateAvailable: dto.updater.available,
            availableAppVersion: dto.updater.availableVersion ?? null,
            availableAppBuild: dto.updater.availableBuild ?? null,
            updaterState: dto.updater.state,
            updaterLastError: dto.updater.lastError ?? null,
          }
        : {}),
    };
  }

  private acceptedClientDate(
    value: string | null | undefined,
    serverNow: Date,
  ): Date | null {
    if (!value) return null;
    const parsed = new Date(value);
    if (
      !Number.isFinite(parsed.getTime()) ||
      parsed.getTime() > serverNow.getTime() + 5 * 60_000
    ) {
      return null;
    }
    return parsed;
  }

  private validClientDate(value: string | null | undefined): Date | null {
    if (!value) return null;
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }

  private toDiagnosticsSummary(
    linked: boolean,
    telemetry?: DisplayTelemetryRecord | null,
  ) {
    const online = this.isDisplayOnline(linked, telemetry?.lastHeartbeatAt);
    const storage = this.storageDiagnostics(telemetry);
    return {
      connectionStatus: !linked
        ? ("NOT_LINKED" as const)
        : online
          ? ("ONLINE" as const)
          : ("OFFLINE" as const),
      online,
      appVersion: telemetry?.appVersion ?? null,
      appBuild: telemetry?.appBuild ?? null,
      storageFreePercentage: storage.freePercentage,
      storageHealth: storage.health,
      telemetryReceivedAt: telemetry?.receivedAt ?? null,
      lastHeartbeatAt: telemetry?.lastHeartbeatAt ?? null,
    };
  }

  private toDiagnostics(
    linked: boolean,
    configuredContentRevision: number,
    telemetry?: DisplayTelemetryRecord | null,
  ) {
    const summary = this.toDiagnosticsSummary(linked, telemetry);
    const storage = this.storageDiagnostics(telemetry);
    return {
      ...summary,
      device: {
        manufacturer: telemetry?.manufacturer ?? null,
        model: telemetry?.model ?? null,
        androidVersion: telemetry?.androidVersion ?? null,
      },
      application: {
        version: telemetry?.appVersion ?? null,
        build: telemetry?.appBuild ?? null,
        updater: {
          updateAvailable: telemetry?.updateAvailable ?? false,
          availableVersion: telemetry?.availableAppVersion ?? null,
          availableBuild: telemetry?.availableAppBuild ?? null,
          state: telemetry?.updaterState ?? "IDLE",
          lastError: telemetry?.updaterLastError ?? null,
        },
      },
      storage,
      memory: {
        totalBytes: this.byteString(telemetry?.memoryTotalBytes),
        availableBytes: this.byteString(telemetry?.memoryAvailableBytes),
        lowMemory: telemetry?.lowMemory ?? null,
      },
      screen: {
        widthPixels: telemetry?.screenWidthPixels ?? null,
        heightPixels: telemetry?.screenHeightPixels ?? null,
        resolution: telemetry?.screenResolution ?? null,
        orientation: telemetry?.screenOrientation ?? "UNKNOWN",
      },
      synchronization: {
        lastHeartbeatAt: telemetry?.lastHeartbeatAt ?? null,
        lastConfigurationSyncAt: telemetry?.lastConfigurationSyncAt ?? null,
        telemetryReceivedAt: telemetry?.receivedAt ?? null,
      },
      content: {
        configuredRevision: configuredContentRevision,
        reportedConfiguredRevision:
          telemetry?.configuredContentRevision ?? null,
        activeRevision: telemetry?.activeContentRevision ?? null,
        status:
          telemetry?.activeContentRevision === configuredContentRevision
            ? ("SYNCHRONIZED" as const)
            : ("PENDING" as const),
        associatedPlaylistCount: telemetry?.assignedPlaylistCount ?? null,
        localPlaylistCount: telemetry?.localPlaylistCount ?? null,
        activePlaylistIds: telemetry?.activePlaylistIds ?? [],
        nextScheduleChangeAt: telemetry?.nextScheduleChangeAt ?? null,
        lastSuccessfulSyncAt: telemetry?.lastContentSyncAt ?? null,
      },
      products: {
        configuredRevision: telemetry?.configuredProductsRevision ?? null,
        activeRevision: telemetry?.activeProductsRevision ?? null,
        status:
          telemetry?.lastProductErrorCode != null
            ? ("ERROR" as const)
            : telemetry?.configuredProductsRevision != null &&
                telemetry.configuredProductsRevision ===
                  telemetry.activeProductsRevision
              ? ("SYNCHRONIZED" as const)
              : ("PENDING" as const),
        storedListingCount: telemetry?.localProductListingCount ?? null,
        productCount: telemetry?.localProductCount ?? null,
        imageCount: telemetry?.localProductImageCount ?? null,
        imageBytes: this.byteString(telemetry?.localProductImageBytes),
        pendingImageDownloads: telemetry?.pendingProductImageCount ?? null,
        pendingImageBytes: this.byteString(telemetry?.pendingProductImageBytes),
        lastSuccessfulSyncAt: telemetry?.lastProductSyncAt ?? null,
        lastError:
          telemetry?.lastProductErrorCode &&
          telemetry.lastProductErrorMessage &&
          telemetry.lastProductErrorAt
            ? {
                code: telemetry.lastProductErrorCode,
                message: telemetry.lastProductErrorMessage,
                occurredAt: telemetry.lastProductErrorAt,
              }
            : null,
      },
      downloads: {
        pendingCount: telemetry?.pendingDownloadCount ?? null,
        pendingBytes: this.byteString(telemetry?.pendingDownloadBytes),
        insufficientStorage: telemetry?.insufficientStorage ?? false,
        storageError: telemetry?.storageAllocationError ?? null,
        lastError:
          telemetry?.lastDownloadErrorCode &&
          telemetry.lastDownloadErrorMessage &&
          telemetry.lastDownloadErrorAt
            ? {
                code: telemetry.lastDownloadErrorCode,
                message: telemetry.lastDownloadErrorMessage,
                occurredAt: telemetry.lastDownloadErrorAt,
              }
            : null,
      },
      clock: {
        timeZone: telemetry?.contentTimeZone ?? null,
        observedAt: telemetry?.deviceObservedAt ?? null,
        serverOffsetMs: telemetry?.serverClockOffsetMs ?? null,
        significantDifference:
          telemetry?.serverClockOffsetMs != null
            ? Math.abs(telemetry.serverClockOffsetMs) >= 5 * 60_000
            : false,
      },
      localMedia: {
        imageCount: telemetry?.localImageCount ?? null,
        videoCount: telemetry?.localVideoCount ?? null,
        totalBytes: this.byteString(telemetry?.localMediaBytes),
      },
      player: {
        state: telemetry?.playerState ?? null,
        current:
          telemetry?.currentPlaylistId &&
          telemetry.currentPlaylistTitle &&
          telemetry.currentMediaId &&
          telemetry.currentMediaName &&
          telemetry.currentMediaType &&
          telemetry.currentItemStartedAt
            ? {
                playlistId: telemetry.currentPlaylistId,
                playlistTitle: telemetry.currentPlaylistTitle,
                mediaId: telemetry.currentMediaId,
                mediaName: telemetry.currentMediaName,
                mediaType: telemetry.currentMediaType,
                startedAt: telemetry.currentItemStartedAt,
              }
            : null,
        products:
          telemetry?.currentProductListingId &&
          telemetry.currentProductListingTitle &&
          telemetry.currentProductPage &&
          telemetry.currentProductTotalPages &&
          telemetry.currentProductPageStartedAt
            ? {
                listingId: telemetry.currentProductListingId,
                listingDescription: telemetry.currentProductListingTitle,
                page: telemetry.currentProductPage,
                totalPages: telemetry.currentProductTotalPages,
                productIds: telemetry.currentProductIds ?? [],
                highlightedProductId:
                  telemetry.currentHighlightProductId ?? null,
                startedAt: telemetry.currentProductPageStartedAt,
              }
            : null,
        lastSuccessfulItem:
          telemetry?.lastPlayedPlaylistId &&
          telemetry.lastPlayedPlaylistTitle &&
          telemetry.lastPlayedMediaId &&
          telemetry.lastPlayedMediaName &&
          telemetry.lastPlayedMediaType &&
          telemetry.lastPlayedAt
            ? {
                playlistId: telemetry.lastPlayedPlaylistId,
                playlistTitle: telemetry.lastPlayedPlaylistTitle,
                mediaId: telemetry.lastPlayedMediaId,
                mediaName: telemetry.lastPlayedMediaName,
                mediaType: telemetry.lastPlayedMediaType,
                finishedAt: telemetry.lastPlayedAt,
              }
            : null,
        lastError:
          telemetry?.lastPlaybackErrorCode &&
          telemetry.lastPlaybackErrorMessage &&
          telemetry.lastPlaybackErrorAt
            ? {
                playlistId: telemetry.lastPlaybackErrorPlaylistId,
                mediaId: telemetry.lastPlaybackErrorMediaId,
                code: telemetry.lastPlaybackErrorCode,
                message: telemetry.lastPlaybackErrorMessage,
                occurredAt: telemetry.lastPlaybackErrorAt,
              }
            : null,
      },
      weather: {
        state: telemetry?.weatherState ?? "UNAVAILABLE",
        lastSuccessfulAt: telemetry?.weatherLastSuccessAt ?? null,
        ageSeconds: telemetry?.weatherAgeSeconds ?? null,
        location: telemetry?.weatherLocation ?? null,
      },
      lastError:
        telemetry?.lastErrorCode &&
        telemetry.lastErrorMessage &&
        telemetry.lastErrorAt
          ? {
              code: telemetry.lastErrorCode,
              message: telemetry.lastErrorMessage,
              occurredAt: telemetry.lastErrorAt,
            }
          : null,
    };
  }

  private storageDiagnostics(telemetry?: DisplayTelemetryRecord | null) {
    const total = telemetry?.storageTotalBytes ?? null;
    const available = telemetry?.storageAvailableBytes ?? null;
    const reportedUsed = telemetry?.storageUsedBytes ?? null;
    const derivedUsed =
      total !== null && available !== null && total >= available
        ? total - available
        : null;
    const used = derivedUsed ?? reportedUsed;
    const freePercentage = this.percentage(available, total);
    const usedPercentage = this.percentage(used, total);
    const health =
      freePercentage === null
        ? ("UNKNOWN" as const)
        : this.isAtOrBelowPercentage(available!, total!, 5)
          ? ("CRITICAL" as const)
          : this.isAtOrBelowPercentage(available!, total!, 15)
            ? ("ATTENTION" as const)
            : ("HEALTHY" as const);

    return {
      totalBytes: this.byteString(total),
      availableBytes: this.byteString(available),
      usedBytes: this.byteString(used),
      appBytes: this.byteString(telemetry?.appStorageBytes),
      imagesBytes: this.byteString(telemetry?.imagesStorageBytes),
      videosBytes: this.byteString(telemetry?.videosStorageBytes),
      temporaryBytes: this.byteString(telemetry?.temporaryStorageBytes),
      freePercentage,
      usedPercentage,
      health,
    };
  }

  private percentage(
    value: bigint | null,
    total: bigint | null,
  ): number | null {
    if (
      value === null ||
      total === null ||
      total <= 0n ||
      value < 0n ||
      value > total
    ) {
      return null;
    }
    const percentage = (Number(value) / Number(total)) * 100;
    return Math.round(percentage * 10) / 10;
  }

  private isAtOrBelowPercentage(
    value: bigint,
    total: bigint,
    threshold: number,
  ): boolean {
    return value * 100n <= total * BigInt(threshold);
  }

  private byteString(value: bigint | null | undefined): string | null {
    return value === null || value === undefined ? null : value.toString();
  }

  private isDisplayOnline(
    linked: boolean,
    lastHeartbeatAt?: Date | null,
  ): boolean {
    return (
      linked &&
      !!lastHeartbeatAt &&
      lastHeartbeatAt.getTime() >= Date.now() - DISPLAY_ONLINE_THRESHOLD_MS
    );
  }

  private generatePairingCode(): string {
    let code = "";
    for (let index = 0; index < PAIRING_CODE_LENGTH; index += 1) {
      code += PAIRING_ALPHABET[randomInt(PAIRING_ALPHABET.length)];
    }
    return code;
  }

  private normalizeCode(code: string): string {
    return code.toUpperCase().replace(/[\s-]/g, "");
  }

  private formatPairingCode(code: string): string {
    return `${code.slice(0, 3)}-${code.slice(3)}`;
  }

  private deriveSecret(label: string): Buffer {
    return createHmac("sha256", this.rootSecret).update(label).digest();
  }

  private hashPairingCode(code: string): string {
    return createHmac("sha256", this.deriveSecret("display-pairing-code:v1"))
      .update(code, "utf8")
      .digest("hex");
  }

  private hashPairingSecret(token: string): string {
    return createHmac("sha256", this.deriveSecret("display-pairing-secret:v1"))
      .update(token, "utf8")
      .digest("hex");
  }

  private buildDeviceCredential(deviceId: string, version: number): string {
    const material = createHmac(
      "sha256",
      this.deriveSecret("display-device-credential:v1"),
    )
      .update(`${deviceId}:${version}`, "utf8")
      .digest("base64url");
    return `pdt_display_${material}`;
  }

  private hashDeviceCredential(token: string): string {
    return createHmac(
      "sha256",
      this.deriveSecret("display-device-credential-hash:v1"),
    )
      .update(token, "utf8")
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

  private maskIdentifier(identifier: string): string {
    return `${identifier.slice(0, 8)}...${identifier.slice(-6)}`;
  }

  private readPositiveInt(raw: string | undefined, fallback: number): number {
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
  }
}
