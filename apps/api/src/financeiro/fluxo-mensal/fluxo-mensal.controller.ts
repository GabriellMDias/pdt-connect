import {
  Controller,
  Get,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { FluxoMensalQueryDto } from "./dto/fluxo-mensal.query.dto";
import { FinanceiroFluxoMensalService } from "./fluxo-mensal.service";

@Controller("financeiro/fluxo-mensal")
@ApiTags("financeiro")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class FinanceiroFluxoMensalController {
  constructor(
    private readonly fluxoMensalService: FinanceiroFluxoMensalService,
  ) {}

  @Get()
  @Permissions("fluxo-mensal:consultar")
  @ApiOkResponse({ type: Object })
  @ApiQuery({
    name: "storeIds",
    required: false,
    type: String,
    example: "1,2,3",
    description: "IDs das lojas separados por virgula.",
  })
  @ApiQuery({
    name: "storeId",
    required: false,
    type: Number,
    example: 1,
    deprecated: true,
    description: "Parametro legado para consulta de uma unica loja.",
  })
  @ApiQuery({
    name: "initialDate",
    required: true,
    type: String,
    example: "2026-02-04",
  })
  @ApiQuery({
    name: "finalDate",
    required: true,
    type: String,
    example: "2026-02-19",
  })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async getFluxoMensal(@Query() dto: FluxoMensalQueryDto, @Req() req: any) {
    const userId = Number(req.user?.id ?? req.user?.userId ?? 0);
    return this.fluxoMensalService.run(userId, dto);
  }
}
