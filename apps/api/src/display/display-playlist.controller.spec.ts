import {
  CanActivate,
  ExecutionContext,
  INestApplication,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PrismaService } from "src/db/prisma/prisma.service";
import { DisplayPlaylistController } from "./display-playlist.controller";
import { DisplayPlaylistService } from "./display-playlist.service";

class TestJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    context.switchToHttp().getRequest().user = { id: 10 };
    return true;
  }
}

describe("DisplayPlaylistController", () => {
  let app: INestApplication;
  const displayId = "5fc7244a-a902-4b44-86bd-74548841db9b";
  const assignmentId = "c687fdf6-c8fc-44be-8bbf-f14b251b87e2";
  const playlistId = "12283a49-66dc-499c-b3ad-d26058de4ea2";
  const service = {
    list: jest.fn().mockResolvedValue({ items: [] }),
    create: jest.fn().mockResolvedValue({ items: [] }),
    update: jest.fn().mockResolvedValue({ items: [] }),
    toggle: jest.fn().mockResolvedValue({ items: [] }),
    reorder: jest.fn().mockResolvedValue({ items: [] }),
    remove: jest.fn().mockResolvedValue({ items: [] }),
  };
  const prisma = { userPermission: { findMany: jest.fn() } };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.userPermission.findMany.mockResolvedValue([]);
    const module = await Test.createTestingModule({
      controllers: [DisplayPlaylistController],
      providers: [
        { provide: DisplayPlaylistService, useValue: service },
        { provide: PrismaService, useValue: prisma },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(TestJwtAuthGuard)
      .compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterEach(async () => app.close());

  it("exige displays:consultar para listar", async () => {
    await request(app.getHttpServer())
      .get(`/displays/${displayId}/playlists`)
      .expect(403);

    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "displays:consultar" } },
    ]);
    await request(app.getHttpServer())
      .get(`/displays/${displayId}/playlists`)
      .expect(200);
    expect(service.list).toHaveBeenCalledWith(displayId);
  });

  it("exige displays:editar e encaminha associação, ativação, ordem e remoção", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "displays:editar" } },
    ]);
    const schedule = {
      type: "WEEKLY",
      weekdays: [1, 3, 5],
      dailyStartTime: "08:00",
      dailyEndTime: "18:00",
    };

    await request(app.getHttpServer())
      .post(`/displays/${displayId}/playlists`)
      .send({ playlistId, active: true, schedule })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/displays/${displayId}/playlists/${assignmentId}`)
      .send({ schedule })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/displays/${displayId}/playlists/${assignmentId}/active`)
      .send({ active: false })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/displays/${displayId}/playlists/order`)
      .send({ assignmentIds: [assignmentId] })
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/displays/${displayId}/playlists/${assignmentId}`)
      .expect(200);

    expect(service.create).toHaveBeenCalledWith(displayId, {
      playlistId,
      active: true,
      schedule,
    });
    expect(service.update).toHaveBeenCalledWith(displayId, assignmentId, {
      schedule,
    });
    expect(service.toggle).toHaveBeenCalledWith(displayId, assignmentId, {
      active: false,
    });
    expect(service.reorder).toHaveBeenCalledWith(displayId, {
      assignmentIds: [assignmentId],
    });
    expect(service.remove).toHaveBeenCalledWith(displayId, assignmentId);
  });
});
