import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UseGuards,
} from "@nestjs/common";
import { PermissionsService } from "./permissions.service";
import { UpdateUserPermissionDto } from "./dto/update-user-permission.dto";
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionEntity, PermissionErrorEntity } from "./entities/permission.entity";
import {
  Permissions,
  PermissionsAny,
} from "src/auth/decorators/permissions.decorator";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { UserPermissionEntity } from "./entities/user-permission.entity";
import type { Request } from "express";

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("permissions")
@ApiTags("permissions")
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  /* Shows the all the permissions of every user */
  @Get()
  @ApiOperation({ summary: 'Listar o catálogo ativo de permissões', description: 'Requer permissions:consultar ou permissions:editar. Ordena por código e resolve o grupo pelo prefixo quando ausente. A concessão administrativa não é limitada por loja neste guard.' })
  @ApiUnauthorizedResponse({ type: PermissionErrorEntity })
  @ApiForbiddenResponse({ type: PermissionErrorEntity })
  @ApiBearerAuth()
  @PermissionsAny("permissions:consultar", "permissions:editar")
  @ApiOkResponse({ type: PermissionEntity, isArray: true })
  findAllPermissions() {
    return this.permissionsService.findAllPermissions();
  }

  /* Shows the permissions of a specific user */
  @Get(":userId")
  @ApiOperation({ summary: 'Consultar concessões de um usuário', description: 'O próprio usuário e o usuário zero podem consultar; para outro usuário, requer permissions:consultar ou permissions:editar ativa. Agrupa global e lojas por código ativo. Usuário sem concessões ou inexistente retorna permissions vazio.' })
  @ApiParam({ name: 'userId', schema: { type: 'integer' } })
  @ApiBadRequestResponse({ type: PermissionErrorEntity })
  @ApiUnauthorizedResponse({ type: PermissionErrorEntity })
  @ApiForbiddenResponse({ type: PermissionErrorEntity })
  @ApiBearerAuth()
  @ApiOkResponse({ type: UserPermissionEntity })
  async findPermissionsPerUser(
    @Param("userId", ParseIntPipe) userId: number,
    @Req() request: Request,
  ) {
    const requester = request.user as
      | { id?: unknown; userId?: unknown }
      | undefined;
    await this.permissionsService.assertCanReadUserPermissions(
      Number(requester?.id ?? requester?.userId),
      userId,
    );
    return this.permissionsService.findPermissionsPerUser(userId);
  }

  /* Enable or Disable one or more permissions of a specific user */
  @Patch(":userId")
  @ApiOperation({ summary: 'Habilitar ou remover concessões no escopo informado', description: 'Requer permissions:editar. Aplica o lote em transação e retorna a visão agrupada com status 200. Omissão/null de storeId representa global. O DTO parcial aceita enable ausente/null como remoção; permissionsCode ausente/null causa 500. Não valida useStorePermission nem restringe o alcance administrativo por loja.' })
  @ApiParam({ name: 'userId', schema: { type: 'integer' } })
  @ApiBadRequestResponse({ type: PermissionErrorEntity })
  @ApiUnauthorizedResponse({ type: PermissionErrorEntity })
  @ApiForbiddenResponse({ type: PermissionErrorEntity })
  @ApiNotFoundResponse({ type: PermissionErrorEntity })
  @ApiInternalServerErrorResponse({ type: PermissionErrorEntity })
  @ApiBearerAuth()
  @Permissions("permissions:editar")
  @ApiOkResponse({ type: UserPermissionEntity })
  update(
    @Param("userId", ParseIntPipe) userId: number,
    @Body() updateUserPermissionDto: UpdateUserPermissionDto,
  ) {
    return this.permissionsService.updateUserPermission(
      userId,
      updateUserPermissionDto,
    );
  }
}
