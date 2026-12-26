// src/permissions/permissions.service.ts
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { UpdateUserPermissionDto } from "./dto/update-user-permission.dto";
import { PrismaService } from "src/db/prisma/prisma.service";
import { getPermissionGroupPath } from "./permission-groups";

type UserPermissionView = {
  code: string;
  global: boolean;
  stores: number[];
  useStorePermission: boolean;
  groupPath: string;
};

@Injectable()
export class PermissionsService {
  constructor(private prisma: PrismaService) {}

  findAllPermissions() {
    // útil para montar catálogo no front
    return this.prisma.permission
      .findMany({
        where: { active: true },
        orderBy: { code: "asc" },
      })
      .then((items) =>
        items.map((item) => ({
          ...item,
          groupPath:
            item.groupPath?.trim() || getPermissionGroupPath(item.code),
        })),
      );
  }

  async assertCanReadUserPermissions(
    requesterId: number,
    targetUserId: number,
  ) {
    if (requesterId === 0 || requesterId === targetUserId) return;
    const grant = await this.prisma.userPermission.findFirst({
      where: {
        userId: requesterId,
        permission: {
          code: { in: ["permissions:consultar", "permissions:editar"] },
          active: true,
        },
      },
      select: { id: true },
    });
    if (!grant) throw new ForbiddenException("Você não tem permissão.");
  }

  async findPermissionsPerUser(userId: number) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockTarget(tx, userId);
      return this.readGrants(tx, userId);
    });
  }

  private async lockTarget(tx: Prisma.TransactionClient, userId: number) {
    if (!Number.isInteger(userId) || userId < -2147483648 || userId > 2147483647) {
      throw new BadRequestException("Identificador de usuário inválido.");
    }
    // Compatível com outros escopos. UsersService.remove bloqueia o pai antes dos vínculos.
    const [target] = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM "User" WHERE id = ${userId} FOR KEY SHARE
    `;
    if (!target) {
      throw new NotFoundException({
        statusCode: 404,
        code: "permission_user_not_found",
        message: "Usuário não encontrado.",
      });
    }
  }

  private async readGrants(tx: Prisma.TransactionClient, userId: number) {
    const rows = await tx.userPermission.findMany({
      where: { userId, permission: { active: true } },
      include: { permission: true },
    });

    // Agrupa por code e monta visão global/lojas
    const map = new Map<string, UserPermissionView>();
    for (const r of rows) {
      const code = r.permission.code;
      if (!map.has(code)) {
        map.set(code, {
          code,
          global: false,
          stores: [],
          useStorePermission: Boolean(r.permission.useStorePermission),
          groupPath:
            r.permission.groupPath?.trim() || getPermissionGroupPath(code),
        });
      }
      const item = map.get(code)!;
      if (r.storeId == null) {
        item.global = true;
      } else {
        if (!item.stores.includes(r.storeId)) item.stores.push(r.storeId);
      }
    }

    const permissions = Array.from(map.values()).sort((a, b) =>
      a.code.localeCompare(b.code),
    );
    return { userId, permissions };
  }

  async updateUserPermission(userId: number, dto: UpdateUserPermissionDto) {
    const { permissionsCode, enable, storeId } = dto;
    if (typeof enable !== "boolean") {
      throw new BadRequestException("Informe enable como true ou false.");
    }

    // Resolve IDs e valida códigos inexistentes
    const perms = await this.prisma.permission.findMany({
      where: { code: { in: permissionsCode }, active: true },
      select: { id: true, code: true },
      orderBy: { id: "asc" },
    });
    if (perms.length !== permissionsCode.length) {
      const found = new Set(perms.map((p) => p.code));
      const missing = permissionsCode.filter((c) => !found.has(c));
      throw new NotFoundException(
        `Código(s) de permissão inválido(s): ${missing.join(", ")}`,
      );
    }
    if (!perms.length) return this.findPermissionsPerUser(userId);

    const scope = { userId, storeId: storeId ?? null };
    const where = { ...scope, permissionId: { in: perms.map((p) => p.id) } };
    const lockKey = `user-permissions:${userId}:${storeId ?? "global"}`;
    return this.prisma.$transaction(async (tx) => {
      // Uma revogação deve enxergar o lote anterior inteiro, inclusive após esperar.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))::text`;
      await this.lockTarget(tx, userId);
      if (enable === false) {
        await tx.userPermission.deleteMany({ where });
        return this.readGrants(tx, userId);
      }

      // Ordem estável para lotes sobrepostos. O índice parcial cobre o escopo global.
      const inserted = await tx.userPermission.createMany({
        data: perms.map(({ id }) => ({ ...scope, permissionId: id })),
        skipDuplicates: true,
      });
      // Um conflito em outra chave não comprova que a concessão pedida existe.
      if (
        inserted.count !== perms.length &&
        (await tx.userPermission.count({ where })) !== perms.length
      ) {
        throw new ConflictException(
          "Não foi possível confirmar todas as permissões. Recarregue os acessos antes de tentar novamente.",
        );
      }
      return this.readGrants(tx, userId);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }
}
