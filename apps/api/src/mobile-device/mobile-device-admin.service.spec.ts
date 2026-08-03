import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { MobileDeviceAdminService } from "./mobile-device-admin.service";

const DEVICE_ID = "b7c6581d-3b91-4c20-8654-35d83f09498b";
const INSTALLATION_ID = "e03c5022-ecc3-47e3-8947-c041b68f5449";

function device(overrides: Record<string, unknown> = {}) {
  return {
    id: DEVICE_ID,
    installationId: INSTALLATION_ID,
    name: "Coletor estoque",
    platform: "android",
    appVersion: "2.6.0",
    deviceModel: "Galaxy A15",
    status: "ACTIVE",
    registrationSource: "automatic",
    createdAt: new Date("2026-07-01T10:00:00.000Z"),
    updatedAt: new Date("2026-07-20T10:00:00.000Z"),
    lastSeenAt: new Date("2026-07-20T10:00:00.000Z"),
    lastSyncAt: new Date("2026-07-20T09:55:00.000Z"),
    revokedAt: null,
    provisionedByUser: { id: 5, name: "Provisionador" },
    stores: [
      {
        storeId: 1,
        createdAt: new Date("2026-07-01T10:00:00.000Z"),
        store: { id: 1, storeName: "Loja Centro", description: "Centro" },
      },
    ],
    registrationKeyHash: "nunca-retornar",
    tokenVersion: 99,
    authorizationRevision: 99,
    ...overrides,
  };
}

describe("MobileDeviceAdminService", () => {
  let service: MobileDeviceAdminService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      userPermission: { findMany: jest.fn() },
      mobileDevice: {
        findMany: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn(),
        update: jest.fn(),
      },
      mobileDeviceStore: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
      mobileDeviceRefreshToken: {
        count: jest.fn(),
        aggregate: jest.fn(),
        updateMany: jest.fn(),
      },
      mobileDeviceAuditEvent: {
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
      },
      store: { findMany: jest.fn() },
    };
    prisma.$transaction = jest.fn(
      async (callback: (tx: any) => unknown) => callback(prisma),
    );
    service = new MobileDeviceAdminService(prisma);
  });

  it("lista para administrador com paginação, máscara e seleção explícita", async () => {
    prisma.mobileDevice.findMany.mockResolvedValue([device()]);
    prisma.mobileDevice.count.mockResolvedValue(1);

    const response = await service.listDevices(0, {
      page: 2,
      pageSize: 10,
      sortBy: "name",
      sortDirection: "asc",
    });

    expect(prisma.userPermission.findMany).not.toHaveBeenCalled();
    expect(prisma.mobileDevice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: expect.not.objectContaining({
          registrationKeyHash: true,
          tokenVersion: true,
          authorizationRevision: true,
        }),
      }),
    );
    expect(response.items[0]).toEqual(
      expect.objectContaining({
        name: "Coletor estoque",
        installationIdMasked: "e03c5022…5449",
      }),
    );
    expect(JSON.stringify(response)).not.toMatch(
      /registrationKeyHash|tokenHash|nunca-retornar|tokenVersion|authorizationRevision/,
    );
  });

  it("grant global não aplica filtro de lojas", async () => {
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: null }]);
    prisma.mobileDevice.findMany.mockResolvedValue([]);
    prisma.mobileDevice.count.mockResolvedValue(0);

    await service.listDevices(20, {
      page: 1,
      pageSize: 20,
      sortBy: "lastSeenAt",
      sortDirection: "desc",
    });

    expect(prisma.mobileDevice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { AND: [{}] },
      }),
    );
  });

  it("aplica os filtros administrativos nas colunas corretas", async () => {
    prisma.mobileDevice.findMany.mockResolvedValue([]);
    prisma.mobileDevice.count.mockResolvedValue(0);

    await service.listDevices(0, {
      name: "coletor",
      identifier: INSTALLATION_ID,
      status: "ACTIVE",
      storeIds: [1],
      platform: "android",
      appVersion: "2.6.0",
      registrationSource: "automatic",
      lastSeenFrom: "2026-07-01",
      lastSeenTo: "2026-07-10",
      lastSyncFrom: "2026-07-02",
      lastSyncTo: "2026-07-11",
      page: 1,
      pageSize: 20,
      sortBy: "createdAt",
      sortDirection: "desc",
    });

    const call = prisma.mobileDevice.findMany.mock.calls[0][0];
    expect(call.where.AND).toEqual(
      expect.arrayContaining([
        { name: { contains: "coletor", mode: "insensitive" } },
        { installationId: INSTALLATION_ID },
        { status: "ACTIVE" },
        { stores: { some: { storeId: { in: [1] } } } },
        { platform: { equals: "android", mode: "insensitive" } },
        { appVersion: { equals: "2.6.0", mode: "insensitive" } },
        {
          registrationSource: {
            equals: "automatic",
            mode: "insensitive",
          },
        },
      ]),
    );
    expect(call.where.AND).toEqual(
      expect.arrayContaining([
        {
          lastSeenAt: {
            gte: new Date("2026-07-01T00:00:00.000Z"),
            lt: new Date("2026-07-11T00:00:00.000Z"),
          },
        },
        {
          lastSyncAt: {
            gte: new Date("2026-07-02T00:00:00.000Z"),
            lt: new Date("2026-07-12T00:00:00.000Z"),
          },
        },
      ]),
    );
  });

  it("grant restrito exige cobertura de todas as lojas do dispositivo", async () => {
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: 1 }]);
    prisma.mobileDevice.findMany.mockResolvedValue([]);
    prisma.mobileDevice.count.mockResolvedValue(0);

    await service.listDevices(20, {
      page: 1,
      pageSize: 20,
      sortBy: "lastSeenAt",
      sortDirection: "desc",
    });

    expect(prisma.mobileDevice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            {
              AND: [
                { stores: { some: {} } },
                { stores: { every: { storeId: { in: [1] } } } },
              ],
            },
          ],
        },
      }),
    );
  });

  it("rejeita filtro de loja fora do grant", async () => {
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: 1 }]);

    await expect(
      service.listDevices(20, {
        storeIds: [2],
        page: 1,
        pageSize: 20,
        sortBy: "lastSeenAt",
        sortDirection: "desc",
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.mobileDevice.findMany).not.toHaveBeenCalled();
  });

  it("impede IDOR retornando não encontrado para dispositivo fora do escopo", async () => {
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: 1 }]);
    prisma.mobileDevice.findFirst.mockResolvedValue(null);

    await expect(service.getDevice(20, DEVICE_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.mobileDeviceRefreshToken.count).not.toHaveBeenCalled();
  });

  it("retorna somente metadados derivados das credenciais", async () => {
    prisma.mobileDevice.findFirst.mockResolvedValue(device());
    prisma.mobileDeviceRefreshToken.count
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2);
    prisma.mobileDeviceRefreshToken.aggregate.mockResolvedValue({
      _max: {
        createdAt: new Date("2026-07-20T10:00:00.000Z"),
        rotatedAt: new Date("2026-07-19T10:00:00.000Z"),
        reusedAt: null,
        tokenHash: "não-deveria-ser-consultado",
      },
    });

    const response = await service.getDevice(0, DEVICE_ID);
    const serialized = JSON.stringify(response);

    expect(response.credentials).toEqual({
      total: 4,
      active: 1,
      expired: 2,
      lastIssuedAt: "2026-07-20T10:00:00.000Z",
      lastRotatedAt: "2026-07-19T10:00:00.000Z",
      lastReuseIncidentAt: null,
    });
    expect(serialized).not.toMatch(
      /tokenHash|registrationKeyHash|familyId|replacedByTokenId|verifier|secret|tokenVersion/,
    );
    expect(response.authorizationRevision).toBe(99);
  });

  it("altera lojas por diff, preserva associação inalterada e incrementa a revisão", async () => {
    prisma.mobileDevice.findUnique.mockResolvedValue(
      device({
        stores: [{ storeId: 1 }, { storeId: 2 }],
        authorizationRevision: 7,
      }),
    );
    prisma.store.findMany.mockResolvedValue([{ id: 2 }, { id: 3 }]);
    prisma.mobileDevice.updateMany.mockResolvedValue({ count: 1 });

    const response = await service.updateStores(0, DEVICE_ID, {
      storeIds: [2, 3],
      reason: "Transferência operacional",
      expectedAuthorizationRevision: 7,
    });

    expect(prisma.mobileDeviceStore.deleteMany).toHaveBeenCalledWith({
      where: { deviceId: DEVICE_ID, storeId: { in: [1] } },
    });
    expect(prisma.mobileDeviceStore.createMany).toHaveBeenCalledWith({
      data: [{ deviceId: DEVICE_ID, storeId: 3 }],
      skipDuplicates: true,
    });
    expect(
      JSON.stringify(prisma.mobileDeviceStore.createMany.mock.calls),
    ).not.toContain('"storeId":2');
    expect(prisma.mobileDevice.updateMany).toHaveBeenCalledWith({
      where: { id: DEVICE_ID, authorizationRevision: 7 },
      data: { authorizationRevision: { increment: 1 } },
    });
    expect(prisma.mobileDeviceAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        deviceId: DEVICE_ID,
        actorUserId: 0,
        eventType: "device_stores_updated",
        details: expect.objectContaining({
          reason: "Transferência operacional",
          addedStoreIds: [3],
          removedStoreIds: [1],
          previousAuthorizationRevision: 7,
          newAuthorizationRevision: 8,
        }),
      }),
    });
    expect(response).toEqual(
      expect.objectContaining({
        status: "ACTIVE",
        authorizationRevision: 8,
        changed: true,
      }),
    );
    expect(prisma.mobileDeviceRefreshToken.updateMany).not.toHaveBeenCalled();
  });

  it("rejeita loja inexistente ou inativa sem alterar o dispositivo", async () => {
    prisma.mobileDevice.findUnique.mockResolvedValue(
      device({ stores: [{ storeId: 1 }], authorizationRevision: 7 }),
    );
    prisma.store.findMany.mockResolvedValue([{ id: 1 }]);

    await expect(
      service.updateStores(0, DEVICE_ID, {
        storeIds: [1, 99],
        reason: "Inclusão solicitada",
        expectedAuthorizationRevision: 7,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.mobileDevice.updateMany).not.toHaveBeenCalled();
    expect(prisma.mobileDeviceStore.deleteMany).not.toHaveBeenCalled();
    expect(prisma.mobileDeviceAuditEvent.create).not.toHaveBeenCalled();
  });

  it("impede usuário parcial de administrar dispositivo multi-loja", async () => {
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: 1 }]);
    prisma.mobileDevice.findUnique.mockResolvedValue(
      device({ stores: [{ storeId: 1 }, { storeId: 2 }] }),
    );

    await expect(
      service.updateStores(20, DEVICE_ID, {
        storeIds: [1],
        reason: "Tentativa parcial",
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.mobileDevice.updateMany).not.toHaveBeenCalled();
  });

  it("grant global administra todas as lojas e grant parcial não adiciona loja externa", async () => {
    prisma.userPermission.findMany.mockResolvedValueOnce([{ storeId: null }]);
    prisma.mobileDevice.findUnique.mockResolvedValueOnce(
      device({ stores: [{ storeId: 1 }], authorizationRevision: 3 }),
    );
    prisma.store.findMany.mockResolvedValueOnce([{ id: 1 }, { id: 2 }]);
    prisma.mobileDevice.updateMany.mockResolvedValueOnce({ count: 1 });

    await expect(
      service.updateStores(20, DEVICE_ID, {
        storeIds: [1, 2],
        reason: "Grant global",
        expectedAuthorizationRevision: 3,
      }),
    ).resolves.toEqual(expect.objectContaining({ changed: true }));

    jest.clearAllMocks();
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: 1 }]);
    prisma.mobileDevice.findUnique.mockResolvedValue(
      device({ stores: [{ storeId: 1 }], authorizationRevision: 3 }),
    );

    await expect(
      service.updateStores(20, DEVICE_ID, {
        storeIds: [1, 2],
        reason: "Loja fora do escopo",
        expectedAuthorizationRevision: 3,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.store.findMany).not.toHaveBeenCalled();
  });

  it("retorna conflito quando authorizationRevision está desatualizada", async () => {
    prisma.mobileDevice.findUnique.mockResolvedValue(
      device({ stores: [{ storeId: 1 }], authorizationRevision: 8 }),
    );

    await expect(
      service.updateStores(0, DEVICE_ID, {
        storeIds: [1],
        reason: "Atualização concorrente",
        expectedAuthorizationRevision: 7,
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.store.findMany).not.toHaveBeenCalled();
    expect(prisma.mobileDevice.updateMany).not.toHaveBeenCalled();
  });

  it("revoga dispositivo ativo de forma transacional e preserva lojas", async () => {
    prisma.mobileDevice.findUnique.mockResolvedValue(
      device({
        stores: [{ storeId: 1 }, { storeId: 2 }],
        authorizationRevision: 4,
      }),
    );
    prisma.mobileDevice.updateMany.mockResolvedValue({ count: 1 });
    prisma.mobileDeviceRefreshToken.updateMany.mockResolvedValue({ count: 2 });

    const response = await service.revokeDevice(0, DEVICE_ID, {
      reason: "Aparelho recolhido",
      expectedAuthorizationRevision: 4,
    });

    expect(prisma.mobileDevice.updateMany).toHaveBeenCalledWith({
      where: {
        id: DEVICE_ID,
        status: "ACTIVE",
        authorizationRevision: 4,
      },
      data: {
        status: "REVOKED",
        revokedAt: expect.any(Date),
        tokenVersion: { increment: 1 },
        authorizationRevision: { increment: 1 },
      },
    });
    expect(prisma.mobileDeviceRefreshToken.updateMany).toHaveBeenCalledWith({
      where: { deviceId: DEVICE_ID, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(prisma.mobileDeviceStore.deleteMany).not.toHaveBeenCalled();
    expect(prisma.mobileDeviceAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorUserId: 0,
        eventType: "device_revoked",
        details: expect.objectContaining({
          reason: "Aparelho recolhido",
          storeIds: [1, 2],
          previousStatus: "ACTIVE",
          newStatus: "REVOKED",
        }),
      }),
    });
    expect(response).toEqual(
      expect.objectContaining({
        status: "REVOKED",
        authorizationRevision: 5,
        changed: true,
      }),
    );
    expect(JSON.stringify(response)).not.toMatch(
      /token|hash|secret|verifier|registrationKey/i,
    );
  });

  it("mantém revogação idempotente sem incrementar ou auditar novamente", async () => {
    prisma.mobileDevice.findUnique.mockResolvedValue(
      device({
        status: "REVOKED",
        revokedAt: new Date("2026-07-28T10:00:00.000Z"),
        stores: [{ storeId: 1 }],
      }),
    );

    const response = await service.revokeDevice(0, DEVICE_ID, {
      reason: "Repetição",
    });

    expect(response.changed).toBe(false);
    expect(prisma.mobileDevice.updateMany).not.toHaveBeenCalled();
    expect(prisma.mobileDeviceRefreshToken.updateMany).not.toHaveBeenCalled();
    expect(prisma.mobileDeviceAuditEvent.create).not.toHaveBeenCalled();
  });

  it("não revoga dispositivo multi-loja sem cobertura integral", async () => {
    prisma.userPermission.findMany
      .mockResolvedValueOnce([{ storeId: 1 }])
      .mockResolvedValueOnce([]);
    prisma.mobileDevice.findUnique.mockResolvedValue(
      device({ stores: [{ storeId: 1 }, { storeId: 2 }] }),
    );

    await expect(
      service.revokeDevice(20, DEVICE_ID, {
        reason: "Escopo insuficiente",
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.mobileDevice.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ["REVOKED", "device_authorized"],
    ["BLOCKED", "blocked_device_authorized"],
  ] as const)(
    "autoriza dispositivo %s sem reutilizar ou devolver credenciais",
    async (status, eventType) => {
      prisma.mobileDevice.findUnique.mockResolvedValue(
        device({
          status,
          revokedAt: new Date("2026-07-28T10:00:00.000Z"),
          stores: [{ storeId: 1 }],
          authorizationRevision: 5,
        }),
      );
      prisma.mobileDevice.updateMany.mockResolvedValue({ count: 1 });

      const response = await service.authorizeDevice(0, DEVICE_ID, {
        reason: "Liberação validada",
        expectedStatus: status,
        expectedAuthorizationRevision: 5,
      });

      expect(prisma.mobileDevice.updateMany).toHaveBeenCalledWith({
        where: {
          id: DEVICE_ID,
          status,
          authorizationRevision: 5,
        },
        data: {
          status: "ACTIVE",
          revokedAt: null,
          tokenVersion: { increment: 1 },
          authorizationRevision: { increment: 1 },
        },
      });
      expect(prisma.mobileDeviceRefreshToken.updateMany).not.toHaveBeenCalled();
      expect(prisma.mobileDeviceAuditEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          eventType,
          details: expect.objectContaining({
            reason: "Liberação validada",
            previousStatus: status,
            newStatus: "ACTIVE",
            credentialReissueRequired: true,
          }),
        }),
      });
      expect(JSON.stringify(response)).not.toMatch(
        /refresh|token|hash|secret|verifier|registrationKey/i,
      );
    },
  );

  it("mantém autorização idempotente quando o dispositivo já está ativo", async () => {
    prisma.mobileDevice.findUnique.mockResolvedValue(
      device({ stores: [{ storeId: 1 }] }),
    );

    const response = await service.authorizeDevice(0, DEVICE_ID, {
      reason: "Repetição segura",
      expectedStatus: "REVOKED",
    });

    expect(response.changed).toBe(false);
    expect(prisma.mobileDevice.updateMany).not.toHaveBeenCalled();
    expect(prisma.mobileDeviceAuditEvent.create).not.toHaveBeenCalled();
  });

  it("encerra credenciais mantendo dispositivo ativo, lojas e nome", async () => {
    prisma.mobileDevice.findUnique.mockResolvedValue(
      device({
        stores: [{ storeId: 1 }],
        authorizationRevision: 6,
      }),
    );
    prisma.mobileDeviceRefreshToken.updateMany.mockResolvedValue({ count: 2 });

    const response = await service.revokeSessions(0, DEVICE_ID, {
      reason: "Suspeita de exposição",
      expectedAuthorizationRevision: 6,
    });

    expect(prisma.mobileDeviceRefreshToken.updateMany).toHaveBeenCalledWith({
      where: {
        deviceId: DEVICE_ID,
        revokedAt: null,
        rotatedAt: null,
        reusedAt: null,
      },
      data: { revokedAt: expect.any(Date) },
    });
    expect(prisma.mobileDevice.update).toHaveBeenCalledWith({
      where: { id: DEVICE_ID },
      data: { tokenVersion: { increment: 1 } },
    });
    expect(prisma.mobileDeviceStore.deleteMany).not.toHaveBeenCalled();
    expect(prisma.mobileDevice.update.mock.calls[0][0].data).not.toHaveProperty(
      "status",
    );
    expect(prisma.mobileDevice.update.mock.calls[0][0].data).not.toHaveProperty(
      "name",
    );
    expect(response).toEqual(
      expect.objectContaining({
        status: "ACTIVE",
        authorizationRevision: 6,
        changed: true,
      }),
    );
  });

  it("não repete encerramento quando não há credencial ativa", async () => {
    prisma.mobileDevice.findUnique.mockResolvedValue(
      device({ stores: [{ storeId: 1 }] }),
    );
    prisma.mobileDeviceRefreshToken.updateMany.mockResolvedValue({ count: 0 });

    const response = await service.revokeSessions(0, DEVICE_ID, {
      reason: "Repetição segura",
    });

    expect(response.changed).toBe(false);
    expect(prisma.mobileDevice.update).not.toHaveBeenCalled();
    expect(prisma.mobileDeviceAuditEvent.create).not.toHaveBeenCalled();
  });

  it("sanitiza details da auditoria por tipo e omite segredos", async () => {
    prisma.mobileDevice.findFirst.mockResolvedValue(device());
    prisma.mobileDeviceAuditEvent.findMany.mockResolvedValue([
      {
        id: "55fd450d-d5cd-4427-80f6-d75c07f35d9c",
        eventType: "device_name_updated",
        details: {
          previousName: "PDT Connect",
          name: "Coletor estoque",
          tokenHash: "hash-secreto",
          authorization: "Bearer secreto",
          storeIds: [999],
        },
        actorUser: { id: 5, name: "Operador" },
        createdAt: new Date("2026-07-20T10:00:00.000Z"),
      },
      {
        id: "debbf751-857e-49f8-b324-af86dddeeea6",
        eventType: "refresh_token_reuse_detected",
        details: {
          familyId: "734e575e-0d6d-4e85-a742-c192caeba651",
          tokenHash: "hash-secreto",
        },
        actorUser: null,
        createdAt: new Date("2026-07-19T10:00:00.000Z"),
      },
    ]);
    prisma.mobileDeviceAuditEvent.count.mockResolvedValue(2);

    const response = await service.listAuditEvents(0, {
      deviceId: DEVICE_ID,
      initialDate: "2026-07-01",
      finalDate: "2026-07-28",
      page: 1,
      pageSize: 20,
      sortDirection: "desc",
    });
    const serialized = JSON.stringify(response);

    expect(response.items[0].metadata).toEqual({
      previousName: "PDT Connect",
      name: "Coletor estoque",
    });
    expect(response.items[1].metadata).toEqual({});
    expect(serialized).not.toMatch(
      /tokenHash|hash-secreto|familyId|Bearer secreto|authorization/,
    );
  });

  it("aplica à auditoria o escopo da permissão própria", async () => {
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: 1 }]);
    prisma.mobileDevice.findFirst.mockResolvedValue(null);

    await expect(
      service.listAuditEvents(20, {
        deviceId: DEVICE_ID,
        initialDate: "2026-07-01",
        finalDate: "2026-07-28",
        page: 1,
        pageSize: 20,
        sortDirection: "desc",
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.userPermission.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: 20,
          permission: { code: "mobile-device-audit:consultar" },
        }),
      }),
    );
    expect(prisma.mobileDeviceAuditEvent.findMany).not.toHaveBeenCalled();
  });

  it("remove da auditoria IDs de lojas fora do escopo visível", async () => {
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: 1 }]);
    prisma.mobileDevice.findFirst.mockResolvedValue(device());
    prisma.mobileDeviceAuditEvent.findMany.mockResolvedValue([
      {
        id: "7811c9e8-111c-45bd-b6fb-120097816179",
        eventType: "device_provisioned",
        details: {
          storeIds: [1, 2],
          platform: "android",
          appVersion: "2.6.0",
        },
        actorUser: null,
        createdAt: new Date("2026-07-20T10:00:00.000Z"),
      },
    ]);
    prisma.mobileDeviceAuditEvent.count.mockResolvedValue(1);

    const response = await service.listAuditEvents(20, {
      deviceId: DEVICE_ID,
      initialDate: "2026-07-01",
      finalDate: "2026-07-28",
      page: 1,
      pageSize: 20,
      sortDirection: "desc",
    });

    expect(response.items[0].metadata).toEqual({
      platform: "android",
      appVersion: "2.6.0",
      storeIds: [1],
    });
    expect(JSON.stringify(response)).not.toContain('"storeIds":[1,2]');
  });

  it("limita a auditoria a noventa dias", async () => {
    prisma.mobileDevice.findFirst.mockResolvedValue(device());

    await expect(
      service.listAuditEvents(0, {
        deviceId: DEVICE_ID,
        initialDate: "2026-01-01",
        finalDate: "2026-07-28",
        page: 1,
        pageSize: 20,
        sortDirection: "desc",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
