import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PrismaService } from "src/db/prisma/prisma.service";
import { DisplayProductListingAssignmentController } from "./display-product-listing.controller";
import { DisplayProductListingAssignmentService } from "./display-product-listing.service";

class TestJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    context.switchToHttp().getRequest().user = { id: 10 };
    return true;
  }
}

describe("DisplayProductListingAssignmentController", () => {
  let app: INestApplication;
  const displayId = "5fc7244a-a902-4b44-86bd-74548841db9b";
  const assignmentId = "c687fdf6-c8fc-44be-8bbf-f14b251b87e2";
  const listingId = "12283a49-66dc-499c-b3ad-d26058de4ea2";
  const service = {
    list: jest.fn().mockResolvedValue({ items: [] }),
    listAvailable: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    create: jest.fn().mockResolvedValue({ items: [] }),
    toggle: jest.fn().mockResolvedValue({ items: [] }),
    reorder: jest.fn().mockResolvedValue({ items: [] }),
    remove: jest.fn().mockResolvedValue({ items: [] }),
  };
  const prisma = { userPermission: { findMany: jest.fn() } };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.userPermission.findMany.mockResolvedValue([]);
    const module = await Test.createTestingModule({
      controllers: [DisplayProductListingAssignmentController],
      providers: [
        { provide: DisplayProductListingAssignmentService, useValue: service },
        { provide: PrismaService, useValue: prisma },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(TestJwtAuthGuard)
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await app.init();
  });

  afterEach(async () => app.close());

  it("exige displays:consultar para listar vínculos e opções", async () => {
    await request(app.getHttpServer())
      .get(`/displays/${displayId}/product-listings`)
      .expect(403);

    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "displays:consultar" } },
      { permission: { code: "display-product-listings:consultar" } },
    ]);
    await request(app.getHttpServer())
      .get(`/displays/${displayId}/product-listings`)
      .expect(200);
    await request(app.getHttpServer())
      .get(
        `/displays/${displayId}/product-listings/available?page=1&pageSize=10`,
      )
      .expect(200);
    expect(service.list).toHaveBeenCalledWith(displayId);
    expect(service.listAvailable).toHaveBeenCalledWith(
      displayId,
      expect.objectContaining({ page: 1, pageSize: 10 }),
    );
  });

  it("exige displays:editar e encaminha vínculo, status, ordem e remoção", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { permission: { code: "displays:editar" } },
      { permission: { code: "display-product-listings:consultar" } },
    ]);
    await request(app.getHttpServer())
      .post(`/displays/${displayId}/product-listings`)
      .send({ listingId, active: true })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/displays/${displayId}/product-listings/${assignmentId}/active`)
      .send({ active: false })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/displays/${displayId}/product-listings/order`)
      .send({ assignmentIds: [assignmentId] })
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/displays/${displayId}/product-listings/${assignmentId}`)
      .expect(200);

    expect(service.create).toHaveBeenCalledWith(displayId, {
      listingId,
      active: true,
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
