"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisplayService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const client_1 = require("@prisma/client");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../db/prisma/prisma.service");
const display_constants_1 = require("./display.constants");
const display_timezone_1 = require("./display-timezone");
const PAIRING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PAIRING_CODE_LENGTH = 6;
const MAX_CODE_GENERATION_ATTEMPTS = 8;
let DisplayService = class DisplayService {
    constructor(prisma, config) {
        this.prisma = prisma;
        const secret = config.get("DISPLAY_AUTH_SECRET") ??
            config.get("MOBILE_DEVICE_AUTH_SECRET") ??
            config.get("JWT_SECRET");
        if (!secret) {
            throw new Error("DISPLAY_AUTH_SECRET, MOBILE_DEVICE_AUTH_SECRET ou JWT_SECRET deve estar configurado.");
        }
        this.rootSecret = secret;
        this.pairingCodeTtlMs =
            this.readPositiveInt(config.get("DISPLAY_PAIRING_CODE_TTL_SECONDS"), 600) * 1000;
        this.pairingDeliveryTtlMs =
            this.readPositiveInt(config.get("DISPLAY_PAIRING_DELIVERY_TTL_SECONDS"), 86_400) * 1000;
    }
    async initiatePairing(dto) {
        const deviceIdentifier = dto.deviceIdentifier.toLowerCase();
        for (let attempt = 0; attempt < MAX_CODE_GENERATION_ATTEMPTS; attempt += 1) {
            const normalizedCode = this.generatePairingCode();
            const pairingToken = (0, crypto_1.randomBytes)(32).toString("base64url");
            const now = new Date();
            const expiresAt = new Date(now.getTime() + this.pairingCodeTtlMs);
            try {
                const device = await this.prisma.$transaction(async (tx) => {
                    await tx.$queryRaw `SELECT pg_advisory_xact_lock(hashtextextended(${deviceIdentifier}, 0))::text`;
                    const existing = await tx.displayDevice.findUnique({
                        where: { deviceIdentifier },
                    });
                    if (existing?.status === "LINKED") {
                        throw new common_1.ConflictException({
                            code: "display_already_linked",
                            message: "Este dispositivo ja esta vinculado.",
                        });
                    }
                    const data = {
                        status: "PENDING",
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
                    displayId: device.id,
                    deviceIdentifier: device.deviceIdentifier,
                    status: "PENDING",
                    pairingCode: this.formatPairingCode(normalizedCode),
                    pairingToken,
                    expiresAt: device.pairingCodeExpiresAt,
                    serverTime: now,
                };
            }
            catch (error) {
                if (error instanceof client_1.Prisma.PrismaClientKnownRequestError &&
                    error.code === "P2002") {
                    continue;
                }
                throw error;
            }
        }
        throw new common_1.ServiceUnavailableException({
            code: "display_pairing_code_unavailable",
            message: "Nao foi possivel gerar um codigo de vinculacao. Tente novamente.",
        });
    }
    async getPairingStatus(deviceIdentifier, pairingToken) {
        const device = await this.prisma.displayDevice.findUnique({
            where: { deviceIdentifier: deviceIdentifier.toLowerCase() },
            include: { display: { select: { id: true, name: true } } },
        });
        this.assertPairingSession(device, pairingToken);
        const now = new Date();
        await this.prisma.displayDevice.update({
            where: { id: device.id },
            data: { lastSeenAt: now },
        });
        if (device.status === "PENDING") {
            const expired = !device.pairingCodeExpiresAt || device.pairingCodeExpiresAt <= now;
            return {
                deviceId: device.id,
                displayId: device.id,
                deviceIdentifier: device.deviceIdentifier,
                status: expired ? "EXPIRED" : "PENDING",
                linked: false,
                expiresAt: device.pairingCodeExpiresAt,
                serverTime: now,
            };
        }
        if (!device.pairingSessionExpiresAt ||
            device.pairingSessionExpiresAt <= now ||
            !device.credentialHash ||
            !device.credentialIssuedAt ||
            !device.display) {
            throw new common_1.UnauthorizedException({
                code: "display_pairing_session_expired",
                message: "A sessao de vinculacao expirou.",
            });
        }
        return {
            displayId: device.display.id,
            deviceId: device.id,
            deviceIdentifier: device.deviceIdentifier,
            name: device.display.name,
            status: "LINKED",
            linked: true,
            linkedAt: device.linkedAt,
            deviceToken: this.buildDeviceCredential(device.id, device.credentialVersion),
            serverTime: now,
        };
    }
    async lookupPairing(dto) {
        const device = await this.findByPairingCode(dto.code);
        this.assertCodeCanBeLinked(device);
        return {
            deviceId: device.id,
            deviceIdentifier: device.deviceIdentifier,
            deviceIdentifierMasked: this.maskIdentifier(device.deviceIdentifier),
            status: "PENDING",
            createdAt: device.createdAt,
            expiresAt: device.pairingCodeExpiresAt,
        };
    }
    async linkDisplay(displayId, userId, dto) {
        const device = await this.findByPairingCode(dto.code);
        this.assertCodeCanBeLinked(device);
        const now = new Date();
        const pairingSessionExpiresAt = new Date(now.getTime() + this.pairingDeliveryTtlMs);
        const deviceToken = this.buildDeviceCredential(device.id, device.credentialVersion);
        const credentialHash = this.hashDeviceCredential(deviceToken);
        const linked = await this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw `SELECT pg_advisory_xact_lock(hashtextextended(${displayId}, 0))::text`;
            const display = await tx.display.findUnique({
                where: { id: displayId },
                select: { id: true, device: { select: { id: true } } },
            });
            if (!display)
                throw this.displayNotFound();
            if (display.device) {
                throw new common_1.ConflictException({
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
            if (claimed.count !== 1)
                return null;
            return tx.display.findUnique({
                where: { id: displayId },
                include: {
                    store: true,
                    device: { include: { telemetry: true } },
                },
            });
        });
        if (!linked) {
            throw new common_1.ConflictException({
                code: "display_pairing_already_claimed",
                message: "Este codigo expirou ou ja foi utilizado.",
            });
        }
        return this.toDisplayListItem(linked);
    }
    async createDisplay(dto) {
        const display = await this.prisma.display.create({
            data: { name: dto.name, ...display_constants_1.DISPLAY_CONFIGURATION_DEFAULTS },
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
    async getDisplay(displayId) {
        const display = await this.prisma.display.findUnique({
            where: { id: displayId },
            include: {
                store: {
                    select: { id: true, storeName: true, description: true },
                },
                device: { include: { telemetry: true } },
            },
        });
        if (!display)
            throw this.displayNotFound();
        return this.toDisplayDetails(display);
    }
    async updateConfiguration(displayId, dto) {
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
                timeZone: (0, display_timezone_1.resolveBrazilTimeZone)(dto.locationState, dto.locationCityCode),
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
            if (!exists)
                throw this.displayNotFound();
            throw new common_1.ConflictException({
                code: "display_configuration_changed",
                message: "A configuracao deste Display foi alterada por outro usuario. Atualize a pagina e tente novamente.",
            });
        }
        return this.getDisplay(displayId);
    }
    async unlinkDisplay(displayId, userId, dto) {
        const existing = await this.prisma.display.findUnique({
            where: { id: displayId },
            select: {
                id: true,
                device: { select: { id: true, credentialVersion: true } },
            },
        });
        if (!existing)
            throw this.displayNotFound();
        if (!existing.device) {
            throw new common_1.ConflictException({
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
            throw new common_1.ConflictException({
                code: "display_credential_changed",
                message: "O vinculo deste Display mudou. Atualize a pagina e tente novamente.",
            });
        }
        return this.getDisplay(displayId);
    }
    async deleteDisplay(displayId) {
        return this.prisma.$transaction(async (tx) => {
            const existing = await tx.display.findUnique({
                where: { id: displayId },
                select: { id: true, name: true },
            });
            if (!existing)
                throw this.displayNotFound();
            const removedDevices = await tx.displayDevice.deleteMany({
                where: { displayId },
            });
            const playlistAssignments = await tx.displayMediaPlaylistAssignment.deleteMany({
                where: { displayId },
            });
            const productListingAssignments = await tx.displayProductListingAssignment.deleteMany({
                where: { displayId },
            });
            const deleted = await tx.display.deleteMany({
                where: { id: displayId },
            });
            if (deleted.count !== 1)
                throw this.displayNotFound();
            return {
                id: existing.id,
                name: existing.name,
                deleted: true,
                removed: {
                    removedDevices: removedDevices.count,
                    playlistAssignments: playlistAssignments.count,
                    productListingAssignments: productListingAssignments.count,
                },
            };
        });
    }
    async authenticateDeviceCredential(rawToken) {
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
    async heartbeat(principal, dto = {}) {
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
            if (heartbeat.count !== 1)
                return false;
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
        if (!accepted)
            throw this.invalidCredential();
        return {
            status: "ok",
            lastSeenAt,
            lastHeartbeatAt: lastSeenAt,
            serverTime: lastSeenAt,
        };
    }
    async getDeviceConfiguration(principal) {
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
            if (validCredential.count !== 1)
                return null;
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
    async findByPairingCode(code) {
        const pairingCodeHash = this.hashPairingCode(this.normalizeCode(code));
        const display = await this.prisma.displayDevice.findUnique({
            where: { pairingCodeHash },
        });
        if (!display) {
            throw new common_1.NotFoundException({
                code: "display_pairing_code_not_found",
                message: "Codigo de vinculacao nao encontrado.",
            });
        }
        return display;
    }
    assertCodeCanBeLinked(display) {
        if (display.status !== "PENDING") {
            throw new common_1.ConflictException({
                code: "display_pairing_code_used",
                message: "Este codigo de vinculacao ja foi utilizado.",
            });
        }
        if (!display.pairingCodeExpiresAt ||
            display.pairingCodeExpiresAt <= new Date()) {
            throw new common_1.GoneException({
                code: "display_pairing_code_expired",
                message: "O codigo de vinculacao expirou.",
            });
        }
    }
    assertPairingSession(display, pairingToken) {
        if (!display?.pairingSecretHash || !pairingToken) {
            throw this.invalidPairingSession();
        }
        const suppliedHash = this.hashPairingSecret(pairingToken);
        if (!this.safeHashEquals(display.pairingSecretHash, suppliedHash)) {
            throw this.invalidPairingSession();
        }
    }
    invalidPairingSession() {
        return new common_1.UnauthorizedException({
            code: "display_pairing_session_invalid",
            message: "Sessao de vinculacao invalida.",
        });
    }
    invalidCredential() {
        return new common_1.UnauthorizedException({
            code: "display_credential_invalid",
            message: "Credencial do Display invalida.",
        });
    }
    displayNotFound() {
        return new common_1.NotFoundException({
            code: "display_not_found",
            message: "Display nao encontrado.",
        });
    }
    assertValidLocation(dto) {
        const locationParts = [
            dto.locationState,
            dto.locationCityCode,
            dto.locationCityName,
        ];
        const presentParts = locationParts.filter((value) => value !== null && value !== undefined);
        if (presentParts.length !== 0 &&
            presentParts.length !== locationParts.length) {
            throw new common_1.BadRequestException({
                code: "display_location_incomplete",
                message: "Estado, codigo IBGE e nome da cidade devem ser informados juntos.",
            });
        }
        if (presentParts.length === locationParts.length) {
            const expectedPrefix = display_constants_1.BRAZIL_STATE_IBGE_CODES[dto.locationState];
            if (!expectedPrefix ||
                !String(dto.locationCityCode).startsWith(expectedPrefix)) {
                throw new common_1.BadRequestException({
                    code: "display_location_mismatch",
                    message: "O municipio informado nao pertence ao estado selecionado.",
                });
            }
        }
    }
    async assertStoreExists(storeId) {
        if (storeId === null || storeId === undefined)
            return;
        const store = await this.prisma.store.findUnique({
            where: { id: storeId },
            select: { id: true },
        });
        if (!store) {
            throw new common_1.BadRequestException({
                code: "display_store_not_found",
                message: "A loja selecionada nao existe.",
            });
        }
    }
    async assertLocationCanBeCleared(displayId, dto) {
        if (dto.locationState)
            return;
        const assignmentCount = await this.prisma.displayMediaPlaylistAssignment.count({
            where: { displayId },
        });
        if (assignmentCount > 0) {
            throw new common_1.BadRequestException({
                code: "display_location_required_by_playlists",
                message: "Remova as playlists associadas antes de limpar a localização do Display.",
            });
        }
    }
    storeName(store) {
        return (store.storeName?.trim() || store.description?.trim() || `Loja ${store.id}`);
    }
    toDisplayListItem(display) {
        const device = display.device ?? null;
        const linked = device !== null;
        return {
            id: display.id,
            name: display.name,
            status: linked ? "LINKED" : "UNLINKED",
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
    toDisplayDetails(display) {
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
            diagnostics: this.toDiagnostics(device !== null, display.contentRevision, device?.telemetry),
        };
    }
    telemetryUpdateData(dto, receivedAt) {
        const configurationSyncAt = this.acceptedClientDate(dto.lastConfigurationSyncAt, receivedAt);
        const lastErrorAt = this.acceptedClientDate(dto.lastError?.occurredAt, receivedAt);
        const contentSyncAt = this.acceptedClientDate(dto.content?.lastSuccessfulSyncAt, receivedAt);
        const nextScheduleChangeAt = this.validClientDate(dto.content?.nextScheduleChangeAt);
        const deviceObservedAt = this.validClientDate(dto.content?.observedAt);
        const lastDownloadErrorAt = this.acceptedClientDate(dto.content?.lastDownloadError?.occurredAt, receivedAt);
        const currentItemStartedAt = this.validClientDate(dto.player?.current?.occurredAt);
        const currentProductPageStartedAt = this.validClientDate(dto.player?.products?.occurredAt);
        const lastPlayedAt = this.validClientDate(dto.player?.lastSuccessfulItem?.occurredAt);
        const lastPlaybackErrorAt = this.validClientDate(dto.player?.lastError?.occurredAt);
        const weatherLastSuccessAt = this.acceptedClientDate(dto.weather?.lastSuccessfulAt, receivedAt);
        const productSyncAt = this.acceptedClientDate(dto.content?.products?.lastSuccessfulSyncAt, receivedAt);
        const productErrorAt = this.acceptedClientDate(dto.content?.products?.lastError?.occurredAt, receivedAt);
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
                    pendingProductImageCount: dto.content.products.pendingImageDownloads,
                    pendingProductImageBytes: BigInt(dto.content.products.pendingImageBytes),
                    ...(productSyncAt ? { lastProductSyncAt: productSyncAt } : {}),
                    ...(Object.prototype.hasOwnProperty.call(dto.content.products, "lastError")
                        ? dto.content.products.lastError && productErrorAt
                            ? {
                                lastProductErrorCode: dto.content.products.lastError.code,
                                lastProductErrorMessage: dto.content.products.lastError.message,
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
                    currentPlaylistId: dto.player.current && currentItemStartedAt
                        ? dto.player.current.playlistId
                        : null,
                    currentPlaylistTitle: dto.player.current && currentItemStartedAt
                        ? dto.player.current.playlistTitle
                        : null,
                    currentMediaId: dto.player.current && currentItemStartedAt
                        ? dto.player.current.mediaId
                        : null,
                    currentMediaName: dto.player.current && currentItemStartedAt
                        ? dto.player.current.mediaName
                        : null,
                    currentMediaType: dto.player.current && currentItemStartedAt
                        ? dto.player.current.mediaType
                        : null,
                    currentItemStartedAt,
                    ...(Object.prototype.hasOwnProperty.call(dto.player, "products")
                        ? dto.player.products && currentProductPageStartedAt
                            ? {
                                currentProductListingId: dto.player.products.listingId,
                                currentProductListingTitle: dto.player.products.listingDescription,
                                currentProductPage: dto.player.products.page,
                                currentProductTotalPages: dto.player.products.totalPages,
                                currentProductIds: dto.player.products.productIds,
                                currentHighlightProductId: dto.player.products.highlightedProductId ?? null,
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
                    lastPlayedPlaylistId: dto.player.lastSuccessfulItem && lastPlayedAt
                        ? dto.player.lastSuccessfulItem.playlistId
                        : null,
                    lastPlayedPlaylistTitle: dto.player.lastSuccessfulItem && lastPlayedAt
                        ? dto.player.lastSuccessfulItem.playlistTitle
                        : null,
                    lastPlayedMediaId: dto.player.lastSuccessfulItem && lastPlayedAt
                        ? dto.player.lastSuccessfulItem.mediaId
                        : null,
                    lastPlayedMediaName: dto.player.lastSuccessfulItem && lastPlayedAt
                        ? dto.player.lastSuccessfulItem.mediaName
                        : null,
                    lastPlayedMediaType: dto.player.lastSuccessfulItem && lastPlayedAt
                        ? dto.player.lastSuccessfulItem.mediaType
                        : null,
                    lastPlayedAt,
                    lastPlaybackErrorPlaylistId: dto.player.lastError && lastPlaybackErrorAt
                        ? (dto.player.lastError.playlistId ?? null)
                        : null,
                    lastPlaybackErrorMediaId: dto.player.lastError && lastPlaybackErrorAt
                        ? (dto.player.lastError.mediaId ?? null)
                        : null,
                    lastPlaybackErrorCode: dto.player.lastError && lastPlaybackErrorAt
                        ? dto.player.lastError.code
                        : null,
                    lastPlaybackErrorMessage: dto.player.lastError && lastPlaybackErrorAt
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
    acceptedClientDate(value, serverNow) {
        if (!value)
            return null;
        const parsed = new Date(value);
        if (!Number.isFinite(parsed.getTime()) ||
            parsed.getTime() > serverNow.getTime() + 5 * 60_000) {
            return null;
        }
        return parsed;
    }
    validClientDate(value) {
        if (!value)
            return null;
        const parsed = new Date(value);
        return Number.isFinite(parsed.getTime()) ? parsed : null;
    }
    toDiagnosticsSummary(linked, telemetry) {
        const online = this.isDisplayOnline(linked, telemetry?.lastHeartbeatAt);
        const storage = this.storageDiagnostics(telemetry);
        return {
            connectionStatus: !linked
                ? "NOT_LINKED"
                : online
                    ? "ONLINE"
                    : "OFFLINE",
            online,
            appVersion: telemetry?.appVersion ?? null,
            appBuild: telemetry?.appBuild ?? null,
            storageFreePercentage: storage.freePercentage,
            storageHealth: storage.health,
            telemetryReceivedAt: telemetry?.receivedAt ?? null,
            lastHeartbeatAt: telemetry?.lastHeartbeatAt ?? null,
        };
    }
    toDiagnostics(linked, configuredContentRevision, telemetry) {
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
                reportedConfiguredRevision: telemetry?.configuredContentRevision ?? null,
                activeRevision: telemetry?.activeContentRevision ?? null,
                status: telemetry?.activeContentRevision === configuredContentRevision
                    ? "SYNCHRONIZED"
                    : "PENDING",
                associatedPlaylistCount: telemetry?.assignedPlaylistCount ?? null,
                localPlaylistCount: telemetry?.localPlaylistCount ?? null,
                activePlaylistIds: telemetry?.activePlaylistIds ?? [],
                nextScheduleChangeAt: telemetry?.nextScheduleChangeAt ?? null,
                lastSuccessfulSyncAt: telemetry?.lastContentSyncAt ?? null,
            },
            products: {
                configuredRevision: telemetry?.configuredProductsRevision ?? null,
                activeRevision: telemetry?.activeProductsRevision ?? null,
                status: telemetry?.lastProductErrorCode != null
                    ? "ERROR"
                    : telemetry?.configuredProductsRevision != null &&
                        telemetry.configuredProductsRevision ===
                            telemetry.activeProductsRevision
                        ? "SYNCHRONIZED"
                        : "PENDING",
                storedListingCount: telemetry?.localProductListingCount ?? null,
                productCount: telemetry?.localProductCount ?? null,
                imageCount: telemetry?.localProductImageCount ?? null,
                imageBytes: this.byteString(telemetry?.localProductImageBytes),
                pendingImageDownloads: telemetry?.pendingProductImageCount ?? null,
                pendingImageBytes: this.byteString(telemetry?.pendingProductImageBytes),
                lastSuccessfulSyncAt: telemetry?.lastProductSyncAt ?? null,
                lastError: telemetry?.lastProductErrorCode &&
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
                lastError: telemetry?.lastDownloadErrorCode &&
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
                significantDifference: telemetry?.serverClockOffsetMs != null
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
                current: telemetry?.currentPlaylistId &&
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
                products: telemetry?.currentProductListingId &&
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
                        highlightedProductId: telemetry.currentHighlightProductId ?? null,
                        startedAt: telemetry.currentProductPageStartedAt,
                    }
                    : null,
                lastSuccessfulItem: telemetry?.lastPlayedPlaylistId &&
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
                lastError: telemetry?.lastPlaybackErrorCode &&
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
            lastError: telemetry?.lastErrorCode &&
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
    storageDiagnostics(telemetry) {
        const total = telemetry?.storageTotalBytes ?? null;
        const available = telemetry?.storageAvailableBytes ?? null;
        const reportedUsed = telemetry?.storageUsedBytes ?? null;
        const derivedUsed = total !== null && available !== null && total >= available
            ? total - available
            : null;
        const used = derivedUsed ?? reportedUsed;
        const freePercentage = this.percentage(available, total);
        const usedPercentage = this.percentage(used, total);
        const health = freePercentage === null
            ? "UNKNOWN"
            : this.isAtOrBelowPercentage(available, total, 5)
                ? "CRITICAL"
                : this.isAtOrBelowPercentage(available, total, 15)
                    ? "ATTENTION"
                    : "HEALTHY";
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
    percentage(value, total) {
        if (value === null ||
            total === null ||
            total <= 0n ||
            value < 0n ||
            value > total) {
            return null;
        }
        const percentage = (Number(value) / Number(total)) * 100;
        return Math.round(percentage * 10) / 10;
    }
    isAtOrBelowPercentage(value, total, threshold) {
        return value * 100n <= total * BigInt(threshold);
    }
    byteString(value) {
        return value === null || value === undefined ? null : value.toString();
    }
    isDisplayOnline(linked, lastHeartbeatAt) {
        return (linked &&
            !!lastHeartbeatAt &&
            lastHeartbeatAt.getTime() >= Date.now() - display_constants_1.DISPLAY_ONLINE_THRESHOLD_MS);
    }
    generatePairingCode() {
        let code = "";
        for (let index = 0; index < PAIRING_CODE_LENGTH; index += 1) {
            code += PAIRING_ALPHABET[(0, crypto_1.randomInt)(PAIRING_ALPHABET.length)];
        }
        return code;
    }
    normalizeCode(code) {
        return code.toUpperCase().replace(/[\s-]/g, "");
    }
    formatPairingCode(code) {
        return `${code.slice(0, 3)}-${code.slice(3)}`;
    }
    deriveSecret(label) {
        return (0, crypto_1.createHmac)("sha256", this.rootSecret).update(label).digest();
    }
    hashPairingCode(code) {
        return (0, crypto_1.createHmac)("sha256", this.deriveSecret("display-pairing-code:v1"))
            .update(code, "utf8")
            .digest("hex");
    }
    hashPairingSecret(token) {
        return (0, crypto_1.createHmac)("sha256", this.deriveSecret("display-pairing-secret:v1"))
            .update(token, "utf8")
            .digest("hex");
    }
    buildDeviceCredential(deviceId, version) {
        const material = (0, crypto_1.createHmac)("sha256", this.deriveSecret("display-device-credential:v1"))
            .update(`${deviceId}:${version}`, "utf8")
            .digest("base64url");
        return `pdt_display_${material}`;
    }
    hashDeviceCredential(token) {
        return (0, crypto_1.createHmac)("sha256", this.deriveSecret("display-device-credential-hash:v1"))
            .update(token, "utf8")
            .digest("hex");
    }
    safeHashEquals(left, right) {
        const leftBuffer = Buffer.from(left, "hex");
        const rightBuffer = Buffer.from(right, "hex");
        return (leftBuffer.length === rightBuffer.length &&
            (0, crypto_1.timingSafeEqual)(leftBuffer, rightBuffer));
    }
    maskIdentifier(identifier) {
        return `${identifier.slice(0, 8)}...${identifier.slice(-6)}`;
    }
    readPositiveInt(raw, fallback) {
        const parsed = Number(raw);
        return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
    }
};
exports.DisplayService = DisplayService;
exports.DisplayService = DisplayService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        config_1.ConfigService])
], DisplayService);
//# sourceMappingURL=display.service.js.map