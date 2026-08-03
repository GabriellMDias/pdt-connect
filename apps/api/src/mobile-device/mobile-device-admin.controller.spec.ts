import {
  CanActivate,
  ExecutionContext,
  INestApplication,
} from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import * as request from "supertest";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PrismaService } from "src/db/prisma/prisma.service";
import { MobileDeviceAdminController } from "./mobile-device-admin.controller";
import { MobileDeviceAdminService } from "./mobile-device-admin.service";

let authenticatedUser = { id: 10, permissions: [] as string[] };

class TestJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    context.switchToHttp().getRequest().user = authenticatedUser;
    return true;
  }
}

describe("MobileDeviceAdminController", () => {
  let app: INestApplication;

  const service = {
    listDevices: jest.fn().mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
      totalPages: 1,
    }),
    getDevice: jest.fn(),
    listAuditEvents: jest.fn(),
    updateStores: jest.fn().mockResolvedValue({ changed: true }),
    revokeDevice: jest.fn().mockResolvedValue({ changed: true }),
    authorizeDevice: jest.fn().mockResolvedValue({ changed: true }),
    revokeSessions: jest.fn().mockResolvedValue({ changed: true }),
  };
  const prisma = {
    userPermission: {
      findMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    authenticatedUser = { id: 10, permissions: [] };
    prisma.userPermission.findMany.mockResolvedValue([]);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [MobileDeviceAdminController],
      providers: [
        { provide: MobileDeviceAdminService, useValue: service },
        { provide: PrismaService, useValue: prisma },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(TestJwtAuthGuard)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it("bloqueia usuário sem a permissão de consulta", async () => {
    await request(app.getHttpServer()).get("/mobile/devices").expect(403);
    expect(service.listDevices).not.toHaveBeenCalled();
  });

  it("mantém o bypass do administrador de id zero", async () => {
    authenticatedUser = { id: 0, permissions: [] };

    await request(app.getHttpServer()).get("/mobile/devices").expect(200);

    expect(service.listDevices).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ page: 1, pageSize: 20 }),
    );
    expect(prisma.userPermission.findMany).not.toHaveBeenCalled();
  });

  it("aceita grant por loja e delega a restrição de escopo ao service", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "mobile-devices:consultar" } },
    ]);

    await request(app.getHttpServer()).get("/mobile/devices").expect(200);

    expect(service.listDevices).toHaveBeenCalledWith(10, expect.any(Object));
  });

  it("rejeita ordenação fora da allowlist e parâmetros desconhecidos", async () => {
    authenticatedUser = { id: 0, permissions: [] };

    await request(app.getHttpServer())
      .get("/mobile/devices?sortBy=tokenHash")
      .expect(400);
    await request(app.getHttpServer())
      .get("/mobile/devices?registrationKeyHash=secret")
      .expect(400);

    expect(service.listDevices).not.toHaveBeenCalled();
  });

  it("não permite que a permissão de consulta execute mutações", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "mobile-devices:consultar" } },
    ]);

    await request(app.getHttpServer())
      .patch(
        `/mobile/devices/b7c6581d-3b91-4c20-8654-35d83f09498b/stores`,
      )
      .send({ storeIds: [1], reason: "Teste administrativo" })
      .expect(403);

    expect(service.updateStores).not.toHaveBeenCalled();
  });

  it("delega alteração de lojas com a permissão administrativa", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "mobile-devices:administrar" } },
    ]);

    await request(app.getHttpServer())
      .patch(
        `/mobile/devices/b7c6581d-3b91-4c20-8654-35d83f09498b/stores`,
      )
      .send({
        storeIds: [1, 2],
        reason: "Mudança operacional",
        expectedAuthorizationRevision: 4,
      })
      .expect(200);

    expect(service.updateStores).toHaveBeenCalledWith(
      10,
      "b7c6581d-3b91-4c20-8654-35d83f09498b",
      {
        storeIds: [1, 2],
        reason: "Mudança operacional",
        expectedAuthorizationRevision: 4,
      },
    );
  });

  it("mantém a rota legada de revogação com permissão de provisionamento", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "mobile:provisionarDispositivo" } },
    ]);

    await request(app.getHttpServer())
      .post(
        `/mobile/devices/b7c6581d-3b91-4c20-8654-35d83f09498b/revoke`,
      )
      .send({})
      .expect(200);

    expect(service.revokeDevice).toHaveBeenCalledWith(
      10,
      "b7c6581d-3b91-4c20-8654-35d83f09498b",
      {},
    );
  });

  it("exige a permissão própria para encerrar credenciais", async () => {
    prisma.userPermission.findMany
      .mockResolvedValueOnce([
        { permission: { code: "mobile-devices:administrar" } },
      ])
      .mockResolvedValueOnce([
        { permission: { code: "mobile-device-sessions:revogar" } },
      ]);

    const route =
      "/mobile/devices/b7c6581d-3b91-4c20-8654-35d83f09498b/sessions/revoke";
    await request(app.getHttpServer())
      .post(route)
      .send({ reason: "Suspeita de exposição" })
      .expect(403);
    await request(app.getHttpServer())
      .post(route)
      .send({ reason: "Suspeita de exposição" })
      .expect(200);

    expect(service.revokeSessions).toHaveBeenCalledTimes(1);
  });

  it("rejeita campos extras e justificativa inválida", async () => {
    authenticatedUser = { id: 0, permissions: [] };
    const route =
      "/mobile/devices/b7c6581d-3b91-4c20-8654-35d83f09498b/authorize";

    await request(app.getHttpServer())
      .post(route)
      .send({
        reason: "ok",
        expectedStatus: "REVOKED",
        tokenHash: "não-aceitar",
      })
      .expect(400);

    expect(service.authorizeDevice).not.toHaveBeenCalled();
  });

  it("rejeita identificador de loja inválido sem descartá-lo silenciosamente", async () => {
    authenticatedUser = { id: 0, permissions: [] };

    await request(app.getHttpServer())
      .patch(
        "/mobile/devices/b7c6581d-3b91-4c20-8654-35d83f09498b/stores",
      )
      .send({
        storeIds: [1, "loja-inválida"],
        reason: "Mudança operacional",
      })
      .expect(400);

    expect(service.updateStores).not.toHaveBeenCalled();
  });
});
