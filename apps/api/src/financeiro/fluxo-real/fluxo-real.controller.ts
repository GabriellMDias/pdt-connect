import { Controller, Get, Header, Query, Req, UseGuards } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { PermissionErrorEntity } from "src/config/permissions/entities/permission.entity";
import { FluxoRealQueryDto } from "./dto/fluxo-real.query.dto";
import { FluxoRealResponse } from "./fluxo-real.types";
import { FluxoRealService } from "./fluxo-real.service";

@Controller("financeiro/fluxo-real")
@ApiTags("financeiro")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class FluxoRealController {
  constructor(private readonly service: FluxoRealService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @Permissions("fluxo-real:consultar")
  @ApiOperation({
    summary: "Consultar o Fluxo de Caixa Real",
    description:
      "Requer fluxo-real:consultar em todas as lojas. Período inclusivo de até 93 dias, até hoje em São Paulo. Valores em centavos inteiros.",
  })
  @ApiOkResponse({ type: FluxoRealResponse })
  @ApiBadRequestResponse({ type: PermissionErrorEntity })
  @ApiUnauthorizedResponse({ type: PermissionErrorEntity })
  @ApiForbiddenResponse({ type: PermissionErrorEntity })
  @ApiInternalServerErrorResponse({ type: PermissionErrorEntity })
  getFluxoReal(
    @Query() filters: FluxoRealQueryDto,
    @Req() req: { user: { id: number } },
  ) {
    return this.service.run(req.user.id, filters);
  }
}
