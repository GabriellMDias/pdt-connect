import {
  CanActivate,
  ExecutionContext,
  INestApplication,
} from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import * as request from "supertest";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PrismaService } from "src/db/prisma/prisma.service";
import { DisplayAdminController } from "./display-admin.controller";
import { DisplayService } from "./display.service";

let authenticatedUser = { id: 10 };

class TestJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    context.switchToHttp().getRequest().user = authenticatedUser;
    return true;
  }
}

describe("DisplayAdminController", () => {
  let app: INestApplication;
  const service = {
    listDisplays: jest.fn().mockResolvedValue([]),
    createDisplay: jest.fn().mockResolvedValue({ id: "display-id" }),
    getDisplay: jest.fn().mockResolvedValue({ id: "display-id" }),
    updateConfiguration: jest.fn().mockResolvedValue({ id: "display-id" }),
    unlinkDisplay: jest.fn().mockResolvedValue({ id: "display-id" }),
    deleteDisplay: jest.fn().mockResolvedValue({
      id: "display-id",
      deleted: true,
    }),
    lookupPairing: jest.fn().mockResolvedValue({ deviceId: "device-id" }),
    linkDisplay: jest.fn().mockResolvedValue({ displayId: "display-id" }),
  };
  const prisma = {
    userPermission: { findMany: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    authenticatedUser = { id: 10 };
    prisma.userPermission.findMany.mockResolvedValue([]);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [DisplayAdminController],
      providers: [
        { provide: DisplayService, useValue: service },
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

  it("bloqueia a listagem sem permissao", async () => {
    await request(app.getHttpServer()).get("/displays").expect(403);
    expect(service.listDisplays).not.toHaveBeenCalled();
  });

  it("permite listar com displays:consultar", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "displays:consultar" } },
    ]);

    await request(app.getHttpServer()).get("/displays").expect(200);
    expect(service.listDisplays).toHaveBeenCalledTimes(1);
  });

  it("exige displays:vincular e encaminha o usuario autenticado", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "displays:vincular" } },
    ]);

    const id = "5fc7244a-a902-4b44-86bd-74548841db9b";
    await request(app.getHttpServer())
      .post(`/displays/${id}/link`)
      .send({ code: "ABC234" })
      .expect(200);

    expect(service.linkDisplay).toHaveBeenCalledWith(id, 10, {
      code: "ABC234",
    });
  });

  it("cria um Display lógico sem exigir uma TV", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "displays:editar" } },
    ]);

    await request(app.getHttpServer())
      .post("/displays")
      .send({ name: "TV Açougue 01" })
      .expect(201);

    expect(service.createDisplay).toHaveBeenCalledWith({
      name: "TV Açougue 01",
    });
  });

  it("consulta detalhes com displays:consultar", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "displays:consultar" } },
    ]);
    const id = "5fc7244a-a902-4b44-86bd-74548841db9b";

    await request(app.getHttpServer()).get(`/displays/${id}`).expect(200);

    expect(service.getDisplay).toHaveBeenCalledWith(id);
  });

  it("exige displays:editar para atualizar, desvincular e excluir", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "displays:editar" } },
    ]);
    const id = "5fc7244a-a902-4b44-86bd-74548841db9b";
    const configuration = {
      name: "TV Padaria",
      storeId: 2,
      locationState: "SP",
      locationCityCode: 3550308,
      locationCityName: "São Paulo",
      listTransitionSeconds: 15,
      promoTransitionSeconds: 10,
      theme: "DEFAULT",
      footerText: null,
      verticalLayout: false,
      showLogo: true,
      promotionalOnly: false,
      showNews: false,
      expectedConfigurationRevision: 1,
    };

    await request(app.getHttpServer())
      .patch(`/displays/${id}`)
      .send(configuration)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/displays/${id}/unlink`)
      .send({ expectedCredentialVersion: 1 })
      .expect(200);
    await request(app.getHttpServer()).delete(`/displays/${id}`).expect(200);

    expect(service.updateConfiguration).toHaveBeenCalledWith(id, configuration);
    expect(service.unlinkDisplay).toHaveBeenCalledWith(id, 10, {
      expectedCredentialVersion: 1,
    });
    expect(service.deleteDisplay).toHaveBeenCalledWith(id);
  });
});
