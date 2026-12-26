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
  ApiConflictResponse,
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
import { PermissionEntity, PermissionErrorEntity, PermissionNotFoundEntity } from "./entities/permission.entity";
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
  @ApiOperation({ summary: 'Consultar concessões de um usuário', description: 'O próprio usuário e o usuário zero podem consultar. Para outro usuário, requer permissions:consultar ou permissions:editar ativa. Agrupa global e lojas por código ativo. A lista vazia indica um usuário existente sem concessões ativas.' })
  @ApiParam({ name: 'userId', schema: { type: 'integer', format: 'int32', minimum: -2147483648, maximum: 2147483647 } })
  @ApiBadRequestResponse({ type: PermissionErrorEntity })
  @ApiUnauthorizedResponse({ type: PermissionErrorEntity })
  @ApiForbiddenResponse({ type: PermissionErrorEntity })
  @ApiNotFoundResponse({ type: PermissionNotFoundEntity, description: 'Usuário não encontrado.' })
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
  @ApiOperation({
    summary: 'Habilitar ou remover concessões no escopo informado',
    description: 'Requer permissions:editar. Envie permissionsCode sem repetições e enable booleano. Somente enable=false revoga. Omitir storeId ou enviar null seleciona o escopo global. Cada lote é transacional e retorna a visão agrupada. O serviço não exige useStorePermission nem restringe o alcance administrativo por loja.',
  })
  @ApiParam({ name: 'userId', schema: { type: 'integer', format: 'int32', minimum: -2147483648, maximum: 2147483647 } })
  @ApiBadRequestResponse({ type: PermissionErrorEntity })
  @ApiUnauthorizedResponse({ type: PermissionErrorEntity })
  @ApiForbiddenResponse({ type: PermissionErrorEntity })
  @ApiNotFoundResponse({ type: PermissionNotFoundEntity, description: 'Usuário não encontrado, inclusive em lote vazio, ou código inexistente ou inativo.' })
  @ApiConflictResponse({ type: PermissionErrorEntity, description: 'Conflito ao confirmar o conjunto de concessões. As gravações deste lote foram desfeitas.' })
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
