import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { DailyResultConfigService } from "./daily-result-config.service";
import {
  DailyResultConfigErrorEntity,
  DailyResultDefaultsEntity,
  DailyResultLineConfigEntity,
  VrMasterDreOptionEntity,
} from "./entities/daily-result-line-config.entity";
import { CreateDailyResultLineConfigDto } from "./dto/create-daily-result-line-config.dto";
import { UpdateDailyResultLineConfigDto } from "./dto/update-daily-result-line-config.dto";

@Controller("dre/daily-result-config")
@ApiTags("dre")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: DailyResultConfigErrorEntity })
@ApiForbiddenResponse({ type: DailyResultConfigErrorEntity })
@ApiInternalServerErrorResponse({ type: DailyResultConfigErrorEntity })
export class DailyResultConfigController {
  constructor(private readonly service: DailyResultConfigService) {}

  @Get()
  @Permissions("dre:configurar-dre")
  @ApiOperation({ summary: "Listar linhas configuradas do Resultado Diário" })
  @ApiQuery({
    name: "includeInactive",
    required: false,
    type: String,
    example: "true",
    description: "Somente o texto true inclui linhas inativas.",
  })
  @ApiOkResponse({ type: DailyResultLineConfigEntity, isArray: true })
  findAll(@Query("includeInactive") includeInactive?: string) {
    return this.service.findAll(includeInactive === "true");
  }

  @Get("vrmaster-dre-options")
  @Permissions("dre:configurar-dre")
  @ApiOperation({ summary: "Consultar DREs e contas disponíveis no VRMaster" })
  @ApiOkResponse({ type: [VrMasterDreOptionEntity] })
  findVrMasterDreOptions() {
    return this.service.findVrMasterDreOptions();
  }

  @Post()
  @Permissions("dre:configurar-dre")
  @ApiOperation({ summary: "Cadastrar uma linha do Resultado Diário" })
  @ApiCreatedResponse({ type: DailyResultLineConfigEntity })
  @ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
  @ApiConflictResponse({ type: DailyResultConfigErrorEntity })
  create(@Body() dto: CreateDailyResultLineConfigDto) {
    return this.service.create(dto);
  }

  @Post("seed-default")
  @Permissions("dre:configurar-dre")
  @ApiOperation({
    summary: "Restaurar as linhas padrão do Resultado Diário",
    description: "Reaplica os valores padrão às chaves conhecidas em uma transação e preserva as linhas customizadas.",
  })
  @ApiCreatedResponse({ type: DailyResultDefaultsEntity })
  seedDefault() {
    return this.service.seedDefault();
  }

  @Patch(":id")
  @Permissions("dre:configurar-dre")
  @ApiOperation({ summary: "Editar parâmetros da linha do Resultado Diário" })
  @ApiParam({ name: "id", schema: { type: "integer" } })
  @ApiOkResponse({ type: DailyResultLineConfigEntity })
  @ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
  @ApiNotFoundResponse({ type: DailyResultConfigErrorEntity })
  @ApiConflictResponse({ type: DailyResultConfigErrorEntity })
  update(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateDailyResultLineConfigDto,
  ) {
    return this.service.update(id, dto);
  }

  @Delete(":id")
  @Permissions("dre:configurar-dre")
  @ApiOperation({ summary: "Desativar e ocultar uma linha do Resultado Diário" })
  @ApiParam({ name: "id", schema: { type: "integer" } })
  @ApiOkResponse({ type: DailyResultLineConfigEntity })
  @ApiBadRequestResponse({ type: DailyResultConfigErrorEntity })
  @ApiNotFoundResponse({ type: DailyResultConfigErrorEntity })
  remove(@Param("id", ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}
