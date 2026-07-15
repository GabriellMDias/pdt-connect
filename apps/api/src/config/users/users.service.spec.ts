import { Test, TestingModule } from "@nestjs/testing";
import { UsersService } from "./users.service";
import { PrismaService } from "../../db/prisma/prisma.service";
import { PgService } from "../../db/pg/pg.service";
import * as bcrypt from "bcrypt";

describe("UsersService", () => {
  let service: UsersService;
  const prismaMock = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: PgService, useValue: {} },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("incrementa credentialVersion quando a senha e alterada", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 10,
      password: await bcrypt.hash("senha-atual", 4),
    });
    prismaMock.user.update.mockResolvedValue({ id: 10 });

    await service.changePassword(10, "senha-atual", "senha-nova");

    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: {
        password: expect.not.stringMatching(/^senha-nova$/),
        credentialVersion: { increment: 1 },
        credentialUpdatedAt: expect.any(Date),
      },
    });
  });
});
