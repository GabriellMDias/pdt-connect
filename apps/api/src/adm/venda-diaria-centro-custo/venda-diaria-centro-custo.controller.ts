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
import { VendaDiariaCentroCustoQueryDto } from "./dto/venda-diaria-centro-custo.query.dto";
import { VendaDiariaCentroCustoService } from "./venda-diaria-centro-custo.service";

@Controller("venda-diaria-centro-custo")
@ApiTags("venda-diaria-centro-custo")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class VendaDiariaCentroCustoController {
  constructor(
    private readonly vendaDiariaCentroCustoService: VendaDiariaCentroCustoService,
  ) {}

  @Get()
  @Permissions("venda-diaria-centro-custo:consultar")
  @ApiOkResponse({ type: Object, isArray: true })
  @ApiQuery({
    name: "initialDate",
    required: true,
    type: String,
    example: "2026-01-01",
  })
  @ApiQuery({
    name: "finalDate",
    required: true,
    type: String,
    example: "2026-01-31",
  })
  @ApiQuery({
    name: "storeIds",
    required: false,
    type: Number,
    isArray: true,
    style: "form",
    explode: true,
    example: [1, 5],
  })
  @ApiQuery({
    name: "costCenterIds",
    required: false,
    type: Number,
    isArray: true,
    style: "form",
    explode: true,
    example: [3, 8],
  })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async getVendaDiariaCentroCusto(
    @Query() dto: VendaDiariaCentroCustoQueryDto,
    @Req() req: any,
  ) {
    const userId = Number(req.user?.id ?? req.user?.userId ?? 0);
    return this.vendaDiariaCentroCustoService.run(userId, dto);
  }
}
