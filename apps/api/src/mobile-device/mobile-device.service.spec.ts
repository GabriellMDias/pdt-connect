import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { MobileDeviceService } from "./mobile-device.service";

const bcryptHash = "$2b$10$123456789012345678901uLOaW9GglT2zDqjXJkcJAD7Q9iFvui";

describe("MobileDeviceService", () => {
  let service: MobileDeviceService;
  let prisma: any;
  let tx: any;
  let jwt: any;
  let pg: any;

  const activeDevice = {
    id: "5fc7244a-a902-4b44-86bd-74548841db9b",
    installationId: "118fcaf8-49ab-451e-9a3f-af38f35ae24e",
    name: "Coletor",
    platform: "android",
    appVersion: "1.2.0",
    deviceModel: null,
    status: "ACTIVE",
    provisionedByUserId: 10,
    createdAt: new Date("2026-07-14T10:00:00.000Z"),
    updatedAt: new Date("2026-07-14T10:00:00.000Z"),
    lastSeenAt: null,
    lastSyncAt: null,
    revokedAt: null,
    tokenVersion: 1,
    authorizationRevision: 1,
    registrationKeyHash: null,
    registrationSource: "user",
  };

  beforeEach(() => {
    tx = {
      mobileDevice: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      mobileDeviceStore: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
      mobileDeviceRefreshToken: {
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      mobileDeviceAuditEvent: { create: jest.fn() },
    };
    prisma = {
      store: { findMany: jest.fn() },
      userPermission: { findMany: jest.fn() },
      user: { findMany: jest.fn(), findUnique: jest.fn() },
      mobileDevice: {
        findUnique: jest.fn(),
        update: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
      },
      mobileDeviceRefreshToken: { findUnique: jest.fn(), update: jest.fn() },
      mobileDeviceAuditEvent: { create: jest.fn() },
      $transaction: jest.fn(async (scope: (client: any) => unknown) =>
        scope(tx),
      ),
    };
    jwt = { signAsync: jest.fn().mockResolvedValue("device-access-token") };
    pg = { query: jest.fn().mockResolvedValue({ rows: [] }) };
    const config = {
      get: jest.fn((key: string) =>
        key === "MOBILE_DEVICE_AUTH_SECRET"
          ? "auth-secret-for-tests"
          : undefined,
      ),
    };
    service = new MobileDeviceService(prisma, pg, jwt, config as any);
  });

  it("nega provisionamento sem a permissao por loja", async () => {
    prisma.store.findMany.mockResolvedValue([{ id: 1 }]);
    prisma.userPermission.findMany.mockResolvedValue([]);

    await expect(
      service.provision(
        { id: 10 },
        {
          installationId: activeDevice.installationId,
          deviceName: "Coletor 1",
          platform: "android",
          storeIds: [1],
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("administrador provisiona e o servidor persiste somente o hash do refresh token", async () => {
    prisma.store.findMany.mockResolvedValue([{ id: 1 }]);
    tx.mobileDevice.findUnique.mockResolvedValue(null);
    tx.mobileDevice.create.mockResolvedValue(activeDevice);
    tx.mobileDeviceRefreshToken.create.mockResolvedValue({ id: "token-id" });

    const response = await service.provision(
      { id: 0 },
      {
        installationId: activeDevice.installationId,
        deviceName: "Coletor 1",
        platform: "android",
        storeIds: [1],
      },
    );

    expect(response.deviceRefreshToken).toMatch(/^pdt_device_/);
    expect(response.deviceVerifierKey).not.toBe(response.deviceRefreshToken);
    const persistedToken =
      tx.mobileDeviceRefreshToken.create.mock.calls[0][0].data;
    expect(persistedToken.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(persistedToken.tokenHash).not.toContain(response.deviceRefreshToken);
    expect(tx.mobileDeviceStore.createMany).toHaveBeenCalledWith({
      data: [{ deviceId: activeDevice.id, storeId: 1 }],
    });
  });

  it("registra automaticamente a primeira instalacao sem usuario e persiste apenas hashes", async () => {
    prisma.mobileDevice.findUnique.mockResolvedValue(null);
    prisma.store.findMany.mockResolvedValue([{ id: 1 }]);
    tx.mobileDevice.findUnique.mockResolvedValue(null);
    tx.mobileDevice.create.mockResolvedValue({
      ...activeDevice,
      provisionedByUserId: null,
      registrationSource: "automatic",
    });

    const response = await service.register({
      installationId: activeDevice.installationId,
      deviceName: "Coletor limpo",
      platform: "android",
      appVersion: "2.5.1",
      deviceModel: "Galaxy A15",
      registrationKey: Buffer.alloc(32, 7).toString("base64"),
      storeIds: [],
    });

    expect(response.deviceId).toBe(activeDevice.id);
    expect(response.deviceRefreshToken).toMatch(/^pdt_device_/);
    expect(tx.mobileDevice.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        installationId: activeDevice.installationId,
        provisionedByUserId: null,
        registrationSource: "automatic",
        registrationKeyHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        name: "Coletor limpo",
        deviceModel: "Galaxy A15",
      }),
    });
    const persistedToken =
      tx.mobileDeviceRefreshToken.create.mock.calls[0][0].data;
    expect(persistedToken.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(tx.mobileDevice.create.mock.calls)).not.toContain(
      response.deviceRefreshToken,
    );
  });

  it("reutiliza installationId e binding validos sem criar outro dispositivo", async () => {
    const registrationKey = Buffer.alloc(32, 9);
    const registrationKeyHash = (service as any).hashRegistrationKey(
      registrationKey,
    );
    const existing = {
      ...activeDevice,
      registrationKeyHash,
      registrationSource: "automatic",
      stores: [{ storeId: 1 }],
    };
    prisma.mobileDevice.findUnique.mockResolvedValue(existing);
    tx.mobileDevice.findUnique.mockResolvedValue(existing);
    tx.mobileDevice.update.mockResolvedValue({
      ...existing,
      tokenVersion: 2,
    });

    const response = await service.register({
      installationId: activeDevice.installationId,
      deviceName: "Mesmo coletor",
      platform: "android",
      appVersion: "2.5.1",
      registrationKey: registrationKey.toString("base64"),
      storeIds: [],
    });

    expect(response.deviceId).toBe(activeDevice.id);
    expect(tx.mobileDevice.create).not.toHaveBeenCalled();
    expect(tx.mobileDevice.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: activeDevice.id } }),
    );
    expect(
      tx.mobileDevice.update.mock.calls[0][0].data,
    ).not.toHaveProperty("name");
    expect(tx.mobileDeviceRefreshToken.updateMany).toHaveBeenCalledWith({
      where: { deviceId: activeDevice.id, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it("recupera corrida P2002 e mantem um unico dispositivo por installationId", async () => {
    const registrationKey = Buffer.alloc(32, 11);
    const registrationKeyHash = (service as any).hashRegistrationKey(
      registrationKey,
    );
    const existing = {
      ...activeDevice,
      registrationKeyHash,
      registrationSource: "automatic",
      stores: [{ storeId: 1 }],
    };
    prisma.mobileDevice.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existing);
    prisma.store.findMany.mockResolvedValue([{ id: 1 }]);
    prisma.$transaction
      .mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError("installationId duplicado", {
          code: "P2002",
          clientVersion: "7.3.0",
        }),
      )
      .mockImplementationOnce(async (scope: (client: any) => unknown) =>
        scope(tx),
      );
    tx.mobileDevice.findUnique.mockResolvedValue(existing);
    tx.mobileDevice.update.mockResolvedValue(existing);

    const response = await service.register({
      installationId: activeDevice.installationId,
      deviceName: "Mesmo coletor concorrente",
      platform: "android",
      appVersion: "2.5.1",
      registrationKey: registrationKey.toString("base64"),
      storeIds: [],
    });

    expect(response.deviceId).toBe(activeDevice.id);
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(tx.mobileDevice.create).not.toHaveBeenCalled();
    expect(tx.mobileDevice.update).toHaveBeenCalledTimes(1);
  });

  it("dispositivo autenticado atualiza somente o proprio nome", async () => {
    tx.mobileDevice.findUnique.mockResolvedValue({
      id: activeDevice.id,
      name: activeDevice.name,
      updatedAt: activeDevice.updatedAt,
    });
    tx.mobileDevice.update.mockResolvedValue({
      name: "Coletor da expedição",
      updatedAt: new Date("2026-07-28T12:00:00.000Z"),
    });

    const response = await service.updateOwnMetadata(
      {
        type: "device",
        deviceId: activeDevice.id,
        installationId: activeDevice.installationId,
        tokenVersion: 1,
        authorizationRevision: 1,
        scopes: ["mobile:sync", "mobile:bootstrap", "mobile:upload"],
        storeIds: [1],
      },
      {
        name: "  Coletor da expedição  ",
        deviceId: "outro-dispositivo",
        storeIds: [999],
      } as any,
    );

    expect(tx.mobileDevice.findUnique).toHaveBeenCalledWith({
      where: { id: activeDevice.id },
      select: { id: true, name: true, updatedAt: true },
    });
    expect(tx.mobileDevice.update).toHaveBeenCalledWith({
      where: { id: activeDevice.id },
      data: { name: "Coletor da expedição" },
      select: { name: true, updatedAt: true },
    });
    expect(tx.mobileDeviceAuditEvent.create).toHaveBeenCalledWith({
      data: {
        deviceId: activeDevice.id,
        eventType: "device_name_updated",
        details: {
          previousName: activeDevice.name,
          name: "Coletor da expedição",
        },
      },
    });
    expect(tx.mobileDeviceStore.deleteMany).not.toHaveBeenCalled();
    expect(tx.mobileDeviceStore.createMany).not.toHaveBeenCalled();
    expect(tx.mobileDeviceRefreshToken.create).not.toHaveBeenCalled();
    expect(tx.mobileDeviceRefreshToken.updateMany).not.toHaveBeenCalled();
    expect(response).toEqual({
      name: "Coletor da expedição",
      updatedAt: "2026-07-28T12:00:00.000Z",
      changed: true,
    });
    expect(Object.keys(response).sort()).toEqual([
      "changed",
      "name",
      "updatedAt",
    ]);
  });

  it("nao altera nem audita o nome quando o valor ja esta atualizado", async () => {
    tx.mobileDevice.findUnique.mockResolvedValue({
      id: activeDevice.id,
      name: activeDevice.name,
      updatedAt: activeDevice.updatedAt,
    });

    const response = await service.updateOwnMetadata(
      {
        type: "device",
        deviceId: activeDevice.id,
        installationId: activeDevice.installationId,
        tokenVersion: 1,
        authorizationRevision: 1,
        scopes: ["mobile:sync", "mobile:bootstrap", "mobile:upload"],
        storeIds: [1],
      },
      { name: activeDevice.name },
    );

    expect(tx.mobileDevice.update).not.toHaveBeenCalled();
    expect(tx.mobileDeviceAuditEvent.create).not.toHaveBeenCalled();
    expect(response).toEqual({
      name: activeDevice.name,
      updatedAt: activeDevice.updatedAt.toISOString(),
      changed: false,
    });
  });

  it.each(["REVOKED", "BLOCKED"])(
    "nao recria installationId de dispositivo %s",
    async (status) => {
      prisma.mobileDevice.findUnique.mockResolvedValue({
        ...activeDevice,
        status,
        stores: [{ storeId: 1 }],
      });

      await expect(
        service.register({
          installationId: activeDevice.installationId,
          deviceName: "Coletor bloqueado",
          platform: "android",
          appVersion: "2.5.1",
          registrationKey: Buffer.alloc(32, 1).toString("base64"),
          storeIds: [],
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.mobileDeviceAuditEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          deviceId: activeDevice.id,
          eventType: "automatic_registration_rejected",
        }),
      });
    },
  );

  it("emite access token curto e rotaciona o refresh token atomicamente", async () => {
    prisma.mobileDeviceRefreshToken.findUnique.mockResolvedValue({
      id: "old-token",
      deviceId: activeDevice.id,
      familyId: "0e12bb3c-25f3-4c35-8ac9-30485fb7d82c",
      expiresAt: new Date(Date.now() + 60_000),
      rotatedAt: null,
      revokedAt: null,
      reusedAt: null,
      device: activeDevice,
    });
    tx.mobileDeviceRefreshToken.updateMany.mockResolvedValue({ count: 1 });
    tx.mobileDeviceRefreshToken.create.mockResolvedValue({ id: "new-token" });
    tx.mobileDevice.update.mockResolvedValue(activeDevice);

    const response = await service.rotateToken("pdt_device_old");

    expect(response.deviceAccessToken).toBe("device-access-token");
    expect(response.deviceRefreshToken).toMatch(/^pdt_device_/);
    expect(response.deviceRefreshToken).not.toBe("pdt_device_old");
    expect(tx.mobileDeviceRefreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { rotatedAt: expect.any(Date) } }),
    );
    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ typ: "device", deviceId: activeDevice.id }),
      { expiresIn: 900 },
    );
  });

  it.each(["REVOKED", "BLOCKED"])(
    "nega token para dispositivo %s",
    async (status) => {
      prisma.mobileDeviceRefreshToken.findUnique.mockResolvedValue({
        id: "old-token",
        deviceId: activeDevice.id,
        familyId: "0e12bb3c-25f3-4c35-8ac9-30485fb7d82c",
        expiresAt: new Date(Date.now() + 60_000),
        rotatedAt: null,
        revokedAt: null,
        reusedAt: null,
        device: { ...activeDevice, status },
      });

      await expect(
        service.rotateToken("pdt_device_old"),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    },
  );

  it("trata refresh encerrado de dispositivo ativo como reemissão, sem bloquear", async () => {
    prisma.mobileDeviceRefreshToken.findUnique.mockResolvedValue({
      id: "admin-revoked-token",
      deviceId: activeDevice.id,
      familyId: "0e12bb3c-25f3-4c35-8ac9-30485fb7d82c",
      expiresAt: new Date(Date.now() + 60_000),
      rotatedAt: null,
      revokedAt: new Date(),
      reusedAt: null,
      device: activeDevice,
    });

    const error = await service
      .rotateToken("pdt_device_admin_revoked")
      .catch((cause) => cause);

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(error.getResponse()).toEqual(
      expect.objectContaining({ code: "device_refresh_invalid" }),
    );
    expect(tx.mobileDevice.update).not.toHaveBeenCalled();
    expect(tx.mobileDeviceRefreshToken.updateMany).not.toHaveBeenCalled();
  });

  it("detecta reutilizacao e invalida toda a familia de refresh tokens", async () => {
    prisma.mobileDeviceRefreshToken.findUnique.mockResolvedValue({
      id: "old-token",
      deviceId: activeDevice.id,
      familyId: "0e12bb3c-25f3-4c35-8ac9-30485fb7d82c",
      expiresAt: new Date(Date.now() + 60_000),
      rotatedAt: new Date(),
      revokedAt: null,
      reusedAt: null,
      device: activeDevice,
    });

    await expect(
      service.rotateToken("pdt_device_reused"),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(tx.mobileDeviceRefreshToken.updateMany).toHaveBeenCalledWith({
      where: { familyId: "0e12bb3c-25f3-4c35-8ac9-30485fb7d82c" },
      data: { revokedAt: expect.any(Date) },
    });
    expect(tx.mobileDevice.update).toHaveBeenCalledWith({
      where: { id: activeDevice.id },
      data: {
        status: "BLOCKED",
        revokedAt: expect.any(Date),
        tokenVersion: { increment: 1 },
        authorizationRevision: { increment: 1 },
      },
    });
  });

  it("gera bootstrap completo sem expor o bcrypt original e respeita loja", async () => {
    prisma.mobileDevice.findUnique.mockResolvedValue({
      ...activeDevice,
      stores: [
        {
          storeId: 1,
          store: {
            id: 1,
            description: "Loja 1",
            storeName: "Loja 1",
            cnpj: null,
            activeStatus: true,
          },
        },
      ],
    });
    prisma.user.findMany.mockResolvedValue([
      {
        id: 10,
        email: "operador@teste.com",
        name: "Operador",
        password: bcryptHash,
        activeStatus: true,
        mobileEnabled: true,
        credentialVersion: 2,
        credentialUpdatedAt: new Date("2026-07-14T11:00:00.000Z"),
        codigoUsuarioVrMaster: 501,
        UserPermission: [
          {
            storeId: 1,
            permission: {
              code: "ruptura:atualizar-prateleira",
              useStorePermission: true,
            },
          },
        ],
      },
    ]);
    pg.query.mockResolvedValue({ rows: [{ id: 501, login: "OPERADOR" }] });

    const full = await service.buildBootstrap({
      type: "device",
      deviceId: activeDevice.id,
      installationId: activeDevice.installationId,
      tokenVersion: 1,
      authorizationRevision: 1,
      scopes: ["mobile:sync", "mobile:bootstrap", "mobile:upload"],
      storeIds: [1],
    });
    const incremental = await service.buildBootstrap(
      {
        type: "device",
        deviceId: activeDevice.id,
        installationId: activeDevice.installationId,
        tokenVersion: 1,
        authorizationRevision: 1,
        scopes: ["mobile:sync", "mobile:bootstrap", "mobile:upload"],
        storeIds: [1],
      },
      full.cursor,
    );

    expect(full.replaceAll).toBe(true);
    expect(full.device).toEqual({
      name: activeDevice.name,
      deviceModel: activeDevice.deviceModel,
    });
    expect(full.users[0].normalizedUsername).toBe("operador");
    expect(full.users[0].offlineCredential.verifier).not.toBe(bcryptHash);
    expect(JSON.stringify(full)).not.toContain(bcryptHash);
    expect(full.users[0].permissions[0].stores).toEqual([1]);
    expect(incremental.replaceAll).toBe(false);
    expect(incremental.device).toEqual(full.device);
    expect(incremental.users).toEqual([]);
    expect(incremental.cursor).toBe(full.cursor);
  });

  it("revalida autoria atual e impede loja fora do dispositivo", async () => {
    const principal = {
      type: "device" as const,
      deviceId: activeDevice.id,
      installationId: activeDevice.installationId,
      tokenVersion: 1,
      authorizationRevision: 2,
      scopes: ["mobile:sync", "mobile:bootstrap", "mobile:upload"] as const,
      storeIds: [1],
    };

    await expect(
      service.resolveEventActor(principal as any, {
        actorUserId: 10,
        storeId: 2,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    prisma.user.findUnique.mockResolvedValue({
      id: 10,
      email: "operador@teste.com",
      activeStatus: false,
      mobileEnabled: true,
      codigoUsuarioVrMaster: 501,
      UserPermission: [],
    });
    await expect(
      service.resolveEventActor(principal as any, {
        actorUserId: 10,
        storeId: 1,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("administrador atua sem restricao de permissao dentro da loja do dispositivo", async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 0,
      email: "admin@teste.com",
      activeStatus: true,
      mobileEnabled: true,
      codigoUsuarioVrMaster: null,
      UserPermission: [],
    });

    const actor = await service.resolveEventActor(
      {
        type: "device",
        deviceId: activeDevice.id,
        installationId: activeDevice.installationId,
        tokenVersion: 1,
        authorizationRevision: 1,
        scopes: ["mobile:sync", "mobile:bootstrap", "mobile:upload"],
        storeIds: [1],
      },
      { actorUserId: 0, storeId: 1, eventType: "rupture.item.reported" },
    );

    expect(actor.permissions).toEqual(["*"]);
  });
});
