# ParametersController

> Gerado por `pnpm docs:generate`. Edite as fontes e os metadados, não este arquivo.

[Fonte do controller](../../../apps/api/src/config/parameters/parameters.controller.ts)

## GET /api/parameters

Listar parâmetros e o valor efetivo opcional por loja

Handler: `list` (linha 29).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
@ApiTags('parameters')
@ApiBearerAuth()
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
list(@Query() query: Record<string, unknown>)
```

## GET /api/parameters/:code

Consultar o valor efetivo de um parâmetro

Handler: `getOne` (linha 47).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
@ApiTags('parameters')
@ApiBearerAuth()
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
getOne(@Param('code') code: string, @Query() query: Record<string, unknown>)
```

## PATCH /api/parameters/:code

Gravar valor global ou override de um parâmetro existente

Handler: `patch` (linha 77).

```ts
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('parameters')
@ApiTags('parameters')
@ApiBearerAuth()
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
patch(@Param('code') code: string, @Body() dto: UpdateParameterDto, @Query() query: Record<string, unknown>)
```
