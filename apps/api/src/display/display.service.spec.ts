import {
  ConflictException,
  GoneException,
  UnauthorizedException,
} from "@nestjs/common";
import { DisplayService } from "./display.service";

describe("DisplayService", () => {
  let service: DisplayService;
  let prisma: any;
  let tx: any;

  const deviceIdentifier = "118fcaf8-49ab-451e-9a3f-af38f35ae24e";
  const displayId = "5fc7244a-a902-4b44-86bd-74548841db9b";
  const deviceId = "62b3f8e0-7db7-40a7-bb40-465f2d028724";

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ pg_advisory_xact_lock: null }]),
      display: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      displayDevice: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      displayTelemetry: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        upsert: jest.fn(),
      },
      displayMediaPlaylistAssignment: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      displayProductListingAssignment: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    prisma = {
      display: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      displayDevice: {
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      store: {
        findUnique: jest.fn(),
      },
      displayMediaPlaylistAssignment: {
        count: jest.fn().mockResolvedValue(0),
      },
      $transaction: jest.fn(async (scope: (client: any) => unknown) =>
        scope(tx),
      ),
    };
    const config = {
      get: jest.fn((key: string) =>
        key === "DISPLAY_AUTH_SECRET" ? "display-secret-for-tests" : undefined,
      ),
    };
    service = new DisplayService(prisma, config as any);
  });

  async function createPendingDisplay() {
    tx.displayDevice.findUnique.mockResolvedValue(null);
    tx.displayDevice.create.mockImplementation(({ data }: any) => ({
      id: deviceId,
      credentialHash: null,
      credentialVersion: 1,
      credentialIssuedAt: null,
      linkedAt: null,
      linkedByUserId: null,
      displayId: null,
      createdAt: new Date("2026-09-04T12:00:00.000Z"),
      updatedAt: new Date("2026-09-04T12:00:00.000Z"),
      ...data,
    }));
    const response = await service.initiatePairing({ deviceIdentifier });
    const persisted = tx.displayDevice.create.mock.calls[0][0].data;
    return {
      response,
      persisted,
      record: {
        id: deviceId,
        credentialHash: null,
        credentialVersion: 1,
        credentialIssuedAt: null,
        linkedAt: null,
        linkedByUserId: null,
        displayId: null,
        createdAt: new Date("2026-09-04T12:00:00.000Z"),
        updatedAt: new Date("2026-09-04T12:00:00.000Z"),
        ...persisted,
      },
    };
  }

  it("gera codigo curto, protege os segredos no banco e serializa o dispositivo", async () => {
    const { response, persisted } = await createPendingDisplay();

    expect(response.pairingCode).toMatch(
      /^[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{3}$/,
    );
    expect(response.pairingToken).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(persisted.pairingCodeHash).toMatch(/^[a-f0-9]{64}$/);
    expect(persisted.pairingSecretHash).toMatch(/^[a-f0-9]{64}$/);
    expect(persisted.pairingCodeHash).not.toContain(response.pairingCode);
    expect(persisted.pairingSecretHash).not.toContain(response.pairingToken);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it("cria um Display lógico configurável sem criar ou exigir um dispositivo", async () => {
    const createdAt = new Date("2026-09-16T12:00:00.000Z");
    prisma.display.create.mockResolvedValue({
      id: displayId,
      name: "TV Açougue 01",
      createdAt,
      updatedAt: createdAt,
      storeId: null,
      store: null,
      locationState: null,
      locationCityCode: null,
      locationCityName: null,
      timeZone: null,
      listTransitionSeconds: 15,
      promoTransitionSeconds: 10,
      theme: "DEFAULT",
      footerText: null,
      verticalLayout: false,
      showLogo: true,
      promotionalOnly: false,
      showNews: false,
      configurationRevision: 1,
      contentRevision: 1,
      device: null,
    });

    await expect(
      service.createDisplay({ name: "TV Açougue 01" }),
    ).resolves.toMatchObject({
      id: displayId,
      name: "TV Açougue 01",
      status: "UNLINKED",
      device: null,
      diagnostics: { connectionStatus: "NOT_LINKED" },
    });
    expect(prisma.display.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ name: "TV Açougue 01" }),
        include: { device: { include: { telemetry: true } } },
      }),
    );
    expect(tx.displayDevice.create).not.toHaveBeenCalled();
  });

  it("permite consultar uma solicitacao pendente somente com o segredo da sessao", async () => {
    const { response, record } = await createPendingDisplay();
    prisma.displayDevice.findUnique.mockResolvedValue(record);
    prisma.displayDevice.update.mockResolvedValue(record);

    await expect(
      service.getPairingStatus(deviceIdentifier, response.pairingToken),
    ).resolves.toMatchObject({ status: "PENDING", linked: false });
    await expect(
      service.getPairingStatus(deviceIdentifier, "segredo-incorreto"),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("vincula uma unica vez e entrega uma credencial propria ao Display", async () => {
    const { response, record } = await createPendingDisplay();
    prisma.displayDevice.findUnique.mockResolvedValue(record);
    tx.displayDevice.updateMany.mockResolvedValue({ count: 1 });
    tx.display.findUnique
      .mockResolvedValueOnce({ id: displayId, device: null })
      .mockImplementation(() => ({
        id: displayId,
        name: "TV Padaria",
        createdAt: new Date("2026-09-04T12:00:00.000Z"),
        store: null,
        device: {
          ...record,
          ...tx.displayDevice.updateMany.mock.calls[0][0].data,
          telemetry: null,
        },
      }));

    const linked = await service.linkDisplay(displayId, 10, {
      code: response.pairingCode,
    });

    expect(linked).toMatchObject({ name: "TV Padaria", status: "LINKED" });
    expect(linked).not.toHaveProperty("deviceToken");
    const claimedData = tx.displayDevice.updateMany.mock.calls[0][0].data;
    expect(claimedData.credentialHash).toMatch(/^[a-f0-9]{64}$/);
    expect(claimedData.status).toBe("LINKED");

    const linkedRecord = {
      ...record,
      ...claimedData,
      display: { id: displayId, name: "TV Padaria" },
    };
    prisma.displayDevice.findUnique.mockResolvedValue(linkedRecord);
    prisma.displayDevice.update.mockResolvedValue(linkedRecord);
    const status = await service.getPairingStatus(
      deviceIdentifier,
      response.pairingToken,
    );
    expect(status).toMatchObject({ status: "LINKED", linked: true });
    expect(status.deviceToken).toMatch(/^pdt_display_/);

    prisma.displayDevice.findUnique.mockResolvedValue(linkedRecord);
    await expect(
      service.authenticateDeviceCredential(status.deviceToken),
    ).resolves.toMatchObject({
      type: "display",
      displayId,
      deviceId,
      deviceIdentifier,
    });
  });

  it("rejeita a segunda confirmacao concorrente do mesmo codigo", async () => {
    const { response, record } = await createPendingDisplay();
    prisma.displayDevice.findUnique.mockResolvedValue(record);
    tx.display.findUnique.mockResolvedValue({ id: displayId, device: null });
    tx.displayDevice.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.linkDisplay(displayId, 10, { code: response.pairingCode }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("impede vincular uma segunda TV ao mesmo Display lógico", async () => {
    const { response, record } = await createPendingDisplay();
    prisma.displayDevice.findUnique.mockResolvedValue(record);
    tx.display.findUnique.mockResolvedValue({
      id: displayId,
      device: { id: "already-linked-device" },
    });

    await expect(
      service.linkDisplay(displayId, 10, { code: response.pairingCode }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.displayDevice.updateMany).not.toHaveBeenCalled();
  });

  it("rejeita codigo expirado e codigo de um Display ja vinculado", async () => {
    const { response, record } = await createPendingDisplay();
    prisma.displayDevice.findUnique.mockResolvedValue({
      ...record,
      pairingCodeExpiresAt: new Date("2020-01-01T00:00:00.000Z"),
    });
    await expect(
      service.lookupPairing({ code: response.pairingCode }),
    ).rejects.toBeInstanceOf(GoneException);

    prisma.displayDevice.findUnique.mockResolvedValue({
      ...record,
      status: "LINKED",
    });
    await expect(
      service.lookupPairing({ code: response.pairingCode }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("atualiza a configuracao completa com controle de concorrencia", async () => {
    const configured = {
      id: displayId,
      name: "TV Padaria",
      deviceIdentifier,
      status: "LINKED" as const,
      pairingCodeExpiresAt: null,
      credentialVersion: 1,
      createdAt: new Date("2026-09-04T12:00:00.000Z"),
      updatedAt: new Date("2026-09-04T13:00:00.000Z"),
      linkedAt: new Date("2026-09-04T12:05:00.000Z"),
      lastSeenAt: new Date("2026-09-04T12:59:00.000Z"),
      storeId: 2,
      store: { id: 2, storeName: "Pilar Centro", description: "Centro" },
      locationState: "SP",
      locationCityCode: 3550308,
      locationCityName: "São Paulo",
      listTransitionSeconds: 20,
      promoTransitionSeconds: 8,
      theme: "BAKERY" as const,
      footerText: "Ofertas válidas enquanto durarem os estoques.",
      verticalLayout: false,
      showLogo: true,
      promotionalOnly: false,
      showNews: true,
      configurationRevision: 2,
      unlinkedAt: null,
    };
    prisma.display.updateMany.mockResolvedValue({ count: 1 });
    prisma.display.findUnique.mockResolvedValue(configured);
    prisma.store.findUnique.mockResolvedValue({ id: 2 });

    const result = await service.updateConfiguration(displayId, {
      name: configured.name,
      storeId: configured.storeId,
      locationState: configured.locationState,
      locationCityCode: configured.locationCityCode,
      locationCityName: configured.locationCityName,
      listTransitionSeconds: configured.listTransitionSeconds,
      promoTransitionSeconds: configured.promoTransitionSeconds,
      theme: configured.theme,
      footerText: configured.footerText,
      verticalLayout: configured.verticalLayout,
      showLogo: configured.showLogo,
      promotionalOnly: configured.promotionalOnly,
      showNews: configured.showNews,
      expectedConfigurationRevision: 1,
    });

    expect(prisma.display.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: displayId, configurationRevision: 1 },
        data: expect.objectContaining({
          locationState: "SP",
          locationCityCode: 3550308,
          storeId: 2,
          theme: "BAKERY",
          configurationRevision: { increment: 1 },
        }),
      }),
    );
    expect(result.configuration).toMatchObject({
      storeId: 2,
      store: { id: 2, name: "Pilar Centro" },
      locationState: "SP",
      locationCityName: "São Paulo",
      listTransitionSeconds: 20,
      showNews: true,
    });
  });

  it("rejeita localizacao parcial", async () => {
    await expect(
      service.updateConfiguration(displayId, {
        name: "TV Padaria",
        locationState: "SP",
        locationCityCode: null,
        locationCityName: null,
        listTransitionSeconds: 15,
        promoTransitionSeconds: 10,
        theme: "DEFAULT",
        footerText: null,
        verticalLayout: false,
        showLogo: true,
        promotionalOnly: false,
        showNews: false,
        expectedConfigurationRevision: 1,
      }),
    ).rejects.toThrow("Estado, codigo IBGE e nome da cidade");
    expect(prisma.display.updateMany).not.toHaveBeenCalled();
  });

  it("rejeita uma loja inexistente", async () => {
    prisma.store.findUnique.mockResolvedValue(null);

    await expect(
      service.updateConfiguration(displayId, {
        name: "TV Padaria",
        storeId: 999,
        locationState: null,
        locationCityCode: null,
        locationCityName: null,
        listTransitionSeconds: 15,
        promoTransitionSeconds: 10,
        theme: "DEFAULT",
        footerText: null,
        verticalLayout: false,
        showLogo: true,
        promotionalOnly: false,
        showNews: false,
        expectedConfigurationRevision: 1,
      }),
    ).rejects.toThrow("A loja selecionada nao existe");

    expect(prisma.display.updateMany).not.toHaveBeenCalled();
  });

  it("não permite limpar a localização enquanto houver playlists associadas", async () => {
    prisma.displayMediaPlaylistAssignment.count.mockResolvedValue(1);

    await expect(
      service.updateConfiguration(displayId, {
        name: "TV Padaria",
        storeId: null,
        locationState: null,
        locationCityCode: null,
        locationCityName: null,
        listTransitionSeconds: 15,
        promoTransitionSeconds: 10,
        theme: "DEFAULT",
        footerText: null,
        verticalLayout: false,
        showLogo: true,
        promotionalOnly: false,
        showNews: false,
        expectedConfigurationRevision: 1,
      }),
    ).rejects.toThrow("Remova as playlists associadas");
  });

  it("entrega a configuracao ao Display autenticado e atualiza o ultimo acesso", async () => {
    const updatedAt = new Date("2026-09-04T14:00:00.000Z");
    tx.displayDevice.updateMany.mockResolvedValue({ count: 1 });
    tx.display.findUnique.mockResolvedValue({
      id: displayId,
      name: "TV Padaria",
      status: "LINKED",
      configurationRevision: 4,
      contentRevision: 7,
      updatedAt,
      storeId: 2,
      store: { id: 2, storeName: "Pilar Centro", description: "Centro" },
      locationState: "SP",
      locationCityCode: 3550308,
      locationCityName: "São Paulo",
      timeZone: "America/Sao_Paulo",
      listTransitionSeconds: 20,
      promoTransitionSeconds: 8,
      theme: "BAKERY",
      footerText: "Ofertas válidas enquanto durarem os estoques.",
      verticalLayout: false,
      showLogo: true,
      promotionalOnly: false,
      showNews: true,
    });

    const result = await service.getDeviceConfiguration({
      type: "display",
      displayId,
      deviceId,
      deviceIdentifier,
      credentialVersion: 1,
    });

    expect(tx.displayDevice.updateMany).toHaveBeenCalledWith({
      where: {
        id: deviceId,
        displayId,
        status: "LINKED",
        credentialVersion: 1,
      },
      data: { lastSeenAt: expect.any(Date) },
    });
    expect(result).toEqual({
      displayId,
      name: "TV Padaria",
      configurationRevision: 4,
      contentRevision: 7,
      serverTime: expect.any(Date),
      updatedAt,
      configuration: {
        storeId: 2,
        store: { id: 2, name: "Pilar Centro" },
        locationState: "SP",
        locationCityCode: 3550308,
        locationCityName: "São Paulo",
        timeZone: "America/Sao_Paulo",
        listTransitionSeconds: 20,
        promoTransitionSeconds: 8,
        theme: "BAKERY",
        footerText: "Ofertas válidas enquanto durarem os estoques.",
        verticalLayout: false,
        showLogo: true,
        promotionalOnly: false,
        showNews: true,
      },
    });
  });

  it("rejeita a consulta de configuracao se a credencial foi revogada", async () => {
    tx.displayDevice.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.getDeviceConfiguration({
        type: "display",
        displayId,
        deviceId,
        deviceIdentifier,
        credentialVersion: 1,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(tx.display.findUnique).not.toHaveBeenCalled();
  });

  it("desvincula sem apagar o registro e invalida a credencial atual", async () => {
    const unlinkedRecord = {
      id: displayId,
      name: "TV Padaria",
      deviceIdentifier,
      status: "UNLINKED" as const,
      pairingCodeExpiresAt: null,
      credentialVersion: 2,
      createdAt: new Date("2026-09-04T12:00:00.000Z"),
      updatedAt: new Date("2026-09-04T13:00:00.000Z"),
      linkedAt: new Date("2026-09-04T12:05:00.000Z"),
      lastSeenAt: new Date("2026-09-04T12:59:00.000Z"),
      locationState: null,
      locationCityCode: null,
      locationCityName: null,
      listTransitionSeconds: 15,
      promoTransitionSeconds: 10,
      theme: "DEFAULT" as const,
      footerText: null,
      verticalLayout: false,
      showLogo: true,
      promotionalOnly: false,
      showNews: false,
      configurationRevision: 2,
      unlinkedAt: new Date("2026-09-04T13:00:00.000Z"),
    };
    prisma.display.findUnique
      .mockResolvedValueOnce({
        id: displayId,
        device: { id: deviceId, credentialVersion: 1 },
      })
      .mockResolvedValueOnce({ ...unlinkedRecord, device: null, store: null });
    prisma.displayDevice.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.unlinkDisplay(displayId, 10, {
      expectedCredentialVersion: 1,
    });

    expect(prisma.displayDevice.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: deviceId,
          displayId,
          status: "LINKED",
          credentialVersion: 1,
        },
        data: expect.objectContaining({
          status: "UNLINKED",
          credentialHash: null,
          credentialVersion: { increment: 1 },
          unlinkedByUserId: 10,
        }),
      }),
    );
    expect(result).toMatchObject({
      id: displayId,
      name: "TV Padaria",
      status: "UNLINKED",
      credentialVersion: null,
      configuration: {
        listTransitionSeconds: 15,
        theme: "DEFAULT",
        showLogo: true,
      },
    });
    expect(prisma.display.updateMany).not.toHaveBeenCalled();
    expect(tx.displayMediaPlaylistAssignment.deleteMany).not.toHaveBeenCalled();
    expect(
      tx.displayProductListingAssignment.deleteMany,
    ).not.toHaveBeenCalled();
  });

  it("exclui o Display e somente suas relações exclusivas em uma transação", async () => {
    tx.display.findUnique.mockResolvedValue({
      id: displayId,
      name: "TV Padaria",
    });
    tx.displayDevice.deleteMany.mockResolvedValue({ count: 1 });
    tx.displayMediaPlaylistAssignment.deleteMany.mockResolvedValue({
      count: 3,
    });
    tx.displayProductListingAssignment.deleteMany.mockResolvedValue({
      count: 2,
    });
    tx.display.deleteMany.mockResolvedValue({ count: 1 });

    await expect(service.deleteDisplay(displayId)).resolves.toEqual({
      id: displayId,
      name: "TV Padaria",
      deleted: true,
      removed: {
        removedDevices: 1,
        playlistAssignments: 3,
        productListingAssignments: 2,
      },
    });

    expect(tx.displayDevice.deleteMany).toHaveBeenCalledWith({
      where: { displayId },
    });
    expect(tx.displayMediaPlaylistAssignment.deleteMany).toHaveBeenCalledWith({
      where: { displayId },
    });
    expect(tx.displayProductListingAssignment.deleteMany).toHaveBeenCalledWith({
      where: { displayId },
    });
    expect(tx.display.deleteMany).toHaveBeenCalledWith({
      where: { id: displayId },
    });
    expect(tx).not.toHaveProperty("displayMediaPlaylist.deleteMany");
    expect(tx).not.toHaveProperty("displayProductListing.deleteMany");
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("permite excluir um Display já desvinculado", async () => {
    tx.display.findUnique.mockResolvedValue({
      id: displayId,
      name: "TV antiga",
    });
    tx.display.deleteMany.mockResolvedValue({ count: 1 });

    await expect(service.deleteDisplay(displayId)).resolves.toMatchObject({
      id: displayId,
      deleted: true,
    });
  });

  it("não alcança a exclusão do Display quando uma dependência falha", async () => {
    tx.display.findUnique.mockResolvedValue({ id: displayId, name: null });
    tx.displayMediaPlaylistAssignment.deleteMany.mockRejectedValue(
      new Error("falha simulada"),
    );

    await expect(service.deleteDisplay(displayId)).rejects.toThrow(
      "falha simulada",
    );
    expect(tx.display.deleteMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("rejeita imediatamente o token antigo quando o Display não existe mais", async () => {
    prisma.displayDevice.findUnique.mockResolvedValue(null);

    await expect(
      service.authenticateDeviceCredential("pdt_display_token-antigo"),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("salva somente o estado mais recente da telemetria no heartbeat", async () => {
    tx.displayDevice.updateMany.mockResolvedValue({ count: 1 });
    tx.displayTelemetry.upsert.mockResolvedValue({ deviceId });

    const result = await service.heartbeat(
      {
        type: "display",
        displayId,
        deviceId,
        deviceIdentifier,
        credentialVersion: 1,
      },
      {
        device: {
          manufacturer: "Google",
          model: "ADT-3",
          androidVersion: "14",
        },
        application: { version: "0.1.0", build: "1" },
        screen: {
          widthPixels: 1920,
          heightPixels: 1080,
          resolution: "1920x1080",
          orientation: "LANDSCAPE",
        },
        storage: {
          totalBytes: 32_000_000_000,
          availableBytes: 12_000_000_000,
          usedBytes: 20_000_000_000,
          appBytes: 6_000_000_000,
          imagesBytes: 400_000_000,
          videosBytes: 5_500_000_000,
          temporaryBytes: 100_000_000,
        },
        memory: {
          totalBytes: 2_000_000_000,
          availableBytes: 900_000_000,
          lowMemory: false,
        },
        lastConfigurationSyncAt: "2026-09-04T12:59:30.000Z",
        lastError: {
          code: "heartbeat_network_unavailable",
          message: "Falha anterior de rede.",
          occurredAt: "2026-09-04T12:58:00.000Z",
        },
        content: {
          configuredRevision: 9,
          activeRevision: 8,
          lastSuccessfulSyncAt: "2026-09-04T12:57:00.000Z",
          associatedPlaylistCount: 3,
          localPlaylistCount: 2,
          activePlaylistIds: ["3b7e4a4f-3691-479e-8799-45276bf89d85"],
          nextScheduleChangeAt: "2026-09-07T01:00:00.000Z",
          timeZone: "America/Sao_Paulo",
          observedAt: "2026-09-04T12:59:59.000Z",
          serverClockOffsetMs: 1200,
          pendingDownloadCount: 1,
          pendingDownloadBytes: 250_000,
          insufficientStorage: false,
          storageError: null,
          lastDownloadError: null,
          localImageCount: 4,
          localVideoCount: 2,
          localMediaBytes: 5_900_000_000,
          products: {
            configuredRevision: "a".repeat(64),
            activeRevision: "b".repeat(64),
            storedListingCount: 2,
            productCount: 37,
            imageCount: 29,
            imageBytes: 48_000_000,
            pendingImageDownloads: 3,
            pendingImageBytes: 6_000_000,
            lastSuccessfulSyncAt: "2026-09-04T12:56:00.000Z",
            lastError: {
              code: "product_image_download_failed",
              message: "Uma imagem ficou pendente.",
              occurredAt: "2026-09-04T12:58:30.000Z",
            },
          },
        },
        player: {
          state: "PLAYING",
          current: {
            playlistId: "9c51af5d-5874-4c30-890d-c2a0619b25d4",
            playlistTitle: "Ofertas da semana",
            mediaId: "7ba60ae8-6d76-42cb-b31f-dd0413529c5c",
            mediaName: "abertura.mp4",
            mediaType: "VIDEO",
            occurredAt: "2026-09-04T12:59:50.000Z",
          },
          products: null,
          lastSuccessfulItem: {
            playlistId: "9c51af5d-5874-4c30-890d-c2a0619b25d4",
            playlistTitle: "Ofertas da semana",
            mediaId: "ed0e30df-70a4-41f0-9414-39e3f6f696f9",
            mediaName: "entrada.png",
            mediaType: "IMAGE",
            occurredAt: "2026-09-04T12:59:45.000Z",
          },
          lastError: null,
        },
        updater: {
          available: true,
          availableVersion: "0.2.0",
          availableBuild: 2,
          state: "READY",
          lastError: null,
        },
      },
    );

    expect(result).toMatchObject({
      status: "ok",
      lastSeenAt: expect.any(Date),
      lastHeartbeatAt: expect.any(Date),
    });
    expect(tx.displayTelemetry.upsert).toHaveBeenCalledWith({
      where: { deviceId },
      create: expect.objectContaining({
        deviceId,
        manufacturer: "Google",
        appVersion: "0.1.0",
        storageTotalBytes: 32_000_000_000n,
        lastHeartbeatAt: expect.any(Date),
      }),
      update: expect.objectContaining({
        screenResolution: "1920x1080",
        memoryAvailableBytes: 900_000_000n,
        lastErrorCode: "heartbeat_network_unavailable",
        configuredContentRevision: 9,
        activeContentRevision: 8,
        activePlaylistIds: ["3b7e4a4f-3691-479e-8799-45276bf89d85"],
        pendingDownloadBytes: 250_000n,
        localMediaBytes: 5_900_000_000n,
        configuredProductsRevision: "a".repeat(64),
        activeProductsRevision: "b".repeat(64),
        localProductListingCount: 2,
        localProductCount: 37,
        localProductImageCount: 29,
        localProductImageBytes: 48_000_000n,
        pendingProductImageCount: 3,
        pendingProductImageBytes: 6_000_000n,
        lastProductSyncAt: expect.any(Date),
        lastProductErrorCode: "product_image_download_failed",
        lastProductErrorMessage: "Uma imagem ficou pendente.",
        lastProductErrorAt: expect.any(Date),
        playerState: "PLAYING",
        currentPlaylistTitle: "Ofertas da semana",
        currentMediaName: "abertura.mp4",
        currentMediaType: "VIDEO",
        currentItemStartedAt: expect.any(Date),
        currentProductListingId: null,
        currentProductIds: [],
        lastPlayedMediaName: "entrada.png",
        lastPlayedAt: expect.any(Date),
        updateAvailable: true,
        availableAppVersion: "0.2.0",
        availableAppBuild: 2,
        updaterState: "READY",
        updaterLastError: null,
        receivedAt: expect.any(Date),
      }),
    });
  });

  it("persiste somente os identificadores da página de produtos atual", async () => {
    tx.displayDevice.updateMany.mockResolvedValue({ count: 1 });
    tx.displayTelemetry.upsert.mockResolvedValue({ deviceId });
    const listingId = "83ca65dd-672f-4ac0-853e-06bc46c68f28";

    await service.heartbeat(
      {
        type: "display",
        displayId,
        deviceId,
        deviceIdentifier,
        credentialVersion: 1,
      },
      {
        player: {
          state: "IDLE_NO_SCHEDULE",
          current: null,
          products: {
            listingId,
            listingDescription: "Ofertas Açougue",
            page: 2,
            totalPages: 3,
            productIds: [8, 9, 10, 11, 12, 13, 14],
            highlightedProductId: 10,
            occurredAt: "2026-09-04T12:59:50.000Z",
          },
          lastSuccessfulItem: null,
          lastError: null,
        },
      },
    );

    expect(tx.displayTelemetry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          currentPlaylistId: null,
          currentMediaId: null,
          currentProductListingId: listingId,
          currentProductListingTitle: "Ofertas Açougue",
          currentProductPage: 2,
          currentProductTotalPages: 3,
          currentProductIds: [8, 9, 10, 11, 12, 13, 14],
          currentHighlightProductId: 10,
          currentProductPageStartedAt: expect.any(Date),
        }),
      }),
    );
  });

  it("calcula online e saude do armazenamento a partir da telemetria mais recente", async () => {
    prisma.display.findMany.mockResolvedValue([
      {
        id: displayId,
        name: "TV Padaria",
        createdAt: new Date("2026-09-04T12:00:00.000Z"),
        store: null,
        device: {
          id: deviceId,
          deviceIdentifier,
          credentialVersion: 1,
          linkedAt: new Date("2026-09-04T12:05:00.000Z"),
          lastSeenAt: new Date(),
          telemetry: {
            lastHeartbeatAt: new Date(),
            receivedAt: new Date(),
            appVersion: "0.1.0",
            appBuild: "1",
            storageTotalBytes: 10_000n,
            storageAvailableBytes: 500n,
            storageUsedBytes: 9_500n,
          },
        },
      },
    ]);

    const [display] = await service.listDisplays();

    expect(display.diagnostics).toMatchObject({
      connectionStatus: "ONLINE",
      online: true,
      appVersion: "0.1.0",
      appBuild: "1",
      storageFreePercentage: 5,
      storageHealth: "CRITICAL",
    });
  });

  it("mantém diagnóstico de produtos em erro até o reparo concluir", () => {
    const diagnostics = (service as any).toDiagnostics("LINKED", 9, {
      configuredProductsRevision: "a".repeat(64),
      activeProductsRevision: "a".repeat(64),
      lastProductErrorCode: "product_image_download_failed",
      lastProductErrorMessage: "Imagem ausente.",
      lastProductErrorAt: new Date("2026-09-04T12:58:30.000Z"),
    });

    expect(diagnostics.products).toMatchObject({
      configuredRevision: "a".repeat(64),
      activeRevision: "a".repeat(64),
      status: "ERROR",
      lastError: { code: "product_image_download_failed" },
    });
  });

  it("expõe o estado mais recente do updater no diagnóstico", () => {
    const diagnostics = (service as any).toDiagnostics("LINKED", 9, {
      appVersion: "1.0.0",
      appBuild: "10",
      updateAvailable: true,
      availableAppVersion: "1.1.0",
      availableAppBuild: 11,
      updaterState: "DOWNLOADING",
      updaterLastError: null,
    });

    expect(diagnostics.application).toMatchObject({
      version: "1.0.0",
      build: "10",
      updater: {
        updateAvailable: true,
        availableVersion: "1.1.0",
        availableBuild: 11,
        state: "DOWNLOADING",
        lastError: null,
      },
    });
  });

  it.each([
    [1_500n, 15, "ATTENTION"],
    [1_501n, 15, "HEALTHY"],
  ])(
    "classifica o limite de armazenamento livre sem arredondar a decisao (%s bytes)",
    async (availableBytes, displayedPercentage, expectedHealth) => {
      prisma.display.findMany.mockResolvedValue([
        {
          id: displayId,
          name: "TV Padaria",
          createdAt: new Date("2026-09-04T12:00:00.000Z"),
          store: null,
          device: {
            id: deviceId,
            deviceIdentifier,
            credentialVersion: 1,
            linkedAt: new Date("2026-09-04T12:05:00.000Z"),
            lastSeenAt: new Date(),
            telemetry: {
              lastHeartbeatAt: new Date(),
              receivedAt: new Date(),
              storageTotalBytes: 10_000n,
              storageAvailableBytes: availableBytes,
              storageUsedBytes: 10_000n - availableBytes,
            },
          },
        },
      ]);

      const [display] = await service.listDisplays();

      expect(display.diagnostics.storageFreePercentage).toBe(
        displayedPercentage,
      );
      expect(display.diagnostics.storageHealth).toBe(expectedHealth);
    },
  );

  it("rejeita heartbeat se o vinculo for invalidado depois da autenticacao", async () => {
    tx.displayDevice.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.heartbeat({
        type: "display",
        displayId,
        deviceId,
        deviceIdentifier,
        credentialVersion: 1,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(tx.displayDevice.updateMany).toHaveBeenCalledWith({
      where: {
        id: deviceId,
        displayId,
        status: "LINKED",
        credentialVersion: 1,
      },
      data: { lastSeenAt: expect.any(Date) },
    });
    expect(tx.displayTelemetry.upsert).not.toHaveBeenCalled();
  });
});
