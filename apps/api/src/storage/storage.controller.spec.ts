import { Test } from "@nestjs/testing";
import { INestApplication, UnauthorizedException } from "@nestjs/common";
import request = require("supertest");
import { StorageController } from "./storage.controller";
import { StorageUsageService } from "./storage-usage.service";
import { PrismaService } from "../db/prisma/prisma.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

describe("Storage usage HTTP authorization", () => {
  let app: INestApplication;
  const usage = jest
    .fn()
    .mockResolvedValue({ databaseBytes: "12345", complete: true });
  const findMany = jest.fn();
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [StorageController],
      providers: [
        { provide: StorageUsageService, useValue: { usage } },
        { provide: PrismaService, useValue: { userPermission: { findMany } } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context) {
          const req = context.switchToHttp().getRequest();
          if (req.headers.authorization !== "Bearer synthetic")
            throw new UnauthorizedException();
          req.user = { id: 7, permissions: [] };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    usage.mockClear();
    findMany.mockResolvedValue([]);
  });

  it("rejects requests without authentication", async () => {
    await request(app.getHttpServer()).get("/storage/usage").expect(401);
    expect(usage).not.toHaveBeenCalled();
  });
  it("rejects a user without backup consultation permission", async () => {
    await request(app.getHttpServer())
      .get("/storage/usage")
      .set("Authorization", "Bearer synthetic")
      .expect(403);
    expect(usage).not.toHaveBeenCalled();
  });
  it("returns decimal byte strings only to an authorized user", async () => {
    findMany.mockResolvedValue([
      { permission: { code: "codeJobs:consultar" } },
    ]);
    const result = await request(app.getHttpServer())
      .get("/storage/usage")
      .set("Authorization", "Bearer synthetic")
      .expect(200);
    expect(result.body).toEqual({ databaseBytes: "12345", complete: true });
    expect(findMany.mock.calls[0][0].where.permission.code.in).toEqual([
      "codeJobs:consultar",
      "storage:consultar",
    ]);
  });
});
