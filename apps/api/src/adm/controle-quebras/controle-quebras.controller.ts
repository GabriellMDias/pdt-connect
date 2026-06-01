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
import { ControleQuebrasQueryDto } from "./dto/controle-quebras.query.dto";
import { ControleQuebrasService } from "./controle-quebras.service";

@Controller("controle-quebras")
@ApiTags("controle-quebras")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class ControleQuebrasController {
  constructor(
    private readonly controleQuebrasService: ControleQuebrasService,
  ) {}

  @Get()
  @Permissions("controle-quebras:consultar")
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
    name: "mercadologicoPair",
    required: false,
    type: String,
    isArray: true,
    style: "form",
    explode: true,
    example: ["1:1", "2:5"],
  })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async getControleQuebras(
    @Query() dto: ControleQuebrasQueryDto,
    @Req() req: any,
  ) {
    const userId = Number(req.user?.id ?? req.user?.userId ?? 0);
    return this.controleQuebrasService.run(userId, dto);
  }
}
