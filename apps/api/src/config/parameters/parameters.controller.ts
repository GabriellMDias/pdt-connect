import { Controller, Get, Param, Query, Patch, Body, UseGuards } from '@nestjs/common';
import { ParametersService } from './parameters.service';
import { UpdateParameterDto } from './dto/update-parameter.dto';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiForbiddenResponse, ApiInternalServerErrorResponse,
  ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import { Permissions } from 'src/auth/decorators/permissions.decorator';
import { ParameterEffectiveEntity, ParameterErrorEntity, ParameterListEntity } from './entities/parameter.entity';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
@ApiTags('parameters')
@ApiBearerAuth()
export class ParametersController {
  constructor(private readonly service: ParametersService) {}

  // Lista todos; opcionalmente calcula o effective para uma loja
  @Get()
  @ApiOperation({ summary: 'Listar parâmetros e o valor efetivo opcional por loja', description: 'Requer parameters:consultar ativa, independentemente da loja da concessão. Escolhe STORE por tenantKey e depois GLOBAL; sem valor retorna null. Somente SMTP_PASSWORD e WEATHER_API_KEY são mascarados. JSON legado inválido pode causar 500.' })
  @ApiQuery({ name: 'storeId', required: false, type: String, description: 'Convertido por Number sem DTO; zero, vazio e NaN seguem o fallback global. Não valida existência ou autorização da loja.' })
  @ApiOkResponse({ type: ParameterListEntity, isArray: true })
  @ApiUnauthorizedResponse({ type: ParameterErrorEntity })
  @ApiForbiddenResponse({ type: ParameterErrorEntity })
  @ApiInternalServerErrorResponse({ type: ParameterErrorEntity })
  @Permissions('parameters:consultar')
  list(@Query('storeId') storeId?: string) {
    return this.service.listAll(storeId ? Number(storeId) : undefined);
  }

  // Resolve valor efetivo por code (com fallback)
  @Get(':code')
  @ApiOperation({ summary: 'Consultar o valor efetivo de um parâmetro', description: 'Requer parameters:consultar ativa. Escolhe STORE por tenantKey e depois GLOBAL; definição ou valor ausente retorna 404. BOOL retorna string, DECIMAL permanece texto e JSON é desserializado. O fallback também se aplica a definições STORE sem override.' })
  @ApiParam({ name: 'code', type: String })
  @ApiQuery({ name: 'storeId', required: false, type: String, description: 'Mesma conversão permissiva da listagem; o serviço não verifica escopo por loja do operador.' })
  @ApiOkResponse({ type: ParameterEffectiveEntity })
  @ApiUnauthorizedResponse({ type: ParameterErrorEntity })
  @ApiForbiddenResponse({ type: ParameterErrorEntity })
  @ApiNotFoundResponse({ type: ParameterErrorEntity })
  @ApiInternalServerErrorResponse({ type: ParameterErrorEntity })
  @Permissions('parameters:consultar')
  getOne(
    @Param('code') code: string,
    @Query('storeId') storeId?: string
  ) {
    return this.service.getEffectiveByCode(code, storeId ? Number(storeId) : undefined);
  }

  // Edita (GLOBAL ou override por loja). Sem criar/excluir.
  @Patch(':code')
  @ApiOperation({ summary: 'Gravar valor global ou override de um parâmetro existente', description: 'Requer parameters:editar ativa. GLOBAL recusa storeId e STORE o exige; BOTH aceita os dois. Upsert por definição/tenantKey, sem criar definições. Valor sempre chega como string; segredos reconhecidos retornam máscara. A máscara enviada preserva o registro existente, mas não cria um segredo novo.' })
  @ApiParam({ name: 'code', type: String })
  @ApiOkResponse({ type: ParameterEffectiveEntity })
  @ApiBadRequestResponse({ type: ParameterErrorEntity })
  @ApiUnauthorizedResponse({ type: ParameterErrorEntity })
  @ApiForbiddenResponse({ type: ParameterErrorEntity })
  @ApiNotFoundResponse({ type: ParameterErrorEntity })
  @ApiInternalServerErrorResponse({ type: ParameterErrorEntity })
  @Permissions('parameters:editar')
  patch(@Param('code') code: string, @Body() dto: UpdateParameterDto) {
    return this.service.patchValue(code, dto);
  }
}
