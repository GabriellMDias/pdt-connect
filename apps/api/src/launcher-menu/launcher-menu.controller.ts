import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse,
  ApiForbiddenResponse, ApiInternalServerErrorResponse, ApiNotFoundResponse,
  ApiOkResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { CostCenterErrorEntity } from "src/adm/cost-centers/entities/cost-center.entity";
import { PermissionsAny } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import {
  CreateLauncherMenuSectionDto,
  UpdateLauncherMenuSectionDto,
} from "./dto/launcher-menu-section.dto";
import { LauncherMenuService } from "./launcher-menu.service";
import { LauncherMenuSectionDeletedEntity, LauncherMenuSectionEntity } from "./dto/launcher-menu-section.entity";

@ApiTags("launcher-menu")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: CostCenterErrorEntity })
@ApiInternalServerErrorResponse({ type: CostCenterErrorEntity })
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("launcher-menu/sections")
export class LauncherMenuController {
  constructor(private readonly menu: LauncherMenuService) {}

  @Get()
  @ApiOperation({ summary: "Listar as seções compartilhadas de relatórios e dashboards", description: "Requer JWT ativo, sem código adicional de consulta. Lista global ordenada por sortOrder e label, sem filtro por loja ou visibilidade dos lançadores." })
  @ApiOkResponse({ type: LauncherMenuSectionEntity, isArray: true })
  list() {
    return this.menu.list();
  }

  @Post()
  @PermissionsAny("reports:manter", "dashboards:manter")
  @ApiOperation({ summary: "Criar uma seção compartilhada de menu", description: "Requer reports:manter OU dashboards:manter; uma concessão ativa por loja também permite esta escrita global. Cria uma chave estável menu-section:UUID." })
  @ApiCreatedResponse({ type: LauncherMenuSectionEntity })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiForbiddenResponse({ type: CostCenterErrorEntity })
  create(@Body() dto: CreateLauncherMenuSectionDto) {
    return this.menu.create(dto);
  }

  @Patch(":id")
  @PermissionsAny("reports:manter", "dashboards:manter")
  @ApiOperation({ summary: "Atualizar parcialmente uma seção e validar sua hierarquia", description: "Requer reports:manter OU dashboards:manter, com alcance global. Recusa pai inexistente, a própria seção e ciclos alcançados pela cadeia do novo pai. null em iconKey ou sortOrder chega a 500 na persistência atual." })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiOkResponse({ type: LauncherMenuSectionEntity })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiForbiddenResponse({ type: CostCenterErrorEntity })
  @ApiNotFoundResponse({ type: CostCenterErrorEntity })
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateLauncherMenuSectionDto,
  ) {
    return this.menu.update(id, dto);
  }

  @Delete(":id")
  @PermissionsAny("reports:manter", "dashboards:manter")
  @ApiOperation({ summary: "Excluir uma seção sem filhos ou lançadores vinculados", description: "Requer reports:manter OU dashboards:manter, com alcance global. Retorna 409 se houver seção filha, relatório ou dashboard no destino, inclusive lançadores desabilitados. A checagem e a exclusão não formam uma transação." })
  @ApiParam({ name: "id", format: "uuid" })
  @ApiOkResponse({ type: LauncherMenuSectionDeletedEntity })
  @ApiBadRequestResponse({ type: CostCenterErrorEntity })
  @ApiForbiddenResponse({ type: CostCenterErrorEntity })
  @ApiNotFoundResponse({ type: CostCenterErrorEntity })
  @ApiConflictResponse({ type: CostCenterErrorEntity })
  remove(@Param("id", ParseUUIDPipe) id: string) {
    return this.menu.remove(id);
  }
}
