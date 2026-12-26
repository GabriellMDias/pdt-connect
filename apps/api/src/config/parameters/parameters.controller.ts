import { ConflictException, Controller, Get, Param, Query, Patch, Body, UseGuards } from '@nestjs/common';
import { InvalidStoredParameterError, ParametersService, SECRET_PARAMETER_CODES } from './parameters.service';
import { UpdateParameterDto } from './dto/update-parameter.dto';
import { assertStoreField, MAX_STORE_ID, parameterStoreQuery } from './dto/parameter-store';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiForbiddenResponse, ApiInternalServerErrorResponse,
  ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from 'src/auth/guards/permissions.guard';
import { Permissions } from 'src/auth/decorators/permissions.decorator';
import { ParameterEffectiveEntity, ParameterErrorEntity, ParameterInvalidValueEntity, ParameterListEntity, ParameterNotFoundEntity } from './entities/parameter.entity';

const storeQuery = {
  name: 'storeId',
  required: false,
  schema: { type: 'integer', minimum: 1, maximum: MAX_STORE_ID },
  description: 'Informe uma única vez em dígitos decimais. Omitir consulta o valor global. Um ID positivo sem valor específico mantém o fallback global.',
} as const;

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
@ApiTags('parameters')
@ApiBearerAuth()
export class ParametersController {
  constructor(private readonly service: ParametersService) {}

  // Lista todos; opcionalmente calcula o effective para uma loja
  @Get()
  @ApiOperation({
    summary: 'Listar parâmetros e o valor efetivo opcional por loja',
    description: 'Requer parameters:consultar ativa, independentemente da loja da concessão. Escolhe STORE e depois GLOBAL apenas quando tenantKey e storeId correspondem. Sem valor retorna source e value nulos. JSON ou INT inválido preserva source e retorna value nulo com valueError apenas no item afetado. ' +
      `A lista, o GET individual e o PATCH mascaram os valores não vazios de ${[...SECRET_PARAMETER_CODES].join(', ')}.`,
  })
  @ApiQuery(storeQuery)
  @ApiBadRequestResponse({ type: ParameterErrorEntity })
  @ApiOkResponse({ type: ParameterListEntity, isArray: true })
  @ApiUnauthorizedResponse({ type: ParameterErrorEntity })
  @ApiForbiddenResponse({ type: ParameterErrorEntity })
  @ApiInternalServerErrorResponse({ type: ParameterErrorEntity })
  @Permissions('parameters:consultar')
  list(@Query() query: Record<string, unknown>) {
    return this.service.listAll(parameterStoreQuery(query));
  }

  // Resolve valor efetivo por code (com fallback)
  @Get(':code')
  @ApiOperation({ summary: 'Consultar o valor efetivo de um parâmetro', description: 'Requer parameters:consultar ativa. Escolhe STORE e depois GLOBAL apenas quando tenantKey e storeId correspondem. Definição ou valor ausente retorna 404. BOOL retorna string, DECIMAL permanece texto e JSON é desserializado. O fallback também se aplica a definições STORE sem override.' })
  @ApiParam({ name: 'code', type: String })
  @ApiQuery(storeQuery)
  @ApiBadRequestResponse({ type: ParameterErrorEntity })
  @ApiOkResponse({ type: ParameterEffectiveEntity })
  @ApiUnauthorizedResponse({ type: ParameterErrorEntity })
  @ApiForbiddenResponse({ type: ParameterErrorEntity })
  @ApiNotFoundResponse({ type: ParameterNotFoundEntity, description: 'Definição ausente ou valor ainda não configurado. Somente o segundo caso inclui parameter_value_not_set.' })
  @ApiConflictResponse({ type: ParameterInvalidValueEntity, description: 'JSON inválido ou INT armazenado sem representação inteira segura. Informa a origem do valor sem expor seu conteúdo nem recorrer a outro escopo.' })
  @ApiInternalServerErrorResponse({ type: ParameterErrorEntity })
  @Permissions('parameters:consultar')
  async getOne(
    @Param('code') code: string,
    @Query() query: Record<string, unknown>,
  ) {
    try {
      return await this.service.getEffectiveByCode(code, parameterStoreQuery(query));
    } catch (error) {
      if (!(error instanceof InvalidStoredParameterError)) throw error;
      throw new ConflictException({
        statusCode: 409,
        code: error.code,
        source: error.source,
        message: error.message,
      });
    }
  }

  // Edita (GLOBAL ou override por loja). Sem criar/excluir.
  @Patch(':code')
  @ApiOperation({
    summary: 'Gravar valor global ou override de um parâmetro existente',
    description: 'Requer parameters:editar ativa. Envie storeId apenas no corpo. GLOBAL recusa loja e STORE exige ID positivo. BOTH aceita os dois escopos. Valor textual por definição e tenantKey. A máscara preserva um segredo reconhecido já existente. O JSON de vr.prest_serv exige um objeto com o campo cpfs em forma de lista. O DECIMAL dre.prov_perda_secos exige um percentual numérico com ponto ou vírgula decimal, sem agrupamento ou símbolo de porcentagem. Texto inválido retorna 400 sem gravação.',
  })
  @ApiParam({ name: 'code', type: String })
  @ApiOkResponse({ type: ParameterEffectiveEntity })
  @ApiBadRequestResponse({ type: ParameterErrorEntity })
  @ApiConflictResponse({ type: ParameterErrorEntity, description: 'Vínculo inconsistente entre tenantKey e storeId. O valor anterior é preservado, inclusive ao enviar a máscara.' })
  @ApiUnauthorizedResponse({ type: ParameterErrorEntity })
  @ApiForbiddenResponse({ type: ParameterErrorEntity })
  @ApiNotFoundResponse({ type: ParameterErrorEntity })
  @ApiInternalServerErrorResponse({ type: ParameterErrorEntity })
  @Permissions('parameters:editar')
  patch(@Param('code') code: string, @Body() dto: UpdateParameterDto, @Query() query: Record<string, unknown>) {
    assertStoreField(query, false);
    return this.service.patchValue(code, dto);
  }
}
