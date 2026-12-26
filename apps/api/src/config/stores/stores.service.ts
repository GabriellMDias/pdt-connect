import { BadRequestException, Injectable, InternalServerErrorException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { CreateStoreDto } from "./dto/create-store.dto";
import { UpdateStoreDto } from "./dto/update-store.dto";
import { PrismaService } from "src/db/prisma/prisma.service";
import { PgService } from "src/db/pg/pg.service";
import { StoreVr } from "./entities/store-vr.entity";

@Injectable()
export class StoresService {
  constructor(
    private prisma: PrismaService,
    private pg: PgService,
  ) {}

  create(createStoreDto: CreateStoreDto) {
    return this.prisma.store.create({ data: createStoreDto });
  }

  findAll() {
    return this.prisma.store.findMany({
      where: {
        id: {
          gt: 0,
        },
      },
      orderBy: { id: "asc" },
    });
  }

  async findOptions(userId: number, permissionCode?: string) {
    const stores = await this.findAll();
    const normalizedPermissionCode = permissionCode?.trim();

    if (!normalizedPermissionCode || userId === 0) {
      return stores;
    }

    const permission = await this.prisma.permission.findUnique({
      where: { code: normalizedPermissionCode },
      select: { useStorePermission: true },
    });

    if (!permission) {
      return [];
    }

    const grants = await this.prisma.userPermission.findMany({
      where: {
        userId,
        permission: { code: normalizedPermissionCode },
      },
      select: { storeId: true },
    });

    if (grants.length === 0) {
      return [];
    }

    if (
      !permission.useStorePermission ||
      grants.some((grant) => grant.storeId === null)
    ) {
      return stores;
    }

    const allowedStoreIds = new Set(
      grants
        .map((grant) => grant.storeId)
        .filter((storeId): storeId is number => storeId !== null),
    );

    return stores.filter((store) => allowedStoreIds.has(store.id));
  }

  findOne(id: number) {
    return this.prisma.store.findUnique({ where: { id } });
  }

  async update(id: number, updateStoreDto: UpdateStoreDto) {
    try {
      return await this.prisma.store.update({
        where: { id },
        data: updateStoreDto,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new BadRequestException(
          "Não é possível alterar o código da loja. Revise os vínculos dos parâmetros.",
        );
      }
      throw error;
    }
  }

  async remove(id: number) {
    try {
      return await this.prisma.store.delete({ where: { id } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        throw new BadRequestException(
          "Não é possível excluir a loja. Revise as permissões, os parâmetros e os demais vínculos antes de tentar novamente.",
        );
      }
      throw error;
    }
  }

  async getStoresFromVR() {
    try {
      const storesFromVrQuery =
        "SELECT l.id, l.descricao AS description, f.cnpj FROM loja l JOIN fornecedor f ON f.id = l.id_fornecedor;";

      const storesFromVrResult =
        await this.pg.query<StoreVr>(storesFromVrQuery);

      for (const storeFromVr of storesFromVrResult.rows) {
        await this.prisma.store.upsert({
          where: { id: storeFromVr.id },
          update: {
            description: storeFromVr.description,
          },
          create: {
            id: storeFromVr.id,
            description: storeFromVr.description,
            storeName: storeFromVr.description,
            activeStatus: false,
            cnpj: storeFromVr.cnpj.toString(),
          },
        });
      }

      return storesFromVrResult.rows;
    } catch (error) {
      console.error("An error ocurred when updating stores: ", error);

      throw new InternalServerErrorException("Failed to update stores");
    }
  }
}
