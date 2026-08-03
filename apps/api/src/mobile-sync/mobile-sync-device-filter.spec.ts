import { MobileSyncLogsService } from "./mobile-sync-logs.service";
import { MobileSyncReceiptsRepository } from "./mobile-sync.receipts.repository";
import { NotFoundException } from "@nestjs/common";

describe("correlação de logs por instalação mobile", () => {
  const installationId = "e03c5022-ecc3-47e3-8947-c041b68f5449";

  it("resolve o dispositivo e repassa installationId como deviceId para o repositório", async () => {
    const repository = {
      listLogs: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    };
    const prisma = {
      mobileDevice: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ stores: [{ storeId: 1 }] }),
      },
    };
    const service = new MobileSyncLogsService(
      repository as any,
      prisma as any,
    );

    await service.listLogs(0, {
      deviceInstallationId: installationId,
      page: 1,
      pageSize: 20,
    });

    expect(prisma.mobileDevice.findUnique).toHaveBeenCalledWith({
      where: { installationId },
      select: { stores: { select: { storeId: true } } },
    });
    expect(repository.listLogs).toHaveBeenCalledWith(
      expect.objectContaining({
        deviceId: installationId,
        page: 1,
        pageSize: 20,
      }),
    );
  });

  it("impede acesso por installationId fora do escopo integral de lojas", async () => {
    const repository = {
      listLogs: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    };
    const prisma = {
      mobileDevice: {
        findUnique: jest.fn().mockResolvedValue({
          stores: [{ storeId: 1 }, { storeId: 2 }],
        }),
      },
      userPermission: {
        findMany: jest.fn().mockResolvedValue([{ storeId: 1 }]),
      },
    };
    const service = new MobileSyncLogsService(
      repository as any,
      prisma as any,
    );

    await expect(
      service.listLogs(10, {
        deviceInstallationId: installationId,
        page: 1,
        pageSize: 20,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(repository.listLogs).not.toHaveBeenCalled();
  });

  it("repassa status, paginação e sanitiza payloads sensíveis", async () => {
    const repository = {
      listLogs: jest.fn().mockResolvedValue({
        total: 1,
        items: [
          {
            receiptId: "receipt",
            eventId: "event",
            eventType: "rupture.item.reported",
            aggregateType: null,
            aggregateKey: null,
            storeId: 1,
            userId: 10,
            deviceId: installationId,
            schemaVersion: 1,
            requestPayload: {
              productId: 10,
              authorization: "Bearer secret",
              nested: { refreshToken: "secret", allowed: true },
            },
            responsePayload: {
              message: "ok",
              verifier: "secret",
            },
            status: "processed",
            errorCode: null,
            errorMessage: null,
            processedAt: "2026-07-28T10:00:01.000Z",
            createdAt: "2026-07-28T10:00:00.000Z",
            updatedAt: "2026-07-28T10:00:01.000Z",
            userName: "Operador",
            userEmail: "operador@teste.com",
            userVrCode: 10,
            storeLabel: "Loja 1",
            durationMs: 1000,
          },
        ],
      }),
    };
    const service = new MobileSyncLogsService(repository as any, {} as any);

    const response = await service.listLogs(0, {
      status: "processed",
      page: 2,
      pageSize: 10,
    });

    expect(repository.listLogs).toHaveBeenCalledWith(
      expect.objectContaining({
        statuses: ["processed"],
        page: 2,
        pageSize: 10,
      }),
    );
    expect(response.items[0].requestPayload).toEqual({
      productId: 10,
      nested: { allowed: true },
    });
    expect(response.items[0].responsePayload).toEqual({ message: "ok" });
    expect(JSON.stringify(response)).not.toMatch(
      /Bearer secret|refreshToken|verifier/,
    );
  });

  it("filtra mobile_event_receipts.device_id sem usar MobileDevice.id", async () => {
    const pg = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
    };
    const prisma = { user: { findMany: jest.fn() } };
    const repository = new MobileSyncReceiptsRepository(pg as any, prisma as any);

    await repository.listLogs({
      deviceId: installationId,
      page: 1,
      pageSize: 20,
    });

    const [sql, params] = pg.query.mock.calls[0];
    expect(sql).toContain("r.device_id = $1");
    expect(params[0]).toBe(installationId);
  });

  it("usa filtro impossível quando o escopo de lojas é vazio", async () => {
    const pg = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
    };
    const prisma = { user: { findMany: jest.fn() } };
    const repository = new MobileSyncReceiptsRepository(
      pg as any,
      prisma as any,
    );

    await repository.listLogs({
      storeIds: [],
      page: 1,
      pageSize: 20,
    });

    expect(pg.query.mock.calls[0][0]).toContain("WHERE FALSE");
  });
});
